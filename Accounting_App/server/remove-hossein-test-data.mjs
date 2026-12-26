import { closeDatabase, createBackup, initializeDatabase, loadState, saveState } from "./database.mjs";

const CUSTOMER_NAME = "حسین کریمی";
const TEST_TAG = "hossein-old-invoices-v1";
const nonNegative = (value) => Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 0);

async function main() {
  await initializeDatabase();
  const state = await loadState();
  const taggedSales = state.sales.filter((sale) => sale.testDataTag === TEST_TAG);

  if (!taggedSales.length) {
    console.log(JSON.stringify({ status: "already-clean", removedInvoices: 0 }, null, 2));
    return;
  }

  const taggedIds = new Set(taggedSales.map((sale) => sale.id));
  const linkedPayments = state.transactions.filter((transaction) =>
    (transaction.allocations || []).some((allocation) => taggedIds.has(allocation.invoiceId)),
  );
  const changedSales = taggedSales.filter((sale) =>
    sale.returned || (sale.returnRecords || []).length || (sale.debtAdjustments || []).length,
  );

  if (linkedPayments.length || changedSales.length) {
    throw new Error("داده‌های آزمایشی بعد از ساخت استفاده شده‌اند؛ پاک‌سازی خودکار برای جلوگیری از حذف اشتباه متوقف شد.");
  }

  const customer = state.customers.find((item) => String(item.name || "").trim() === CUSTOMER_NAME);
  if (!customer) throw new Error(`مشتری «${CUSTOMER_NAME}» پیدا نشد.`);

  const removedTotal = taggedSales.reduce((sum, sale) => sum + nonNegative(sale.total), 0);
  const removedBalance = taggedSales.reduce((sum, sale) => sum + nonNegative(sale.debtBalance), 0);
  const backup = await createBackup("before-remove-test-data");

  customer.debt = Math.max(0, nonNegative(customer.debt) - removedBalance);
  customer.totalBuy = Math.max(0, nonNegative(customer.totalBuy) - removedTotal);
  state.sales = state.sales.filter((sale) => sale.testDataTag !== TEST_TAG);

  const saved = await saveState(state, null, state.databaseMeta.revision);
  console.log(JSON.stringify({
    status: "cleaned",
    backup: backup.target,
    revision: saved.revision,
    customer: CUSTOMER_NAME,
    removedInvoices: taggedSales.length,
    removedTotal,
    removedBalance,
    remainingCustomerDebt: customer.debt,
    remainingCustomerTotalBuy: customer.totalBuy,
  }, null, 2));
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
