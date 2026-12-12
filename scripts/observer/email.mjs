/**
 * The Observer as an email: subject, preview text, HTML and plain text for one edition.
 *
 * A digest, not the whole piece. Story-format editions (from 13 December 2026): the
 * mood and how it moved, the week in one minute, the number of the week and the
 * story's opening. Earlier editions: headline, dek, mood and the three regions.
 * Both end with next week's calendar and a link to the full edition (and audio).
 * The article's dozens of inline links stay on the page. Plain JS so both the send
 * script (Node, no build step) and the Vitest suite can import it.
 *
 * `{{{RESEND_UNSUBSCRIBE_URL}}}` is filled in per recipient by Resend Broadcasts,
 * which also records the unsubscribe.
 */

export const SITE_URL = "https://www.financeplots.com";
export const UNSUBSCRIBE = "{{{RESEND_UNSUBSCRIBE_URL}}}";

const REGION_NAMES = { US: "United States", Euro: "Euro area", Asia: "Asia" };

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** "2026-11-02" → "2 November 2026", read as a calendar date (no time zone shift). */
export function formatDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const month = new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-GB", { month: "long", timeZone: "UTC" });
  return `${d} ${month} ${y}`;
}

export function editionUrl(edition, site = SITE_URL) {
  return `${site}/observer/${edition.slug}`;
}

export function broadcastName(edition) {
  return `observer-${edition.slug}`;
}

/**
 * Blog articles to put in an edition's email: those published on or after the
 * previous edition's date and before this edition's. Articles come from
 * `blog.articles` in messages/en.json; only entries with a `published` ISO date
 * count (older posts have none). Newest first, as the blog lists them.
 */
export function blogArticlesBetween(articles, fromIso, toIso) {
  return (articles ?? []).filter((a) => typeof a.published === "string" && a.published >= fromIso && a.published < toIso);
}

export function articleUrl(article, site = SITE_URL) {
  return `${site}/blog/${article.slug}`;
}

/** Markdown → plain text: links keep their text, emphasis marks go. */
export function plainText(markdown) {
  return String(markdown)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The story's opening paragraph: the first paragraph before any heading, as plain text. */
export function storyOpening(body) {
  const first = String(body)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .find((p) => p && !p.startsWith("#"));
  return first ? plainText(first) : "";
}

const MOODS = ["Risk-off", "Nervous", "Mixed", "Cautious optimism", "Risk-on"];

/** "Towards risk-off from Mixed last week", "Same as last week", or "" without a previous mood. */
export function moodChangeText(edition) {
  const before = edition.previousMood?.label;
  if (!before) return "";
  const a = MOODS.indexOf(before);
  const b = MOODS.indexOf(edition.mood.label);
  if (a < 0 || b < 0) return "";
  if (a === b) return "Same as last week";
  return `${b > a ? "▲ Towards risk-on" : "▼ Towards risk-off"} from ${before} last week`;
}

const isStory = (edition) => Array.isArray(edition.oneMinute) && edition.oneMinute.length > 0;

/**
 * @param {any} edition
 * @param {{ site?: string, articles?: { slug: string, title: string, description: string }[] }} [options]
 */
export function editionEmail(edition, { site = SITE_URL, articles = [] } = {}) {
  const url = editionUrl(edition, site);
  const date = formatDate(edition.date);
  const kicker = edition.special ? `${edition.special} · ${date}` : `Week of ${date}`;
  const minutes = edition.audio ? Math.max(1, Math.round(edition.audio.durationSeconds / 60)) : null;
  const e = escapeHtml;

  const regionsHtml = edition.regions
    .map(
      (r) => `
    <tr><td style="padding:14px 0;border-top:1px solid #e5e7eb">
      <p style="margin:0 0 4px;color:#6b7280;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase">${e(REGION_NAMES[r.region] ?? r.region)}</p>
      <p style="margin:0 0 6px;font-size:16px;font-weight:700;color:#111827">${e(r.headline)}</p>
      <p style="margin:0;line-height:1.6;color:#374151">${e(r.summary)}</p>
    </td></tr>`,
    )
    .join("");

  const watchHtml = edition.watchNextWeek.length
    ? `
  <p style="margin:28px 0 8px;color:#1d4ed8;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase">On the calendar next week</p>
  <ul style="margin:0;padding-left:20px;line-height:1.7;color:#374151">${edition.watchNextWeek.map((w) => `<li>${e(w)}</li>`).join("")}</ul>`
    : "";

  const blogHtml = articles.length
    ? `
  <div style="margin:32px 0 0;padding:18px 18px 6px;background:#eff6ff;border-radius:12px">
    <p style="margin:0 0 10px;color:#1d4ed8;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase">New on the FinancePlots blog</p>
    ${articles
      .map(
        (a) => `<p style="margin:0 0 14px"><a href="${e(articleUrl(a, site))}" style="color:#111827;font-weight:700;font-size:15px;text-decoration:none">${e(a.title)}</a><br><span style="color:#4b5563;font-size:14px;line-height:1.5">${e(a.description)}</span></p>`,
      )
      .join("\n    ")}
  </div>`
    : "";

  const audioHtml = minutes
    ? ` &nbsp;·&nbsp; <a href="${e(url)}" style="color:#1d4ed8;white-space:nowrap">🎧 Listen (${minutes} min)</a>`
    : "";

  const story = isStory(edition);
  const moodChange = moodChangeText(edition);
  const label = (s) =>
    `<p style="margin:28px 0 10px;color:#1d4ed8;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase">${s}</p>`;
  const button = (text) =>
    `<p style="margin:0 0 24px"><a href="${e(url)}" style="background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:10px;display:inline-block">${text}</a>${audioHtml}</p>`;

  const moodHtml = `
  <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:14px 16px;margin:0 0 8px">
    <p style="margin:0 0 4px;font-size:13px;color:#6b7280">Market mood: <strong style="color:#111827">${e(edition.mood.label)}</strong>${moodChange ? ` &nbsp;·&nbsp; ${e(moodChange)}` : ""}</p>
    <p style="margin:0;line-height:1.6;color:#374151;font-size:14px">${e(edition.mood.explanation)}</p>
  </div>`;

  // Story format: mood, the week in one minute, the number of the week, then the
  // story's opening with a link to the rest. Regions and "what it means for you"
  // stay on the page, so the email reads in about a minute.
  const opening = story ? storyOpening(edition.body) : "";
  const middleHtml = story
    ? `${moodHtml}
${label("The week in one minute")}
  <ul style="margin:0;padding-left:20px;line-height:1.7;color:#111827">${edition.oneMinute.map((s) => `<li style="margin:0 0 6px">${e(s)}</li>`).join("")}</ul>
${
  edition.numberOfTheWeek
    ? `${label("Number of the week")}
  <p style="margin:0 0 4px;font-size:34px;font-weight:800;color:#111827">${e(edition.numberOfTheWeek.figure)}</p>
  <p style="margin:0;line-height:1.6;color:#374151">${e(edition.numberOfTheWeek.caption)}</p>`
    : ""
}
${label("This week's story")}
  <p style="margin:0 0 6px;font-size:20px;font-weight:700;line-height:1.3;color:#111827">${e(edition.title)}</p>
  <p style="margin:0 0 16px;line-height:1.7;color:#374151">${e(opening)}</p>
  ${button("Read the full story")}`
    : `${button("Read the full edition")}
${moodHtml}

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px">${regionsHtml}
  </table>`;

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(edition.title)}</title></head>
<body style="margin:0;background:#f3f4f6">
<span style="display:none;max-height:0;overflow:hidden">${e(story ? edition.oneMinute[0] : edition.dek)}</span>
<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;padding:32px 20px;color:#111827;background:#ffffff">
  <p style="margin:0 0 6px;color:#1d4ed8;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase">The Observer · ${e(kicker)}</p>
  <h1 style="margin:0 0 12px;font-size:26px;line-height:1.25">${e(edition.title)}</h1>
  <p style="margin:0 0 20px;font-size:16px;line-height:1.6;color:#4b5563">${e(edition.dek)}</p>
${middleHtml}
${watchHtml}${blogHtml}
  <p style="margin:28px 0 0"><a href="${e(url)}" style="color:#1d4ed8;font-weight:700">Read the full edition, with sources and data →</a></p>

  <p style="margin:36px 0 0;padding-top:16px;border-top:1px solid #e5e7eb;color:#9ca3af;font-size:12px;line-height:1.6">
    Written by an AI agent from public data and news, and reviewed by Javier Audibert before it is sent. General commentary, not investment advice or a recommendation to buy or sell anything.<br>
    You are getting this because you subscribed at financeplots.com. <a href="${UNSUBSCRIBE}" style="color:#6b7280">Unsubscribe</a>
  </p>
</div>
</body></html>`;

  const readLine = `Read the full ${story ? "story" : "edition"}${minutes ? ` (or listen, ${minutes} min)` : ""}: ${url}`;
  const moodLines = [`Market mood: ${edition.mood.label}${moodChange ? ` (${moodChange})` : ""}`, edition.mood.explanation, ""];
  const middleText = story
    ? [
        ...moodLines,
        "THE WEEK IN ONE MINUTE",
        ...edition.oneMinute.map((s) => `- ${s}`),
        "",
        ...(edition.numberOfTheWeek
          ? ["NUMBER OF THE WEEK", `${edition.numberOfTheWeek.figure}: ${edition.numberOfTheWeek.caption}`, ""]
          : []),
        "THIS WEEK'S STORY",
        opening,
        "",
        readLine,
        "",
      ]
    : [
        readLine,
        "",
        ...moodLines,
        ...edition.regions.flatMap((r) => [`${(REGION_NAMES[r.region] ?? r.region).toUpperCase()}: ${r.headline}`, r.summary, ""]),
      ];

  const text = [
    `THE OBSERVER · ${kicker}`,
    "",
    edition.title,
    "",
    edition.dek,
    "",
    ...middleText,
    ...(edition.watchNextWeek.length ? ["ON THE CALENDAR NEXT WEEK", ...edition.watchNextWeek.map((w) => `- ${w}`), ""] : []),
    ...(articles.length ? ["NEW ON THE FINANCEPLOTS BLOG", ...articles.flatMap((a) => [`- ${a.title}`, `  ${articleUrl(a, site)}`]), ""] : []),
    "Written by an AI agent from public data and news, and reviewed by Javier Audibert before it is sent. General commentary, not investment advice or a recommendation to buy or sell anything.",
    `Unsubscribe: ${UNSUBSCRIBE}`,
    "",
  ].join("\n");

  return {
    subject: `The Observer: ${edition.title}`,
    previewText: story ? edition.oneMinute[0] : edition.dek,
    html,
    text,
  };
}
