// Several loans at once — a mortgage, a car loan, a personal loan — each at its
// own rate and with its own time left. Shared by the Lending page's "Several
// loans" tab and the MCP tool `multiple_loans`, so both give the same figures.
//
// Each loan is a fixed-rate repayment loan paid monthly; its payment is the one
// that clears what is owed over the time left (`monthlyPayment`). Two ways of
// paying an extra amount are measured side by side — highest rate first and
// smallest balance first — as effects, never as a recommendation. In both, the
// monthly total stays the same: when a loan is cleared its payment moves on to
// the next one. Pure functions, no React.

import { monthlyPayment } from "@/lib/calculators";

export const MAX_LOANS = 10;
/** 50 years: the longest term the calculators accept. */
export const MAX_LOAN_MONTHS = 600;

export interface LoanInput {
  name?: string;
  /** Amount still owed. */
  balance: number;
  /** Annual interest rate, percent (4.5 = 4.5%). */
  ratePct: number;
  /** Monthly payments left. */
  months: number;
}

export type PayoffOrder = "highest_rate" | "smallest_balance";

export interface LoanRun {
  /** Months until every loan is repaid. */
  months: number;
  totalInterest: number;
  /** Per loan, in the order given: the month it is cleared (0 if nothing owed) and its interest. */
  loans: { monthsToClear: number; interest: number }[];
  /** Balance of each loan at each year end; row 0 is today. */
  yearly: number[][];
  /** Loan indices in the order the extra money goes to them (empty on their own schedules). */
  order: number[];
}

/** Loan indices in the order a strategy pays them off. Fixed at the start, as
 *  the two methods are usually described. */
export function payoffOrder(loans: LoanInput[], order: PayoffOrder): number[] {
  const idx = loans.map((_, i) => i).filter((i) => loans[i].balance > 0);
  return idx.sort((a, b) => {
    const la = loans[a], lb = loans[b];
    if (order === "highest_rate") return lb.ratePct - la.ratePct || la.balance - lb.balance || a - b;
    return la.balance - lb.balance || lb.ratePct - la.ratePct || a - b;
  });
}

export function cleanLoan(l: LoanInput): LoanInput {
  const num = (v: number, min: number, max: number) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min);
  return {
    name: l.name?.slice(0, 40),
    balance: num(l.balance, 0, 1e9),
    ratePct: num(l.ratePct, 0, 100),
    months: Math.round(num(l.months, 1, MAX_LOAN_MONTHS)),
  };
}

/** The scheduled monthly payment of each loan. */
export function loanPayments(loans: LoanInput[]): number[] {
  return loans.map((l) => (l.balance > 0 ? monthlyPayment(l.ratePct / 100, l.months / 12, l.balance) : 0));
}

/** Month-by-month repayment of every loan. With `order` null each loan follows
 *  its own schedule. With an order, the household keeps paying the same total
 *  every month plus `extraMonthly`: whatever the scheduled payments don't use
 *  (the extra, and the payments of loans already cleared) goes to the first
 *  loan in that order still owed, then the next. */
export function runLoans(loans: LoanInput[], extraMonthly: number, order: PayoffOrder | null): LoanRun {
  const pay = loanPayments(loans);
  const rates = loans.map((l) => l.ratePct / 100 / 12);
  const bal = loans.map((l) => Math.max(0, l.balance));
  const interest = loans.map(() => 0);
  const cleared: number[] = loans.map((l) => (l.balance > 0 ? -1 : 0));
  const sequence = order ? payoffOrder(loans, order) : [];
  const budget = pay.reduce((s, p) => s + p, 0) + (order ? Math.max(0, extraMonthly) : 0);
  const yearly: number[][] = [bal.slice()];
  const owed = () => bal.some((b) => b > 1e-6);

  let month = 0;
  while (owed() && month < MAX_LOAN_MONTHS) {
    month++;
    let spent = 0;
    for (let i = 0; i < bal.length; i++) {
      if (bal[i] <= 1e-6) continue;
      const int = bal[i] * rates[i];
      interest[i] += int;
      const due = Math.min(pay[i], bal[i] + int);
      bal[i] = bal[i] + int - due;
      spent += due;
      if (bal[i] <= 1e-6) {
        bal[i] = 0;
        cleared[i] = month;
      }
    }
    if (order) {
      let left = budget - spent;
      for (const i of sequence) {
        if (left <= 1e-9) break;
        if (bal[i] <= 1e-6) continue;
        const amt = Math.min(left, bal[i]);
        bal[i] -= amt;
        left -= amt;
        if (bal[i] <= 1e-6) {
          bal[i] = 0;
          cleared[i] = month;
        }
      }
    }
    if (month % 12 === 0 || !owed()) yearly.push(bal.slice());
  }
  // A loan the 50-year horizon cut off counts as running to the end.
  for (let i = 0; i < cleared.length; i++) if (cleared[i] < 0) cleared[i] = month;

  return {
    months: Math.max(0, ...cleared),
    totalInterest: interest.reduce((s, x) => s + x, 0),
    loans: cleared.map((m, i) => ({ monthsToClear: m, interest: interest[i] })),
    yearly,
    order: sequence,
  };
}

export function multiLoanPlan(input: LoanInput[], extraMonthly = 0) {
  const loans = input.slice(0, MAX_LOANS).map(cleanLoan);
  const payments = loanPayments(loans);
  const extra = Number.isFinite(extraMonthly) ? Math.max(0, extraMonthly) : 0;
  return {
    loans,
    payments,
    extraMonthly: extra,
    totalBalance: loans.reduce((s, l) => s + l.balance, 0),
    totalMonthlyPayment: payments.reduce((s, p) => s + p, 0),
    /** Each loan on its own schedule, no extra. */
    baseline: runLoans(loans, 0, null),
    /** The same monthly total plus the extra, with cleared loans' payments moved on. */
    highestRate: runLoans(loans, extra, "highest_rate"),
    smallestBalance: runLoans(loans, extra, "smallest_balance"),
  };
}

export type MultiLoanPlan = ReturnType<typeof multiLoanPlan>;
