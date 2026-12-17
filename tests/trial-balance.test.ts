import { describe, expect, it } from "vitest";
import {
  buildPack,
  detectScheme,
  guessCategory,
  mapLines,
  mappingKey,
  parseTrialBalance,
  sampleTrialBalance,
  splitCodeName,
  toCsv,
} from "@/lib/trial-balance";
import { parseCsv } from "@/lib/spreadsheet-io";

// The sample coffee roaster, worked by hand:
// revenue 420,000 + 180,000 = 600,000; direct costs 210,000 + 24,000 + 18,000 = 252,000
// overheads 150,000 + 15,000 + 36,000 + 9,000 + 4,800 + 6,000 + 12,000 + 1,800 = 234,600
// EBITDA 113,400; − depreciation 14,000 = 99,400; + 1,200 − 4,500 = 96,100; − tax 24,025 = 72,075
// Assets 100,000 fixed + 28,000 + 64,000 + 6,000 + 106,000 = 304,000
// Liabilities 132,025; equity 1,000 + 98,900 + 72,075 = 171,975 → balances.

function samplePack(lang: "en" | "es") {
  const { lines } = parseTrialBalance(sampleTrialBalance(lang));
  const scheme = detectScheme(lines);
  return { lines, scheme, pack: buildPack(mapLines(lines, scheme), { months: 12, industry: "food-processing" }) };
}

describe("the sample trial balances", () => {
  for (const lang of ["en", "es"] as const) {
    it(`${lang}: reads, maps every account and balances`, () => {
      const { lines, scheme, pack } = samplePack(lang);
      expect(scheme).toBe(lang === "en" ? "uk" : "pgc");
      expect(lines).toHaveLength(34); // the totals row is skipped
      expect(pack.check).toMatchObject({ balances: true, tbDifference: 0, unmappedCount: 0 });
      expect(pack.pl).toMatchObject({
        revenue: 600000,
        directCosts: 252000,
        grossProfit: 348000,
        overheads: 234600,
        ebitda: 113400,
        depreciation: 14000,
        operatingProfit: 99400,
        otherIncome: 1200,
        interest: 4500,
        profitBeforeTax: 96100,
        tax: 24025,
        netProfit: 72075,
      });
      expect(pack.bs).toMatchObject({
        fixedAssets: 100000,
        inventory: 28000,
        receivables: 64000,
        otherCurrentAssets: 6000,
        cash: 106000,
        totalAssets: 304000,
        loans: 45000,
        totalLiabilities: 132025,
        equityBroughtForward: 99900,
        totalEquity: 171975,
        difference: 0,
        netDebt: -61000,
      });
    });
  }

  it("works out the ratios, break-even and value", () => {
    const { pack } = samplePack("en");
    expect(pack.ratios.grossMargin).toBeCloseTo(0.58, 6);
    expect(pack.ratios.currentRatio).toBeCloseTo(204000 / 87025, 6);
    expect(pack.ratios.debtorDays).toBeCloseTo((64000 / 600000) * 365, 6);
    expect(pack.ratios.creditorDays).toBeCloseTo((31000 / 486600) * 365, 6);
    expect(pack.ratios.interestCover).toBeCloseTo(99400 / 4500, 6);
    // Fixed = 234,600 + 14,000 + 4,500 = 253,100 over a 58% contribution margin
    expect(pack.breakEven!.revenue).toBeCloseTo(253100 / 0.58, 2);
    expect(pack.breakEven!.marginOfSafety).toBeCloseTo((600000 - 253100 / 0.58) / 600000, 6);
    expect(pack.runway).toBeNull(); // profitable
    // Food processing: EV/EBITDA 10.0, EV/Sales 1.5, P/E 17.2; net cash 61,000 added back
    expect(pack.value).toMatchObject({
      evEbitda: Math.round(113400 * 10 + 61000),
      evSales: Math.round(600000 * 1.5 + 61000),
      pe: Math.round(72075 * 17.2),
    });
  });

  it("round-trips through CSV", () => {
    const csv = toCsv(sampleTrialBalance("en"));
    expect(parseTrialBalance(parseCsv(csv)).lines).toHaveLength(34);
  });
});

describe("parseTrialBalance", () => {
  it("reads a Xero export: codes in the name, section headings, YTD columns preferred", () => {
    const rows = [
      ["Trial Balance"],
      ["Demo Company (UK)"],
      ["As at 30 November 2026"],
      ["Account", "Debit", "Credit", "YTD Debit", "YTD Credit"],
      ["Revenue"],
      ["Sales (200)", "", "1,000.00", "", "12,000.00"],
      ["Expenses"],
      ["Cost of Goods Sold (310)", "400.00", "", "5,000.00", ""],
      ["Depreciation (416)", "", "", "1,000.00", ""],
      ["Assets"],
      ["Business Bank Account (090)", "", "", "9,000.00", ""],
      ["Less Accumulated Depreciation on Office Equipment (711)", "", "", "", "1,000.00"],
      ["Liabilities"],
      ["Accounts Payable (800)", "", "", "", "2,000.00"],
      ["Equity"],
      ["Retained Earnings (960)", "", "", "", "0.00"],
      ["Total", "", "", "15,000.00", "15,000.00"],
    ];
    const { lines } = parseTrialBalance(rows);
    expect(lines.map((l) => [l.code, l.name, l.balance, l.type])).toEqual([
      ["200", "Sales", -12000, "Revenue"],
      ["310", "Cost of Goods Sold", 5000, "Expenses"],
      ["416", "Depreciation", 1000, "Expenses"],
      ["090", "Business Bank Account", 9000, "Assets"],
      ["711", "Less Accumulated Depreciation on Office Equipment", -1000, "Assets"],
      ["800", "Accounts Payable", -2000, "Liabilities"],
    ]);
    expect(detectScheme(lines)).toBe("xero");
    expect(mapLines(lines, "xero").map((l) => l.category)).toEqual([
      "revenue", "directCosts", "depreciation", "cash", "fixedAssets", "payables",
    ]);
    // The section headings alone get the same answer without codes
    expect(mapLines(lines, "names").map((l) => l.category)).toEqual([
      "revenue", "directCosts", "depreciation", "cash", "fixedAssets", "payables",
    ]);
  });

  it("reads a Spanish sumas y saldos with Spanish numbers, taking the balances over the totals", () => {
    const rows = [
      ["Cuenta", "Título", "Sumas Debe", "Sumas Haber", "Saldo Deudor", "Saldo Acreedor"],
      ["57000000", "Caja, euros", "10.500,00", "8.000,00", "2.500,00", ""],
      ["70000000", "Ventas de mercaderías", "0,00", "15.000,00", "", "15.000,00"],
      ["40000001", "Proveedor ABC", "3.000,00", "4.250,50", "", "1.250,50"],
    ];
    const { lines } = parseTrialBalance(rows);
    expect(lines.map((l) => l.balance)).toEqual([2500, -15000, -1250.5]);
    expect(mapLines(lines, detectScheme(lines)).map((l) => l.category)).toEqual(["cash", "revenue", "payables"]);
  });

  it("reads a signed balance column and an account type column (QuickBooks-style)", () => {
    const rows = [
      ["Account", "Type", "Balance"],
      ["Checking", "Bank", "5,200"],
      ["Consulting Income", "Income", "(20,000)"],
      ["Job Materials", "Cost of Goods Sold", "3,000"],
      ["Line of credit", "Other Current Liabilities", "-1,500"],
    ];
    const { lines } = parseTrialBalance(rows);
    expect(lines.map((l) => l.balance)).toEqual([5200, -20000, 3000, -1500]);
    expect(mapLines(lines, "names").map((l) => l.category)).toEqual(["cash", "revenue", "directCosts", "loans"]);
  });

  it("falls back to reading rows when there is no header", () => {
    const rows = [
      ["1200", "Bank", 500, ""],
      ["4000", "Sales", "", 500],
    ];
    const { lines } = parseTrialBalance(rows);
    expect(lines).toEqual([
      { code: "1200", name: "Bank", type: "", balance: 500 },
      { code: "4000", name: "Sales", type: "", balance: -500 },
    ]);
  });

  it("says when nothing could be read", () => {
    expect(parseTrialBalance([["hello"], ["world"]]).error).toBe("empty");
  });

  it("splits codes from names", () => {
    expect(splitCodeName("570 Caja")).toEqual({ code: "570", name: "Caja" });
    expect(splitCodeName("200 - Sales")).toEqual({ code: "200", name: "Sales" });
    expect(splitCodeName("Sales (200)")).toEqual({ code: "200", name: "Sales" });
    expect(splitCodeName("Petty cash")).toEqual({ code: "", name: "Petty cash" });
  });
});

describe("mapping", () => {
  const line = (code: string, name: string, balance = 1) => ({ code, name, type: "", balance });

  it("lets the code decide the class and the name the detail", () => {
    expect(guessCategory(line("8000", "Depreciation"), "uk")).toBe("depreciation");
    expect(guessCategory(line("0031", "Roasting equipment depreciation"), "uk")).toBe("fixedAssets");
    expect(guessCategory(line("6000", "Delivery costs"), "uk")).toBe("directCosts");
    expect(guessCategory(line("7006", "Employer's NI"), "uk")).toBe("overheads");
    expect(guessCategory(line("2210", "PAYE and NI"), "uk")).toBe("otherCurrentLiabilities");
    expect(guessCategory(line("1103", "Prepayments"), "uk")).toBe("otherCurrentAssets");
    expect(guessCategory(line("7903", "Loan interest"), "uk")).toBe("interest");
    expect(guessCategory(line("2300", "Bank loan"), "uk")).toBe("loans");
  });

  it("maps by name alone, and leaves what it doesn't know unmapped", () => {
    expect(guessCategory(line("", "Motor vehicles"), "names")).toBe("fixedAssets");
    expect(guessCategory(line("", "Motor expenses"), "names")).toBe("overheads");
    expect(guessCategory(line("", "Bank charges"), "names")).toBe("overheads");
    expect(guessCategory(line("", "Suspense"), "names")).toBeNull();
  });

  it("uses the visitor's own mapping first and counts what is unmapped", () => {
    const lines = [line("1200", "Bank", 100), line("9998", "Suspense", -40), line("4000", "Sales", -60)];
    const auto = buildPack(mapLines(lines, "names"), { months: 12 });
    expect(auto.check).toMatchObject({ unmappedCount: 1, unmappedTotal: -40, balances: true });
    expect(auto.bs.difference).toBe(40); // assets 100 − equity 60: the 40 still to place
    const mine = mapLines(lines, "names", { [mappingKey(lines[1])]: "otherCurrentLiabilities" });
    expect(mine[1]).toMatchObject({ category: "otherCurrentLiabilities", manual: true });
    expect(buildPack(mine, { months: 12 }).bs.difference).toBe(0);
  });
});

describe("runway", () => {
  it("counts months of cash at the loss after adding back depreciation", () => {
    const lines = [
      { code: "", name: "Bank", type: "", balance: 60000 },
      { code: "", name: "Sales", type: "", balance: -20000 },
      { code: "", name: "Wages", type: "", balance: 50000 },
      { code: "", name: "Depreciation", type: "", balance: 6000 },
      { code: "", name: "Share capital", type: "", balance: -96000 },
    ];
    // 6 months: loss 36,000, cash loss 30,000 → 5,000 a month → 12 months of cash
    const pack = buildPack(mapLines(lines, "names"), { months: 6 });
    expect(pack.pl.netProfit).toBe(-36000);
    expect(pack.runway).toEqual({ monthlyBurn: 5000, months: 12 });
    expect(pack.breakEven).not.toBeNull();
  });
});
