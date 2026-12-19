import { describe, expect, it } from "vitest";
import { buildSchedule, monthlyPayment, overpaymentPlan, termMonths } from "@/lib/calculators";
import { multiLoanPlan, payoffOrder, runLoans } from "@/lib/multi-loan";

describe("a term in years and months", () => {
  it("counts the payments in a remaining term such as 18 years 7 months", () => {
    expect(termMonths(18 + 7 / 12)).toBe(223);
    expect(termMonths(25)).toBe(300);
    expect(buildSchedule(0.045, 18 + 7 / 12, 150_000)).toHaveLength(223);
  });

  it("prices the payment on the months left (worked from the annuity formula)", () => {
    const i = 0.0325 / 12;
    const expected = (150_000 * i) / (1 - (1 + i) ** -223);
    expect(monthlyPayment(0.0325, 18 + 7 / 12, 150_000)).toBeCloseTo(expected, 8);
    const s = buildSchedule(0.0325, 18 + 7 / 12, 150_000);
    expect(s.at(-1)!.balance).toBeCloseTo(0, 6);
  });

  it("lets overpaying work on a part-year term", () => {
    const p = overpaymentPlan(0.04, 10 + 5 / 12, 80_000, 200);
    expect(p.yearly).toHaveLength(11);
    expect(p.months).toBeLessThan(125);
    expect(p.monthsSaved).toBe(125 - p.months);
  });
});

describe("several loans", () => {
  it("on their own schedules, each loan is the single-loan calculator", () => {
    const plan = multiLoanPlan([
      { name: "Mortgage", balance: 180_000, ratePct: 3.2, months: 22 * 12 },
      { name: "Car", balance: 12_000, ratePct: 7.9, months: 48 },
    ]);
    expect(plan.payments[0]).toBeCloseTo(monthlyPayment(0.032, 22, 180_000), 8);
    expect(plan.payments[1]).toBeCloseTo(monthlyPayment(0.079, 4, 12_000), 8);
    expect(plan.totalMonthlyPayment).toBeCloseTo(plan.payments[0] + plan.payments[1], 8);
    const mortgageInterest = buildSchedule(0.032, 22, 180_000).reduce((s, r) => s + r.interest, 0);
    expect(plan.baseline.loans[0].interest).toBeCloseTo(mortgageInterest, 4);
    expect(plan.baseline.loans[0].monthsToClear).toBe(264);
    expect(plan.baseline.loans[1].monthsToClear).toBe(48);
    expect(plan.baseline.months).toBe(264);
  });

  it("with one loan, paying extra matches the overpayment calculator", () => {
    const run = runLoans([{ balance: 200_000, ratePct: 4.5, months: 300 }], 250, "highest_rate");
    const op = overpaymentPlan(0.045, 25, 200_000, 250);
    expect(run.months).toBe(op.months);
    expect(run.totalInterest).toBeCloseTo(op.totalInterest, 4);
  });

  it("moves a cleared loan's payment on to the next (worked by hand at 0%)", () => {
    // A: 10,000 over 10 months (1,000/month); B: 5,000 over 5 months (1,000/month).
    // Paying 2,000 a month throughout: B clears in month 5, A owes 5,000, then
    // gets 2,000 a month — 3,000 after month 6, 1,000 after 7, cleared in month 8.
    const loans = [
      { name: "A", balance: 10_000, ratePct: 0, months: 10 },
      { name: "B", balance: 5_000, ratePct: 0, months: 5 },
    ];
    const plan = multiLoanPlan(loans);
    expect(plan.baseline.months).toBe(10);
    expect(plan.smallestBalance.months).toBe(8);
    expect(plan.smallestBalance.loans.map((l) => l.monthsToClear)).toEqual([8, 5]);
    expect(plan.smallestBalance.totalInterest).toBe(0);
  });

  it("orders the loans by rate or by balance", () => {
    const loans = [
      { balance: 9_000, ratePct: 5, months: 60 },
      { balance: 3_000, ratePct: 19.9, months: 36 },
      { balance: 1_500, ratePct: 9, months: 24 },
    ];
    expect(payoffOrder(loans, "highest_rate")).toEqual([1, 2, 0]);
    expect(payoffOrder(loans, "smallest_balance")).toEqual([2, 1, 0]);
  });

  it("paying extra shortens the time to debt-free and the interest under both orders", () => {
    const plan = multiLoanPlan(
      [
        { balance: 9_000, ratePct: 5, months: 60 },
        { balance: 3_000, ratePct: 19.9, months: 36 },
        { balance: 1_500, ratePct: 9, months: 24 },
      ],
      200,
    );
    for (const run of [plan.highestRate, plan.smallestBalance]) {
      expect(run.months).toBeLessThan(plan.baseline.months);
      expect(run.totalInterest).toBeLessThan(plan.baseline.totalInterest);
    }
    // Clearing the dearest loan first pays the least interest.
    expect(plan.highestRate.totalInterest).toBeLessThan(plan.smallestBalance.totalInterest);
    // Yearly balances start at today's and end at zero.
    expect(plan.highestRate.yearly[0]).toEqual([9_000, 3_000, 1_500]);
    expect(plan.highestRate.yearly.at(-1)).toEqual([0, 0, 0]);
  });

  it("clamps what it is given", () => {
    const plan = multiLoanPlan([{ balance: -5, ratePct: 500, months: 0 }, { balance: 1000, ratePct: 5, months: 99_999 }], -10);
    expect(plan.loans[0]).toMatchObject({ balance: 0, ratePct: 100, months: 1 });
    expect(plan.loans[1].months).toBe(600);
    expect(plan.extraMonthly).toBe(0);
    expect(plan.payments[0]).toBe(0);
    expect(plan.baseline.loans[0].monthsToClear).toBe(0);
  });
});
