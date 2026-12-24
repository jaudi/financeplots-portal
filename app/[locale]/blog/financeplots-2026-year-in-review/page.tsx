import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import { getMessages } from "next-intl/server";
import BlogArticleShell from "@/components/BlogArticleShell";
import ContactLink from "@/components/ContactLink";
import en from "@/messages/en.json";

const BASE = "https://www.financeplots.com";
const PATH = "/blog/financeplots-2026-year-in-review";
const IMAGE = `${BASE}/og-image.png`;
const PUBLISHED = "2026-12-24";

// Everything on this page exists in English and Spanish, metadata included.
const COPY = {
  en: {
    url: `${BASE}${PATH}`,
    title: "FinancePlots in 2026: 24 Tools, 32 Posts and a Thank You",
    description:
      "Everything built and written on FinancePlots in 2026: 24 free finance tools, 32 blog posts, 15 editions of The Observer and a Claude connector, with honest visitor numbers, bots included.",
  },
  es: {
    url: `${BASE}/es${PATH}`,
    title: "FinancePlots en 2026: 24 herramientas, 32 artículos y un gracias",
    description:
      "Todo lo que se ha construido y escrito en FinancePlots en 2026: 24 herramientas financieras gratuitas, 32 artículos, 15 ediciones de The Observer y un conector para Claude, con cifras de visitas honestas, bots incluidos.",
  },
};

// Names, descriptions and titles come from the message files (tools.catalog,
// blog.articles); only the grouping is written here. The counts in the text are
// those of 24 December 2026 and are not meant to follow later changes.
const TOOL_GROUPS = [
  { en: "Your own money", es: "Tu dinero", slugs: ["financial-planner", "take-home-pay", "personal-budget", "life-plan", "compound-interest", "investment-return", "lending"] },
  { en: "Investing", es: "Inversión", slugs: ["stock-analysis", "stock-comparison", "portfolio-analysis", "stock-screener", "company-map", "bull-or-bear"] },
  { en: "Running a business", es: "Gestionar una empresa", slugs: ["financial-planner-company", "cfo-pack", "annual-budget", "cash-flow", "financial-model", "valuation", "macro-dashboard"] },
  { en: "Starting one", es: "Crear una empresa", slugs: ["bookkeeping", "break-even", "pitch-deck", "cap-table"] },
];

const POST_GROUPS = [
  { en: "Company finance", es: "Finanzas de empresa", slugs: ["financial-forecasting", "annual-budget-guide", "cash-flow-forecast-guide", "break-even-analysis-guide", "5-year-financial-model", "dcf-valuation-guide", "ifrs-ias-standards-guide", "roce-margin-turnover", "strategy-models-balanced-scorecard"] },
  { en: "Founders and leadership", es: "Fundadores y liderazgo", slugs: ["bootstrapping-runway", "start-business-uk", "control-is-the-whole-game", "confirmation-bias-executives-startups"] },
  { en: "Personal finance", es: "Finanzas personales", slugs: ["uk-pension-savings", "personal-budget-guide", "junior-sipp-kids"] },
  { en: "Markets and investing", es: "Mercados e inversión", slugs: ["investment-portfolio-analysis", "value-vs-growth-investing", "us-10y-yield-equity-risk-premium", "real-assets-balance-sheets-opportunities", "ecb-rate-hike-mistake", "famous-investor-playbooks", "china-economy-long-game", "howard-marks-market-cycles", "how-to-read-company-ratios"] },
  { en: "AI, data and dashboards", es: "IA, datos y cuadros de mando", slugs: ["powerbi-vs-streamlit", "finance-dashboard-problem", "python-for-streamlit", "claude-products-guide", "claude-artifacts-vs-power-bi", "financeplots-mcp-claude", "ai-agents-accounting-finance"] },
];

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

export default async function YearInReview2026({ params }: Props) {
  const { locale } = await params;
  const es = locale === "es";
  const tr = (en: string, sp: string) => (es ? sp : en);
  const copy = es ? COPY.es : COPY.en;
  const messages = (await getMessages({ locale })) as unknown as {
    tools: { catalog: Record<string, { name: string; desc: string }> };
    blog: { articles: { slug: string; title: string }[] };
  };
  const catalog = messages.tools.catalog;
  // English first: two early posts have no entry in the Spanish list.
  const titles = new Map([...en.blog.articles, ...messages.blog.articles].map((p) => [p.slug, p.title]));
  const h2 = "text-2xl font-bold text-white mt-10";
  const h3 = "text-lg font-semibold text-white mt-6";
  const a = "text-blue-400 hover:text-blue-300";

  const counts = [
    { n: "24", label: tr("free tools", "herramientas gratuitas") },
    { n: "32", label: tr("blog posts", "artículos") },
    { n: "15", label: tr("Observer editions", "ediciones de The Observer") },
    { n: "20", label: tr("tools inside Claude", "herramientas en Claude") },
  ];

  const visits = [
    { label: tr("Everything the counter recorded", "Todo lo que registró el contador"), v: tr("7,209", "7.209"), p: tr("14,307", "14.307") },
    { label: tr("Without China and Singapore", "Sin China ni Singapur"), v: tr("3,215", "3.215"), p: tr("9,681", "9.681") },
    { label: tr("Also without four bot-heavy days in December", "Y sin cuatro días de diciembre llenos de bots"), v: tr("2,136", "2.136"), p: tr("8,177", "8.177") },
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
            datePublished: PUBLISHED,
            image: IMAGE,
            author: { "@type": "Person", name: "Javier Audibert" },
            publisher: { "@type": "Organization", name: "FinancePlots", logo: { "@type": "ImageObject", url: "https://www.financeplots.com/logo-sm.png" } },
            mainEntityOfPage: { "@type": "WebPage", "@id": copy.url },
          }),
        }}
      />
      <BlogArticleShell books={false}>
        <Link href="/blog" className="text-blue-400 text-sm hover:text-blue-300 transition mb-8 inline-block">
          {tr("← Back to Blog", "← Volver al Blog")}
        </Link>

        <span className="block text-xs font-semibold text-blue-400 uppercase tracking-wider">{tr("Year in review", "Resumen del año")}</span>
        <h1 className="text-4xl font-bold mt-2 mb-3 leading-tight">{copy.title}</h1>
        <p className="text-gray-400 text-sm mb-10">
          {tr("December 2026 · 6 min read · By Javier Audibert", "Diciembre 2026 · 6 min de lectura · Por Javier Audibert")}
        </p>

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {tr(
              "FinancePlots went online on 9 March 2026 with one article, comparing Power BI and Streamlit. As the year ends it has 24 free tools, 32 articles and a weekly macro letter, most of it in English and Spanish. This post lists what was built, says how many people used it, and thanks you for being one of them.",
              "FinancePlots salió a la red el 9 de marzo de 2026 con un solo artículo, una comparación entre Power BI y Streamlit. Al cerrar el año tiene 24 herramientas gratuitas, 32 artículos y una carta macro semanal, en su mayor parte en inglés y en español. Este artículo repasa lo que se ha construido, cuenta cuánta gente lo ha usado y te da las gracias por ser parte de ella."
            )}
          </p>

          <div className="not-prose grid grid-cols-2 sm:grid-cols-4 gap-3">
            {counts.map((c) => (
              <div key={c.label} className="bg-[#0d1426] border border-gray-700 rounded-xl p-4">
                <div className="text-3xl font-bold text-white">{c.n}</div>
                <div className="text-gray-400 text-sm mt-1">{c.label}</div>
              </div>
            ))}
          </div>

          <h2 className={h2}>{tr("How the year went", "Cómo fue el año")}</h2>
          <p>
            {tr(
              "Spring was for the basics. The first calculators arrived in March: budgets, break-even, cash flow, loans, valuation and a five-year model. The Spanish version of the site followed within days. April added the pitch deck builder, the glossary, the quiz and the US macro dashboard.",
              "La primavera fue para lo básico. Las primeras calculadoras llegaron en marzo: presupuestos, punto de equilibrio, flujo de caja, préstamos, valoración y un modelo a cinco años. La versión en español llegó pocos días después. En abril se sumaron el creador de pitch decks, el glosario, el quiz y el panel macro de EE. UU."
            )}
          </p>
          <p>
            {tr(
              "Early summer was mostly writing. Then came the busiest stretch, from September: the stock tools were rebuilt, ",
              "El principio del verano fue sobre todo escribir. Después llegó la etapa más intensa, desde septiembre: se rehicieron las herramientas de bolsa, "
            )}
            <Link href="/observer" className={a}>The Observer</Link>
            {tr(
              " began its weekly read of the world economy, and take-home pay, investment return, the Life Plan and the company map all opened in October. November brought the cap table, a coffee cart that teaches double-entry bookkeeping, and a game about 100 years of the S&P 500. In December came the CFO pack, which turns a trial balance into a set of accounts and ratios, and a way to compare mortgage offers.",
              " empezó su lectura semanal de la economía mundial, y en octubre se abrieron el salario neto, la rentabilidad de inversiones, el Plan de Vida y el mapa de empresas. Noviembre trajo la cap table, un carrito de café que enseña contabilidad por partida doble y un juego sobre 100 años del S&P 500. En diciembre llegaron el CFO pack, que convierte un balance de sumas y saldos en estados financieros y ratios, y una forma de comparar ofertas de hipoteca."
            )}
          </p>
          <p>
            {tr(
              "Some things were removed too. The desktop app, the courses and an ETF screener are gone. So are the ranked stock lists: the screener now shows only the companies that match the criteria you choose, in alphabetical order, with nothing picked for you.",
              "También se quitaron cosas. Ya no están la aplicación de escritorio, los cursos ni un filtro de ETF. Tampoco las listas de acciones ordenadas por puntuación: ahora el filtro solo muestra las empresas que cumplen los criterios que tú eliges, por orden alfabético y sin escoger nada por ti."
            )}
          </p>

          <h2 className={h2}>{tr("The 24 tools", "Las 24 herramientas")}</h2>
          {TOOL_GROUPS.map((g) => (
            <div key={g.en}>
              <h3 className={h3}>{tr(g.en, g.es)}</h3>
              <ul className="list-disc pl-5 mt-3 space-y-2">
                {g.slugs.map((s) => (
                  <li key={s}>
                    <Link href={`/tools/${s}`} className={a}>{catalog[s].name}</Link>
                    {": "}
                    {catalog[s].desc}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p>
            {tr("If you use Claude, 20 finance tools also work ", "Si usas Claude, 20 herramientas financieras también funcionan ")}
            <Link href="/mcp" className={a}>{tr("inside your chat", "dentro de tu conversación")}</Link>
            {tr(
              ", so you can ask for a loan schedule or a valuation in plain words.",
              ", así que puedes pedir un cuadro de amortización o una valoración con tus propias palabras."
            )}
          </p>

          <h2 className={h2}>{tr("The 32 articles", "Los 32 artículos")}</h2>
          {POST_GROUPS.map((g) => (
            <div key={g.en}>
              <h3 className={h3}>{tr(g.en, g.es)}</h3>
              <ul className="list-disc pl-5 mt-3 space-y-2">
                {g.slugs.map((s) => (
                  <li key={s}>
                    <Link href={`/blog/${s}`} className={a}>{titles.get(s)}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <h2 className={h2}>{tr("How many people came", "Cuánta gente vino")}</h2>
          <p>
            {tr(
              "A finance site should be careful with its own numbers. The counter was only switched on on 4 July, so spring is missing. It counts a visitor once per day, so someone who returns on Tuesday and Thursday is two visits. My own visits are in there too. These are the figures up to 23 December.",
              "Una web de finanzas debería tener cuidado con sus propios números. El contador no se activó hasta el 4 de julio, así que falta la primavera. Cuenta a cada visitante una vez al día, de modo que quien vuelve el martes y el jueves suma dos visitas. Las mías también están incluidas. Estas son las cifras hasta el 23 de diciembre."
            )}
          </p>
          <div className="not-prose overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-gray-400 border-b border-gray-700">
                <tr>
                  <th className="py-2 pr-4 font-medium">{tr("What is counted", "Qué se cuenta")}</th>
                  <th className="py-2 pr-4 font-medium text-right">{tr("Visits", "Visitas")}</th>
                  <th className="py-2 font-medium text-right">{tr("Pages viewed", "Páginas vistas")}</th>
                </tr>
              </thead>
              <tbody>
                {visits.map((r) => (
                  <tr key={r.label} className="border-b border-gray-800 text-gray-300">
                    <td className="py-2 pr-4">{r.label}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{r.v}</td>
                    <td className="py-2 text-right tabular-nums">{r.p}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            {tr(
              "The first line looks best and means least. More than half of those visits came from China and Singapore, in sudden waves, nearly half of them on the same two pages, which looks like software rather than readers. Similar spikes came from other countries on four days in December. The last line, a little over 2,000 visits, is my best estimate of real use, and it leaves out the genuine readers from those places and days.",
              "La primera línea es la más vistosa y la que menos dice. Más de la mitad de esas visitas llegaron de China y Singapur, en oleadas repentinas y casi la mitad sobre las mismas dos páginas, lo que parece más un programa que un lector. Hubo picos parecidos desde otros países cuatro días de diciembre. La última línea, algo más de 2.000 visitas, es mi mejor estimación del uso real, y deja fuera a los lectores de verdad de esos lugares y esos días."
            )}
          </p>
          <p>
            {tr(
              "The number I trust most is smaller: 565 visits came from Google, Bing or DuckDuckGo, from people looking for an answer. Google sent 35 in August and 120 so far in December.",
              "La cifra de la que más me fío es más pequeña: 565 visitas llegaron desde Google, Bing o DuckDuckGo, de personas que buscaban una respuesta. Google envió 35 en agosto y 120 en lo que va de diciembre."
            )}
          </p>

          <h2 className={h2}>{tr("What you used most", "Lo que más usasteis")}</h2>
          <p>
            {tr("Searchers came mainly for four articles: ", "Quienes llegaron desde un buscador venían sobre todo por cuatro artículos: ")}
            <Link href="/blog/powerbi-vs-streamlit" className={a}>Power BI vs Streamlit</Link>
            {tr(" (99 visits), the ", " (99 visitas), la guía de ")}
            <Link href="/blog/ifrs-ias-standards-guide" className={a}>{tr("IFRS and IAS guide", "normas NIIF y NIC")}</Link>
            {tr(" (75), the ", " (75), la ")}
            <Link href="/blog/claude-products-guide" className={a}>{tr("Claude products guide", "guía de productos de Claude")}</Link>
            {tr(" (72) and ", " (72) y ")}
            <Link href="/blog/claude-artifacts-vs-power-bi" className={a}>Claude Artifacts vs Power BI</Link>
            {tr(
              " (52). Practical comparisons beat opinion pieces, which is a useful lesson for a writer who enjoys opinion pieces.",
              " (52). Las comparaciones prácticas ganan a los artículos de opinión, una lección útil para alguien que disfruta escribiendo opinión."
            )}
          </p>
          <p>
            {tr("Among the tools, ", "Entre las herramientas, ")}
            <Link href="/tools/portfolio-analysis" className={a}>{catalog["portfolio-analysis"].name}</Link>
            {tr(" and the ", " y el ")}
            <Link href="/tools/company-map" className={a}>{catalog["company-map"].name}</Link>
            {tr(
              " led even after the filtering, though they are also the two pages the bots liked, so part of that lead may be theirs. The stock screener, the personal budget and take-home pay came next.",
              " fueron las primeras incluso después de filtrar, aunque son también las dos páginas que gustaban a los bots, así que parte de esa ventaja puede ser suya. Después vinieron el filtro de acciones, el presupuesto personal y el salario neto."
            )}
          </p>

          <h2 className={h2}>{tr("Merry Christmas, and a good 2027", "Feliz Navidad y buen 2027")}</h2>
          <p>
            {tr(
              "These are small numbers, and I am grateful for every one that was a person. If you built a budget here, checked a mortgage, argued with an article or sent me a correction, thank you. It is the reason the site keeps growing.",
              "Son números pequeños, y agradezco cada uno que fue una persona. Si aquí hiciste un presupuesto, revisaste una hipoteca, discutiste con un artículo o me enviaste una corrección, gracias. Es la razón de que la web siga creciendo."
            )}
          </p>
          <p>
            {tr(
              "If there is a tool you wish existed, or one here that annoys you, write to ",
              "Si echas en falta alguna herramienta, o hay una que te desespera, escríbeme a "
            )}
            <ContactLink className={a}>hello@financeplots.com</ContactLink>
            {tr(" or use the comments below.", " o usa los comentarios de abajo.")}
          </p>
          <p>
            {tr(
              "I wish you and your family a merry Christmas, a few days away from spreadsheets, and a healthy and happy 2027.",
              "Os deseo a ti y a tu familia una feliz Navidad, unos días lejos de las hojas de cálculo y un 2027 con salud y alegría."
            )}
          </p>
          <p>Javier</p>
        </div>
      </BlogArticleShell>
    </main>
  );
}
