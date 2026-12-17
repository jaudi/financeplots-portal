import { formatUsd, layoutFlow, perHundred, type FlowKind, type IncomeFlow as Flow } from "@/lib/income-flow";

// "Where the revenue went": the latest 10-K's income statement as a Sankey.
// A server component — plain SVG in the HTML, so crawlers and phones without
// JavaScript get it too. Colours tell revenue, profit lines, costs and other
// income apart; none of them says good or bad (UK MAR, CLAUDE.md).

const COLOURS: Record<FlowKind, string> = {
  revenue: "#3b82f6",
  profit: "#60a5fa",
  cost: "#64748b",
  income: "#a5b4fc",
};

const fyLabel = (end: string) => `FY${end.slice(0, 4)}`;
const longDate = (end: string) =>
  new Date(`${end}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "$51 went on cost of revenue, $10 on research & development, $6 on tax" */
function listCosts(lines: { label: string; dollars: number }[]): string {
  return lines
    .filter((l) => l.dollars > 0)
    .map((l, i) => `$${l.dollars} ${i === 0 ? "went on" : "on"} ${l.label.toLowerCase()}`)
    .join(", ");
}

export function incomeFlowSentence(flow: Flow): string {
  const { lines, kept, extra, netProfit } = perHundred(flow);
  const costs = listCosts(lines);
  const start = `Of every $100 of revenue in ${fyLabel(flow.end)}, ${costs ? `${costs}, and ` : ""}$${kept} was left`;
  // Other income isn't part of the $100, so it gets no dollar figure of its
  // own here: one rounded separately wouldn't add up with the others.
  const income = flow.nodes.filter((n) => n.kind === "income").map((n) => n.label.toLowerCase()).join(" and ");
  return extra > 0 && netProfit !== kept
    ? `${start} after tax. With ${income} on top, net profit came to $${netProfit} of every $100.`
    : `${start} as net profit.`;
}

export default function IncomeFlow({ flow, source }: { flow: Flow; source: string }) {
  const layout = layoutFlow(flow);
  const sentence = incomeFlowSentence(flow);
  // Lines in the sentence show the sentence's whole dollars, so the chart and
  // the words never disagree by a rounding; the rest are rounded on their own.
  const { lines, kept, extra } = perHundred(flow);
  const shares = new Map(lines.map((l) => [l.key, l.dollars]));
  if (extra === 0) shares.set("net", kept);
  const pct = (v: number, key?: string) => `${(key && shares.get(key)) ?? Math.round((v / flow.revenue) * 100)}%`;

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-2 mb-2">
        <h2 className="text-xl font-bold text-white">Where the revenue went in {fyLabel(flow.end)}</h2>
        <a href={source} target="_blank" rel="noopener noreferrer" className="text-xs text-gray-500 hover:text-blue-300">
          Source: SEC filings (10-K) ↗
        </a>
      </div>
      <p className="text-sm text-gray-300 mb-4 max-w-3xl leading-relaxed">{sentence}</p>
      <div className="bg-[#0d1426] border border-gray-800 rounded-2xl p-3 sm:p-5 overflow-x-auto">
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="w-full min-w-[640px] h-auto"
          role="img"
          aria-label={`Income statement for the year to ${longDate(flow.end)} as flows. ${sentence}`}
        >
          {layout.links.map((l) => (
            <path key={`${l.source}-${l.target}`} d={l.path} fill={COLOURS[l.kind]} fillOpacity={0.28}>
              {/* A band into a cost carries all of it: same % as the cost's label. */}
              <title>{`${formatUsd(l.value)} (${pct(l.value, l.kind === "cost" ? l.target : undefined)} of revenue)`}</title>
            </path>
          ))}
          {layout.nodes.map((n) => (
            <g key={n.key}>
              <rect x={n.x} y={n.y} width={12} height={n.height} rx={2} fill={COLOURS[n.kind]}>
                <title>{`${n.label}: ${formatUsd(n.value)}`}</title>
              </rect>
              <text
                x={n.labelX}
                y={n.labelY}
                textAnchor={n.labelAnchor}
                fontSize={13}
                fill="#e5e7eb"
                stroke="#0d1426"
                strokeWidth={4}
                strokeLinejoin="round"
                paintOrder="stroke"
              >
                <tspan x={n.labelX} dy="-0.25em" fontWeight={600}>{n.label}</tspan>
                <tspan x={n.labelX} dy="1.25em" fill="#9ca3af" fontSize={12}>
                  {n.kind === "revenue" ? formatUsd(n.value) : `${formatUsd(n.value)} · ${pct(n.value, n.key)}`}
                </tspan>
              </text>
            </g>
          ))}
        </svg>
      </div>
      <p className="text-xs text-gray-500 mt-3 leading-relaxed">
        Year to {longDate(flow.end)}, in US dollars, as tagged in the annual report. Percentages are of revenue.
        Companies split their costs differently: what isn&apos;t tagged as one of the lines named here is grouped as
        other costs.
      </p>
    </section>
  );
}
