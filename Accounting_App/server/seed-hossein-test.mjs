import { closeDatabase, createBackup, initializeDatabase, loadState, saveState } from "./database.mjs";

const CUSTOMER_NAME = "حسین کریمی";
const TEST_TAG = "hossein-old-invoices-v1";
const FIRST_TWELVE_BASE = [700_000, 750_000, 800_000, 650_000, 900_000, 850_000, 700_000, 800_000, 750_000, 850_000, 900_000, 750_000];
const LATER_AMOUNTS = [450_000, 520_000, 680_000, 740_000, 860_000, 950_000, 1_100_000, 1_250_000, 1_400_000];
const DAY_MS = 86_400_000;

const nonNegative = (value) => Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 0);
const creditOf = (sale) => nonNegative(sale.creditPaid ?? (sale.payment === "نسیه" ? sale.total : 0));
const balanceOf = (sale) => nonNegative(sale.debtBalance ?? creditOf(sale));
const isoDate = (timestamp) => new Date(timestamp).toISOString().slice(0, 10);
const addDays = (date, days) => isoDate(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS);

function distributeTotal(base, target) {
  const baseTotal = base.reduce((sum, value) => sum + value, 0);
  const values = base.slice(0, -1).map((value) => Math.max(1, Math.round(value * target / baseTotal)));
  values.push(Math.max(1, target - values.reduce((sum, value) => sum + value, 0)));
  return values;
}

function migrateCustomerBalances(state, customer) {
  const sales = state.sales
    .filter((sale) => sale.customerId === customer.id && !sale.returned && creditOf(sale) > 0)
    .sort((a, b) => String(a.createdAt || a.date).localeCompare(String(b.createdAt || b.date)) || Number(a.id) - Number(b.id));
  const fixed = sales.filter((sale) => sale.debtBalance != null).reduce((sum, sale) => sum + balanceOf(sale), 0);
  const missing = sales.filter((sale) => sale.debtBalance == null);
  const missingCredit = missing.reduce((sum, sale) => sum + creditOf(sale), 0);
  const targetMissing = Math.min(missingCredit, Math.max(0, nonNegative(customer.debt) - fixed));
  let paidPool = Math.max(0, missingCredit - targetMissing);
  const balances = new Map();

  for (const sale of missing) {
    const credit = creditOf(sale);
    const settled = Math.min(credit, paidPool);
    paidPool -= settled;
    balances.set(sale.id, credit - settled);
  }
  state.sales = state.sales.map((sale) => balances.has(sale.id) ? { ...sale, debtBalance: balances.get(sale.id), debtAdjustments: sale.debtAdjustments || [] } : sale);
  const invoiceDebt = state.sales.filter((sale) => sale.customerId === customer.id && !sale.returned).reduce((sum, sale) => sum + balanceOf(sale), 0);
  customer.unallocatedDebt = Math.max(0, nonNegative(customer.debt) - invoiceDebt);
  customer.creditDays = Number.isFinite(Number(customer.creditDays)) ? Number(customer.creditDays) : 30;
  return customer.unallocatedDebt;
}

async function main() {
  await initializeDatabase();
  const state = await loadState();
  const customer = state.customers.find((item) => String(item.name || "").trim() === CUSTOMER_NAME);
  if (!customer) throw new Error(`مشتری «${CUSTOMER_NAME}» پیدا نشد.`);

  const existing = state.sales.filter((sale) => sale.testDataTag === TEST_TAG);
  if (existing.length) {
    console.log(JSON.stringify({ status: "already-seeded", customer: CUSTOMER_NAME, invoices: existing.length }, null, 2));
    return;
  }
  if (!state.products.length) throw new Error("برای ساخت فاکتور آزمایشی، حداقل یک کالا لازم است.");

  const openingDebt = migrateCustomerBalances(state, customer);
  const firstTwelveTarget = Math.max(1_200_000, 9_400_000 - openingDebt);
  const firstTwelve = distributeTotal(FIRST_TWELVE_BASE, firstTwelveTarget);
  const amounts = [...firstTwelve, 1_200_000];
  while (amounts.length < 100) amounts.push(LATER_AMOUNTS[(amounts.length - 13) % LATER_AMOUNTS.length]);

  const maxSaleId = state.sales.reduce((max, sale) => Math.max(max, Number(sale.id) || 0), 0);
  const startId = Math.max(Date.now(), maxSaleId + 1);
  const startDate = Date.parse("2023-10-05T00:00:00Z");
  const fakeSales = amounts.map((amount, index) => {
    const product = state.products[index % state.products.length];
    const date = isoDate(startDate + index * 6 * DAY_MS);
    return {
      id: startId + index,
      date,
      createdAt: `${date}T09:${String(index % 60).padStart(2, "0")}:00.000Z`,
      dueDate: addDays(date, 30),
      customerId: customer.id,
      customerName: customer.name,
      items: [{ productId: product.id, name: product.name, qty: 1, price: amount, buyPrice: nonNegative(product.buyPrice), unit: product.unit || "عدد" }],
      subtotal: amount,
      discount: 0,
      total: amount,
      payment: "نسیه",
      cashPaid: 0,
      cardPaid: 0,
      creditPaid: amount,
      debtBalance: amount,
      debtAdjustments: [],
      cashier: "داده آزمایشی",
      note: `[داده آزمایشی] فاکتور قدیمی ${index + 1} از 100 برای آزمون گردش حساب`,
      returnRecords: [],
      testDataTag: TEST_TAG,
    };
  });

  const fakeTotal = amounts.reduce((sum, amount) => sum + amount, 0);
  customer.debt = nonNegative(customer.debt) + fakeTotal;
  customer.totalBuy = nonNegative(customer.totalBuy) + fakeTotal;
  state.sales = [...state.sales, ...fakeSales];

  const backup = await createBackup("before-hossein-test-data");
  const saved = await saveState(state, null, state.databaseMeta.revision);
  console.log(JSON.stringify({
    status: "seeded",
    backup: backup.target,
    revision: saved.revision,
    customer: CUSTOMER_NAME,
    customerId: customer.id,
    invoicesAdded: fakeSales.length,
    fakeTotal,
    openingDebt,
    firstTwelveTotal: firstTwelve.reduce((sum, amount) => sum + amount, 0),
    paymentScenario: "پرداخت ۱۰٬۰۰۰٬۰۰۰ تومان: ۱۲ فاکتور کامل و فاکتور سیزدهم با مانده ۶۰۰٬۰۰۰ تومان",
    resultingCustomerDebt: customer.debt,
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
