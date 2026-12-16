import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import BlogArticleShell from "@/components/BlogArticleShell";

const BASE = "https://www.financeplots.com";
const PATH = "/blog/how-to-read-company-ratios";
const IMAGE = `${BASE}/og-image.png`;
const PUBLISHED = "2026-12-16";

// Everything on this page exists in English and Spanish, metadata included.
const COPY = {
  en: {
    url: `${BASE}${PATH}`,
    title: "How to Read a Company's Ratios: Apple, One Number at a Time",
    description:
      "A beginner's walk through the fourteen ratios on a company page — valuation, profitability, debt and growth — using Apple's published figures: what each one divides, what “higher than 80% of the S&P 500” means, why an ROE above 100% isn't a typo, and five habits for reading any company.",
  },
  es: {
    url: `${BASE}/es${PATH}`,
    title: "Cómo leer los ratios de una empresa: Apple, cifra a cifra",
    description:
      "Un recorrido para principiantes por los catorce ratios de una ficha de empresa —valoración, rentabilidad, deuda y crecimiento— con las cifras publicadas de Apple: qué divide cada uno, qué significa «más alto que el 80% del S&P 500», por qué un ROE por encima del 100% no es una errata y cinco hábitos para leer cualquier empresa.",
  },
};

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const es = locale === "es";
  const c = es ? COPY.es : COPY.en;
  return {
    title: c.title, // the layout's template adds " | FinancePlots"
    description: c.description,
    alternates: { canonical: c.url, languages: { en: COPY.en.url, es: COPY.es.url } },
    openGraph: { title: c.title, description: c.description, url: c.url, siteName: "FinancePlots", type: "article", locale: es ? "es_ES" : "en_GB", images: [{ url: IMAGE, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title: c.title, description: c.description, images: [IMAGE] },
  };
}

// FinancePlots' weekly screener snapshot of 15 Dec 2026 (the same figures as
// the MCP's company_profile and the company page). `pos` is the share of the
// S&P 500 with a lower figure: a position, never a grade (UK MAR, CLAUDE.md).
type Ratio = { en: string; es: string; value: number; unit: "x" | "%"; pos: number; glossary?: string };
const GROUPS: { en: string; es: string; ratios: Ratio[] }[] = [
  {
    en: "Valuation", es: "Valoración",
    ratios: [
      { en: "P/E", es: "PER", value: 37.05, unit: "x", pos: 81.7, glossary: "pe-ratio" },
      { en: "Price / book", es: "Precio / valor contable", value: 43.13, unit: "x", pos: 98.3 },
      { en: "EV / EBIT", es: "EV / EBIT", value: 30.82, unit: "x", pos: 77.6, glossary: "ebit" },
      { en: "Free cash flow yield", es: "Rentabilidad por flujo de caja libre", value: 2.19, unit: "%", pos: 26.8, glossary: "free-cash-flow" },
    ],
  },
  {
    en: "Profitability", es: "Rentabilidad",
    ratios: [
      { en: "Return on equity (ROE)", es: "Rentabilidad sobre fondos propios (ROE)", value: 142.26, unit: "%", pos: 97.8, glossary: "roe" },
      { en: "Return on assets (ROA)", es: "Rentabilidad sobre activos (ROA)", value: 25.87, unit: "%", pos: 97.7, glossary: "roa" },
      { en: "Return on invested capital (ROIC)", es: "Rentabilidad sobre capital invertido (ROIC)", value: 68.26, unit: "%", pos: 98.2 },
      { en: "Operating margin", es: "Margen operativo", value: 33.01, unit: "%", pos: 81.5 },
    ],
  },
  {
    en: "Debt", es: "Deuda",
    ratios: [
      { en: "Debt / equity", es: "Deuda / fondos propios", value: 84.3, unit: "%", pos: 57.0, glossary: "debt-to-equity" },
      { en: "Net debt / EBITDA", es: "Deuda neta / EBITDA", value: 0.22, unit: "x", pos: 19.4, glossary: "ebitda" },
      { en: "Interest cover", es: "Cobertura de intereses", value: 40.19, unit: "x", pos: 88.8 },
    ],
  },
  {
    en: "Growth", es: "Crecimiento",
    ratios: [
      { en: "Revenue growth", es: "Crecimiento de ingresos", value: 20.67, unit: "%", pos: 71.7 },
      { en: "Earnings growth", es: "Crecimiento del beneficio", value: 30.98, unit: "%", pos: 67.0 },
    ],
  },
];

// Apple's 10-K filings via SEC EDGAR, fiscal years ending late September, $bn.
const HISTORY = [
  { year: 2017, revenue: 229.2, profit: 48.4 },
  { year: 2018, revenue: 265.6, profit: 59.5 },
  { year: 2019, revenue: 260.2, profit: 55.3 },
  { year: 2020, revenue: 274.5, profit: 57.4 },
  { year: 2021, revenue: 365.8, profit: 94.7 },
  { year: 2022, revenue: 394.3, profit: 99.8 },
  { year: 2023, revenue: 383.3, profit: 97.0 },
  { year: 2024, revenue: 391.0, profit: 93.7 },
  { year: 2025, revenue: 416.2, profit: 112.0 },
  { year: 2026, revenue: 478.8, profit: 132.2 },
];

function Position({ pos, es }: { pos: number; es: boolean }) {
  const p = Math.round(pos);
  const label = es ? `más alto que el ${p}% del S&P 500` : `higher than ${p}% of the S&P 500`;
  return (
    <div>
      <div className="relative h-2 rounded-full bg-gray-800" role="img" aria-label={label}>
        <div className="absolute inset-y-0 left-1/2 w-px bg-gray-700" />
        <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3.5 w-3.5 rounded-full bg-blue-400 ring-2 ring-[#0d1426]" style={{ left: `${p}%` }} />
      </div>
      <div className="flex justify-between text-[11px] text-gray-500 mt-1">
        <span>{es ? "el más bajo" : "lowest"}</span>
        <span className="text-gray-400">{label}</span>
        <span>{es ? "el más alto" : "highest"}</span>
      </div>
    </div>
  );
}

function RatioCard({ group, es, num }: { group: (typeof GROUPS)[number]; es: boolean; num: (v: number) => string }) {
  return (
    <div className="not-prose bg-[#0d1426] border border-gray-800 rounded-xl p-5 my-6">
      <p className="text-xs font-semibold text-blue-400 uppercase tracking-wider mb-4">{es ? group.es : group.en}</p>
      <div className="space-y-5">
        {group.ratios.map((r) => (
          <div key={r.en}>
            <div className="flex items-baseline justify-between mb-1.5">
              {r.glossary ? (
                <Link href={`/glossary#${r.glossary}`} className="text-sm text-gray-200 hover:text-blue-300 underline decoration-gray-700 underline-offset-4">
                  {es ? r.es : r.en}
                </Link>
              ) : (
                <span className="text-sm text-gray-200">{es ? r.es : r.en}</span>
              )}
              <span className="text-lg font-semibold text-white tabular-nums">
                {num(r.value)}
                {r.unit === "x" ? "×" : "%"}
              </span>
            </div>
            <Position pos={r.pos} es={es} />
          </div>
        ))}
      </div>
    </div>
  );
}

function HistoryChart({ es }: { es: boolean }) {
  const W = 640, H = 260, left = 44, bottom = 28, top = 12;
  const max = 500;
  const y = (v: number) => top + (H - top - bottom) * (1 - v / max);
  const slot = (W - left) / HISTORY.length;
  const bw = slot * 0.32;
  return (
    <div className="not-prose bg-[#0d1426] border border-gray-800 rounded-xl p-5 my-6">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img"
        aria-label={es ? "Ingresos y beneficio neto de Apple, ejercicios 2017 a 2026, en miles de millones de dólares" : "Apple's revenue and net profit, fiscal 2017 to 2026, in billions of dollars"}>
        {[0, 100, 200, 300, 400, 500].map((v) => (
          <g key={v}>
            <line x1={left} x2={W} y1={y(v)} y2={y(v)} stroke="#1f2937" />
            <text x={left - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#6b7280">{v}</text>
          </g>
        ))}
        {HISTORY.map((h, i) => {
          const x = left + i * slot + slot / 2;
          return (
            <g key={h.year}>
              <rect x={x - bw - 1} y={y(h.revenue)} width={bw} height={y(0) - y(h.revenue)} rx="2" fill="#60a5fa" />
              <rect x={x + 1} y={y(h.profit)} width={bw} height={y(0) - y(h.profit)} rx="2" fill="#f59e0b" />
              <text x={x} y={H - 8} textAnchor="middle" fontSize="11" fill="#9ca3af">{`’${String(h.year).slice(2)}`}</text>
            </g>
          );
        })}
      </svg>
      <div className="flex gap-5 text-xs text-gray-400 mt-2">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#60a5fa]" />{es ? "Ingresos" : "Revenue"}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#f59e0b]" />{es ? "Beneficio neto" : "Net profit"}</span>
        <span className="ml-auto">{es ? "miles de millones de $" : "$ billions"}</span>
      </div>
      <p className="text-xs text-gray-500 mt-2">
        {es ? "Fuente: informes anuales 10-K de Apple vía SEC EDGAR. Ejercicios cerrados a finales de septiembre." : "Source: Apple's 10-K annual reports via SEC EDGAR. Fiscal years ending late September."}
      </p>
    </div>
  );
}

export default async function HowToReadCompanyRatios({ params }: Props) {
  const { locale } = await params;
  const es = locale === "es";
  const c = es ? COPY.es : COPY.en;
  const num = (v: number, d = 2) => v.toLocaleString(es ? "es-ES" : "en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
  const h2 = "text-2xl font-bold text-white mt-10";
  const lesson = "not-prose border-l-2 border-blue-500 pl-4 text-sm text-blue-200";

  return (
    <main className="min-h-screen bg-[#0a0f1e] text-white pt-28 pb-20 px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            headline: c.title,
            description: c.description,
            url: c.url,
            inLanguage: es ? "es" : "en",
            datePublished: PUBLISHED,
            image: IMAGE,
            author: { "@type": "Person", name: "Javier Audibert" },
            publisher: { "@type": "Organization", name: "FinancePlots", logo: { "@type": "ImageObject", url: `${BASE}/logo-sm.png` } },
            mainEntityOfPage: { "@type": "WebPage", "@id": c.url },
          }),
        }}
      />
      <BlogArticleShell>
        <Link href="/blog" className="text-blue-400 text-sm hover:text-blue-300 transition mb-8 inline-block">
          {es ? "← Volver al Blog" : "← Back to Blog"}
        </Link>

        <span className="block text-xs font-semibold text-blue-400 uppercase tracking-wider">{es ? "Guía" : "Guide"}</span>
        <h1 className="text-4xl font-bold mt-2 mb-3 leading-tight">{c.title}</h1>
        <p className="text-gray-400 text-sm mb-10">
          {es ? "Diciembre 2026 · 6 min de lectura · Por Javier Audibert" : "December 2026 · 6 min read · By Javier Audibert"}
        </p>

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {es
              ? "Una ficha de empresa te lanza catorce cifras a la vez: PER, ROE, EV/EBIT, deuda neta sobre EBITDA… Si estás empezando, es fácil mirarlas todas y no sacar nada. El truco es que ninguna cifra dice gran cosa sola. Para leer un ratio necesitas dos cosas: saber qué divide entre qué, y saber con qué compararlo."
              : "A company page throws fourteen numbers at you at once: P/E, ROE, EV/EBIT, net debt to EBITDA… When you're starting out, it's easy to look at all of them and take away nothing. The trick is that no number says much on its own. To read a ratio you need two things: what it divides by what, and what to compare it with."}
          </p>
          <p>
            {es
              ? "Vamos a hacerlo con Apple, porque casi todo el mundo conoce sus productos y eso ayuda a conectar las cifras con un negocio real. Los ratios son la foto semanal de FinancePlots del 15 de diciembre de 2026; el histórico, los informes anuales que Apple presenta ante la SEC. No es una opinión sobre la acción: es un ejercicio de lectura."
              : "We'll do it with Apple, because almost everyone knows its products, which helps connect the figures to a real business. The ratios are FinancePlots' weekly snapshot of 15 December 2026; the history is the annual reports Apple files with the SEC. This isn't a view on the share: it's a reading exercise."}
          </p>

          <h2 className={h2}>{es ? "Primero, la regla de la barra" : "First, the rule of the bar"}</h2>
          <p>
            {es
              ? "Junto a cada cifra verás una barra. El punto dice qué parte de las empresas del S&P 500 tiene una cifra más baja. «Más alto que el 82%» significa que Apple está por encima de 82 de cada 100 empresas del índice en esa medida. Más a la derecha es más alto, nunca mejor: un PER alto o mucha deuda son una posición, no una nota. Si un ratio es bueno o malo depende del negocio y de la pregunta que te estés haciendo."
              : "Next to each figure you'll see a bar. The dot says what share of S&P 500 companies have a lower figure. “Higher than 82%” means Apple sits above 82 out of every 100 companies in the index on that measure. Further right is higher, never better: a high P/E or a lot of debt is a position, not a mark. Whether a ratio is good or bad depends on the business and on the question you're asking."}
          </p>

          <h2 className={h2}>{es ? "Valoración: lo que se paga por la empresa" : "Valuation: what the market pays for the company"}</h2>
        </div>

        <RatioCard group={GROUPS[0]} es={es} num={num} />

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {es
              ? "El PER divide el precio de la acción entre el beneficio por acción. Un PER de 37 quiere decir que, si el beneficio se quedara igual, harían falta 37 años de beneficio para sumar lo que cuesta hoy la empresa en bolsa. El precio sobre valor contable compara ese mismo valor en bolsa con los fondos propios del balance (activos menos deudas). El EV/EBIT hace algo parecido al PER, pero mira la empresa entera, acciones más deuda neta, frente al beneficio operativo."
              : "P/E divides the share price by earnings per share. A P/E of 37 means that, if profit stayed where it is, it would take 37 years of profit to add up to what the company is worth on the stock market today. Price to book compares that same market value with the equity on the balance sheet (assets minus debts). EV/EBIT does something like the P/E, but looks at the whole company — shares plus net debt — against operating profit."}
          </p>
          <p>
            {es
              ? "Fíjate en la última fila. La rentabilidad por flujo de caja libre es la caja que genera el negocio en un año dividida entre su valor en bolsa: es un PER puesto del revés. Por eso su punto está a la izquierda mientras los demás están a la derecha. No se contradicen: cuentan la misma historia desde lados opuestos."
              : "Look at the last row. Free cash flow yield is the cash the business generates in a year divided by its market value: it's a P/E turned upside down. That's why its dot sits on the left while the others sit on the right. They don't contradict each other: they tell the same story from opposite sides."}
          </p>
          <p className={lesson}>
            {es ? "Lección 1: antes de leer un ratio, mira si el precio está arriba o abajo de la fracción." : "Lesson 1: before you read a ratio, check whether the price is on top of the fraction or underneath."}
          </p>

          <h2 className={h2}>{es ? "Rentabilidad: cuánto saca de lo que tiene" : "Profitability: how much it earns on what it has"}</h2>
        </div>

        <RatioCard group={GROUPS[1]} es={es} num={num} />

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {es
              ? "Los cuatro dividen un beneficio entre algo distinto. El ROE, entre los fondos propios. El ROA, entre todos los activos. El ROIC, entre el capital invertido en el negocio, venga de deuda o de los accionistas. El margen operativo, entre las ventas: de cada dólar vendido, Apple se queda 33 céntimos después de pagar sus costes operativos."
              : "All four divide a profit by something different. ROE divides by shareholders' equity. ROA, by all the assets. ROIC, by the capital invested in the business, whether it came from debt or from shareholders. Operating margin, by sales: of every dollar Apple sells, it keeps 33 cents after paying its operating costs."}
          </p>
          <p>
            {es
              ? "Un ROE del 142% parece una errata. No lo es. Si el beneficio es de 132.000 millones y los fondos propios son más pequeños que eso, el ROE pasa del 100%. Apple lleva una década gastando cientos de miles de millones en recomprar sus propias acciones, y cada recompra reduce los fondos propios del balance. Ese mismo denominador pequeño es el que dispara el precio sobre valor contable a 43 veces. Por eso, cuando los fondos propios son muy pequeños, el ROIC y el ROCE suelen contar mejor cuánto rinde el negocio (lo explicamos en "
              : "An ROE of 142% looks like a typo. It isn't. If profit is $132 billion and equity is smaller than that, ROE goes past 100%. Apple has spent a decade putting hundreds of billions of dollars into buying back its own shares, and every buyback shrinks the equity on the balance sheet. That same small denominator is what pushes price to book to 43 times. Which is why, when equity is very small, ROIC and ROCE usually say more about how much the business earns (we explain it in "}
            <Link href="/blog/roce-margin-turnover" className="text-blue-400 hover:text-blue-300">
              {es ? "¿Ferrari o Costco?" : "Ferrari or Costco?"}
            </Link>
            {")."}
          </p>
          <p className={lesson}>
            {es ? "Lección 2: los ratios se hablan entre sí. Una cifra rara suele explicarse con otra de la misma ficha." : "Lesson 2: ratios talk to each other. An odd number is usually explained by another one on the same page."}
          </p>

          <h2 className={h2}>{es ? "Deuda: la misma deuda, tres reglas de medir" : "Debt: the same debt, three rulers"}</h2>
        </div>

        <RatioCard group={GROUPS[2]} es={es} num={num} />

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {es
              ? "Aquí los tres puntos caen en sitios distintos, y es lo interesante. Deuda sobre fondos propios compara la deuda con ese patrimonio pequeño del que hablábamos, así que sale en la zona media del índice. Deuda neta sobre EBITDA resta primero la caja y luego divide entre lo que genera el negocio: la deuda neta de Apple equivale a algo menos de un cuarto de año de EBITDA, y eso la deja en la zona baja. La cobertura de intereses dice cuántas veces paga el beneficio operativo los intereses del año: 40."
              : "Here the three dots land in different places, and that's the interesting part. Debt to equity compares debt with that small equity we just met, so it comes out in the middle of the index. Net debt to EBITDA first takes away the cash, then divides by what the business generates: Apple's net debt is a little under a quarter of a year's EBITDA, which puts it near the low end. Interest cover says how many times operating profit pays the year's interest: 40."}
          </p>
          <p className={lesson}>
            {es ? "Lección 3: «¿mucha deuda?» no tiene una respuesta. Depende de contra qué la midas." : "Lesson 3: “a lot of debt?” has no single answer. It depends on what you measure it against."}
          </p>

          <h2 className={h2}>{es ? "Crecimiento: sabe cómo se calcula" : "Growth: know how it's calculated"}</h2>
        </div>

        <RatioCard group={GROUPS[3]} es={es} num={num} />

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {es
              ? "Si abres el informe anual de Apple, verás que los ingresos subieron un 15,1% en su último ejercicio y el beneficio neto un 18,0%. ¿Por qué la ficha dice 20,67% y 30,98%? Porque estas cifras no son interanuales: comparan el último año con la media de los años anteriores. Las dos son correctas; responden a preguntas distintas. Una dice cuánto creció el último año; la otra, cuánto está el último año por encima de lo que era normal."
              : "Open Apple's annual report and you'll see revenue rose 15.1% in its latest fiscal year and net profit 18.0%. So why does the page say 20.67% and 30.98%? Because these figures aren't year-on-year: they compare the latest year with the average of the years before. Both are right; they answer different questions. One says how much the last year grew; the other, how far the last year sits above what used to be normal."}
          </p>
          <p className={lesson}>
            {es ? "Lección 4: dos cifras de «crecimiento» pueden no coincidir sin que ninguna esté mal. Busca siempre la definición." : "Lesson 4: two “growth” figures can disagree without either being wrong. Always look for the definition."}
          </p>

          <h2 className={h2}>{es ? "Diez años en un gráfico" : "Ten years in one chart"}</h2>
          <p>
            {es
              ? "Los ratios son una foto; el histórico es la película. En diez ejercicios los ingresos de Apple pasaron de 229.000 a 479.000 millones de dólares y el beneficio neto de 48.000 a 132.000 millones. Como el beneficio creció más rápido que las ventas, el margen neto pasó de alrededor del 21% al 27,6%. Y no fue en línea recta: los ingresos bajaron en 2019 y en 2023."
              : "Ratios are a photo; the history is the film. Over ten fiscal years Apple's revenue went from $229 billion to $479 billion and net profit from $48 billion to $132 billion. Because profit grew faster than sales, the net margin went from about 21% to 27.6%. And it wasn't a straight line: revenue fell in 2019 and in 2023."}
          </p>
        </div>

        <HistoryChart es={es} />

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {es
              ? "Hay un detalle que solo aparece si miras la caja. En 2025 el flujo de caja operativo (111.500 millones) quedó ligeramente por debajo del beneficio neto (112.000 millones), algo que no pasa en ningún otro año de la serie. El beneficio es una cifra contable; la caja es lo que entra en el banco. Cuando se separan, merece la pena preguntar por qué."
              : "There's one detail that only shows up if you look at the cash. In 2025 operating cash flow ($111.5 billion) came in slightly below net profit ($112.0 billion), which happens in no other year of the series. Profit is an accounting figure; cash is what reaches the bank. When the two drift apart, it's worth asking why."}
          </p>

          <h2 className={h2}>{es ? "Cinco hábitos para leer cualquier empresa" : "Five habits for reading any company"}</h2>
          <ol className="list-decimal pl-6 space-y-2">
            <li>{es ? "Antes de la cifra, la fracción: qué se divide entre qué, y si el precio está arriba o abajo." : "Before the number, the fraction: what's divided by what, and whether price is on top or underneath."}</li>
            <li>{es ? "Compara con un grupo. Una cifra sin referencia no dice nada; la barra te da la referencia." : "Compare with a group. A number with no reference says nothing; the bar gives you the reference."}</li>
            <li>{es ? "Lee los ratios por parejas. Una cifra extraña suele tener su explicación en otra." : "Read ratios in pairs. A strange number usually has its explanation in another."}</li>
            <li>{es ? "Busca la definición. Crecimiento, margen o deuda se pueden calcular de varias formas." : "Look for the definition. Growth, margin or debt can each be calculated several ways."}</li>
            <li>{es ? "Mira varios años. Una foto puede engañar; diez años rara vez." : "Look at several years. One photo can mislead; ten years rarely do."}</li>
          </ol>
          <p>
            {es
              ? "Y una más: termina con preguntas, no con veredictos. «¿Por qué bajó la caja en 2025?» o «¿qué parte del margen viene de los servicios?» te llevan más lejos que «¿está cara?»."
              : "And one more: finish with questions, not verdicts. “Why did cash dip in 2025?” or “how much of the margin comes from services?” will take you further than “is it expensive?”."}
          </p>
          <p className="text-xs text-gray-500">
            {es ? "Cómo se hizo: las cifras de este artículo las reunió un agente de IA que trabaja con las " : "How this was made: the figures in this article were gathered by an AI agent working with the "}
            <Link href="/mcp" className="text-blue-400 hover:text-blue-300">{es ? "herramientas MCP de FinancePlots" : "FinancePlots MCP tools"}</Link>
            {es ? ", y las comprobé una a una contra la fuente." : ", and I checked each one against the source."}
          </p>
        </div>

        <div className="mt-14 bg-[#0d1426] border border-blue-700/40 rounded-xl p-8 text-center">
          <h3 className="text-xl font-bold mb-2">{es ? "Practica con cualquier empresa" : "Practise on any company"}</h3>
          <p className="text-gray-400 text-sm mb-6">
            {es
              ? "Escribe el nombre de cualquier empresa del S&P 500, el Nasdaq-100, el FTSE 100 o el IBEX 35 y verás estos mismos catorce ratios, con sus barras y diez años de historia. Gratis, sin registro."
              : "Type the name of any company in the S&P 500, Nasdaq-100, FTSE 100 or IBEX 35 and you'll see these same fourteen ratios, with their bars and ten years of history. Free, no signup."}
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <Link href="/tools/stocks" className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-3 rounded-lg transition inline-block">
              {es ? "Buscar una empresa" : "Look up a company"}
            </Link>
            <Link href="/glossary" className="border border-gray-600 hover:border-blue-500 text-gray-200 font-semibold px-6 py-3 rounded-lg transition inline-block">
              {es ? "Glosario" : "Glossary"}
            </Link>
          </div>
        </div>

        <p className="text-gray-600 text-xs mt-8 text-center">
          {es
            ? "Este artículo es educativo. Apple se usa como ejemplo para explicar ratios con sus cifras publicadas; no es una recomendación de compra o venta de ningún valor ni asesoramiento financiero. Los ratios cambian cada semana con el precio."
            : "This article is educational. Apple is used as an example to explain ratios with its published figures; it is not a recommendation to buy or sell any security, nor financial advice. The ratios change every week with the share price."}
        </p>
      </BlogArticleShell>
    </main>
  );
}
