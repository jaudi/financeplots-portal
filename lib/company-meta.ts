import type { FinancialHistory } from "@/lib/edgar";
import { formatUsd } from "@/lib/income-flow";

// The <title> and meta description of a company page (2026-12-18, for search).
// People search for "Apple revenue", "AAPL free cash flow" or "Apple financials",
// not "price history and key figures", so a page with SEC history leads with
// what it shows that a quote page doesn't: years of reported figures, charted.
// The description quotes the company's own latest figures, so every page's
// snippet is different (identical template text reads as thin content).
//
// Same neutrality as the page (CLAUDE.md, UK MAR): reported facts only, "against"
// rather than "up/down", no verdict words.

export interface CompanyMeta {
  title: string;
  description: string;
}

export function companyMeta(
  name: string,
  ticker: string,
  history: FinancialHistory | null,
  indexLabel?: string,
): CompanyMeta {
  const against = indexLabel ? `against the ${indexLabel}` : "against the rest of its index";
  const years = history?.years ?? [];
  const latest = years.at(-1);
  if (!history || years.length < 3 || !latest || latest.revenue === null) {
    return {
      title: `${name} (${ticker}) — Price History and Key Figures`,
      description: `${name}: share price history, valuation, profitability, debt and growth figures, each shown ${against}. Figures only — not a recommendation.`,
    };
  }

  const fy = (end: string) => `FY${end.slice(0, 4)}`;
  const first = years.find((y) => y.revenue !== null);
  const parts = [`${name} reported revenue of ${formatUsd(latest.revenue)} in ${fy(latest.end)}`];
  if (first && first !== latest && first.revenue !== null) parts[0] += `, against ${formatUsd(first.revenue)} in ${fy(first.end)}`;
  if (latest.netIncome !== null) parts.push(`net profit was ${formatUsd(latest.netIncome)}`);

  return {
    title: `${name} (${ticker}) Financials: ${years.length}-Year Revenue & Profit Charts`,
    description: `${parts.join("; ")}. ${years.length} years from its 10-K filings, charted, plus valuation, profitability and debt ratios ${against}. Figures only — not a recommendation.`,
  };
}
