import type { InlineKeyboard } from "grammy";

import type { SupportedLocale } from "../../i18n/supported-locales.js";
import type { AppContext } from "../../types/context.js";
import type { PortfolioSession } from "../../types/session.js";

import { demoProducts, financeCategories, findById } from "./portfolio.data.js";
import {
  adminOrderKeyboard,
  adminOrdersKeyboard,
  cartKeyboard,
  checkoutKeyboard,
  customerOrdersKeyboard,
  financeAmountKeyboard,
  financeCategoryKeyboard,
  financeDashboardKeyboard,
  financeReviewKeyboard,
  financeTypeKeyboard,
  infoKeyboard,
  inventoryKeyboard,
  languageKeyboard,
  mainPortfolioKeyboard,
  orderSuccessKeyboard,
  productKeyboard,
  simpleBackKeyboard,
  storeAdminKeyboard,
  storefrontKeyboard,
  storePortalKeyboard,
} from "./portfolio.keyboard.js";
import { escapeHtml, formatNumber, formatPrice } from "./portfolio.utils.js";

type TranslationContext = Pick<AppContext, "t">;

export interface PortfolioScreen {
  text: string;
  keyboard: InlineKeyboard;
}

const BASE_INCOME = 82_400;
const BASE_EXPENSE = 49_850;

export function cartCount(portfolio: PortfolioSession) {
  return Object.values(portfolio.cart).reduce((sum, quantity) => sum + quantity, 0);
}

export function cartTotal(portfolio: PortfolioSession) {
  return demoProducts.reduce(
    (sum, product) => sum + product.price * (portfolio.cart[product.id] ?? 0),
    0,
  );
}

export function mainScreen(
  ctx: TranslationContext,
  firstName?: string,
): PortfolioScreen {
  return {
    text: ctx.t("pf-home", {
      name: escapeHtml(firstName?.trim() || ctx.t("pf-guest-name")),
    }),
    keyboard: mainPortfolioKeyboard(ctx),
  };
}

export function servicesScreen(ctx: TranslationContext): PortfolioScreen {
  return {
    text: ctx.t("pf-services"),
    keyboard: infoKeyboard(ctx),
  };
}

export function aboutScreen(ctx: TranslationContext): PortfolioScreen {
  return {
    text: ctx.t("pf-about"),
    keyboard: infoKeyboard(ctx),
  };
}

export function languageScreen(ctx: TranslationContext): PortfolioScreen {
  return {
    text: ctx.t("pf-language-screen"),
    keyboard: languageKeyboard(),
  };
}

export function storePortalScreen(ctx: TranslationContext): PortfolioScreen {
  return {
    text: ctx.t("pf-store-portal"),
    keyboard: storePortalKeyboard(ctx),
  };
}

export function storefrontScreen(
  ctx: TranslationContext,
  portfolio: PortfolioSession,
): PortfolioScreen {
  return {
    text: ctx.t("pf-storefront"),
    keyboard: storefrontKeyboard(ctx, cartCount(portfolio)),
  };
}

export function productScreen(
  ctx: TranslationContext,
  locale: SupportedLocale,
  portfolio: PortfolioSession,
  productId: string,
): PortfolioScreen | undefined {
  const product = findById(demoProducts, productId);
  if (!product) return undefined;

  const quantity = portfolio.cart[product.id] ?? 0;

  return {
    text: ctx.t("pf-product-screen", {
      title: ctx.t(product.titleKey),
      description: ctx.t(product.descriptionKey),
      category: ctx.t(product.categoryKey),
      rating: product.rating,
      stock: formatNumber(product.stock, locale),
      price: formatPrice(product.price, locale),
      cartLine:
        quantity > 0
          ? ctx.t("pf-product-in-cart", {
              count: formatNumber(quantity, locale),
            })
          : "",
    }),
    keyboard: productKeyboard(ctx, product.id, cartCount(portfolio)),
  };
}

export function cartScreen(
  ctx: TranslationContext,
  locale: SupportedLocale,
  portfolio: PortfolioSession,
): PortfolioScreen {
  const lines = demoProducts
    .filter((product) => (portfolio.cart[product.id] ?? 0) > 0)
    .map((product) => {
      const quantity = portfolio.cart[product.id] ?? 0;
      return ctx.t("pf-cart-line", {
        title: ctx.t(product.titleKey),
        quantity: formatNumber(quantity, locale),
        total: formatPrice(product.price * quantity, locale),
      });
    });
  const hasItems = lines.length > 0;

  return {
    text: hasItems
      ? ctx.t("pf-cart-filled", {
          items: lines.join("\n\n"),
          total: formatPrice(cartTotal(portfolio), locale),
        })
      : ctx.t("pf-cart-empty"),
    keyboard: cartKeyboard(ctx, hasItems),
  };
}

export function checkoutScreen(
  ctx: TranslationContext,
  locale: SupportedLocale,
  portfolio: PortfolioSession,
): PortfolioScreen {
  return {
    text: ctx.t("pf-checkout", {
      count: formatNumber(cartCount(portfolio), locale),
      subtotal: formatPrice(cartTotal(portfolio), locale),
      total: formatPrice(cartTotal(portfolio), locale),
    }),
    keyboard: checkoutKeyboard(ctx),
  };
}

export function orderSuccessScreen(
  ctx: TranslationContext,
  locale: SupportedLocale,
  total: number,
): PortfolioScreen {
  return {
    text: ctx.t("pf-order-success", {
      total: formatPrice(total, locale),
    }),
    keyboard: orderSuccessKeyboard(ctx),
  };
}

export function customerOrdersScreen(
  ctx: TranslationContext,
  portfolio: PortfolioSession,
): PortfolioScreen {
  const status = ctx.t(`pf-order-status-${portfolio.store.orderStatus}`);
  return {
    text: portfolio.store.orderPlaced
      ? ctx.t("pf-customer-orders-active", { status })
      : ctx.t("pf-customer-orders-empty"),
    keyboard: customerOrdersKeyboard(ctx),
  };
}

export function storeAdminScreen(
  ctx: TranslationContext,
  locale: SupportedLocale,
  portfolio: PortfolioSession,
): PortfolioScreen {
  const pendingOrders = portfolio.store.orderPlaced ? 7 : 6;
  const revenue = 12_575 + portfolio.store.lastOrderTotal;

  return {
    text: ctx.t("pf-store-admin-dashboard", {
      revenue: formatPrice(revenue, locale),
      orders: formatNumber(48 + (portfolio.store.orderPlaced ? 1 : 0), locale),
      pending: formatNumber(pendingOrders, locale),
      customers: formatNumber(1_284, locale),
    }),
    keyboard: storeAdminKeyboard(ctx),
  };
}

export function adminOrdersScreen(
  ctx: TranslationContext,
  portfolio: PortfolioSession,
): PortfolioScreen {
  const demoOrder = portfolio.store.orderPlaced
    ? ctx.t("pf-admin-orders-demo-line", {
        status: ctx.t(`pf-order-status-${portfolio.store.orderStatus}`),
      })
    : "";

  return {
    text: ctx.t("pf-admin-orders", { demoOrder }),
    keyboard: adminOrdersKeyboard(ctx, portfolio.store.orderPlaced),
  };
}

export function adminOrderScreen(
  ctx: TranslationContext,
  locale: SupportedLocale,
  portfolio: PortfolioSession,
  orderId: string,
): PortfolioScreen {
  const isDemo = orderId === "demo";

  return {
    text: isDemo
      ? ctx.t("pf-admin-order-demo", {
          total: formatPrice(portfolio.store.lastOrderTotal, locale),
          status: ctx.t(`pf-order-status-${portfolio.store.orderStatus}`),
        })
      : ctx.t("pf-admin-order-sample", {
          order: orderId === "1047" ? "#1047" : "#1048",
          total: formatPrice(orderId === "1047" ? 189 : 258, locale),
        }),
    keyboard: adminOrderKeyboard(ctx, isDemo),
  };
}

export function inventoryScreen(
  ctx: TranslationContext,
  locale: SupportedLocale,
  portfolio: PortfolioSession,
): PortfolioScreen {
  const items = demoProducts.map((product) =>
    ctx.t("pf-inventory-line", {
      title: ctx.t(product.titleKey),
      stock: formatNumber(
        product.stock + (portfolio.store.stockAdjustments[product.id] ?? 0),
        locale,
      ),
    }),
  );

  return {
    text: ctx.t("pf-inventory", { items: items.join("\n") }),
    keyboard: inventoryKeyboard(ctx),
  };
}

export function storeReportScreen(
  ctx: TranslationContext,
  locale: SupportedLocale,
): PortfolioScreen {
  return {
    text: ctx.t("pf-store-report", {
      sales: formatPrice(12_575, locale),
      average: formatPrice(262, locale),
      conversion: formatNumber(4.8, locale),
    }),
    keyboard: simpleBackKeyboard(ctx, "pf:shop:admin"),
  };
}

export function financeScreen(
  ctx: TranslationContext,
  locale: SupportedLocale,
  portfolio: PortfolioSession,
): PortfolioScreen {
  const income = BASE_INCOME + portfolio.finance.addedIncome;
  const expense = BASE_EXPENSE + portfolio.finance.addedExpense;

  return {
    text: ctx.t("pf-finance-dashboard", {
      balance: formatPrice(income - expense, locale),
      income: formatPrice(income, locale),
      expense: formatPrice(expense, locale),
      entries: formatNumber(128 + portfolio.finance.transactionCount, locale),
      receivable: formatPrice(8_200, locale),
    }),
    keyboard: financeDashboardKeyboard(ctx),
  };
}

export function financeNewScreen(ctx: TranslationContext): PortfolioScreen {
  return {
    text: ctx.t("pf-finance-new"),
    keyboard: financeTypeKeyboard(ctx),
  };
}

export function financeCategoryScreen(
  ctx: TranslationContext,
  type: "income" | "expense",
): PortfolioScreen {
  return {
    text: ctx.t("pf-finance-select-category", {
      type: ctx.t(`pf-finance-type-${type}`),
    }),
    keyboard: financeCategoryKeyboard(ctx, type),
  };
}

export function financeAmountScreen(
  ctx: TranslationContext,
  portfolio: PortfolioSession,
): PortfolioScreen {
  const category = findById(financeCategories, portfolio.finance.draftCategoryId);
  return {
    text: ctx.t("pf-finance-select-amount", {
      category: category ? ctx.t(category.labelKey) : "—",
    }),
    keyboard: financeAmountKeyboard(ctx),
  };
}

export function financeReviewScreen(
  ctx: TranslationContext,
  locale: SupportedLocale,
  portfolio: PortfolioSession,
): PortfolioScreen {
  const category = findById(financeCategories, portfolio.finance.draftCategoryId);
  const type = portfolio.finance.draftType ?? "income";

  return {
    text: ctx.t("pf-finance-review", {
      type: ctx.t(`pf-finance-type-${type}`),
      category: category ? ctx.t(category.labelKey) : "—",
      amount: formatPrice(portfolio.finance.draftAmount ?? 0, locale),
    }),
    keyboard: financeReviewKeyboard(ctx),
  };
}

export function financeTransactionsScreen(
  ctx: TranslationContext,
  locale: SupportedLocale,
  portfolio: PortfolioSession,
): PortfolioScreen {
  const userEntries = portfolio.finance.entries.map((entry) => {
    const category = findById(financeCategories, entry.categoryId);
    const sign = entry.type === "income" ? "+" : "−";
    const icon = entry.type === "income" ? "🟢" : "🔴";
    return `${icon} ${category ? ctx.t(category.labelKey) : "—"}  ${sign}${formatPrice(entry.amount, locale)}`;
  });

  return {
    text: ctx.t("pf-finance-transactions", {
      newEntries: userEntries.length ? `${userEntries.join("\n")}\n` : "",
    }),
    keyboard: simpleBackKeyboard(ctx, "pf:finance"),
  };
}

export function financeInvoicesScreen(
  ctx: TranslationContext,
  locale: SupportedLocale,
): PortfolioScreen {
  return {
    text: ctx.t("pf-finance-invoices", {
      first: formatPrice(3_400, locale),
      second: formatPrice(1_850, locale),
      total: formatPrice(8_200, locale),
    }),
    keyboard: simpleBackKeyboard(ctx, "pf:finance"),
  };
}

export function financeReportScreen(
  ctx: TranslationContext,
  locale: SupportedLocale,
  portfolio: PortfolioSession,
): PortfolioScreen {
  const income = BASE_INCOME + portfolio.finance.addedIncome;
  const expense = BASE_EXPENSE + portfolio.finance.addedExpense;
  const profit = income - expense;
  const margin = Math.round((profit / income) * 100);

  return {
    text: ctx.t("pf-finance-report", {
      profit: formatPrice(profit, locale),
      margin: formatNumber(margin, locale),
      operating: formatPrice(expense, locale),
    }),
    keyboard: simpleBackKeyboard(ctx, "pf:finance"),
  };
}
