import { Link } from "@/i18n/navigation";
import ToolFeedback from "@/components/ToolFeedback";

const ALL_TOOLS: { slug: string; icon: string; name: string }[] = [
  { slug: "financial-planner",         icon: "🗺️", name: "Personal Financial Planner" },
  { slug: "financial-planner-company", icon: "🏢", name: "Financial Journey — Companies" },
  { slug: "cfo-pack",                  icon: "🧾", name: "Trial Balance → CFO Pack (beta)" },
  { slug: "break-even",                icon: "⚖️", name: "Break-Even Analysis" },
  { slug: "financial-model",           icon: "📈", name: "5-Year Financial Model" },
  { slug: "annual-budget",             icon: "💰", name: "Annual Budget" },
  { slug: "cash-flow",                 icon: "💧", name: "13-Week Cash Flow Forecast" },
  { slug: "valuation",                 icon: "🏢", name: "Business Valuation" },
  { slug: "cap-table",                 icon: "🥧", name: "Cap Table & Dilution" },
  { slug: "pitch-deck",                icon: "🎯", name: "Pitch Deck Builder" },
  { slug: "lending",                   icon: "🏦", name: "Lending Calculator" },
  { slug: "take-home-pay",             icon: "🧾", name: "Take-Home Pay" },
  { slug: "personal-budget",           icon: "💸", name: "Personal Budget" },
  { slug: "compound-interest",         icon: "💹", name: "Compound Interest" },
  { slug: "investment-return",         icon: "📐", name: "Investment Return (XIRR)" },
  { slug: "life-plan",                 icon: "🧭", name: "Life Plan" },
  { slug: "stocks",                    icon: "📈", name: "Stocks" },
  { slug: "company-map",               icon: "🌍", name: "Company Map" },
  { slug: "bull-or-bear",              icon: "🐂", name: "Bull or Bear? (game)" },
  { slug: "bookkeeping",               icon: "📒", name: "Bookkeeping Playground" },
  { slug: "portfolio-analysis",        icon: "📊", name: "Portfolio Analysis" },
  { slug: "stock-comparison",          icon: "📉", name: "Stock Comparison" },
  { slug: "stock-analysis",            icon: "📈", name: "Stock Analysis" },
  { slug: "stock-screener",            icon: "🔎", name: "Stock Screener" },
];

// Map each tool to 3 related slugs
const RELATED: Record<string, string[]> = {
  "financial-planner":         ["life-plan", "personal-budget", "compound-interest"],
  "financial-planner-company": ["break-even", "cash-flow", "valuation"],
  "break-even":                ["bookkeeping", "financial-model", "cash-flow"],
  "financial-model":           ["break-even", "annual-budget", "valuation"],
  "annual-budget":             ["financial-model", "cash-flow", "financial-planner-company"],
  "cash-flow":                 ["annual-budget", "break-even", "financial-planner-company"],
  "valuation":                 ["financial-model", "break-even", "financial-planner-company"],
  "cap-table":                 ["pitch-deck", "valuation", "financial-model"],
  "pitch-deck":                ["cap-table", "valuation", "financial-model"],
  "lending":                   ["financial-planner", "compound-interest", "personal-budget"],
  "take-home-pay":             ["personal-budget", "compound-interest", "financial-planner"],
  "personal-budget":           ["take-home-pay", "financial-planner", "compound-interest"],
  "compound-interest":         ["investment-return", "personal-budget", "lending"],
  "investment-return":         ["compound-interest", "portfolio-analysis", "stocks"],
  "life-plan":                 ["take-home-pay", "personal-budget", "lending"],
  "stocks":                    ["company-map", "bull-or-bear", "compound-interest"],
  "company-map":               ["stocks", "stock-screener", "stock-comparison"],
  "bull-or-bear":              ["compound-interest", "investment-return", "stocks"],
  "bookkeeping":               ["cfo-pack", "break-even", "cash-flow"],
  "cfo-pack":                  ["break-even", "cash-flow", "valuation"],
  "portfolio-analysis":        ["stocks", "stock-comparison", "stock-screener"],
  "stock-comparison":          ["stocks", "stock-analysis", "stock-screener"],
  "stock-analysis":            ["stock-screener", "stock-comparison", "portfolio-analysis"],
  "stock-screener":            ["stock-analysis", "stock-comparison", "portfolio-analysis"],
};

export default function RelatedTools({ current }: { current: string }) {
  const slugs = RELATED[current] ?? [];
  const tools = slugs
    .map(s => ALL_TOOLS.find(t => t.slug === s))
    .filter(Boolean) as { slug: string; icon: string; name: string }[];

  return (
    <section className="border-t border-gray-800 mt-12 pt-10 px-6 pb-16 max-w-5xl mx-auto">
      {/* Every tool page renders this block, so the "Was this tool useful?" thumbs live here. */}
      <ToolFeedback tool={current} />
      {tools.length > 0 && <p className="text-xs font-bold uppercase tracking-widest text-blue-400 mb-5">Also try</p>}
      <div className="flex flex-wrap gap-3">
        {tools.map(tool => (
          <Link
            key={tool.slug}
            href={`/tools/${tool.slug}`}
            className="flex items-center gap-2 bg-[#0d1426] border border-gray-700 hover:border-blue-500 text-gray-300 hover:text-white px-5 py-3 rounded-xl text-sm font-semibold transition"
          >
            <span>{tool.icon}</span>
            <span>{tool.name}</span>
            <span className="text-gray-500 ml-1">→</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
