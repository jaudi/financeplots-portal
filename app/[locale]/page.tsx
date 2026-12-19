import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-metadata";
import { Link } from "@/i18n/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDuration, formatEditionDate, listEditions, MOODS } from "@/lib/observer";
import { toolCount } from "@/lib/audiences";
import { UNIVERSE_SCREENS } from "@/lib/universe";
import { MCP_TOOL_NAMES, type McpToolName } from "@/lib/mcp-tools";
import AudienceDoors from "@/components/AudienceDoors";
import HeroSearch from "@/components/HeroSearch";
import HeroSnowflake from "@/components/HeroSnowflake";
import ToolFinderChat from "@/components/ToolFinderChat";
import ContactLink from "@/components/ContactLink";
import ObserverSignup from "@/components/ObserverSignup";
import { TAX_YEAR } from "@/lib/calculators";
import { BASE } from "@/lib/page-metadata";

// The homepage, laid out as a landing page (2026-10-03): one promise and one
// action above the fold, then proof, what's new (2026-12-18), the two audiences, the weekly writing with
// its sign-up (moved up 2026-12-06), what makes the site different, then why to
// trust the numbers and common questions (2026-12-18, for search: author,
// sources, FAQPage).
// Copy lives in the `home` namespace of the message files.
//
// UK MAR (CLAUDE.md): the homepage names no share. The hero snowflake is an
// illustration with invented positions, the search suggests nothing until the
// visitor types, and no example uses a real ticker.

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "home" });
  return pageMetadata({ title: t("metaTitle"), description: t("metaDescription"), path: "", locale, localized: true });
}

// The connector tools named on the homepage's chat card; the rest are "+ N more".
const MCP_SHOWN: McpToolName[] = ["take_home_pay", "company_snowflake", "business_valuation", "loan_repayment", "us_macro_indicators"];

type Article = {
  slug: string;
  title: string;
  date: string;
  description: string;
  tag: string;
};

const TAG_COLORS: Record<string, string> = {
  "Corporate Finance": "text-blue-400",
  "Finanzas Corporativas": "text-blue-400",
  "Valuation": "text-purple-400",
  "Valoración": "text-purple-400",
  "Small Business Finance": "text-yellow-400",
  "Finanzas para Pymes": "text-yellow-400",
  "Personal Finance": "text-green-400",
  "Finanzas Personales": "text-green-400",
  "Startup Finance": "text-orange-400",
  "Finanzas para Startups": "text-orange-400",
  "Analysis": "text-gray-400",
  "Análisis": "text-gray-400",
  "Opinion": "text-red-400",
  "Opinión": "text-red-400",
  "Tutorial": "text-teal-400",
  "Tutorial (es)": "text-teal-400",
  "Guide": "text-purple-400",
  "Guía": "text-purple-400",
};

export default async function Home() {
  const t = await getTranslations("home");
  const tBlog = await getTranslations("blog");

  const articles = tBlog.raw("articles") as Article[];
  const recent = articles.slice(0, 3);
  const totalArticles = articles.length;
  const [observer] = listEditions();
  const locale = await getLocale();
  const dateLocale = locale === "es" ? "es-ES" : "en-GB";
  const faq = t.raw("faq") as { q: string; a: string }[];
  const sources = (t.raw("trustSources") as string[]).map((s) => s.replace("{taxYear}", TAX_YEAR));
  // FAQPage markup for the questions shown below, word for word (Google only
  // accepts it for questions visible on the page).
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    url: `${BASE}${locale === "es" ? "/es" : ""}`,
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };

  const features = [
    { icon: "❄️", title: t("feature1Title"), desc: t("feature1Desc"), href: "/tools/stocks", cta: t("feature1Cta") },
    { icon: "📐", title: t("feature2Title"), desc: t("feature2Desc"), href: "/tools", cta: t("feature2Cta") },
    { icon: "🎓", title: t("feature3Title"), desc: t("feature3Desc"), href: "/blog", cta: t("feature3Cta") },
  ];

  return (
    <main className="min-h-screen bg-[#0a0f1e] text-white">

      {/* ── Hero: one promise, one action ── */}
      <section className="relative px-4 sm:px-6 pt-28 md:pt-32 pb-12 overflow-hidden">
        <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-[900px] h-[500px] bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative max-w-6xl mx-auto grid lg:grid-cols-[1.05fr_1fr] gap-10 items-center">
          <div>
            <p className="text-sm text-gray-300 leading-relaxed max-w-xl mb-5">
              {t.rich("heroAbout", { b: (chunks) => <strong className="text-white font-semibold">{chunks}</strong> })}
            </p>
            <p className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-blue-300 bg-blue-500/10 border border-blue-500/25 rounded-full px-3.5 py-1.5 mb-6">
              {t("heroEyebrow")}
            </p>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold leading-[1.05] tracking-tight mb-5">
              {t("heroLine1")}{" "}
              <span className="bg-gradient-to-r from-blue-400 to-indigo-300 bg-clip-text text-transparent">{t("heroLine2")}</span>
            </h1>
            <p className="text-gray-400 text-lg leading-relaxed mb-8 max-w-xl">{t("heroSub")}</p>

            <HeroSearch label={t("heroSearchLabel")} placeholder={t("heroSearchPlaceholder")} cta={t("heroSearchCta")} />

            <p className="text-sm text-gray-400 mt-6">
              {t("heroOr")}{" "}
              <Link href="/tools/personal" className="text-blue-400 hover:text-blue-300 font-semibold">{t("heroForYou")}</Link>
              {" · "}
              <Link href="/tools/business" className="text-green-400 hover:text-green-300 font-semibold">{t("heroForCompany")}</Link>
            </p>
          </div>

          <HeroSnowflake caption={t("heroSnowflakeCaption")} />
        </div>

        {/* Proof strip */}
        <dl className="relative max-w-6xl mx-auto mt-12 grid grid-cols-2 md:grid-cols-4 gap-px bg-gray-800/60 border border-gray-800 rounded-2xl overflow-hidden">
          {[
            [String(toolCount()), t("proofTools")],
            ["0", t("proofSignup")],
            [String(UNIVERSE_SCREENS.length), t("proofIndices")],
            [String(totalArticles), t("proofArticles")],
          ].map(([value, label]) => (
            <div key={label} className="flex flex-col bg-[#0b1122] px-5 py-4">
              <dt className="text-gray-500 text-xs uppercase tracking-wider order-2">{label}</dt>
              <dd className="text-2xl md:text-3xl font-extrabold text-white order-1">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ── What's new: the latest tool, right under the promise (2026-12-18).
          Swap the copy in `home.new*` when the next tool ships. ── */}
      <section className="px-4 sm:px-6 pt-4 pb-4">
        <div className="max-w-6xl mx-auto">
          <Link
            href="/tools/cfo-pack"
            className="group grid lg:grid-cols-[1.3fr_1fr] gap-6 lg:gap-10 items-center bg-gradient-to-br from-emerald-900/25 via-[#0d1426] to-[#0d1426] border border-emerald-700/40 hover:border-emerald-500/70 rounded-2xl p-6 md:p-8 transition"
          >
            <div>
              <div className="flex items-center gap-3 mb-3 flex-wrap">
                <p className="text-emerald-400 text-xs font-bold uppercase tracking-widest">{t("newLabel")}</p>
                <span className="text-[10px] font-bold uppercase tracking-wider border border-amber-500/40 bg-amber-500/15 text-amber-300 px-2 py-0.5 rounded-full">
                  {t("newBadge")}
                </span>
                <span className="text-gray-500 text-xs">{t("newDate")}</span>
              </div>
              <h2 className="text-2xl md:text-3xl font-extrabold mb-3 group-hover:text-emerald-300 transition">{t("newTitle")}</h2>
              <p className="text-gray-400 leading-relaxed mb-4">{t("newDesc")}</p>
              <p className="text-gray-500 text-sm">🔒 {t("newPrivacy")}</p>
            </div>
            <div>
              <ul className="flex flex-wrap gap-2 mb-6">
                {(t.raw("newOutputs") as string[]).map((o) => (
                  <li key={o} className="text-sm text-gray-200 bg-black/25 border border-gray-700/70 rounded-lg px-3 py-1.5">{o}</li>
                ))}
              </ul>
              <span className="inline-block bg-emerald-500 group-hover:bg-emerald-400 text-[#0a0f1e] font-bold px-6 py-3 rounded-xl transition">
                {t("newCta")} →
              </span>
            </div>
          </Link>
          {/* A smaller second card for an update to an existing tool (2026-12-19). */}
          <Link
            href={{ pathname: "/tools/lending", query: { tab: "compare" } }}
            className="group mt-4 flex flex-col md:flex-row md:items-center gap-4 md:gap-8 bg-[#0d1426] border border-blue-700/40 hover:border-blue-500/70 rounded-2xl p-5 md:p-6 transition"
          >
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-2 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider border border-blue-500/40 bg-blue-500/15 text-blue-300 px-2 py-0.5 rounded-full">
                  {t("newLoans.badge")}
                </span>
                <span className="text-gray-500 text-xs">{t("newLoans.date")}</span>
              </div>
              <h3 className="text-lg md:text-xl font-bold mb-1 group-hover:text-blue-300 transition">{t("newLoans.title")}</h3>
              <p className="text-gray-400 text-sm leading-relaxed">{t("newLoans.desc")}</p>
            </div>
            <span className="shrink-0 self-start md:self-center bg-blue-600 group-hover:bg-blue-500 text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition">
              {t("newLoans.cta")} →
            </span>
          </Link>
        </div>
      </section>

      {/* ── Two audiences ── */}
      <section className="px-4 sm:px-6 py-16">
        <div className="max-w-6xl mx-auto">
          <p className="text-blue-400 text-xs font-bold uppercase tracking-widest text-center mb-3">{t("doorsLabel")}</p>
          <h2 className="text-3xl md:text-4xl font-extrabold text-center mb-3">{t("doorsTitle")}</h2>
          <p className="text-gray-400 text-center mb-10 max-w-2xl mx-auto">{t("doorsSub")}</p>
          <AudienceDoors />
        </div>
      </section>

      {/* ── The Observer: latest weekly edition, and the sign-up ──
          Moved up under the two doors (2026-12-06): it sat six screens down,
          below the game and the features, where few visitors scroll. */}
      {observer && (
        <section className="px-4 sm:px-6 py-16">
          <div className="max-w-6xl mx-auto">
            <div className="flex items-end justify-between mb-6 flex-wrap gap-4">
              <div>
                <p className="text-blue-400 text-xs font-bold uppercase tracking-widest mb-2">{t("observerLabel")}</p>
                <h2 className="text-3xl font-bold">{t("observerTitle")}</h2>
              </div>
              <Link href="/observer" className="text-blue-400 hover:text-blue-300 text-sm font-semibold transition">
                {t("observerAll")} →
              </Link>
            </div>

            <Link
              href={`/observer/${observer.slug}`}
              className="block bg-gradient-to-br from-blue-900/40 to-indigo-900/20 border border-blue-700/40 hover:border-blue-500 rounded-2xl p-7 md:p-8 transition group"
            >
              <div className="flex items-center gap-3 mb-4 flex-wrap">
                <span className="text-xs bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2.5 py-0.5 rounded-full font-semibold">
                  {t("observerLatest")}
                </span>
                <span className="text-gray-400 text-xs">{observer.special
                    ? `${observer.special} · ${formatEditionDate(observer.date, dateLocale)}`
                    : t("observerWeekOf", { date: formatEditionDate(observer.date, dateLocale) })}</span>
                {observer.audio && (
                  <span className="text-gray-400 text-xs">· 🎧 {formatDuration(observer.audio.durationSeconds)}</span>
                )}
              </div>
              <h3 className="text-2xl md:text-3xl font-extrabold leading-tight mb-3 group-hover:text-blue-300 transition">
                {observer.title}
              </h3>
              <p className="text-gray-400 leading-relaxed mb-6">{observer.dek}</p>

              <div className="grid md:grid-cols-3 gap-3 mb-6">
                {observer.regions.map((r) => (
                  <div key={r.region} className="bg-black/20 border border-gray-800 rounded-xl p-4">
                    <p className="text-gray-500 text-[11px] uppercase tracking-wider mb-1">
                      {r.region === "Euro" ? "Euro area" : r.region === "US" ? "United States" : "Asia"}
                    </p>
                    <p className="text-gray-200 text-sm font-semibold leading-snug">{r.headline}</p>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                  <span className="text-gray-500 text-xs">{t("observerMood")}</span>
                  <div className="flex gap-1">
                    {MOODS.map((m) => (
                      <span key={m} className={`w-6 h-1.5 rounded-full ${m === observer.mood.label ? "bg-blue-400" : "bg-gray-700"}`} />
                    ))}
                  </div>
                  <span className="text-white text-sm font-semibold">{observer.mood.label}</span>
                </div>
                <span className="text-blue-400 text-sm font-semibold">{t("observerCta")}</span>
              </div>
            </Link>

            <p className="mt-4 text-gray-600 text-xs">{t("observerDisclaimer")}</p>

            {/* The sign-up right under the edition it sends (it used to be a
                small link to /observer#subscribe, one click further away). */}
            <ObserverSignup variant="newsletter" placement="home" id="subscribe" className="mt-8" />
          </div>
        </section>
      )}

      {/* ── A break: the Bull or Bear game ── */}
      <section className="px-4 sm:px-6 pb-16">
        <Link
          href="/tools/bull-or-bear"
          className="group max-w-4xl mx-auto flex flex-col sm:flex-row items-center gap-5 sm:gap-8 bg-gradient-to-r from-emerald-900/30 via-[#0d1426] to-rose-900/30 border border-gray-800 hover:border-amber-500/60 rounded-2xl px-6 py-7 sm:px-10 transition"
        >
          <div className="text-5xl shrink-0 group-hover:scale-110 transition" aria-hidden>🐂🐻</div>
          <div className="flex-1 text-center sm:text-left">
            <p className="text-amber-400 text-xs font-bold uppercase tracking-widest mb-1">{t("gameLabel")}</p>
            <h2 className="text-xl md:text-2xl font-extrabold mb-1">{t("gameTitle")}</h2>
            <p className="text-gray-400 text-sm">{t("gameDesc")}</p>
          </div>
          <span className="shrink-0 bg-amber-500 group-hover:bg-amber-400 text-[#0a0f1e] font-bold px-6 py-3 rounded-xl transition">{t("gameCta")}</span>
        </Link>
      </section>

      {/* ── What makes it different ── */}
      <section className="px-4 sm:px-6 py-16 bg-[#0d1426] border-y border-gray-800/60">
        <div className="max-w-6xl mx-auto">
          <p className="text-blue-400 text-xs font-bold uppercase tracking-widest text-center mb-3">{t("whyLabel")}</p>
          <h2 className="text-3xl md:text-4xl font-extrabold text-center mb-12">{t("whyTitle")}</h2>
          <div className="grid md:grid-cols-3 gap-5">
            {features.map((f) => (
              <Link key={f.title} href={f.href} className="group flex flex-col bg-[#0a0f1e] border border-gray-800 hover:border-blue-600/60 rounded-2xl p-7 transition">
                <span className="text-3xl mb-4">{f.icon}</span>
                <h3 className="text-xl font-bold mb-2 group-hover:text-blue-300 transition">{f.title}</h3>
                <p className="text-gray-400 text-sm leading-relaxed mb-6">{f.desc}</p>
                <span className="mt-auto text-blue-400 text-sm font-semibold">{f.cta}</span>
              </Link>
            ))}
          </div>

          {/* Inside Claude: the connector, shown as a conversation */}
          <div className="mt-12 grid lg:grid-cols-2 gap-8 items-center bg-gradient-to-br from-orange-500/10 to-blue-600/5 border border-orange-500/20 rounded-2xl p-7 md:p-10">
            <div>
              <p className="text-orange-300 text-xs font-bold uppercase tracking-widest mb-3">{t("mcpLabel")}</p>
              <h2 className="text-2xl md:text-3xl font-extrabold mb-3">{t("mcpTitle")}</h2>
              <p className="text-gray-400 leading-relaxed mb-6">{t("mcpDesc")}</p>
              <Link href="/mcp" className="inline-block bg-white text-[#0a0f1e] hover:bg-gray-200 font-bold px-6 py-3 rounded-xl transition">
                {t("mcpCta")}
              </Link>
            </div>
            <div className="bg-[#0a0f1e] border border-gray-800 rounded-2xl p-5 space-y-3 text-sm" aria-hidden="true">
              <div className="ml-auto max-w-[85%] bg-blue-600/20 border border-blue-500/30 rounded-2xl rounded-br-sm px-4 py-2.5 text-gray-100">
                {t("mcpChatUser")}
              </div>
              <div className="max-w-[90%] bg-[#111827] border border-gray-800 rounded-2xl rounded-bl-sm px-4 py-3 text-gray-300">
                <p className="text-[11px] text-orange-300 font-semibold mb-1.5">⚙ {t("mcpChatTool")}</p>
                {t("mcpChatReply")}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {MCP_SHOWN.map((name) => (
                  <span key={name} className="font-mono text-[11px] text-gray-400 bg-black/30 border border-gray-800 rounded-md px-2 py-0.5">{name}</span>
                ))}
                <span className="text-[11px] text-gray-500 px-1 py-0.5">{t("mcpChatMore", { count: MCP_TOOL_NAMES.length - MCP_SHOWN.length })}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Latest articles ── */}
      <section className="px-4 sm:px-6 py-16">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-end justify-between mb-8 flex-wrap gap-4">
            <div>
              <p className="text-blue-400 text-xs font-bold uppercase tracking-widest mb-2">{t("blogLabel")}</p>
              <h2 className="text-3xl font-bold">{t("latestArticlesTitle")}</h2>
            </div>
            <Link href="/blog" className="text-blue-400 hover:text-blue-300 text-sm font-semibold transition">
              {t("viewAllArticles", { count: totalArticles })}
            </Link>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            {recent.map((a) => (
              <Link
                key={a.slug}
                href={`/blog/${a.slug}`}
                className="flex flex-col bg-[#111827] border border-gray-800 rounded-2xl p-6 hover:border-blue-700/50 transition group"
              >
                <span className={`text-xs font-bold uppercase tracking-wider ${TAG_COLORS[a.tag] ?? "text-blue-400"}`}>
                  {a.tag}
                </span>
                <h3 className="text-white font-semibold mt-2 mb-2 leading-snug group-hover:text-blue-300 transition">
                  {a.title}
                </h3>
                <p className="text-gray-500 text-sm mb-4 leading-relaxed line-clamp-3">{a.description}</p>
                <span className="mt-auto text-gray-600 text-xs">{a.date}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── Why trust the numbers: author and sources (2026-12-18). Finance is
          "your money or your life" content for search engines, which weigh who
          wrote it and where the figures come from. ── */}
      <section className="px-4 sm:px-6 pb-16">
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-8 bg-[#0d1426] border border-gray-800 rounded-2xl p-7 md:p-10">
          <div>
            <p className="text-blue-400 text-xs font-bold uppercase tracking-widest mb-3">{t("trustLabel")}</p>
            <h2 className="text-2xl md:text-3xl font-extrabold mb-4">{t("trustTitle")}</h2>
            <p className="text-gray-300 leading-relaxed mb-4">{t("trustAuthor")}</p>
            <Link href="/about" className="text-blue-400 hover:text-blue-300 text-sm font-semibold transition">
              {t("trustAuthorCta")} →
            </Link>
            <p className="text-gray-500 text-sm leading-relaxed mt-6">{t("trustNote")}</p>
          </div>
          <div>
            <h3 className="text-white font-bold mb-4">{t("trustSourcesTitle")}</h3>
            <ul className="space-y-2.5">
              {sources.map((s) => (
                <li key={s} className="flex gap-3 text-gray-400 text-sm leading-relaxed">
                  <span className="text-blue-400 shrink-0" aria-hidden="true">✓</span>
                  {s}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ── Common questions ── */}
      <section className="px-4 sm:px-6 pb-16">
        <div className="max-w-3xl mx-auto">
          <p className="text-blue-400 text-xs font-bold uppercase tracking-widest text-center mb-3">{t("faqLabel")}</p>
          <h2 className="text-3xl font-bold text-center mb-8">{t("faqTitle")}</h2>
          <div className="space-y-3">
            {faq.map((f) => (
              <details key={f.q} className="group bg-[#111827] border border-gray-800 rounded-xl px-5 py-4 open:border-gray-700">
                <summary className="cursor-pointer list-none flex justify-between gap-4 text-white font-semibold">
                  <h3 className="text-base">{f.q}</h3>
                  <span className="text-gray-500 group-open:rotate-45 transition" aria-hidden="true">+</span>
                </summary>
                <p className="text-gray-400 text-sm leading-relaxed mt-3">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c") }} />
      </section>

      {/* ── Contact ── */}
      <section id="contact" className="px-4 sm:px-6 pb-20">
        <div className="max-w-3xl mx-auto bg-[#0d1426] border border-gray-800 rounded-2xl p-7 md:p-8 flex flex-col sm:flex-row gap-5 items-start sm:items-center">
          <div className="text-5xl shrink-0">✉️</div>
          <div className="flex-1">
            <p className="text-blue-400 text-xs font-bold uppercase tracking-widest mb-2">{t("contactLabel")}</p>
            <h2 className="text-xl font-bold text-white mb-1">{t("contactTitle")}</h2>
            <p className="text-gray-400 text-sm leading-relaxed">{t("contactDesc")}</p>
          </div>
          <ContactLink className="shrink-0 bg-blue-600 hover:bg-blue-500 text-white font-bold px-6 py-3 rounded-xl transition text-sm">
            {t("contactCtaShort")}
          </ContactLink>
        </div>
      </section>

      <ToolFinderChat />
    </main>
  );
}
