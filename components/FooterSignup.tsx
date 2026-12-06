"use client";

import { usePathname } from "@/i18n/navigation";
import ObserverSignup from "./ObserverSignup";

/** The footer's sign-up, on every page that doesn't already carry one: the
 *  homepage, /observer (and each edition) and the blog have their own box
 *  higher up, so a second one at the bottom would only repeat it. */
const OWN_SIGNUP = [/^\/$/, /^\/observer(\/|$)/, /^\/blog(\/|$)/];

export default function FooterSignup() {
  const pathname = usePathname() ?? "/";
  if (OWN_SIGNUP.some((re) => re.test(pathname))) return null;
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-14">
      <ObserverSignup variant="newsletter" placement="footer" id="newsletter" />
    </div>
  );
}
