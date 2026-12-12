import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CONFIRM_DAYS,
  confirmationEmail,
  confirmationParams,
  confirmationUrl,
  normaliseEmail,
  signingKey,
  verifyConfirmation,
} from "@/lib/newsletter";
import { blogArticlesBetween, broadcastName, editionEmail, formatDate, UNSUBSCRIBE } from "../scripts/observer/email.mjs";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import type { Edition } from "@/lib/observer";

const REGION_HEADLINE = (e: Edition) => e.regions[0].headline;
const KEY = "test-key";
const NOW = Date.UTC(2026, 10, 2, 12);

describe("normaliseEmail", () => {
  it("trims and lower-cases", () => {
    expect(normaliseEmail("  Ana@Example.COM ")).toBe("ana@example.com");
  });
  it("refuses what can't be an address", () => {
    for (const bad of ["", "ana", "ana@", "@example.com", "ana@example", "a b@example.com", "<a>@x.com", 42, null]) {
      expect(normaliseEmail(bad)).toBeNull();
    }
    expect(normaliseEmail("a".repeat(250) + "@x.com")).toBeNull();
  });
});

describe("confirmation links", () => {
  const params = confirmationParams("ana@example.com", KEY, NOW);

  it("verify for the address they were made for", () => {
    expect(verifyConfirmation(params, KEY, NOW)).toEqual({ ok: true, email: "ana@example.com" });
  });

  it(`expire after ${CONFIRM_DAYS} days`, () => {
    expect(verifyConfirmation(params, KEY, NOW + (CONFIRM_DAYS - 0.5) * 86400_000).ok).toBe(true);
    expect(verifyConfirmation(params, KEY, NOW + (CONFIRM_DAYS + 0.5) * 86400_000)).toEqual({ ok: false, reason: "expired" });
  });

  it("can't be moved to another address, extended or forged", () => {
    const other = Buffer.from("eve@example.com").toString("base64url");
    expect(verifyConfirmation({ ...params, e: other }, KEY, NOW)).toEqual({ ok: false, reason: "invalid" });
    expect(verifyConfirmation({ ...params, x: String(Number(params.x) + 86400) }, KEY, NOW)).toEqual({ ok: false, reason: "invalid" });
    expect(verifyConfirmation(params, "another-key", NOW)).toEqual({ ok: false, reason: "invalid" });
    expect(verifyConfirmation({ ...params, t: params.t.slice(0, -2) }, KEY, NOW)).toEqual({ ok: false, reason: "invalid" });
    expect(verifyConfirmation({ e: params.e }, KEY, NOW)).toEqual({ ok: false, reason: "invalid" });
  });

  it("an expired forgery is 'invalid', not 'expired'", () => {
    const old = confirmationParams("ana@example.com", "another-key", NOW - 30 * 86400_000);
    expect(verifyConfirmation(old, KEY, NOW)).toEqual({ ok: false, reason: "invalid" });
  });

  it("point at the confirm page in the visitor's language", () => {
    expect(confirmationUrl("ana@example.com", "en", KEY, undefined, NOW)).toMatch(
      /^https:\/\/www\.financeplots\.com\/observer\/confirm\?e=[\w-]+&x=\d+&t=[\w-]+$/,
    );
    expect(confirmationUrl("ana@example.com", "es", KEY, undefined, NOW)).toMatch(/^https:\/\/www\.financeplots\.com\/es\/observer\/confirm\?/);
  });

  it("use NEWSLETTER_SECRET, else a key derived from the Resend key, else none", () => {
    expect(signingKey({ NEWSLETTER_SECRET: "s", RESEND_API_KEY: "r" })).toBe("s");
    expect(signingKey({ RESEND_API_KEY: "r" })).toBe("newsletter:r");
    expect(signingKey({})).toBeNull();
  });
});

describe("confirmation email", () => {
  it("carries the link, in both languages", () => {
    const link = "https://www.financeplots.com/observer/confirm?e=a&x=1&t=b";
    for (const locale of ["en", "es"] as const) {
      const mail = confirmationEmail(locale, link);
      expect(mail.html).toContain(link.replace(/&/g, "&amp;"));
      expect(mail.text).toContain(link);
    }
    expect(confirmationEmail("es", link).subject).toMatch(/Confirma/);
  });
});

describe("edition email", () => {
  const dir = path.join(process.cwd(), "content", "observer");
  const latest = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort().at(-1)!;
  const edition: Edition = JSON.parse(fs.readFileSync(path.join(dir, latest), "utf8"));
  const mail = editionEmail(edition);

  it("links to the edition and carries the unsubscribe link in both parts", () => {
    const url = `https://www.financeplots.com/observer/${edition.slug}`;
    expect(mail.html).toContain(url);
    expect(mail.text).toContain(url);
    expect(mail.html).toContain(`href="${UNSUBSCRIBE}"`);
    expect(mail.text).toContain(UNSUBSCRIBE);
    expect(mail.subject).toBe(`The Observer: ${edition.title}`);
  });

  it("labels a special edition in place of the week", () => {
    expect(mail.text).toContain(edition.special ? `${edition.special} · ` : "Week of ");
    const special = editionEmail({ ...edition, special: "Special edition: US midterms" });
    expect(special.html).toContain("The Observer · Special edition: US midterms · ");
    expect(special.text).toContain("THE OBSERVER · Special edition: US midterms · ");
    expect(special.text).not.toContain("Week of");
  });

  it("says it is not investment advice", () => {
    expect(mail.html).toMatch(/not investment advice/);
    expect(mail.text).toMatch(/not investment advice/);
  });

  it("escapes what the agent wrote", () => {
    // The earlier format, where region headlines reach the email.
    const hostile = {
      ...edition,
      oneMinute: undefined,
      title: `<script>alert(1)</script>`,
      regions: edition.regions.map((r) => ({ ...r, headline: `A & B "quoted"` })),
    };
    const html = editionEmail(hostile).html;
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("A &amp; B &quot;quoted&quot;");
  });

  it("names the broadcast after the edition, so each is sent once", () => {
    expect(broadcastName(edition)).toBe(`observer-${edition.slug}`);
  });

  it("adds the week's new blog articles, and nothing when there are none", () => {
    expect(mail.html).not.toContain("New on the FinancePlots blog");
    const articles = [{ slug: "start-business-uk", title: "Start <a> business", description: "Eight steps & a calendar" }];
    const withBlog = editionEmail(edition, { articles });
    expect(withBlog.html).toContain("New on the FinancePlots blog");
    expect(withBlog.html).toContain('href="https://www.financeplots.com/blog/start-business-uk"');
    expect(withBlog.html).toContain("Start &lt;a&gt; business");
    expect(withBlog.html).toContain("Eight steps &amp; a calendar");
    expect(withBlog.text).toContain("NEW ON THE FINANCEPLOTS BLOG");
    expect(withBlog.text).toContain("https://www.financeplots.com/blog/start-business-uk");
  });

  it("picks posts published since the previous edition, before this one", () => {
    const posts = [
      { slug: "a", published: "2026-11-22" },
      { slug: "b", published: "2026-11-20" },
      { slug: "c", published: "2026-11-15" },
      { slug: "d", published: "2026-11-14" },
      { slug: "e" },
    ];
    expect(blogArticlesBetween(posts, "2026-11-15", "2026-11-22").map((p: { slug: string }) => p.slug)).toEqual(["b", "c"]);
    expect(blogArticlesBetween(undefined, "2026-11-15", "2026-11-22")).toEqual([]);
  });

  it("dates each new blog post the same in both languages", () => {
    const dated = (m: typeof en) =>
      Object.fromEntries((m.blog.articles as { slug: string; published?: string }[]).filter((a) => a.published).map((a) => [a.slug, a.published]));
    expect(dated(es as typeof en)).toEqual(dated(en));
    for (const d of Object.values(dated(en))) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  describe("story format", () => {
    const story: Edition = {
      ...edition,
      mood: { label: "Nervous", explanation: "The VIX eased." },
      previousMood: { label: "Risk-off", date: "2026-12-06", fearAndGreed: 29 },
      oneMinute: ["US payrolls fell by 6,000.", "The ECB signalled a hike.", "The yen passed 160."],
      numberOfTheWeek: { figure: "−6,000", caption: "US jobs lost in November, against 90,000 expected." },
      forYou: ["Mortgage rates start from the [10-year yield](/tools/lending)."],
      body: "So the US [lost jobs](https://example.com/a) in November.\n\n## Why is the Fed hiking?\n\nBecause inflation.",
    };
    const mail = editionEmail(story);

    it("leads with the mood change, the week in one minute and the number of the week", () => {
      expect(mail.html).toContain("The week in one minute");
      expect(mail.html).toContain("▲ Towards risk-on from Risk-off last week");
      expect(mail.html).toContain("−6,000");
      expect(mail.text).toContain("- The yen passed 160.");
      expect(mail.previewText).toBe("US payrolls fell by 6,000.");
    });

    it("carries the story's opening as plain text and leaves the rest on the page", () => {
      expect(mail.html).toContain("So the US lost jobs in November.");
      expect(mail.html).not.toContain("example.com/a");
      expect(mail.html).not.toContain("Why is the Fed hiking?");
      expect(mail.html).toContain("Read the full story");
      expect(mail.html).not.toContain("10-year yield");
      expect(mail.html).not.toContain(REGION_HEADLINE(edition));
    });

    it("still says it is not investment advice", () => {
      expect(mail.html).toMatch(/not investment advice/);
      expect(mail.text).toMatch(/not investment advice/);
    });
  });

  it("reads dates as calendar dates", () => {
    expect(formatDate("2026-11-02")).toBe("2 November 2026");
    expect(formatDate("2026-01-01")).toBe("1 January 2026");
  });
});
