import assert from "node:assert/strict";
import test from "node:test";
import { calculatePaymentPlan, calculateReplacementBalance, invoiceBalance, invoiceCredit } from "../lib/debt-ledger.mjs";

const firstTwelve = [700_000, 750_000, 800_000, 650_000, 900_000, 850_000, 700_000, 800_000, 750_000, 850_000, 900_000, 750_000];

function invoices(amounts) {
  return amounts.map((amount, index) => ({
    id: index + 1,
    customerId: 3,
    date: `2024-${String(Math.floor(index / 28) + 1).padStart(2, "0")}-${String(index % 28 + 1).padStart(2, "0")}`,
    createdAt: `2024-01-${String(index + 1).padStart(2, "0")}T09:00:00Z`,
    payment: "نسیه",
    total: amount,
    creditPaid: amount,
    debtBalance: amount,
  }));
}

test("allocates ten million oldest-first, settles 12 invoices and partially pays the 13th", () => {
  const sales = invoices([...firstTwelve, 1_200_000, 900_000]);
  const customer = { id: 3, debt: 11_500_000, unallocatedDebt: 0 };
  const plan = calculatePaymentPlan(sales, customer, 10_000_000);

  assert.equal(plan.appliedAmount, 10_000_000);
  assert.equal(plan.settledCount, 12);
  assert.equal(plan.partialInvoiceId, 13);
  assert.equal(plan.allocations.find((item) => item.invoiceId === 13)?.balanceAfter, 600_000);
  assert.equal(plan.resultingDebt, 1_500_000);
});

test("pays the legacy opening balance before allocating money to invoices", () => {
  const openingDebt = 119_000;
  const adjustedFirstTwelve = [...firstTwelve];
  adjustedFirstTwelve[0] -= openingDebt;
  const sales = invoices([...adjustedFirstTwelve, 1_200_000]);
  const customer = { id: 3, debt: 10_719_000, unallocatedDebt: openingDebt };
  const plan = calculatePaymentPlan(sales, customer, 10_000_000);

  assert.equal(plan.openingApplied, openingDebt);
  assert.equal(plan.settledCount, 12);
  assert.equal(plan.partialInvoiceId, 13);
  assert.equal(plan.allocations.find((item) => item.invoiceId === 13)?.balanceAfter, 600_000);
});

test("uses explicit invoice balance and never accepts more than the debt", () => {
  const sale = { payment: "نسیه", total: 1_000_000, creditPaid: 800_000, debtBalance: 250_000 };
  assert.equal(invoiceCredit(sale), 800_000);
  assert.equal(invoiceBalance(sale), 250_000);
  const plan = calculatePaymentPlan([{ ...sale, id: 1, customerId: 3, date: "2024-01-01" }], { id: 3, debt: 250_000 }, 400_000);
  assert.equal(plan.appliedAmount, 250_000);
  assert.equal(plan.unappliedAmount, 150_000);
  assert.equal(plan.resultingDebt, 0);
});

test("revalues an unpaid invoice from the sale price to today's product price", () => {
  const sale = { payment: "نسیه", total: 500_000, creditPaid: 500_000, debtBalance: 500_000, items: [{ productId: 8, qty: 1, price: 500_000 }] };
  const result = calculateReplacementBalance(sale, [{ id: 8, sellPrice: 1_000_000 }]);
  assert.equal(result.originalGoodsValue, 500_000);
  assert.equal(result.currentGoodsValue, 1_000_000);
  assert.equal(result.newBalance, 1_000_000);
  assert.equal(result.difference, 500_000);
});

test("uses the original-price principal so repeated market updates do not compound", () => {
  const sale = { payment: "نسیه", total: 500_000, creditPaid: 500_000, debtBalance: 1_000_000, pricingPrincipalBalance: 500_000, items: [{ productId: 8, qty: 1, price: 500_000 }] };
  const unchanged = calculateReplacementBalance(sale, [{ id: 8, sellPrice: 1_000_000 }]);
  const reduced = calculateReplacementBalance({ ...sale, debtBalance: 500_000, pricingPrincipalBalance: 250_000 }, [{ id: 8, sellPrice: 1_000_000 }]);
  assert.equal(unchanged.newBalance, 1_000_000);
  assert.equal(unchanged.difference, 0);
  assert.equal(reduced.newBalance, 500_000);
});
