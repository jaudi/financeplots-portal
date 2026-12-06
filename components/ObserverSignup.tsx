"use client";
import { useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { trackEvent } from "@/lib/analytics";

/** "Get The Observer by email" — step 1 of the double opt-in (see lib/newsletter.ts).
 *  One list for all: the Sunday email carries The Observer and the week's new
 *  blog articles (scripts/observer/email.mjs). `variant` only changes the wording:
 *  "observer" and "blog" on their own pages, "newsletter" for the site-wide
 *  places (the navbar's Subscribe panel, the footer, the homepage).
 *  `compact` drops the card and the long intro, for the navbar panel.
 *  `placement` goes with the email_signup event, to see which place converts. */
export default function ObserverSignup({
  className = "",
  id,
  variant = "observer",
  compact = false,
  placement,
}: {
  className?: string;
  id?: string;
  variant?: "observer" | "blog" | "newsletter";
  compact?: boolean;
  placement?: string;
}) {
  const t = useTranslations(variant === "blog" ? "blogSignup" : variant === "newsletter" ? "newsletter" : "observerSignup");
  const tf = useTranslations("observerSignup"); // the form's own strings, the same everywhere
  const inputId = `signup-email-${useId().replace(/:/g, "")}`;
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [status, setStatus] = useState<"idle" | "loading" | "sent" | "error">("idle");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, locale, website }),
      });
      if (res.ok) {
        setStatus("sent");
        trackEvent("email_signup", { placement: placement ?? variant });
        setEmail("");
      } else {
        setStatus("error");
      }
    } catch {
      setStatus("error");
    }
  }

  return (
    <section
      id={id}
      className={compact ? className : `scroll-mt-28 bg-[#0d1426] border border-blue-700/30 rounded-2xl p-6 md:p-8 ${className}`}
    >
      <p className="text-blue-400 text-xs font-bold uppercase tracking-widest mb-2">{t("label")}</p>
      {/* In the navbar panel the title is not a heading: it sits on every page,
          and an h2 there would muddle each page's own outline. */}
      {compact ? (
        <p className="text-lg font-extrabold text-white mb-1.5">{t("title")}</p>
      ) : (
        <h2 className="text-2xl font-extrabold mb-2">{t("title")}</h2>
      )}
      <p className={`text-gray-400 text-sm leading-relaxed max-w-2xl ${compact ? "mb-4" : "mb-5"}`}>
        {compact && variant === "newsletter" ? t("popoverIntro") : t("intro")}
      </p>

      {status === "sent" ? (
        <p role="status" className="text-blue-200 text-sm font-semibold bg-blue-500/10 border border-blue-500/30 rounded-xl px-4 py-3">
          {tf("sent")}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className={`flex gap-3 max-w-xl ${compact ? "flex-col" : "flex-col sm:flex-row"}`}>
          <label className="sr-only" htmlFor={inputId}>
            {tf("placeholder")}
          </label>
          <input
            id={inputId}
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={tf("placeholder")}
            className="flex-1 min-w-0 bg-[#111827] border border-gray-700 focus:border-blue-500 text-white text-sm px-4 py-3 rounded-xl outline-none transition placeholder-gray-600"
          />
          {/* Hidden from people and screen readers; bots fill it in. */}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            className="hidden"
          />
          <button
            type="submit"
            disabled={status === "loading"}
            className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold px-6 py-3 rounded-xl transition text-sm shrink-0"
          >
            {status === "loading" ? tf("loading") : tf("cta")}
          </button>
        </form>
      )}
      {status === "error" && (
        <p role="alert" className="text-red-400 text-xs mt-3">
          {tf("error")}
        </p>
      )}
      <p className={`text-gray-600 text-xs leading-relaxed max-w-2xl ${compact ? "mt-3" : "mt-4"}`}>{tf("privacy")}</p>
    </section>
  );
}
