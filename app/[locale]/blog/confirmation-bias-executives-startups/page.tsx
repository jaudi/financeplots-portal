import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import BlogArticleShell from "@/components/BlogArticleShell";

const BASE = "https://www.financeplots.com";
const PATH = "/blog/confirmation-bias-executives-startups";
const IMAGE = `${BASE}/og-image.png`;
const PUBLISHED = "2026-12-12";

// Everything on this page exists in English and Spanish, metadata included.
const COPY = {
  en: {
    url: `${BASE}${PATH}`,
    title: "Confirmation Bias at the Top: Why Executives Pay to Hear What They Already Believe",
    description:
      "Why founders and executives keep looking at the part of the business they know best and miss the rest — what Daniel Kahneman taught about confirmation bias, overconfidence and the inside view, why insecure leaders overpay advisers to agree with them, and why humility and respect for other professionals are a skill, not a soft extra.",
  },
  es: {
    url: `${BASE}/es${PATH}`,
    title: "El sesgo de confirmación en la cúpula: por qué los directivos pagan por oír lo que ya creen",
    description:
      "Por qué fundadores y directivos miran siempre la parte del negocio que mejor conocen y se les escapa el resto: lo que enseñó Daniel Kahneman sobre el sesgo de confirmación, el exceso de confianza y la visión desde dentro, por qué los líderes inseguros pagan de más a asesores para que les den la razón, y por qué la humildad y el respeto a otros profesionales son una habilidad, no un extra.",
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

export default async function ConfirmationBiasExecutives({ params }: Props) {
  const { locale } = await params;
  const es = locale === "es";
  const tr = (en: string, sp: string) => (es ? sp : en);
  const copy = es ? COPY.es : COPY.en;
  const h2 = "text-2xl font-bold text-white mt-10";
  const ext = "text-blue-400 hover:text-blue-300";

  const modes: { title: string; tone: string; feels: string; does: string; costs: string }[] = [
    {
      title: tr("Where they feel strong", "Donde se sienten fuertes"),
      tone: "border-amber-700/40",
      feels: tr("“I know this better than anyone in the room.”", "«Esto lo sé mejor que nadie en la sala.»"),
      does: tr(
        "Discounts the professional who disagrees. Asks for less detail, not more. Reads the report for the parts that agree.",
        "Resta valor al profesional que no está de acuerdo. Pide menos detalle, no más. Lee el informe buscando lo que le da la razón."
      ),
      costs: tr("Advice that was free, and ignored.", "Consejo que era gratis, y que se ignora."),
    },
    {
      title: tr("Where they feel weak", "Donde se sienten débiles"),
      tone: "border-red-700/40",
      feels: tr("“I can’t be seen not to know this.”", "«No puede notarse que esto no lo sé.»"),
      does: tr(
        "Hires the biggest name, writes the answer into the brief, and rehires whoever said it most convincingly.",
        "Contrata al nombre más grande, escribe la respuesta en el encargo y vuelve a contratar a quien la dijo con más convicción."
      ),
      costs: tr("Advice that was expensive, and only an echo.", "Consejo que fue caro, y solo un eco."),
    },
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
      <BlogArticleShell>
        <Link href="/blog" className="text-blue-400 text-sm hover:text-blue-300 transition mb-8 inline-block">
          {tr("← Back to Blog", "← Volver al Blog")}
        </Link>

        <span className="text-xs font-semibold text-red-400 uppercase tracking-wider">{tr("Opinion", "Opinión")}</span>
        <h1 className="text-4xl font-bold mt-2 mb-3 leading-tight">{copy.title}</h1>
        <p className="text-gray-400 text-sm mb-10">
          {tr("December 2026 · 6 min read · By Javier Audibert", "Diciembre 2026 · 6 min de lectura · Por Javier Audibert")}
        </p>

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {tr(
              "Picture two board meetings. In the first, a founder who came up through engineering spends forty minutes on the product roadmap and three on the slide that says the company has eight months of cash. In the second, a chief executive who built a career in sales can name every deal in the pipeline, and has never asked what margin any of them makes. Neither is stupid. Both are doing what human minds do: looking hardest at the part of the world they already understand, and finding there the confirmation that things are fine.",
              "Imagina dos consejos de administración. En el primero, una fundadora que viene de la ingeniería dedica cuarenta minutos a la hoja de ruta del producto y tres a la diapositiva que dice que a la empresa le quedan ocho meses de caja. En el segundo, un consejero delegado que hizo carrera en ventas puede nombrar cada operación del pipeline y nunca ha preguntado qué margen deja ninguna. Ninguno de los dos es tonto. Los dos hacen lo que hace la mente humana: mirar con más atención la parte del mundo que ya entienden, y encontrar ahí la confirmación de que todo va bien."
            )}
          </p>
          <p>
            {tr("Nobody explained why better than ", "Nadie explicó mejor por qué que ")}
            <a href="https://en.wikipedia.org/wiki/Daniel_Kahneman" className={ext} target="_blank" rel="noopener noreferrer">Daniel Kahneman</a>
            {tr(
              ", the psychologist who won the Nobel prize in economics in 2002 for work done largely with Amos Tversky, and who died in 2024. His ideas are not a management fad. They are the closest thing we have to a user manual for the mind that sits at the top of every company.",
              ", el psicólogo que ganó el Nobel de Economía en 2002 por un trabajo hecho en buena parte con Amos Tversky, y que murió en 2024. Sus ideas no son una moda de gestión. Son lo más parecido que tenemos a un manual de instrucciones de la mente que se sienta en lo más alto de cada empresa."
            )}
          </p>

          <h2 className={h2}>{tr("What you see is all there is", "Lo que ves es todo lo que hay")}</h2>
          <p>
            {tr(
              "In Thinking, Fast and Slow (2011) Kahneman describes two ways of thinking. System 1 is fast, automatic and confident; System 2 is slow, effortful and lazy — it only checks System 1's work when it has to. System 1 builds the most coherent story it can from whatever information is in front of it, and it does not notice what is missing. Kahneman's shorthand for this was “what you see is all there is”.",
              "En Pensar rápido, pensar despacio (2011) Kahneman describe dos formas de pensar. El Sistema 1 es rápido, automático y seguro de sí mismo; el Sistema 2 es lento, costoso y perezoso: solo revisa el trabajo del Sistema 1 cuando no le queda más remedio. El Sistema 1 construye la historia más coherente que puede con la información que tiene delante, y no se da cuenta de lo que falta. Kahneman lo resumía en inglés con unas siglas, WYSIATI: lo que ves es todo lo que hay."
            )}
          </p>
          <p>
            {tr(
              "For an executive, what is in front of them is mostly their own field. The engineer sees the product, the salesperson sees the pipeline, the finance director sees the numbers. Each gets a story that feels complete, because the pieces they cannot see never ask to be noticed. The confidence comes from how well the story hangs together, not from how much of the business it covers.",
              "Para un directivo, lo que tiene delante es sobre todo su propio campo. El ingeniero ve el producto, el comercial ve el pipeline, el director financiero ve los números. Cada uno se queda con una historia que parece completa, porque las piezas que no ve nunca piden que alguien se fije en ellas. La seguridad sale de lo bien que encaja la historia, no de cuánta parte del negocio cubre."
            )}
          </p>

          <h2 className={h2}>{tr("Confirmation bias: testing only what you hope is true", "El sesgo de confirmación: comprobar solo lo que esperas que sea verdad")}</h2>
          <p>
            {tr(
              "In 1960 the psychologist Peter Wason gave people three numbers — 2, 4, 6 — and asked them to discover the rule behind them by proposing other triples. Most guessed “even numbers going up by two” and then tested 8-10-12, 20-22-24, and so on. Every answer came back “yes”, so they grew more certain. Few tried a triple that could prove them wrong, such as 1-2-3. The real rule was simply “any three rising numbers”.",
              "En 1960 el psicólogo Peter Wason daba a la gente tres números (2, 4, 6) y le pedía descubrir la regla que los unía proponiendo otros tríos. La mayoría suponía «pares que suben de dos en dos» y probaba 8-10-12, 20-22-24 y así. Todas las respuestas eran «sí», así que cada vez estaban más seguros. Pocos probaban un trío que pudiera desmentirles, como 1-2-3. La regla real era simplemente «tres números cualesquiera en orden creciente»."
            )}
          </p>
          <p>
            {tr(
              "Companies run this experiment every month. The dashboard is designed by the person whose beliefs it is meant to test, so it measures the things they already think matter. The sales-led CEO tracks bookings, which keep going up, and never sees the payment terms that are draining the cash. Every report says “yes”. None was built to say “no”.",
              "Las empresas repiten este experimento cada mes. El cuadro de mando lo diseña la persona cuyas creencias debería poner a prueba, así que mide lo que ya cree que importa. El consejero delegado que viene de ventas sigue los pedidos, que no paran de subir, y nunca ve las condiciones de cobro que están vaciando la caja. Todos los informes dicen «sí». Ninguno se construyó para decir «no»."
            )}
          </p>

          <h2 className={h2}>{tr("Why expertise makes it worse, not better", "Por qué la experiencia lo empeora, no lo mejora")}</h2>
          <p>
            {tr(
              "You would expect experienced people to be better at this. Often they are worse, and Kahneman explained why in a 2009 paper written with Gary Klein, a researcher who had spent years defending expert intuition. They agreed that intuition can be trusted only when two things hold: the environment is regular enough to be learned, and the person has had long practice with quick, clear feedback. A seasoned engineer’s instinct about code passes both tests. The same engineer’s instinct about pricing, a property lease or working capital passes neither.",
              "Uno esperaría que la gente con experiencia lo hiciera mejor. A menudo lo hace peor, y Kahneman explicó por qué en un artículo de 2009 escrito con Gary Klein, un investigador que llevaba años defendiendo la intuición de los expertos. Coincidieron en que la intuición solo es fiable cuando se cumplen dos cosas: el entorno es lo bastante regular como para aprenderlo, y la persona ha practicado mucho tiempo con una respuesta rápida y clara. El instinto de una ingeniera veterana sobre el código pasa las dos pruebas. El instinto de esa misma ingeniera sobre precios, un contrato de alquiler o el circulante no pasa ninguna."
            )}
          </p>
          <p>
            {tr(
              "The trouble is that the confidence travels and the skill does not. Founders are especially exposed. The expertise that built the product is real, and it got them this far, so it becomes the lens for everything. But startups rarely die of the thing the founder is good at. They die of what sits around it: cash that runs out before the next round, a market that was smaller than the plan, a contract nobody read properly, a key hire who was wrong. Those are exactly the areas the founder’s story leaves out.",
              "El problema es que la seguridad viaja y la habilidad no. Los fundadores están especialmente expuestos. La experiencia que construyó el producto es real y les ha traído hasta aquí, así que se convierte en la lente para todo. Pero las startups rara vez mueren de aquello en lo que el fundador es bueno. Mueren de lo que lo rodea: la caja que se acaba antes de la siguiente ronda, un mercado más pequeño que el del plan, un contrato que nadie leyó bien, un fichaje clave que no era el adecuado. Justo las áreas que la historia del fundador deja fuera."
            )}
          </p>
          <p>
            {tr("Companies do it too. ", "Las empresas también lo hacen. ")}
            <Link href="/blog/peter-lynch-invest-in-what-you-know" className={ext}>Peter Lynch</Link>
            {tr(
              " had a word for it: diworsification. Flush with cash and confident after succeeding in one business, a company buys others it doesn’t understand, usually at a high price, and spends years regretting it. Lynch built a career on investing in what you know; diworsification is what happens when the confidence of knowing one business is spent on another.",
              " tenía una palabra para ello: diworsification, algo así como «diempeoración». Con caja de sobra y segura de sí misma tras triunfar en un negocio, una empresa compra otros que no entiende, normalmente caros, y pasa años lamentándolo. Lynch construyó su carrera invirtiendo en lo que conocía; la «diempeoración» es lo que pasa cuando la seguridad de conocer un negocio se gasta en otro."
            )}
          </p>

          <h2 className={h2}>{tr("The insecure executive pays for agreement", "El directivo inseguro paga para que le den la razón")}</h2>
          <p>
            {tr(
              "There is a second, more expensive version of the same bias. Where executives feel strong, they discount the professionals around them. Where they feel weak, they do the opposite: they spend heavily — but not to learn. They spend to be reassured.",
              "Hay una segunda versión del mismo sesgo, y es más cara. Donde los directivos se sienten fuertes, restan valor a los profesionales que tienen alrededor. Donde se sienten débiles, hacen lo contrario: gastan mucho, pero no para aprender. Gastan para quedarse tranquilos."
            )}
          </p>
          <p>
            {tr(
              "You can recognise it. The leader who is uneasy about finance hires a famous firm to bless a forecast they have already decided to believe. The one who doesn’t understand technology buys the most expensive platform, because a big brand feels like protection. The adviser who gets rehired is the one whose report said what the board hoped. The tell is in the brief: when the question sent to the consultant already contains the answer, the company is not buying advice. It is buying an echo, at consultancy rates — and with a famous name on it, the echo becomes very hard to argue with.",
              "Se reconoce fácilmente. La directiva a la que las finanzas le incomodan contrata a una firma famosa para que bendiga una previsión que ya había decidido creerse. El que no entiende de tecnología compra la plataforma más cara, porque una gran marca parece una protección. El asesor al que se vuelve a contratar es aquel cuyo informe dijo lo que el consejo esperaba. La pista está en el encargo: cuando la pregunta que se le manda al consultor ya contiene la respuesta, la empresa no está comprando consejo. Está comprando un eco, a precio de consultoría, y con un nombre famoso encima ese eco se vuelve muy difícil de discutir."
            )}
          </p>
        </div>

        <figure className="not-prose my-8">
          <div className="grid sm:grid-cols-2 gap-4">
            {modes.map((m) => (
              <div key={m.title} className={`bg-[#0d1426] border ${m.tone} rounded-xl p-5`}>
                <p className="text-white font-semibold mb-2">{m.title}</p>
                <p className="text-gray-400 text-sm italic mb-3">{m.feels}</p>
                <p className="text-gray-300 text-sm leading-relaxed mb-3">{m.does}</p>
                <p className="text-xs uppercase tracking-wider text-gray-500">{tr("The cost", "El coste")}</p>
                <p className="text-gray-200 text-sm">{m.costs}</p>
              </div>
            ))}
          </div>
          <figcaption className="text-xs text-gray-500 mt-3">
            {tr(
              "Two ways of not listening. In both, the professional’s judgement never actually reaches the decision.",
              "Dos formas de no escuchar. En las dos, el criterio del profesional nunca llega de verdad a la decisión."
            )}
          </figcaption>
        </figure>

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <h2 className={h2}>{tr("The inside view: even Kahneman fell for it", "La visión desde dentro: hasta Kahneman cayó")}</h2>
          <p>
            {tr(
              "Kahneman told a story against himself. In the 1970s he led a team writing a decision-making course for Israeli high schools. A year in, he asked everyone how long they thought it would take to finish; the answers clustered around two years. Then he asked the curriculum expert on the team how long similar projects had taken elsewhere. After a pause, the expert admitted that about 40% never finished at all, and that none he knew of had taken less than seven years. The team carried on anyway. The course took eight years, and by then nobody used it.",
              "Kahneman contaba una historia en su contra. En los años setenta dirigía un equipo que escribía un curso sobre toma de decisiones para los institutos israelíes. Al cabo de un año preguntó a todos cuánto creían que tardarían en terminar; las respuestas rondaban los dos años. Luego preguntó al experto en planes de estudio del equipo cuánto habían tardado proyectos parecidos en otros sitios. Tras una pausa, el experto reconoció que alrededor del 40% no se había terminado nunca, y que ninguno de los que conocía había tardado menos de siete años. El equipo siguió adelante igualmente. El curso tardó ocho años, y para entonces nadie lo usaba."
            )}
          </p>
          <p>
            {tr(
              "He called it the inside view: judging your own plan by its details, its people and your hopes, instead of starting from what usually happens to plans like it. Every business plan I have reviewed was written from the inside. The outside view — the base rate — is usually sitting with someone else in the building: the finance person who has seen how long sales cycles really are, the lawyer who knows how often this clause causes trouble, the operations manager who knows what the last expansion actually cost.",
              "Lo llamó la visión desde dentro: juzgar tu propio plan por sus detalles, su gente y tus esperanzas, en lugar de empezar por lo que suele pasarles a planes parecidos. Todos los planes de negocio que he revisado estaban escritos desde dentro. La visión desde fuera (la tasa base) suele tenerla otra persona en el mismo edificio: la persona de finanzas que ha visto cuánto duran de verdad los ciclos de venta, la abogada que sabe cuántas veces da problemas esa cláusula, el responsable de operaciones que sabe lo que costó de verdad la última expansión."
            )}
          </p>

          <h2 className={h2}>{tr("Humility is a skill, not a mood", "La humildad es una habilidad, no un estado de ánimo")}</h2>
          <p>
            {tr(
              "The most humbling part of Kahneman’s work is that knowing about biases does not cure them. He said openly that decades of studying them had not made his own intuitions much better. His conclusion was practical: individuals are poor at catching their own errors, but organisations can be designed to catch them — if the people in them are allowed to speak. He practised it, too. Instead of attacking researchers who disagreed with him, he wrote papers with them, an approach he called adversarial collaboration. The 2009 paper with Klein came out of exactly that.",
              "Lo que más baja los humos de la obra de Kahneman es que conocer los sesgos no los cura. Él mismo decía abiertamente que décadas estudiándolos no habían mejorado mucho sus propias intuiciones. Su conclusión era práctica: las personas detectan mal sus propios errores, pero las organizaciones pueden diseñarse para detectarlos, siempre que se deje hablar a quienes trabajan en ellas. Y lo practicaba. En lugar de atacar a los investigadores que no estaban de acuerdo con él, escribía artículos con ellos, algo que llamó colaboración adversarial. El artículo de 2009 con Klein salió precisamente de ahí."
            )}
          </p>
          <p>
            {tr(
              "That is what humility means at the top of a company. Not self-doubt, and not modesty for show, but a working habit: assuming your view is incomplete and going looking for the missing piece. It also means valuing the professionals who hold it. A good finance director, lawyer or engineer is not there to agree with you. Their whole value is that they see what you can’t. When the finance person says the runway is seven months, not fourteen, they are handing you the most useful sentence you will hear that quarter. The right response is not to find a second opinion that says fourteen.",
              "Eso es lo que significa la humildad en la cúpula de una empresa. No es inseguridad, ni modestia de cara a la galería, sino un hábito de trabajo: dar por hecho que tu visión está incompleta e ir a buscar la pieza que falta. Y también significa valorar a los profesionales que la tienen. Una buena directora financiera, un abogado o una ingeniera no están ahí para darte la razón. Todo su valor está en que ven lo que tú no ves. Cuando la persona de finanzas dice que la caja da para siete meses, no para catorce, te está dando la frase más útil que vas a oír ese trimestre. La respuesta correcta no es buscar una segunda opinión que diga catorce."
            )}
          </p>
        </div>

        <div className="bg-blue-600/10 border border-blue-700/30 rounded-xl p-6 my-8">
          <p className="text-blue-300 text-sm font-semibold mb-2">{tr("Habits that catch the bias before it costs you", "Hábitos que cazan el sesgo antes de que te cueste dinero")}</p>
          <ul className="text-gray-300 text-sm leading-relaxed space-y-1 list-disc pl-5">
            <li>{tr("Before a big decision, write down what evidence would change your mind. If nothing would, that is the warning.", "Antes de una gran decisión, apunta qué prueba te haría cambiar de opinión. Si ninguna lo haría, esa es la alarma.")}</li>
            <li>{tr("Run a premortem (Klein’s idea, which Kahneman loved): imagine it is a year later and the plan failed — what went wrong?", "Haz un premortem (idea de Klein que a Kahneman le encantaba): imagina que ha pasado un año y el plan ha fracasado. ¿Qué salió mal?")}</li>
            <li>{tr("Start every forecast from the outside view: how did similar projects, launches or hires actually turn out?", "Empieza cada previsión desde fuera: ¿cómo salieron de verdad proyectos, lanzamientos o fichajes parecidos?")}</li>
            <li>{tr("Brief advisers with a question, never with the answer you want — and pay for challenge, not comfort.", "Encarga a los asesores una pregunta, nunca la respuesta que quieres, y paga por que te lleven la contraria, no por quedarte tranquilo.")}</li>
            <li>{tr("Give the uncomfortable topics a fixed slot on every board agenda: cash, risk, the customers who pay late.", "Dale un hueco fijo en cada orden del día del consejo a los temas incómodos: la caja, el riesgo, los clientes que pagan tarde.")}</li>
            <li>{tr("Hire for your gaps — and then let those people finish their sentences.", "Contrata para cubrir tus huecos, y luego deja que esas personas terminen sus frases.")}</li>
          </ul>
        </div>

        <div className="prose prose-invert prose-sm max-w-none text-gray-300 space-y-6">
          <p>
            {tr(
              "None of this asks leaders to know everything. It asks the opposite: to accept that they can’t, and to build a company where the people who know the other half are heard before the money is spent, not after. Kahneman spent fifty years showing how confidently we get things wrong. The executives worth following are the ones who took the lesson personally.",
              "Nada de esto pide a los líderes que lo sepan todo. Pide justo lo contrario: aceptar que no pueden, y construir una empresa en la que a quienes conocen la otra mitad se les escuche antes de gastar el dinero, no después. Kahneman pasó cincuenta años demostrando con cuánta seguridad nos equivocamos. Los directivos a los que merece la pena seguir son los que se tomaron la lección como algo personal."
            )}
          </p>
          <p>
            {tr("If this rang a bell, ", "Si esto te ha sonado, ")}
            <Link href="/blog/control-is-the-whole-game" className={ext}>
              {tr("Control Is the Whole Game", "Control es todo el partido")}
            </Link>
            {tr(
              " is about being the one finance person between the executives and the numbers, and ",
              " habla de ser la única persona de finanzas entre los directivos y los números, y "
            )}
            <Link href="/blog/bootstrapping-runway" className={ext}>
              {tr("the guide to runway", "la guía sobre la caja disponible")}
            </Link>
            {tr(" is the outside view on how long the money lasts.", " es la visión desde fuera de cuánto dura el dinero.")}
          </p>
        </div>

        <div className="mt-14 bg-[#0d1426] border border-blue-700/40 rounded-xl p-8 text-center">
          <h3 className="text-xl font-bold mb-2">{tr("Look at the half you don’t usually see", "Mira la mitad que normalmente no ves")}</h3>
          <p className="text-gray-400 text-sm mb-6">
            {tr(
              "A 13-week cash flow forecast and a break-even analysis are the quickest way to test a plan from the outside. Free, no signup.",
              "Una previsión de caja a 13 semanas y un análisis de punto muerto son la forma más rápida de poner a prueba un plan desde fuera. Gratis, sin registro."
            )}
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <Link href="/tools/cash-flow" className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-3 rounded-lg transition inline-block">
              {tr("Cash flow forecast", "Previsión de caja")}
            </Link>
            <Link href="/tools/break-even" className="border border-gray-600 hover:border-blue-500 text-gray-200 font-semibold px-6 py-3 rounded-lg transition inline-block">
              {tr("Break-even analysis", "Punto muerto")}
            </Link>
          </div>
        </div>

        <p className="text-gray-600 text-xs mt-8 text-center">
          {tr("Sources: ", "Fuentes: ")}
          {tr(
            "Daniel Kahneman, Thinking, Fast and Slow (2011) — the two systems, “what you see is all there is”, and the curriculum story (chapter 23); Kahneman & Klein, “Conditions for intuitive expertise: a failure to disagree”, American Psychologist (2009); P. C. Wason, “On the failure to eliminate hypotheses in a conceptual task”, Quarterly Journal of Experimental Psychology (1960). The two board meetings at the top are illustrations, not real companies. This article is for informational purposes only and does not constitute financial advice.",
            "Daniel Kahneman, Pensar rápido, pensar despacio (2011): los dos sistemas, WYSIATI y la historia del curso (capítulo 23); Kahneman y Klein, «Conditions for intuitive expertise: a failure to disagree», American Psychologist (2009); P. C. Wason, «On the failure to eliminate hypotheses in a conceptual task», Quarterly Journal of Experimental Psychology (1960). Los dos consejos del principio son ejemplos ilustrativos, no empresas reales. Este artículo es solo informativo y no constituye asesoramiento financiero."
          )}
        </p>
      </BlogArticleShell>
    </main>
  );
}
