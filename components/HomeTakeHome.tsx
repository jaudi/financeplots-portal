"use client";

import { useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { TAX_YEAR, takeHomePay, type UkRegion } from "@/lib/calculators";
import { trackEvent } from "@/lib/analytics";

// "Try it now" on the English homepage (2026-12-18): one box, one answer, in a
// few seconds — a first result before the visitor has to choose a tool. It runs
// the same takeHomePay() as /tools/take-home-pay with that page's defaults (5%
// salary sacrifice, no student loan), so the figure here and the figure there
// always agree. The link hands the salary over (?salary=), as Take-Home Pay
// already does to the Personal Budget.
//
// English only: UK tax means little to the Spanish homepage's readers.

const DEFAULT_SALARY = 45_000;
const PENSION_PCT = 5;

const gbp = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;

/** "45,000", "£45k", "45000.50" → 45000; anything else → null. */
function parseSalary(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/[£,\s]/g, "");
  const m = /^(\d+(?:\.\d+)?)(k)?$/.exec(t);
  if (!m) return null;
  const n = Number(m[1]) * (m[2] ? 1000 : 1);
  return n > 0 && n <= 10_000_000 ? n : null;
}

export default function HomeTakeHome() {
  const [text, setText] = useState(DEFAULT_SALARY.toLocaleString("en-GB"));
  const [region, setRegion] = useState<UkRegion>("england_wales_ni");
  const salary = parseSalary(text) ?? DEFAULT_SALARY;

  const r = useMemo(
    () => takeHomePay({ grossSalary: salary, region, pensionPct: PENSION_PCT, pensionMethod: "salary_sacrifice" }),
    [salary, region],
  );

  // Where each pound of salary goes, as one bar. Pension here is what leaves pay
  // for it (salary sacrifice), so the four parts add up to the gross salary.
  const parts = [
    { key: "take", label: "Take-home", value: r.takeHome, className: "bg-blue-500" },
    { key: "tax", label: "Income tax", value: r.incomeTax, className: "bg-gray-500" },
    { key: "ni", label: "National Insurance", value: r.nationalInsurance, className: "bg-gray-600" },
    { key: "pension", label: "Pension", value: r.pensionFromPay, className: "bg-gray-700" },
  ].filter((p) => p.value > 0);
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;

  return (
    <div className="grid lg:grid-cols-[1fr_1.15fr] gap-8 items-center bg-[#0d1426] border border-gray-800 rounded-2xl p-6 md:p-8">
      <div>
        <p className="text-blue-400 text-xs font-bold uppercase tracking-widest mb-2">Try it now</p>
        <h2 className="text-2xl md:text-3xl font-extrabold mb-3">What does your salary really pay you?</h2>
        <p className="text-gray-400 text-sm leading-relaxed mb-5">
          UK take-home pay for {TAX_YEAR}, after income tax, National Insurance and a {PENSION_PCT}% pension. Type a salary.
        </p>
        <label htmlFor="home-salary" className="block text-gray-400 text-xs mb-1.5">Gross salary per year</label>
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex items-center bg-[#111827] border border-gray-700 focus-within:border-blue-500 rounded-xl px-3">
            <span className="text-gray-500">£</span>
            <input
              id="home-salary"
              inputMode="decimal"
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onBlur={() => setText(salary.toLocaleString("en-GB"))}
              className="w-32 bg-transparent text-white text-lg font-semibold px-2 py-2.5 outline-none"
            />
          </div>
          <div role="group" aria-label="Where you pay income tax" className="flex text-xs border border-gray-700 rounded-xl overflow-hidden">
            {([["england_wales_ni", "England, Wales, NI"], ["scotland", "Scotland"]] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={region === value}
                onClick={() => setRegion(value)}
                className={`px-3 py-2.5 transition ${region === value ? "bg-blue-600 text-white" : "text-gray-400 hover:text-white"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div aria-live="polite">
        <p className="text-gray-400 text-sm">Take-home per month</p>
        <p className="text-4xl md:text-5xl font-extrabold text-white mb-1">{gbp(r.takeHome / 12)}</p>
        <p className="text-gray-500 text-sm mb-5">
          {gbp(r.takeHome)} a year · {Math.round(r.effectiveRatePct)}% of salary to tax and NI
        </p>

        <div className="flex h-3 rounded-full overflow-hidden mb-3" aria-hidden="true">
          {parts.map((p) => (
            <span key={p.key} className={p.className} style={{ width: `${(p.value / total) * 100}%` }} />
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-400 mb-6">
          {parts.map((p) => (
            <li key={p.key} className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${p.className}`} aria-hidden="true" />
              {p.label} {gbp(p.value / 12)}/mo
            </li>
          ))}
        </ul>

        <Link
          href={`/tools/take-home-pay?salary=${Math.round(salary)}`}
          onClick={() => trackEvent("home_handoff", { to: "take-home-pay" })}
          className="inline-block bg-blue-600 hover:bg-blue-500 text-white font-bold px-5 py-2.5 rounded-xl transition text-sm"
        >
          See the full payslip, student loan and pay-rise maths →
        </Link>
      </div>
    </div>
  );
}
