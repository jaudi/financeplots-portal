import { describe, expect, it } from "vitest";
import { buildSchedule, monthlyPayment } from "@/lib/calculators";
import { compareMortgages, compareOffer, lowestIndex } from "@/lib/mortgage-compare";

describe("comparing mortgage offers", () => {
  it("counts a fee paid up front in the period's cost (worked by hand at 0%)", () => {
    // £200,000 over 10 years at 0%: £1,666.67 a month; after 2 years £40,000
    // paid and £160,000 owed, so the 2-year cost is just the £1,200 fee.
    const r = compareOffer(200_000, { ratePct: 0, months: 120, fees: 1_200, addFees: false }, 24);
    expect(r.monthlyPayment).toBeCloseTo(1_666.67, 2);
    expect(r.periodPaid).toBeCloseTo(40_000, 6);
    expect(r.balanceAtEnd).toBeCloseTo(160_000, 6);
    expect(r.periodCost).toBeCloseTo(1_200, 6);
    expect(r.totalCost).toBeCloseTo(201_200, 6);
  });

  it("counts a fee added to the mortgage through the balance still owed", () => {
    // Borrowing £201,200: £1,676.67 a month, £40,240 paid in 2 years, £160,960
    // owed — £39,040 of the £200,000 repaid, so the cost is again £1,200.
    const r = compareOffer(200_000, { ratePct: 0, months: 120, fees: 1_200, addFees: true }, 24);
    expect(r.borrowed).toBe(201_200);
    expect(r.periodCost).toBeCloseTo(1_200, 6);
    expect(r.totalCost).toBeCloseTo(201_200, 6);
  });

  it("is interest plus fees over the period, at a real rate", () => {
    const r = compareOffer(250_000, { ratePct: 4.19, months: 300, fees: 999, addFees: false }, 60);
    const s = buildSchedule(0.0419, 25, 250_000).slice(0, 60);
    expect(r.monthlyPayment).toBeCloseTo(monthlyPayment(0.0419, 25, 250_000), 8);
    expect(r.periodCost).toBeCloseTo(s.reduce((a, x) => a + x.interest, 0) + 999, 4);
    expect(r.yearly).toHaveLength(26);
    expect(r.yearly.at(-1)).toBe(0);
  });

  it("stops the period at the end of a shorter term", () => {
    const r = compareOffer(100_000, { ratePct: 5, months: 18, fees: 0, addFees: false }, 60);
    expect(r.periodMonths).toBe(18);
    expect(r.balanceAtEnd).toBeCloseTo(0, 6);
    expect(r.periodCost).toBeCloseTo(r.totalInterest, 6);
  });

  it("puts a cheaper rate with a fee against a dearer one without", () => {
    const [a, b] = compareMortgages(
      250_000,
      [
        { name: "A", ratePct: 4.19, months: 300, fees: 999, addFees: false },
        { name: "B", ratePct: 4.49, months: 300, fees: 0, addFees: false },
      ],
      24,
    );
    expect(a.monthlyPayment).toBeLessThan(b.monthlyPayment);
    expect(lowestIndex([a.periodCost, b.periodCost])).toBe(0);
    expect(lowestIndex([5, 5])).toBe(0);
  });
});
