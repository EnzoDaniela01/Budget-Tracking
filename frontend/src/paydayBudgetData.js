export function parsePesoCents(value) {
  const amount = value.trim();
  if (!/^(?:\d+|\d*\.\d{1,2}|\d+\.)$/.test(amount)) return null;

  const [pesos, centavos = ''] = amount.split('.');
  const cents = Number(pesos + centavos.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function isCutoffDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    return false;
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isAmount(value, minimum = 0) {
  return Number.isSafeInteger(value) && value >= minimum;
}

function hasUniqueValues(items, field) {
  return new Set(items.map(item => item[field])).size === items.length;
}

export function summarizePayday(cutoff) {
  let total = 0;
  let paid = 0;
  for (const payable of cutoff.payables) {
    total += payable.amountCents;
    if (payable.status === 'Paid') paid += payable.amountCents;
  }
  return {
    total,
    paid,
    leftFromSalary: cutoff.expectedSalaryCents - total,
    stillToPay: total - paid,
  };
}

function isPayable(payable) {
  return payable && typeof payable.id === 'string'
    && typeof payable.name === 'string' && payable.name.trim().length > 0
    && isAmount(payable.amountCents, 1)
    && ['Pending', 'Paid'].includes(payable.status)
    && typeof payable.notes === 'string';
}

function isCutoff(cutoff) {
  return cutoff && typeof cutoff.id === 'string' && isCutoffDate(cutoff.date)
    && isAmount(cutoff.currentBudgetCents) && isAmount(cutoff.expectedSalaryCents)
    && Array.isArray(cutoff.payables) && cutoff.payables.every(isPayable)
    && hasUniqueValues(cutoff.payables, 'id')
    && isAmount(summarizePayday(cutoff).total);
}

export function isPaydayBudget(budget) {
  return budget && Array.isArray(budget.cutoffs) && budget.cutoffs.every(isCutoff)
    && hasUniqueValues(budget.cutoffs, 'id') && hasUniqueValues(budget.cutoffs, 'date')
    && (budget.selectedId === null || budget.cutoffs.some(cutoff => cutoff.id === budget.selectedId));
}
