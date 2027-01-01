const cents = (value) => Math.round(Number(value || 0) * 100);

export function invoiceItemFields(item, product) {
  const parts = String(item.name || "").split("·").map((part) => part.trim());
  const reportedSize = parts.find((part) => /^size\s+/i.test(part));
  const hasSnapshot = parts.length >= 4 && !!reportedSize;
  return {
    code: String(item.code || (hasSnapshot && parts[0] !== "No code" && parts[0]) || product?.code || ""),
    color: String(item.color || (hasSnapshot && parts[2]) || product?.color || ""),
    size: String(item.size || reportedSize?.replace(/^size\s+/i, "") || ""),
  };
}

export function planAccountPayment(sales, amount, previousCredit, paidAt) {
  const paymentDay = paidAt.slice(0, 10);
  let remaining = cents(amount) + cents(previousCredit);
  const allocations = [];
  const ordered = sales
    .filter((sale) => {
      const soldAt = sale.createdAt || sale.date;
      return soldAt && soldAt.slice(0, 10) <= paymentDay;
    })
    .sort((a, b) => Date.parse(a.createdAt || a.date) - Date.parse(b.createdAt || b.date) ||
      String(a.id).localeCompare(String(b.id)));
  for (const sale of ordered) {
    const itemReturns = (sale.returnRecords || []).reduce((sum, entry) => sum + cents(entry.amount), 0);
    const returned = Math.max(cents(sale.returnedTotal), itemReturns);
    const due = cents(sale.total) - returned - cents(sale.paid);
    if (due <= 0) continue;
    if (remaining < due) break;
    remaining -= due;
    allocations.push({ invoiceId: String(sale.id), amount: due / 100 });
  }
  return {
    allocations,
    allocatedAmount: (cents(amount) + cents(previousCredit) - remaining) / 100,
    unusedCredit: remaining / 100,
  };
}
