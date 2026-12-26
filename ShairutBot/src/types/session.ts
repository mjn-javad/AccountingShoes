export type RegistrationStep = "idle" | "name" | "age" | "email";

export interface RegistrationSession {
  step: RegistrationStep;

  name?: string;
  age?: number;
  email?: string;
}

export interface PortfolioSession {
  cart: Record<string, number>;

  store: {
    orderPlaced: boolean;
    orderStatus: "paid" | "processing" | "shipped";
    lastOrderTotal: number;
    stockAdjustments: Record<string, number>;
  };

  finance: {
    addedIncome: number;
    addedExpense: number;
    transactionCount: number;
    entries: Array<{
      id: string;
      type: "income" | "expense";
      categoryId: string;
      amount: number;
    }>;
    draftType?: "income" | "expense";
    draftCategoryId?: string;
    draftAmount?: number;
  };
}

export interface SessionData {
  registration: RegistrationSession;
  portfolio: PortfolioSession;
}
