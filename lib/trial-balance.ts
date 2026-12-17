// Trial balance → CFO pack, behind /tools/cfo-pack. Pure, so it can be tested.
//
// 1. parseTrialBalance() reads the rows of a CSV/Excel export from any
//    accounting package (QuickFile, Sage, Xero, QuickBooks, a Spanish "balance
//    de sumas y saldos"): it finds the header row, the code / name / type
//    columns and either debit + credit or a signed balance, and returns one
//    line per account, debit positive.
// 2. guessCategory() maps each account to one of CATEGORIES: an account-type
//    column or the code range of the chart of accounts (UK nominal codes,
//    Xero's defaults, the Spanish PGC) gives the broad class, and the account
//    name refines it within that class ("Depreciation" inside overheads).
//    Accounts nothing recognises stay unmapped, for the visitor to map — never
//    guessed.
// 3. buildPack() turns mapped lines into the P&L, balance sheet, ratios,
//    break-even, runway and an indicative value, through the same shared
//    maths as the tool pages and the MCP (lib/calculators.ts).
//
// Everything runs in the browser; nothing is uploaded.

import { parseNumber, type Cell } from "@/lib/spreadsheet-io";
import { breakEven, startupValuation, valuation, INDUSTRIES } from "@/lib/calculators";

export const CATEGORIES = [
  // Profit and loss
  "revenue",
  "otherIncome",
  "directCosts",
  "overheads",
  "depreciation",
  "interest",
  "tax",
  // Balance sheet
  "fixedAssets",
  "inventory",
  "receivables",
  "otherCurrentAssets",
  "cash",
  "payables",
  "otherCurrentLiabilities",
  "loans",
  "equity",
] as const;
export type Category = (typeof CATEGORIES)[number];

type Family = "income" | "cost" | "asset" | "liability" | "equity";
const FAMILY: Record<Category, Family> = {
  revenue: "income",
  otherIncome: "income",
  directCosts: "cost",
  overheads: "cost",
  depreciation: "cost",
  interest: "cost",
  tax: "cost",
  fixedAssets: "asset",
  inventory: "asset",
  receivables: "asset",
  otherCurrentAssets: "asset",
  cash: "asset",
  payables: "liability",
  otherCurrentLiabilities: "liability",
  loans: "liability",
  equity: "equity",
};

export const isProfitAndLoss = (c: Category) => FAMILY[c] === "income" || FAMILY[c] === "cost";

/** Category groups, in the order the mapping menu lists them. */
export const CATEGORY_GROUPS: { key: "pl" | "assets" | "liabilities"; categories: Category[] }[] = [
  { key: "pl", categories: ["revenue", "otherIncome", "directCosts", "overheads", "depreciation", "interest", "tax"] },
  { key: "assets", categories: ["fixedAssets", "inventory", "receivables", "otherCurrentAssets", "cash"] },
  { key: "liabilities", categories: ["payables", "otherCurrentLiabilities", "loans", "equity"] },
];

/** Which chart of accounts the codes follow. "names" ignores the codes. */
export type ChartScheme = "uk" | "xero" | "pgc" | "names";
export const SCHEMES: ChartScheme[] = ["uk", "xero", "pgc", "names"];

export interface TbLine {
  code: string;
  name: string;
  /** Account type or section heading from the file, if it had one. */
  type: string;
  /** Debit positive, credit negative. */
  balance: number;
}

export interface ParsedTb {
  lines: TbLine[];
  /** "empty": no account rows with amounts were found. */
  error?: "empty";
}

export const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const text = (c: Cell) => (c === null || c === undefined ? "" : c instanceof Date ? "" : String(c).trim());

// ── Parsing ─────────────────────────────────────────────────────────────────

interface Columns {
  code?: number;
  name?: number;
  type?: number;
  debit?: number;
  credit?: number;
  balance?: number;
}

/** Header patterns, best first: a closing balance beats year-to-date, which
 *  beats a plain debit/credit (a period's movement in some exports), which
 *  beats the running totals of a "sumas y saldos". */
const DEBIT = [/^saldos? deudor/, /^(closing |ending )?debit balance/, /^(ytd|year to date) debit|^debit ytd/, /^(debit|debits|dr|debe|cargo|cargos)$|^debit /, /^(sumas?|total|movimientos?) (debe|debit)/];
const CREDIT = [/^saldos? acreedor/, /^(closing |ending )?credit balance/, /^(ytd|year to date) credit|^credit ytd/, /^(credit|credits|cr|haber|abono|abonos)$|^credit /, /^(sumas?|total|movimientos?) (haber|credit)/];
const BALANCE = /^(balance|closing balance|net|net balance|net movement|saldo|saldo final|amount|importe|value)$/;
const CODE = /^(code|account code|acc code|a c code|account no|account number|nominal|nominal code|n c|nc|ref|codigo|cod|cuenta|cta|n cuenta|numero de cuenta|no|number)$/;
const NAME = /^(account|account name|accounts|name|description|nominal name|details|descripcion|nombre|titulo|concepto|nombre de la cuenta|denominacion)$/;
const TYPE = /^(account type|type|class|account class|category|tipo|tipo de cuenta)$/;

function bestMatch(cells: string[], patterns: RegExp[]): number | undefined {
  for (const p of patterns) {
    const i = cells.findIndex((c) => p.test(c));
    if (i !== -1) return i;
  }
  return undefined;
}

function headerColumns(row: Cell[]): Columns | null {
  const cells = row.map((c) => normalise(text(c)));
  const cols: Columns = {
    debit: bestMatch(cells, DEBIT),
    credit: bestMatch(cells, CREDIT),
    balance: (() => {
      const i = cells.findIndex((c) => BALANCE.test(c));
      return i === -1 ? undefined : i;
    })(),
    code: (() => {
      const i = cells.findIndex((c) => CODE.test(c));
      return i === -1 ? undefined : i;
    })(),
    name: (() => {
      const i = cells.findIndex((c) => NAME.test(c));
      return i === -1 ? undefined : i;
    })(),
    type: (() => {
      const i = cells.findIndex((c) => TYPE.test(c));
      return i === -1 ? undefined : i;
    })(),
  };
  const amounts = (cols.debit !== undefined && cols.credit !== undefined) || cols.balance !== undefined;
  const label = cols.name !== undefined || cols.code !== undefined;
  return amounts && label ? cols : null;
}

const CODE_LIKE = /^[0-9][0-9.\-/]*$|^[A-Z]{0,3}[0-9][0-9.\-]*$/;

/** "200 - Sales", "570 Caja", "Sales (200)" → code and name. */
export function splitCodeName(s: string): { code: string; name: string } {
  const lead = s.match(/^([0-9][0-9.\-/]*)\s*[-–:.]?\s+(.+)$/);
  if (lead) return { code: lead[1], name: lead[2].trim() };
  const trail = s.match(/^(.*?)\s*\(([0-9][0-9.\-]*)\)\s*$/);
  if (trail) return { code: trail[2], name: trail[1].trim() };
  return { code: "", name: s.trim() };
}

const TOTAL_ROW = /^(total|totals|totales|suma|sumas|grand total|net profit|net loss|net income|balance check)\b/;

function sectionOf(cells: Cell[]): string | null {
  const texts = cells.map(text).filter(Boolean);
  if (texts.length !== 1) return null;
  if (cells.some((c) => parseNumber(c) !== null)) return null;
  return texts[0];
}

/** Reads a trial balance export. Section headings ("Revenue", "Activo") are
 *  kept as each account's `type` when the file has no type column. */
export function parseTrialBalance(rows: Cell[][]): ParsedTb {
  let h = -1;
  let cols: Columns | null = null;
  for (let i = 0; i < Math.min(rows.length, 25); i++) {
    cols = headerColumns(rows[i] ?? []);
    if (cols) {
      h = i;
      break;
    }
  }

  const lines: TbLine[] = [];
  let section = "";

  const push = (codeRaw: string, nameRaw: string, typeRaw: string, balance: number) => {
    let code = codeRaw;
    let name = nameRaw;
    if (code && !CODE_LIKE.test(code) && !name) {
      name = code;
      code = "";
    }
    if (!code) {
      const s = splitCodeName(name);
      code = s.code;
      name = s.name;
    } else if (!name) {
      name = code;
    }
    if (!name && !code) return;
    if (TOTAL_ROW.test(normalise(name))) return;
    if (Math.abs(balance) < 0.005) return;
    lines.push({ code, name, type: typeRaw || section, balance: Math.round(balance * 100) / 100 });
  };

  if (cols && h !== -1) {
    for (const row of rows.slice(h + 1)) {
      const r = row ?? [];
      const heading = sectionOf(r);
      if (heading !== null) {
        section = heading;
        continue;
      }
      const code = cols.code !== undefined ? text(r[cols.code]) : "";
      const name = cols.name !== undefined && cols.name !== cols.code ? text(r[cols.name]) : "";
      const type = cols.type !== undefined ? text(r[cols.type]) : "";
      let balance: number | null;
      if (cols.debit !== undefined && cols.credit !== undefined) {
        const d = parseNumber(r[cols.debit]);
        const c = parseNumber(r[cols.credit]);
        if (d === null && c === null) {
          balance = cols.balance !== undefined ? parseNumber(r[cols.balance]) : null;
        } else {
          balance = Math.abs(d ?? 0) - Math.abs(c ?? 0);
        }
      } else {
        balance = parseNumber(r[cols.balance!]);
      }
      if (balance === null) continue;
      push(code, name, type, balance);
    }
  } else {
    // No header row: each row's text cells are the account, its numbers the
    // amounts — the last two as debit and credit, or one as a signed balance.
    for (const row of rows) {
      const r = [...(row ?? [])];
      while (r.length && text(r[r.length - 1]) === "") r.pop();
      const heading = sectionOf(r);
      if (heading !== null) {
        section = heading;
        continue;
      }
      // The account is the text before the amounts; a leading code-like cell
      // is its code. Empty cells among the amounts keep their place, so a
      // blank debit column is still read as one.
      let last = -1;
      r.forEach((c, i) => {
        const t = text(c);
        if (t && parseNumber(c) === null) last = i;
      });
      if (last === -1) continue;
      const head = r.slice(0, last + 1).map(text).filter(Boolean);
      const tail = r.slice(last + 1).map((c) => parseNumber(c));
      if (!tail.some((n) => n !== null)) continue;
      let code = "";
      if (head.length > 1 && CODE_LIKE.test(head[0])) code = head.shift()!;
      const balance =
        tail.length >= 2 ? Math.abs(tail[tail.length - 2] ?? 0) - Math.abs(tail[tail.length - 1] ?? 0) : tail[0]!;
      push(code, head.join(" "), "", balance);
    }
  }

  return lines.length ? { lines } : { lines, error: "empty" };
}

// ── Mapping ─────────────────────────────────────────────────────────────────

/** Account names, most specific first. Run on normalise(name). */
const NAME_RULES: [RegExp, Category][] = [
  [/accumulated (depreciation|amortisation|amortization)|acc dep|amortizacion acumulada|provision for depreciation|less depreciation/, "fixedAssets"],
  [/depreciation|amortisation|amortization|amortizacion|dotacion/, "depreciation"],
  [/(corporation|income) tax (payable|liabilit|provision|due|owed|creditor|control)|hacienda publica acreedora|h ?p acreedora/, "otherCurrentLiabilities"],
  [/corporation tax|impuesto sobre (beneficios|sociedades)|income tax expense|tax charge/, "tax"],
  [/employer s? (ni|national insurance|pension)|employers (ni|national insurance|pension)|seguridad social a cargo/, "overheads"],
  [/interest (received|income|earned|receivable)|ingresos (financieros|de participaciones|de valores)|intereses (percibidos|cobrados)|dividends? (received|income)|other income|other revenue|otros ingresos|subvencion|grant income|rental income|ingresos accesorios|ingresos por arrendamientos/, "otherIncome"],
  [/interest|intereses|gastos financieros|finance (cost|charge)/, "interest"],
  [/iva soportado|input vat|vat (receivable|refund|reclaim|recoverable)|hacienda publica deudora|h ?p deudora/, "otherCurrentAssets"],
  [/\bvat\b|\biva\b|\bpaye\b|national insurance|\bnic\b|hacienda|seguridad social|pension (creditor|liabilit|payable|control)|\birpf\b|retenciones/, "otherCurrentLiabilities"],
  [/opening stock|closing stock|stock (movement|adjustment)|change in (stock|inventor)|variacion de existencias/, "directCosts"],
  [/cost of (goods|sales)|\bcogs\b|purchases|materials|subcontract|direct (cost|labou?r|expense)|carriage in|freight in|compras|aprovisionamientos|consumo de|trabajos realizados por otras/, "directCosts"],
  [/bad debt/, "overheads"],
  [/bank charges|charges|fees? (paid|expense)|commission|comisiones|servicios bancarios/, "overheads"],
  [/overdraft|\bloans?\b|line of credit|credit line|credit card|borrowing|mortgage|hire purchase|finance lease|leasing|prestamo|deudas? (a largo|a corto|con entidades|con partes)|poliza de credito|credito bancario/, "loans"],
  [/debtor|receivable|clientes|deudores|doubtful/, "receivables"],
  [/creditor|payable|proveedores|acreedores/, "payables"],
  [/prepay|prepaid|accrued income|gastos anticipados|anticipos a proveedores/, "otherCurrentAssets"],
  [/accrual|deferred income|ingresos anticipados|wages control|net wages|salaries payable|remuneraciones pendientes/, "otherCurrentLiabilities"],
  [/\bbank\b|\bcash\b|current account|deposit account|savings|petty|paypal|stripe|\bcaja\b|\bbancos?\b|tesoreria/, "cash"],
  [/\bstock\b|inventor|existencias|mercaderias|work in progress|\bwip\b|raw materials|finished goods|materias primas|productos terminados/, "inventory"],
  [/share capital|capital social|ordinary shares|share premium|retained (earnings|profit)|profit and loss (reserve|account)|\breserves?\b|reservas|drawings|owner|capital introduced|funds introduced|dividends?|remanente|resultados? de ejercicios anteriores|resultado del ejercicio|\bequity\b/, "equity"],
  [/expense|\brent\b|\brates\b|wages|salar|payroll|pension|insurance|repairs?|maintenance|utilities|electric|\bgas\b|water|telephone|phone|internet|software (subscription|cost|expense)|subscription|advertising|marketing|travel|motor (expense|running)|fuel|entertain|professional|legal|accountan|audit|consult|postage|printing|stationery|office (cost|expense|suppl)|training|recruit|cleaning|licen[cs]e fee|\bhire\b|sundry|general|staff|director s? (remuneration|salary|fees)|delivery|sueldos|salarios|arrendamientos|alquiler|reparaciones|conservacion|servicios (profesionales|exteriores)|transportes|primas de seguros|publicidad|suministros|otros servicios|tributos|gastos/, "overheads"],
  [/equipment|machinery|vehicles?|furniture|fixtures|fittings|computers?|\bplant\b|property|\bland\b|buildings|leasehold|freehold|goodwill|intangible|patents?|trademarks?|inmovilizado|maquinaria|mobiliario|equipos para procesos|elementos de transporte|construcciones|terrenos|instalaciones|aplicaciones informaticas/, "fixedAssets"],
  [/sales|revenue|turnover|fees? (income|earned)|\bincome\b|ventas|ingresos|prestaciones de servicios|facturacion/, "revenue"],
];

/** Account types and section headings (Xero, QuickBooks, QuickFile, Spanish). */
const TYPE_RULES: [RegExp, Category][] = [
  [/accounts? receivable|debtors?/, "receivables"],
  [/accounts? payable|creditors?/, "payables"],
  [/other income|other revenue|otros ingresos/, "otherIncome"],
  [/direct cost|cost of (goods|sales)|aprovisionamientos/, "directCosts"],
  [/depreciation|amortizacion/, "depreciation"],
  [/\bbank\b|cash|tesoreria/, "cash"],
  [/fixed asset|non current asset|noncurrent asset|activo no corriente|inmovilizado/, "fixedAssets"],
  [/inventory|existencias/, "inventory"],
  [/credit card|line of credit/, "loans"],
  [/non current liabilit|noncurrent liabilit|long term liabilit|term liabilit|pasivo no corriente/, "loans"],
  [/current liabilit|pasivo corriente|\bliabilit|\bpasivo\b/, "otherCurrentLiabilities"],
  [/prepayment|current asset|activo corriente|\bassets?\b|\bactivo\b/, "otherCurrentAssets"],
  [/equity|patrimonio|capital/, "equity"],
  [/revenue|sales|\bincome\b|ingresos|ventas/, "revenue"],
  [/expense|overhead|gastos/, "overheads"],
];

const digits = (code: string) => code.replace(/[^0-9]/g, "");

/** UK nominal codes (Sage / QuickFile layout): 0–999 fixed assets, 1000s current
 *  assets, 2000s liabilities, 3000s capital, 4000s sales, 5000–6999 direct
 *  costs, 7000–9999 overheads. */
function ukCode(code: string): Category | null {
  const d = digits(code);
  if (d.length !== 4) return null;
  const n = Number(d);
  if (n < 1000) return "fixedAssets";
  if (n < 1100) return "inventory";
  if (n < 1200) return "receivables";
  if (n < 1300) return "cash";
  if (n < 2000) return "otherCurrentAssets";
  if (n < 2100) return "otherCurrentLiabilities";
  if (n < 2200) return "payables";
  if (n < 2300) return "otherCurrentLiabilities";
  if (n < 2400) return "loans";
  if (n < 3000) return "otherCurrentLiabilities";
  if (n < 4000) return "equity";
  if (n < 4900) return "revenue";
  if (n < 5000) return "otherIncome";
  if (n < 7000) return "directCosts";
  return "overheads";
}

/** Xero's default chart (UK): 090 bank, 200s revenue, 300s direct costs,
 *  400s overheads, 500 corporation tax, 600s current assets, 700s fixed
 *  assets, 800s current liabilities, 900s loans then equity. */
function xeroCode(code: string): Category | null {
  const d = digits(code);
  if (d.length !== 3) return null;
  const n = Number(d);
  if (n < 200) return "cash";
  if (n < 260) return "revenue";
  if (n < 300) return "otherIncome";
  if (n < 400) return "directCosts";
  if (n < 500) return "overheads";
  if (n < 600) return "tax";
  if (n < 610) return "otherCurrentAssets";
  if (n < 620) return "receivables";
  if (n === 630) return "inventory";
  if (n < 700) return "otherCurrentAssets";
  if (n < 800) return "fixedAssets";
  if (n === 800) return "payables";
  if (n < 900) return "otherCurrentLiabilities";
  if (n < 950) return "loans";
  return "equity";
}

/** Spanish Plan General Contable, by group and subgroup. */
function pgcCode(code: string): Category | null {
  const d = digits(code);
  if (d.length < 2) return null;
  const g2 = Number(d.slice(0, 2));
  const g3 = d.length >= 3 ? Number(d.slice(0, 3)) : null;
  switch (Math.floor(g2 / 10)) {
    case 1:
      if (g2 <= 13 || g2 === 19) return "equity";
      if (g2 === 14) return "otherCurrentLiabilities";
      return "loans";
    case 2:
      return "fixedAssets";
    case 3:
      return "inventory";
    case 4:
      if (g2 === 40 || g2 === 41) return "payables";
      if (g2 === 43 || g2 === 44 || g2 === 49) return "receivables";
      if (g2 === 46) return g3 === 465 || g3 === 466 ? "otherCurrentLiabilities" : "otherCurrentAssets";
      if (g2 === 47) return g3 !== null && g3 >= 474 ? "otherCurrentLiabilities" : "otherCurrentAssets";
      if (g2 === 48) return g3 === 485 ? "otherCurrentLiabilities" : "otherCurrentAssets";
      return "otherCurrentLiabilities";
    case 5:
      if (g2 === 57) return "cash";
      if (g2 <= 52) return "loans";
      if (g2 === 56) return "otherCurrentLiabilities";
      return "otherCurrentAssets";
    case 6:
      if (g2 === 60 || g2 === 61) return "directCosts";
      if (g2 === 63) return g3 === 630 ? "tax" : "overheads";
      if (g2 === 66) return "interest";
      if (g2 === 68) return "depreciation";
      return "overheads";
    case 7:
      if (g2 === 70) return "revenue";
      if (g2 === 71) return "directCosts";
      return "otherIncome";
    case 8:
    case 9:
      return "equity";
    default:
      return null;
  }
}

const CODE_RULES: Record<Exclude<ChartScheme, "names">, (code: string) => Category | null> = {
  uk: ukCode,
  xero: xeroCode,
  pgc: pgcCode,
};

const ruleFor = (rules: [RegExp, Category][], s: string): Category | null => {
  const n = normalise(s);
  if (!n) return null;
  for (const [re, cat] of rules) if (re.test(n)) return cat;
  return null;
};

export const nameCategory = (name: string) => ruleFor(NAME_RULES, name);

const SPANISH_WORDS = /\b(caja|bancos?|clientes|proveedores|ventas|compras|capital social|amortizacion|hacienda|sueldos|reservas|acreedores|deudores|mercaderias|existencias)\b/;

/** Which chart of accounts a file seems to use: Spanish names → PGC, mostly
 *  four-digit codes → UK, mostly three-digit → Xero, else names only. */
export function detectScheme(lines: TbLine[]): ChartScheme {
  if (!lines.length) return "names";
  const spanish = lines.filter((l) => SPANISH_WORDS.test(normalise(l.name))).length;
  if (spanish >= Math.max(2, lines.length * 0.15)) return "pgc";
  const lengths = lines.map((l) => digits(l.code).length).filter((n) => n > 0);
  if (lengths.length < lines.length * 0.6) return "names";
  const four = lengths.filter((n) => n === 4).length;
  const three = lengths.filter((n) => n === 3).length;
  if (four >= lengths.length * 0.6) return "uk";
  if (three >= lengths.length * 0.6) return "xero";
  return "names";
}

/** The broad class comes from the file's account type, else the code range,
 *  else its section heading; the account name then picks the exact category,
 *  but only within that class — a name never moves an overhead onto the
 *  balance sheet. With no class at all, the name alone decides. */
export function guessCategory(line: TbLine, scheme: ChartScheme): Category | null {
  const fromType = line.type ? ruleFor(TYPE_RULES, line.type) : null;
  const fromCode = scheme !== "names" && line.code ? CODE_RULES[scheme](line.code) : null;
  const base = fromCode ?? fromType;
  const byName = nameCategory(line.name);
  if (!base) return byName;
  // Generic words ("costs", "sales") don't overrule a specific class: delivery
  // costs coded as a direct cost stay a direct cost.
  if (byName && FAMILY[byName] === FAMILY[base] && !GENERIC.has(byName)) return byName;
  return base;
}

const GENERIC = new Set<Category>(["overheads", "revenue"]);

/** The key a visitor's own mapping is saved under, so next month's file maps itself. */
export const mappingKey = (l: Pick<TbLine, "code" | "name">) => `${normalise(l.code)}|${normalise(l.name)}`;

export interface MappedLine extends TbLine {
  category: Category | null;
  /** True when the visitor chose the category. */
  manual: boolean;
}

export function mapLines(lines: TbLine[], scheme: ChartScheme, overrides: Record<string, Category> = {}): MappedLine[] {
  return lines.map((l) => {
    const own = overrides[mappingKey(l)];
    return own ? { ...l, category: own, manual: true } : { ...l, category: guessCategory(l, scheme), manual: false };
  });
}

// ── The pack ────────────────────────────────────────────────────────────────

export interface PackOptions {
  /** Months the P&L covers, to annualise ratios. */
  months: number;
  /** Industry id from INDUSTRIES, for the indicative value. */
  industry?: string;
}

const ratio = (num: number, den: number) => (den > 0 ? num / den : null);

export function buildPack(lines: MappedLine[], opts: PackOptions) {
  const months = Math.min(Math.max(opts.months || 12, 1), 24);
  const s = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  let unmappedTotal = 0;
  let unmappedCount = 0;
  let tbDifference = 0;
  for (const l of lines) {
    tbDifference += l.balance;
    if (l.category) s[l.category] += l.balance;
    else {
      unmappedTotal += l.balance;
      unmappedCount++;
    }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;

  // Profit and loss (income is a credit, so its sign flips)
  const revenue = -s.revenue;
  const otherIncome = -s.otherIncome;
  const directCosts = s.directCosts;
  const overheads = s.overheads;
  const depreciation = s.depreciation;
  const interest = s.interest;
  const tax = s.tax;
  const grossProfit = revenue - directCosts;
  const ebitda = grossProfit - overheads;
  const operatingProfit = ebitda - depreciation;
  const profitBeforeTax = operatingProfit + otherIncome - interest;
  const netProfit = profitBeforeTax - tax;

  // Balance sheet (liabilities and equity are credits)
  const fixedAssets = s.fixedAssets;
  const inventory = s.inventory;
  const receivables = s.receivables;
  const otherCurrentAssets = s.otherCurrentAssets;
  const cash = s.cash;
  const currentAssets = inventory + receivables + otherCurrentAssets + cash;
  const totalAssets = fixedAssets + currentAssets;
  const payables = -s.payables;
  const otherCurrentLiabilities = -s.otherCurrentLiabilities;
  const loans = -s.loans;
  const currentLiabilities = payables + otherCurrentLiabilities;
  const totalLiabilities = currentLiabilities + loans;
  const equityBroughtForward = -s.equity;
  // In a trial balance the year's P&L hasn't been closed to reserves yet,
  // so this period's profit is added to equity here.
  const totalEquity = equityBroughtForward + netProfit;
  const netDebt = loans - cash;

  const year = 12 / months;
  const annualRevenue = revenue * year;
  const annualEbitda = ebitda * year;
  const annualNetProfit = netProfit * year;
  const annualCosts = (directCosts + overheads) * year;

  const ratios = {
    grossMargin: ratio(grossProfit, revenue),
    ebitdaMargin: ratio(ebitda, revenue),
    netMargin: ratio(netProfit, revenue),
    currentRatio: ratio(currentAssets, currentLiabilities),
    quickRatio: ratio(cash + receivables, currentLiabilities),
    debtToEquity: ratio(loans, totalEquity),
    netDebtToEbitda: annualEbitda > 0 ? netDebt / annualEbitda : null,
    interestCover: ratio(operatingProfit, interest),
    returnOnEquity: ratio(annualNetProfit, totalEquity),
    debtorDays: annualRevenue > 0 ? (receivables / annualRevenue) * 365 : null,
    creditorDays: annualCosts > 0 ? (payables / annualCosts) * 365 : null,
    stockDays: directCosts > 0 ? (inventory / (directCosts * year)) * 365 : null,
  };

  // Break-even: direct costs move with sales, everything else is fixed.
  // breakEven() works in units; one unit of £1 of sales makes it work in money.
  const fixedCosts = overheads + depreciation + interest;
  const variableShare = revenue > 0 ? directCosts / revenue : 0;
  const be = revenue > 0 ? breakEven(fixedCosts, 1, variableShare, revenue) : null;
  const breakEvenResult =
    be && be.bepRevenue !== null
      ? { fixedCosts, contributionMargin: be.cmRatio, revenue: be.bepRevenue, marginOfSafety: be.mosPct === null ? null : be.mosPct / 100 }
      : null;

  // Runway: a loss once depreciation (not cash) is added back, against cash.
  const monthlyBurn = -(netProfit + depreciation) / months;
  const runway =
    monthlyBurn > 0
      ? { monthlyBurn, months: cash > 0 ? startupValuation({ cash, annualBurn: monthlyBurn * 12 }).runwayMonths : 0 }
      : null;

  // Indicative value from the industry's multiples (no DCF: a trial balance
  // doesn't show free cash flow).
  const industry = INDUSTRIES.find((i) => i.id === opts.industry);
  let value: null | { industry: string; evEbitda: number | null; evSales: number | null; pe: number | null; average: number | null; low: number | null; high: number | null } = null;
  if (industry && annualRevenue > 0) {
    const v = valuation({
      revenue: annualRevenue,
      ebitda: annualEbitda,
      netIncome: annualNetProfit,
      fcf: 0,
      growthRatePct: 0,
      discountRatePct: industry.costOfCapital,
      terminalGrowthPct: 0,
      ebitdaMultiple: industry.ebitda,
      evSalesMultiple: industry.evSales,
      peRatio: industry.pe,
      netDebt,
    });
    const methods = [v.equity.evEbitda, v.equity.evSales, v.equity.pe].filter((x): x is number => x !== null);
    value = {
      industry: industry.id,
      evEbitda: v.equity.evEbitda,
      evSales: v.equity.evSales,
      pe: v.equity.pe,
      average: methods.length ? Math.round(methods.reduce((a, b) => a + b, 0) / methods.length) : null,
      low: methods.length ? Math.min(...methods) : null,
      high: methods.length ? Math.max(...methods) : null,
    };
  }

  return {
    months,
    check: {
      accounts: lines.length,
      tbDifference: r2(tbDifference),
      balances: Math.abs(tbDifference) < 0.01,
      unmappedCount,
      unmappedTotal: r2(unmappedTotal),
      mappedShare: lines.length ? (lines.length - unmappedCount) / lines.length : 0,
    },
    pl: { revenue, directCosts, grossProfit, overheads, ebitda, depreciation, operatingProfit, otherIncome, interest, profitBeforeTax, tax, netProfit },
    bs: {
      fixedAssets, inventory, receivables, otherCurrentAssets, cash, currentAssets, totalAssets,
      payables, otherCurrentLiabilities, currentLiabilities, loans, totalLiabilities,
      equityBroughtForward, profitForPeriod: netProfit, totalEquity,
      // Assets − (liabilities + equity): the trial balance's own difference
      // plus anything still unmapped.
      difference: r2(totalAssets - totalLiabilities - totalEquity),
      netDebt,
    },
    ratios,
    breakEven: breakEvenResult,
    runway,
    value,
  };
}

export type Pack = ReturnType<typeof buildPack>;

// ── Sample ──────────────────────────────────────────────────────────────────

/** A coffee roaster's year: Sage/QuickFile nominal codes in English, the
 *  Spanish PGC in Spanish. Same business and figures; it balances to zero. */
export function sampleTrialBalance(lang: "en" | "es"): Cell[][] {
  if (lang === "es") {
    return [
      ["Cuenta", "Descripción", "Saldo deudor", "Saldo acreedor"],
      ["100", "Capital social", "", 1000],
      ["113", "Reservas voluntarias", "", 98900],
      ["170", "Deudas a largo plazo con entidades de crédito", "", 45000],
      ["213", "Maquinaria (tostadora)", 120000, ""],
      ["2813", "Amortización acumulada de maquinaria", "", 38000],
      ["218", "Elementos de transporte", 30000, ""],
      ["2818", "Amortización acumulada de elementos de transporte", "", 12000],
      ["300", "Mercaderías", 28000, ""],
      ["400", "Proveedores", "", 31000],
      ["410", "Acreedores por prestaciones de servicios", "", 7500],
      ["430", "Clientes", 64000, ""],
      ["4752", "H.P. acreedora por impuesto sobre sociedades", "", 24025],
      ["476", "Organismos de la Seguridad Social, acreedores", "", 6500],
      ["477", "H.P. IVA repercutido", "", 18000],
      ["480", "Gastos anticipados", 6000, ""],
      ["5720", "Bancos c/c", 86000, ""],
      ["5721", "Bancos, cuenta de ahorro", 20000, ""],
      ["600", "Compras de café verde", 210000, ""],
      ["602", "Compras de embalajes", 24000, ""],
      ["607", "Trabajos realizados por otras empresas (reparto)", 18000, ""],
      ["621", "Arrendamientos y cánones", 36000, ""],
      ["623", "Servicios de profesionales independientes", 6000, ""],
      ["626", "Servicios bancarios y similares", 1800, ""],
      ["627", "Publicidad, propaganda y relaciones públicas", 12000, ""],
      ["628", "Suministros", 9000, ""],
      ["629", "Otros servicios (oficina)", 4800, ""],
      ["630", "Impuesto sobre beneficios", 24025, ""],
      ["640", "Sueldos y salarios", 150000, ""],
      ["642", "Seguridad Social a cargo de la empresa", 15000, ""],
      ["662", "Intereses de deudas", 4500, ""],
      ["681", "Amortización del inmovilizado material", 14000, ""],
      ["700", "Ventas a cafeterías", "", 420000],
      ["7001", "Ventas tienda online", "", 180000],
      ["769", "Otros ingresos financieros", "", 1200],
      ["", "Totales", 883125, 883125],
    ];
  }
  return [
    ["N/C", "Name", "Debit", "Credit"],
    ["0030", "Roasting equipment", 120000, ""],
    ["0031", "Roasting equipment depreciation", "", 38000],
    ["0050", "Motor vehicles", 30000, ""],
    ["0051", "Motor vehicles depreciation", "", 12000],
    ["1001", "Stock", 28000, ""],
    ["1100", "Trade debtors", 64000, ""],
    ["1103", "Prepayments", 6000, ""],
    ["1200", "Bank current account", 86000, ""],
    ["1210", "Bank deposit account", 20000, ""],
    ["2100", "Trade creditors", "", 31000],
    ["2109", "Accruals", "", 7500],
    ["2200", "Corporation tax payable", "", 24025],
    ["2202", "VAT liability", "", 18000],
    ["2210", "PAYE and NI", "", 6500],
    ["2300", "Bank loan", "", 45000],
    ["3000", "Ordinary shares", "", 1000],
    ["3200", "Profit and loss account", "", 98900],
    ["4000", "Sales - wholesale", "", 420000],
    ["4010", "Sales - online shop", "", 180000],
    ["4900", "Bank interest received", "", 1200],
    ["5000", "Purchases - green coffee", 210000, ""],
    ["5010", "Packaging", 24000, ""],
    ["6000", "Delivery costs", 18000, ""],
    ["7000", "Gross wages", 150000, ""],
    ["7006", "Employer's NI", 15000, ""],
    ["7100", "Rent", 36000, ""],
    ["7200", "Electricity and gas", 9000, ""],
    ["7500", "Office costs", 4800, ""],
    ["7600", "Accountancy fees", 6000, ""],
    ["7700", "Advertising and marketing", 12000, ""],
    ["7900", "Bank charges", 1800, ""],
    ["7903", "Loan interest", 4500, ""],
    ["8000", "Depreciation", 14000, ""],
    ["9000", "Corporation tax", 24025, ""],
    ["", "Totals", 883125, 883125],
  ];
}

/** Rows as CSV text (comma-separated, quoted where needed). */
export function toCsv(rows: Cell[][]): string {
  const q = (c: Cell) => {
    const s = text(c);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(q).join(",")).join("\n");
}
