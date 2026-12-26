import type { SessionData } from "../types/session.js";

export function createInitialSession(): SessionData {
  return {
    registration: {
      step: "idle",
    },
    portfolio: {
      cart: {},
      store: {
        orderPlaced: false,
        orderStatus: "paid",
        lastOrderTotal: 0,
        stockAdjustments: {},
      },
      finance: {
        addedIncome: 0,
        addedExpense: 0,
        transactionCount: 0,
        entries: [],
      },
    },
  };
}
