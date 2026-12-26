const moneyValue = (value) => Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 0);

export function invoiceCredit(sale) {
  return moneyValue(sale?.creditPaid ?? (sale?.payment === "نسیه" ? sale?.total : 0));
}

export function invoiceBalance(sale) {
  return moneyValue(sale?.debtBalance ?? invoiceCredit(sale));
}

export function calculateReplacementBalance(sale, products) {
  const productById = new Map((products || []).map((product) => [product.id, product]));
  const originalGoodsValue = (sale?.items || []).reduce((sum, item) => sum + moneyValue(item?.qty) * moneyValue(item?.price), 0);
  let matchedItems = 0;
  const currentGoodsValue = (sale?.items || []).reduce((sum, item) => {
    const product = productById.get(item?.productId);
    if (product && Number.isFinite(Number(product.sellPrice))) matchedItems += 1;
    const currentPrice = product && Number.isFinite(Number(product.sellPrice)) ? moneyValue(product.sellPrice) : moneyValue(item?.price);
    return sum + moneyValue(item?.qty) * currentPrice;
  }, 0);
  const currentBalance = invoiceBalance(sale);
  const principalBalance = moneyValue(sale?.pricingPrincipalBalance ?? Math.min(currentBalance, invoiceCredit(sale)));
  const priceRatio = originalGoodsValue > 0 ? currentGoodsValue / originalGoodsValue : 1;
  const newBalance = Math.max(0, Math.round(principalBalance * priceRatio));

  return {
    originalGoodsValue,
    currentGoodsValue,
    principalBalance,
    currentBalance,
    newBalance,
    difference: newBalance - currentBalance,
    priceRatio,
    matchedItems,
    totalItems: (sale?.items || []).length,
  };
}

export function calculatePaymentPlan(sales, customer, requestedAmount) {
  const requested = moneyValue(requestedAmount);
  const payable = Math.min(moneyValue(customer?.debt), requested);
  let remaining = payable;
  const allocations = [];
  const openingBefore = moneyValue(customer?.unallocatedDebt);

  if (openingBefore > 0 && remaining > 0) {
    const applied = Math.min(openingBefore, remaining);
    allocations.push({ kind: "opening", amount: applied, balanceBefore: openingBefore, balanceAfter: openingBefore - applied });
    remaining -= applied;
  }

  const openInvoices = (sales || [])
    .filter((sale) => sale?.customerId === customer?.id && !sale?.returned && invoiceBalance(sale) > 0)
    .sort((a, b) => String(a.createdAt || a.date).localeCompare(String(b.createdAt || b.date)) || Number(a.id) - Number(b.id));

  for (const sale of openInvoices) {
    if (remaining <= 0) break;
    const before = invoiceBalance(sale);
    const applied = Math.min(before, remaining);
    allocations.push({ kind: "invoice", invoiceId: sale.id, amount: applied, balanceBefore: before, balanceAfter: before - applied });
    remaining -= applied;
  }

  const invoiceAllocations = allocations.filter((item) => item.kind === "invoice");
  return {
    requestedAmount: requested,
    appliedAmount: payable - remaining,
    unappliedAmount: Math.max(0, requested - (payable - remaining)),
    openingApplied: allocations.find((item) => item.kind === "opening")?.amount || 0,
    allocations,
    settledCount: invoiceAllocations.filter((item) => item.balanceBefore > 0 && item.balanceAfter === 0).length,
    partialInvoiceId: invoiceAllocations.find((item) => item.balanceAfter > 0)?.invoiceId ?? null,
    resultingDebt: Math.max(0, moneyValue(customer?.debt) - (payable - remaining)),
  };
}
