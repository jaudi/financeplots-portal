/**
 * The Observer — weekly macro edition written by a Claude agent.
 *
 * 1. Collects a fixed snapshot (macro, markets, Fear & Greed, headlines, Reddit mentions).
 * 2. Gives Claude that snapshot plus a few tools to dig further (news search, SEC
 *    earnings releases, any FRED series) and lets it decide what matters this week.
 * 3. Claude submits the edition through `submit_edition`; this script checks every
 *    cited link was actually returned by a tool (or is a key from the internal-link
 *    list, links.mjs), then writes content/observer/<date>.json.
 *
 * Weekly editions use the story format (from 13 December 2026): one big story under
 * question headings, "the week in one minute", "what it means for you", the number
 * of the week, and the mood compared with last week's. Special editions keep the
 * earlier section-by-section format for now.
 *
 * Runs weekly in .github/workflows/observer.yml, which opens a pull request for review.
 * Needs ANTHROPIC_API_KEY, and FRED_API_KEY on cloud runners. Everything else is keyless.
 *
 * Special edition: set OBSERVER_SPECIAL to a short topic ("US midterms") and, optionally,
 * OBSERVER_BRIEF to what the agent should cover. It then writes one shorter, single-topic
 * edition, dated today and labelled "Special edition: <topic>" on the page and in the email.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { betaTool } from "@anthropic-ai/sdk/helpers/beta/json-schema";
import * as src from "./sources.mjs";
import { citedRefs, internalLinksForPrompt, resolveLinks, stripLinks, unknownTargets } from "./links.mjs";

const MODEL = "claude-opus-5";
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(here, "../../content/observer");

const today = new Date().toISOString().slice(0, 10);
const SPECIAL = process.env.OBSERVER_SPECIAL?.trim() || null;
const BRIEF = process.env.OBSERVER_BRIEF?.trim() || SPECIAL;
if (SPECIAL && fs.existsSync(path.join(OUT_DIR, `${today}.json`))) {
  console.error(`An edition dated ${today} already exists; a special edition would overwrite it.`);
  process.exit(1);
}
const t0 = Date.now();
const log = (...a) => console.log(`[observer ${Math.round((Date.now() - t0) / 1000)}s]`, ...a);

// The newest weekly edition before today, so this week's mood can be compared with it.
const previous = fs.existsSync(OUT_DIR)
  ? fs
      .readdirSync(OUT_DIR)
      .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f) && f.slice(0, 10) < today)
      .sort()
      .reverse()
      .map((f) => JSON.parse(fs.readFileSync(path.join(OUT_DIR, f), "utf8")))
      .find((e) => !e.special)
  : null;
const previousMood = previous
  ? { label: previous.mood.label, date: previous.date, fearAndGreed: previous.data?.fearAndGreed?.score ?? null }
  : null;
const previousVix = previous?.data?.markets?.find((m) => m.symbol === "^VIX")?.close ?? null;

// ── 1. Snapshot ──────────────────────────────────────────────────────────────

async function attempt(name, fn, errors) {
  try {
    return await fn();
  } catch (e) {
    errors.push(`${name}: ${e.message}`);
    return null;
  }
}

log("collecting snapshot");
const sourceErrors = [];
const [macro, markets] = await Promise.all([src.macroSnapshot(), src.marketSnapshot()]);
sourceErrors.push(...macro.errors, ...markets.errors);
const fearGreed = await attempt("CNN Fear & Greed", src.fearAndGreed, sourceErrors);
const headlines = await attempt("Google News headlines", () => src.topHeadlines(20), sourceErrors);
const mentions = await attempt("ApeWisdom Reddit mentions", () => src.redditMentions(20), sourceErrors);

if (markets.data.length < 10 || Object.values(macro.data).flat().length < 10) {
  console.error("Too little market or macro data to write an edition.", sourceErrors);
  process.exit(1);
}

// Every source a tool hands to Claude gets a short ref ("s12") in place of its URL.
// Google News URLs are ~200 random characters, and a model copying them back
// makes small mistakes; refs can't be mistyped into a different valid link, and
// the script alone turns them back into URLs. Claude cannot cite anything else.
const refs = new Map();
const remember = (items, toSource) =>
  (items ?? []).map((item) => {
    const ref = `s${refs.size + 1}`;
    refs.set(ref, toSource(item));
    const { url: _url, ...rest } = item;
    return { ref, ...rest };
  });
const fromNews = (i) => ({ title: i.title, publisher: i.source, url: i.url });
if (headlines) {
  headlines.world = remember(headlines.world, fromNews);
  headlines.business = remember(headlines.business, fromNews);
}

// ── 2. Tools ─────────────────────────────────────────────────────────────────

const json = (v) => JSON.stringify(v, null, 1);
let submitted = null;
let submitAttempts = 0;

const MOOD_SCHEMA = {
  type: "object",
  properties: {
    label: { type: "string", enum: ["Risk-on", "Cautious optimism", "Mixed", "Nervous", "Risk-off"] },
    explanation: { type: "string", description: "Two sentences on why, citing the VIX, Fear & Greed and social signals" },
  },
  required: ["label", "explanation"],
  additionalProperties: false,
};

const regionsSchema = (summary) => ({
  type: "array",
  description: "One card per region, in this order: US, Euro, Asia",
  items: {
    type: "object",
    properties: {
      region: { type: "string", enum: ["US", "Euro", "Asia"] },
      headline: { type: "string", description: "Under 70 characters" },
      summary: { type: "string", description: summary },
    },
    required: ["region", "headline", "summary"],
    additionalProperties: false,
  },
});

const WATCH_SCHEMA = {
  type: "array",
  description: "3-6 scheduled events or data releases worth watching next week (e.g. 'US CPI for August, Wednesday'). No securities.",
  items: { type: "string" },
};

const SOURCES_SCHEMA = {
  type: "array",
  description: "Refs (e.g. \"s12\") of every article or filing you relied on, including ones not linked inline.",
  items: { type: "string" },
};

// Special editions: the earlier section-by-section format.
const SPECIAL_SUBMIT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Headline, under 90 characters, no clickbait" },
    dek: { type: "string", description: "One-sentence standfirst under the headline, under 200 characters" },
    mood: MOOD_SCHEMA,
    regions: regionsSchema(
      "Two or three plain-English sentences, 40-70 words, in the article's voice: what changed and what it means, with one or two figures",
    ),
    watch_next_week: WATCH_SCHEMA,
    body_markdown: {
      type: "string",
      description:
        "The full article in Markdown. Use ## section headings. Link each news claim to its source with the ref " +
        "the tool gave you, written as [link text](ref:s12). Never write a URL.",
    },
    sources: SOURCES_SCHEMA,
  },
  required: ["title", "dek", "mood", "regions", "watch_next_week", "body_markdown", "sources"],
  additionalProperties: false,
};

// Weekly editions: the story format.
const WEEKLY_SUBMIT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "The headline on the page, under 90 characters, no clickbait" },
    search_title: {
      type: "string",
      description:
        "3-4 of the week's events by name, comma-separated, under 45 characters (e.g. 'Fed hike, US jobs fall, yen past 160'). The site adds the date and the brand.",
    },
    dek: { type: "string", description: "One-sentence standfirst under the headline, under 200 characters" },
    mood: {
      ...MOOD_SCHEMA,
      properties: {
        ...MOOD_SCHEMA.properties,
        explanation: {
          type: "string",
          description: "Two sentences on why, citing the VIX, Fear & Greed and Reddit chatter, and saying how it compares with last week's mood",
        },
      },
    },
    one_minute: {
      type: "array",
      description: "Exactly three plain sentences, under 30 words each, telling a reader who stops here what happened this week. One figure each at most. No links.",
      items: { type: "string" },
    },
    body_markdown: {
      type: "string",
      description:
        "The big story in Markdown, 450-550 words: an opening paragraph with no heading, then three or four ## headings " +
        "phrased as questions a reader would search for, each answered directly in its first one or two sentences, then a " +
        "short closing paragraph. At most one news link per paragraph, as [text](ref:s12). Never write a URL.",
    },
    regions: regionsSchema("Two or three plain-English sentences, 40-70 words: what changed in that region and what it means, with one or two figures"),
    for_you: {
      type: "array",
      description:
        "Two or three short Markdown paragraphs, 30-50 words each, on what this week does to things readers pay or earn " +
        "(a mortgage, a fuel or energy bill, a pay rise, savings rates, a company's borrowing or overseas payments). " +
        "Explain the mechanism, never what to do. Internal links, as [text](link:key), belong here.",
      items: { type: "string" },
    },
    number_of_the_week: {
      type: "object",
      properties: {
        figure: { type: "string", description: "The figure as it should be displayed, from the snapshot or a tool result (e.g. '−6,000', '5.02%', '$94')" },
        caption: { type: "string", description: "Under 20 words: what it is and why it matters" },
      },
      required: ["figure", "caption"],
      additionalProperties: false,
    },
    also_this_week: {
      type: "array",
      description:
        "Up to three one-sentence Markdown items that matter but are not part of the big story (debt and politics, AI, a major company event), each may carry one news link. Empty if nothing qualifies.",
      items: { type: "string" },
    },
    watch_next_week: WATCH_SCHEMA,
    sources: SOURCES_SCHEMA,
  },
  required: [
    "title",
    "search_title",
    "dek",
    "mood",
    "one_minute",
    "body_markdown",
    "regions",
    "for_you",
    "number_of_the_week",
    "also_this_week",
    "watch_next_week",
    "sources",
  ],
  additionalProperties: false,
};

const tools = [
  betaTool({
    name: "search_news",
    description:
      "Search news published in the last 7 days (Google News). Returns up to 12 headlines with publisher, date and a ref to cite. " +
      "Use it to confirm what happened, find the latest data prints (e.g. 'Japan CPI August', 'China PMI'), central bank decisions, " +
      "elections, fiscal and debt news, and trade or geopolitical events. Only headlines are returned, not article text.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Plain search terms, e.g. 'Bank of Japan rate decision'" },
        site: {
          type: "string",
          description: "Optional: limit to one publisher's domain, e.g. 'barrons.com' for company news and earnings coverage",
        },
      },
      required: ["query"],
      additionalProperties: false,
    },
    run: async ({ query, site }) => json(remember(await src.newsSearch(query, 12, site), fromNews)),
  }),
  betaTool({
    name: "list_sec_earnings_filings",
    description:
      "Companies that filed quarterly results with the SEC in the last 7 days (8-K, Item 2.02), with filing date, a filingId and a ref to cite. " +
      "Mostly US-listed companies of every size, so combine it with news searches to see which results mattered. " +
      "Optional query narrows the full-text search, e.g. a company name.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "Optional extra search terms, e.g. 'Oracle'" } },
      additionalProperties: false,
    },
    run: async ({ query }) => {
      const res = await src.secEarningsFilings(7, query);
      const filings = remember(res.filings, (f) => ({ title: `${f.company}: 8-K filing`, publisher: "SEC EDGAR", url: f.url }));
      return json({ total: res.total, filings });
    },
  }),
  betaTool({
    name: "read_sec_earnings_release",
    description:
      "Plain text of a company's earnings press release (exhibit 99.1) from an SEC filing — the official reported figures. " +
      "Pass a filingId from list_sec_earnings_filings. Text is truncated to about 9,000 characters.",
    inputSchema: {
      type: "object",
      properties: { filing_id: { type: "string", description: "e.g. '2030781/0001628280-26-061015'" } },
      required: ["filing_id"],
      additionalProperties: false,
    },
    run: async ({ filing_id }) => {
      const res = await src.secEarningsRelease(filing_id);
      const [cited] = remember([res], (r) => ({
        title: r.text.split("\n").find((l) => l.length > 20 && !/^exhibit/i.test(l))?.slice(0, 140) ?? "Earnings release",
        publisher: "SEC EDGAR",
        url: r.url,
      }));
      return json(cited);
    },
  }),
  betaTool({
    name: "get_fred_series",
    description:
      "Latest reading of any FRED series by ID (e.g. 'DCOILBRENTEU', 'T10YIE' for 10-year breakeven inflation, 'MORTGAGE30US'). " +
      "Returns the latest value, its date, the prior reading and whether it is stale. " +
      "Use transform 'yoy' for price indexes you want as an annual % change.",
    inputSchema: {
      type: "object",
      properties: {
        series_id: { type: "string" },
        transform: { type: "string", enum: ["level", "yoy"] },
        frequency: { type: "string", enum: ["d", "m", "q", "a"], description: "Series frequency, used for YoY lag and staleness" },
      },
      required: ["series_id", "transform", "frequency"],
      additionalProperties: false,
    },
    run: async ({ series_id, transform, frequency }) =>
      json(await src.fredSeries(series_id, { transform, freq: frequency })),
  }),
  betaTool({
    name: "submit_edition",
    description: "Submit the finished edition. Call this exactly once, when the edition is complete.",
    inputSchema: SPECIAL ? SPECIAL_SUBMIT_SCHEMA : WEEKLY_SUBMIT_SCHEMA,
    run: async (edition) => {
      submitAttempts++;
      // Fields that may carry links. one_minute and number_of_the_week stay plain.
      const linkable = [edition.body_markdown, ...(edition.for_you ?? []), ...(edition.also_this_week ?? [])];
      const sourceIds = edition.sources.map((r) => r.replace(/^ref:/, ""));
      const unknown = [...new Set([...unknownTargets(linkable, refs), ...sourceIds.filter((r) => !refs.has(r))])];

      // First bad submission: send it back. After that, drop the bad links
      // (keeping their text) rather than lose a finished edition.
      if (unknown.length && submitAttempts < 2) {
        log("submit rejected, unknown links:", unknown.join(", "));
        return (
          "Rejected: these links are neither refs returned by a tool this session nor keys from the internal-link list. " +
          "Cite news as [text](ref:s12) with a ref you were given, link the site as [text](link:key) with a key from the list, " +
          "or remove the link, then submit again.\n" +
          unknown.join("\n")
        );
      }
      if (unknown.length) log("dropping unknown links on final submit:", unknown.join(", "));

      const resolve = (text) => resolveLinks(text, refs);
      const sourceRefs = [...new Set([...sourceIds, ...citedRefs(linkable, refs)])].filter((r) => refs.has(r));
      submitted = {
        ...edition,
        body_markdown: resolve(edition.body_markdown),
        for_you: edition.for_you?.map(resolve),
        also_this_week: edition.also_this_week?.map(resolve),
        one_minute: edition.one_minute?.map(stripLinks),
        sources: sourceRefs.map((r) => refs.get(r)),
      };
      return "Edition accepted. You are done — do not call any more tools.";
    },
  }),
];

// ── 3. Prompt ────────────────────────────────────────────────────────────────

// Weekly editions, story format (approved 12 December 2026). Until then the weekly
// prompt asked for nine sections by region with a word budget each; it read like a
// wire round-up and linked nearly every sentence. Budgets stay per part, because a
// single total let the model pour words into whichever part had the most data.
const WEEKLY_SYSTEM = `You write The Observer, the weekly macro edition on FinancePlots, a free finance site read by finance directors, CFOs and curious individuals. Each Sunday you tell readers the one story that mattered most this week across the US, the euro area and Asia, how markets felt about it, and what it means for their money and their business.

How to work:
- Start from the snapshot in the user message, which includes last week's market mood. Use search_news for the week's big stories: central banks, inflation and growth data (Japan, China and India prints are not in the snapshot), debt and elections, trade, wars and energy, and AI. Company results matter only when they are macro news; for those, use list_sec_earnings_filings and read_sec_earnings_release for the official figures.
- Run independent searches in the same turn. About 15 tool calls is enough.
- Then choose the week's one big story: the thread that connects the most of what happened (for example "central banks are raising rates into a slowing jobs market"). Everything else either feeds that story or goes in also_this_week.

What to write (about a five-minute read in all; each part is a separate field of submit_edition):
- mood: the label, and two sentences on why, citing the VIX, Fear & Greed and Reddit chatter, and saying how it compares with last week's mood.
- one_minute: three sentences, under 30 words each, that tell a reader who stops here what happened this week. Plain facts, one figure each at most, no links.
- body_markdown, the big story, 450-550 words:
  - An opening paragraph with no heading, 60-90 words: the hook.
  - Then three or four ## headings, each a question a reader would type into a search engine, in plain words with names and months ("Why is the Fed raising rates when US jobs are falling?"). The first one or two sentences under each heading answer it directly, in 40-60 words; the rest of the section explains.
  - End with one short closing paragraph, two or three sentences, that brings the story back to the reader's week. No advice, no forecast.
- regions: one card each for the US, the euro area (Britain goes here) and Asia, on what changed in that region and what it means.
- for_you: two or three short paragraphs, 30-50 words each, on what this week does to things readers pay or earn: a mortgage or remortgage, a fuel or energy bill, a pay rise, savings rates, a company borrowing money or paying overseas suppliers. Explain the mechanism; never what to do. This is where internal links belong.
- number_of_the_week: one figure from the snapshot or a tool result that sums up the week, and a caption under 20 words saying what it is and why it matters.
- also_this_week: up to three one-sentence items that matter but are not part of the big story (debt and politics, AI, a major company event). Leave it empty if nothing qualifies.
- watch_next_week: 3-6 scheduled events or data releases next week. No securities.
- title: the headline on the page, under 90 characters, no clickbait.
- search_title: 3-4 of the week's events by name, comma-separated, under 45 characters ("Fed hike, US jobs fall, yen past 160"). The site adds the date and the brand.
- dek: one sentence under 200 characters.

Voice: a friend who works in finance explaining the week to you over coffee, not a wire service.
- Open with a hook, not a summary: a contrast, a concrete picture or a question the week answers ("Three central banks met this week, and all three did nothing."). The title and dek already summarise; the body earns the read.
- Talk to the reader. Ask the question they would ask ("So why would the Fed raise rates into that?") and then answer it. Contractions are fine ("it's", "won't").
- One idea per paragraph. Mix long and short sentences: after a sentence of facts, a short one that lands the point ("That is a big jump for one month.").
- Choose the numbers that tell the story, two or three per paragraph, not every figure you have. Round where the decimals add nothing ("down almost 3%", "about $94 a barrel"); keep data releases and policy rates exact.
- Explain each piece of jargon the first time, in a few plain words inside the sentence ("credit spreads, the extra interest riskier companies pay to borrow").
- Bring every big move down to earth: what it does to a mortgage, a fuel bill, a pay rise, a company refinancing its debt. Use "you" when it helps ("if you are remortgaging next year, this is the rate your lender starts from"). Explain the mechanism; don't predict the outcome.
- Connect the dots: say how one story feeds another (oil, then euro-area inflation, then the ECB), and when something is the highest or lowest in years, name the year it last happened.
- Name a source in the sentence only when who said it is part of the news (a central banker, the OECD, a finance minister). Never stack attributions ("Reuters noted…, CNBC called it…").
- British English. No "I", no exclamation marks, no clichés ("rollercoaster", "all eyes on", "eye-watering").

Links:
- News links: at most one per paragraph, on the claim that most needs a source, written as [text](ref:s12) with a ref a tool gave you, never a URL. List every ref you relied on in sources, including the ones you did not link.
- Internal links: at most three in the whole edition, mostly in for_you, only where a reader would naturally want the tool or the definition, written as [text](link:key) with a key from the list in the user message. Link a glossary term only at its first mention.

Rules:
- Numbers only from the snapshot or tool results, with their date (e.g. "August CPI", "Friday's close"). Never estimate. Leave out stale series or name their date.
- Report only events in headlines the tools returned, and add no details a headline does not contain. Barron's is paywalled: use its headlines as pointers, not for figures.
- Reddit is unverified opinion: describe it only as a mood signal.
- This is commentary, not investment advice, and the site is UK-regulated. Never recommend buying, selling or holding, never forecast a price or level, never call an asset cheap, expensive or an opportunity. Do not name listed companies unless they are themselves major news; if one is, report only what happened (figures as reported in its SEC filing, and say so; deals as announced), with no view on its shares, valuation or prospects, no share-price reaction, and no "strong" or "disappointing".
- A warm voice is not a view. "You" is for explaining what a move does to the reader's costs, never for telling them what to do with their money: no "should", "time to", "worth a look", "overdone" or "bargain" about markets or securities.
- Be even-handed on politics.
- Do not repeat the title in the body.`;

const SPECIAL_EDITION = SPECIAL && {
  intro: `You write The Observer, the macro edition on FinancePlots, a free finance site read by finance directors, CFOs and curious individuals. This is a special edition, outside the weekly cycle, on one topic: ${SPECIAL}. Explain what happened, how markets in the US, the euro area and Asia reacted, and why it matters for businesses and households.`,
  work: `- Brief for this edition: ${BRIEF}
- Use search_news to establish exactly what happened and what is still undecided, then how rates, currencies, equity indices, oil and volatility moved, and what officials, parties and central banks have said since. The snapshot in the user message has the market and macro figures.
- Run independent searches in the same turn. About 15 tool calls is enough.`,
  write: `a five-minute read, in this order, keeping each section inside its budget:
- Opening paragraph, no heading, 70-100 words: the hook, then why this topic got its own edition.
- ## What happened: one or two paragraphs, 130-170 words.
- ## How markets reacted: one or two paragraphs, 120-160 words.
- ## What it means for policy: one or two paragraphs, 100-140 words. Only what was announced, proposed or said, attributed to whoever said it — not your forecast.
- ## What it means for businesses and households: one or two paragraphs, 120-160 words.
- ## Beyond the US: one or two paragraphs, 100-140 words, on the euro area and Asia.
- ## Market mood: one paragraph, 70-100 words, on the VIX, Fear & Greed, credit spreads and Reddit chatter.
- ## What to watch next: one paragraph, 50-80 words, on why the one or two biggest dates matter, without repeating the watch_next_week list.
In regions, say how this topic played in each region. In watch_next_week, list the dated events that follow from it (results still to be called, deadlines, votes, central bank meetings, data).`,
  companies:
    'Do not name listed companies unless they are themselves major news on this topic; if one is, report only what happened, with no view on its shares, valuation or prospects and no share-price reaction.',
  politics:
    "- Report results only as called in the headlines the tools returned, and say which are still uncalled. Give each side's stated positions in its own terms, attributed, with equal care; use neutral words for outcomes and no view on who is right.",
};

const brief = SPECIAL_EDITION;

const SYSTEM = !SPECIAL ? WEEKLY_SYSTEM : `${brief.intro}

How to work:
${brief.work}

What to write: ${brief.write}

Voice: write like the FinancePlots blog. A friend who works in finance explaining the news to you over coffee, not a wire service.
- Open with a hook, not a summary: a contrast, a concrete picture or a question the week answers ("Three central banks met this week, and all three did nothing."). The title and dek already summarise; the body earns the read.
- One idea per paragraph. Mix long and short sentences: after a sentence of facts, a short one that lands the point ("That is a big jump for one month.").
- Choose the numbers that tell the story, two or three per paragraph, not every figure you have. Round where the decimals add nothing ("down almost 3%", "about $94 a barrel"); keep data releases and policy rates exact.
- Explain each piece of jargon the first time, in a few plain words inside the sentence ("credit spreads, the extra interest riskier companies pay to borrow").
- Bring every big move down to earth: what it does to a mortgage, a fuel bill, a pay rise, a company refinancing its debt or paying overseas suppliers. Talk to the reader as "you" when it helps ("if you are remortgaging next year, this is the rate your lender starts from"). Explain the mechanism; don't predict the outcome.
- Connect the dots: say how one story feeds another (oil, then euro-area inflation, then the ECB), and when something is the highest or lowest in years, name the year it last happened.
- Linking phrases such as "In other words" or "Here's the catch" are welcome, once or twice a section at most, never as a formula.
- British English. No "I", no exclamation marks, no clichés ("rollercoaster", "all eyes on", "eye-watering").

Rules:
- Numbers only from the snapshot or tool results, with their date (e.g. "August CPI", "Friday's close"). Never estimate. Leave out stale series or name their date.
- Report only events in headlines the tools returned, and add no details a headline does not contain. Link each claim with its ref as [text](ref:s12), never a URL, and list every ref you relied on in sources. Barron's is paywalled: use its headlines as pointers, not for figures.
- Reddit is unverified opinion: describe it only as a mood signal.
- This is commentary, not investment advice, and the site is UK-regulated. Never recommend buying, selling or holding, never forecast a price or level, never call an asset cheap, expensive or an opportunity. ${brief.companies}
- A warm voice is not a view. "You" is for explaining what a move does to the reader's costs, never for telling them what to do with their money: no "should", "time to", "worth a look", "overdone" or "bargain" about markets or securities. Keep the colour for the economy and the explanation, never for a named company or its shares.
- Be even-handed on politics.
${brief.politics ? `${brief.politics}\n` : ""}- Do not repeat the title in the body. No sign-off.`;

const snapshot = {
  date: today,
  markets: markets.data,
  macro: macro.data,
  fearAndGreed: fearGreed,
  redditMostMentionedTickers: mentions,
  topHeadlines: headlines,
  unavailableSources: sourceErrors,
};

const userMessage = `Today is ${today}. ${SPECIAL ? `Write a special edition of The Observer on ${SPECIAL}.` : "Write this week's edition of The Observer."}

Snapshot (collected just now):
${JSON.stringify(snapshot, null, 1)}

Notes on the snapshot:
- markets: close is the latest close; change1w and change1m are % changes. For yields (^TNX) and the VIX these are % changes of the level, not point changes — compute point moves yourself if you mention them.
- macro: YoY series are annual % changes computed from the index. "prior" is the previous reading.
- fearAndGreed: CNN's 0-100 index (0 = extreme fear, 100 = extreme greed).
- redditMostMentionedTickers: most-discussed tickers on Reddit investing communities, with mentions 24 hours earlier. Use it only as a gauge of retail attention (e.g. whether chatter is about broad index funds or speculative names); do not name the individual companies.${
  SPECIAL
    ? ""
    : `

${
  previousMood
    ? `Last week's mood (edition of ${previousMood.date}): ${previousMood.label} (Fear & Greed ${previousMood.fearAndGreed ?? "n/a"}, VIX ${previousVix ?? "n/a"}).`
    : "There is no previous weekly edition to compare the mood with."
}

Internal links you may use, as [text](link:key):
${internalLinksForPrompt()}`
}`;

// ── 4. Run ───────────────────────────────────────────────────────────────────

log("running agent");
const client = new Anthropic();
const runner = client.beta.messages.toolRunner({
  model: MODEL,
  max_tokens: 32000,
  // The SDK refuses non-streaming requests this large (they can outlast HTTP timeouts).
  stream: true,
  thinking: { type: "adaptive" },
  // "high" took ~35 minutes for ~26 tool calls on the first run; medium keeps the
  // research breadth with shorter thinking between rounds.
  output_config: { effort: "medium" },
  // If a safety classifier declines, retry server-side on Anthropic's recommended fallback model.
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
  max_iterations: 40,
  // Each tool round resends the whole conversation; caching it cuts input cost sharply.
  cache_control: { type: "ephemeral" },
  system: SYSTEM,
  tools,
  messages: [{ role: "user", content: userMessage }],
});

// input_tokens counts only uncached input; with prompt caching most input is
// cache reads, so track all four to see what a run really costs.
const usage = { input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0 };
let toolCalls = 0;
let lastMessage = null;
for await (const stream of runner) {
  const message = await stream.finalMessage();
  lastMessage = message;
  for (const key of Object.keys(usage)) usage[key] += message.usage[key] ?? 0;
  const calls = message.content.filter((b) => b.type === "tool_use");
  toolCalls += calls.length;
  for (const c of calls) log("tool", c.name, JSON.stringify(c.input).slice(0, 100));
  if (message.stop_reason === "refusal") {
    console.error("The model declined to write the edition:", message.stop_details);
    process.exit(1);
  }
  if (submitted) break;
}

if (!submitted) {
  const lastText = lastMessage?.content.filter((b) => b.type === "text").map((b) => b.text).join(" ");
  console.error("The agent finished without submitting an edition.", lastMessage?.stop_reason, lastText?.slice(0, 2000));
  process.exit(1);
}

// ── 5. Save ──────────────────────────────────────────────────────────────────

const edition = {
  slug: today,
  date: today,
  ...(SPECIAL && { special: `Special edition: ${SPECIAL}` }),
  title: submitted.title,
  dek: submitted.dek,
  mood: submitted.mood,
  regions: submitted.regions,
  watchNextWeek: submitted.watch_next_week,
  ...(!SPECIAL && {
    searchTitle: submitted.search_title,
    oneMinute: submitted.one_minute,
    forYou: submitted.for_you,
    numberOfTheWeek: submitted.number_of_the_week,
    alsoThisWeek: submitted.also_this_week,
    ...(previousMood && { previousMood }),
  }),
  body: submitted.body_markdown,
  sources: submitted.sources,
  data: {
    markets: markets.data,
    macro: macro.data,
    fearAndGreed: fearGreed,
  },
  meta: {
    model: MODEL,
    generatedAt: new Date().toISOString(),
    toolCalls,
    usage,
    unavailableSources: sourceErrors,
  },
};

fs.mkdirSync(OUT_DIR, { recursive: true });
const file = path.join(OUT_DIR, `${today}.json`);
fs.writeFileSync(file, JSON.stringify(edition, null, 2) + "\n");
// Claude Opus 5 list prices per million tokens: input $5, cache write $6.25, cache read $0.50, output $25.
const costUsd =
  (usage.input_tokens * 5 + usage.cache_creation_input_tokens * 6.25 + usage.cache_read_input_tokens * 0.5 + usage.output_tokens * 25) / 1e6;
log("wrote", path.relative(process.cwd(), file), `(${toolCalls} tool calls, ~${costUsd.toFixed(2)})`, JSON.stringify(usage));

if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `slug=${today}\ntitle=${edition.title.replace(/\n/g, " ")}\n`);
}
