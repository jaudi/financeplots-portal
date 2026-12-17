"use client";

// Trial balance → CFO pack, the screen on /tools/cfo-pack. The visitor drops
// in a trial balance export from any accounting package (or tries the
// sample); lib/trial-balance.ts reads it, maps each account and builds the
// P&L, balance sheet, ratios, break-even, runway and an indicative value.
// The file is read in the browser and never uploaded; the visitor's own
// account mapping is kept in localStorage so next month's file maps itself.

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import CurrencyPicker, { useCurrency } from "@/components/CurrencyPicker";
import NumberInput from "@/components/NumberInput";
import { trackEvent } from "@/lib/analytics";
import { parseCsv, type Cell } from "@/lib/spreadsheet-io";
import { INDUSTRIES } from "@/lib/calculators";
import {
  CATEGORY_GROUPS,
  SCHEMES,
  buildPack,
  detectScheme,
  mapLines,
  mappingKey,
  parseTrialBalance,
  sampleTrialBalance,
  toCsv,
  type Category,
  type ChartScheme,
  type Pack,
  type TbLine,
} from "@/lib/trial-balance";
import { Bar, BarChart, CartesianGrid, Cell as BarCell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const MAPPING_KEY = "financeplots:cfo-pack:mapping:v1";
const MAX_BYTES = 5 * 1024 * 1024;

// Colours tell kinds of line apart, never good or bad.
const INCOME = "#3b82f6";
const COST = "#64748b";
const TOTAL = "#8b5cf6";
// Assets in blues, liabilities and equity in violets and greys.
const BS_COLOURS = ["#1d4ed8", "#3b82f6", "#60a5fa", "#93c5fd", "#0ea5e9", "#7c3aed", "#a78bfa", "#64748b", "#c4b5fd"];

function loadMapping(): Record<string, Category> {
  try {
    const raw = window.localStorage.getItem(MAPPING_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Category>) : {};
  } catch {
    return {};
  }
}

export default function CfoPack() {
  const t = useTranslations("cfoPack");
  const tc = useTranslations("toolCommon");
  const locale = useLocale();
  const lang = locale === "es" ? "es" : "en";
  const numLocale = lang === "es" ? "es-ES" : "en-GB";
  const [currency] = useCurrency();

  const [lines, setLines] = useState<TbLine[] | null>(null);
  const [source, setSource] = useState("");
  const [schemeChoice, setSchemeChoice] = useState<ChartScheme | "auto">("auto");
  const [overrides, setOverrides] = useState<Record<string, Category>>({});
  const [months, setMonths] = useState(12);
  const [industry, setIndustry] = useState("business-services");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [paste, setPaste] = useState<string | null>(null);
  const [onlyUnmapped, setOnlyUnmapped] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // localStorage is only there after mount; reading it in render would
    // differ from the server's HTML.
    setOverrides(loadMapping());
  }, []);

  const saveOverrides = (next: Record<string, Category>) => {
    setOverrides(next);
    try {
      window.localStorage.setItem(MAPPING_KEY, JSON.stringify(next));
    } catch {
      // Private mode: the mapping just isn't remembered.
    }
  };

  const scheme: ChartScheme = schemeChoice === "auto" ? (lines ? detectScheme(lines) : "names") : schemeChoice;
  const mapped = useMemo(() => (lines ? mapLines(lines, scheme, overrides) : []), [lines, scheme, overrides]);
  const pack = useMemo(() => (lines ? buildPack(mapped, { months, industry }) : null), [lines, mapped, months, industry]);

  const money = (n: number) => {
    const s = Math.abs(Math.round(n)).toLocaleString(numLocale);
    return `${n < -0.5 ? "−" : ""}${currency}${s}`;
  };
  const pct = (x: number | null) => (x === null ? "n/a" : `${(x * 100).toLocaleString(numLocale, { maximumFractionDigits: 1 })}%`);
  const times = (x: number | null) => (x === null ? "n/a" : `${x.toLocaleString(numLocale, { maximumFractionDigits: 2 })}×`);
  const days = (x: number | null) => (x === null ? "n/a" : t("daysValue", { n: Math.round(x) }));

  function load(rows: Cell[][], name: string) {
    const parsed = parseTrialBalance(rows);
    if (parsed.error) {
      setError(t("errorEmpty"));
      return false;
    }
    setError(null);
    setLines(parsed.lines);
    setSource(name);
    setSchemeChoice("auto");
    return true;
  }

  async function readFile(file: File) {
    setError(null);
    if (file.size > MAX_BYTES) {
      setError(tc("sheetTooBig"));
      return;
    }
    setBusy(true);
    try {
      let rows: Cell[][];
      if (/\.(csv|txt)$/i.test(file.name)) rows = parseCsv(await file.text());
      else if (/\.xlsx$/i.test(file.name)) {
        const { readSheet } = await import("read-excel-file/browser");
        rows = (await readSheet(file)) as Cell[][];
      } else {
        setError(tc("sheetWrongType"));
        return;
      }
      if (load(rows, file.name)) trackEvent("import", { format: /\.xlsx$/i.test(file.name) ? "xlsx" : "csv" });
    } catch {
      setError(tc("sheetUnreadable"));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  function loadSample() {
    load(sampleTrialBalance(lang), t("sampleName"));
  }

  function downloadSample() {
    const blob = new Blob([toCsv(sampleTrialBalance(lang))], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = lang === "es" ? "balance-de-comprobacion-ejemplo.csv" : "sample-trial-balance.csv";
    a.click();
    URL.revokeObjectURL(a.href);
    trackEvent("template", { format: "csv" });
  }

  function setCategory(line: TbLine, cat: Category | "") {
    const key = mappingKey(line);
    const next = { ...overrides };
    if (cat) next[key] = cat;
    else delete next[key];
    saveOverrides(next);
  }

  async function exportXlsx() {
    if (!pack) return;
    const { default: writeXlsxFile } = await import("write-excel-file/browser");
    const bold = (v: string) => ({ value: v, fontWeight: "bold" as const });
    const row = (label: string, n: number | null, strong = false) => [
      strong ? bold(label) : { value: label },
      n === null ? null : { value: Math.round(n), format: "#,##0;-#,##0", fontWeight: strong ? ("bold" as const) : undefined },
    ];
    const tb = [
      [bold(t("colCode")), bold(t("colAccount")), bold(t("colBalance")), bold(t("colCategory"))],
      ...mapped.map((l) => [
        { value: l.code },
        { value: l.name },
        { value: l.balance, format: "#,##0.00;-#,##0.00" },
        { value: l.category ? t(`cat.${l.category}`) : t("unmapped") },
      ]),
    ];
    const pl = plRows(pack).map(([k, v, strong]) => row(t(`pl.${k}`), v, strong));
    const bs = bsRows(pack).map(([k, v, strong]) => row(t(`bs.${k}`), v, strong));
    const ratios = RATIOS.map(([k, kind]) => [{ value: t(`ratio.${k}`) }, { value: fmtRatio(kind, pack.ratios[k]) }]);
    await writeXlsxFile([
      { data: pl as never, sheet: t("sheetPl"), columns: [{ width: 34 }, { width: 14 }] },
      { data: bs as never, sheet: t("sheetBs"), columns: [{ width: 34 }, { width: 14 }] },
      { data: ratios as never, sheet: t("sheetRatios"), columns: [{ width: 34 }, { width: 14 }] },
      { data: tb as never, sheet: t("sheetTb"), columns: [{ width: 10 }, { width: 40 }, { width: 14 }, { width: 28 }] },
    ]).toFile(lang === "es" ? "informe-financiero.xlsx" : "cfo-pack.xlsx");
    trackEvent("export", { format: "xlsx" });
  }

  const fmtRatio = (kind: RatioKind, v: number | null) => (kind === "pct" ? pct(v) : kind === "x" ? times(v) : days(v));

  // ── Upload screen ───────────────────────────────────────────────────────────

  const dropZone = (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const f = e.dataTransfer.files?.[0];
        if (f) void readFile(f);
      }}
      className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${dragging ? "border-blue-500 bg-blue-500/10" : "border-gray-700 bg-[#0d1426]"}`}
    >
      <div className="text-4xl mb-3">📥</div>
      <p className="text-white font-semibold mb-1">{t("dropTitle")}</p>
      <p className="text-gray-400 text-sm mb-5">{t("dropHelp")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <button
          onClick={() => input.current?.click()}
          disabled={busy}
          className="bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-semibold px-5 py-2.5 rounded-lg text-sm transition"
        >
          {busy ? tc("generating") : t("chooseFile")}
        </button>
        <button onClick={loadSample} className="border border-gray-600 hover:border-blue-500 text-gray-200 px-5 py-2.5 rounded-lg text-sm transition">
          {t("trySample")}
        </button>
        <button onClick={() => setPaste(paste === null ? "" : null)} className="border border-gray-700 hover:border-gray-500 text-gray-400 px-5 py-2.5 rounded-lg text-sm transition">
          {t("pasteToggle")}
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept=".csv,.txt,.xlsx"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void readFile(f);
        }}
      />
      {paste !== null && (
        <div className="mt-5 text-left max-w-2xl mx-auto">
          <textarea
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            rows={8}
            placeholder={t("pastePlaceholder")}
            className="w-full bg-[#111827] border border-gray-700 rounded-lg p-3 text-sm text-white font-mono outline-none focus:border-blue-500"
          />
          <button
            onClick={() => paste.trim() && load(parseCsv(paste), t("pastedName")) && trackEvent("import", { format: "paste" })}
            className="mt-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold px-4 py-2 rounded-lg text-sm transition"
          >
            {t("pasteRead")}
          </button>
        </div>
      )}
      <p className="text-xs text-gray-500 mt-5">
        🔒 {tc("sheetPrivacy")} ·{" "}
        <button onClick={downloadSample} className="underline hover:text-gray-300">
          {t("downloadSample")}
        </button>
      </p>
      {error && <p className="mt-4 text-sm text-amber-400">{error}</p>}
    </div>
  );

  if (!lines || !pack) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex justify-end">
          <CurrencyPicker label={tc("currency")} />
        </div>
        {dropZone}
        <div className="grid sm:grid-cols-3 gap-4">
          {(["step1", "step2", "step3"] as const).map((k, i) => (
            <div key={k} className="bg-[#0d1426] border border-gray-800 rounded-xl p-5">
              <div className="text-blue-400 font-bold text-sm mb-1">{i + 1}.</div>
              <p className="text-sm text-gray-300">{t(k)}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── The pack ────────────────────────────────────────────────────────────────

  const unmapped = mapped.filter((l) => !l.category);
  const shown = onlyUnmapped ? unmapped : mapped;
  const { pl, bs, check } = pack;

  const waterfall = (() => {
    const steps: { key: string; delta: number; total?: boolean }[] = [
      { key: "revenue", delta: pl.revenue, total: true },
      { key: "directCosts", delta: -pl.directCosts },
      { key: "overheads", delta: -pl.overheads },
      { key: "depreciation", delta: -pl.depreciation },
      { key: "otherIncome", delta: pl.otherIncome },
      { key: "interest", delta: -pl.interest },
      { key: "tax", delta: -pl.tax },
    ];
    let run = 0;
    const out = steps
      .filter((s) => s.total || Math.abs(s.delta) > 0.5)
      .map((s) => {
        const start = s.total ? 0 : run;
        run = s.total ? s.delta : run + s.delta;
        return { name: t(`pl.${s.key}`), range: [Math.min(start, run), Math.max(start, run)] as [number, number], value: s.delta, fill: s.total ? INCOME : s.delta >= 0 ? INCOME : COST };
      });
    out.push({ name: t("pl.netProfit"), range: [Math.min(0, run), Math.max(0, run)], value: run, fill: TOTAL });
    return out;
  })();

  // Assets and liabilities + equity as two stacks, each part its own colour.
  const bsParts = [
    { key: "fixedAssets", side: 0, value: bs.fixedAssets },
    { key: "inventory", side: 0, value: bs.inventory },
    { key: "receivables", side: 0, value: bs.receivables },
    { key: "otherCurrentAssets", side: 0, value: bs.otherCurrentAssets },
    { key: "cash", side: 0, value: bs.cash },
    { key: "payables", side: 1, value: bs.payables },
    { key: "otherCurrentLiabilities", side: 1, value: bs.otherCurrentLiabilities },
    { key: "loans", side: 1, value: bs.loans },
    { key: "totalEquity", side: 1, value: bs.totalEquity },
  ].map((p, i) => ({ ...p, colour: BS_COLOURS[i] }));
  const bsChart = [0, 1].map((side) => ({
    name: side === 0 ? t("bs.totalAssets") : t("chartLiabEquity"),
    ...Object.fromEntries(bsParts.map((p) => [p.key, p.side === side && Math.abs(p.value) > 0.5 ? p.value : null])),
  }));

  return (
    <div className="flex flex-col gap-6">
      {/* Status and controls */}
      <div className="bg-[#0d1426] border border-gray-800 rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3 justify-between">
          <div className="min-w-0">
            <p className="text-white font-semibold truncate">📄 {source}</p>
            <p className="text-xs text-gray-400">{t("accountsRead", { count: check.accounts })}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={exportXlsx} className="bg-blue-600 hover:bg-blue-500 text-white font-semibold px-4 py-2 rounded-lg text-sm transition">
              {t("exportXlsx")}
            </button>
            <button
              onClick={() => {
                setLines(null);
                setPaste(null);
              }}
              className="border border-gray-600 hover:border-blue-500 text-gray-200 px-4 py-2 rounded-lg text-sm transition"
            >
              {t("newFile")}
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div className={`rounded-lg px-4 py-3 text-sm ${check.balances ? "bg-blue-500/10 text-blue-200" : "bg-amber-500/10 text-amber-300"}`}>
            {check.balances ? `✓ ${t("tbBalances")}` : `⚠ ${t("tbOut", { amount: money(check.tbDifference) })}`}
          </div>
          <div className={`rounded-lg px-4 py-3 text-sm ${check.unmappedCount ? "bg-amber-500/10 text-amber-300" : "bg-blue-500/10 text-blue-200"}`}>
            <div className="flex justify-between gap-3 mb-1.5">
              <span>{check.unmappedCount ? `⚠ ${t("unmappedWarn", { count: check.unmappedCount, amount: money(check.unmappedTotal) })}` : `✓ ${t("allMapped")}`}</span>
              <span className="shrink-0">{pct(check.mappedShare)}</span>
            </div>
            <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
              <div className="h-full bg-blue-500" style={{ width: `${check.mappedShare * 100}%` }} />
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-400">{t("months")}</span>
            <NumberInput
              value={months}
              onChange={setMonths}
              min={1}
              max={24}
              integer
              plain
              className="bg-[#111827] border border-gray-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-400">{t("scheme")}</span>
            <select
              value={schemeChoice}
              onChange={(e) => setSchemeChoice(e.target.value as ChartScheme | "auto")}
              className="bg-[#111827] border border-gray-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
            >
              <option value="auto">{t("schemeAuto", { scheme: t(`schemeName.${detectScheme(lines)}`) })}</option>
              {SCHEMES.map((s) => (
                <option key={s} value={s}>
                  {t(`schemeName.${s}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-400">{t("industry")}</span>
            <select
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="bg-[#111827] border border-gray-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
            >
              {INDUSTRIES.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </select>
          </label>
          <CurrencyPicker label={tc("currency")} />
        </div>
      </div>

      {/* Headline figures */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <Kpi label={t("pl.revenue")} value={money(pl.revenue)} sub={t("kpiPeriod", { months: pack.months })} />
        <Kpi label={t("ratio.grossMargin")} value={pct(pack.ratios.grossMargin)} sub={money(pl.grossProfit)} />
        <Kpi label="EBITDA" value={money(pl.ebitda)} sub={pct(pack.ratios.ebitdaMargin)} />
        <Kpi label={t("pl.netProfit")} value={money(pl.netProfit)} sub={pct(pack.ratios.netMargin)} />
        <Kpi label={t("bs.cash")} value={money(bs.cash)} sub={t("kpiAtDate")} />
        <Kpi label={bs.netDebt > 0 ? t("netDebt") : t("netCash")} value={money(Math.abs(bs.netDebt))} sub={t("kpiNetDebtSub")} />
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card title={t("chartPl")}>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waterfall} margin={{ top: 10, right: 10, left: 10, bottom: 40 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                <XAxis dataKey="name" tick={{ fill: "#9ca3af", fontSize: 11 }} interval={0} angle={-25} textAnchor="end" />
                <YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} tickFormatter={(v: number) => compact(v, numLocale)} />
                <Tooltip
                  contentStyle={{ background: "#0d1426", border: "1px solid #374151", borderRadius: 8 }}
                  labelStyle={{ color: "#fff" }}
                  formatter={(_v, _n, item) => [money((item.payload as { value: number }).value), ""]}
                />
                <Bar dataKey="range" isAnimationActive={false}>
                  {waterfall.map((d, i) => (
                    <BarCell key={i} fill={d.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title={t("chartBs")}>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bsChart} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                <XAxis dataKey="name" tick={{ fill: "#9ca3af", fontSize: 11 }} />
                <YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} tickFormatter={(v: number) => compact(v, numLocale)} />
                <Tooltip
                  contentStyle={{ background: "#0d1426", border: "1px solid #374151", borderRadius: 8 }}
                  labelStyle={{ color: "#fff" }}
                  itemStyle={{ color: "#d1d5db" }}
                  formatter={(v) => money(Number(v))}
                />
                {bsParts.map((p) => (
                  <Bar key={p.key} dataKey={p.key} name={t(`bs.${p.key}`)} stackId="s" fill={p.colour} isAnimationActive={false} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-x-4 text-xs text-gray-400 mt-2">
            {[0, 1].map((side) => (
              <ul key={side} className="space-y-1">
                {bsParts
                  .filter((p) => p.side === side)
                  .map((p) => (
                    <li key={p.key} className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: p.colour }} />
                      {t(`bs.${p.key}`)}
                    </li>
                  ))}
              </ul>
            ))}
          </div>
        </Card>
      </div>

      {/* Statements */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card title={t("titlePl")}>
          <Statement rows={plRows(pack).map(([k, v, strong]) => [t(`pl.${k}`), v, strong])} money={money} />
        </Card>
        <Card title={t("titleBs")}>
          <Statement rows={bsRows(pack).map(([k, v, strong]) => [t(`bs.${k}`), v, strong])} money={money} />
          {Math.abs(bs.difference) > 0.5 && <p className="text-xs text-amber-400 mt-3">⚠ {t("bsDifference", { amount: money(bs.difference) })}</p>}
          <p className="text-xs text-gray-500 mt-3">{t("bsNote")}</p>
        </Card>
      </div>

      {/* Ratios */}
      <Card title={t("titleRatios")}>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {RATIOS.map(([k, kind]) => (
            <div key={k} className="bg-[#111827] rounded-lg p-3">
              <div className="flex justify-between gap-2">
                <span className="text-sm text-gray-300">{t(`ratio.${k}`)}</span>
                <span className="text-sm font-bold text-white">{fmtRatio(kind, pack.ratios[k])}</span>
              </div>
              <p className="text-xs text-gray-500 mt-1">{t(`ratioHelp.${k}`)}</p>
            </div>
          ))}
        </div>
        {pack.months !== 12 && <p className="text-xs text-gray-500 mt-3">{t("annualisedNote", { months: pack.months })}</p>}
      </Card>

      {/* Break-even, runway, value */}
      <div className="grid lg:grid-cols-3 gap-6">
        <Card title={t("titleBreakEven")}>
          {pack.breakEven ? (
            <>
              <Big value={money(pack.breakEven.revenue)} sub={t("breakEvenSub", { months: pack.months })} />
              <p className="text-sm text-gray-300 mt-3">
                {pack.breakEven.marginOfSafety !== null && pack.breakEven.marginOfSafety >= 0
                  ? t("breakEvenAbove", { pct: pct(pack.breakEven.marginOfSafety) })
                  : t("breakEvenBelow", { pct: pct(pack.breakEven.marginOfSafety === null ? null : -pack.breakEven.marginOfSafety) })}
              </p>
              <p className="text-xs text-gray-500 mt-2">
                {t("breakEvenHow", { fixed: money(pack.breakEven.fixedCosts), cm: pct(pack.breakEven.contributionMargin) })}
              </p>
            </>
          ) : (
            <p className="text-sm text-gray-400">{t("breakEvenNone")}</p>
          )}
          <Link href="/tools/break-even" className="inline-block mt-4 text-sm text-blue-400 hover:underline">
            {t("openBreakEven")}
          </Link>
        </Card>
        <Card title={t("titleRunway")}>
          {pack.runway ? (
            <>
              <Big value={pack.runway.months === null ? "n/a" : t("monthsValue", { n: Math.floor(pack.runway.months) })} sub={t("runwaySub", { burn: money(pack.runway.monthlyBurn) })} />
              <p className="text-xs text-gray-500 mt-3">{t("runwayHow")}</p>
            </>
          ) : (
            <p className="text-sm text-gray-300">{t("runwayProfitable")}</p>
          )}
          <Link href="/tools/cash-flow" className="inline-block mt-4 text-sm text-blue-400 hover:underline">
            {t("openCashFlow")}
          </Link>
        </Card>
        <Card title={t("titleValue")}>
          {pack.value && pack.value.average !== null ? (
            <>
              <Big value={money(pack.value.average)} sub={t("valueRange", { low: money(pack.value.low!), high: money(pack.value.high!) })} />
              <ul className="text-xs text-gray-400 mt-3 space-y-1">
                <li>EV/EBITDA: {pack.value.evEbitda === null ? "n/a" : money(pack.value.evEbitda)}</li>
                <li>EV/Sales: {pack.value.evSales === null ? "n/a" : money(pack.value.evSales)}</li>
                <li>P/E: {pack.value.pe === null ? "n/a" : money(pack.value.pe)}</li>
              </ul>
              <p className="text-xs text-gray-500 mt-2">{t("valueHow")}</p>
            </>
          ) : (
            <p className="text-sm text-gray-400">{t("valueNone")}</p>
          )}
          <Link href="/tools/valuation" className="inline-block mt-4 text-sm text-blue-400 hover:underline">
            {t("openValuation")}
          </Link>
        </Card>
      </div>

      {/* Mapping */}
      <Card title={t("titleMapping")}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <p className="text-sm text-gray-400 max-w-2xl">{t("mappingHelp")}</p>
          <div className="flex gap-2">
            <label className="flex items-center gap-2 text-sm text-gray-300">
              <input type="checkbox" checked={onlyUnmapped} onChange={(e) => setOnlyUnmapped(e.target.checked)} />
              {t("onlyUnmapped")}
            </label>
            {Object.keys(overrides).length > 0 && (
              <button onClick={() => saveOverrides({})} className="text-xs text-gray-500 hover:text-gray-300 underline">
                {t("resetMapping")}
              </button>
            )}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b border-gray-800">
                <th className="py-2 pr-3 font-medium">{t("colCode")}</th>
                <th className="py-2 pr-3 font-medium">{t("colAccount")}</th>
                <th className="py-2 pr-3 font-medium text-right">{t("colBalance")}</th>
                <th className="py-2 font-medium">{t("colCategory")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((l, i) => (
                <tr key={`${mappingKey(l)}-${i}`} className={`border-b border-gray-800/60 ${l.category ? "" : "bg-amber-500/5"}`}>
                  <td className="py-1.5 pr-3 text-gray-400 font-mono text-xs">{l.code}</td>
                  <td className="py-1.5 pr-3 text-gray-200">{l.name}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-gray-300">
                    {money(Math.abs(l.balance))} <span className="text-gray-500 text-xs">{l.balance >= 0 ? t("dr") : t("cr")}</span>
                  </td>
                  <td className="py-1.5">
                    <select
                      value={l.category ?? ""}
                      onChange={(e) => setCategory(l, e.target.value as Category | "")}
                      className={`bg-[#111827] border rounded px-2 py-1 text-xs outline-none focus:border-blue-500 ${l.category ? (l.manual ? "border-blue-700 text-blue-200" : "border-gray-700 text-gray-200") : "border-amber-600 text-amber-300"}`}
                    >
                      <option value="">{l.manual ? t("autoAgain") : t("unmapped")}</option>
                      {CATEGORY_GROUPS.map((g) => (
                        <optgroup key={g.key} label={t(`group.${g.key}`)}>
                          {g.categories.map((c) => (
                            <option key={c} value={c}>
                              {t(`cat.${c}`)}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    {l.manual && <span className="ml-2 text-xs text-blue-400">{t("yours")}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <p className="text-sm text-gray-400 py-4">{t("noneUnmapped")}</p>}
        </div>
      </Card>
    </div>
  );
}

// ── Pieces ────────────────────────────────────────────────────────────────────

type RatioKind = "pct" | "x" | "days";
type RatioKey = keyof Pack["ratios"];
const RATIOS: [RatioKey, RatioKind][] = [
  ["grossMargin", "pct"],
  ["ebitdaMargin", "pct"],
  ["netMargin", "pct"],
  ["returnOnEquity", "pct"],
  ["currentRatio", "x"],
  ["quickRatio", "x"],
  ["debtToEquity", "x"],
  ["netDebtToEbitda", "x"],
  ["interestCover", "x"],
  ["debtorDays", "days"],
  ["creditorDays", "days"],
  ["stockDays", "days"],
];

type Row = [string, number, boolean];

function plRows(p: Pack): Row[] {
  const pl = p.pl;
  return [
    ["revenue", pl.revenue, false],
    ["directCosts", -pl.directCosts, false],
    ["grossProfit", pl.grossProfit, true],
    ["overheads", -pl.overheads, false],
    ["ebitda", pl.ebitda, true],
    ["depreciation", -pl.depreciation, false],
    ["operatingProfit", pl.operatingProfit, true],
    ["otherIncome", pl.otherIncome, false],
    ["interest", -pl.interest, false],
    ["profitBeforeTax", pl.profitBeforeTax, true],
    ["tax", -pl.tax, false],
    ["netProfit", pl.netProfit, true],
  ];
}

function bsRows(p: Pack): Row[] {
  const bs = p.bs;
  return [
    ["fixedAssets", bs.fixedAssets, false],
    ["inventory", bs.inventory, false],
    ["receivables", bs.receivables, false],
    ["otherCurrentAssets", bs.otherCurrentAssets, false],
    ["cash", bs.cash, false],
    ["totalAssets", bs.totalAssets, true],
    ["payables", bs.payables, false],
    ["otherCurrentLiabilities", bs.otherCurrentLiabilities, false],
    ["loans", bs.loans, false],
    ["totalLiabilities", bs.totalLiabilities, true],
    ["equityBroughtForward", bs.equityBroughtForward, false],
    ["profitForPeriod", bs.profitForPeriod, false],
    ["totalEquity", bs.totalEquity, true],
  ];
}

function compact(v: number, locale: string) {
  return new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(v);
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-[#0d1426] border border-gray-800 rounded-2xl p-5">
      <h2 className="text-xs font-bold uppercase tracking-wider text-blue-400 mb-4">{title}</h2>
      {children}
    </section>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="bg-[#0d1426] border border-gray-800 border-l-4 border-l-blue-500 rounded-xl p-4">
      <div className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">{label}</div>
      <div className="text-xl font-extrabold text-white leading-tight">{value}</div>
      <div className="text-xs text-gray-500 mt-1">{sub}</div>
    </div>
  );
}

function Big({ value, sub }: { value: string; sub: string }) {
  return (
    <div>
      <div className="text-3xl font-extrabold text-white">{value}</div>
      <div className="text-xs text-gray-500 mt-1">{sub}</div>
    </div>
  );
}

function Statement({ rows, money }: { rows: Row[]; money: (n: number) => string }) {
  return (
    <table className="w-full text-sm">
      <tbody>
        {rows.map(([label, v, strong]) => (
          <tr key={label} className={strong ? "border-t border-gray-700" : ""}>
            <td className={`py-1.5 ${strong ? "font-bold text-white" : "text-gray-300"}`}>{label}</td>
            <td className={`py-1.5 text-right tabular-nums ${strong ? "font-bold text-white" : "text-gray-300"}`}>{money(v)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
