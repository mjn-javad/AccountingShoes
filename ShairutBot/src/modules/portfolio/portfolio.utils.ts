import type { SupportedLocale } from "../../i18n/supported-locales.js";

const localeTags: Record<SupportedLocale, string> = {
  en: "en-US",
  fa: "fa-IR",
  ar: "ar-SA",
};

export function formatPrice(value: number, locale: SupportedLocale) {
  return new Intl.NumberFormat(localeTags[locale], {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatNumber(value: number, locale: SupportedLocale) {
  return new Intl.NumberFormat(localeTags[locale]).format(value);
}

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
