"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AreaChart, Area, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import NumberInput from "@/components/NumberInput";
import { MAX_LOANS, multiLoanPlan, type LoanRun } from "@/lib/multi-loan";

// The Lending page's "Several loans" tab: a mortgage, a car loan, a personal
// loan… each at its real rate and with its real time left, added up — the
// monthly total, the interest still to pay and when the last one ends. Then
// the same monthly total (plus any extra) paid two ways, highest rate first
// and smallest balance first, shown side by side as effects. Maths in
// lib/multi-loan.ts, shared with the MCP tool `multiple_loans`.

export interface LoanRow {
  name: string;
  balance: number;
  ratePct: number;
  years: number;
  months: number;
}

export const DEFAULT_LOANS = (es: boolean): LoanRow[] => [
  { name: es ? "Hipoteca" : "Mortgage", balance: 180_000, ratePct: 3.2, years: 22, months: 0 },
  { name: es ? "Coche" : "Car loan", balance: 12_000, ratePct: 7.9, years: 4, months: 0 },
  { name: es ? "Préstamo personal" : "Personal loan", balance: 5_000, ratePct: 9.5, years: 3, months: 0 },
];

// Colours tell the loans apart by position, never by size or rate.
const COLOURS = ["#3b82f6", "#f59e0b", "#a855f7", "#14b8a6", "#ec4899", "#84cc16", "#f97316", "#06b6d4", "#eab308", "#8b5cf6"];

const fmt = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 0 });
const fmtM = (n: number) => n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tooltipStyle = { backgroundColor: "#111827", border: "1px solid #1e293b", borderRadius: "8px", color: "#f1f5f9", fontSize: 12 };

/** Total owed at year end `y`; a run that has finished stays at its last row (zero). */
const totalAt = (run: LoanRun, y: number) => Math.round((run.yearly[y] ?? run.yearly.at(-1) ?? []).reduce((s, b) => s + b, 0));

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-[#0d1426] border border-gray-800 border-l-4 border-l-blue-500 rounded-xl p-4">
      <div className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">{label}</div>
      <div className="text-2xl font-extrabold text-white leading-tight">{value}</div>
      {sub && <div className="text-xs text-gray-500 mt-1">{sub}</div>}
    </div>
  );
}

export default function MultiLoans({ currency, loans, setLoans, extra, setExtra }: {
  currency: string;
  loans: LoanRow[];
  setLoans: (f: (ls: LoanRow[]) => LoanRow[]) => void;
  extra: number;
  setExtra: (v: number) => void;
}) {
  const t = useTranslations("lending.multi");
  const tl = useTranslations("lending");
  const es = useLocale() === "es";
  const ym = (months: number) => (months > 0 ? tl("over.duration", { years: Math.floor(months / 12), months: months % 12 }) : "—");
  const nameOf = (i: number) => loans[i]?.name.trim() || t("loanN", { n: i + 1 });
  const setRow = (i: number, patch: Partial<LoanRow>) => setLoans(ls => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const plan = useMemo(
    () => multiLoanPlan(loans.map(l => ({ name: l.name, balance: l.balance, ratePct: l.ratePct, months: l.years * 12 + l.months })), extra),
    [loans, extra],
  );

  const yearsShown = Math.max(plan.baseline.yearly.length, plan.highestRate.yearly.length, plan.smallestBalance.yearly.length);
  const stacked = useMemo(
    () => Array.from({ length: plan.baseline.yearly.length }, (_, y) => {
      const row: Record<string, number> = { year: y };
      plan.baseline.yearly[y].forEach((b, i) => { row[`l${i}`] = Math.round(b); });
      return row;
    }),
    [plan],
  );
  const totals = useMemo(
    () => Array.from({ length: yearsShown }, (_, y) => ({
      year: y,
      own: totalAt(plan.baseline, y),
      rate: totalAt(plan.highestRate, y),
      small: totalAt(plan.smallestBalance, y),
    })),
    [plan, yearsShown],
  );

  const strategies = [
    { key: "rate", title: t("rateFirst"), help: t("rateFirstHelp"), run: plan.highestRate },
    { key: "small", title: t("smallFirst"), help: t("smallFirstHelp"), run: plan.smallestBalance },
  ];
  const owing = plan.totalBalance > 0;

  return (
    <div className="flex flex-col lg:flex-row gap-6">
      <aside className="lg:w-80 xl:w-96 shrink-0">
        <div className="lg:sticky lg:top-[133px] flex flex-col gap-4">
          <div className="bg-[#0d1426] border border-gray-800 rounded-xl p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-blue-400 mb-1">{t("section")}</h3>
            <p className="text-xs text-gray-500 mb-3 leading-relaxed">{t("sectionHelp")}</p>
            <div className="flex flex-col gap-3">
              {loans.map((l, i) => (
                <div key={i} className="flex flex-col gap-2 bg-[#0a0f1e] border border-gray-800 border-l-4 rounded-lg p-3" style={{ borderLeftColor: COLOURS[i % COLOURS.length] }}>
                  <div className="flex items-center gap-2">
                    <input value={l.name} onChange={e => setRow(i, { name: e.target.value.slice(0, 40) })} placeholder={t("loanN", { n: i + 1 })} aria-label={t("name")}
                      className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-white outline-none border-b border-transparent focus:border-blue-500" />
                    {loans.length > 1 && (
                      <button onClick={() => setLoans(ls => ls.filter((_, j) => j !== i))} aria-label={t("remove")} title={t("remove")}
                        className="text-gray-500 hover:text-white text-sm px-1 transition shrink-0">✕</button>
                    )}
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-gray-400">{t("owed")}</span>
                    <span className="flex items-center bg-[#111827] border border-gray-700 rounded-lg px-3 py-1.5 focus-within:border-blue-500 transition">
                      <span className="text-gray-500 text-sm mr-1.5 shrink-0">{currency}</span>
                      <NumberInput min={0} max={1e9} value={l.balance} onChange={v => setRow(i, { balance: v })} className="bg-transparent text-white text-sm w-full outline-none" />
                    </span>
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-gray-400">{t("rate")}</span>
                      <span className="flex items-center bg-[#111827] border border-gray-700 rounded-lg px-2 py-1.5 focus-within:border-blue-500 transition">
                        <NumberInput min={0} max={100} value={l.ratePct} onChange={v => setRow(i, { ratePct: v })} className="bg-transparent text-white text-sm w-full outline-none" />
                        <span className="text-gray-500 text-sm ml-1 shrink-0">%</span>
                      </span>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-gray-400">{t("yearsLeft")}</span>
                      <span className="flex items-center bg-[#111827] border border-gray-700 rounded-lg px-2 py-1.5 focus-within:border-blue-500 transition">
                        <NumberInput min={0} max={50} integer plain value={l.years} onChange={v => setRow(i, { years: v })} className="bg-transparent text-white text-sm w-full outline-none" />
                      </span>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-gray-400">{t("monthsLeft")}</span>
                      <select value={l.months} onChange={e => setRow(i, { months: parseInt(e.target.value) })}
                        className="bg-[#111827] border border-gray-700 rounded-lg px-2 py-1.5 text-sm text-white outline-none focus:border-blue-500">
                        {Array.from({ length: 12 }, (_, m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </label>
                  </div>
                  <p className="text-[11px] text-gray-500">
                    {t("paymentLine", { payment: `${currency}${fmtM(plan.payments[i] ?? 0)}` })}
                  </p>
                </div>
              ))}
              {loans.length < MAX_LOANS && (
                <button onClick={() => setLoans(ls => [...ls, { name: "", balance: 10_000, ratePct: 6, years: 5, months: 0 }])}
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 transition self-start">{t("add")}</button>
              )}
            </div>
          </div>
          <div className="bg-[#0d1426] border border-gray-800 rounded-xl p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-blue-400 mb-1">{t("extraSection")}</h3>
            <p className="text-xs text-gray-500 mb-3 leading-relaxed">{t("extraHelp")}</p>
            <div className="flex items-center bg-[#111827] border border-gray-700 rounded-lg px-3 py-2 focus-within:border-blue-500 transition">
              <span className="text-gray-500 text-sm mr-1.5 shrink-0">{currency}</span>
              <NumberInput min={0} max={1e7} value={extra} onChange={setExtra} aria-label={t("extraSection")} className="bg-transparent text-white text-sm w-full outline-none" />
            </div>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col gap-6">
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          <Kpi label={t("kpiOwed")} value={`${currency}${fmt(plan.totalBalance)}`} sub={t("kpiOwedSub", { count: plan.loans.filter(l => l.balance > 0).length })} />
          <Kpi label={t("kpiMonthly")} value={`${currency}${fmtM(plan.totalMonthlyPayment)}`} sub={t("kpiMonthlySub")} />
          <Kpi label={t("kpiInterest")} value={`${currency}${fmt(plan.baseline.totalInterest)}`} sub={t("kpiInterestSub")} />
          <Kpi label={t("kpiFree")} value={ym(plan.baseline.months)} sub={t("kpiFreeSub")} />
        </div>

        {/* Each loan */}
        <div className="bg-[#0d1426] border border-gray-800 rounded-xl p-6">
          <h2 className="text-white font-bold mb-4">{t("tableTitle")}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-700 text-gray-400 uppercase tracking-wider">
                  <th className="text-left py-2 pr-4 font-semibold">{t("colLoan")}</th>
                  <th className="text-right py-2 pr-4 font-semibold">{t("colOwed")}</th>
                  <th className="text-right py-2 pr-4 font-semibold">{t("colRate")}</th>
                  <th className="text-right py-2 pr-4 font-semibold">{t("colPayment")}</th>
                  <th className="text-right py-2 pr-4 font-semibold">{t("colInterest")}</th>
                  <th className="text-right py-2 font-semibold">{t("colEnds")}</th>
                </tr>
              </thead>
              <tbody>
                {plan.loans.map((l, i) => (
                  <tr key={i} className="border-b border-gray-800">
                    <td className="py-1.5 pr-4 text-white">
                      <span className="inline-block w-2.5 h-2.5 rounded-full mr-2 align-middle" style={{ background: COLOURS[i % COLOURS.length] }} />
                      {nameOf(i)}
                    </td>
                    <td className="py-1.5 pr-4 text-right text-gray-300 tabular-nums">{currency}{fmt(l.balance)}</td>
                    <td className="py-1.5 pr-4 text-right text-gray-300 tabular-nums">{l.ratePct.toLocaleString(es ? "es-ES" : "en-GB", { maximumFractionDigits: 3 })}%</td>
                    <td className="py-1.5 pr-4 text-right text-gray-300 tabular-nums">{currency}{fmtM(plan.payments[i])}</td>
                    <td className="py-1.5 pr-4 text-right text-gray-300 tabular-nums">{currency}{fmt(plan.baseline.loans[i].interest)}</td>
                    <td className="py-1.5 text-right text-gray-300">{ym(plan.baseline.loans[i].monthsToClear)}</td>
                  </tr>
                ))}
                <tr className="text-white font-semibold">
                  <td className="py-2 pr-4">{t("total")}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{currency}{fmt(plan.totalBalance)}</td>
                  <td className="py-2 pr-4" />
                  <td className="py-2 pr-4 text-right tabular-nums">{currency}{fmtM(plan.totalMonthlyPayment)}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{currency}{fmt(plan.baseline.totalInterest)}</td>
                  <td className="py-2 text-right">{ym(plan.baseline.months)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-500 mt-3 leading-relaxed">{t("tableNote")}</p>
        </div>

        {owing && (
          <div className="bg-[#0d1426] border border-gray-800 rounded-xl p-6">
            <h2 className="text-white font-bold mb-4">{t("chartStacked")}</h2>
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={stacked} margin={{ top: 5, right: 10, bottom: 10, left: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="year" stroke="#374151" tick={{ fill: "#6b7280", fontSize: 10 }} label={{ value: tl("over.axisYear"), position: "insideBottom", offset: -5, fill: "#6b7280", fontSize: 10 }} />
                <YAxis stroke="#374151" tick={{ fill: "#6b7280", fontSize: 10 }} tickFormatter={v => `${currency}${(v / 1000).toFixed(0)}k`} width={55} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${currency}${fmt(Number(v))}`} labelFormatter={v => tl("over.yearN", { n: Number(v) })} />
                <Legend wrapperStyle={{ color: "#9ca3af", fontSize: 11, paddingTop: 8 }} />
                {plan.loans.map((_, i) => (
                  <Area key={i} type="monotone" dataKey={`l${i}`} name={nameOf(i)} stackId="1" stroke={COLOURS[i % COLOURS.length]} fill={COLOURS[i % COLOURS.length]} fillOpacity={0.25} strokeWidth={1.5} isAnimationActive={false} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Same monthly total, two orders */}
        {owing && plan.loans.length > 0 && (
          <div className="bg-[#0d1426] border border-gray-800 rounded-xl p-6">
            <h2 className="text-white font-bold mb-1">{t("strategyTitle")}</h2>
            <p className="text-xs text-gray-500 mb-4 leading-relaxed">
              {t("strategyHelp", { budget: `${currency}${fmtM(plan.totalMonthlyPayment + plan.extraMonthly)}` })}
            </p>
            <div className="grid md:grid-cols-2 gap-4 mb-5">
              {strategies.map(s => {
                const saved = plan.baseline.months - s.run.months;
                const interestSaved = plan.baseline.totalInterest - s.run.totalInterest;
                return (
                  <div key={s.key} className="bg-[#0a0f1e] border border-gray-800 rounded-xl p-4">
                    <h3 className="text-sm font-bold text-white">{s.title}</h3>
                    <p className="text-xs text-gray-500 mb-3">{s.help}</p>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs mb-3">
                      <dt className="text-gray-400">{t("debtFree")}</dt>
                      <dd className="text-right text-white font-semibold">{ym(s.run.months)}</dd>
                      <dt className="text-gray-400">{t("timeSaved")}</dt>
                      <dd className="text-right text-white font-semibold">{saved > 0 ? ym(saved) : "—"}</dd>
                      <dt className="text-gray-400">{t("interest")}</dt>
                      <dd className="text-right text-white font-semibold tabular-nums">{currency}{fmt(s.run.totalInterest)}</dd>
                      <dt className="text-gray-400">{t("interestSaved")}</dt>
                      <dd className="text-right text-white font-semibold tabular-nums">{interestSaved > 0.5 ? `${currency}${fmt(interestSaved)}` : "—"}</dd>
                    </dl>
                    <p className="text-[11px] text-gray-400 uppercase tracking-wider font-semibold mb-1">{t("order")}</p>
                    <ol className="text-xs text-gray-300 flex flex-col gap-0.5">
                      {s.run.order.map((i, k) => (
                        <li key={i} className="flex justify-between gap-2">
                          <span><span className="text-gray-500">{k + 1}.</span> {nameOf(i)}</span>
                          <span className="text-gray-500">{t("paidOffIn", { when: ym(s.run.loans[i].monthsToClear) })}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                );
              })}
            </div>
            {plan.highestRate.order.join() === plan.smallestBalance.order.join() && (
              <p className="text-xs text-gray-400 mb-3">{t("sameOrder")}</p>
            )}
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={totals} margin={{ top: 5, right: 10, bottom: 10, left: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="year" stroke="#374151" tick={{ fill: "#6b7280", fontSize: 10 }} label={{ value: tl("over.axisYear"), position: "insideBottom", offset: -5, fill: "#6b7280", fontSize: 10 }} />
                <YAxis stroke="#374151" tick={{ fill: "#6b7280", fontSize: 10 }} tickFormatter={v => `${currency}${(v / 1000).toFixed(0)}k`} width={55} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${currency}${fmt(Number(v))}`} labelFormatter={v => tl("over.yearN", { n: Number(v) })} />
                <Legend wrapperStyle={{ color: "#9ca3af", fontSize: 11, paddingTop: 8 }} />
                <Line type="monotone" dataKey="own" name={t("lineOwn")} stroke="#6b7280" strokeDasharray="5 4" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="rate" name={t("rateFirst")} stroke="#3b82f6" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="small" name={t("smallFirst")} stroke="#f59e0b" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
            <p className="text-xs text-gray-500 mt-3 leading-relaxed">{t("strategyNote")}</p>
          </div>
        )}
      </div>
    </div>
  );
}
