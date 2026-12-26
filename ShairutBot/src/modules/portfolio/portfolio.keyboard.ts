import { InlineKeyboard } from "grammy";

import type { AppContext } from "../../types/context.js";

import { demoProducts, financeCategories } from "./portfolio.data.js";

type TranslationContext = Pick<AppContext, "t">;

export function mainPortfolioKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text(ctx.t("pf-button-store"), "pf:shop")
    .text(ctx.t("pf-button-accounting"), "pf:finance")
    .row()
    .text(ctx.t("pf-button-services"), "pf:services")
    .text(ctx.t("pf-button-about"), "pf:about")
    .row()
    .text(ctx.t("pf-button-language"), "pf:language")
    .url(ctx.t("pf-button-contact"), "https://t.me/shairut");
}

export function languageKeyboard() {
  return new InlineKeyboard()
    .text("🇬🇧 English", "pf:language:en")
    .text("🇮🇷 فارسی", "pf:language:fa")
    .text("🇸🇦 العربية", "pf:language:ar")
    .row()
    .text("⌂", "pf:home");
}

export function simpleBackKeyboard(
  ctx: TranslationContext,
  backData = "pf:home",
) {
  return new InlineKeyboard()
    .text(ctx.t("pf-button-back"), backData)
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function infoKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .url(ctx.t("pf-button-discuss-project"), "https://t.me/shairut")
    .row()
    .text(ctx.t("pf-button-back"), "pf:home");
}

export function storePortalKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text(ctx.t("pf-button-customer-view"), "pf:shop:customer")
    .row()
    .text(ctx.t("pf-button-management-view"), "pf:shop:admin")
    .row()
    .text(ctx.t("pf-button-back"), "pf:home");
}

export function storefrontKeyboard(ctx: TranslationContext, cartCount: number) {
  const keyboard = new InlineKeyboard();

  for (const product of demoProducts) {
    keyboard.text(ctx.t(product.titleKey), `pf:shop:product:${product.id}`).row();
  }

  return keyboard
    .text(ctx.t("pf-button-cart", { count: cartCount }), "pf:shop:cart")
    .text(ctx.t("pf-button-my-orders"), "pf:shop:orders")
    .row()
    .text(ctx.t("pf-button-back"), "pf:shop")
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function productKeyboard(
  ctx: TranslationContext,
  productId: string,
  cartCount: number,
) {
  return new InlineKeyboard()
    .text(ctx.t("pf-button-add-cart"), `pf:shop:add:${productId}`)
    .row()
    .text(ctx.t("pf-button-cart", { count: cartCount }), "pf:shop:cart")
    .row()
    .text(ctx.t("pf-button-back"), "pf:shop:customer")
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function cartKeyboard(ctx: TranslationContext, hasItems: boolean) {
  const keyboard = new InlineKeyboard();

  if (hasItems) {
    keyboard
      .text(ctx.t("pf-button-checkout"), "pf:shop:checkout")
      .row()
      .text(ctx.t("pf-button-clear-cart"), "pf:shop:clear")
      .row();
  }

  return keyboard
    .text(ctx.t("pf-button-continue-shopping"), "pf:shop:customer")
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function checkoutKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text(ctx.t("pf-button-place-order"), "pf:shop:pay")
    .row()
    .text(ctx.t("pf-button-back"), "pf:shop:cart")
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function orderSuccessKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text(ctx.t("pf-button-track-order"), "pf:shop:orders")
    .text(ctx.t("pf-button-management-view"), "pf:shop:admin")
    .row()
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function customerOrdersKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text(ctx.t("pf-button-back"), "pf:shop:customer")
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function storeAdminKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text(ctx.t("pf-button-orders"), "pf:shop:admin-orders")
    .text(ctx.t("pf-button-inventory"), "pf:shop:admin-stock")
    .row()
    .text(ctx.t("pf-button-sales-report"), "pf:shop:admin-report")
    .row()
    .text(ctx.t("pf-button-back"), "pf:shop")
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function adminOrdersKeyboard(ctx: TranslationContext, hasDemoOrder: boolean) {
  const keyboard = new InlineKeyboard();

  if (hasDemoOrder) {
    keyboard.text("#DEMO-2048", "pf:shop:admin-order:demo").row();
  }

  return keyboard
    .text("#1048", "pf:shop:admin-order:1048")
    .text("#1047", "pf:shop:admin-order:1047")
    .row()
    .text(ctx.t("pf-button-back"), "pf:shop:admin")
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function adminOrderKeyboard(ctx: TranslationContext, isDemo: boolean) {
  const keyboard = new InlineKeyboard();

  if (isDemo) {
    keyboard
      .text(ctx.t("pf-button-mark-processing"), "pf:shop:admin-status:processing")
      .row()
      .text(ctx.t("pf-button-mark-shipped"), "pf:shop:admin-status:shipped")
      .row();
  }

  return keyboard
    .text(ctx.t("pf-button-back"), "pf:shop:admin-orders")
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function inventoryKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text(ctx.t("pf-button-restock-air"), "pf:shop:restock:air")
    .row()
    .text(ctx.t("pf-button-back"), "pf:shop:admin")
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function financeDashboardKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text(ctx.t("pf-button-new-entry"), "pf:finance:new")
    .row()
    .text(ctx.t("pf-button-transactions"), "pf:finance:transactions")
    .text(ctx.t("pf-button-invoices"), "pf:finance:invoices")
    .row()
    .text(ctx.t("pf-button-financial-report"), "pf:finance:report")
    .row()
    .text(ctx.t("pf-button-reset-demo"), "pf:finance:reset")
    .row()
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function financeTypeKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text(ctx.t("pf-button-income"), "pf:finance:type:income")
    .text(ctx.t("pf-button-expense"), "pf:finance:type:expense")
    .row()
    .text(ctx.t("pf-button-back"), "pf:finance")
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function financeCategoryKeyboard(
  ctx: TranslationContext,
  type: "income" | "expense",
) {
  const keyboard = new InlineKeyboard();

  for (const category of financeCategories.filter((item) => item.type === type)) {
    keyboard.text(ctx.t(category.labelKey), `pf:finance:category:${category.id}`).row();
  }

  return keyboard
    .text(ctx.t("pf-button-back"), "pf:finance:new")
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function financeAmountKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text("$250", "pf:finance:amount:250")
    .text("$750", "pf:finance:amount:750")
    .text("$2,500", "pf:finance:amount:2500")
    .row()
    .text(ctx.t("pf-button-back"), "pf:finance:new")
    .text(ctx.t("pf-button-home"), "pf:home");
}

export function financeReviewKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text(ctx.t("pf-button-save-entry"), "pf:finance:confirm")
    .row()
    .text(ctx.t("pf-button-back"), "pf:finance:new")
    .text(ctx.t("pf-button-home"), "pf:home");
}
