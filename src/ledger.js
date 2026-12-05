export const DEFAULT_ACCOUNTS = [
  { id: "kotak", name: "Kotak Mahindra Bank", openingBalancePaise: 0 },
  { id: "cash", name: "Cash", openingBalancePaise: 0 },
];

export const DEFAULT_CATEGORIES = {
  income: ["Salary", "Bonus", "Refund", "Gift", "Other"],
  expense: ["Food", "Travel", "Rent", "Shopping", "Bills", "Health", "Other"],
};

export function accountName(id, accounts = DEFAULT_ACCOUNTS) {
  return accounts.find((account) => account.id === id)?.name || "Unknown";
}

export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function slugifyAccountId(name, existingAccounts = []) {
  const base =
    String(name || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "account";

  const existingIds = new Set(existingAccounts.map((a) => a.id));
  if (!existingIds.has(base)) return base;

  let suffix = 2;
  while (existingIds.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

/**
 * Strictly parses a rupee amount string/number into integer paise without silent rounding.
 * Returns null if invalid, negative (unless allowZero and 0), or has >2 decimal places.
 */
export function parseRupeesToPaise(rawValue, { allowZero = false } = {}) {
  const normalized = String(rawValue ?? "").trim();
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(normalized)) {
    return null;
  }

  const [rupeesPart = "0", paisePart = ""] = normalized.split(".");
  const rupees = rupeesPart === "" ? 0 : Number(rupeesPart);
  const paise = Number(paisePart.padEnd(2, "0"));

  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) {
    return null;
  }

  const totalPaise = rupees * 100 + paise;
  if (!Number.isSafeInteger(totalPaise)) {
    return null;
  }

  if (!allowZero && totalPaise <= 0) {
    return null;
  }

  return totalPaise;
}

export function calculateBalances(
  transactionList = [],
  accounts = DEFAULT_ACCOUNTS,
) {
  const balances = {};
  for (const account of accounts) {
    balances[account.id] = account.openingBalancePaise || 0;
  }

  let income = 0;
  let expenses = 0;

  for (const t of transactionList) {
    if (t.type === "income") {
      balances[t.accountId] = (balances[t.accountId] || 0) + t.amountPaise;
      income += t.amountPaise;
    } else if (t.type === "expense") {
      balances[t.accountId] = (balances[t.accountId] || 0) - t.amountPaise;
      expenses += t.amountPaise;
    } else if (t.type === "transfer") {
      balances[t.fromAccountId] =
        (balances[t.fromAccountId] || 0) - t.amountPaise;
      balances[t.toAccountId] = (balances[t.toAccountId] || 0) + t.amountPaise;
    }
  }

  const total = Object.values(balances).reduce((sum, val) => sum + val, 0);

  return {
    balances,
    income,
    expenses,
    total,
  };
}

export function findNegativeBalanceAccount(
  transactionList,
  accounts = DEFAULT_ACCOUNTS,
) {
  const { balances } = calculateBalances(transactionList, accounts);
  return accounts.find((account) => balances[account.id] < 0) || null;
}

export function accountHasTransactions(accountId, transactionList = []) {
  return transactionList.some(
    (t) =>
      t.accountId === accountId ||
      t.fromAccountId === accountId ||
      t.toAccountId === accountId,
  );
}

export function calculateReport(transactionList = [], month) {
  const monthly = transactionList.filter(
    (transaction) =>
      typeof transaction.date === "string" &&
      transaction.date.startsWith(month),
  );

  let income = 0;
  let expenses = 0;
  const categoryTotals = {};

  for (const transaction of monthly) {
    if (transaction.type === "income") {
      income += transaction.amountPaise;
    } else if (transaction.type === "expense") {
      expenses += transaction.amountPaise;
      const category = transaction.category || "Other";
      categoryTotals[category] =
        (categoryTotals[category] || 0) + transaction.amountPaise;
    }
  }

  const categories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);

  return {
    income,
    expenses,
    savings: income - expenses,
    categories,
    transactionCount: monthly.length,
  };
}

export function shiftMonth(monthStr, deltaMonths) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthStr || ""));
  if (!match) return localDate().slice(0, 7);

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1 + deltaMonths;
  const d = new Date(year, monthIndex, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function calculateMonthlyTrend(
  transactionList = [],
  endMonth = localDate().slice(0, 7),
  monthsCount = 6,
) {
  const months = [];
  for (let offset = -(monthsCount - 1); offset <= 0; offset += 1) {
    const month = shiftMonth(endMonth, offset);
    const report = calculateReport(transactionList, month);
    months.push({
      month,
      income: report.income,
      expenses: report.expenses,
      savings: report.savings,
    });
  }
  return months;
}

export function advanceRecurringDate(dateStr, frequency) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (frequency === "weekly") {
    const d = new Date(year, month - 1, day + 7);
    return localDate(d);
  }

  if (frequency === "monthly") {
    // Clamp day to the last day of the target month (e.g. Jan 31 -> Feb 28/29).
    const targetMonthLastDay = new Date(year, month + 1, 0).getDate();
    const clampedDay = Math.min(day, targetMonthLastDay);
    const d = new Date(year, month, clampedDay);
    return localDate(d);
  }

  return null;
}

/**
 * Generates due transactions from active recurring rules up to `todayStr`
 * while preserving the non-negative account balance invariant.
 */
export function collectDueRecurringTransactions(
  rules = [],
  existingTransactions = [],
  accounts = DEFAULT_ACCOUNTS,
  todayStr = localDate(),
) {
  const generatedTransactions = [];
  const updatedRules = [];
  const skippedRules = [];

  // Process income rules first so salary/income can fund same-day recurring expenses.
  const orderedRules = [...rules].sort((a, b) => {
    if (a.type === "income" && b.type !== "income") return -1;
    if (a.type !== "income" && b.type === "income") return 1;
    return String(a.nextDate || "").localeCompare(String(b.nextDate || ""));
  });

  let simulatedTransactions = [...existingTransactions];

  for (const rule of orderedRules) {
    if (!rule.active || !rule.nextDate || rule.nextDate > todayStr) {
      continue;
    }

    let cursorDate = rule.nextDate;
    let safetyCounter = 0;
    let blocked = false;

    while (cursorDate && cursorDate <= todayStr && safetyCounter < 36) {
      safetyCounter += 1;
      const candidate = {
        type: rule.type,
        amountPaise: rule.amountPaise,
        date: cursorDate,
        note: rule.note || "",
        createdAt: Date.now() + generatedTransactions.length,
        ...(rule.type === "transfer"
          ? {
              fromAccountId: rule.fromAccountId,
              toAccountId: rule.toAccountId,
            }
          : {
              accountId: rule.accountId,
              category: rule.category || "Other",
            }),
      };

      const nextSimulated = [...simulatedTransactions, candidate];
      if (findNegativeBalanceAccount(nextSimulated, accounts)) {
        blocked = true;
        skippedRules.push({ rule, date: cursorDate });
        break;
      }

      simulatedTransactions = nextSimulated;
      generatedTransactions.push(candidate);
      cursorDate = advanceRecurringDate(cursorDate, rule.frequency);
    }

    if (cursorDate && cursorDate !== rule.nextDate) {
      updatedRules.push({ ...rule, nextDate: cursorDate });
    }
  }

  return { generatedTransactions, updatedRules, skippedRules };
}

export function sortTransactions(transactionList = []) {
  return [...transactionList].sort((a, b) => {
    const dateCompare = String(b.date || "").localeCompare(String(a.date || ""));
    if (dateCompare !== 0) return dateCompare;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

export function filterTransactions(
  transactionList = [],
  { query = "", type = "all", accountId = "all", month = "" } = {},
) {
  const needle = query.trim().toLowerCase();

  return sortTransactions(transactionList).filter((t) => {
    if (type !== "all" && t.type !== type) return false;

    if (accountId !== "all") {
      if (t.type === "transfer") {
        if (t.fromAccountId !== accountId && t.toAccountId !== accountId) {
          return false;
        }
      } else if (t.accountId !== accountId) {
        return false;
      }
    }

    if (month && (!t.date || !t.date.startsWith(month))) return false;

    if (needle) {
      const haystack = [t.category || "transfer", t.note || "", t.date || ""]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(needle)) return false;
    }

    return true;
  });
}

function escapeCSVCell(value) {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function transactionsToCSV(
  transactionList = [],
  accounts = DEFAULT_ACCOUNTS,
) {
  const headers = [
    "Date",
    "Type",
    "Category",
    "Account",
    "To Account",
    "Amount (INR)",
    "Description",
  ];

  const rows = sortTransactions(transactionList).map((t) => {
    const fromOrMain =
      t.type === "transfer"
        ? accountName(t.fromAccountId, accounts)
        : accountName(t.accountId, accounts);
    const toAcc =
      t.type === "transfer" ? accountName(t.toAccountId, accounts) : "";
    const amountInr = (t.amountPaise / 100).toFixed(2);

    return [
      t.date || "",
      t.type || "",
      t.type === "transfer" ? "Transfer" : t.category || "Other",
      fromOrMain,
      toAcc,
      amountInr,
      t.note || "",
    ]
      .map(escapeCSVCell)
      .join(",");
  });

  return [headers.join(","), ...rows].join("\r\n");
}

function validateCategoryList(list, fallback) {
  if (!Array.isArray(list) || list.length === 0) return [...fallback];
  const cleaned = [
    ...new Set(
      list
        .map((c) => (typeof c === "string" ? c.trim() : ""))
        .filter((c) => c.length > 0 && c.length <= 40),
    ),
  ];
  return cleaned.length > 0 ? cleaned : [...fallback];
}

export function validateBackupPayload(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("Backup file must be a JSON object.");
  }

  let accounts;
  if (Array.isArray(payload.accounts) && payload.accounts.length > 0) {
    accounts = payload.accounts.map((acc, index) => {
      if (
        !acc ||
        typeof acc !== "object" ||
        typeof acc.id !== "string" ||
        !acc.id.trim() ||
        typeof acc.name !== "string" ||
        !acc.name.trim() ||
        !Number.isSafeInteger(acc.openingBalancePaise) ||
        acc.openingBalancePaise < 0
      ) {
        throw new Error(`Invalid account at index ${index}.`);
      }
      return {
        id: acc.id.trim(),
        name: acc.name.trim().slice(0, 50),
        openingBalancePaise: acc.openingBalancePaise,
      };
    });
  } else if (
    payload.openingBalances &&
    typeof payload.openingBalances === "object"
  ) {
    // Support v1 backups that used { openingBalances: { kotak, cash } }.
    accounts = DEFAULT_ACCOUNTS.map((acc) => {
      const val = payload.openingBalances[acc.id] ?? 0;
      if (!Number.isSafeInteger(val) || val < 0) {
        throw new Error(`Invalid opening balance for ${acc.id}.`);
      }
      return { ...acc, openingBalancePaise: val };
    });
  } else {
    throw new Error("Backup is missing accounts or opening balances.");
  }

  const validAccountIds = new Set(accounts.map((a) => a.id));

  if (!Array.isArray(payload.transactions)) {
    throw new Error("Backup is missing transactions.");
  }

  const transactions = payload.transactions.map((t, index) => {
    if (!t || typeof t !== "object") {
      throw new Error(`Invalid transaction at index ${index}.`);
    }
    if (!["income", "expense", "transfer"].includes(t.type)) {
      throw new Error(`Invalid transaction type at index ${index}.`);
    }
    if (!Number.isSafeInteger(t.amountPaise) || t.amountPaise <= 0) {
      throw new Error(`Invalid amount at index ${index}.`);
    }
    if (typeof t.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(t.date)) {
      throw new Error(`Invalid date at index ${index}.`);
    }

    const base = {
      type: t.type,
      amountPaise: t.amountPaise,
      date: t.date,
      note: typeof t.note === "string" ? t.note.slice(0, 150) : "",
      createdAt:
        Number.isSafeInteger(t.createdAt) && t.createdAt > 0
          ? t.createdAt
          : Date.now() + index,
    };

    if (t.type === "transfer") {
      if (
        !validAccountIds.has(t.fromAccountId) ||
        !validAccountIds.has(t.toAccountId) ||
        t.fromAccountId === t.toAccountId
      ) {
        throw new Error(`Invalid transfer accounts at index ${index}.`);
      }
      base.fromAccountId = t.fromAccountId;
      base.toAccountId = t.toAccountId;
    } else {
      if (!validAccountIds.has(t.accountId)) {
        throw new Error(`Invalid account at index ${index}.`);
      }
      base.accountId = t.accountId;
      base.category =
        typeof t.category === "string" && t.category.trim()
          ? t.category.trim()
          : "Other";
    }

    return base;
  });

  const negativeAccount = findNegativeBalanceAccount(transactions, accounts);
  if (negativeAccount) {
    throw new Error(
      `Backup would cause ${negativeAccount.name} to have a negative balance.`,
    );
  }

  const rawBudgets = Array.isArray(payload.budgets) ? payload.budgets : [];
  const budgets = rawBudgets.map((b, index) => {
    if (
      !b ||
      typeof b !== "object" ||
      typeof b.month !== "string" ||
      !/^\d{4}-\d{2}$/.test(b.month) ||
      typeof b.category !== "string" ||
      !b.category.trim() ||
      !Number.isSafeInteger(b.limitPaise) ||
      b.limitPaise <= 0
    ) {
      throw new Error(`Invalid budget at index ${index}.`);
    }

    return {
      id: `${b.month}:${b.category.trim()}`,
      month: b.month,
      category: b.category.trim(),
      limitPaise: b.limitPaise,
    };
  });

  const categories = {
    income: validateCategoryList(
      payload.categories?.income,
      DEFAULT_CATEGORIES.income,
    ),
    expense: validateCategoryList(
      payload.categories?.expense,
      DEFAULT_CATEGORIES.expense,
    ),
  };

  const rawRecurring = Array.isArray(payload.recurring)
    ? payload.recurring
    : [];
  const recurring = rawRecurring.map((r, index) => {
    if (
      !r ||
      typeof r !== "object" ||
      !["income", "expense", "transfer"].includes(r.type) ||
      !Number.isSafeInteger(r.amountPaise) ||
      r.amountPaise <= 0 ||
      !["monthly", "weekly"].includes(r.frequency) ||
      typeof r.nextDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(r.nextDate)
    ) {
      throw new Error(`Invalid recurring rule at index ${index}.`);
    }

    const base = {
      type: r.type,
      amountPaise: r.amountPaise,
      frequency: r.frequency,
      nextDate: r.nextDate,
      note: typeof r.note === "string" ? r.note.slice(0, 150) : "",
      active: r.active !== false,
    };

    if (r.type === "transfer") {
      if (
        !validAccountIds.has(r.fromAccountId) ||
        !validAccountIds.has(r.toAccountId) ||
        r.fromAccountId === r.toAccountId
      ) {
        throw new Error(`Invalid recurring transfer accounts at index ${index}.`);
      }
      base.fromAccountId = r.fromAccountId;
      base.toAccountId = r.toAccountId;
    } else {
      if (!validAccountIds.has(r.accountId)) {
        throw new Error(`Invalid recurring account at index ${index}.`);
      }
      base.accountId = r.accountId;
      base.category =
        typeof r.category === "string" && r.category.trim()
          ? r.category.trim()
          : "Other";
    }

    return base;
  });

  return { accounts, transactions, budgets, categories, recurring };
}
