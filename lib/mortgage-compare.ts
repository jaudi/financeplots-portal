// Comparing mortgage offers side by side: the same amount borrowed, each offer
// with its own rate, term and fees. Used by the Lending page's "Compare
// mortgages" tab. Pure functions, no React.
//
// The usual question is what each deal costs over the period you'll keep it
// (a 2- or 5-year fix, or the whole term): the payments made in that period
// plus the fees paid up front, less the capital actually repaid — i.e. the
// interest plus the fees. A fee added to the mortgage costs nothing up front
// but is owed (with interest) in the balance, so it is counted through the
// capital not repaid.

import { buildSchedule } from "@/lib/calculators";

export const MAX_OFFERS = 4;

export interface MortgageOffer {
  name?: string;
  /** Annual rate, percent. */
  ratePct: number;
  /** Monthly payments in the term. */
  months: number;
  /** Arrangement and other fees. */
  fees: number;
  /** Fees added to the mortgage instead of paid up front. */
  addFees: boolean;
}

export interface OfferResult {
  borrowed: number;
  monthlyPayment: number;
  /** Over the comparison period (or the whole term if it is shorter). */
  periodMonths: number;
  periodPaid: number;
  periodInterest: number;
  /** Interest plus fees over the period: payments + up-front fees − capital repaid. */
  periodCost: number;
  balanceAtEnd: number;
  /** Over the whole term. */
  totalInterest: number;
  /** Every payment plus up-front fees. */
  totalCost: number;
  /** Balance at each year end; index 0 is the start. */
  yearly: number[];
}

export function compareOffer(amount: number, o: MortgageOffer, horizonMonths: number): OfferResult {
  const months = Math.max(1, Math.round(o.months));
  const fees = Math.max(0, o.fees);
  const borrowed = Math.max(0, amount) + (o.addFees ? fees : 0);
  const upfront = o.addFees ? 0 : fees;
  const schedule = buildSchedule(Math.max(0, o.ratePct) / 100, months / 12, borrowed);
  const h = Math.min(months, Math.max(1, Math.round(horizonMonths)));
  const inPeriod = schedule.slice(0, h);
  const periodPaid = inPeriod.reduce((s, r) => s + r.payment, 0);
  const periodInterest = inPeriod.reduce((s, r) => s + r.interest, 0);
  const balanceAtEnd = schedule[h - 1]?.balance ?? 0;
  const yearly = [borrowed];
  for (let m = 12; m < months; m += 12) yearly.push(schedule[m - 1].balance);
  yearly.push(0);
  return {
    borrowed,
    monthlyPayment: schedule[0]?.payment ?? 0,
    periodMonths: h,
    periodPaid,
    periodInterest,
    periodCost: periodPaid + upfront - (Math.max(0, amount) - balanceAtEnd),
    balanceAtEnd,
    totalInterest: schedule.reduce((s, r) => s + r.interest, 0),
    totalCost: schedule.reduce((s, r) => s + r.payment, 0) + upfront,
    yearly,
  };
}

export function compareMortgages(amount: number, offers: MortgageOffer[], horizonMonths: number) {
  return offers.slice(0, MAX_OFFERS).map((o) => compareOffer(amount, o, horizonMonths));
}

/** Index of the lowest value (first one on a tie), for marking it in a table. */
export function lowestIndex(values: number[]): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) if (values[i] < values[best] - 0.005) best = i;
  return best;
}
