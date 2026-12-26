export interface DemoProduct {
  id: string;
  titleKey: string;
  categoryKey: string;
  descriptionKey: string;
  price: number;
  stock: number;
  rating: string;
}

export interface FinanceCategory {
  id: string;
  type: "income" | "expense";
  labelKey: string;
}

export const demoProducts: DemoProduct[] = [
  {
    id: "air",
    titleKey: "pf-product-air-title",
    categoryKey: "pf-product-air-category",
    descriptionKey: "pf-product-air-description",
    price: 129,
    stock: 12,
    rating: "4.8",
  },
  {
    id: "watch",
    titleKey: "pf-product-watch-title",
    categoryKey: "pf-product-watch-category",
    descriptionKey: "pf-product-watch-description",
    price: 189,
    stock: 7,
    rating: "4.6",
  },
  {
    id: "bag",
    titleKey: "pf-product-bag-title",
    categoryKey: "pf-product-bag-category",
    descriptionKey: "pf-product-bag-description",
    price: 74,
    stock: 19,
    rating: "4.9",
  },
];

export const financeCategories: FinanceCategory[] = [
  { id: "sales", type: "income", labelKey: "pf-finance-category-sales" },
  { id: "services", type: "income", labelKey: "pf-finance-category-services" },
  { id: "rent", type: "expense", labelKey: "pf-finance-category-rent" },
  { id: "marketing", type: "expense", labelKey: "pf-finance-category-marketing" },
];

export function findById<T extends { id: string }>(items: T[], id?: string) {
  return items.find((item) => item.id === id);
}
