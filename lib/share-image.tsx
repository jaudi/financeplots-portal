import { ImageResponse } from "next/og";
import { TAX_YEAR } from "@/lib/calculators";
import { gbp, perHundred, salaryPage } from "@/lib/salary-pages";
import { HEADLINE_RATE_PCT, HEADLINE_YEARS, mortgagePage } from "@/lib/mortgage-pages";
import { formatUsd, layoutFlow, LAYOUT, perHundred as perHundredFlow, type FlowKind, type IncomeFlow } from "@/lib/income-flow";

// Share cards (Open Graph / X) for the "£45,000 after tax" and "£200,000
// mortgage" pages: one big number, one bar, the page's address. Drawn per page
// from the same figures the page shows, so a post on LinkedIn, X or WhatsApp
// carries the answer instead of the site's generic card. Colours follow the
// position of each part (the site's chart palette), never good/bad.

export const SHARE_SIZE = { width: 1200, height: 630 } as const;

const BG = "#0a0f1e";
const PANEL = "#0d1426";
const MUTED = "#94a3b8";
const FAINT = "#64748b";
const PART_COLOURS = ["#3b82f6", "#64748b", "#94a3b8"];

interface Part { label: string; value: number; display: string }

function Card({ kicker, from, big, sub, parts, barCaption, url }: {
  kicker: string; from: string; big: string; sub: string; parts: Part[]; barCaption: string; url: string;
}) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: BG, padding: "56px 64px", color: "#ffffff" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 28 }}>
        <div style={{ display: "flex" }}>
          <span>Finance</span>
          <span style={{ color: "#60a5fa" }}>Plots</span>
        </div>
        <div style={{ display: "flex", color: MUTED, fontSize: 24 }}>{kicker}</div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 48 }}>
        <div style={{ display: "flex", fontSize: 44, color: MUTED }}>{from}</div>
        <div style={{ display: "flex", fontSize: 112, lineHeight: 1.05, marginTop: 6, letterSpacing: -2 }}>{big}</div>
        <div style={{ display: "flex", fontSize: 30, color: MUTED, marginTop: 10 }}>{sub}</div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: "auto", background: PANEL, borderRadius: 18, padding: "22px 26px" }}>
        <div style={{ display: "flex", fontSize: 22, color: MUTED, marginBottom: 12 }}>{barCaption}</div>
        <div style={{ display: "flex", width: "100%", height: 34, borderRadius: 8, overflow: "hidden" }}>
          {parts.map((p, i) => (
            <div key={p.label} style={{ display: "flex", width: `${(p.value / total) * 100}%`, height: "100%", background: PART_COLOURS[i] }} />
          ))}
        </div>
        <div style={{ display: "flex", marginTop: 14, fontSize: 24 }}>
          {parts.map((p, i) => (
            <div key={p.label} style={{ display: "flex", alignItems: "center", marginRight: 36 }}>
              <div style={{ display: "flex", width: 16, height: 16, borderRadius: 4, background: PART_COLOURS[i], marginRight: 10 }} />
              <span style={{ color: MUTED, marginRight: 8 }}>{p.label}</span>
              <span>{p.display}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", marginTop: 18, fontSize: 22, color: FAINT }}>{url}</div>
    </div>
  );
}

// ── Company pages: "where the revenue went" ──────────────────────────────
// The page's own Sankey (same layoutFlow) under the company's name, so a
// company page shared on X shows where its $100 of revenue went. Shapes are
// SVG; every label is a positioned div, because Satori draws SVG text without
// a font. Same neutral colours as the page.

const FLOW_COLOURS: Record<FlowKind, string> = { revenue: "#3b82f6", profit: "#60a5fa", cost: "#64748b", income: "#a5b4fc" };
const FLOW_W = 1088;
const FLOW_LAYOUT = { ...LAYOUT, width: FLOW_W, plot: 290, top: 8, bottom: 20, left: 120, right: 180, nodeWidth: 12, pad: 14, labelGap: 50 };

export function incomeShareImage(name: string, ticker: string, flow: IncomeFlow) {
  const l = layoutFlow(flow, FLOW_LAYOUT);
  const { lines, kept, extra, netProfit } = perHundredFlow(flow);
  const shares = new Map(lines.map((x) => [x.key, x.dollars]));
  if (extra === 0) shares.set("net", kept);
  const pct = (n: { key: string; value: number }) => `${shares.get(n.key) ?? Math.round((n.value / flow.revenue) * 100)}%`;
  const fy = `FY${flow.end.slice(0, 4)}`;
  const net = extra > 0 ? netProfit : kept;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: BG, padding: "44px 56px 36px", color: "#ffffff" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 28 }}>
          <div style={{ display: "flex" }}>
            <span>Finance</span>
            <span style={{ color: "#60a5fa" }}>Plots</span>
          </div>
          <div style={{ display: "flex", color: MUTED, fontSize: 24 }}>{`Where the revenue went · ${fy}`}</div>
        </div>

        <div style={{ display: "flex", alignItems: "baseline", marginTop: 26 }}>
          <div style={{ display: "flex", fontSize: 54, letterSpacing: -1 }}>{name}</div>
          <div style={{ display: "flex", fontSize: 30, color: "#60a5fa", marginLeft: 16 }}>{ticker}</div>
        </div>
        <div style={{ display: "flex", fontSize: 28, color: MUTED, marginTop: 6 }}>
          {`Of every $100 of revenue, $${net} ended as net profit`}
        </div>

        <div style={{ display: "flex", position: "relative", width: FLOW_W, height: l.height, marginTop: 22 }}>
          <svg width={FLOW_W} height={l.height} viewBox={`0 0 ${FLOW_W} ${l.height}`} style={{ position: "absolute", left: 0, top: 0 }}>
            {l.links.map((k) => (
              <path key={`${k.source}-${k.target}`} d={k.path} fill={FLOW_COLOURS[k.kind]} fillOpacity={0.3} />
            ))}
            {l.nodes.map((n) => (
              <rect key={n.key} x={n.x} y={n.y} width={FLOW_LAYOUT.nodeWidth} height={n.height} rx={2} fill={FLOW_COLOURS[n.kind]} />
            ))}
          </svg>
          {l.nodes.map((n) => (
            <div
              key={`label-${n.key}`}
              style={{
                position: "absolute",
                top: n.labelY - 25,
                ...(n.labelAnchor === "end" ? { left: n.labelX - 240, width: 240, alignItems: "flex-end" } : { left: n.labelX, width: 260 }),
                display: "flex",
                flexDirection: "column",
                textShadow: `0 0 6px ${BG}, 0 0 3px ${BG}`,
              }}
            >
              {/* 20px keeps "Research & development" clear of the next column's labels. */}
              <div style={{ display: "flex", fontSize: 20, lineHeight: 1.15 }}>{n.label}</div>
              <div style={{ display: "flex", fontSize: 19, lineHeight: 1.15, color: MUTED }}>
                {n.kind === "revenue" ? formatUsd(n.value) : `${formatUsd(n.value)} · ${pct(n)}`}
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: "auto", fontSize: 20, color: FAINT }}>
          <span>{`financeplots.com/tools/stocks/${ticker}`}</span>
          <span>{`Annual report (10-K), year to ${new Date(`${flow.end}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })} · figures, not advice`}</span>
        </div>
      </div>
    ),
    SHARE_SIZE,
  );
}

export function salaryShareImage(salary: number) {
  const p = salaryPage(salary);
  const h = perHundred(p.base);
  return new ImageResponse(
    (
      <Card
        kicker={`UK take-home pay · ${TAX_YEAR}`}
        from={`${gbp(salary)} salary`}
        big={`${gbp(p.monthly)} a month`}
        sub={`${gbp(p.base.takeHome)} a year after income tax and National Insurance`}
        barCaption="Of every £100 you earn"
        parts={[
          { label: "You keep", value: h.keep, display: `£${h.keep}` },
          { label: "Income tax", value: h.incomeTax, display: `£${h.incomeTax}` },
          { label: "NI", value: h.ni, display: `£${h.ni}` },
        ]}
        url={`financeplots.com/tools/take-home-pay/${salary}-after-tax`}
      />
    ),
    SHARE_SIZE,
  );
}

export function mortgageShareImage(amount: number) {
  const p = mortgagePage(amount);
  return new ImageResponse(
    (
      <Card
        kicker="Mortgage payments"
        from={`${gbp(amount)} mortgage`}
        big={`${gbp(p.monthly)} a month`}
        sub={`at ${HEADLINE_RATE_PCT}% over ${HEADLINE_YEARS} years (example rate), repayment`}
        barCaption={`You repay ${gbp(p.totalRepaid)} in total`}
        parts={[
          { label: "Borrowed", value: amount, display: gbp(amount) },
          { label: "Interest", value: p.totalInterest, display: gbp(p.totalInterest) },
        ]}
        url={`financeplots.com/tools/lending/${amount}-mortgage`}
      />
    ),
    SHARE_SIZE,
  );
}
