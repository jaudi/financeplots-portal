import { describe, expect, it } from "vitest";
import { companyMeta } from "@/lib/company-meta";
import type { FinancialHistory, HistoryYear } from "@/lib/edgar";

const year = (end: string, revenue: number | null, netIncome: number | null): HistoryYear => ({
  end, revenue, netIncome, operatingCashFlow: null, capex: null, freeCashFlow: null, cash: null, debt: null,
});

const history = (years: HistoryYear[]): FinancialHistory => ({
  cik: "0000320193",
  years,
  available: { revenue: true, netIncome: true, cashFlow: false, balance: false },
  source: "https://www.sec.gov/",
});

describe("companyMeta", () => {
  it("leads with reported figures when the page has SEC history", () => {
    const m = companyMeta(
      "Apple Inc.",
      "AAPL",
      history([year("2024-09-28", 391e9, 93.7e9), year("2025-09-27", 416e9, 112e9), year("2026-09-26", 479e9, 132e9)]),
      "S&P 500",
    );
    expect(m.title).toBe("Apple Inc. (AAPL) Financials: 3-Year Revenue & Profit Charts");
    expect(m.description).toBe(
      "Apple Inc. reported revenue of $479bn in FY2026, against $391bn in FY2024; net profit was $132bn. " +
        "3 years from its 10-K filings, charted, plus valuation, profitability and debt ratios against the S&P 500. " +
        "Figures only — not a recommendation.",
    );
  });

  it("keeps the generic title without at least three years of history", () => {
    const m = companyMeta("Santander", "SAN.MC", null, "IBEX 35");
    expect(m.title).toBe("Santander (SAN.MC) — Price History and Key Figures");
    expect(m.description).toContain("against the IBEX 35");
    expect(companyMeta("X", "X", history([year("2025-12-31", 1e9, 1e8), year("2026-12-31", 2e9, 2e8)])).title).toContain("Price History");
  });

  it("uses no verdict or direction words", () => {
    const { title, description } = companyMeta("A", "A", history([year("2024-12-31", 5e9, -1e9), year("2025-12-31", 4e9, 1e9), year("2026-12-31", 3e9, 2e9)]));
    expect(`${title} ${description}`).not.toMatch(/\b(up|down|grew|fell|strong|weak|good|bad|buy|sell)\b/i);
  });
});
