import { describe, expect, it } from "vitest";
import { monthlyPayment } from "@/lib/calculators";
import { callTool } from "./mcp-client";

describe("loan_repayment — a mortgage already running", () => {
  it("takes the time left in years and months", async () => {
    const r = await callTool("loan_repayment", { amount: 150_000, annual_rate_pct: 3.25, years: 18, months: 7, chart: false });
    expect(r.isError).toBe(false);
    expect(r.json.monthly_payment).toBe(Math.round(monthlyPayment(0.0325, 18 + 7 / 12, 150_000) * 100) / 100);
    expect(r.json.months_to_repay).toBe(223);
    expect(r.json.yearly).toHaveLength(19);
    expect(r.json.yearly.at(-1).closing_balance).toBeCloseTo(0, 2);
  });

  it("accepts months alone, and refuses no term at all", async () => {
    const r = await callTool("loan_repayment", { amount: 3_000, annual_rate_pct: 0, years: 0, months: 6, chart: false });
    expect(r.json.monthly_payment).toBe(500);
    const none = await callTool("loan_repayment", { amount: 3_000, annual_rate_pct: 5, years: 0, chart: false });
    expect(none.isError).toBe(true);
  });

  it("keeps whole-year answers unchanged", async () => {
    const r = await callTool("loan_repayment", { amount: 200_000, annual_rate_pct: 5, years: 25, chart: false });
    expect(r.json.monthly_payment).toBe(1169.18);
    expect(r.json.yearly).toHaveLength(25);
  });
});

describe("multiple_loans", () => {
  const loans = [
    { name: "Mortgage", balance: 180_000, annual_rate_pct: 3.2, years: 22 },
    { name: "Car", balance: 12_000, annual_rate_pct: 7.9, years: 4 },
    { name: "Personal", balance: 5_000, annual_rate_pct: 9.5, years: 2, months: 6 },
  ];

  it("adds up the loans, each at its own rate and time left", async () => {
    const r = await callTool("multiple_loans", { loans, chart: false });
    expect(r.isError).toBe(false);
    const j = r.json;
    expect(j.loans.map((l: { monthly_payment: number }) => l.monthly_payment)).toEqual([
      Math.round(monthlyPayment(0.032, 22, 180_000) * 100) / 100,
      Math.round(monthlyPayment(0.079, 4, 12_000) * 100) / 100,
      Math.round(monthlyPayment(0.095, 2.5, 5_000) * 100) / 100,
    ]);
    expect(j.loans[2].months_left).toBe(30);
    expect(j.total_balance).toBe(197_000);
    expect(j.months_to_debt_free).toBe(264);
    expect(j.yearly[0]).toMatchObject({ year: 0, balances: [180_000, 12_000, 5_000], total: 197_000 });
    expect(j.tool_page).toContain("tab=loans");
  });

  it("measures both orders with an extra payment, as effects", async () => {
    const j = (await callTool("multiple_loans", { loans, extra_monthly_payment: 300, chart: false })).json;
    const s = j.same_monthly_total;
    expect(s.monthly_total).toBeCloseTo(j.total_monthly_payment + 300, 2);
    expect(s.highest_rate_first.order).toEqual(["Personal", "Car", "Mortgage"]);
    expect(s.smallest_balance_first.order).toEqual(["Personal", "Car", "Mortgage"]);
    for (const k of ["highest_rate_first", "smallest_balance_first"]) {
      expect(s[k].months_saved).toBeGreaterThan(0);
      expect(s[k].interest_saved).toBeGreaterThan(0);
    }
    expect(JSON.stringify(j)).not.toMatch(/you should|we recommend|best option/i);
  });

  it("refuses a loan with no time left", async () => {
    const r = await callTool("multiple_loans", { loans: [{ balance: 1000, annual_rate_pct: 5, years: 0 }] });
    expect(r.isError).toBe(true);
  });
});
