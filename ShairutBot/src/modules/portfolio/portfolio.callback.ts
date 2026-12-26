import type { CallbackQueryContext } from "grammy";

import {
  isSupportedLocale,
  normalizeLocale,
  type SupportedLocale,
} from "../../i18n/supported-locales.js";
import type { AppContext } from "../../types/context.js";
import type { PortfolioSession } from "../../types/session.js";
import { userService } from "../user/services/user.service.js";

import { demoProducts, financeCategories, findById } from "./portfolio.data.js";
import { editPortfolioScreen } from "./portfolio.renderer.js";
import {
  aboutScreen,
  adminOrderScreen,
  adminOrdersScreen,
  cartCount,
  cartScreen,
  cartTotal,
  checkoutScreen,
  customerOrdersScreen,
  financeAmountScreen,
  financeCategoryScreen,
  financeInvoicesScreen,
  financeNewScreen,
  financeReportScreen,
  financeReviewScreen,
  financeScreen,
  financeTransactionsScreen,
  inventoryScreen,
  languageScreen,
  mainScreen,
  orderSuccessScreen,
  productScreen,
  servicesScreen,
  storeAdminScreen,
  storefrontScreen,
  storePortalScreen,
  storeReportScreen,
} from "./portfolio.view.js";

type PortfolioCallbackContext = CallbackQueryContext<AppContext>;

export async function portfolioCallback(ctx: PortfolioCallbackContext) {
  const [, section, action, value] = ctx.callbackQuery.data.split(":");
  let locale = normalizeLocale(await ctx.i18n.getLocale());

  switch (section) {
    case "home":
      await acknowledge(ctx);
      await editPortfolioScreen(ctx, mainScreen(ctx, ctx.from.first_name));
      return;
    case "services":
      await acknowledge(ctx);
      await editPortfolioScreen(ctx, servicesScreen(ctx));
      return;
    case "about":
      await acknowledge(ctx);
      await editPortfolioScreen(ctx, aboutScreen(ctx));
      return;
    case "language":
      if (!action) {
        await acknowledge(ctx);
        await editPortfolioScreen(ctx, languageScreen(ctx));
        return;
      }
      locale = await changeLanguage(ctx, action);
      await editPortfolioScreen(ctx, mainScreen(ctx, ctx.from.first_name));
      return;
    case "shop":
      await handleShop(ctx, locale, ctx.session.portfolio, action, value);
      return;
    case "finance":
      await handleFinance(ctx, locale, ctx.session.portfolio, action, value);
      return;
    default:
      await invalidAction(ctx);
  }
}

async function handleShop(
  ctx: PortfolioCallbackContext,
  locale: SupportedLocale,
  portfolio: PortfolioSession,
  action?: string,
  value?: string,
) {
  if (!action) {
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, storePortalScreen(ctx));
    return;
  }

  if (action === "customer") {
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, storefrontScreen(ctx, portfolio));
    return;
  }

  if (action === "product" && value) {
    const screen = productScreen(ctx, locale, portfolio, value);
    if (!screen) return invalidAction(ctx);
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, screen);
    return;
  }

  if (action === "add" && value) {
    const product = findById(demoProducts, value);
    if (!product) return invalidAction(ctx);

    const currentQuantity = portfolio.cart[product.id] ?? 0;
    const availableStock =
      product.stock + (portfolio.store.stockAdjustments[product.id] ?? 0);

    if (currentQuantity >= availableStock) {
      await ctx.answerCallbackQuery({
        text: ctx.t("pf-toast-out-of-stock"),
        show_alert: true,
      });
      return;
    }

    portfolio.cart[product.id] = currentQuantity + 1;
    await acknowledge(ctx, ctx.t("pf-toast-added-cart"));
    const screen = productScreen(ctx, locale, portfolio, product.id);
    if (screen) await editPortfolioScreen(ctx, screen);
    return;
  }

  if (action === "cart") {
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, cartScreen(ctx, locale, portfolio));
    return;
  }

  if (action === "clear") {
    portfolio.cart = {};
    await acknowledge(ctx, ctx.t("pf-toast-cart-cleared"));
    await editPortfolioScreen(ctx, cartScreen(ctx, locale, portfolio));
    return;
  }

  if (action === "checkout") {
    if (cartCount(portfolio) === 0) {
      return invalidAction(ctx, ctx.t("pf-toast-cart-empty"));
    }
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, checkoutScreen(ctx, locale, portfolio));
    return;
  }

  if (action === "pay") {
    const total = cartTotal(portfolio);
    if (total <= 0) return invalidAction(ctx, ctx.t("pf-toast-cart-empty"));

    for (const [productId, quantity] of Object.entries(portfolio.cart)) {
      portfolio.store.stockAdjustments[productId] =
        (portfolio.store.stockAdjustments[productId] ?? 0) - quantity;
    }
    portfolio.store.orderPlaced = true;
    portfolio.store.orderStatus = "paid";
    portfolio.store.lastOrderTotal = total;
    portfolio.cart = {};
    await acknowledge(ctx, ctx.t("pf-toast-order-created"));
    await editPortfolioScreen(ctx, orderSuccessScreen(ctx, locale, total));
    return;
  }

  if (action === "orders") {
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, customerOrdersScreen(ctx, portfolio));
    return;
  }

  if (action === "admin") {
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, storeAdminScreen(ctx, locale, portfolio));
    return;
  }

  if (action === "admin-orders") {
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, adminOrdersScreen(ctx, portfolio));
    return;
  }

  if (action === "admin-order" && value && ["demo", "1048", "1047"].includes(value)) {
    if (value === "demo" && !portfolio.store.orderPlaced) return invalidAction(ctx);
    await acknowledge(ctx);
    await editPortfolioScreen(
      ctx,
      adminOrderScreen(ctx, locale, portfolio, value),
    );
    return;
  }

  if (
    action === "admin-status" &&
    value &&
    ["processing", "shipped"].includes(value) &&
    portfolio.store.orderPlaced
  ) {
    portfolio.store.orderStatus = value as "processing" | "shipped";
    await acknowledge(ctx, ctx.t("pf-toast-status-updated"));
    await editPortfolioScreen(
      ctx,
      adminOrderScreen(ctx, locale, portfolio, "demo"),
    );
    return;
  }

  if (action === "admin-stock") {
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, inventoryScreen(ctx, locale, portfolio));
    return;
  }

  if (action === "restock" && value === "air") {
    portfolio.store.stockAdjustments.air =
      (portfolio.store.stockAdjustments.air ?? 0) + 5;
    await acknowledge(ctx, ctx.t("pf-toast-stock-updated"));
    await editPortfolioScreen(ctx, inventoryScreen(ctx, locale, portfolio));
    return;
  }

  if (action === "admin-report") {
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, storeReportScreen(ctx, locale));
    return;
  }

  await invalidAction(ctx);
}

async function handleFinance(
  ctx: PortfolioCallbackContext,
  locale: SupportedLocale,
  portfolio: PortfolioSession,
  action?: string,
  value?: string,
) {
  if (!action) {
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, financeScreen(ctx, locale, portfolio));
    return;
  }

  if (action === "new") {
    clearFinanceDraft(portfolio);
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, financeNewScreen(ctx));
    return;
  }

  if (action === "type" && (value === "income" || value === "expense")) {
    portfolio.finance.draftType = value;
    delete portfolio.finance.draftCategoryId;
    delete portfolio.finance.draftAmount;
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, financeCategoryScreen(ctx, value));
    return;
  }

  if (action === "category" && value) {
    const category = findById(financeCategories, value);
    if (!category || category.type !== portfolio.finance.draftType) {
      return invalidAction(ctx);
    }
    portfolio.finance.draftCategoryId = category.id;
    delete portfolio.finance.draftAmount;
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, financeAmountScreen(ctx, portfolio));
    return;
  }

  if (action === "amount" && value && ["250", "750", "2500"].includes(value)) {
    if (!portfolio.finance.draftCategoryId) return invalidAction(ctx);
    portfolio.finance.draftAmount = Number(value);
    await acknowledge(ctx);
    await editPortfolioScreen(
      ctx,
      financeReviewScreen(ctx, locale, portfolio),
    );
    return;
  }

  if (action === "confirm") {
    const { draftType, draftCategoryId, draftAmount } = portfolio.finance;
    if (!draftType || !draftCategoryId || !draftAmount) return invalidAction(ctx);

    portfolio.finance.entries.unshift({
      id: `TX-${129 + portfolio.finance.transactionCount}`,
      type: draftType,
      categoryId: draftCategoryId,
      amount: draftAmount,
    });
    portfolio.finance.entries = portfolio.finance.entries.slice(0, 5);
    portfolio.finance.transactionCount += 1;
    if (draftType === "income") portfolio.finance.addedIncome += draftAmount;
    else portfolio.finance.addedExpense += draftAmount;
    clearFinanceDraft(portfolio);

    await acknowledge(ctx, ctx.t("pf-toast-entry-saved"));
    await editPortfolioScreen(ctx, financeScreen(ctx, locale, portfolio));
    return;
  }

  if (action === "transactions") {
    await acknowledge(ctx);
    await editPortfolioScreen(
      ctx,
      financeTransactionsScreen(ctx, locale, portfolio),
    );
    return;
  }

  if (action === "invoices") {
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, financeInvoicesScreen(ctx, locale));
    return;
  }

  if (action === "report") {
    await acknowledge(ctx);
    await editPortfolioScreen(ctx, financeReportScreen(ctx, locale, portfolio));
    return;
  }

  if (action === "reset") {
    portfolio.finance = {
      addedIncome: 0,
      addedExpense: 0,
      transactionCount: 0,
      entries: [],
    };
    await acknowledge(ctx, ctx.t("pf-toast-demo-reset"));
    await editPortfolioScreen(ctx, financeScreen(ctx, locale, portfolio));
    return;
  }

  await invalidAction(ctx);
}

async function changeLanguage(ctx: PortfolioCallbackContext, localeText: string) {
  if (!isSupportedLocale(localeText)) {
    await invalidAction(ctx);
    return normalizeLocale(await ctx.i18n.getLocale());
  }

  await userService.syncTelegramUser({
    id: ctx.from.id,
    username: ctx.from.username,
    firstName: ctx.from.first_name,
    lastName: ctx.from.last_name,
    languageCode: ctx.from.language_code,
  });
  await userService.setLocale(ctx.from.id, localeText);
  ctx.i18n.useLocale(localeText);
  await acknowledge(ctx, ctx.t("pf-toast-language-changed"));
  return localeText;
}

function clearFinanceDraft(portfolio: PortfolioSession) {
  delete portfolio.finance.draftType;
  delete portfolio.finance.draftCategoryId;
  delete portfolio.finance.draftAmount;
}

async function acknowledge(ctx: PortfolioCallbackContext, text?: string) {
  await ctx.answerCallbackQuery(text ? { text } : undefined);
}

async function invalidAction(
  ctx: PortfolioCallbackContext,
  text = ctx.t("pf-toast-invalid-option"),
) {
  await ctx.answerCallbackQuery({ text, show_alert: true });
}
