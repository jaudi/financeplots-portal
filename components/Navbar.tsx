"use client";

import { useState, useEffect, useRef, useTransition } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Link, useRouter, usePathname } from "@/i18n/navigation";
import { AUDIENCE_KEYS, AUDIENCES, audienceSlugs, type CatalogEntry } from "@/lib/audiences";
import ObserverSignup from "./ObserverSignup";

// SEO notes (2026-12-06):
// - Links go through next-intl's Link, so a Spanish page links to the Spanish
//   pages (/es/…). With plain next/link every /es page linked to English URLs
//   and the Spanish site had almost no internal links of its own.
// - The dropdowns are always in the HTML and only hidden with CSS. They used to
//   be rendered only once opened, so crawlers saw no tool links in the menu.
// Menus: Individuals and Business hold tools only; "Learn" gathers the reading
// (The Observer first, as the thing the newsletter sends, then the blog,
// glossary, quiz and the Claude connector), which used to sit at the bottom of
// both tool menus or as separate top-level links.
// Newsletter: "Subscribe" (replacing "Get started", which only led to /tools —
// the two audience menus already do that) opens a small panel with the
// sign-up form, on every page, desktop and mobile, without leaving the page.

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("nav");
  const tm = useTranslations("mcp");
  const ta = useTranslations("audiences");
  const tc = useTranslations("tools");
  const tn = useTranslations("newsletter");
  const [menuOpen, setMenuOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [subscribeOpen, setSubscribeOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const subscribeRef = useRef<HTMLDivElement>(null);
  const [isPending, startTransition] = useTransition();

  // Close dropdowns and the Subscribe panel when clicking outside, or on Escape
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      const target = e.target as Element;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) setOpenMenu(null);
      if (subscribeRef.current && !subscribeRef.current.contains(target) && !target.closest?.("[data-subscribe-toggle]")) {
        setSubscribeOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenMenu(null);
        setSubscribeOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  // Close everything on route change (adjusted while rendering, not in an effect)
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpenMenu(null);
    setMenuOpen(false);
    setSubscribeOpen(false);
  }

  function switchLocale(next: "en" | "es") {
    startTransition(() => {
      router.replace(pathname, { locale: next });
    });
  }

  function toggleSubscribe() {
    setSubscribeOpen(v => !v);
    setMenuOpen(false);
    setOpenMenu(null);
  }

  // One menu per audience (lib/audiences.ts): individuals and companies are
  // kept apart, each menu opening with its own planner. Then the Learn menu.
  const catalog = tc.raw("catalog") as Record<string, CatalogEntry>;
  type MenuItem = { label: string; href: string; featured?: boolean };
  const MENUS: { key: string; label: string; hub?: string; items: MenuItem[] }[] = [
    ...AUDIENCE_KEYS.map(audience => {
      const a = AUDIENCES[audience];
      return {
        key: audience,
        label: ta(`${audience}.nav`),
        hub: a.href,
        items: audienceSlugs(audience).map(slug => ({
          label: `${catalog[slug].icon} ${catalog[slug].name}`,
          href: `/tools/${slug}`,
          featured: slug === a.planner,
        })),
      };
    }),
    {
      key: "learn",
      label: t("learn"),
      items: [
        { label: `🔭 ${t("observer")}`, href: "/observer", featured: true },
        { label: `📝 ${t("blog")}`, href: "/blog" },
        { label: `📖 ${t("glossary")}`, href: "/glossary" },
        { label: `🧠 ${t("quiz")}`, href: "/quiz" },
        { label: `🤖 ${tm("navLabel")}`, href: "/mcp" },
      ],
    },
  ];
  const isActive = (href: string) => pathname === href || (href !== "/" && !href.startsWith("/tools") && pathname?.startsWith(href + "/"));

  const subscribeButton = (extra: string) => (
    <button
      type="button"
      data-subscribe-toggle
      onClick={toggleSubscribe}
      aria-expanded={subscribeOpen}
      aria-controls="nav-subscribe"
      className={`bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-semibold transition shadow-lg shadow-blue-600/20 inline-flex items-center gap-1.5 ${extra}`}
    >
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
      </svg>
      {t("subscribe")}
    </button>
  );

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-[#0a0f1e]/95 backdrop-blur border-b border-gray-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between h-[65px]">

        {/* Logo */}
        <Link href="/" className="text-white font-bold text-xl tracking-tight shrink-0">
          Finance<span className="text-blue-400">Plots</span>
        </Link>

        {/* Desktop nav */}
        <div className="hidden md:flex items-center gap-1 text-sm text-gray-400">

          {/* Individuals and Business dropdowns */}
          <div ref={dropdownRef} className="flex items-center gap-1">
            {MENUS.map(menu => {
              const active = (menu.hub && pathname === menu.hub) || menu.items.some(item => isActive(item.href));
              const open = openMenu === menu.key;
              return (
                <div key={menu.key} className="relative">
                  <button
                    type="button"
                    onClick={() => { setOpenMenu(open ? null : menu.key); setSubscribeOpen(false); }}
                    aria-expanded={open}
                    aria-controls={`nav-menu-${menu.key}`}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-lg transition font-medium ${
                      active ? "text-white bg-blue-600/10" : "hover:text-white hover:bg-white/5"
                    }`}
                  >
                    {menu.label}
                    <svg
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
                      fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {/* Always rendered (crawlable); hidden until opened */}
                  <div
                    id={`nav-menu-${menu.key}`}
                    className={`${open ? "block" : "hidden"} absolute top-[calc(100%+6px)] ${menu.hub ? "left-0" : "right-0"} w-64 bg-[#0d1426] border border-gray-700 rounded-2xl shadow-2xl shadow-black/60 overflow-y-auto max-h-[80vh]`}
                  >
                    <div className="p-2">
                      {menu.items.map(tool => (
                        <Link
                          key={tool.href}
                          href={tool.href}
                          className={
                            tool.featured
                              ? "flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-blue-300 bg-blue-600/10 hover:bg-blue-600/20 border border-blue-600/20 mb-2 transition"
                              : `flex items-center px-3 py-2 rounded-lg text-sm transition ${
                                  isActive(tool.href) ? "text-white bg-blue-600/15" : "text-gray-300 hover:text-white hover:bg-white/5"
                                }`
                          }
                        >
                          {tool.label}
                        </Link>
                      ))}

                      {menu.hub && (
                        <div className="border-t border-gray-800 mt-2 pt-2">
                          <Link
                            href={menu.hub}
                            className="flex items-center justify-center px-3 py-2 rounded-lg text-xs text-blue-400 hover:text-blue-300 transition"
                          >
                            {ta("viewAll", { count: menu.items.length })}
                          </Link>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Language switcher */}
          <div className="flex items-center gap-1 ml-1 border border-gray-700 rounded-lg px-1 py-0.5">
            <button
              type="button"
              onClick={() => switchLocale("en")}
              disabled={isPending}
              title="English"
              aria-label="English"
              className={`text-lg px-1 rounded transition ${locale === "en" ? "opacity-100" : "opacity-40 hover:opacity-80"}`}
            >
              🇬🇧
            </button>
            <button
              type="button"
              onClick={() => switchLocale("es")}
              disabled={isPending}
              title="Español"
              aria-label="Español"
              className={`text-lg px-1 rounded transition ${locale === "es" ? "opacity-100" : "opacity-40 hover:opacity-80"}`}
            >
              🇪🇸
            </button>
          </div>

          {subscribeButton("ml-2 px-5 py-2")}
        </div>

        {/* Mobile: Subscribe stays visible next to the menu toggle */}
        <div className="md:hidden flex items-center gap-1">
          {subscribeButton("px-3 py-1.5 text-sm")}
          <button
            type="button"
            className="text-gray-400 hover:text-white p-2 rounded-lg transition"
            onClick={() => { setMenuOpen(v => !v); setSubscribeOpen(false); }}
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
          >
            {menuOpen
              ? <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              : <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
            }
          </button>
        </div>
      </div>

      {/* Subscribe panel: under the bar, right-aligned on desktop, full width on phones */}
      {subscribeOpen && (
        <div
          ref={subscribeRef}
          id="nav-subscribe"
          className="absolute top-[calc(100%+6px)] left-3 right-3 sm:left-auto sm:right-[max(0.75rem,calc((100vw-72rem)/2+1.5rem))] sm:w-[26rem] bg-[#0d1426] border border-blue-700/40 rounded-2xl shadow-2xl shadow-black/60 p-5"
        >
          <ObserverSignup variant="newsletter" compact placement="navbar" />
          {/* Lets people see what they would get before giving an address */}
          {!pathname?.startsWith("/observer") && (
            <Link href="/observer" className="block mt-3 text-blue-400 hover:text-blue-300 text-xs font-semibold">
              {tn("seeLatest")}
            </Link>
          )}
        </div>
      )}

      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden bg-[#0d1426] border-t border-gray-800 px-4 py-4 flex flex-col gap-1 text-sm max-h-[80vh] overflow-y-auto">
          {MENUS.map(menu => (
            <div key={menu.key} className="flex flex-col gap-1 mb-2">
              {menu.hub ? (
                <Link href={menu.hub} className="text-xs text-gray-500 hover:text-white font-bold uppercase tracking-wider px-4 py-1">
                  {menu.label} →
                </Link>
              ) : (
                <p className="text-xs text-gray-500 font-bold uppercase tracking-wider px-4 py-1">{menu.label}</p>
              )}
              {menu.items.map(tool => (
                <Link
                  key={tool.href}
                  href={tool.href}
                  className={
                    tool.featured
                      ? "flex items-center gap-2 px-4 py-3 rounded-xl font-semibold text-blue-300 bg-blue-600/10 border border-blue-600/20"
                      : `px-4 py-2.5 rounded-lg transition ${isActive(tool.href) ? "text-white bg-blue-600/15" : "text-gray-300 hover:text-white"}`
                  }
                >
                  {tool.label}
                </Link>
              ))}
            </div>
          ))}

          {/* Mobile language switcher */}
          <div className="border-t border-gray-800 mt-3 pt-3 flex items-center gap-2 px-4">
            <button
              type="button"
              onClick={() => switchLocale("en")}
              aria-label="English"
              className={`text-xl transition ${locale === "en" ? "opacity-100" : "opacity-40"}`}
            >
              🇬🇧
            </button>
            <button
              type="button"
              onClick={() => switchLocale("es")}
              aria-label="Español"
              className={`text-xl transition ${locale === "es" ? "opacity-100" : "opacity-40"}`}
            >
              🇪🇸
            </button>
          </div>
        </div>
      )}
    </nav>
  );
}
