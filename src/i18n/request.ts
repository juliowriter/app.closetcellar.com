import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, parseAcceptLanguage, resolveLocale } from "./locales";

/** Seller/admin UI language: explicit choice (cookie, set from the user's profile) → browser → en. */
export default getRequestConfig(async () => {
  const h = await headers();
  const cookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = resolveLocale([cookie, ...parseAcceptLanguage(h.get("accept-language"))]);
  return {
    locale,
    timeZone: "America/New_York",
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
