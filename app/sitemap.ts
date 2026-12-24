import { MetadataRoute } from "next";
import { listEditions } from "@/lib/observer";
import { getUniverse } from "@/lib/universe";
import { SALARY_PAGES, salaryPath } from "@/lib/salary-pages";
import { MORTGAGE_PAGES, mortgagePath } from "@/lib/mortgage-pages";

const BASE = "https://www.financeplots.com";

const BLOG_SLUGS = [
  "5-year-financial-model",
  "ai-agents-accounting-finance",
  "annual-budget-guide",
  "bootstrapping-runway",
  "break-even-analysis-guide",
  "cash-flow-forecast-guide",
  "china-economy-long-game",
  "claude-artifacts-vs-power-bi",
  "claude-products-guide",
  "confirmation-bias-executives-startups",
  "control-is-the-whole-game",
  "dcf-valuation-guide",
  "ecb-rate-hike-mistake",
  "famous-investor-playbooks",
  "finance-dashboard-problem",
  "financeplots-2026-year-in-review",
  "financeplots-mcp-claude",
  "financial-forecasting",
  "how-to-read-company-ratios",
  "howard-marks-market-cycles",
  "ifrs-ias-standards-guide",
  "investment-portfolio-analysis",
  "junior-sipp-kids",
  "personal-budget-guide",
  "powerbi-vs-streamlit",
  "python-for-streamlit",
  "real-assets-balance-sheets-opportunities",
  "roce-margin-turnover",
  "start-business-uk",
  "strategy-models-balanced-scorecard",
  "uk-pension-savings",
  "us-10y-yield-equity-risk-premium",
  "value-vs-growth-investing",
];

const TOOL_SLUGS = [
  "annual-budget",
  "bookkeeping",
  "break-even",
  "bull-or-bear",
  "cap-table",
  "cash-flow",
  "cfo-pack",
  "company-map",
  "compound-interest",
  "financial-model",
  "financial-planner",
  "financial-planner-company",
  "investment-return",
  "lending",
  "life-plan",
  "macro-dashboard",
  "personal-budget",
  "pitch-deck",
  "portfolio-analysis",
  "stock-analysis",
  "stock-screener",
  "stock-comparison",
  "stocks",
  "take-home-pay",
  "valuation",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages = [
    { url: BASE, priority: 1.0, changeFrequency: "weekly" as const },
    { url: `${BASE}/tools`, priority: 0.9, changeFrequency: "weekly" as const },
    { url: `${BASE}/tools/personal`, priority: 0.9, changeFrequency: "weekly" as const },
    { url: `${BASE}/tools/business`, priority: 0.9, changeFrequency: "weekly" as const },
    { url: `${BASE}/blog`, priority: 0.8, changeFrequency: "weekly" as const },
    { url: `${BASE}/observer`, priority: 0.8, changeFrequency: "weekly" as const },
    { url: `${BASE}/glossary`, priority: 0.6, changeFrequency: "monthly" as const },
    { url: `${BASE}/mcp`, priority: 0.7, changeFrequency: "monthly" as const },
    { url: `${BASE}/es/mcp`, priority: 0.6, changeFrequency: "monthly" as const },
    { url: `${BASE}/quiz`, priority: 0.5, changeFrequency: "monthly" as const },
    { url: `${BASE}/about`, priority: 0.6, changeFrequency: "yearly" as const },
    { url: `${BASE}/es`, priority: 0.9, changeFrequency: "weekly" as const },
    { url: `${BASE}/es/tools`, priority: 0.8, changeFrequency: "weekly" as const },
    { url: `${BASE}/es/tools/personal`, priority: 0.8, changeFrequency: "weekly" as const },
    { url: `${BASE}/es/tools/business`, priority: 0.8, changeFrequency: "weekly" as const },
    { url: `${BASE}/es/blog`, priority: 0.7, changeFrequency: "weekly" as const },
  ];

  const blogPages = BLOG_SLUGS.flatMap((slug) => [
    { url: `${BASE}/blog/${slug}`, priority: 0.7, changeFrequency: "monthly" as const },
    { url: `${BASE}/es/blog/${slug}`, priority: 0.6, changeFrequency: "monthly" as const },
  ]);

  const toolPages = TOOL_SLUGS.flatMap((slug) => [
    { url: `${BASE}/tools/${slug}`, priority: 0.8, changeFrequency: "monthly" as const },
    { url: `${BASE}/es/tools/${slug}`, priority: 0.7, changeFrequency: "monthly" as const },
  ]);

  // English only: the /es copies of editions are the same page with a canonical to /observer.
  const observerPages = listEditions().map((e) => ({
    url: `${BASE}/observer/${e.slug}`,
    priority: 0.7,
    changeFrequency: "yearly" as const,
    lastModified: new Date(e.date),
  }));

  // Company pages for US-listed index members: the ones that can carry ten years
  // of SEC history, which is what makes them indexable (a page without it is
  // noindex — see app/[locale]/tools/stocks/[ticker]/page.tsx). English only.
  const universes = await Promise.all([getUniverse("sp500"), getUniverse("nasdaq100")]);
  const usTickers = [...new Set(universes.flatMap((u) => u?.companies.map((c) => c.ticker) ?? []))].filter((t) => !t.includes(".")).sort();
  const companyPages = usTickers.map((t) => ({
    url: `${BASE}/tools/stocks/${encodeURIComponent(t)}`,
    priority: 0.5,
    changeFrequency: "weekly" as const,
  }));

  // "£45,000 after tax" pages (lib/salary-pages.ts). English only: the /es copy
  // has an English canonical.
  const salaryPages = SALARY_PAGES.map((s) => ({
    url: `${BASE}${salaryPath(s)}`,
    priority: 0.6,
    changeFrequency: "yearly" as const,
  }));

  // "£200,000 mortgage" pages (lib/mortgage-pages.ts). English only, like the salary pages.
  const mortgagePages = MORTGAGE_PAGES.map((a) => ({
    url: `${BASE}${mortgagePath(a)}`,
    priority: 0.6,
    changeFrequency: "yearly" as const,
  }));

  const pages = [
    ...staticPages,
    ...blogPages,
    ...observerPages,
    ...toolPages,
    ...salaryPages,
    ...mortgagePages,
    ...companyPages,
  ];
  const listed = new Set(pages.map((p) => p.url));

  return pages.map((page: { url: string; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"]; priority: number; lastModified?: Date }) => {
    const languages = languagePair(page.url, listed);
    return {
      url: page.url,
      // Only a real date: every page used to say "changed now" on every crawl,
      // which teaches Google to ignore lastmod for the whole site.
      ...(page.lastModified && { lastModified: page.lastModified }),
      changeFrequency: page.changeFrequency,
      priority: page.priority,
      // hreflang in the sitemap, as on the pages themselves (lib/page-metadata.ts).
      ...(languages && { alternates: { languages } }),
    };
  });
}

/** The en/es/x-default alternates of a sitemap URL, when both language
 *  versions are listed. English-only pages (salary, mortgage, company pages,
 *  Observer editions) have no /es entry here, so they get none. */
function languagePair(url: string, listed: Set<string>): Record<string, string> | null {
  const path = url.slice(BASE.length);
  const isEs = path === "/es" || path.startsWith("/es/");
  const enPath = isEs ? path.slice(3) : path;
  const en = `${BASE}${enPath}`;
  const es = `${BASE}/es${enPath}`;
  if (!listed.has(en) || !listed.has(es)) return null;
  return { en, es, "x-default": en };
}
