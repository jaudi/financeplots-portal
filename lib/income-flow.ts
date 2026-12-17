// "Where the revenue went": one year's income statement drawn as flows, for
// the Sankey on US company pages (components/IncomeFlow.tsx). Pure — the SEC
// figures are fetched in lib/edgar.ts (getIncomeStatement).
//
// Figures as tagged in the 10-K. Companies split their costs differently, so
// whatever isn't tagged as one of the named lines is shown as "Other operating
// costs" rather than guessed at. When the figures don't fit together (a loss,
// a profit line above gross profit), there is no chart: a wrong picture of a
// company is worse than none.
//
// Neutral like the rest of the company page (UK MAR, CLAUDE.md): colours tell
// revenue, profit lines and costs apart, never good from bad.

export interface IncomeStatement {
  /** Fiscal year end, YYYY-MM-DD. */
  end: string;
  revenue: number | null;
  costOfRevenue: number | null;
  grossProfit: number | null;
  researchAndDevelopment: number | null;
  sellingGeneralAdmin: number | null;
  sellingMarketing: number | null;
  generalAdmin: number | null;
  operatingIncome: number | null;
  pretaxIncome: number | null;
  incomeTax: number | null;
  netIncome: number | null;
}

export type FlowKind = "revenue" | "profit" | "cost" | "income";

export interface FlowNode {
  key: string;
  label: string;
  value: number;
  column: number;
  kind: FlowKind;
}

export interface FlowLink {
  source: string;
  target: string;
  value: number;
}

export interface IncomeFlow {
  end: string;
  revenue: number;
  netIncome: number;
  /** In column order, then top to bottom within a column. */
  nodes: FlowNode[];
  links: FlowLink[];
}

/** Differences smaller than this share of revenue are rounding, not a line of their own. */
const TOLERANCE = 0.005;

export function buildIncomeFlow(s: IncomeStatement): IncomeFlow | null {
  const revenue = s.revenue;
  if (revenue === null || revenue <= 0) return null;
  const tol = revenue * TOLERANCE;

  // The profit line the costs lead to: operating profit, or profit before tax
  // where the company reports no operating line (banks, insurers, Berkshire).
  const line =
    s.operatingIncome !== null
      ? { key: "operating", label: "Operating profit", value: s.operatingIncome }
      : s.pretaxIncome !== null
        ? { key: "pretax", label: "Profit before tax", value: s.pretaxIncome }
        : null;
  if (!line || s.netIncome === null || s.incomeTax === null) return null;
  // Losses would need flows running backwards; not drawn.
  if (line.value <= 0 || s.netIncome <= 0) return null;

  // Gross profit, from whichever of the two the company tags.
  let gross = s.grossProfit;
  if (gross === null && s.costOfRevenue !== null) gross = revenue - s.costOfRevenue;
  const hasGross = gross !== null && gross > 0 && revenue - gross > tol && gross >= line.value - tol;
  const top = hasGross ? gross! : revenue;

  const costs = top - line.value;
  if (costs < -tol) return null; // a profit line above revenue or gross profit: gains this picture can't place

  // Named costs, then whatever is left of the costs as one "other" line.
  const named: { key: string; label: string; value: number }[] = [];
  const add = (key: string, label: string, v: number | null) => {
    if (v !== null && v > 0) named.push({ key, label, value: v });
  };
  add("rnd", "Research & development", s.researchAndDevelopment);
  if (s.sellingGeneralAdmin !== null) add("sga", "Sales, general & admin", s.sellingGeneralAdmin);
  else {
    add("sm", "Sales & marketing", s.sellingMarketing);
    add("ga", "General & admin", s.generalAdmin);
  }
  // Tagged lines that add up to more than the costs overlap something else
  // (one tag inside another, or a revenue tag that leaves part out): show one total instead.
  if (sum(named) > costs + tol) named.length = 0;
  const rest = costs - sum(named);
  const operating = line.key === "operating";
  const restLabel = named.length ? (operating ? "Other operating costs" : "Other costs") : operating ? "Operating costs" : "Costs";

  // Below the profit line: tax, then interest and other items — or, when net
  // profit is higher than the line less tax, other income joining it.
  const tax = Math.max(s.incomeTax, 0);
  const taxCredit = Math.max(-s.incomeTax, 0);
  const gap = line.value - tax + taxCredit - s.netIncome;
  const below = gap > tol ? gap : 0;
  const otherIncome = gap < -tol ? -gap : 0;
  const lineToNet = line.value - tax - below;
  if (lineToNet <= 0) return null;

  const nodes: FlowNode[] = [{ key: "revenue", label: "Revenue", value: revenue, column: 0, kind: "revenue" }];
  const links: FlowLink[] = [];
  const lineColumn = hasGross ? 2 : 1;
  if (hasGross) {
    nodes.push({ key: "gross", label: "Gross profit", value: gross!, column: 1, kind: "profit" });
    nodes.push({ key: "cor", label: "Cost of revenue", value: revenue - gross!, column: 1, kind: "cost" });
    links.push({ source: "revenue", target: "gross", value: gross! });
    links.push({ source: "revenue", target: "cor", value: revenue - gross! });
  }
  const from = hasGross ? "gross" : "revenue";
  if (otherIncome > 0) nodes.push({ key: "otherIncome", label: "Other income", value: otherIncome, column: lineColumn, kind: "income" });
  if (taxCredit > 0) nodes.push({ key: "taxCredit", label: "Tax credit", value: taxCredit, column: lineColumn, kind: "income" });
  nodes.push({ key: line.key, label: line.label, value: line.value, column: lineColumn, kind: "profit" });
  links.push({ source: from, target: line.key, value: line.value });
  for (const n of named) {
    nodes.push({ ...n, column: lineColumn, kind: "cost" });
    links.push({ source: from, target: n.key, value: n.value });
  }
  if (rest > tol) {
    nodes.push({ key: "rest", label: restLabel, value: rest, column: lineColumn, kind: "cost" });
    links.push({ source: from, target: "rest", value: rest });
  }

  const last = lineColumn + 1;
  nodes.push({ key: "net", label: "Net profit", value: s.netIncome, column: last, kind: "profit" });
  if (otherIncome > 0) links.push({ source: "otherIncome", target: "net", value: otherIncome });
  if (taxCredit > 0) links.push({ source: "taxCredit", target: "net", value: taxCredit });
  links.push({ source: line.key, target: "net", value: lineToNet });
  if (tax > 0) {
    nodes.push({ key: "tax", label: "Tax", value: tax, column: last, kind: "cost" });
    links.push({ source: line.key, target: "tax", value: tax });
  }
  if (below > 0) {
    nodes.push({ key: "below", label: operating ? "Interest & other" : "Other items", value: below, column: last, kind: "cost" });
    links.push({ source: line.key, target: "below", value: below });
  }

  return { end: s.end, revenue, netIncome: s.netIncome, nodes, links };
}

const sum = (xs: { value: number }[]) => xs.reduce((a, x) => a + x.value, 0);

// ── Of every $100 of revenue ─────────────────────────────────────────────

export interface PerHundredLine {
  key: string;
  label: string;
  dollars: number;
}

/** Where each $100 of revenue went, in whole dollars adding up to exactly 100:
 *  every cost that ends the flow, plus the part of net profit that came from
 *  revenue. Other income and tax credits came from elsewhere, so they are
 *  returned apart (`extra`) and never stretch the 100. */
export function perHundred(flow: IncomeFlow): { lines: PerHundredLine[]; kept: number; extra: number; netProfit: number } {
  const hasOut = new Set(flow.links.map((l) => l.source));
  const costs = flow.nodes.filter((n) => n.kind === "cost" && !hasOut.has(n.key));
  const extraValue = sum(flow.nodes.filter((n) => n.kind === "income"));
  const entries = [...costs.map((n) => ({ key: n.key, label: n.label, value: n.value })), { key: "kept", label: "Net profit", value: flow.netIncome - extraValue }];
  // Shares of what the entries add up to, which is revenue give or take rounding in the filings.
  const total = sum(entries);
  const exact = entries.map((e) => (e.value / total) * 100);
  const out = exact.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  for (const i of exact.map((x, i) => i).sort((a, b) => (exact[b] % 1) - (exact[a] % 1))) {
    if (left <= 0) break;
    out[i] += 1;
    left -= 1;
  }
  const lines = entries.map((e, i) => ({ key: e.key, label: e.label, dollars: out[i] }));
  const kept = lines.pop()!.dollars;
  return {
    lines,
    kept,
    extra: Math.round((extraValue / flow.revenue) * 100),
    netProfit: Math.round((flow.netIncome / flow.revenue) * 100),
  };
}

// ── Layout (pure, so it can be tested and drawn on the server) ───────────

export interface LaidNode extends FlowNode {
  x: number;
  y: number;
  height: number;
  /** Where the node's label sits: left of the first column, right of the others. */
  labelX: number;
  labelY: number;
  labelAnchor: "start" | "end";
}

export interface LaidLink extends FlowLink {
  path: string;
  kind: FlowKind;
}

export interface FlowLayout {
  width: number;
  height: number;
  nodes: LaidNode[];
  links: LaidLink[];
}

export const LAYOUT = {
  width: 960,
  /** Height the nodes are fitted into, plus room above and below for labels. */
  plot: 380,
  top: 16,
  bottom: 28,
  left: 132,
  right: 196,
  nodeWidth: 12,
  pad: 18,
  /** Two-line labels need this much room between their centres. */
  labelGap: 30,
};

export function layoutFlow(flow: IncomeFlow, o = LAYOUT): FlowLayout {
  const columns = Math.max(...flow.nodes.map((n) => n.column)) + 1;
  const byColumn = Array.from({ length: columns }, (_, c) => flow.nodes.filter((n) => n.column === c));
  // One scale for every column, so a dollar is the same height everywhere.
  const scale = Math.min(...byColumn.map((col) => (o.plot - o.pad * (col.length - 1)) / sum(col)));
  const span = o.width - o.left - o.right - o.nodeWidth;
  const xOf = (c: number) => o.left + (columns === 1 ? 0 : (span * c) / (columns - 1));

  const laid = new Map<string, LaidNode>();
  for (const [c, col] of byColumn.entries()) {
    let y = o.top;
    for (const n of col) {
      const height = Math.max(1, n.value * scale);
      laid.set(n.key, {
        ...n,
        x: xOf(c),
        y,
        height,
        labelX: c === 0 ? xOf(c) - 8 : xOf(c) + o.nodeWidth + 8,
        labelY: y + height / 2,
        labelAnchor: c === 0 ? "end" : "start",
      });
      y += height + o.pad;
    }
  }

  // Labels: keep two-line labels apart within a column, inside the picture.
  const bottom = o.top + o.plot + o.bottom - o.labelGap / 2;
  for (const col of byColumn) {
    const ls = col.map((n) => laid.get(n.key)!).sort((a, b) => a.labelY - b.labelY);
    for (let i = 1; i < ls.length; i++) ls[i].labelY = Math.max(ls[i].labelY, ls[i - 1].labelY + o.labelGap);
    if (ls.length && ls.at(-1)!.labelY > bottom) {
      ls.at(-1)!.labelY = bottom;
      for (let i = ls.length - 2; i >= 0; i--) ls[i].labelY = Math.min(ls[i].labelY, ls[i + 1].labelY - o.labelGap);
    }
  }

  // Links leave a node in the order of their targets, top to bottom, and
  // arrive in the order of their sources, so bands never cross at a node.
  const outOffset = new Map<string, number>();
  const inOffset = new Map<string, number>();
  const outOrder = [...flow.links].sort((a, b) => laid.get(a.target)!.y - laid.get(b.target)!.y);
  const inOrder = [...flow.links].sort((a, b) => laid.get(a.source)!.y - laid.get(b.source)!.y);
  const y0 = new Map<FlowLink, number>();
  const y1 = new Map<FlowLink, number>();
  for (const l of outOrder) {
    const off = outOffset.get(l.source) ?? 0;
    y0.set(l, laid.get(l.source)!.y + off);
    outOffset.set(l.source, off + l.value * scale);
  }
  for (const l of inOrder) {
    const off = inOffset.get(l.target) ?? 0;
    y1.set(l, laid.get(l.target)!.y + off);
    inOffset.set(l.target, off + l.value * scale);
  }
  const r = (n: number) => Math.round(n * 10) / 10;
  const links: LaidLink[] = flow.links.map((l) => {
    const s = laid.get(l.source)!;
    const t = laid.get(l.target)!;
    const h = Math.max(1, l.value * scale);
    const xa = s.x + o.nodeWidth;
    const xb = t.x;
    const xm = (xa + xb) / 2;
    const a = y0.get(l)!;
    const b = y1.get(l)!;
    return {
      ...l,
      kind: s.kind === "income" ? "income" : t.kind,
      path: `M${r(xa)},${r(a)}C${r(xm)},${r(a)} ${r(xm)},${r(b)} ${r(xb)},${r(b)}L${r(xb)},${r(b + h)}C${r(xm)},${r(b + h)} ${r(xm)},${r(a + h)} ${r(xa)},${r(a + h)}Z`,
    };
  });

  // As tall as the drawing needs: columns rarely fill the whole plot.
  const used = Math.max(...[...laid.values()].flatMap((n) => [n.y + n.height, n.labelY + o.labelGap / 2]));
  return { width: o.width, height: Math.min(o.top + o.plot + o.bottom, Math.ceil(used + 8)), nodes: [...laid.values()], links };
}

/** $416bn, $23.4bn, $812m. */
export function formatUsd(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (a >= 1e9) return `${sign}$${(a / 1e9).toLocaleString("en-GB", { maximumFractionDigits: a >= 1e11 ? 0 : 1 })}bn`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toLocaleString("en-GB", { maximumFractionDigits: 0 })}m`;
  return `${sign}$${a.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;
}
