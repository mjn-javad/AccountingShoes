const cents = (value) => Math.round((Number(value) || 0) * 100);
const time = (value) => new Date(value).getTime() || 0;

function paymentEvents(sale) {
  return sale.payments?.length ? sale.payments :
    sale.paid > 0 ? [{ amount: sale.paid, paidAt: sale.createdAt || sale.date, method: sale.paymentMethod }] : [];
}

export function saleReturnCredits(sale) {
  const events = paymentEvents(sale);
  const credits = new Map();
  let returned = 0;
  for (const entry of [...(sale.returnRecords || [])].sort((a, b) => time(a.date) - time(b.date))) {
    const amount = cents(entry.amount);
    const paid = events.reduce((sum, payment) =>
      time(payment.paidAt) <= time(entry.date) ? sum + cents(payment.amount) : sum, 0);
    const unpaid = Math.max(0, cents(sale.total) - returned - paid);
    credits.set(entry.id, (entry.creditAmount == null ? Math.max(0, amount - unpaid) : cents(entry.creditAmount)) / 100);
    returned += amount;
  }
  return credits;
}

export function customerStatementTotals(sales, accountPayments) {
  let invoices = 0;
  let payments = accountPayments.reduce((sum, payment) => sum + cents(payment.amount), 0);
  let returns = 0;
  let paidReturns = 0;
  for (const sale of sales) {
    const total = cents(sale.total);
    invoices += total;
    for (const payment of paymentEvents(sale)) {
      if (!["account", "credit"].includes(payment.method)) payments += cents(payment.amount);
    }
    const returned = (sale.returnRecords || []).reduce((sum, entry) => sum + cents(entry.amount), 0);
    for (const amount of saleReturnCredits(sale).values()) paidReturns += cents(amount);
    returns += Math.max(returned, cents(sale.returnedTotal));
  }
  return {
    invoices: invoices / 100,
    payments: payments / 100,
    returns: returns / 100,
    paidReturns: paidReturns / 100,
    balance: (invoices - payments - returns) / 100,
  };
}

/** @returns {Array<[string, number]>} */
export function statementTotalRows(totals) {
  return [
    ["Total invoices", totals.invoices],
    ["Total payments", totals.payments],
    ["Total returns", totals.returns],
    ["Credit from paid returns", totals.paidReturns],
    ["Net balance", totals.balance],
  ];
}

export function signedBalance(amount, format) {
  return amount > 0 ? "+" + format(amount) : amount < 0 ? "-" + format(-amount) : format(0);
}
