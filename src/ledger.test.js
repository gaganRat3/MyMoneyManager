import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ACCOUNTS,
  slugifyAccountId,
  parseRupeesToPaise,
  calculateBalances,
  findNegativeBalanceAccount,
  accountHasTransactions,
  calculateReport,
  shiftMonth,
  calculateMonthlyTrend,
  advanceRecurringDate,
  collectDueRecurringTransactions,
  sortTransactions,
  filterTransactions,
  transactionsToCSV,
  validateBackupPayload,
} from "./ledger.js";

test("parseRupeesToPaise parses valid amounts and rejects >2 decimals", () => {
  assert.equal(parseRupeesToPaise("100"), 10000);
  assert.equal(parseRupeesToPaise("12.34"), 1234);
  assert.equal(parseRupeesToPaise("0.5"), 50);
  assert.equal(parseRupeesToPaise(".5"), 50);
  assert.equal(parseRupeesToPaise("0", { allowZero: true }), 0);

  assert.equal(parseRupeesToPaise("0"), null);
  assert.equal(parseRupeesToPaise("-10"), null);
  assert.equal(parseRupeesToPaise("12.345"), null);
  assert.equal(parseRupeesToPaise("abc"), null);
});

test("slugifyAccountId generates unique slugs", () => {
  const existing = [{ id: "hdfc-bank" }, { id: "hdfc-bank-2" }];
  assert.equal(slugifyAccountId("ICICI Bank", existing), "icici-bank");
  assert.equal(slugifyAccountId("HDFC Bank", existing), "hdfc-bank-3");
});

test("calculateBalances, findNegativeBalanceAccount, and accountHasTransactions work with dynamic accounts", () => {
  const accounts = [
    { id: "kotak", name: "Kotak", openingBalancePaise: 50000 },
    { id: "cash", name: "Cash", openingBalancePaise: 10000 },
    { id: "upi", name: "UPI", openingBalancePaise: 0 },
  ];
  const txs = [
    { id: 1, type: "income", accountId: "kotak", amountPaise: 25000 },
    { id: 2, type: "expense", accountId: "kotak", amountPaise: 40000 },
    {
      id: 3,
      type: "transfer",
      fromAccountId: "kotak",
      toAccountId: "cash",
      amountPaise: 15000,
    },
  ];

  const result = calculateBalances(txs, accounts);
  assert.deepEqual(result.balances, { kotak: 20000, cash: 25000, upi: 0 });
  assert.equal(result.income, 25000);
  assert.equal(result.expenses, 40000);
  assert.equal(result.total, 45000);
  assert.equal(findNegativeBalanceAccount(txs, accounts), null);
  assert.equal(accountHasTransactions("kotak", txs), true);
  assert.equal(accountHasTransactions("upi", txs), false);

  const withoutIncome = txs.filter((t) => t.id !== 1);
  assert.equal(findNegativeBalanceAccount(withoutIncome, accounts)?.id, "kotak");
});

test("calculateReport and calculateMonthlyTrend summarize monthly cash flow", () => {
  const txs = [
    { type: "income", date: "2026-10-10", amountPaise: 50000 },
    { type: "income", date: "2026-12-01", amountPaise: 100000 },
    {
      type: "expense",
      date: "2026-12-02",
      category: "Food",
      amountPaise: 12000,
    },
    {
      type: "expense",
      date: "2026-12-03",
      category: "Travel",
      amountPaise: 30000,
    },
  ];

  const report = calculateReport(txs, "2026-12");
  assert.equal(report.income, 100000);
  assert.equal(report.expenses, 42000);
  assert.equal(report.savings, 58000);
  assert.deepEqual(report.categories, [
    ["Travel", 30000],
    ["Food", 12000],
  ]);

  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  const trend = calculateMonthlyTrend(txs, "2026-12", 3);
  assert.deepEqual(trend, [
    { month: "2026-10", income: 50000, expenses: 0, savings: 50000 },
    { month: "2026-11", income: 0, expenses: 0, savings: 0 },
    { month: "2026-12", income: 100000, expenses: 42000, savings: 58000 },
  ]);
});

test("advanceRecurringDate clamps month-end dates and handles leap years", () => {
  assert.equal(advanceRecurringDate("2025-01-31", "monthly"), "2025-02-28");
  assert.equal(advanceRecurringDate("2024-01-31", "monthly"), "2024-02-29");
  assert.equal(advanceRecurringDate("2026-12-28", "weekly"), "2027-01-04");
});

test("collectDueRecurringTransactions applies income before expenses and skips overdrafts", () => {
  const accounts = [
    { id: "kotak", name: "Kotak", openingBalancePaise: 0 },
    { id: "cash", name: "Cash", openingBalancePaise: 0 },
  ];
  const rules = [
    {
      id: 1,
      type: "expense",
      accountId: "kotak",
      category: "Rent",
      amountPaise: 20000,
      frequency: "monthly",
      nextDate: "2026-12-01",
      active: true,
    },
    {
      id: 2,
      type: "income",
      accountId: "kotak",
      category: "Salary",
      amountPaise: 50000,
      frequency: "monthly",
      nextDate: "2026-12-01",
      active: true,
    },
    {
      id: 3,
      type: "expense",
      accountId: "cash",
      category: "Food",
      amountPaise: 5000,
      frequency: "weekly",
      nextDate: "2026-12-05",
      active: true,
    },
  ];

  const { generatedTransactions, updatedRules, skippedRules } =
    collectDueRecurringTransactions(rules, [], accounts, "2026-12-06");

  // Salary (+50000) funds Rent (-20000), while Cash Food (-5000) is skipped (0 balance).
  assert.equal(generatedTransactions.length, 2);
  assert.equal(generatedTransactions[0].type, "income");
  assert.equal(generatedTransactions[1].type, "expense");
  assert.equal(updatedRules.length, 2);
  assert.equal(skippedRules.length, 1);
  assert.equal(skippedRules[0].rule.id, 3);
});

test("sortTransactions and filterTransactions order by date then createdAt", () => {
  const txs = [
    {
      id: 1,
      type: "expense",
      accountId: "cash",
      category: "Food",
      note: "Tea",
      date: "2026-12-01",
      createdAt: 100,
      amountPaise: 2000,
    },
    {
      id: 2,
      type: "expense",
      accountId: "kotak",
      category: "Rent",
      note: "December",
      date: "2026-12-05",
      createdAt: 50,
      amountPaise: 100000,
    },
    {
      id: 3,
      type: "transfer",
      fromAccountId: "kotak",
      toAccountId: "cash",
      note: "ATM",
      date: "2026-12-05",
      createdAt: 200,
      amountPaise: 50000,
    },
  ];

  assert.deepEqual(
    sortTransactions(txs).map((t) => t.id),
    [3, 2, 1],
  );
  assert.deepEqual(
    filterTransactions(txs, { query: "tea" }).map((t) => t.id),
    [1],
  );
  assert.deepEqual(
    filterTransactions(txs, { accountId: "cash", type: "transfer" }).map(
      (t) => t.id,
    ),
    [3],
  );
});

test("transactionsToCSV neutralizes formula prefixes and formats amounts", () => {
  const csv = transactionsToCSV(
    [
      {
        type: "expense",
        accountId: "cash",
        category: "Food",
        date: "2026-12-05",
        note: "=SUM(A1)",
        amountPaise: 1550,
        createdAt: 1,
      },
    ],
    DEFAULT_ACCOUNTS,
  );

  const lines = csv.split("\r\n");
  assert.equal(lines.length, 2);
  assert.ok(lines[1].includes("15.50"));
  assert.ok(lines[1].includes("'=SUM(A1)"));
});

test("validateBackupPayload supports v1 and v2 backups and enforces invariants", () => {
  const v1 = validateBackupPayload({
    openingBalances: { kotak: 10000, cash: 0 },
    transactions: [
      {
        type: "expense",
        accountId: "kotak",
        category: "Food",
        date: "2026-12-05",
        note: "Lunch",
        amountPaise: 5000,
        createdAt: 1000,
      },
    ],
    budgets: [{ month: "2026-12", category: "Food", limitPaise: 20000 }],
  });

  assert.equal(v1.accounts.length, 2);
  assert.equal(v1.accounts[0].openingBalancePaise, 10000);
  assert.equal(v1.transactions.length, 1);

  const v2 = validateBackupPayload({
    version: 2,
    accounts: [{ id: "sbi", name: "SBI", openingBalancePaise: 50000 }],
    categories: { income: ["Freelance"], expense: ["Rent"] },
    transactions: [],
    budgets: [],
    recurring: [
      {
        type: "expense",
        accountId: "sbi",
        category: "Rent",
        amountPaise: 10000,
        frequency: "monthly",
        nextDate: "2027-01-01",
      },
    ],
  });

  assert.equal(v2.accounts[0].id, "sbi");
  assert.deepEqual(v2.categories.income, ["Freelance"]);
  assert.equal(v2.recurring.length, 1);

  assert.throws(() =>
    validateBackupPayload({
      openingBalances: { kotak: 1000, cash: 0 },
      transactions: [
        {
          type: "expense",
          accountId: "kotak",
          category: "Food",
          date: "2026-12-05",
          amountPaise: 5000,
        },
      ],
      budgets: [],
    }),
  );
});
