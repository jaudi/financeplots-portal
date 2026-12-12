import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import BlogArticleShell from "@/components/BlogArticleShell";

const BASE = "https://www.financeplots.com";
const PATH = "/blog/peter-lynch-invest-in-what-you-know";
const IMAGE = `${BASE}/og-image.png`;

// Everything on this page exists in English and Spanish, metadata included.
const COPY = {
  en: {
    url: `${BASE}${PATH}`,
    title: "Peter Lynch's Playbook, and What British Venture Capital Gets Wrong",
    description:
      "What Peter Lynch actually taught: the amateur's edge, six kinds of company and what to expect from each, the two-minute story, the PEG ratio and its blind spot, tenbaggers and patience — and why too many UK investors judge young, market-creating companies on margins and fund them too thinly to win, compared with the US.",
  },
  es: {
    url: `${BASE}/es${PATH}`,
    title: "El método de Peter Lynch, y lo que el capital riesgo británico hace mal",
    description:
      "Lo que de verdad enseñó Peter Lynch: la ventaja del inversor aficionado, seis tipos de empresa y qué esperar de cada uno, la historia de dos minutos, el ratio PEG y su punto ciego, los tenbaggers y la paciencia — y por qué demasiados inversores británicos juzgan a empresas jóvenes que crean mercado por sus márgenes y las financian demasiado poco para ganar, comparado con EE. UU.",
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

// No listed company is named on this page (UK MAR, as in the Howard Marks post):
// Lynch's own examples are described by what they sold, and the PEG example uses
// invented companies A and B.

/** Years for earnings to grow tenfold at a steady rate: ln(10) / ln(1 + g). */
const TENBAGGER_RATES = [10, 15, 20, 25, 30];
function yearsToTenfold(ratePct: number) {
  return Math.log(10) / Math.log(1 + ratePct / 100);
}

/** Horizontal bars: how long a tenbagger takes at each growth rate, P/E unchanged. */
function TenbaggerChart({ es }: { es: boolean }) {
  const tr = (en: string, sp: string) => (es ? sp : en);
  const rows = TENBAGGER_RATES.map((r) => ({ r, y: yearsToTenfold(r) }));
  const max = 25; // axis to 25 years
  const left = 150, width = 470, top = 24, rowH = 44;
  const x = (years: number) => left + (years / max) * width;
  return (
    <figure className="not-prose my-8 bg-[#0d1426] border border-gray-800 rounded-xl p-4 sm:p-6">
      <svg viewBox={`0 0 680 ${top + rows.length * rowH + 40}`} className="w-full h-auto" role="img" aria-label={tr(
        `Years for earnings to grow tenfold: ${rows.map((d) => `${d.r}% a year, ${d.y.toFixed(1)} years`).join("; ")}.`,
        `Años para que los beneficios se multipliquen por diez: ${rows.map((d) => `${d.r}% al año, ${d.y.toFixed(1).replace(".", ",")} años`).join("; ")}.`
      )}>
        {[0, 5, 10, 15, 20, 25].map((t) => (
          <g key={t}>
            <line x1={x(t)} y1={top - 8} x2={x(t)} y2={top + rows.length * rowH - 8} stroke="#1f2937" />
            <text x={x(t)} y={top + rows.length * rowH + 10} textAnchor="middle" fill="#6b7280" fontSize="11">{t}</text>
          </g>
        ))}
        <text x={left + width / 2} y={top + rows.length * rowH + 30} textAnchor="middle" fill="#9ca3af" fontSize="12">
          {tr("Years to grow tenfold", "Años para multiplicarse por diez")}
        </text>
        {rows.map((d, i) => {
          const yPos = top + i * rowH;
          const label = d.y.toFixed(1);
          return (
            <g key={d.r}>
              <text x={left - 12} y={yPos + 17} textAnchor="end" fill="#e5e7eb" fontSize="13" fontWeight="600">
                {tr(`${d.r}% a year`, `${d.r}% al año`)}
              </text>
              <rect x={left} y={yPos} width={x(d.y) - left} height="24" rx="4" fill="#60a5fa" opacity={0.35 + i * 0.13} />
              <text x={x(d.y) + 8} y={yPos + 17} fill="#e5e7eb" fontSize="13">
                {es ? `${label.replace(".", ",")} años` : `${label} years`}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="text-xs text-gray-500 mt-3">
        {tr(
          "Arithmetic, not data: how long earnings take to grow tenfold at a steady rate. If the market pays the same P/E at the end, the share price does the same. Very few companies keep any of these rates up for that long.",
          "Aritmética, no datos: cuánto tardan los beneficios en multiplicarse por diez a un ritmo constante. Si al final el mercado paga el mismo PER, la cotización hace lo mismo. Muy pocas empresas mantienen cualquiera de estos ritmos tanto tiempo."
        )}
      </figcaption>
    </figure>
  );
}

export default async function PeterLynchPlaybook({ params }: Props) {
  const { locale } = await params;
  const es = locale === "es";
  const tr = (en: string, sp: string) => (es ? sp : en);
  const copy = es ? COPY.es : COPY.en;
  const h2 = "text-2xl font-bold text-white mt-10";

  const categories: { name: string; what: string; expect: string; ends: string }[] = [
    {
      name: tr("Slow growers", "Crecimiento lento"),
      what: tr("Large, mature companies growing about as fast as the economy.", "Empresas grandes y maduras que crecen más o menos como la economía."),
      expect: tr("Mostly the dividend.", "Sobre todo el dividendo."),
      ends: tr("The dividend is cut, or the company starts buying growth it doesn't understand.", "Recortan el dividendo, o la empresa empieza a comprar crecimiento que no entiende."),
    },
    {
      name: tr("Stalwarts", "Robustas"),
      what: tr("Big, steady businesses growing 10–12% a year.", "Negocios grandes y estables que crecen un 10–12% al año."),
      expect: tr("A solid gain over a year or two, and a cushion in a downturn.", "Una ganancia razonable en uno o dos años, y un colchón en una crisis."),
      ends: tr("The price runs well ahead of the earnings; take the gain and look again.", "El precio se adelanta mucho a los beneficios; recoges la ganancia y vuelves a mirar."),
    },
    {
      name: tr("Fast growers", "Crecimiento rápido"),
      what: tr("Small, aggressive companies growing 20–25% a year.", "Empresas pequeñas y ambiciosas que crecen un 20–25% al año."),
      expect: tr("Where tenbaggers come from — and where the big falls come from too.", "De aquí salen los tenbaggers, y también las grandes caídas."),
      ends: tr("The growth slows, the expansion stops working, or the P/E becomes absurd.", "El crecimiento se frena, la expansión deja de funcionar o el PER se vuelve absurdo."),
    },
    {
      name: tr("Cyclicals", "Cíclicas"),
      what: tr("Carmakers, airlines, steel, chemicals: profits rise and fall with the economy.", "Coches, aerolíneas, acero, química: los beneficios suben y bajan con la economía."),
      expect: tr("Big swings — timing is almost everything.", "Grandes oscilaciones: el momento lo es casi todo."),
      ends: tr("The cycle turns. A low P/E near the peak is a warning, not a bargain.", "El ciclo gira. Un PER bajo cerca del pico es una alarma, no una ganga."),
    },
    {
      name: tr("Turnarounds", "En recuperación"),
      what: tr("Companies that have been battered and may or may not recover.", "Empresas muy castigadas que pueden recuperarse o no."),
      expect: tr("Fast gains if the rescue works; little to do with the wider market.", "Ganancias rápidas si el rescate sale bien; poco que ver con el resto del mercado."),
      ends: tr("The company has recovered and everybody knows it — it is now another type.", "La empresa se ha recuperado y todo el mundo lo sabe: ahora es de otro tipo."),
    },
    {
      name: tr("Asset plays", "De activos ocultos"),
      what: tr("Companies sitting on something worth more than the market notices: land, cash, a brand.", "Empresas sentadas sobre algo que vale más de lo que el mercado ve: suelo, caja, una marca."),
      expect: tr("Value that surfaces when someone else spots it.", "Un valor que aflora cuando otro lo descubre."),
      ends: tr("The value is recognised in the price — or management spends it.", "El valor se refleja en el precio, o la dirección se lo gasta."),
    },
  ];

  const vc: { side: string; items: string[] }[] = [
    {
      side: tr("How many UK investors judge a young company", "Cómo juzgan muchos inversores británicos a una empresa joven"),
      items: [
        tr("Margins and EBITDA today", "Márgenes y EBITDA hoy"),
        tr("A path to profit within 18–24 months", "Un camino a beneficios en 18–24 meses"),
        tr("Rounds sized to prove the idea", "Rondas del tamaño justo para probar la idea"),
        tr("An early sale, often to a US buyer", "Una venta temprana, a menudo a un comprador de EE. UU."),
      ],
    },
    {
      side: tr("How many US investors judge one", "Cómo la juzgan muchos inversores de EE. UU."),
      items: [
        tr("How much of its market it has won, and how fast", "Cuánto mercado ha ganado, y a qué velocidad"),
        tr("Whether it is creating a market that didn't exist", "Si está creando un mercado que no existía"),
        tr("Rounds sized to win the market, with follow-on money", "Rondas del tamaño necesario para ganar el mercado, con dinero para seguir"),
        tr("Patience with losses while market share grows", "Paciencia con las pérdidas mientras crece la cuota"),
      ],
    },
  ];

  // Section 7 figures. BBB: Small Business Equity Tracker 2026 factsheet. Dealroom: the
  // Council for Science and Technology's "UK startups & VC landscape evidence pack"
  // (gov.uk, updated 28 July 2026), Figure 8 and section 4.4. Checked 7 Dec 2026.
  const gap: { figure: string; what: string }[] = [
    { figure: es ? "0,60% vs 0,79%" : "0.60% vs 0.79%", what: tr("Venture investment as a share of GDP, UK vs US, 2023–2025", "Inversión de capital riesgo sobre el PIB, Reino Unido frente a EE. UU., 2023–2025") },
    { figure: es ? "6,0% vs 9,3%" : "6.0% vs 9.3%", what: tr("Start-ups that went on to raise a Series C, UK vs US, 2010–2020", "Start-ups que llegaron a levantar una Serie C, Reino Unido frente a EE. UU., 2010–2020") },
    { figure: es ? "1,7% vs 4,1%" : "1.7% vs 4.1%", what: tr("Start-ups that became unicorns, UK vs US, 2010–2020", "Start-ups que llegaron a unicornio, Reino Unido frente a EE. UU., 2010–2020") },
    { figure: "74%", what: tr("Of the venture money UK companies raised in 2025 that came from abroad", "Del capital riesgo que levantaron las empresas británicas en 2025 que vino del extranjero") },
  ];

  const peg: { name: string; pe: string; growth: string; peg: string }[] = [
    { name: tr("Company A", "Empresa A"), pe: "30×", growth: "30%", peg: es ? "1,0" : "1.0" },
    { name: tr("Company B", "Empresa B"), pe: "15×", growth: "5%", peg: es ? "3,0" : "3.0" },
  ];

  return (
    <main className="min-h-screen bg-[#0a0f1e] text-white pt-28 pb-20 px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            headline: copy.title,
            description: copy.description,
            inLanguage: es ? "es" : "en",
            url: copy.url,
            datePublished: "2026-12-07",
            image: IMAGE,
            author: { "@type": "Person", name: "Javier Audibert" },
            publisher: { "@type": "Organization", name: "FinancePlots", logo: { "@type": "ImageObject", url: "https://www.financeplots.com/logo-sm.png" } },
            mainEntityOfPage: { "@type": "WebPage", "@id": copy.url },
          }),
        }}
      />
      <BlogArticleShell>
        <Link href="/blog" className="text-blue-400 text-sm hover:text-blue-300 transition mb-8 inline-block">
          {tr("← Back to Blog", "← Volver al Blog")}
        </Link>

        <span className="text-xs font-semibold text-red-400 uppercase tracking-wider">{tr("Opinion", "Opinión")}</span>
        <h1 className="text-4xl font-bold mt-2 mb-3 leading-tight">{copy.title}</h1>
        <p className="text-gray-400 text-sm mb-10">
          {tr("December 2026 · 7 min read · By Javier Audibert", "Diciembre 2026 · 7 min de lectura · Por Javier Audibert")}
        </p>

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {tr(
              "Between 1977 and 1990 Peter Lynch ran Fidelity's Magellan fund. It grew from about $18 million to around $14 billion, and its return averaged roughly 29% a year — about twice the S&P 500 over the same thirteen years. Then, at 46, he stopped, saying he wanted to see his children grow up.",
              "Entre 1977 y 1990 Peter Lynch gestionó el fondo Magellan de Fidelity. Pasó de unos 18 millones de dólares a unos 14.000 millones, con una rentabilidad media de alrededor del 29% anual, aproximadamente el doble que el S&P 500 en esos mismos trece años. Después, con 46 años, lo dejó: dijo que quería ver crecer a sus hijos."
            )}
          </p>
          <p>
            {tr(
              "What makes him worth reading today is not the record. It is that he wrote for ordinary people. One Up on Wall Street (1989) argues that a private investor with a job, a family and some curiosity has advantages a professional fund manager doesn't. It is also the most misquoted investing book I know. These are the ideas that matter, and the parts people leave out.",
              "Lo que hace que merezca la pena leerle hoy no es el historial. Es que escribió para gente normal. One Up on Wall Street (1989) defiende que un inversor particular con un trabajo, una familia y algo de curiosidad tiene ventajas que un gestor profesional no tiene. También es el libro de inversión peor citado que conozco. Estas son las ideas que importan, y las partes que la gente se salta."
            )}
          </p>

          <h2 className={h2}>{tr("1. Invest in what you know — the half everyone remembers", "1. Invierte en lo que conoces: la mitad que todos recuerdan")}</h2>
          <p>
            {tr(
              "Lynch's best-known advice is to notice what is happening around you: the shop that is always full, the product your family suddenly buys every week, the supplier your own company can't do without. Some of his best ideas came that way — a pantyhose brand his wife found on the supermarket shelf, a doughnut chain whose coffee he liked. You see these things at work and in the high street months before they show up in a company's accounts, and long before analysts write about them.",
              "El consejo más famoso de Lynch es fijarse en lo que pasa a tu alrededor: la tienda que siempre está llena, el producto que de repente tu familia compra cada semana, el proveedor sin el que tu propia empresa no puede trabajar. Algunas de sus mejores ideas salieron así: una marca de medias que su mujer encontró en la estantería del supermercado, una cadena de dónuts cuyo café le gustaba. Eso lo ves en el trabajo y en la calle meses antes de que aparezca en las cuentas de una empresa, y mucho antes de que lo escriban los analistas."
            )}
          </p>
          <p>
            {tr(
              "Finance people have a version of this edge that is easy to overlook. If you work in an industry, you know which suppliers are reliable, which customers pay late and which competitor is quietly winning contracts. That is real information — as long as it is public and not something you learned in confidence, which is a different matter entirely.",
              "Quien trabaja en finanzas tiene una versión de esta ventaja que es fácil pasar por alto. Si trabajas en un sector, sabes qué proveedores son fiables, qué clientes pagan tarde y qué competidor está ganando contratos sin hacer ruido. Eso es información real, siempre que sea pública y no algo que supiste de forma confidencial, que es otro asunto muy distinto."
            )}
          </p>

          <h2 className={h2}>{tr("2. Then do the homework — the half everyone forgets", "2. Luego haz los deberes: la mitad que todos olvidan")}</h2>
          <p>
            {tr(
              "Lynch was clear that liking a product is where research starts, not where it ends. A great product can belong to a company that is a small part of a giant group, that is drowning in debt, or whose share price already assumes it will conquer the world. Before buying, he wanted to know how much the product mattered to the company's profits, what the balance sheet looked like, and whether the price made sense for the growth on offer.",
              "Lynch dejaba claro que el que te guste un producto es donde empieza la investigación, no donde termina. Un gran producto puede pertenecer a una empresa que es una parte pequeña de un grupo enorme, que se ahoga en deuda, o cuya cotización ya da por hecho que conquistará el mundo. Antes de comprar quería saber cuánto pesaba ese producto en los beneficios de la empresa, cómo era el balance y si el precio tenía sentido para el crecimiento que ofrecía."
            )}
          </p>
          <p>
            {tr(
              "His test was the two-minute story. Before you buy, you should be able to explain to a ten-year-old, in about two minutes, why you own it, what has to happen for it to work, and what could go wrong. If you can't, you don't own a business — you own a ticker and a hope.",
              "Su prueba era la historia de dos minutos. Antes de comprar deberías poder explicarle a un niño de diez años, en unos dos minutos, por qué la tienes, qué tiene que pasar para que salga bien y qué podría salir mal. Si no puedes, no tienes un negocio: tienes un código bursátil y una esperanza."
            )}
          </p>

          <h2 className={h2}>{tr("3. Six kinds of company, six different promises", "3. Seis tipos de empresa, seis promesas distintas")}</h2>
          <p>
            {tr(
              "This is, for me, the most useful idea in the book. Lynch sorted every company into one of six types, because each one makes a different promise — and so you should expect a different return from it, and sell it for a different reason. Most mistakes, he thought, come from buying one type and judging it as another: holding a slow grower and waiting for it to triple, or treating a cyclical at the top of the cycle as a steady compounder.",
              "Para mí es la idea más útil del libro. Lynch clasificaba cada empresa en uno de seis tipos, porque cada uno hace una promesa distinta: por eso debes esperar de él una rentabilidad distinta y venderlo por un motivo distinto. Creía que la mayoría de los errores vienen de comprar un tipo y juzgarlo como si fuera otro: mantener una empresa de crecimiento lento esperando que se triplique, o tratar a una cíclica en lo alto del ciclo como si fuera una acumuladora estable."
            )}
          </p>
        </div>

        <div className="not-prose grid gap-3 sm:grid-cols-2 lg:grid-cols-3 my-6">
          {categories.map((c) => (
            <div key={c.name} className="bg-[#0d1426] border border-gray-800 rounded-xl p-4">
              <p className="text-sm font-bold text-white mb-1">{c.name}</p>
              <p className="text-xs text-gray-400 mb-3 leading-snug">{c.what}</p>
              <p className="text-[11px] font-semibold text-blue-400 uppercase tracking-wider">{tr("What to expect", "Qué esperar")}</p>
              <p className="text-xs text-gray-300 mb-2 leading-snug">{c.expect}</p>
              <p className="text-[11px] font-semibold text-blue-400 uppercase tracking-wider">{tr("When the story ends", "Cuándo se acaba la historia")}</p>
              <p className="text-xs text-gray-300 leading-snug">{c.ends}</p>
            </div>
          ))}
        </div>

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {tr(
              "Notice that a company can change type. A fast grower becomes a stalwart as it gets bigger; a turnaround that works becomes something else. Part of the homework is checking, every few months, that the company is still the type you bought.",
              "Fíjate en que una empresa puede cambiar de tipo. Una de crecimiento rápido se vuelve robusta al hacerse grande; una recuperación que sale bien pasa a ser otra cosa. Parte de los deberes es comprobar, cada pocos meses, que la empresa sigue siendo del tipo que compraste."
            )}
          </p>

          <h2 className={h2}>{tr("4. The PEG ratio — and its blind spot", "4. El ratio PEG y su punto ciego")}</h2>
          <p>
            {tr(
              "Lynch's quick check on price was to compare the P/E ratio with the company's growth rate. A P/E means little on its own: thirty times earnings is expensive for a company growing 5% a year and can be reasonable for one growing 30%. Divide the P/E by the growth rate and you get the PEG. As a rule of thumb, he saw a PEG around 1 as fairly priced and one well below 1 as worth a closer look.",
              "La comprobación rápida de Lynch sobre el precio era comparar el PER con el crecimiento de la empresa. Un PER por sí solo dice poco: treinta veces beneficios es caro para una empresa que crece un 5% al año y puede ser razonable para una que crece un 30%. Si divides el PER entre el crecimiento obtienes el PEG. Como regla general, veía un PEG cercano a 1 como un precio justo, y uno bastante por debajo de 1 como motivo para mirar más de cerca."
            )}
          </p>
        </div>

        <div className="not-prose grid gap-3 grid-cols-2 my-6">
          {peg.map((p) => (
            <div key={p.name} className="bg-[#0d1426] border border-gray-800 rounded-xl p-4">
              <p className="text-xs font-semibold text-blue-400 uppercase tracking-wider mb-3">{p.name}</p>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div><p className="text-[11px] text-gray-500">{tr("P/E", "PER")}</p><p className="text-lg font-bold text-white">{p.pe}</p></div>
                <div><p className="text-[11px] text-gray-500">{tr("Growth", "Crecimiento")}</p><p className="text-lg font-bold text-white">{p.growth}</p></div>
                <div><p className="text-[11px] text-gray-500">PEG</p><p className="text-lg font-bold text-white">{p.peg}</p></div>
              </div>
            </div>
          ))}
        </div>

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {tr(
              "On this measure, invented Company A — the “expensive” one at 30× — costs a third as much per unit of growth as Company B. That is the whole insight. The blind spot is the growth figure. Take a cyclical coming out of a bad year: profits may jump 80%, the PEG looks wonderfully low, and that is exactly when the cycle is about to flatten. The PEG only works with growth that can last, which brings you straight back to the six types — and to the homework.",
              "Según esta medida, la Empresa A inventada — la “cara”, a 30 veces — cuesta un tercio que la Empresa B por cada punto de crecimiento. Esa es toda la idea. El punto ciego es la cifra de crecimiento. Piensa en una cíclica que sale de un mal año: los beneficios pueden saltar un 80%, el PEG parece maravillosamente bajo, y es justo cuando el ciclo está a punto de aplanarse. El PEG solo funciona con un crecimiento que pueda durar, lo que te devuelve directamente a los seis tipos y a los deberes."
            )}
          </p>

          <h2 className={h2}>{tr("5. Tenbaggers take time", "5. Los tenbaggers llevan tiempo")}</h2>
          <p>
            {tr(
              "Lynch popularised the word tenbagger — a share that goes up ten times — borrowing it from baseball. People remember the word and forget the arithmetic. Unless the market suddenly pays a much higher P/E, a share price only rises ten times if earnings do, and that takes years even at growth rates few companies sustain:",
              "Lynch popularizó la palabra tenbagger — una acción que se multiplica por diez —, tomada del béisbol. La gente recuerda la palabra y olvida la aritmética. Salvo que el mercado de repente pague un PER mucho más alto, una cotización solo se multiplica por diez si lo hacen los beneficios, y eso lleva años incluso a ritmos de crecimiento que pocas empresas mantienen:"
            )}
          </p>
        </div>

        <TenbaggerChart es={es} />

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {tr(
              "That is why he warned against “pulling the flowers and watering the weeds”: selling the shares that have gone up to take a profit, and keeping — or adding to — the ones that have fallen. If the story is intact, a share that has doubled may still be early in its run. If the story has broken, a share that has halved is not cheap; it is simply a different company from the one you bought.",
              "Por eso advertía contra “arrancar las flores y regar las malas hierbas”: vender las acciones que han subido para recoger beneficios y quedarse con las que han caído, o comprar más. Si la historia sigue intacta, una acción que se ha duplicado puede estar todavía al principio de su recorrido. Si la historia se ha roto, una acción que ha caído a la mitad no está barata: simplemente es una empresa distinta de la que compraste."
            )}
          </p>

          <h2 className={h2}>{tr("6. Stop trying to guess the next correction", "6. Deja de intentar adivinar la próxima corrección")}</h2>
          <p>
            {tr(
              "Lynch was blunt about forecasting the market: he didn't, and he didn't think anyone could do it reliably. His argument was that far more money has been lost by investors sitting in cash waiting for a fall, or selling ahead of one that never came, than in the falls themselves. Declines of 10% or more are a normal part of owning shares; the investor who can't sit through them should own fewer shares, not try to dodge them.",
              "Lynch era tajante con las predicciones del mercado: no las hacía, y no creía que nadie pudiera hacerlas de forma fiable. Su argumento era que se ha perdido mucho más dinero por inversores esperando en liquidez una caída, o vendiendo antes de una que nunca llegó, que en las propias caídas. Las bajadas del 10% o más son parte normal de tener acciones; quien no puede aguantarlas debería tener menos acciones, no intentar esquivarlas."
            )}
          </p>
        </div>

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <h2 className={h2}>{tr("7. Where British venture capital reads Lynch wrong", "7. Dónde el capital riesgo británico lee mal a Lynch")}</h2>
          <p>
            {tr(
              "Go back to the fast growers. When Lynch looked at one, the question was not how big its margin was this year. It was how many towns the chain was in, how many it could be in, and whether it could repeat its success in the next one and the one after that. In other words: how much of the market has it won, and how much is left? A company early in that journey often looks bad on the ratios — thin margins, losses even — precisely because it is spending to win the next town.",
              "Vuelve a las empresas de crecimiento rápido. Cuando Lynch miraba una, la pregunta no era qué margen tenía ese año. Era en cuántas ciudades estaba la cadena, en cuántas podía estar y si podía repetir su éxito en la siguiente, y en la siguiente. Dicho de otra forma: ¿cuánto mercado ha ganado y cuánto le queda? Una empresa al principio de ese camino suele salir mal en los ratios — márgenes estrechos, incluso pérdidas — precisamente porque está gastando para ganar la siguiente ciudad."
            )}
          </p>
          <p>
            {tr(
              "This is where I think too many British investors in young companies make the category mistake Lynch warned about: they buy a fast grower and judge it as a stalwart. The pitch meeting turns to EBITDA margin, gross margin and the path to profit in eighteen months, when the questions that matter for an innovative product are different: is it creating a market that didn't exist, how quickly are customers adopting it, and what share of that market can it realistically take? Profitability ratios describe a business that has already found its market. They say very little about one still building it.",
              "Aquí es donde creo que demasiados inversores británicos en empresas jóvenes cometen el error de categoría contra el que advertía Lynch: compran una empresa de crecimiento rápido y la juzgan como si fuera robusta. La reunión con el fundador acaba hablando de margen EBITDA, margen bruto y del camino a beneficios en dieciocho meses, cuando las preguntas que importan para un producto innovador son otras: ¿está creando un mercado que no existía?, ¿a qué velocidad lo adoptan los clientes?, ¿qué cuota de ese mercado puede llevarse de forma realista? Los ratios de rentabilidad describen un negocio que ya ha encontrado su mercado. Dicen muy poco de uno que todavía lo está construyendo."
            )}
          </p>
          <p>
            {tr(
              "The second problem is the size of the cheque. The UK is good at starting companies — tax reliefs like SEIS and EIS make early rounds easier than almost anywhere in Europe — but much worse at scaling them. Adjusted for the size of the economy, UK venture investment was 0.60% of GDP over 2023–2025, against 0.79% in the US: a gap of 32%, up from 7% over 2022–2024, according to the British Business Bank. Rounds are often sized to prove an idea, not to win a market. A company with money for eighteen months of careful progress is up against a US rival with enough for three years of aggressive expansion, and in a market that is being created, the one that gets there first usually keeps it.",
              "El segundo problema es el tamaño del cheque. El Reino Unido es bueno creando empresas — incentivos fiscales como SEIS y EIS hacen las primeras rondas más fáciles que en casi cualquier sitio de Europa —, pero mucho peor haciéndolas crecer. Ajustada al tamaño de la economía, la inversión de capital riesgo en el Reino Unido fue del 0,60% del PIB en 2023–2025, frente al 0,79% en EE. UU.: una brecha del 32%, desde el 7% en 2022–2024, según el British Business Bank. Las rondas suelen tener el tamaño justo para probar una idea, no para ganar un mercado. Una empresa con dinero para dieciocho meses de progreso prudente compite con un rival estadounidense con dinero para tres años de expansión agresiva, y en un mercado que se está creando, quien llega primero suele quedárselo."
            )}
          </p>
          <p>
            {tr(
              "So fewer British companies make it through. In Dealroom's figures for 2010–2020, 6.0% of UK start-ups went on to raise a Series C, against 9.3% in the US, and 1.7% became unicorns, against 4.1%. When the big cheque does come, it is mostly foreign: 74% of the venture money UK companies raised in 2025 came from abroad, the highest share in ten years. Or the company is sold early to an American buyer — a London AI lab bought by a US tech giant in 2014 for around £400 million is the example everyone remembers — and the value of the next ten years is created somewhere else.",
              "Así que menos empresas británicas llegan lejos. Según los datos de Dealroom para 2010–2020, el 6,0% de las start-ups británicas llegó a levantar una Serie C, frente al 9,3% en EE. UU., y el 1,7% llegó a unicornio, frente al 4,1%. Cuando por fin llega el cheque grande, casi siempre es extranjero: el 74% del capital riesgo que levantaron las empresas británicas en 2025 vino de fuera, la cifra más alta en diez años. O la empresa se vende pronto a un comprador estadounidense — un laboratorio de IA de Londres comprado por un gigante tecnológico de EE. UU. en 2014 por unos 400 millones de libras es el ejemplo que todo el mundo recuerda — y el valor de los diez años siguientes se crea en otra parte."
            )}
          </p>
        </div>

        <div className="not-prose grid gap-3 grid-cols-2 sm:grid-cols-4 my-6">
          {gap.map((g) => (
            <div key={g.what} className="bg-[#0d1426] border border-gray-800 rounded-xl p-3">
              <p className="text-lg font-bold text-white">{g.figure}</p>
              <p className="text-xs text-gray-400 mt-1 leading-snug">{g.what}</p>
            </div>
          ))}
        </div>

        <div className="not-prose grid gap-3 sm:grid-cols-2 my-6">
          {vc.map((v) => (
            <div key={v.side} className="bg-[#0d1426] border border-gray-800 rounded-xl p-4">
              <p className="text-xs font-semibold text-blue-400 uppercase tracking-wider mb-2">{v.side}</p>
              <ul className="space-y-2 text-sm text-gray-300">
                {v.items.map((s) => (
                  <li key={s} className="flex gap-2"><span className="text-gray-500" aria-hidden>•</span><span>{s}</span></li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {tr(
              "To be fair to the British side, the American model has its own cost: it also funds spectacular failures, companies that “blitzscaled” into markets that never existed and burned billions on the way. Margins do matter in the end — Lynch never bought a story that couldn't eventually make money. The point is sequence. For a company creating a market, penetration comes first and margins follow; judge it the other way round and you will pass on the very companies that become tenbaggers, or fund them just enough to lose. In May 2025 seventeen of the largest UK workplace pension providers signed the Mansion House Accord, aiming to put 10% of their default funds into private markets by 2030, at least half of that in the UK — an admission that the money to scale has been missing. More money will help. Whether the way young companies are judged changes with it is the bigger question.",
              "Para ser justos con el lado británico, el modelo estadounidense tiene su propio coste: también financia fracasos espectaculares, empresas que crecieron a toda velocidad hacia mercados que nunca existieron y quemaron miles de millones por el camino. Los márgenes importan al final: Lynch nunca compró una historia que no pudiera acabar ganando dinero. La clave es el orden. Para una empresa que crea un mercado, primero va la penetración y luego llegan los márgenes; si la juzgas al revés, dejarás pasar justo a las empresas que se convierten en tenbaggers, o las financiarás lo justo para perder. En mayo de 2025, diecisiete de los mayores proveedores de planes de pensiones de empresa del Reino Unido firmaron el Mansion House Accord, con el objetivo de invertir el 10% de sus fondos por defecto en mercados privados en 2030, al menos la mitad en el Reino Unido: es reconocer que el dinero para escalar ha faltado. Más dinero ayudará. La pregunta más importante es si cambia también la forma de juzgar a las empresas jóvenes."
            )}
          </p>
        </div>

        <div className="bg-blue-600/10 border border-blue-700/30 rounded-xl p-6 my-8">
          <p className="text-blue-300 text-sm font-semibold mb-2">{tr("What I take from Lynch", "Lo que me llevo de Lynch")}</p>
          <ul className="text-gray-300 text-sm leading-relaxed space-y-1 list-disc pl-5">
            <li>{tr("What you see at work and in the shops is a starting point, not a reason to buy.", "Lo que ves en el trabajo y en las tiendas es un punto de partida, no un motivo para comprar.")}</li>
            <li>{tr("Know which of the six types you own — it tells you what to expect and when to leave.", "Sabe cuál de los seis tipos tienes: te dice qué esperar y cuándo salir.")}</li>
            <li>{tr("Price growth, not just earnings — and distrust growth that can't last.", "Pon precio al crecimiento, no solo a los beneficios, y desconfía del crecimiento que no puede durar.")}</li>
            <li>{tr("Sell when the story breaks, not when the price rises or falls.", "Vende cuando se rompe la historia, no cuando el precio sube o baja.")}</li>
            <li>{tr("Judge a fast grower on how much of its market it can win — and fund it to win it.", "Juzga a una empresa de crecimiento rápido por cuánto mercado puede ganar, y dale dinero suficiente para ganarlo.")}</li>
          </ul>
        </div>

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {tr(
              "None of this is a formula, and Lynch never pretended it was. His method was mostly common sense applied with unusual discipline: notice things, check them properly, know what kind of bet you are making, and give it time. That is harder than it sounds — which is probably why it still works as advice more than thirty-five years later.",
              "Nada de esto es una fórmula, y Lynch nunca dijo que lo fuera. Su método era sobre todo sentido común aplicado con una disciplina poco habitual: fíjate en las cosas, compruébalas bien, sabe qué tipo de apuesta estás haciendo y dale tiempo. Es más difícil de lo que parece, y probablemente por eso sigue funcionando como consejo más de treinta y cinco años después."
            )}
          </p>
          <p>
            {tr("If you liked this, ", "Si te ha gustado, ")}
            <Link href="/blog/famous-investor-playbooks" className="text-blue-400 hover:text-blue-300">
              {tr("Ten Famous Investors, Ten Ways to Hold a Share", "Diez inversores famosos, diez formas de tener una acción")}
            </Link>
            {tr(" puts Lynch next to Buffett, Graham and others, and ", " pone a Lynch junto a Buffett, Graham y otros, y ")}
            <Link href="/blog/howard-marks-market-cycles" className="text-blue-400 hover:text-blue-300">
              {tr("what Howard Marks taught me about market cycles", "lo que me enseñó Howard Marks sobre los ciclos")}
            </Link>
            {tr(" is the other side of the same coin. And for how knowing your own field can blind you as well as help you, see ", " es la otra cara de la misma moneda. Y sobre cómo conocer tu propio campo puede cegarte además de ayudarte, lee ")}
            <Link href="/blog/confirmation-bias-executives-startups" className="text-blue-400 hover:text-blue-300">
              {tr("confirmation bias at the top", "el sesgo de confirmación en la cúpula")}
            </Link>
            {"."}
          </p>
        </div>

        <div className="mt-14 bg-[#0d1426] border border-blue-700/40 rounded-xl p-8 text-center">
          <h3 className="text-xl font-bold mb-2">{tr("Do the homework yourself", "Haz los deberes tú mismo")}</h3>
          <p className="text-gray-400 text-sm mb-6">
            {tr(
              "The stock screener lets you set your own limits on P/E, earnings growth and free cash flow yield across the S&P 500, Nasdaq-100, FTSE 100 and IBEX 35. The compound interest calculator shows what steady growth does over time. Free, no signup.",
              "El screener de acciones te deja poner tus propios límites de PER, crecimiento de beneficios y rentabilidad por flujo de caja libre en el S&P 500, el Nasdaq-100, el FTSE 100 y el IBEX 35. La calculadora de interés compuesto enseña lo que hace un crecimiento constante con el tiempo. Gratis, sin registro."
            )}
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <Link href="/tools/stock-screener?measures=pe,earnings_growth,fcf_yield" className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-3 rounded-lg transition inline-block">
              {tr("Stock screener", "Screener de acciones")}
            </Link>
            <Link href="/tools/compound-interest" className="border border-gray-600 hover:border-blue-500 text-gray-200 font-semibold px-6 py-3 rounded-lg transition inline-block">
              {tr("Compound interest", "Interés compuesto")}
            </Link>
          </div>
        </div>

        <p className="text-gray-600 text-xs mt-8 text-center">
          {tr("Sources for section 7: ", "Fuentes de la sección 7: ")}
          <a href="https://www.british-business-bank.co.uk/our-impact/research-and-publications/small-business-equity-tracker-2026/factsheet" className="underline hover:text-gray-400" target="_blank" rel="noopener noreferrer">British Business Bank, Small Business Equity Tracker 2026</a>
          {"; "}
          <a href="https://www.gov.uk/government/publications/letter-to-the-prime-minister-on-investment-in-innovative-science-and-technology-companies/uk-startups-vc-landscape-evidence-pack-html" className="underline hover:text-gray-400" target="_blank" rel="noopener noreferrer">{tr("Council for Science and Technology, UK startups & VC landscape evidence pack (Dealroom data, July 2026)", "Council for Science and Technology, UK startups & VC landscape evidence pack (datos de Dealroom, julio de 2026)")}</a>
          {"; "}
          <a href="https://www.gov.uk/government/news/pension-schemes-back-british-growth" className="underline hover:text-gray-400" target="_blank" rel="noopener noreferrer">{tr("UK government, Mansion House Accord (May 2025)", "Gobierno británico, Mansion House Accord (mayo de 2025)")}</a>.
        </p>
        <p className="text-gray-600 text-xs mt-4 text-center">
          {tr(
            "Magellan's figures are the commonly cited ones for Lynch's years as manager (1977–1990). Companies A and B are invented, and the tenbagger chart is arithmetic, not data. Nothing here is a view on any share, a recommendation or financial advice; past returns say nothing about future ones.",
            "Las cifras del Magellan son las que se citan habitualmente para los años de Lynch como gestor (1977–1990). Las empresas A y B son inventadas, y el gráfico de tenbaggers es aritmética, no datos. Nada de esto es una opinión sobre ninguna acción, una recomendación ni asesoramiento financiero; las rentabilidades pasadas no dicen nada sobre las futuras."
          )}
        </p>
      </BlogArticleShell>
    </main>
  );
}
