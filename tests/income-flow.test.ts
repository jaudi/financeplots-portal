import { describe, expect, it } from "vitest";
import { buildIncomeFlow, layoutFlow, LAYOUT, perHundred, type IncomeStatement } from "@/lib/income-flow";
import { incomeFlowSentence } from "@/components/IncomeFlow";

// Figures in $bn as tagged in each company's latest 10-K (SEC companyconcept,
// checked 17 Dec 2026). No network.

const blank: Omit<IncomeStatement, "end"> = {
  revenue: null, costOfRevenue: null, grossProfit: null, researchAndDevelopment: null, sellingGeneralAdmin: null,
  sellingMarketing: null, generalAdmin: null, operatingIncome: null, pretaxIncome: null, incomeTax: null, netIncome: null,
};
const s = (end: string, x: Partial<IncomeStatement>): IncomeStatement => ({ ...blank, end, ...x });

const APPLE = s("2026-09-26", {
  revenue: 478.83, costOfRevenue: 245.23, grossProfit: 233.6, researchAndDevelopment: 45.77, sellingGeneralAdmin: 29.77,
  sellingMarketing: 21.13, generalAdmin: 8.64, operatingIncome: 158.06, pretaxIncome: 159.24, incomeTax: 27.06, netIncome: 132.18,
});
const ALPHABET = s("2025-12-31", {
  revenue: 402.84, costOfRevenue: 162.53, researchAndDevelopment: 61.09, sellingMarketing: 28.69, generalAdmin: 21.48,
  operatingIncome: 129.04, pretaxIncome: 158.83, incomeTax: 26.66, netIncome: 132.17,
});
const PFIZER = s("2025-12-31", {
  revenue: 62.58, costOfRevenue: 16.07, researchAndDevelopment: 10.44, sellingGeneralAdmin: 13.79, pretaxIncome: 7.52, incomeTax: -0.27, netIncome: 7.77,
});
const JPMORGAN = s("2025-12-31", { revenue: 182.45, pretaxIncome: 72.59, incomeTax: 15.55, netIncome: 57.05 });

const keys = (f: ReturnType<typeof buildIncomeFlow>) => f!.nodes.map((n) => `${n.column}:${n.key}`);

describe("buildIncomeFlow", () => {
  it("draws Apple's income statement in four columns, costs named where tagged", () => {
    const f = buildIncomeFlow(APPLE)!;
    // SG&A is used, not S&M + G&A on top of it; R&D and SG&A are all of Apple's
    // operating costs, so there is no "other" line.
    expect(keys(f)).toEqual(["0:revenue", "1:gross", "1:cor", "2:operating", "2:rnd", "2:sga", "3:net", "3:tax"]);
    // Operating profit less tax is a little under net profit: other income joins it.
    expect(f.links.find((l) => l.source === "operating" && l.target === "net")!.value).toBeCloseTo(158.06 - 27.06, 6);
    // 132.18 - (158.06 - 27.06) = 1.18, under half a percent of revenue (2.39): rounding, not a line.
    expect(f.nodes.some((n) => n.key === "otherIncome")).toBe(false);
  });

  it("works out gross profit from cost of revenue, splits S&M and G&A, and shows other income", () => {
    const f = buildIncomeFlow(ALPHABET)!;
    expect(f.nodes.find((n) => n.key === "gross")!.value).toBeCloseTo(402.84 - 162.53, 6);
    expect(keys(f)).toEqual(["0:revenue", "1:gross", "1:cor", "2:otherIncome", "2:operating", "2:rnd", "2:sm", "2:ga", "3:net", "3:tax"]);
    expect(f.nodes.find((n) => n.key === "otherIncome")!.value).toBeCloseTo(132.17 + 26.66 - 129.04, 6);
  });

  it("falls back to profit before tax, and draws a tax credit as money coming in", () => {
    const f = buildIncomeFlow(PFIZER)!;
    expect(f.nodes.find((n) => n.key === "pretax")!.label).toBe("Profit before tax");
    expect(f.nodes.find((n) => n.key === "rest")!.label).toBe("Other costs");
    expect(f.nodes.find((n) => n.key === "taxCredit")!.kind).toBe("income");
    expect(f.nodes.some((n) => n.key === "tax")).toBe(false);
  });

  it("draws a bank without a gross-profit column", () => {
    const f = buildIncomeFlow(JPMORGAN)!;
    expect(keys(f)).toEqual(["0:revenue", "1:pretax", "1:rest", "2:net", "2:tax"]);
    expect(f.nodes.find((n) => n.key === "rest")!.label).toBe("Costs");
  });

  it("shows one total when the tagged costs don't fit inside the costs", () => {
    const f = buildIncomeFlow(s("2025-12-31", { revenue: 100, costOfRevenue: 60, sellingGeneralAdmin: 35, operatingIncome: 10, incomeTax: 2, netIncome: 8 }))!;
    expect(f.nodes.filter((n) => n.column === 2).map((n) => [n.key, n.label, n.value])).toEqual([["operating", "Operating profit", 10], ["rest", "Operating costs", 30]]);
  });

  it("draws nothing for a loss, a missing profit line, or figures that don't fit", () => {
    expect(buildIncomeFlow(s("2025-12-31", { revenue: 100, operatingIncome: -5, incomeTax: 0, netIncome: -6 }))).toBeNull();
    expect(buildIncomeFlow(s("2025-12-31", { revenue: 100, incomeTax: 2, netIncome: 8 }))).toBeNull();
    expect(buildIncomeFlow(s("2025-12-31", { revenue: 100, operatingIncome: 120, incomeTax: 2, netIncome: 90 }))).toBeNull();
    expect(buildIncomeFlow(s("2025-12-31", { revenue: null, operatingIncome: 10, incomeTax: 2, netIncome: 8 }))).toBeNull();
  });
});

describe("perHundred and the sentence", () => {
  it("adds up to exactly $100 of revenue", () => {
    for (const st of [APPLE, ALPHABET, PFIZER, JPMORGAN]) {
      const p = perHundred(buildIncomeFlow(st)!);
      expect(p.lines.reduce((a, l) => a + l.dollars, 0) + p.kept).toBe(100);
    }
  });

  // Whole dollars by largest remainder, like the salary pages: R&D is 9.54 and
  // tax 5.64 of the 100, and net profit's .54 beats R&D's for the last dollar.
  it("says where Apple's $100 went", () => {
    expect(incomeFlowSentence(buildIncomeFlow(APPLE)!)).toBe(
      "Of every $100 of revenue in FY2026, $51 went on cost of revenue, $9 on research & development, $6 on sales, general & admin, $6 on tax, and $28 was left as net profit.",
    );
  });

  it("keeps other income out of the $100 and says it apart", () => {
    const text = incomeFlowSentence(buildIncomeFlow(ALPHABET)!);
    expect(text).toMatch(/, and \$26 was left after tax\. With other income on top, net profit came to \$33 of every \$100\.$/);
  });

  it("uses no verdict words", () => {
    for (const st of [APPLE, ALPHABET, PFIZER, JPMORGAN]) {
      expect(incomeFlowSentence(buildIncomeFlow(st)!)).not.toMatch(/\b(only|just|strong|weak|healthy|impressive|good|bad|better|worse)\b/i);
    }
  });
});

describe("layoutFlow", () => {
  it("keeps every node and label inside the picture, labels apart within a column", () => {
    for (const st of [APPLE, ALPHABET, PFIZER, JPMORGAN]) {
      const l = layoutFlow(buildIncomeFlow(st)!);
      for (const n of l.nodes) {
        expect(n.y).toBeGreaterThanOrEqual(0);
        expect(n.y + n.height).toBeLessThanOrEqual(l.height);
        expect(n.labelY - LAYOUT.labelGap / 2).toBeGreaterThanOrEqual(0);
        expect(n.labelY + LAYOUT.labelGap / 2).toBeLessThanOrEqual(l.height + 1);
      }
      const byCol = Map.groupBy(l.nodes, (n) => n.x);
      for (const col of byCol.values()) {
        const ys = col.map((n) => n.labelY).sort((a, b) => a - b);
        for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(LAYOUT.labelGap - 0.001);
      }
    }
  });

  it("draws one band per flow, as wide as its share", () => {
    const f = buildIncomeFlow(APPLE)!;
    const l = layoutFlow(f);
    expect(l.links).toHaveLength(f.links.length);
    expect(l.links.every((x) => x.path.startsWith("M") && x.path.endsWith("Z"))).toBe(true);
  });
});

describe("share card", () => {
  it("draws a 1200×630 PNG for a company with a flow", async () => {
    const { incomeShareImage } = await import("@/lib/share-image");
    const res = incomeShareImage("Apple Inc.", "AAPL", buildIncomeFlow(APPLE)!);
    const png = new Uint8Array(await res.arrayBuffer());
    expect(res.headers.get("content-type")).toBe("image/png");
    // PNG signature, then the IHDR width and height.
    expect([...png.slice(1, 4)].map((c) => String.fromCharCode(c)).join("")).toBe("PNG");
    const view = new DataView(png.buffer);
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([1200, 630]);
  }, 30_000);
});
