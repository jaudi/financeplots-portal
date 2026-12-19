import { takeHomePay, type CompoundRow, type TakeHomeInputs } from "@/lib/calculators";
import { formatValue, type ChartSpec } from "@/lib/charts/spec";
import type { RadarSpec } from "@/lib/charts/radar";
import { INDEX_LABELS, type CompanyProfile } from "@/lib/company";
import type { LoanRun, MultiLoanPlan } from "@/lib/multi-loan";
import type { PricePoint } from "@/lib/price-types";
import { formatMetric } from "@/lib/stock-metrics";

// The chart each MCP tool returns, built from the same figures as its JSON.
// Neutral by design (see CLAUDE.md): colours follow the series' position, never
// whether a number is good or bad, and nothing is ranked.

const SOURCE = "financeplots.com";
const pct = (n: number) => `${Math.round(n * 100) / 100}%`;

export function compoundChart(rows: CompoundRow[], ratePct: number, inflationPct?: number): ChartSpec {
  return {
    title: `Compound growth at ${pct(ratePct)} a year`,
    subtitle: `${formatValue(rows.at(-1)?.portfolioValue ?? 0, "money")} after ${rows.length} years`,
    x: { labels: rows.map((r) => String(r.year)), title: "Year" },
    y: { format: "money" },
    series: [
      { name: "Contributed", type: "bar", stack: "v", values: rows.map((r) => Math.min(r.totalContributed, r.portfolioValue)) },
      { name: "Growth", type: "bar", stack: "v", values: rows.map((r) => Math.max(0, r.portfolioValue - r.totalContributed)) },
      ...(inflationPct !== undefined
        ? [{ name: `In today's money (${pct(inflationPct)} inflation)`, type: "line" as const, values: rows.map((r) => Math.round(r.portfolioValue / (1 + inflationPct / 100) ** r.year)) }]
        : []),
    ],
    note: `${SOURCE} · the return is an assumption, not a forecast`,
  };
}

export function loanCharts(yearly: { year: number; interest: number; principal: number; closing_balance: number }[], amount: number): ChartSpec[] {
  const labels = yearly.map((y) => String(y.year));
  return [
    {
      title: "Where each year's payments go",
      subtitle: "Interest and capital repaid per year",
      x: { labels, title: "Year" },
      y: { format: "money" },
      series: [
        { name: "Capital repaid", type: "bar", stack: "p", values: yearly.map((y) => y.principal) },
        { name: "Interest", type: "bar", stack: "p", values: yearly.map((y) => y.interest) },
      ],
      note: SOURCE,
    },
    {
      title: "Balance still owed",
      subtitle: `${formatValue(amount, "money")} borrowed`,
      x: { labels: ["0", ...labels], title: "Year" },
      y: { format: "money" },
      series: [{ name: "Balance", type: "area", values: [amount, ...yearly.map((y) => y.closing_balance)] }],
      note: SOURCE,
    },
  ];
}

/** Several loans: each loan's balance by year (stacked), and the total owed on
 *  their own schedules against the two payoff orders. Colours by position. */
export function multiLoanCharts(names: string[], plan: Pick<MultiLoanPlan, "baseline" | "highestRate" | "smallestBalance" | "totalBalance">): ChartSpec[] {
  const base = plan.baseline.yearly;
  const years = Math.max(base.length, plan.highestRate.yearly.length, plan.smallestBalance.yearly.length);
  const totalAt = (run: LoanRun, y: number) => Math.round((run.yearly[y] ?? run.yearly.at(-1) ?? []).reduce((s, b) => s + b, 0));
  return [
    {
      title: "What is owed on each loan",
      subtitle: `${formatValue(plan.totalBalance, "money")} owed today, each loan on its own schedule`,
      x: { labels: base.map((_, y) => String(y)), title: "Year" },
      y: { format: "money" },
      series: names.map((name, i) => ({ name, type: "bar" as const, stack: "b", slot: i, values: base.map((row) => Math.round(row[i] ?? 0)) })),
      note: SOURCE,
    },
    {
      title: "Total owed: same monthly total, two orders",
      subtitle: "A cleared loan's payment moves on to the next",
      x: { labels: Array.from({ length: years }, (_, y) => String(y)), title: "Year" },
      y: { format: "money" },
      series: [
        { name: "Each on its own schedule", type: "line", values: Array.from({ length: years }, (_, y) => totalAt(plan.baseline, y)) },
        { name: "Highest rate first", type: "line", values: Array.from({ length: years }, (_, y) => totalAt(plan.highestRate, y)) },
        { name: "Smallest balance first", type: "line", values: Array.from({ length: years }, (_, y) => totalAt(plan.smallestBalance, y)) },
      ],
      note: `${SOURCE} · fixed rates; figures, not advice`,
    },
  ];
}

export function breakEvenChart(fixed: number, price: number, variable: number, breakEvenUnits: number, currentUnits?: number): ChartSpec {
  const maxUnits = Math.max(breakEvenUnits * 2, (currentUnits ?? 0) * 1.25);
  // An even grid on a round step, so the lines stay straight and the axis reads
  // 0 · 500 · 1,000; markers sit at their exact value between grid points.
  const round = (raw: number) => {
    const mag = 10 ** Math.floor(Math.log10(raw || 1));
    return [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  };
  const step = Math.max(1, round(maxUnits / 40));
  const labelStep = round(maxUnits / 6);
  const steps = Math.ceil(maxUnits / step);
  const grid = Array.from({ length: steps + 1 }, (_, i) => i * step);
  const at = (u: number) => u / step; // fractional: the marker sits exactly on the value
  const markers = [{ index: at(breakEvenUnits), label: `Break-even: ${formatValue(Math.ceil(breakEvenUnits), "units")} units` }];
  if (currentUnits) markers.push({ index: at(currentUnits), label: `Now: ${formatValue(currentUnits, "units")}` });
  return {
    title: "Break-even",
    subtitle: "Revenue and total costs by units sold",
    x: { labels: grid.map((u) => formatValue(u, "units")), title: "Units", ticks: grid.map((u, i) => (u % labelStep === 0 ? i : -1)).filter((i) => i >= 0) },
    y: { format: "money", zeroBased: true },
    series: [
      { name: "Revenue", type: "line", values: grid.map((u) => u * price) },
      { name: "Total costs", type: "line", values: grid.map((u) => fixed + u * variable) },
      { name: "Fixed costs", type: "line", thin: true, values: grid.map(() => fixed) },
    ],
    markers,
    note: SOURCE,
  };
}

type MethodValues = { dcf: number | null; ev_ebitda: number | null; ev_sales: number | null; pe: number | null; average: number | null };

export function valuationChart(equity: MethodValues): ChartSpec {
  const methods = [
    ["DCF", equity.dcf],
    ["EV/EBITDA", equity.ev_ebitda],
    ["EV/Sales", equity.ev_sales],
    ["P/E", equity.pe],
  ] as const;
  return {
    title: "Equity value by method",
    subtitle: equity.average === null ? undefined : `Average of the methods shown: ${formatValue(equity.average, "money")}`,
    x: { labels: methods.map(([name, v]) => (v === null ? `${name} (n/a)` : name)) },
    y: { format: "money" },
    series: [{ name: "Equity value", type: "bar", values: methods.map(([, v]) => v) }],
    refLines: equity.average === null ? undefined : [{ value: equity.average, label: "Average" }],
    note: `${SOURCE} · n/a: the method's input is a loss · not a fairness opinion`,
  };
}

export function startupCharts(
  dcfYears: { year: number; revenue: number; fcff: number }[] | null,
  values: { label: string; value: number }[],
): ChartSpec[] {
  const charts: ChartSpec[] = [];
  if (dcfYears) {
    charts.push({
      title: "The path to maturity",
      subtitle: "Projected revenue and free cash flow to the firm",
      x: { labels: dcfYears.map((y) => String(y.year)), title: "Year" },
      y: { format: "money" },
      series: [
        { name: "Revenue", type: "line", values: dcfYears.map((y) => y.revenue) },
        { name: "Free cash flow (FCFF)", type: "bar", values: dcfYears.map((y) => y.fcff) },
      ],
      note: `${SOURCE} · Damodaran young-company DCF · assumptions, not a forecast`,
    });
  }
  if (values.length >= 2) {
    charts.push({
      title: "Value by method",
      x: { labels: values.map((v) => v.label) },
      y: { format: "money" },
      series: [{ name: "Value", type: "bar", values: values.map((v) => v.value) }],
      note: `${SOURCE} · a funding-round price is not an intrinsic value`,
    });
  }
  return charts;
}

/** Indices where a new month (or, over long ranges, a new year) starts. */
function periodStarts(dates: string[]) {
  const years = new Set(dates.map((d) => d.slice(0, 4))).size;
  const key = (d: string) => (years > 3 ? d.slice(0, 4) : d.slice(0, 7));
  return dates.map((d, i) => (i > 0 && key(d) !== key(dates[i - 1]) ? i : -1)).filter((i) => i > 0);
}

/** Month-and-year labels for a daily series; the layout thins them to fit. */
const dateLabel = (d: string, long: boolean) => {
  const [y, m, day] = d.split("-");
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1];
  return long ? `${mon} ${y}` : `${Number(day)} ${mon}`;
};

export function priceChart(h: { symbol: string; name: string; currency: string; points: PricePoint[]; range: string }): ChartSpec {
  const long = h.range !== "1m";
  const hasMa = h.points.some((p) => p.ma200 !== null);
  return {
    title: `${h.name} (${h.symbol})`,
    subtitle: `Closing price, ${h.range}${h.currency ? ` · ${h.currency}` : ""}`,
    x: { labels: h.points.map((p) => dateLabel(p.date, long)), ticks: long ? periodStarts(h.points.map((p) => p.date)) : undefined },
    y: { format: "money", currency: h.currency, zeroBased: false },
    series: [
      { name: "Close", type: "area", values: h.points.map((p) => p.close) },
      ...(hasMa ? [{ name: "200-day average", type: "line" as const, thin: true, values: h.points.map((p) => p.ma200) }] : []),
    ],
    note: `${SOURCE} · Yahoo Finance, delayed · past prices say nothing about future returns`,
  };
}

/** Money put in less money taken out over time, what the investment is worth
 *  now, and — when the user picked one — the same flows replayed in an index
 *  or fund. Colours follow series position, never which line is higher. */
export function investmentReturnChart(
  steps: { date: string; netIn: number }[],
  valueDate: string,
  value: number,
  currency?: string,
  replay?: { label: string; path: { date: string; value: number }[] },
): ChartSpec {
  const first = steps[0].date;
  let dates: string[];
  if (replay && replay.path.length > 1) dates = replay.path.map((p) => p.date);
  else {
    const set = new Set([...steps.map((s) => s.date), valueDate]);
    const d = new Date(`${first.slice(0, 7)}-01T00:00:00Z`);
    while (d.toISOString().slice(0, 10) < valueDate) {
      d.setUTCMonth(d.getUTCMonth() + 1);
      const iso = d.toISOString().slice(0, 10);
      if (iso > first && iso < valueDate) set.add(iso);
    }
    dates = [...set].sort();
  }
  if (dates.length > 160) {
    const step = (dates.length - 1) / 159;
    dates = Array.from({ length: 160 }, (_, i) => dates[Math.round(i * step)]);
  }
  const at = <T extends { date: string }>(rows: T[], date: string): T | null => {
    let found: T | null = null;
    for (const r of rows) {
      if (r.date > date) break;
      found = r;
    }
    return found;
  };
  const long = (Date.parse(valueDate) - Date.parse(first)) / 86_400_000 > 120;
  return {
    title: "Money in and what it is worth",
    subtitle: `Worth ${formatValue(value, "money", currency)} on ${valueDate}${currency ? ` · ${currency}` : ""}`,
    x: { labels: dates.map((d) => dateLabel(d, long)), ticks: long ? periodStarts(dates) : undefined },
    y: { format: "money", currency },
    series: [
      { name: "Money in, less money out", type: "area", values: dates.map((d) => at(steps, d)?.netIn ?? 0) },
      ...(replay ? [{ name: replay.label, type: "line" as const, values: dates.map((d) => at(replay.path, d)?.value ?? null) }] : []),
    ],
    refLines: [{ value, label: "Worth now" }],
    note: `${SOURCE}${replay ? " · index prices from Yahoo Finance, delayed; price only, dividends not included" : ""} · past returns say nothing about future ones`,
  };
}

export function portfolioCharts(
  path: { date: string; value: number }[],
  holdings: { symbol: string; weight: number; risk_share_pct: number }[],
  baseCurrency: string | null,
): ChartSpec[] {
  return [
    {
      title: "Portfolio value",
      subtitle: `Start = 100, weights rebalanced${baseCurrency ? ` · in ${baseCurrency}` : ""}`,
      x: { labels: path.map((p) => dateLabel(p.date, true)), ticks: periodStarts(path.map((p) => p.date)) },
      y: { format: "index", zeroBased: false },
      series: [{ name: "Portfolio", type: "area", values: path.map((p) => p.value) }],
      note: `${SOURCE} · historical, not a forecast`,
    },
    {
      title: "Weight and share of risk",
      subtitle: "A holding's share of risk can differ a lot from its weight",
      x: { labels: holdings.map((h) => h.symbol) },
      y: { format: "pct" },
      series: [
        { name: "Weight", type: "bar", values: holdings.map((h) => h.weight) },
        { name: "Share of risk", type: "bar", values: holdings.map((h) => h.risk_share_pct) },
      ],
      note: `${SOURCE} · holdings in the order given`,
    },
  ];
}

/** Where each pound of salary goes, at salaries around the user's, with a
 *  marker on theirs. Series keep their slots whatever the inputs. */
export function takeHomeChart(v: TakeHomeInputs): ChartSpec {
  const gross = Math.max(0, v.grossSalary);
  const top = Math.max(40_000, gross * 2);
  const mag = 10 ** Math.floor(Math.log10(top / 10));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= top / 10) ?? top / 10;
  const grid = Array.from({ length: Math.ceil(top / step) + 1 }, (_, i) => i * step);
  const rows = grid.map((g) => takeHomePay({ ...v, grossSalary: g }));
  const anyLoan = rows.some((r) => r.studentLoan + r.postgradLoan > 0);
  const anyPension = rows.some((r) => r.pensionFromPay > 0);
  return {
    title: "Where the salary goes",
    subtitle: `UK ${v.region === "scotland" ? "(Scotland)" : "(England, Wales, NI)"} · tax year 2026/27, per year`,
    x: { labels: grid.map((g) => formatValue(g, "money", "GBP")), title: "Gross salary" },
    y: { format: "money", currency: "GBP", zeroBased: true },
    series: [
      { name: "Take-home", type: "bar", stack: "s", slot: 0, values: rows.map((r) => r.takeHome) },
      { name: "Income tax", type: "bar", stack: "s", slot: 1, values: rows.map((r) => r.incomeTax) },
      { name: "National Insurance", type: "bar", stack: "s", slot: 2, values: rows.map((r) => r.nationalInsurance) },
      ...(anyLoan ? [{ name: "Student loan", type: "bar" as const, stack: "s", slot: 3, values: rows.map((r) => r.studentLoan + r.postgradLoan) }] : []),
      ...(anyPension ? [{ name: "Pension", type: "bar" as const, stack: "s", slot: 4, values: rows.map((r) => r.pensionFromPay) }] : []),
    ],
    markers: gross > 0 ? [{ index: gross / step, label: `You: ${formatValue(gross, "money", "GBP")}` }] : [],
    note: `${SOURCE} · standard tax code 1257L`,
  };
}

/** Company history from annual reports: revenue and net profit by fiscal year. */
export function companyHistoryChart(name: string, years: { end: string; revenue: number | null; netIncome: number | null }[]): ChartSpec {
  const hasRevenue = years.some((y) => y.revenue !== null);
  return {
    title: `${name}: ${hasRevenue ? "revenue and net profit" : "net profit"}`,
    subtitle: `Fiscal years ${years[0].end.slice(0, 4)}–${years.at(-1)!.end.slice(0, 4)}, as reported (10-K)`,
    x: { labels: years.map((y) => `FY${y.end.slice(0, 4)}`), title: "Fiscal year" },
    y: { format: "money", currency: "USD" },
    series: [
      ...(hasRevenue ? [{ name: "Revenue", type: "bar" as const, slot: 0, values: years.map((y) => y.revenue) }] : []),
      { name: "Net profit", type: "bar" as const, slot: 1, values: years.map((y) => y.netIncome) },
    ],
    note: `${SOURCE} · SEC EDGAR`,
  };
}

/** The snowflake: every ratio of one company, or of two on the same shape,
 *  as positions within each company's own index. Never a score (see radar.ts). */
export function companySnowflakeChart(
  companies: { ticker: string; profile: CompanyProfile }[],
): RadarSpec {
  const measures = companies[0].profile.groups.flatMap((g) => g.measures.map((m) => ({ ...m, group: g.group })));
  const names = companies.map((c) => c.ticker).join(", ");
  return {
    kind: "radar",
    title: companies.length === 1 ? `${companies[0].profile.company.nombre} (${companies[0].ticker})` : names,
    subtitle: companies.length === 1 ? `Each ratio against the rest of the ${INDEX_LABELS[companies[0].profile.index]}` : "Each ratio against the rest of each company's own index",
    spokes: measures.map((m) => ({ label: m.metric.short, group: m.group })),
    layers: companies.map(({ ticker, profile }) => {
      const flat = profile.groups.flatMap((g) => g.measures);
      return {
        name: ticker,
        within: INDEX_LABELS[profile.index],
        positions: flat.map((m) => m.position),
        values: flat.map((m) => formatMetric(m.value, m.metric)),
      };
    }),
    note: `${SOURCE} · further out = a higher figure than more of the index, not a better one · not a score`,
  };
}

/** Life Plan: net worth and savings per plan, in today's money. Plan colours
 *  follow position (A first, B second), as on the page. */
export function lifePlanCharts(
  plans: { name: string; rows: { year: number; netWorth: number; savings: number }[] }[],
  currency?: string,
): ChartSpec[] {
  const labels = plans[0].rows.map((r) => String(r.year));
  const chart = (title: string, key: "netWorth" | "savings", subtitle: string): ChartSpec => ({
    title,
    subtitle,
    x: { labels, title: "Year" },
    y: { format: "money", currency },
    series: plans.map((p, i) => ({ name: p.name, type: "line" as const, slot: i, values: p.rows.map((r) => Math.round(r[key])) })),
    refLines: key === "savings" ? [{ value: 0, label: "No savings left" }] : undefined,
    note: `${SOURCE} · in today's money · every rate is the user's assumption, not a forecast`,
  });
  return [
    chart("Net worth, year by year", "netWorth", "Savings plus homes, less mortgages and debts"),
    chart("Savings, year by year", "savings", "Cash and investments, not the home or pensions"),
  ];
}

// ── Financial plan and pension pot ───────────────────────────────────────────
// Shared by the MCP tools and the /plan report page (and its PDF), so all three
// draw the same pictures. Scenario colours follow position, never outcome.

const SHORT_SCENARIO_LABELS: Record<string, string> = { no_inheritance: "No inheritance", base: "Base", market_fall: "Market fall", low_returns: "Low returns", high_inflation: "High inflation", live_to_100: "To 100" };

type PlanRow = { age: number; income_net: number; spending: number; housing: number; pension_pot: number; savings: number };

export function financialPlanCharts(
  projections: Record<string, PlanRow[]>,
  labels: Record<string, string>,
  endAge: number,
  outcomes: Record<string, number | null>,
  shortLabels: Record<string, string> = SHORT_SCENARIO_LABELS,
): ChartSpec[] {
  const names = Object.keys(projections);
  const longest = names.reduce((a, n) => (projections[n].length > projections[a].length ? n : a), names[0]);
  const ages = projections[longest].map((r) => String(r.age));
  const base = projections[names[0]];
  return [
    {
      title: "Savings and pensions, year by year",
      subtitle: "Each stress test against the base case, in today's money",
      x: { labels: ages, title: "Age" },
      y: { format: "money", currency: "GBP" },
      series: names.map((n, i) => ({
        name: labels[n] ?? n,
        type: "line" as const,
        slot: i,
        thin: i > 0,
        values: ages.map((_, k) => (projections[n][k] ? projections[n][k].savings + projections[n][k].pension_pot : null)),
      })),
      refLines: [{ value: 0, label: "Money runs out" }],
      note: `${SOURCE} · a projection, not a forecast · every rate is an assumption`,
    },
    {
      title: "Income and outgoings, base case",
      subtitle: "Take-home pay, then pensions; spending plus housing",
      x: { labels: base.map((r) => String(r.age)), title: "Age" },
      y: { format: "money", currency: "GBP", zeroBased: true },
      series: [
        { name: "Income after tax", type: "line", values: base.map((r) => r.income_net) },
        { name: "Spending and housing", type: "line", values: base.map((r) => r.spending + r.housing) },
      ],
      note: `${SOURCE} · in today's money`,
    },
    {
      title: "How long the money lasts",
      subtitle: `Age money lasts to in each test (plan runs to ${endAge}; living to 100 to 100)`,
      x: { labels: names.map((n) => shortLabels[n] ?? labels[n] ?? n) },
      y: { format: "number", zeroBased: true },
      series: [{ name: "Lasts to age", type: "bar", values: names.map((n) => outcomes[n] ?? (n === "live_to_100" ? 100 : endAge)) }],
      refLines: [{ value: endAge, label: "Plan age" }],
      note: SOURCE,
    },
  ];
}

export function pensionPotCharts(
  accumulation: { age: number; contributions: number; pot_end: number }[],
  drawdown: { age: number; state_pension: number; from_pot: number; pot_end: number }[],
  potToday: number,
): ChartSpec[] {
  let paid = potToday;
  const acc = accumulation.map((r) => {
    paid += r.contributions;
    return { age: r.age, paid: Math.min(paid, r.pot_end), growth: Math.max(0, r.pot_end - paid) };
  });
  return [
    {
      title: "The pot to retirement",
      subtitle: "What goes in and what it grows by, in today's money",
      x: { labels: acc.map((r) => String(r.age)), title: "Age" },
      y: { format: "money", currency: "GBP" },
      series: [
        { name: "Paid in", type: "bar", stack: "p", values: acc.map((r) => r.paid) },
        { name: "Growth", type: "bar", stack: "p", values: acc.map((r) => r.growth) },
      ],
      note: `${SOURCE} · returns are assumptions, after fees and inflation`,
    },
    {
      title: "Retirement income, year by year",
      subtitle: "State Pension plus what the pot pays, before tax",
      x: { labels: drawdown.map((r) => String(r.age)), title: "Age" },
      y: { format: "money", currency: "GBP", zeroBased: true },
      series: [
        { name: "State Pension", type: "bar", stack: "i", values: drawdown.map((r) => r.state_pension) },
        { name: "From the pot", type: "bar", stack: "i", values: drawdown.map((r) => r.from_pot) },
      ],
      note: `${SOURCE} · in today's money`,
    },
  ];
}
