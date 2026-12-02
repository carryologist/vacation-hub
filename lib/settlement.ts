interface SharedExpense {
  paid_by: string;
  amount: number | string;
}

export function calculateSettlement(expenses: SharedExpense[], groupSize: number) {
  const paidBy = new Map<string, number>();
  for (const expense of expenses) {
    const cents = Math.round(Number(expense.amount) * 100);
    if (!Number.isSafeInteger(cents) || cents <= 0 || !expense.paid_by.trim()) continue;
    const payer = expense.paid_by.trim();
    paidBy.set(payer, (paidBy.get(payer) ?? 0) + cents);
  }
  if (paidBy.size === 0) return null;

  const members = [...paidBy.keys()].sort((a, b) => a.localeCompare(b));
  const people = Math.max(members.length, groupSize);
  for (let i = 1; members.length < people; i++) {
    const name = `Unnamed guest ${i}`;
    if (!paidBy.has(name)) members.push(name);
  }

  const total = [...paidBy.values()].reduce((sum, value) => sum + value, 0);
  const baseShare = Math.floor(total / people);
  const extraCents = total % people;
  const balances = members.map((name, index) => {
    const paid = paidBy.get(name) ?? 0;
    const share = baseShare + (index < extraCents ? 1 : 0);
    return { name, paid, share, net: paid - share };
  });

  const debtors = balances.filter(({ net }) => net < 0)
    .map(({ name, net }) => ({ name, remaining: -net }))
    .sort((a, b) => b.remaining - a.remaining);
  const creditors = balances.filter(({ net }) => net > 0)
    .map(({ name, net }) => ({ name, remaining: net }))
    .sort((a, b) => b.remaining - a.remaining);
  const settlements = [];
  let debtor = 0;
  let creditor = 0;
  while (debtor < debtors.length && creditor < creditors.length) {
    const from = debtors[debtor];
    const to = creditors[creditor];
    const cents = Math.min(from.remaining, to.remaining);
    settlements.push({ from: from.name, to: to.name, amount: cents / 100 });
    from.remaining -= cents;
    to.remaining -= cents;
    if (!from.remaining) debtor++;
    if (!to.remaining) creditor++;
  }

  return {
    members,
    settlements,
    totals: Object.fromEntries(balances.map(({ name, paid, share, net }) => [
      name, { paid: paid / 100, share: share / 100, net: net / 100 },
    ])),
  };
}
