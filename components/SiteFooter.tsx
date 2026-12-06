import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { AUDIENCE_KEYS, AUDIENCES, audienceSlugs, type CatalogEntry } from "@/lib/audiences";
import ContactLink from "./ContactLink";
import FooterSignup from "./FooterSignup";

// The site-wide footer (2026-12-06). Two jobs:
// - SEO: every page links every tool, both hubs and the learning pages in plain
//   HTML, in the page's own language (next-intl's Link), so crawlers reach the
//   whole site from any page. Before, only the homepage had a footer.
// - The newsletter: a sign-up box on every page without one of its own
//   (FooterSignup) — tool and company pages get most visits and had none.

export default async function SiteFooter() {
  const t = await getTranslations("footer");
  const tn = await getTranslations("nav");
  const th = await getTranslations("home");
  const ta = await getTranslations("audiences");
  const tm = await getTranslations("mcp");
  const tc = await getTranslations("tools");
  const catalog = tc.raw("catalog") as Record<string, CatalogEntry>;

  const columns = AUDIENCE_KEYS.map((audience) => ({
    key: audience,
    title: ta(`${audience}.nav`),
    hub: AUDIENCES[audience].href,
    links: audienceSlugs(audience).map((slug) => ({ href: `/tools/${slug}`, label: catalog[slug].name })),
  }));

  const learn = [
    { href: "/blog", label: tn("blog") },
    { href: "/observer", label: tn("observer") },
    { href: "/glossary", label: tn("glossary") },
    { href: "/quiz", label: tn("quiz") },
    { href: "/mcp", label: tm("navLabel") },
  ];

  const linkClass = "text-gray-500 hover:text-gray-200 transition";

  return (
    <footer className="bg-[#0a0f1e] text-white border-t border-gray-800">
      <FooterSignup />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-2 md:grid-cols-4 gap-x-8 gap-y-10 text-sm">
        {columns.map((col) => (
          <div key={col.key}>
            <Link href={col.hub} className="text-gray-200 font-semibold hover:text-white transition">
              {col.title}
            </Link>
            <ul className="mt-3 space-y-2">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={linkClass}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div>
          <p className="text-gray-200 font-semibold">{t("learn")}</p>
          <ul className="mt-3 space-y-2">
            {learn.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={linkClass}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-gray-200 font-semibold">{t("site")}</p>
          <ul className="mt-3 space-y-2">
            <li><Link href="/tools" className={linkClass}>{t("allTools")}</Link></li>
            <li><Link href="/about" className={linkClass}>{t("about")}</Link></li>
            <li><ContactLink className={linkClass}>{t("contact")}</ContactLink></li>
            <li>
              <a href="https://twitter.com/financeplots" target="_blank" rel="noopener noreferrer" className={linkClass}>
                X (Twitter)
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-gray-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-center sm:text-left">
            <Link href="/" className="text-white font-bold text-lg">
              Finance<span className="text-blue-400">Plots</span>
            </Link>
            <p className="text-gray-500 text-xs mt-1">{th("footerTagline")}</p>
          </div>
          <p className="text-gray-600 text-xs">{th("footerCopyright")}</p>
        </div>
      </div>
    </footer>
  );
}
