import { RESOURCE_MIME_TYPE, registerAppResource } from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { breakEven, buildSchedule, compoundGrowth, termMonths, grossForTakeHome, INDUSTRIES, overpaymentPlan, realValue, startupValuation, STUDENT_LOAN_THRESHOLDS, TAX_YEAR, takeHomePay, valuation, youngCompanyDcf, type StudentLoanPlan } from "@/lib/calculators";
import { chartPng } from "@/lib/charts/png";
import { CHARTS_META_KEY, type AnyChartSpec } from "@/lib/charts/spec";
import { breakEvenChart, companyHistoryChart, companySnowflakeChart, compoundChart, financialPlanCharts, investmentReturnChart, lifePlanCharts, loanCharts, multiLoanCharts, pensionPotCharts, portfolioCharts, priceChart, startupCharts, takeHomeChart, valuationChart } from "@/lib/charts/tool-charts";
import { encodePlan, financialPlan, FP_DEFAULTS, SCENARIO_LABELS, type FactFind } from "@/lib/financial-plan";
import { pensionPot } from "@/lib/pension-pot";
import { PLANNING_SESSION_PROMPT } from "@/lib/planning-prompt";
import { getCompanyProfile, getCompanyProfiles } from "@/lib/company";
import { tryFinancialHistory } from "@/lib/edgar";
import { fetchIndicators } from "@/lib/fred";
import { checkFlows, encodeFlows, investmentReturn, netInvestedSteps, rangeFor, replayFlows, type FlowProblem } from "@/lib/investment-return";
import { cleanPlan, DEFAULT_ASSUMPTIONS, encodeShared, MAX_EVENTS, MAX_HORIZON, project, todaysMoney, type Plan } from "@/lib/life-plan";
import { CHART_VIEW_HTML } from "@/lib/mcp-app/chart-view-html.generated";
import { getMarketQuotes } from "@/lib/markets";
import { MAX_LOAN_MONTHS, MAX_LOANS, multiLoanPlan, type LoanRun } from "@/lib/multi-loan";
import { analysePortfolio, convertPoints, majorCurrency } from "@/lib/portfolio-stats";
import { getPriceHistory, isUnknownSymbol, normaliseSymbol, PRICE_RANGES, thin } from "@/lib/prices";
import { englishKey, MAX_VS, METRIC_ALIASES, METRIC_KEYS, METRICS, resolveMetric } from "@/lib/stock-metrics";
import { getUniverse, UNCLASSIFIED, UNIVERSE_SCREENS } from "@/lib/universe";

// The FinancePlots MCP server, served at /api/mcp. It exposes the same
// calculators and data the tool pages use, so an AI assistant gets the figures
// the site would show for the same inputs.
//
// The stock screener tool keeps the page's neutrality rules (UK MAR, see
// CLAUDE.md): it needs at least one criterion, returns companies alphabetically
// by ticker with raw figures only, and never scores, ranks or recommends. Don't
// add a tool that returns a curated or ordered list of named securities.

const SITE = "https://www.financeplots.com";

const INSTRUCTIONS = `FinancePlots (${SITE}) — free finance and FP&A tools.
Calculators: take_home_pay (UK salary after tax, NI, pension and student loan; or the salary needed for a take-home target), loan_repayment (a new loan or one already running, with the time left in years and months), multiple_loans (several loans at their real rates and time left, added up, and an extra amount paid highest-rate-first or smallest-balance-first), compound_interest, investment_return (the real annual return, XIRR, on dated deposits and withdrawals, optionally replayed in an index the user names), life_plan (a household's savings, homes, debts and net worth year by year with life events — a home, a baby, a career break, retirement — and an optional Plan B), pension_pot (a UK pension pot to retirement and the income it can pay with the State Pension), financial_plan (a full financial plan from a fact-find: asks its questions first, always stress-tests, links to a report page with charts and a PDF; use the planning_session prompt), break_even, business_valuation (with industry_multiples), startup_valuation (Damodaran's DCF for young or loss-making companies, revenue multiple, funding-round price, cash runway).
Data: us_macro_indicators (FRED), market_snapshot, price_history and portfolio_analysis (Yahoo Finance), screen_stocks and screener_metrics (S&P 500, Nasdaq-100, FTSE 100 and IBEX 35 fundamentals, refreshed weekly), company_profile (one company's ratios against its index, plus up to ten years of annual-report figures for US listings from SEC EDGAR), company_snowflake (those ratios drawn as a snowflake, for one company or two on the same shape).
All figures are for education and planning. Nothing returned is investment advice or a recommendation: the stock screener only filters by criteria the user sets and lists matches alphabetically.`;

function json(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

function error(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

// Interactive charts for hosts that support MCP Apps (Claude, ChatGPT…): tools
// that chart point at this view, which draws the specs in the result's _meta.
// Other clients ignore it and show the PNGs.
const CHART_VIEW_URI = "ui://financeplots/charts.html";
const chartUi = { ui: { resourceUri: CHART_VIEW_URI }, "ui/resourceUri": CHART_VIEW_URI };

const chartParam = z
  .boolean()
  .default(true)
  .describe("Include a chart as a PNG image (dark theme) to show the user; false returns the figures only");

/** Adds each chart as a PNG, and the chart specs under `_meta` for an MCP App
 *  view. The JSON text stays first and complete: a chart that fails to render
 *  is dropped, never the figures. */
async function withCharts(result: ReturnType<typeof json>, specs: AnyChartSpec[], chart: boolean) {
  if (!chart || specs.length === 0) return result;
  const images = await Promise.all(specs.map((s) => chartPng(s).catch(() => null)));
  return {
    content: [
      ...result.content,
      ...images.filter((d): d is string => d !== null).map((data) => ({ type: "image" as const, data, mimeType: "image/png" })),
    ],
    _meta: { [CHARTS_META_KEY]: specs },
  };
}
const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;

export function createFinancePlotsServer() {
  const server = new McpServer(
    { name: "financeplots", title: "FinancePlots", version: "1.0.0", websiteUrl: SITE },
    { instructions: INSTRUCTIONS },
  );

  registerAppResource(
    server,
    "FinancePlots chart",
    CHART_VIEW_URI,
    { description: "Interactive chart for FinancePlots tool results: hover for values, show the data as a table." },
    async () => ({
      contents: [{ uri: CHART_VIEW_URI, mimeType: RESOURCE_MIME_TYPE, text: CHART_VIEW_HTML, _meta: { ui: { prefersBorder: false } } }],
    }),
  );

  // ── Calculators ──────────────────────────────────────────────────────────

  server.registerTool(
    "take_home_pay",
    {
      title: "UK take-home pay",
      description:
        `UK take-home pay for an employee on PAYE with the standard tax code, tax year ${TAX_YEAR}: income tax (England, Wales and Northern Ireland, or Scotland's bands), National Insurance, student and postgraduate loan repayments and an employee pension contribution. Give either \`gross_salary\` or \`target_monthly_take_home\` — the second returns the gross salary needed to take that home. Returns yearly and monthly figures, the effective rate and the marginal rate on the next £100 (it shows the 60% band where the personal allowance is withdrawn between £100,000 and £125,140), with a chart of where the salary goes. Not modelled: other tax codes, benefits in kind, bonuses taxed in a single month, higher-rate pension relief claimed through self-assessment.`,
      inputSchema: {
        gross_salary: z.number().min(0).max(10_000_000).optional().describe("Annual gross salary in GBP, before any deductions"),
        target_monthly_take_home: z
          .number()
          .positive()
          .max(500_000)
          .optional()
          .describe("Instead of gross_salary: the monthly take-home wanted; returns the gross salary needed"),
        region: z
          .enum(["england_wales_ni", "scotland"])
          .default("england_wales_ni")
          .describe("Income tax bands: 'scotland' for Scottish taxpayers, otherwise England, Wales and Northern Ireland"),
        pension_pct: z.number().min(0).max(100).default(0).describe("Employee pension contribution, percent of gross salary, e.g. 5"),
        pension_method: z
          .enum(["salary_sacrifice", "net_pay", "relief_at_source"])
          .default("salary_sacrifice")
          .describe("How the pension is paid: salary sacrifice (saves tax and NI), net pay (saves tax), relief at source (paid from net pay, provider adds 20%)"),
        student_loan: z
          .enum(["none", "plan1", "plan2", "plan4", "plan5"])
          .default("none")
          .describe(`Undergraduate student loan plan. Thresholds ${TAX_YEAR}: ${Object.entries(STUDENT_LOAN_THRESHOLDS).map(([k, v]) => `${k} £${v.toLocaleString("en-GB")}`).join(", ")}`),
        postgrad_loan: z.boolean().default(false).describe("Also repaying a postgraduate loan (6% above £21,000)"),
        chart: chartParam,
      },
      annotations: readOnly,
      _meta: chartUi,
    },
    async ({ gross_salary, target_monthly_take_home, region, pension_pct, pension_method, student_loan, postgrad_loan, chart }) => {
      if ((gross_salary === undefined) === (target_monthly_take_home === undefined)) {
        return error("Give exactly one of gross_salary or target_monthly_take_home.");
      }
      const options = {
        region,
        pensionPct: pension_pct,
        pensionMethod: pension_method,
        studentLoan: student_loan === "none" ? null : (student_loan as StudentLoanPlan),
        postgradLoan: postgrad_loan,
      };
      let gross = gross_salary;
      if (target_monthly_take_home !== undefined) {
        gross = grossForTakeHome(target_monthly_take_home * 12, options);
        if (!Number.isFinite(gross)) return error("That take-home is out of range for this calculator.");
      }
      const r = takeHomePay({ ...options, grossSalary: gross! });
      const monthly = (n: number) => round2(n / 12);
      const result = json({
        tax_year: TAX_YEAR,
        region,
        ...(target_monthly_take_home !== undefined && { target_monthly_take_home, gross_salary_needed: r.grossSalary }),
        yearly: {
          gross_salary: r.grossSalary,
          personal_allowance: r.personalAllowance,
          taxable_income: r.taxableIncome,
          income_tax: r.incomeTax,
          national_insurance: r.nationalInsurance,
          student_loan: r.studentLoan,
          postgrad_loan: r.postgradLoan,
          pension_from_pay: r.pensionFromPay,
          take_home: r.takeHome,
        },
        monthly: {
          gross_salary: monthly(r.grossSalary),
          income_tax: monthly(r.incomeTax),
          national_insurance: monthly(r.nationalInsurance),
          student_loan: monthly(r.studentLoan + r.postgradLoan),
          pension_from_pay: monthly(r.pensionFromPay),
          take_home: monthly(r.takeHome),
        },
        pension_into_pot: r.pensionTotal,
        effective_rate_pct: r.effectiveRatePct,
        marginal_rate_pct: r.marginalRatePct,
        assumptions: "Standard tax code 1257L, annual figures (monthly = yearly / 12), pension as a percent of the whole gross salary.",
        tool_page: `${SITE}/tools/take-home-pay`,
      });
      return withCharts(result, [takeHomeChart({ ...options, grossSalary: r.grossSalary })], chart);
    },
  );

  server.registerTool(
    "loan_repayment",
    {
      title: "Loan / mortgage repayment",
      description:
        "Repayment schedule for a fixed-rate, fully amortising loan or mortgage with monthly payments — a new one, or one already running: give what is still owed, the rate paid now and the time left as `years` plus `months` (e.g. 18 years 7 months). Returns the monthly payment, total interest and a year-by-year summary of interest, principal and remaining balance, with charts of each year's interest and capital and of the balance owed. With `extra_monthly_payment` and/or `lump_sums`, also how many months and how much interest overpaying saves, assuming the lender keeps the payment and shortens the term, plus what was overpaid each year as a share of the balance at the start of that year (many UK fixed-rate deals allow about 10% a year without an early repayment charge).",
      inputSchema: {
        amount: z.number().positive().describe("Amount borrowed"),
        annual_rate_pct: z.number().min(0).max(100).describe("Annual interest rate in percent, e.g. 4.5"),
        years: z.number().int().min(0).max(50).describe("Term in years; for a loan already running, the whole years left"),
        months: z.number().int().min(0).max(11).optional().describe("Months on top of `years`, 0–11, for a remaining term such as 18 years 7 months"),
        extra_monthly_payment: z.number().positive().optional().describe("Amount overpaid every month on top of the scheduled payment"),
        lump_sums: z
          .array(
            z.object({
              year: z.number().int().min(1).max(50).describe("Year of the loan, 1 = the first twelve payments"),
              month: z.number().int().min(1).max(12).describe("Month within that year, 1–12"),
              amount: z.number().positive().describe("One-off overpayment"),
            }),
          )
          .max(50)
          .optional()
          .describe("One-off overpayments; ones after the end of the term are ignored"),
        chart: chartParam,
      },
      annotations: readOnly,
      _meta: chartUi,
    },
    async ({ amount, annual_rate_pct, years: wholeYears, months, extra_monthly_payment, lump_sums, chart }) => {
      const n = wholeYears * 12 + (months ?? 0);
      if (n < 1) return error("The term must be at least one month: give `years`, `months` or both.");
      const years = n / 12;
      const schedule = buildSchedule(annual_rate_pct / 100, years, amount);
      const yearly = [];
      for (let y = 0; y < Math.ceil(termMonths(years) / 12); y++) {
        const rows = schedule.slice(y * 12, y * 12 + 12);
        yearly.push({
          year: y + 1,
          interest: round2(rows.reduce((s, r) => s + r.interest, 0)),
          principal: round2(rows.reduce((s, r) => s + r.principal, 0)),
          closing_balance: round2(rows[rows.length - 1].balance),
        });
      }
      const totalInterest = schedule.reduce((s, r) => s + r.interest, 0);
      const overpaying = extra_monthly_payment !== undefined || (lump_sums?.length ?? 0) > 0;
      const extra = overpaying ? overpaymentPlan(annual_rate_pct / 100, years, amount, extra_monthly_payment ?? 0, lump_sums ?? []) : null;
      const result = json({
        monthly_payment: round2(schedule[0].payment),
        months_to_repay: schedule.length,
        total_paid: round2(schedule.reduce((s, r) => s + r.payment, 0)),
        total_interest: round2(totalInterest),
        ...(extra && {
          with_extra_payment: {
            extra_monthly_payment: extra_monthly_payment ?? 0,
            monthly_payment: round2(schedule[0].payment + (extra_monthly_payment ?? 0)),
            months_to_repay: extra.months,
            months_saved: termMonths(years) - extra.months,
            total_interest: round2(extra.totalInterest),
            interest_saved: round2(totalInterest - extra.totalInterest),
            total_overpaid: round2(extra.totalOverpaid),
            overpaid_by_year: extra.yearly
              .filter((y) => y.overpaid > 0.005)
              .map((y) => ({ year: y.year, overpaid: round2(y.overpaid), share_of_opening_balance_pct: round2(y.shareOfOpening * 100) })),
          },
        }),
        yearly,
        tool_page: `${SITE}/tools/lending`,
      });
      return withCharts(result, loanCharts(yearly, amount), chart);
    },
  );

  server.registerTool(
    "multiple_loans",
    {
      title: "Several loans together",
      description:
        "Several fixed-rate repayment loans at once — a mortgage, a car loan, a personal loan — each at its own real rate and with its own time left. Returns each loan's monthly payment, interest still to pay and when it ends, the totals (monthly payments, amount owed, interest, months until debt-free), and a year-by-year table of balances. " +
        "Also measures paying the same monthly total (plus `extra_monthly_payment`, if given) in two orders — highest rate first and smallest balance first — where a cleared loan's payment moves on to the next: months and interest saved for each, and the order. Both are reported as effects, not recommendations; lenders may charge for or cap overpayments. With charts of each loan's balance and of the total owed under each order.",
      inputSchema: {
        loans: z
          .array(
            z.object({
              name: z.string().max(40).optional().describe("The user's own name for it, e.g. \"Car\""),
              balance: z.number().min(0).describe("Amount still owed"),
              annual_rate_pct: z.number().min(0).max(100).describe("Annual interest rate in percent, e.g. 7.9"),
              years: z.number().int().min(0).max(50).describe("Whole years left"),
              months: z.number().int().min(0).max(11).optional().describe("Months left on top of `years`, 0–11"),
            }),
          )
          .min(1)
          .max(MAX_LOANS)
          .describe(`The loans, at most ${MAX_LOANS}`),
        extra_monthly_payment: z.number().min(0).optional().describe("Paid every month on top of all the scheduled payments, in both orders"),
        chart: chartParam,
      },
      annotations: readOnly,
      _meta: chartUi,
    },
    async ({ loans, extra_monthly_payment, chart }) => {
      const terms = loans.map((l) => l.years * 12 + (l.months ?? 0));
      const short = terms.findIndex((n) => n < 1);
      if (short >= 0) return error(`Loan ${short + 1} has no time left: give it at least one month in \`years\` or \`months\`.`);
      const plan = multiLoanPlan(
        loans.map((l, i) => ({ name: l.name, balance: l.balance, ratePct: l.annual_rate_pct, months: Math.min(MAX_LOAN_MONTHS, terms[i]) })),
        extra_monthly_payment ?? 0,
      );
      const names = loans.map((l, i) => l.name?.trim() || `Loan ${i + 1}`);
      const strategy = (run: LoanRun) => ({
        months_to_debt_free: run.months,
        months_saved: plan.baseline.months - run.months,
        total_interest: round2(run.totalInterest),
        interest_saved: round2(plan.baseline.totalInterest - run.totalInterest),
        order: run.order.map((i) => names[i]),
        loans: run.order.map((i) => ({ name: names[i], months_to_repay: run.loans[i].monthsToClear, interest: round2(run.loans[i].interest) })),
      });
      const yearly = plan.baseline.yearly.map((row, year) => ({
        year,
        // In the order of `loans` (names can repeat, so not keyed by name).
        balances: row.map(round2),
        total: round2(row.reduce((s, b) => s + b, 0)),
      }));
      const result = json({
        loans: plan.loans.map((l, i) => ({
          name: names[i],
          balance: l.balance,
          annual_rate_pct: l.ratePct,
          months_left: l.months,
          monthly_payment: round2(plan.payments[i]),
          interest_to_pay: round2(plan.baseline.loans[i].interest),
          months_to_repay: plan.baseline.loans[i].monthsToClear,
        })),
        total_balance: round2(plan.totalBalance),
        total_monthly_payment: round2(plan.totalMonthlyPayment),
        total_interest: round2(plan.baseline.totalInterest),
        months_to_debt_free: plan.baseline.months,
        same_monthly_total: {
          extra_monthly_payment: plan.extraMonthly,
          monthly_total: round2(plan.totalMonthlyPayment + plan.extraMonthly),
          highest_rate_first: strategy(plan.highestRate),
          smallest_balance_first: strategy(plan.smallestBalance),
        },
        yearly,
        assumptions: "Fixed rates, monthly payments; each payment clears what is owed over the time left. In the two orders, a cleared loan's payment moves to the next loan and overpayments carry no charge. Figures, not advice.",
        tool_page: `${SITE}/tools/lending?tab=loans`,
      });
      return withCharts(result, multiLoanCharts(names, plan), chart);
    },
  );

  server.registerTool(
    "compound_interest",
    {
      title: "Compound interest",
      description:
        "Grows an initial sum plus a fixed monthly contribution at an assumed annual return, compounded monthly. Returns the final value, total contributed, interest earned and a year-by-year table, with a chart of what was paid in and what it grew by; with `inflation_pct`, also the final value in today's money. The return is an assumption the user supplies, not a forecast.",
      inputSchema: {
        initial_capital: z.number().min(0).describe("Starting amount"),
        monthly_contribution: z.number().min(0).describe("Amount added at the end of every month"),
        annual_return_pct: z.number().min(-50).max(100).describe("Assumed annual return in percent, e.g. 7"),
        years: z.number().int().min(1).max(80).describe("Number of years"),
        inflation_pct: z
          .number()
          .min(-5)
          .max(50)
          .optional()
          .describe("Assumed annual inflation, percent; adds real_final_value, the final value in today's money"),
        chart: chartParam,
      },
      annotations: readOnly,
      _meta: chartUi,
    },
    async ({ initial_capital, monthly_contribution, annual_return_pct, years, inflation_pct, chart }) => {
      const r = compoundGrowth(initial_capital, monthly_contribution, years, annual_return_pct);
      const result = json({
        final_value: r.finalValue,
        total_contributed: r.totalInvested,
        interest_earned: r.totalInterest,
        return_multiple: round2(r.returnMultiple),
        ...(inflation_pct !== undefined && {
          inflation_pct,
          real_final_value: Math.round(realValue(r.finalValue, inflation_pct, years)),
        }),
        yearly: r.rows,
        tool_page: `${SITE}/tools/compound-interest`,
      });
      return withCharts(result, [compoundChart(r.rows, annual_return_pct, inflation_pct)], chart);
    },
  );

  const FLOW_PROBLEMS: Record<FlowProblem, string> = {
    no_flows: "Give at least one dated amount in `flows`.",
    bad_date: "Dates must be real dates written YYYY-MM-DD.",
    bad_amount: "Every amount must be a number.",
    bad_value: "current_value must be zero or more.",
    after_value_date: "A flow is dated after value_date. Move it, or set value_date later.",
    no_money_in: "At least one flow must be money put in (a positive amount).",
  };

  server.registerTool(
    "investment_return",
    {
      title: "Investment return (XIRR)",
      description:
        "The real annual return on an investment with money put in and taken out on different dates: the money-weighted rate (XIRR, as Excel calculates it, 365-day years), next to the simple return (gain ÷ money put in), the gain and the money multiple, with a chart of money in against what it is worth. " +
        "Give each deposit as a positive amount and each withdrawal as a negative one, plus what the investment is worth on `value_date` (default today). " +
        "Optionally `compare_symbol` — an index, fund or stock the user names (Yahoo Finance symbol, e.g. ^GSPC, ^FTSE, VWRL.L) — replays the same deposits and withdrawals in it at each date's close and returns what that would be worth and its annual return. The tool never picks one. Index prices leave out dividends. Set `currency` to the flows' currency so the comparison is converted at daily FX rates. " +
        "Historical, not a forecast or recommendation.",
      inputSchema: {
        flows: z
          .array(
            z.object({
              date: z.string().describe("YYYY-MM-DD"),
              amount: z.number().describe("Positive: money put in. Negative: money taken out"),
            }),
          )
          .min(1)
          .max(500)
          .describe("Every deposit and withdrawal, in any order"),
        current_value: z.number().min(0).describe("What the investment is worth on value_date"),
        value_date: z.string().optional().describe("YYYY-MM-DD the current value is for; default today"),
        compare_symbol: z.string().min(1).max(15).optional().describe("Optional index, fund or stock the user names to replay the same flows in, e.g. ^GSPC"),
        currency: z
          .string()
          .regex(/^[A-Za-z]{3}$/, "A three-letter ISO currency code, e.g. GBP")
          .optional()
          .describe("ISO currency of the flows, e.g. GBP, USD, EUR; with compare_symbol, its prices are converted into it"),
        chart: chartParam,
      },
      annotations: { ...readOnly, openWorldHint: true },
      _meta: chartUi,
    },
    async ({ flows, current_value, value_date, compare_symbol, currency, chart }) => {
      const today = new Date().toISOString().slice(0, 10);
      const valueDate = value_date ?? today;
      const problem = checkFlows(flows, current_value, valueDate);
      if (problem) return error(FLOW_PROBLEMS[problem]);
      if (valueDate > today) return error("value_date can't be in the future.");
      const r = investmentReturn(flows, current_value, valueDate);
      if (r.years <= 0) return error("The first flow is on value_date itself: there is no time for a return yet.");
      const base = currency?.toUpperCase();

      let comparison: Record<string, unknown> | null = null;
      let comparisonUnavailable: string | null = null;
      let replayPath: { label: string; path: { date: string; value: number }[] } | undefined;
      if (compare_symbol) {
        const s = normaliseSymbol(compare_symbol);
        if (!s) return error(`"${compare_symbol}" isn't a valid ticker. Use a Yahoo Finance symbol such as ^GSPC or VWRL.L.`);
        const range = rangeFor(r.firstDate, today);
        const h = await getPriceHistory(s, range).catch((err) => (isUnknownSymbol(err) ? ("unknown" as const) : null));
        if (h === "unknown") return error(`No price data for ${s}.`);
        if (!h) comparisonUnavailable = "Price data is temporarily unavailable, so the comparison was left out.";
        else {
          const listing = majorCurrency(h.currency || "");
          let points = convertPoints(h.points, null, listing.scale);
          let fxUsed: string | null = null;
          if (base && listing.code && listing.code !== base) {
            const fx = await getPriceHistory(`${listing.code}${base}=X`, range).catch(() => null);
            if (fx) {
              points = convertPoints(h.points, fx.points, listing.scale);
              fxUsed = `${listing.code}${base}=X`;
            } else comparisonUnavailable = `No FX history to convert ${listing.code} into ${base}, so the comparison was left out.`;
          }
          if (!comparisonUnavailable) {
            const rep = replayFlows(flows, points, valueDate);
            if (!rep.ok) {
              comparisonUnavailable =
                rep.problem === "history_too_short"
                  ? `${s}'s price history available here starts on ${rep.date}, after the first flow, so the comparison was left out.`
                  : `On ${rep.date} the withdrawal was more than the same money in ${s} would have been worth, so the comparison was left out.`;
            } else {
              const measuredIn = base && fxUsed ? base : listing.code || null;
              comparison = {
                symbol: s,
                name: h.name,
                listing_currency: h.currency || null,
                measured_in: measuredIn,
                ...(fxUsed && { fx_rate_used: fxUsed }),
                value: round2(rep.value),
                gain: round2(rep.result.gain),
                annual_return_pct: rep.result.annualReturnPct === null ? null : round2(rep.result.annualReturnPct),
                difference_pct_points:
                  rep.result.annualReturnPct === null || r.annualReturnPct === null ? null : round2(r.annualReturnPct - rep.result.annualReturnPct),
                note:
                  "Each deposit bought, and each withdrawal sold, at the close on or before its date (Yahoo Finance, delayed). Price only: dividends are not included unless the symbol is a total-return index or an accumulating fund." +
                  (!base && listing.code ? ` Prices are in ${listing.code}; the flows were assumed to be too — set currency to convert.` : ""),
              };
              replayPath = { label: `Same money in ${h.name || s}`, path: rep.path };
            }
          }
        }
      }

      const link = new URLSearchParams({ f: encodeFlows(flows), v: String(current_value), on: valueDate });
      if (comparison) link.set("vs", String(comparison.symbol));
      const query = link.toString();
      const result = json({
        annual_return_pct: r.annualReturnPct === null ? null : round2(r.annualReturnPct),
        simple_return_pct: round2(r.simpleReturnPct),
        gain: round2(r.gain),
        total_put_in: round2(r.totalIn),
        total_taken_out: round2(r.totalOut),
        current_value,
        money_multiple: round2(r.multiple),
        first_date: r.firstDate,
        value_date: valueDate,
        years: round2(r.years),
        currency: base ?? null,
        explanation:
          "The simple return counts every unit of money the same however long it was invested. The annual return (XIRR) weights each deposit by the time it was at work, so it is the figure to compare with a savings rate or an index.",
        ...(r.shortPeriod && {
          short_period_note: "Less than a year: an annual rate stretches the period out to twelve months, so it can look much bigger or smaller than the actual change.",
        }),
        ...(comparison && { comparison }),
        ...(comparisonUnavailable && { comparison_unavailable: comparisonUnavailable }),
        tool_page: query.length < 1800 ? `${SITE}/tools/investment-return?${query}` : `${SITE}/tools/investment-return`,
      });
      return withCharts(result, [investmentReturnChart(netInvestedSteps(flows), valueDate, current_value, base, replayPath)], chart);
    },
  );

  // ── Life Plan ─────────────────────────────────────────────────────────────
  // Same maths as /tools/life-plan (lib/life-plan.ts). Inputs mirror the page's
  // boxes; cleanPlan clamps them exactly as it clamps a share link.

  const money = (what: string) => z.number().min(0).max(1e9).describe(what);
  const eventYear = z.number().int().describe("Calendar year it happens (this year or later)");
  const eventLabel = z.string().max(40).optional().describe("The user's own name for it, e.g. \"Wedding\"");
  const lifeEvent = z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("home"),
      year: eventYear,
      label: eventLabel,
      price: money("Price in today's money; it grows at house_price_pct until the year bought"),
      deposit_pct: z.number().min(0).max(100).default(10).describe("Deposit, percent of the price"),
      buying_costs: money("Stamp duty, fees and moving, today's money").default(0),
      mortgage_rate_pct: z.number().min(0).max(30).default(4.5).describe("Mortgage rate, percent a year"),
      term_years: z.number().int().min(1).max(40).default(25).describe("Mortgage term in years"),
      sell_current_home: z.boolean().optional().describe("Sell the home owned at the time first (its equity goes to the deposit). Default: true when there is one"),
    }),
    z.object({
      kind: z.literal("baby"),
      year: eventYear,
      label: eventLabel,
      cost_per_year: money("Extra costs a year (childcare etc.), today's money"),
      years: z.number().int().min(0).max(30).default(4).describe("For how many years those costs last"),
      income_drop_pct: z.number().min(0).max(100).default(0).describe("Household take-home lost in the year of the birth, percent (parental leave)"),
    }),
    z.object({ kind: z.literal("one_off"), year: eventYear, label: eventLabel, amount: money("One-off cost, today's money (a wedding, a car)") }),
    z.object({
      kind: z.literal("recurring"),
      year: eventYear,
      label: eventLabel,
      amount: money("Cost per year, today's money (school fees, a parent's care)"),
      years: z.number().int().min(0).max(50).describe("For how many years; 0 = from then on"),
    }),
    z.object({
      kind: z.literal("income_change"),
      year: eventYear,
      label: eventLabel,
      change_pct: z.number().min(-100).max(500).describe("Change in household take-home: +20 a promotion, −40 part-time, −100 a career break"),
      years: z.number().int().min(0).max(50).default(0).describe("For how many years; 0 = from then on"),
    }),
    z.object({ kind: z.literal("windfall"), year: eventYear, label: eventLabel, amount: money("Money received, today's money (an inheritance, a bonus)") }),
    z.object({ kind: z.literal("retire"), year: eventYear, label: eventLabel, pension_per_year: money("Pension income a year after retiring, today's money; replaces take-home pay") }),
  ]);
  const housing = z.discriminatedUnion("type", [
    z.object({ type: z.literal("rent"), rent_monthly: money("Rent per month, today") }),
    z.object({
      type: z.literal("own"),
      home_value: money("What the home is worth today"),
      mortgage_left: money("Mortgage still owed").default(0),
      mortgage_rate_pct: z.number().min(0).max(30).default(4).describe("Mortgage rate, percent a year"),
      years_left: z.number().int().min(0).max(40).default(0).describe("Years left on the mortgage"),
    }),
  ]);
  // Plan B takes only what differs, so its fields carry no defaults: zod would
  // otherwise fill an omitted rate with the default rather than Plan A's.
  const planBFields = {
    savings: z.number().min(-1e9).max(1e9).describe("Savings and investments today (not the home, not pensions)"),
    take_home_per_year: money("Household take-home pay per year, after tax"),
    spending_per_year: money("Living costs per year, excluding rent or mortgage"),
    housing: housing.describe("Renting or owning today"),
    other_debt: z
      .object({
        balance: money("Loans and cards owed today"),
        rate_pct: z.number().min(0).max(100).default(0).describe("Interest, percent a year"),
        years: z.number().int().min(0).max(40).default(5).describe("Years to repay, in equal payments"),
      })
      .optional()
      .describe("Debts other than the mortgage"),
    pay_growth_pct: z.number().min(-10).max(20).describe("Pay growth a year, percent (assumption)"),
    inflation_pct: z.number().min(-5).max(20).describe("Inflation a year, percent (assumption)"),
    return_pct: z.number().min(-20).max(30).describe("Return on savings a year, percent (assumption)"),
    house_price_pct: z.number().min(-20).max(30).describe("House-price growth a year, percent (assumption)"),
    withdrawal_pct: z.number().min(0).max(20).describe("For the financial-independence year: share of savings drawn each year, percent"),
    events: z.array(lifeEvent).max(MAX_EVENTS).describe("Life events on the timeline"),
  };
  const withDefault = <T extends z.ZodType>(schema: T, value: z.input<T>) => schema.default(value as never).describe(schema.description ?? "");
  const planFields = {
    ...planBFields,
    pay_growth_pct: withDefault(planBFields.pay_growth_pct, DEFAULT_ASSUMPTIONS.payGrowthPct),
    inflation_pct: withDefault(planBFields.inflation_pct, DEFAULT_ASSUMPTIONS.inflationPct),
    return_pct: withDefault(planBFields.return_pct, DEFAULT_ASSUMPTIONS.returnPct),
    house_price_pct: withDefault(planBFields.house_price_pct, DEFAULT_ASSUMPTIONS.housePricePct),
    withdrawal_pct: withDefault(planBFields.withdrawal_pct, DEFAULT_ASSUMPTIONS.withdrawalPct),
    events: withDefault(planBFields.events, []),
  };
  type PlanInput = { [K in keyof typeof planFields]: z.infer<(typeof planFields)[K]> };

  function toPlan(p: PlanInput, startYear: number): Plan | null {
    const owned = p.housing.type === "own";
    const raw = {
      savings: p.savings,
      takeHome: p.take_home_per_year,
      spending: p.spending_per_year,
      housing:
        p.housing.type === "own"
          ? { kind: "own", value: p.housing.home_value, mortgage: p.housing.mortgage_left, ratePct: p.housing.mortgage_rate_pct, yearsLeft: p.housing.years_left }
          : { kind: "rent", rentMonthly: p.housing.rent_monthly },
      debt: p.other_debt ? { balance: p.other_debt.balance, ratePct: p.other_debt.rate_pct, years: p.other_debt.years } : { balance: 0, ratePct: 0, years: 0 },
      payGrowthPct: p.pay_growth_pct,
      inflationPct: p.inflation_pct,
      returnPct: p.return_pct,
      housePricePct: p.house_price_pct,
      withdrawalPct: p.withdrawal_pct,
      // Homes in year order, so "a home owned at the time" is known for each purchase.
      events: [...p.events]
        .sort((a, b) => a.year - b.year)
        .map((e, i, all) => {
          switch (e.kind) {
            case "home": {
              const homeBefore = owned || all.slice(0, i).some((x) => x.kind === "home");
              return { kind: "home", year: e.year, label: e.label, price: e.price, depositPct: e.deposit_pct, costs: e.buying_costs, ratePct: e.mortgage_rate_pct, termYears: e.term_years, sellCurrent: e.sell_current_home ?? homeBefore };
            }
            case "baby":
              return { kind: "baby", year: e.year, label: e.label, costPerYear: e.cost_per_year, years: e.years, incomeDropPct: e.income_drop_pct };
            case "one_off":
              return { kind: "oneOff", year: e.year, label: e.label, amount: e.amount };
            case "recurring":
              return { kind: "recurring", year: e.year, label: e.label, amount: e.amount, years: e.years };
            case "income_change":
              return { kind: "income", year: e.year, label: e.label, changePct: e.change_pct, years: e.years };
            case "windfall":
              return { kind: "windfall", year: e.year, label: e.label, amount: e.amount };
            case "retire":
              return { kind: "retire", year: e.year, label: e.label, pension: e.pension_per_year };
          }
        }),
    };
    return cleanPlan(raw, startYear);
  }

  server.registerTool(
    "life_plan",
    {
      title: "Life plan",
      description:
        "A household's savings, homes, debts and net worth projected year by year, with life events on a timeline — buying a home (optionally selling the current one), a baby, one-off and regular costs, a pay rise, part-time work or a career break, a windfall, retirement. " +
        "Returns the dates that matter (savings running out, a home deposit that isn't there yet and the year it would be, mortgage paid off, debt-free, financial independence at the withdrawal rate, net worth passing 100k/250k/500k/1M in today's money), a year-by-year table and charts of net worth and savings. " +
        "Give `plan_b` to compare a second version: it starts as a copy of the plan and takes only what differs (its `events`, if given, replace the plan's). " +
        "Every amount is in today's money and grows with inflation (house prices with their own rate) to the year it happens; rows are end-of-year, mortgages repaid monthly. All growth rates are the user's assumptions — a planning sketch, not a forecast or advice.",
      inputSchema: {
        ...planFields,
        plan_b: z.object(planBFields).partial().optional().describe("A second version to compare: only the fields that differ from the plan"),
        years: z.number().int().min(5).max(MAX_HORIZON).default(30).describe("How many years to project, from this year"),
        currency: z.enum(["GBP", "USD", "EUR"]).optional().describe("Currency of the amounts, for the chart labels; nothing is converted"),
        chart: chartParam,
      },
      annotations: readOnly,
      _meta: chartUi,
    },
    async (args) => {
      const { plan_b, years, currency, chart, ...a } = args;
      const startYear = new Date().getUTCFullYear();
      const early = [...a.events, ...(plan_b?.events ?? [])].find((e) => e.year < startYear);
      if (early) return error(`Event years start this year (${startYear}); one is in ${early.year}.`);

      const inputs: PlanInput[] = [a, ...(plan_b ? [{ ...a, ...plan_b }] : [])];
      const plans = inputs.map((p) => toPlan(p, startYear)!);
      const names = plans.length > 1 ? ["Plan A", "Plan B"] : ["Plan"];
      const lastYear = startYear + years - 1;
      const outside = plans.flatMap((p) => p.events).filter((e) => e.year > lastYear).length;

      const fmt = (n: number) => `${currency ? { GBP: "£", USD: "$", EUR: "€" }[currency] : ""}${Math.round(n).toLocaleString("en-GB")}`;
      const projections = plans.map((p) => project(p, startYear, years));
      const real = (p: Plan, n: number, year: number) => Math.round(n / todaysMoney(p, startYear, year));

      const out = projections.map((pr, i) => {
        const p = plans[i];
        const milestones = pr.milestones.map((m) => {
          switch (m.kind) {
            case "cashOut":
              return { kind: "savings_run_out", year: m.year, text: `Savings run out in ${m.year}.` };
            case "depositShort":
              return {
                kind: "deposit_short",
                year: m.year,
                needed: Math.round(m.needed),
                have: Math.round(m.have),
                ready_year: m.readyYear,
                text: `${m.year} home: ${fmt(m.needed)} needed for the deposit and costs, ${fmt(m.have)} available. ${m.readyYear ? `Ready by ${m.readyYear} if nothing else changes.` : "Not ready within these years."}`,
              };
            case "mortgageFree":
              return { kind: "mortgage_paid_off", year: m.year, text: `Mortgage paid off in ${m.year}.` };
            case "debtFree":
              return { kind: "debt_free", year: m.year, text: `Debt-free in ${m.year}.` };
            case "independent":
              return { kind: "financially_independent", year: m.year, text: `Financially independent in ${m.year}: savings could cover costs at the ${p.withdrawalPct}% withdrawal rate.` };
            case "netWorth":
              return { kind: "net_worth_mark", year: m.year, amount_todays_money: m.amount, text: `Net worth passes ${fmt(m.amount)} (today's money) in ${m.year}.` };
          }
        });
        const end = pr.rows.at(-1)!;
        return {
          name: names[i],
          today: { savings: Math.round(pr.start.savings), home_value: Math.round(pr.start.homeValue), mortgage: Math.round(pr.start.mortgage), other_debt: Math.round(pr.start.otherDebt), net_worth: Math.round(pr.start.netWorth) },
          milestones,
          at_end: { year: end.year, savings: Math.round(end.savings), net_worth: Math.round(end.netWorth), net_worth_todays_money: real(p, end.netWorth, end.year) },
          yearly: pr.rows.map((r) => ({
            year: r.year,
            income: Math.round(r.income),
            living_costs: Math.round(r.living),
            housing: Math.round(r.housing),
            debt_payments: Math.round(r.debtPayments),
            one_offs: Math.round(r.oneOffs),
            inflows: Math.round(r.inflows),
            net_cash: Math.round(r.netCash),
            savings: Math.round(r.savings),
            home_value: Math.round(r.homeValue),
            mortgage: Math.round(r.mortgage),
            other_debt: Math.round(r.otherDebt),
            net_worth: Math.round(r.netWorth),
            net_worth_todays_money: real(p, r.netWorth, r.year),
          })),
        };
      });

      const query = new URLSearchParams({ p: encodeShared({ horizon: years, plans }) }).toString();
      const result = json({
        start_year: startYear,
        last_year: lastYear,
        currency: currency ?? null,
        plans: out,
        ...(out.length > 1 && {
          b_minus_a_at_end: {
            net_worth: out[1].at_end.net_worth - out[0].at_end.net_worth,
            net_worth_todays_money: out[1].at_end.net_worth_todays_money - out[0].at_end.net_worth_todays_money,
            savings: out[1].at_end.savings - out[0].at_end.savings,
          },
        }),
        ...(outside > 0 && { events_after_last_year: `${outside} event(s) fall after ${lastYear} and are not in these figures; raise \`years\` to include them.` }),
        units_note: "Yearly figures are each year's own money (nominal), end-of-year; net_worth_todays_money divides by inflation since this year. Savings grow at return_pct only while positive.",
        assumptions_note: "Every rate is the user's assumption, not a forecast. Taxes on savings, pensions other than the retirement income given, and benefits are not modelled.",
        tool_page: query.length < 1800 ? `${SITE}/tools/life-plan?${query}` : `${SITE}/tools/life-plan`,
      });
      const chartPlans = projections.map((pr, i) => ({
        name: names[i],
        rows: pr.rows.map((r) => ({ year: r.year, netWorth: r.netWorth / todaysMoney(plans[i], startYear, r.year), savings: r.savings / todaysMoney(plans[i], startYear, r.year) })),
      }));
      return withCharts(result, lifePlanCharts(chartPlans, currency), chart);
    },
  );

  // ── Planning: pension pot and the full financial plan ───────────────────
  // financial_plan enforces the planning standards in code (questions first,
  // assumptions confirmed, five stress tests, levers as effects, fixed footer)
  // and links to /plan, the report page with charts and a PDF. Planning, not
  // advice: nothing here recommends a product or an action.

  server.registerTool(
    "pension_pot",
    {
      title: "Pension pot",
      description:
        `A UK defined-contribution pension pot in today's money (tax year ${TAX_YEAR}): grown to retirement from today's pot plus employee and employer contributions after fees and inflation, 25% tax-free cash (capped at the £268,275 lump sum allowance), the State Pension (pro rata to NI years), then the steady income the pot can pay alongside it until \`plan_to_age\`, after income tax. ` +
        "Returns the pot at retirement, the sustainable income (gross, net a year and a month), `life_plan_pension_per_year` to pass to life_plan's retire event, bridge years before the State Pension, warnings (retiring before the minimum pension age of 55, 57 from 2028; NI gaps; the £60,000 annual allowance), and with `target_income` the age the pot runs out at that income. " +
        "England/Wales/NI tax bands held at today's levels. Not modelled: defined benefit pensions, annuities, Scottish bands. Rates are the user's assumptions — a planning sketch, not advice.",
      inputSchema: {
        age: z.number().int().min(18).max(100).describe("Age today"),
        pot_today: z.number().min(0).max(1e9).describe("Total of defined-contribution pension pots today"),
        salary: z.number().min(0).max(1e7).default(0).describe("Gross salary a year, for contributions"),
        employee_pct: z.number().min(0).max(100).default(0).describe("Employee contribution, percent of salary"),
        employer_pct: z.number().min(0).max(100).default(0).describe("Employer contribution, percent of salary"),
        extra_monthly: z.number().min(0).max(1e6).default(0).describe("Extra paid in each month"),
        retire_age: z.number().int().min(19).max(100).default(67).describe("Age the pot starts paying an income"),
        plan_to_age: z.number().int().min(60).max(110).default(95).describe("Age the income must last to"),
        state_pension_age: z.number().int().min(60).max(75).default(67).describe("State Pension age (67 for most people born 1960–1977)"),
        ni_qualifying_years: z.number().int().min(0).max(50).default(35).describe("National Insurance qualifying years (35 for the full State Pension)"),
        tax_free_cash_pct: z.number().min(0).max(25).default(25).describe("Share of the pot taken tax-free at retirement, percent"),
        target_income: z.number().min(0).max(1e7).optional().describe("Gross yearly income wanted in retirement, today's money: returns the age the pot runs out"),
        return_pct: z.number().min(-20).max(30).default(5).describe("Return before retirement, percent a year (assumption)"),
        return_in_retirement_pct: z.number().min(-20).max(30).default(4).describe("Return during retirement, percent a year (assumption)"),
        fee_pct: z.number().min(0).max(5).default(0.5).describe("Total yearly charges, percent"),
        inflation_pct: z.number().min(-5).max(20).default(2.5).describe("Inflation, percent a year (assumption)"),
        pay_growth_pct: z.number().min(-10).max(20).default(3).describe("Pay growth, percent a year (assumption)"),
        chart: chartParam,
      },
      annotations: readOnly,
      _meta: chartUi,
    },
    async (a) => {
      if (!(a.age < a.retire_age && a.retire_age < a.plan_to_age)) return error("Need age < retire_age < plan_to_age.");
      const r = pensionPot({
        age: a.age,
        potToday: a.pot_today,
        salary: a.salary,
        employeePct: a.employee_pct,
        employerPct: a.employer_pct,
        extraMonthly: a.extra_monthly,
        retireAge: a.retire_age,
        planToAge: a.plan_to_age,
        statePensionAge: a.state_pension_age,
        niQualifyingYears: a.ni_qualifying_years,
        taxFreeCashPct: a.tax_free_cash_pct,
        targetIncome: a.target_income ?? null,
        returnPct: a.return_pct,
        returnInRetirementPct: a.return_in_retirement_pct,
        feePct: a.fee_pct,
        inflationPct: a.inflation_pct,
        payGrowthPct: a.pay_growth_pct,
      });
      const result = json({ tax_year: TAX_YEAR, ...r });
      return withCharts(result, pensionPotCharts(r.accumulation, r.drawdown, a.pot_today), a.chart);
    },
  );

  const housingInput = z
    .discriminatedUnion("type", [
      z.object({ type: z.literal("rent"), rent_monthly: z.number().min(0).max(1e6).optional().describe("Rent per month") }),
      z.object({
        type: z.literal("own"),
        home_value: z.number().min(0).max(1e9).optional().describe("What the home is worth"),
        mortgage_left: z.number().min(0).max(1e9).optional().describe("Mortgage still owed (0 if none)"),
        mortgage_rate_pct: z.number().min(0).max(30).optional().describe("Mortgage rate, percent a year"),
        years_left: z.number().int().min(0).max(40).optional().describe("Years left on the mortgage"),
      }),
    ])
    .optional();

  server.registerTool(
    "financial_plan",
    {
      title: "Financial plan",
      description:
        "A personal financial plan from a fact-find, to the standard set out by the FCA's cashflow-modelling expectations and ISO 22222: planning projections and scenarios, never advice or a recommendation. " +
        "IT ASKS BEFORE IT ANSWERS. Call it with whatever you know — even nothing. Until every required answer is in, it returns `status: needs_more_information` with ONE `next_question`: ask the user exactly that and do not guess or fill in an answer. Then it returns `status: confirm_assumptions`: show the user the assumptions and their reasons, and call again with any changes and `assumptions_confirmed: true`. " +
        "It also asks about an expected inheritance, other property and other income. When complete it returns: today's cashflow, milestones, five stress tests that always run (20% market fall at retirement, returns 2% lower, inflation 2% higher, living to 100, plus the base case) and a sixth without the inheritance whenever one is expected, three levers measured as effects (spend 10% less, retire 2 years later, pension +2%), flags, assumptions with reasons, a year-by-year projection, the report sections and a footer to show word for word, charts, and `report_page`: a link to the full report on financeplots.com with charts and a PDF download. " +
        "Everything is in today's money, net of income tax, NI and fees. One household income (a partner's figures can be combined). Not modelled: defined benefit pensions, dated goals, Scottish tax bands. For the conversation, use the `planning_session` prompt.",
      inputSchema: {
        age: z.number().int().min(18).max(100).optional().describe("Age today"),
        retire_age: z.number().int().min(19).max(100).optional().describe("Age they want to stop working"),
        gross_salary: z.number().min(0).max(1e7).optional().describe("Gross salary a year (combined if the partner's is included)"),
        has_partner: z.boolean().optional().describe("Shares finances with a partner"),
        partner_included_in_figures: z.boolean().optional().describe("The figures given include the partner's"),
        pension_pot: z.number().min(0).max(1e9).optional().describe("Defined-contribution pension pots today, total"),
        savings: z.number().min(-1e9).max(1e9).optional().describe("Savings and investments outside pensions"),
        spending_per_year: z.number().min(0).max(1e8).optional().describe("Spending a year, not counting rent or mortgage"),
        housing: housingInput.describe("Renting or owning, with rent or mortgage details"),
        employee_pension_pct: z.number().min(0).max(100).optional().describe("Employee pension contribution, percent of salary (assumed 5)"),
        employer_pension_pct: z.number().min(0).max(100).optional().describe("Employer pension contribution, percent of salary (assumed 3)"),
        ni_qualifying_years: z.number().int().min(0).max(50).optional().describe("National Insurance qualifying years (assumed 35)"),
        state_pension_age: z.number().int().min(60).max(75).optional().describe("State Pension age (assumed 67)"),
        spending_in_retirement: z.number().min(0).max(1e8).optional().describe("Spending a year in retirement, if different"),
        tax_free_cash_pct: z.number().min(0).max(25).optional().describe("Pension taken tax-free at retirement, percent (assumed 25)"),
        return_pct: z.number().min(-20).max(30).optional().describe("Investment return, percent a year before fees (assumed 5)"),
        fee_pct: z.number().min(0).max(5).optional().describe("Total yearly charges, percent (assumed 0.75)"),
        inflation_pct: z.number().min(-5).max(20).optional().describe("Inflation, percent a year (assumed 2.5)"),
        pay_growth_pct: z.number().min(-10).max(20).optional().describe("Pay growth, percent a year (assumed 3)"),
        plan_to_age: z.number().int().min(60).max(110).optional().describe("Age the plan runs to (assumed 95)"),
        inheritance_amount: z.number().min(0).max(1e9).optional().describe("Expected inheritance after inheritance tax, today's money; 0 if none (asked)"),
        inheritance_age: z.number().int().min(18).max(110).optional().describe("Age the inheritance is expected (asked when there is one)"),
        other_property_value: z.number().min(0).max(1e9).optional().describe("Other property owned besides the home, e.g. a buy-to-let; 0 if none (asked)"),
        other_property_rent_per_year: z.number().min(0).max(1e7).optional().describe("Rent from it a year, after letting costs, before tax; taxed as income"),
        other_property_sell_age: z.number().int().min(0).max(110).optional().describe("Age it is sold, proceeds after costs and tax added to savings; 0 to keep it"),
        other_income_per_year: z.number().min(0).max(1e7).optional().describe("Other income a year before tax (a business, a pension in payment, a room let); 0 if none (asked); taxed as income"),
        other_income_until_age: z.number().int().min(18).max(110).optional().describe("Age that income stops"),
        assumptions_confirmed: z.boolean().optional().describe("True once the user has seen the assumptions and kept or changed them"),
        chart: chartParam,
      },
      annotations: readOnly,
      _meta: chartUi,
    },
    async ({ chart, ...ff }) => {
      if (ff.age !== undefined && ff.retire_age !== undefined && ff.retire_age <= ff.age) return error("retire_age must be after age.");
      const r = financialPlan(ff as FactFind);
      if (r.status !== "complete") return json(r);
      const { projections, ...rest } = r;
      const outcomes = Object.fromEntries(Object.entries(r.findings.scenarios).map(([k, v]) => [k, v.money_runs_out_at_age]));
      const result = json({ ...rest, base_projection: projections.base, report_page: `${SITE}/plan?p=${encodePlan(ff as FactFind)}` });
      const endAge = (ff.plan_to_age ?? FP_DEFAULTS.plan_to_age);
      return withCharts(result, financialPlanCharts(projections, SCENARIO_LABELS, endAge, outcomes), chart);
    },
  );

  server.registerPrompt(
    "planning_session",
    {
      title: "Financial planning session",
      description: "Run a fact-find, build a financial plan with financial_plan, and write the report — planning projections, not advice.",
    },
    () => ({ messages: [{ role: "user" as const, content: { type: "text" as const, text: PLANNING_SESSION_PROMPT } }] }),
  );

  server.registerTool(
    "break_even",
    {
      title: "Break-even analysis",
      description:
        "Break-even point for a product or business: contribution margin, units and revenue needed to cover fixed costs, and — if current volume is given — current profit and margin of safety, with a chart of revenue against costs.",
      inputSchema: {
        fixed_costs: z.number().min(0).describe("Total fixed costs for the period (rent, payroll, etc.)"),
        selling_price: z.number().positive().describe("Selling price per unit"),
        variable_cost: z.number().min(0).describe("Variable cost per unit"),
        current_units: z.number().min(0).optional().describe("Units currently sold in the period, if known"),
        chart: chartParam,
      },
      annotations: readOnly,
      _meta: chartUi,
    },
    async ({ fixed_costs, selling_price, variable_cost, current_units, chart }) => {
      const r = breakEven(fixed_costs, selling_price, variable_cost, current_units ?? 0);
      if (r.bepUnits === null) {
        return error("The selling price must be higher than the variable cost per unit, otherwise the business never breaks even.");
      }
      const result = json({
        contribution_margin_per_unit: round2(r.cm),
        contribution_margin_ratio_pct: round2(r.cmRatio * 100),
        break_even_units: round2(r.bepUnits),
        break_even_revenue: round2(r.bepRevenue ?? 0),
        ...(current_units !== undefined && {
          current_revenue: round2(r.currentRevenue),
          current_profit: round2(r.currentProfit),
          margin_of_safety_units: round2(r.mosUnits ?? 0),
          margin_of_safety_pct: r.mosPct === null ? null : round2(r.mosPct),
        }),
        tool_page: `${SITE}/tools/break-even`,
      });
      return withCharts(result, [breakEvenChart(fixed_costs, selling_price, variable_cost, r.bepUnits, current_units || undefined)], chart);
    },
  );

  server.registerTool(
    "industry_multiples",
    {
      title: "Industry valuation multiples",
      description:
        "Industry averages for US listed companies (Damodaran, January 2026): EV/EBITDA, EV/Sales and forward P/E multiples, plus pre-tax operating margin, sales-to-invested-capital and cost of capital. Use an id with business_valuation or startup_valuation.",
      inputSchema: {},
      annotations: readOnly,
    },
    async () =>
      json({
        source: "Aswath Damodaran, NYU Stern — US industry averages, January 2026",
        note: "Averages for US listed companies. A private or smaller company usually trades at lower multiples and has a higher cost of capital; the P/E is a forward P/E (next year's expected earnings).",
        industries: INDUSTRIES.map((i) => ({
          id: i.id,
          label: i.label,
          ev_ebitda: i.ebitda,
          ev_sales: i.evSales,
          pe: i.pe,
          operating_margin_pct: i.opMargin,
          sales_to_capital: i.salesToCapital,
          cost_of_capital_pct: i.costOfCapital,
        })),
      }),
  );

  server.registerTool(
    "business_valuation",
    {
      title: "Business valuation (DCF + multiples)",
      description:
        "Values a private business four ways — a five-year discounted cash flow with a terminal value, EV/EBITDA, EV/Sales and P/E — and averages them. The DCF and EV multiples give enterprise value and P/E gives equity value, so each is converted with `net_debt` and both an equity value (what the shares are worth) and an enterprise value are returned, each with its own average. Multiples come from `industry` (see industry_multiples) unless given explicitly; the industry P/E is a forward P/E, so applied to trailing net income it tends to overstate a growing company. The discount rate defaults to the industry cost of capital. `dispersion` is the highest method value over the lowest; above 2 the methods disagree materially and the average needs care. " +
        "A method whose driver is zero or negative (FCF for the DCF, EBITDA for EV/EBITDA, net income for P/E) returns null, is listed in `excluded_methods` with the reason and is left out of the average; if EBITDA, net income and free cash flow are all zero or negative the call is rejected — use startup_valuation for a loss-making or early-stage company. For planning and education; not a fairness opinion.",
      inputSchema: {
        revenue: z.number().min(0).describe("Annual revenue"),
        ebitda: z.number().describe("Annual EBITDA"),
        net_income: z.number().describe("Annual net income"),
        free_cash_flow: z
          .number()
          .describe(
            "Annual unlevered free cash flow — free cash flow to the firm (FCFF): operating cash flow after tax, capex and working capital, before interest and debt repayments. It is discounted at WACC, so it must be FCFF, not free cash flow to equity. Year 0, grown from here.",
          ),
        growth_rate_pct: z.number().min(-50).max(100).default(10).describe("Annual FCF growth for years 1–5, percent"),
        discount_rate_pct: z
          .number()
          .min(0)
          .max(100)
          .optional()
          .describe("Discount rate (WACC), percent. Defaults to the industry's cost_of_capital_pct when `industry` is given, otherwise 12. The rate used is echoed in `discount_rate_used_pct`"),
        terminal_growth_pct: z.number().min(-10).max(20).default(2.5).describe("Growth after year 5, percent; must be below the discount rate"),
        industry: z.enum(INDUSTRIES.map((i) => i.id) as [string, ...string[]]).optional().describe("Industry id for default multiples"),
        ev_ebitda_multiple: z.number().min(0).optional().describe("Overrides the industry EV/EBITDA multiple"),
        ev_sales_multiple: z.number().min(0).optional().describe("Overrides the industry EV/Sales multiple"),
        pe_ratio: z.number().min(0).optional().describe("Overrides the industry P/E. The industry figure is a forward P/E (price over next year's expected earnings) for US listed companies"),
        net_debt: z.number().default(0).describe("Debt minus cash; negative if the company holds more cash than debt"),
        private_discount_pct: z
          .number()
          .min(0)
          .max(90)
          .default(0)
          .describe("Optional discount for a private, illiquid company, percent, as in startup_valuation. Taken off enterprise value before net debt, so cash isn't discounted. Nothing is applied unless given"),
        chart: chartParam,
      },
      annotations: readOnly,
      _meta: chartUi,
    },
    async (a) => {
      if (a.ebitda <= 0 && a.net_income <= 0 && a.free_cash_flow <= 0) {
        return error(
          "EBITDA, net income and free cash flow are all zero or negative, so the DCF, EV/EBITDA and P/E methods give no meaningful value. Use startup_valuation instead: its DCF projects the path from losses to a mature margin, and its revenue multiple works without profits.",
        );
      }
      const ind = INDUSTRIES.find((i) => i.id === a.industry);
      const discountRate = a.discount_rate_pct ?? ind?.costOfCapital ?? 12;
      if (a.terminal_growth_pct >= discountRate) {
        return error(`terminal_growth_pct must be lower than the discount rate (${discountRate}%), or the terminal value is infinite.`);
      }
      // Same defaults as the valuation page when no industry is chosen.
      const ebitdaMultiple = a.ev_ebitda_multiple ?? ind?.ebitda ?? 8;
      const evSalesMultiple = a.ev_sales_multiple ?? ind?.evSales ?? 2;
      const peRatio = a.pe_ratio ?? ind?.pe ?? 15;
      const r = valuation({
        revenue: a.revenue,
        ebitda: a.ebitda,
        netIncome: a.net_income,
        fcf: a.free_cash_flow,
        growthRatePct: a.growth_rate_pct,
        discountRatePct: discountRate,
        terminalGrowthPct: a.terminal_growth_pct,
        ebitdaMultiple,
        evSalesMultiple,
        peRatio,
        netDebt: a.net_debt,
        privateDiscountPct: a.private_discount_pct,
      });
      const byMethod = (m: typeof r.equity) => ({ dcf: m.dcf, ev_ebitda: m.evEbitda, ev_sales: m.evSales, pe: m.pe, average: m.average });
      const methodKey = { dcf: "dcf", evEbitda: "ev_ebitda", evSales: "ev_sales", pe: "pe" } as const;
      const warnings: string[] = [];
      const valid = 4 - r.excluded.length;
      if (valid < 2) {
        warnings.push(
          `Only ${valid} of the four methods has a meaningful input, so the "average" is a single method, not a cross-check. For a loss-making company, startup_valuation is the better tool.`,
        );
      }
      if (a.discount_rate_pct === undefined && ind) {
        warnings.push(
          `The discount rate (${discountRate}%) is the average cost of capital of US listed ${ind.label} companies. A small or private company is riskier and usually warrants a higher rate, which lowers the DCF; pass discount_rate_pct to set one.`,
        );
      }
      // Highest over lowest valid method, on enterprise value so net debt can't flip a sign.
      const evs = [r.enterprise.dcf, r.enterprise.evEbitda, r.enterprise.evSales, r.enterprise.pe].filter((x): x is number => x !== null && x > 0);
      const dispersion = evs.length >= 2 ? round2(Math.max(...evs) / Math.min(...evs)) : null;
      if (dispersion !== null && dispersion > 2) {
        warnings.push(
          `The methods disagree materially: the highest is ${dispersion}x the lowest, so read the average with caution. Check the growth and discount rate against the multiples, which come from listed companies.`,
        );
      }
      const result = json({
        equity_value: byMethod(r.equity),
        enterprise_value: byMethod(r.enterprise),
        excluded_methods: r.excluded.map((e) => ({ method: methodKey[e.method], reason: e.reason })),
        dispersion,
        net_debt: a.net_debt,
        discount_rate_used_pct: discountRate,
        discount_rate_source: a.discount_rate_pct !== undefined ? "given" : ind ? `${ind.label} cost of capital` : "default",
        private_discount_pct: a.private_discount_pct,
        multiples_used: { ev_ebitda: ebitdaMultiple, ev_sales: evSalesMultiple, pe: peRatio, industry: ind?.label ?? null },
        dcf_detail: { years: r.dcfRows, pv_of_terminal_value: r.pvTerminal },
        ...(warnings.length > 0 && { warnings }),
        tool_page: `${SITE}/tools/valuation`,
      });
      return withCharts(result, [valuationChart(byMethod(r.equity))], a.chart);
    },
  );

  server.registerTool(
    "startup_valuation",
    {
      title: "Startup valuation (Damodaran DCF, revenue multiple, funding round, runway)",
      description:
        "Values a young, early-stage or loss-making company. Four parts, each computed only when its inputs are given — pass whatever is known: " +
        "(1) dcf — Aswath Damodaran's intrinsic valuation for young companies: 10 years of revenue growth (the rate given for years 1–5, stepping down to terminal growth by year 10), an operating margin moving from today's to a mature target, reinvestment set by the sales-to-capital ratio, tax losses carried forward, a cost of capital falling to a mature level, and a probability that the business fails before maturing. Needs revenue, revenue_growth_pct and current_operating_margin_pct; target margin, sales-to-capital and cost of capital default to the `industry` averages (see industry_multiples). For a young firm the initial cost of capital is usually set above the industry average. " +
        "(2) revenue_multiple — revenue × EV/Sales from `industry` or `ev_sales_multiple`, with an optional private-company discount taken off that enterprise value, plus net cash (cash is never discounted). An industry EV/Sales assumes mature margins, so it flatters a company that is still loss-making. " +
        "(3) funding_round — the post-money valuation implied by the latest round: price_per_share × shares_outstanding, or investment ÷ stake_pct. That is a price paid for preferred shares with investor protections, not an intrinsic value, and usually overstates what an ordinary share is worth. " +
        "(4) runway — months of cash left: cash ÷ annual_burn.",
      inputSchema: {
        revenue: z.number().positive().optional().describe("Latest annual revenue (DCF and revenue multiple)"),
        revenue_growth_pct: z.number().min(-50).max(300).optional().describe("DCF: annual revenue growth for years 1–5, percent"),
        current_operating_margin_pct: z.number().min(-1000).max(100).optional().describe("DCF: today's operating (EBIT) margin, percent; negative if loss-making"),
        industry: z.enum(INDUSTRIES.map((i) => i.id) as [string, ...string[]]).optional().describe("Industry id: defaults for the DCF inputs and the EV/Sales multiple"),
        target_operating_margin_pct: z.number().min(-50).max(100).optional().describe("DCF: mature operating margin; defaults to the industry's"),
        years_to_target_margin: z.number().int().min(1).max(10).default(5).describe("DCF: year by which the target margin is reached"),
        sales_to_capital: z.number().positive().optional().describe("DCF: revenue per unit of capital invested; defaults to the industry's"),
        initial_cost_of_capital_pct: z.number().min(0).max(50).optional().describe("DCF: cost of capital for years 1–5, percent; defaults to the mature one"),
        mature_cost_of_capital_pct: z.number().min(0).max(30).optional().describe("DCF: cost of capital from year 10 on, percent; defaults to the industry's"),
        terminal_growth_pct: z.number().min(-5).max(10).default(2.5).describe("DCF: growth forever after year 10, percent; must be below the mature cost of capital"),
        tax_rate_pct: z.number().min(0).max(60).default(25).describe("DCF: marginal tax rate, percent"),
        net_operating_loss: z.number().min(0).default(0).describe("DCF: tax losses already carried forward"),
        failure_probability_pct: z.number().min(0).max(100).default(0).describe("DCF: chance the business fails before maturing, percent"),
        failure_proceeds: z.number().min(0).default(0).describe("DCF: amount recovered if it fails"),
        options_value: z.number().min(0).default(0).describe("DCF: value of employee options outstanding, subtracted from equity"),
        ev_sales_multiple: z.number().min(0).optional().describe("Revenue multiple: overrides the industry EV/Sales"),
        private_discount_pct: z.number().min(0).max(90).optional().describe("Revenue multiple: optional discount for a private, illiquid company, percent, taken off enterprise value before net cash is added. Nothing is applied unless given."),
        net_cash: z.number().default(0).describe("Cash minus debt (negative if net debt), added to reach equity value in the DCF and revenue multiple"),
        price_per_share: z.number().positive().optional().describe("Funding round: price paid per share"),
        shares_outstanding: z.number().positive().optional().describe("Shares in issue after the round (fully diluted if known); also gives the DCF a value per share"),
        investment: z.number().positive().optional().describe("Funding round: amount raised"),
        stake_pct: z.number().gt(0).max(100).optional().describe("Funding round: percentage of the company the round bought, used with investment"),
        cash: z.number().min(0).optional().describe("Runway: cash in the bank"),
        annual_burn: z.number().positive().optional().describe("Runway: cash used per year (net outflow)"),
        chart: chartParam,
      },
      annotations: readOnly,
      _meta: chartUi,
    },
    async (a) => {
      const ind = INDUSTRIES.find((i) => i.id === a.industry);
      const skipped: string[] = [];
      const round0 = (n: number) => Math.round(n);

      // (1) Damodaran DCF
      let dcf: Record<string, unknown> | null = null;
      const wantsDcf = a.revenue_growth_pct !== undefined || a.current_operating_margin_pct !== undefined;
      if (wantsDcf) {
        const target = a.target_operating_margin_pct ?? ind?.opMargin;
        const salesToCapital = a.sales_to_capital ?? ind?.salesToCapital;
        const mature = a.mature_cost_of_capital_pct ?? ind?.costOfCapital;
        const initial = a.initial_cost_of_capital_pct ?? mature;
        if (a.revenue === undefined || a.revenue_growth_pct === undefined || a.current_operating_margin_pct === undefined) {
          skipped.push("dcf: needs revenue, revenue_growth_pct and current_operating_margin_pct.");
        } else if (target === undefined || salesToCapital === undefined || mature === undefined || initial === undefined) {
          skipped.push("dcf: give an `industry`, or target_operating_margin_pct, sales_to_capital and mature_cost_of_capital_pct.");
        } else if (a.terminal_growth_pct >= mature) {
          skipped.push("dcf: terminal_growth_pct must be lower than the mature cost of capital.");
        } else {
          const r = youngCompanyDcf({
            revenue: a.revenue,
            revenueGrowthPct: a.revenue_growth_pct,
            currentMarginPct: a.current_operating_margin_pct,
            targetMarginPct: target,
            yearsToTargetMargin: a.years_to_target_margin,
            salesToCapital,
            initialCostOfCapitalPct: initial,
            matureCostOfCapitalPct: mature,
            terminalGrowthPct: a.terminal_growth_pct,
            taxRatePct: a.tax_rate_pct,
            netOperatingLoss: a.net_operating_loss,
            failureProbabilityPct: a.failure_probability_pct,
            failureProceeds: a.failure_proceeds,
            netCash: a.net_cash,
            optionsValue: a.options_value,
          });
          dcf = {
            assumptions: {
              industry: ind?.label ?? null,
              target_operating_margin_pct: target,
              sales_to_capital: salesToCapital,
              initial_cost_of_capital_pct: initial,
              mature_cost_of_capital_pct: mature,
              terminal_growth_pct: a.terminal_growth_pct,
              tax_rate_pct: a.tax_rate_pct,
              failure_probability_pct: a.failure_probability_pct,
            },
            years: r.years.map((y) => ({
              year: y.year,
              growth_pct: round2(y.growthPct),
              revenue: round0(y.revenue),
              operating_margin_pct: round2(y.marginPct),
              ebit: round0(y.ebit),
              tax: round0(y.tax),
              reinvestment: round0(y.reinvestment),
              fcff: round0(y.fcff),
              cost_of_capital_pct: round2(y.costOfCapitalPct),
              present_value: round0(y.pv),
            })),
            pv_of_10_years_cash_flows: round0(r.pvOfCashFlows),
            terminal_value: round0(r.terminalValue),
            pv_of_terminal_value: round0(r.pvTerminal),
            value_if_it_survives: round0(r.goingConcern),
            value_after_failure_risk: round0(r.operatingValue),
            equity_value: round0(r.equityValue),
            ...(a.shares_outstanding !== undefined && {
              value_per_share: Math.round((r.equityValue / a.shares_outstanding) * 10000) / 10000,
            }),
          };
        }
      }

      // (2)–(4) revenue multiple, funding round, runway
      const evSalesMultiple = a.ev_sales_multiple ?? ind?.evSales;
      const s = startupValuation({
        pricePerShare: a.price_per_share,
        sharesOutstanding: a.shares_outstanding,
        investment: a.investment,
        stakePct: a.stake_pct,
        revenue: a.revenue,
        evSalesMultiple,
        netCash: a.net_cash,
        privateDiscountPct: a.private_discount_pct,
        cash: a.cash,
        annualBurn: a.annual_burn,
      });

      const warnings: string[] = [];
      const margin = a.current_operating_margin_pct;
      if (s.revenueMultiple && margin !== undefined && (margin < 0 || (ind !== undefined && margin < ind.opMargin / 2))) {
        warnings.push(
          `The revenue multiple assumes mature margins: an industry EV/Sales reflects listed companies earning about ${ind ? `${ind.opMargin}%` : "a normal"} operating margin, against ${margin}% here, so it likely overstates the value. The DCF, which models the path to those margins, is the better guide.`,
        );
      }

      if (!dcf && !s.round && !s.revenueMultiple && s.runwayMonths === null) {
        return error(
          [
            "Give at least one set of inputs:",
            "dcf — revenue, revenue_growth_pct, current_operating_margin_pct and an industry;",
            "revenue multiple — revenue plus industry or ev_sales_multiple;",
            "funding round — price_per_share + shares_outstanding, or investment + stake_pct;",
            "runway — cash + annual_burn.",
            ...skipped,
          ].join(" "),
        );
      }

      const result = json({
        ...(dcf && { dcf }),
        ...(s.revenueMultiple && {
          revenue_multiple: {
            ev_sales_multiple: evSalesMultiple,
            industry: ind?.label ?? null,
            enterprise_value: round0(s.revenueMultiple.enterpriseValue),
            equity_value: round0(s.revenueMultiple.equityValue),
            private_discount_pct: a.private_discount_pct ?? 0,
            equity_value_after_discount: round0(s.revenueMultiple.afterDiscount),
          },
        }),
        ...(s.round && {
          funding_round: {
            post_money: round0(s.round.postMoney),
            pre_money: s.round.preMoney === null ? null : round0(s.round.preMoney),
            basis: s.round.basis,
          },
        }),
        ...(s.runwayMonths !== null && { runway_months: Math.round(s.runwayMonths * 10) / 10 }),
        ...(skipped.length > 0 && { skipped }),
        ...(warnings.length > 0 && { warnings }),
        notes: [
          "DCF method: A. Damodaran, 'Valuing Young, Start-up and Growth Companies' (2009). Industry inputs are US averages for listed companies, January 2026.",
          "The DCF is only as good as its growth, margin and failure assumptions; small changes move the value a lot.",
          "A funding-round price is what investors paid for preferred shares, which usually carry a liquidation preference; ordinary shares are normally worth less.",
        ],
        tool_page: `${SITE}/tools/valuation`,
      });
      const methodValues = [
        ...(dcf ? [{ label: "DCF", value: dcf.equity_value as number }] : []),
        ...(s.revenueMultiple ? [{ label: "Revenue multiple", value: Math.round(s.revenueMultiple.afterDiscount) }] : []),
        ...(s.round ? [{ label: "Funding round (post-money)", value: Math.round(s.round.postMoney) }] : []),
      ];
      const dcfYears = dcf ? (dcf.years as { year: number; revenue: number; fcff: number }[]) : null;
      return withCharts(result, startupCharts(dcfYears, methodValues), a.chart);
    },
  );

  // ── Market and macro data ────────────────────────────────────────────────

  server.registerTool(
    "us_macro_indicators",
    {
      title: "US macro indicators",
      description:
        "Latest US macro data from FRED: real GDP, industrial production, CPI, core CPI, PCE and core PCE inflation (year-on-year %; core PCE is the measure the Fed's 2% target refers to), unemployment, the Fed funds rate (daily effective rate) and the 10-year Treasury yield, each with its change from the prior reading and its date. Monthly and quarterly series report the latest published period, which can be a month or more behind today.",
      inputSchema: {},
      annotations: { ...readOnly, openWorldHint: true },
    },
    async () => {
      const apiKey = process.env.FRED_API_KEY;
      if (!apiKey) return error("Macro data is temporarily unavailable.");
      const indicators = await fetchIndicators(apiKey);
      return json({
        source: "Federal Reserve Bank of St. Louis (FRED)",
        units: "percent",
        indicators: indicators.map((i) => ({ ...i, value: round2(i.value), change: i.change === null ? null : round2(i.change) })),
        tool_page: `${SITE}/tools/macro-dashboard`,
      });
    },
  );

  server.registerTool(
    "market_snapshot",
    {
      title: "Market snapshot",
      description:
        "Latest level and daily change for major stock indices (S&P 500, Nasdaq, Dow Jones, FTSE 100, DAX), FX (EUR/USD, GBP/USD, USD/JPY), gold, WTI oil, Bitcoin, the US 10-year yield and the VIX (group \"Volatility\"). Delayed quotes from Yahoo Finance; `as_of` (UTC) gives the time of each quote, and of the latest one for the response. For the 10-year yield, price is the yield in percent and `change_bp` is its daily move in basis points; its change_pct is a percentage of the yield itself (a move from 4.00% to 4.12% is +3%), kept for compatibility but not how yields are usually quoted.",
      inputSchema: {},
      annotations: { ...readOnly, openWorldHint: true },
    },
    async () => {
      const quotes = await getMarketQuotes();
      const times = quotes.map((q) => q.time).filter((t): t is string => t !== null).sort();
      return json({
        source: "Yahoo Finance (delayed)",
        as_of: times.at(-1) ?? null,
        quotes: quotes.map((q) => ({
          label: q.label,
          symbol: q.symbol,
          group: q.group,
          price: q.price,
          // FX moves are often under 0.005, which two decimals would show as 0
          change: q.change === null ? null : q.group === "FX" ? Math.round(q.change * 1e4) / 1e4 : round2(q.change),
          change_pct: q.changePct === null ? null : round2(q.changePct),
          // A yield's move in basis points: 4.00% → 4.12% is +12 bp
          ...(q.group === "Rates" && { change_bp: q.change === null ? null : Math.round(q.change * 1000) / 10 }),
          currency: q.currency,
          as_of: q.time,
        })),
      });
    },
  );

  server.registerTool(
    "price_history",
    {
      title: "Price history",
      description:
        "Closing-price history for one ticker the user names (Yahoo Finance symbol: AAPL, SAN.MC, BRK-B, ^GSPC, EURUSD=X…) over 1m, 6m, 1y, 5y or max. Returns the change over the period, the high and low closes with dates, the last close against its 200-day moving average, annualised volatility, the series thinned to at most `max_points`, and a chart of the closes. Raw prices, not a forecast or recommendation.",
      inputSchema: {
        symbol: z.string().min(1).max(15).describe("Yahoo Finance ticker; add the exchange suffix outside the US, e.g. .MC Madrid, .L London, .PA Paris"),
        range: z.enum(PRICE_RANGES).default("1y").describe("Period to cover; 'max' uses weekly closes and has no 200-day average"),
        max_points: z.number().int().min(10).max(500).default(120).describe("Most points to return in the series"),
        chart: chartParam,
      },
      annotations: { ...readOnly, openWorldHint: true },
      _meta: chartUi,
    },
    async ({ symbol, range, max_points, chart }) => {
      const s = normaliseSymbol(symbol);
      if (!s) return error(`"${symbol}" isn't a valid ticker. Use a Yahoo Finance symbol such as AAPL or SAN.MC.`);
      try {
        const h = await getPriceHistory(s, range);
        const result = json({
          source: "Yahoo Finance (delayed)",
          symbol: h.symbol,
          name: h.name,
          currency: h.currency,
          exchange: h.exchange,
          range: h.range,
          interval: h.interval,
          stats: h.stats,
          points_total: h.points.length,
          points: thin(h.points, max_points),
          note: "Raw market data for education. Past prices say nothing about future returns; not investment advice or a recommendation.",
          tool_page: `${SITE}/tools/stock-analysis?symbol=${encodeURIComponent(h.symbol)}`,
        });
        return withCharts(result, [priceChart({ ...h, points: thin(h.points, 400) })], chart);
      } catch (err) {
        if (isUnknownSymbol(err)) return error(`No price data found for "${s}". Check the ticker and its exchange suffix.`);
        return error("Price data is temporarily unavailable.");
      }
    },
  );

  server.registerTool(
    "portfolio_analysis",
    {
      title: "Portfolio analysis",
      description:
        "Historical risk and return for a portfolio of up to eight tickers the user names, with weights held constant (rebalanced each period): change, annualised return, volatility, Sharpe ratio, largest fall, 95% historical VaR and expected shortfall, and for each holding its return, volatility, largest fall and share of the portfolio's risk, with charts of the portfolio's value and of each holding's weight against its share of risk. Weights are scaled to sum to 100. " +
        "VaR and expected shortfall are one-period losses: var95_daily_pct / expected_shortfall_95_daily_pct, or the _weekly_ pair for range 'max' (weekly closes) — not annual figures. var95_pct and expected_shortfall_95_pct carry the same values and are deprecated. " +
        "Set `base_currency` (e.g. USD, EUR, GBP) to convert every holding at daily Yahoo FX rates before computing returns, so currency moves count; without it each holding is measured in its own listing currency, and mixed currencies get a warning. Everything is historical — not a forecast or recommendation.",
      inputSchema: {
        holdings: z
          .array(
            z.object({
              symbol: z.string().min(1).max(15).describe("Yahoo Finance ticker, e.g. AAPL, SAN.MC, ^GSPC"),
              weight: z.number().positive().describe("Weight; any positive numbers, scaled to sum to 100"),
            }),
          )
          .min(1)
          .max(8),
        range: z.enum(["6m", "1y", "5y", "max"]).default("1y").describe("Period; 'max' uses weekly closes"),
        risk_free_pct: z.number().min(-5).max(30).default(0).describe("Annual risk-free rate for the Sharpe ratio, percent (us_macro_indicators has the Fed funds rate)"),
        base_currency: z
          .string()
          .regex(/^[A-Za-z]{3}$/, "A three-letter ISO currency code, e.g. USD")
          .optional()
          .describe("ISO currency to measure the whole portfolio in, e.g. USD, EUR, GBP. Omit to leave each holding in its own currency"),
        chart: chartParam,
      },
      annotations: { ...readOnly, openWorldHint: true },
      _meta: chartUi,
    },
    async ({ holdings, range, risk_free_pct, base_currency, chart }) => {
      const symbols = holdings.map((h) => normaliseSymbol(h.symbol));
      const bad = holdings.filter((_, i) => !symbols[i]).map((h) => h.symbol);
      if (bad.length) return error(`Not valid tickers: ${bad.join(", ")}. Use Yahoo Finance symbols such as AAPL or SAN.MC.`);
      if (new Set(symbols).size !== symbols.length) return error("A ticker appears twice; combine its weights.");

      const histories = await Promise.all(symbols.map((s) => getPriceHistory(s!, range).catch((err) => (isUnknownSymbol(err) ? null : Promise.reject(err))))).catch(() => undefined);
      if (!histories) return error("Price data is temporarily unavailable.");
      const missing = symbols.filter((_, i) => !histories[i]);
      if (missing.length) return error(`No price data for ${missing.join(", ")}. Fix or remove them — the portfolio isn't calculated with a holding missing.`);

      // Restate every holding in the base currency, if one was asked for.
      const base = base_currency?.toUpperCase();
      const currencies = histories.map((h) => majorCurrency(h!.currency));
      const series = histories.map((h) => h!.points);
      const fxUsed: Record<string, string> = {};
      const warnings: string[] = [];
      if (base) {
        const noCcy = histories.filter((h) => !h!.currency).map((h) => h!.symbol);
        if (noCcy.length) return error(`Yahoo doesn't report a currency for ${noCcy.join(", ")}, so it can't be converted to ${base}.`);
        const needed = [...new Set(currencies.map((c) => c.code).filter((c) => c !== base))];
        const fx = await Promise.all(needed.map((c) => getPriceHistory(`${c}${base}=X`, range).catch(() => null)));
        const noFx = needed.filter((_, i) => !fx[i]);
        if (noFx.length) return error(`No FX history to convert ${noFx.join(", ")} into ${base}. Check the currency code.`);
        needed.forEach((c) => (fxUsed[c] = `${c}${base}=X`));
        currencies.forEach((c, i) => {
          series[i] = convertPoints(series[i], c.code === base ? null : fx[needed.indexOf(c.code)]!.points, c.scale);
        });
      } else if (new Set(currencies.map((c) => c.code)).size > 1) {
        warnings.push(
          `The holdings trade in different currencies (${[...new Set(currencies.map((c) => c.code))].join(", ")}) and each is measured in its own, so currency moves are left out. Set base_currency to measure everything in the investor's currency.`,
        );
      }

      const r = analysePortfolio(
        holdings.map((h, i) => ({ symbol: symbols[i]!, weight: h.weight, points: series[i] })),
        risk_free_pct,
        range === "max" ? 52 : 252,
      );
      if (!r) return error("Not enough shared price history to analyse. Try a longer period.");
      const r2 = (n: number | null) => (n === null ? null : round2(n));
      const period = range === "max" ? "weekly" : "daily";
      const result = json({
        source: "Yahoo Finance (delayed)",
        period: { start: r.start, end: r.end, interval: range === "max" ? "weekly" : "daily" },
        risk_free_pct,
        base_currency: base ?? null,
        ...(Object.keys(fxUsed).length > 0 && { fx_rates_used: fxUsed }),
        portfolio: {
          change_pct: r2(r.change_pct),
          annualised_pct: r2(r.annualised_pct),
          volatility_pct: r2(r.volatility_pct),
          sharpe: r2(r.sharpe),
          max_drawdown: { pct: r2(r.max_drawdown.pct), peak: r.max_drawdown.peak, trough: r.max_drawdown.trough },
          [`var95_${period}_pct`]: r2(r.var95_pct),
          [`expected_shortfall_95_${period}_pct`]: r2(r.cvar95_pct),
          // Deprecated: same values, without the period in the name.
          var95_pct: r2(r.var95_pct),
          expected_shortfall_95_pct: r2(r.cvar95_pct),
          worst_period: { pct: r2(r.worst_period.pct), date: r.worst_period.date },
          undiversified_volatility_pct: r2(r.undiversified_volatility_pct),
        },
        holdings: r.holdings.map((h, i) => ({
          symbol: h.symbol,
          name: histories[i]!.name,
          currency: histories[i]!.currency,
          measured_in: base ?? currencies[i].code,
          weight_pct: r2(h.weight),
          change_pct: r2(h.change_pct),
          annualised_pct: r2(h.annualised_pct),
          volatility_pct: r2(h.volatility_pct),
          max_drawdown_pct: r2(h.max_drawdown_pct),
          risk_share_pct: r2(h.risk_share_pct),
        })),
        value_path: thin(r.path, 60).map((p) => ({ date: p.date, value: round2(p.value) })),
        ...(warnings.length > 0 && { warnings }),
        note: `Historical figures with weights rebalanced each period; ${base ? `every holding converted to ${base} at daily FX rates` : "each holding in its own currency"}. VaR and expected shortfall are one-${period === "daily" ? "day" : "week"} losses. Not a forecast, investment advice or a recommendation.`,
        tool_page: `${SITE}/tools/portfolio-analysis?h=${encodeURIComponent(r.holdings.map((h) => `${h.symbol}:${round2(h.weight)}`).join(","))}&range=${range}&rf=${risk_free_pct}`,
      });
      const charts = portfolioCharts(
        thin(r.path, 400),
        r.holdings.map((h) => ({ symbol: h.symbol, weight: round2(h.weight), risk_share_pct: round2(h.risk_share_pct) })),
        base ?? null,
      );
      return withCharts(result, charts, chart);
    },
  );

  // ── Stock screener (neutral) ─────────────────────────────────────────────

  // Either the data's own key (partly Spanish: per, deuda_neta_ebitda…) or its English alias.
  const metricName = z.enum([...METRIC_KEYS, ...(Object.keys(METRIC_ALIASES) as (keyof typeof METRIC_ALIASES)[])]);

  server.registerTool(
    "company_profile",
    {
      title: "Company profile",
      description:
        "One company's figures, as on its FinancePlots company page, with two charts — its ratios as a snowflake and its revenue and profit history: the screener's ratios (valuation, profitability, debt, growth — weekly snapshot) with, for each, the share of its index with a lower figure (`higher_than_pct_of_index`), and for US listings up to ten fiscal years from the annual reports (10-K) via SEC EDGAR: revenue, net profit, operating and free cash flow, cash and long-term debt. Covers S&P 500, Nasdaq-100, FTSE 100 and IBEX 35 companies (history for any US filer). Positions are per measure — higher is not better, and nothing is combined into a score, ranked or recommended. No share price: use price_history for that.",
      inputSchema: {
        ticker: z.string().min(1).max(15).describe("Yahoo Finance ticker, e.g. AAPL, BRK-B, SAN.MC"),
        history: z.boolean().default(true).describe("Include the annual-report history (US listings); false returns the ratios only"),
        chart: chartParam,
      },
      annotations: { ...readOnly, openWorldHint: true },
      _meta: chartUi,
    },
    async ({ ticker: raw, history: withHistory, chart }) => {
      const ticker = normaliseSymbol(raw);
      if (!ticker) return error(`"${raw}" is not a valid ticker.`);
      const [profile, history] = await Promise.all([
        getCompanyProfile(ticker),
        withHistory ? tryFinancialHistory(ticker) : Promise.resolve(null),
      ]);
      if (!profile && (history === null || history === "unavailable")) {
        return error(
          history === "unavailable"
            ? `The SEC didn't answer just now and ${ticker} isn't in the S&P 500, Nasdaq-100, FTSE 100 or IBEX 35 data. Try again in a minute.`
            : `No figures for ${ticker}: company_profile covers S&P 500, Nasdaq-100, FTSE 100 and IBEX 35 companies, plus annual-report history for US filers. For its share price, use price_history.`,
        );
      }
      const result = json({
        ticker,
        name: profile?.company.nombre ?? null,
        sector: profile?.company.sector ?? null,
        ...(profile && {
          index: profile.index,
          member_of: profile.memberOf,
          figures_as_of: profile.generatedAt,
          measures: profile.groups.flatMap(({ group, measures }) =>
            measures.map((m) => ({
              key: m.metric.key,
              alias: englishKey(m.metric.key),
              label: m.metric.label,
              group,
              unit: m.metric.unit,
              value: m.value,
              higher_than_pct_of_index: m.position === null ? null : round2(m.position),
              companies_in_index_with_figure: m.peers,
            })),
          ),
        }),
        history:
          history === "unavailable"
            ? { unavailable: "The SEC didn't answer just now; try again in a minute." }
            : history && {
                source: history.source,
                currency: "USD",
                shown: history.available,
                years: history.years.map((y) => ({
                  fiscal_year_end: y.end,
                  revenue: y.revenue,
                  net_income: y.netIncome,
                  operating_cash_flow: y.operatingCashFlow,
                  capital_expenditure: y.capex,
                  free_cash_flow: y.freeCashFlow,
                  cash: y.cash,
                  long_term_debt: y.debt,
                })),
              },
        note: "Figures as reported. Positions say where a figure sits in the index, not whether it is good or bad. Not a recommendation.",
        tool_page: `${SITE}/tools/stocks/${encodeURIComponent(ticker)}`,
      });
      // The snowflake first, as on the company page, then the annual-report history.
      const specs: AnyChartSpec[] = [
        ...(profile ? [companySnowflakeChart([{ ticker, profile }])] : []),
        ...(history && history !== "unavailable" && (history.available.revenue || history.available.netIncome)
          ? [companyHistoryChart(profile?.company.nombre ?? ticker, history.years)]
          : []),
      ];
      return withCharts(result, specs, chart);
    },
  );

  server.registerTool(
    "company_snowflake",
    {
      title: "Company snowflake",
      description:
        `Draws a company's ratios (valuation, profitability, debt, growth — weekly snapshot) as a snowflake: one spoke per ratio, each point at the share of the company's index with a lower figure. Pass one more ticker in compare_with to draw it as a second layer on the same snowflake. Returns the figures as JSON and the chart: a PNG, and in hosts with MCP Apps an interactive 3D view the user can turn and tap. Further out means a higher figure, never a better one (a high P/E or high debt sits far out too); the shape's size is not a score, and nothing is combined, ranked or recommended. Covers S&P 500, Nasdaq-100, FTSE 100 and IBEX 35 companies.`,
      inputSchema: {
        ticker: z.string().min(1).max(15).describe("Yahoo Finance ticker, e.g. AAPL, BRK-B, SAN.MC"),
        compare_with: z.array(z.string().min(1).max(15)).max(MAX_VS).default([]).describe("One more ticker to draw as a second layer (a list, for compatibility; at most one)"),
        chart: chartParam,
      },
      annotations: { ...readOnly, openWorldHint: true },
      _meta: chartUi,
    },
    async ({ ticker: raw, compare_with, chart }) => {
      const ticker = normaliseSymbol(raw);
      if (!ticker) return error(`"${raw}" is not a valid ticker.`);
      const others = [...new Set(compare_with.map((t) => normaliseSymbol(t)).filter((t): t is string => !!t && t !== ticker))].slice(0, MAX_VS);
      const profiles = await getCompanyProfiles([ticker, ...others]);
      if (!profiles[0]) {
        return error(`No figures for ${ticker}: company_snowflake covers S&P 500, Nasdaq-100, FTSE 100 and IBEX 35 companies. For its share price, use price_history.`);
      }
      const tickers = [ticker, ...others];
      const covered = tickers.flatMap((t, i) => (profiles[i] ? [{ ticker: t, profile: profiles[i]! }] : []));
      const result = json({
        companies: covered.map(({ ticker: t, profile }) => ({
          ticker: t,
          name: profile.company.nombre,
          sector: profile.company.sector,
          index: profile.index,
          figures_as_of: profile.generatedAt,
          measures: profile.groups.flatMap(({ group, measures }) =>
            measures.map((m) => ({
              alias: englishKey(m.metric.key),
              label: m.metric.label,
              group,
              unit: m.metric.unit,
              value: m.value,
              higher_than_pct_of_index: m.position === null ? null : round2(m.position),
            })),
          ),
        })),
        ...(covered.length < tickers.length && {
          not_covered: tickers.filter((_, i) => !profiles[i]),
          not_covered_note: "Only S&P 500, Nasdaq-100, FTSE 100 and IBEX 35 companies have these figures.",
        }),
        how_to_read:
          "Each spoke is one ratio. A point's distance from the centre is the share of the company's own index with a lower figure: further out = higher, not better. The shape's size is not a score. Not a recommendation.",
        tool_page: `${SITE}/tools/stocks/${encodeURIComponent(ticker)}${covered.length > 1 ? `?vs=${covered.slice(1).map((c) => encodeURIComponent(c.ticker)).join(",")}` : ""}`,
      });
      return withCharts(result, [companySnowflakeChart(covered)], chart);
    },
  );

  server.registerTool(
    "screener_metrics",
    {
      title: "Stock screener measures",
      description:
        "The measures screen_stocks can filter on, with their units and a plain-English definition, and the exact sector names in each index. Each measure has a `key` (the data's own, partly Spanish) and an English `alias`; screen_stocks accepts either.",
      inputSchema: {},
      annotations: { ...readOnly, openWorldHint: true },
    },
    async () => {
      const universes = await Promise.all(UNIVERSE_SCREENS.map((i) => getUniverse(i)));
      return json({
        indices: UNIVERSE_SCREENS,
        sectors: Object.fromEntries(
          UNIVERSE_SCREENS.map((index, n) => [index, universes[n] ? [...new Set(universes[n]!.companies.map((c) => c.sector))].sort() : null]),
        ),
        sectors_note: `Companies with no sector in the source data are listed under "${UNCLASSIFIED}".`,
        units_note: "'%' measures are percentage points (roe 16.5 means 16.5%). deuda_patrimonio (debt_to_equity) is a percentage. Share prices are in the listing currency. Growth measures compare the latest year with the average of prior reported years.",
        metrics: METRICS.map((m) => ({ key: m.key, alias: englishKey(m.key), label: m.label, unit: m.unit, group: m.group, definition: m.help })),
      });
    },
  );

  server.registerTool(
    "screen_stocks",
    {
      title: "Screen stocks",
      description:
        "Filters the companies of one index (S&P 500, Nasdaq-100, FTSE 100 or IBEX 35) by criteria the user sets — minimum and/or maximum values of reported measures (see screener_metrics), a sector, or a name search. Returns matches alphabetically by ticker with the filtered figures plus any `fields` asked for, at most `limit` rows (default 50; `truncated` says when more matched, and match_count gives the total). Measures can be named by key or English alias (see screener_metrics); the response uses the name the request used. At least one criterion is required. Companies missing a figure for a filtered measure are left out and counted. This is a filter, not a ranking or recommendation.",
      inputSchema: {
        index: z.enum(UNIVERSE_SCREENS).describe("Which index to screen"),
        filters: z
          .array(
            z.object({
              metric: metricName.describe("Measure key or English alias from screener_metrics, e.g. pe or per"),
              min: z.number().optional().describe("Keep companies at or above this value"),
              max: z.number().optional().describe("Keep companies at or below this value"),
            }),
          )
          .default([])
          .describe("Range filters on reported measures"),
        sector: z.string().optional().describe("Exact sector name, as listed by screener_metrics"),
        query: z.string().optional().describe("Text to match in the ticker or company name"),
        fields: z.array(metricName).max(19).default([]).describe("Extra measures to return for each match, besides the filtered ones"),
        limit: z.number().int().min(1).max(500).default(50).describe("Most companies to return, still alphabetical; default 50"),
      },
      annotations: { ...readOnly, openWorldHint: true },
    },
    async ({ index, filters, sector, query, fields, limit }) => {
      const ranges = filters.filter((f) => f.min !== undefined || f.max !== undefined);
      const q = query?.trim().toLowerCase() ?? "";
      if (ranges.length === 0 && !sector && !q) {
        return error("Set at least one criterion: a min or max on a measure, a sector, or a name search.");
      }
      if (ranges.some((f) => f.min !== undefined && f.max !== undefined && f.min > f.max)) {
        return error("A filter has min greater than max.");
      }

      const data = await getUniverse(index);
      if (!data) return error("Screener data is temporarily unavailable.");

      if (sector) {
        const sectors = [...new Set(data.companies.map((c) => c.sector))].sort();
        if (!sectors.includes(sector)) {
          return error(`Unknown sector "${sector}". Sectors in ${index}: ${sectors.join(", ")}.`);
        }
      }

      // Same rules as components/StockScreener.tsx.
      let missing = 0;
      const matches = data.companies.filter((c) => {
        if (sector && c.sector !== sector) return false;
        if (q && !c.ticker.toLowerCase().includes(q) && !c.nombre.toLowerCase().includes(q)) return false;
        let lacksData = false;
        for (const f of ranges) {
          const v = c[resolveMetric(f.metric)];
          if (v === null) {
            lacksData = true;
            continue;
          }
          if ((f.min !== undefined && v < f.min) || (f.max !== undefined && v > f.max)) return false;
        }
        if (lacksData) {
          missing++;
          return false;
        }
        return true;
      });

      // Columns keep the name the caller used (key or alias).
      const shown = [...new Set([...ranges.map((f) => f.metric), ...fields])];
      const rows = matches.slice(0, limit);
      return json({
        index,
        data_as_of: data.generated_at,
        criteria: { filters: ranges, sector: sector ?? null, query: q || null },
        universe_size: data.count,
        match_count: matches.length,
        returned: rows.length,
        truncated: rows.length < matches.length,
        left_out_for_missing_data: missing,
        order: "alphabetical by ticker",
        companies: rows.map((c) => ({
          ticker: c.ticker,
          name: c.nombre,
          sector: c.sector,
          ...Object.fromEntries(shown.map((k) => [k, c[resolveMetric(k)]])),
        })),
        note: "Raw reported and market data for education. Not investment advice or a recommendation.",
        tool_page: `${SITE}/tools/stock-screener?index=${index}`,
      });
    },
  );

  return server;
}
