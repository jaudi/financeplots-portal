"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import NumberInput from "@/components/NumberInput";
import { compareMortgages, lowestIndex, MAX_OFFERS } from "@/lib/mortgage-compare";

// The Lending page's "Compare mortgages" tab: the same amount, two to four
// offers side by side — rate, term and fees — and what each costs over the
// period you'd keep it (a 2- or 5-year fix, or the whole term). Maths in
// lib/mortgage-compare.ts. The lowest figure in each row is marked; nothing
// else is graded, and offer colours follow position.

export interface OfferRow {
  name: string;
  ratePct: number;
  years: number;
  months: number;
  fees: number;
  addFees: boolean;
}

export const DEFAULT_OFFERS = (es: boolean): OfferRow[] => [
  { name: es ? "Oferta A" : "Offer A", ratePct: 4.19, years: 25, months: 0, fees: 999, addFees: false },
  { name: es ? "Oferta B" : "Offer B", ratePct: 4.49, years: 25, months: 0, fees: 0, addFees: false },
];

const COLOURS = ["#3b82f6", "#f59e0b", "#a855f7", "#14b8a6"];
const PERIODS = [24, 36, 60, 120, 0]; // 0 = the whole term
const fmt = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 0 });
const fmtM = (n: number) => n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tooltipStyle = { backgroundColor: "#111827", border: "1px solid #1e293b", borderRadius: "8px", color: "#f1f5f9", fontSize: 12 };

export default function MortgageCompare({ currency, amount, setAmount, offers, setOffers, period, setPeriod }: {
  currency: string;
  amount: number;
  setAmount: (v: number) => void;
  offers: OfferRow[];
  setOffers: (f: (os: OfferRow[]) => OfferRow[]) => void;
  /** Months to compare over; 0 = the whole term. */
  period: number;
  setPeriod: (v: number) => void;
}) {
  const t = useTranslations("lending.compare");
  const tl = useTranslations("lending");
  const ym = (m: number) => (m > 0 ? tl("over.duration", { years: Math.floor(m / 12), months: m % 12 }) : "—");
  const nameOf = (i: number) => offers[i]?.name.trim() || t("offerN", { n: i + 1 });
  const setRow = (i: number, patch: Partial<OfferRow>) => setOffers(os => os.map((o, j) => (j === i ? { ...o, ...patch } : o)));

  const terms = offers.map(o => Math.max(1, o.years * 12 + o.months));
  const horizon = period > 0 ? period : Math.max(...terms);
  const results = useMemo(
    () => compareMortgages(amount, offers.map((o, i) => ({ name: o.name, ratePct: o.ratePct, months: terms[i], fees: o.fees, addFees: o.addFees })), horizon),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [amount, offers, horizon],
  );

  const chartYears = Math.max(...results.map(r => r.yearly.length));
  const chart = Array.from({ length: chartYears }, (_, y) => {
    const row: Record<string, number> = { year: y };
    results.forEach((r, i) => { if (y < r.yearly.length) row[`o${i}`] = Math.round(r.yearly[y]); });
    return row;
  });

  type Row = { label: string; help?: string; values: number[]; money: "whole" | "pence"; mark: boolean };
  const rows: Row[] = [
    { label: t("rowPayment"), values: results.map(r => r.monthlyPayment), money: "pence", mark: true },
    { label: period > 0 ? t("rowPeriodCost", { period: ym(horizon) }) : t("rowPeriodCostTerm"), help: t("rowPeriodCostHelp"), values: results.map(r => r.periodCost), money: "whole", mark: true },
    { label: period > 0 ? t("rowBalance", { period: ym(horizon) }) : t("rowBalanceTerm"), values: results.map(r => r.balanceAtEnd), money: "whole", mark: period > 0 },
    { label: t("rowTotalInterest"), values: results.map(r => r.totalInterest), money: "whole", mark: true },
    { label: t("rowTotalCost"), help: t("rowTotalCostHelp"), values: results.map(r => r.totalCost), money: "whole", mark: true },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-[#0d1426] border border-gray-800 rounded-xl p-5">
        <h2 className="text-white font-bold mb-1">{t("title")}</h2>
        <p className="text-xs text-gray-500 mb-4 leading-relaxed">{t("help")}</p>
        <div className="grid sm:grid-cols-2 gap-4 max-w-2xl">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-400 font-medium">{t("amount")}</span>
            <span className="flex items-center bg-[#111827] border border-gray-700 rounded-lg px-3 py-2 focus-within:border-blue-500 transition">
              <span className="text-gray-500 text-sm mr-1.5 shrink-0">{currency}</span>
              <NumberInput min={0} max={1e9} value={amount} onChange={setAmount} className="bg-transparent text-white text-sm w-full outline-none" />
            </span>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-400 font-medium">{t("period")}</span>
            <select value={period} onChange={e => setPeriod(parseInt(e.target.value))}
              className="bg-[#111827] border border-gray-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
              {PERIODS.map(p => <option key={p} value={p}>{p > 0 ? ym(p) : t("wholeTerm")}</option>)}
            </select>
          </label>
        </div>
      </div>

      {/* The offers */}
      <div className={`grid gap-4 sm:grid-cols-2 ${offers.length >= 3 ? "xl:grid-cols-4" : ""}`}>
        {offers.map((o, i) => (
          <div key={i} className="bg-[#0d1426] border border-gray-800 border-t-4 rounded-xl p-4 flex flex-col gap-3" style={{ borderTopColor: COLOURS[i % COLOURS.length] }}>
            <div className="flex items-center gap-2">
              <input value={o.name} onChange={e => setRow(i, { name: e.target.value.slice(0, 40) })} placeholder={t("offerN", { n: i + 1 })} aria-label={t("name")}
                className="flex-1 min-w-0 bg-transparent text-sm font-bold text-white outline-none border-b border-transparent focus:border-blue-500" />
              {offers.length > 2 && (
                <button onClick={() => setOffers(os => os.filter((_, j) => j !== i))} aria-label={t("remove")} title={t("remove")}
                  className="text-gray-500 hover:text-white text-sm px-1 transition shrink-0">✕</button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-gray-400">{t("rate")}</span>
                <span className="flex items-center bg-[#111827] border border-gray-700 rounded-lg px-2 py-1.5 focus-within:border-blue-500 transition">
                  <NumberInput min={0} max={30} value={o.ratePct} onChange={v => setRow(i, { ratePct: v })} className="bg-transparent text-white text-sm w-full outline-none" />
                  <span className="text-gray-500 text-sm ml-1 shrink-0">%</span>
                </span>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-gray-400">{t("fees")}</span>
                <span className="flex items-center bg-[#111827] border border-gray-700 rounded-lg px-2 py-1.5 focus-within:border-blue-500 transition">
                  <span className="text-gray-500 text-sm mr-1 shrink-0">{currency}</span>
                  <NumberInput min={0} max={1e7} value={o.fees} onChange={v => setRow(i, { fees: v })} className="bg-transparent text-white text-sm w-full outline-none" />
                </span>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-gray-400">{t("years")}</span>
                <span className="flex items-center bg-[#111827] border border-gray-700 rounded-lg px-2 py-1.5 focus-within:border-blue-500 transition">
                  <NumberInput min={0} max={50} integer plain value={o.years} onChange={v => setRow(i, { years: v })} className="bg-transparent text-white text-sm w-full outline-none" />
                </span>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-gray-400">{t("months")}</span>
                <select value={o.months} onChange={e => setRow(i, { months: parseInt(e.target.value) })}
                  className="bg-[#111827] border border-gray-700 rounded-lg px-2 py-1.5 text-sm text-white outline-none focus:border-blue-500">
                  {Array.from({ length: 12 }, (_, m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
            </div>
            {o.fees > 0 && (
              <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
                <input type="checkbox" checked={o.addFees} onChange={e => setRow(i, { addFees: e.target.checked })} className="accent-blue-500" />
                {t("addFees")}
              </label>
            )}
            <div className="mt-auto pt-2 border-t border-gray-800">
              <div className="text-[11px] text-gray-400 uppercase tracking-wider">{t("rowPayment")}</div>
              <div className="text-xl font-extrabold text-white">{currency}{fmtM(results[i].monthlyPayment)}</div>
            </div>
          </div>
        ))}
      </div>
      {offers.length < MAX_OFFERS && (
        <button onClick={() => setOffers(os => [...os, { name: "", ratePct: 4.5, years: os[os.length - 1]?.years ?? 25, months: os[os.length - 1]?.months ?? 0, fees: 0, addFees: false }])}
          className="text-sm font-semibold text-blue-400 hover:text-blue-300 transition self-start -mt-2">{t("add")}</button>
      )}

      {/* Side by side */}
      <div className="bg-[#0d1426] border border-gray-800 rounded-xl p-6">
        <h2 className="text-white font-bold mb-4">{t("tableTitle")}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-700">
                <th className="text-left py-2 pr-4" />
                {offers.map((_, i) => (
                  <th key={i} className="text-right py-2 pl-3 font-semibold text-white whitespace-nowrap">
                    <span className="inline-block w-2.5 h-2.5 rounded-full mr-2 align-middle" style={{ background: COLOURS[i % COLOURS.length] }} />
                    {nameOf(i)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const low = lowestIndex(r.values);
                const allSame = r.values.every(v => Math.abs(v - r.values[0]) < 0.005);
                return (
                  <tr key={r.label} className="border-b border-gray-800 align-top">
                    <td className="py-2.5 pr-4 text-gray-300 text-xs min-w-[9rem]">
                      {r.label}
                      {r.help && <div className="text-[11px] text-gray-500 mt-0.5">{r.help}</div>}
                    </td>
                    {r.values.map((v, i) => (
                      <td key={i} className="py-2.5 pl-3 text-right tabular-nums text-white whitespace-nowrap">
                        {currency}{r.money === "pence" ? fmtM(v) : fmt(v)}
                        {r.mark && !allSame && i === low && <div className="text-[10px] text-blue-300 font-semibold">▼ {t("lowest")}</div>}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-500 mt-3 leading-relaxed">{t("note")}</p>
      </div>

      <div className="bg-[#0d1426] border border-gray-800 rounded-xl p-6">
        <h2 className="text-white font-bold mb-4">{t("chartTitle")}</h2>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={chart} margin={{ top: 5, right: 10, bottom: 10, left: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
            <XAxis dataKey="year" stroke="#374151" tick={{ fill: "#6b7280", fontSize: 10 }} label={{ value: tl("over.axisYear"), position: "insideBottom", offset: -5, fill: "#6b7280", fontSize: 10 }} />
            <YAxis stroke="#374151" tick={{ fill: "#6b7280", fontSize: 10 }} tickFormatter={v => `${currency}${(v / 1000).toFixed(0)}k`} width={55} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${currency}${fmt(Number(v))}`} labelFormatter={v => tl("over.yearN", { n: Number(v) })} />
            <Legend wrapperStyle={{ color: "#9ca3af", fontSize: 11, paddingTop: 8 }} />
            {offers.map((_, i) => (
              <Line key={i} type="monotone" dataKey={`o${i}`} name={nameOf(i)} stroke={COLOURS[i % COLOURS.length]} strokeWidth={2.5} dot={false} isAnimationActive={false} connectNulls={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
