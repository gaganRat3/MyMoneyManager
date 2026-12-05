import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from "./ledger.js";

const DB_NAME = "MyMoneyManager";
const DB_VERSION = 4;
const STORE_NAME = "transactions";
const ACCOUNTS_STORE = "accounts";
const BUDGETS_STORE = "budgets";
const CATEGORIES_STORE = "categories";
const RECURRING_STORE = "recurring";

export function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: "id",
          autoIncrement: true,
        });

        store.createIndex("date", "date");
        store.createIndex("type", "type");
      }

      if (!db.objectStoreNames.contains(ACCOUNTS_STORE)) {
        db.createObjectStore(ACCOUNTS_STORE, {
          keyPath: "id",
        });
      }

      if (!db.objectStoreNames.contains(BUDGETS_STORE)) {
        db.createObjectStore(BUDGETS_STORE, {
          keyPath: "id",
        });
      }

      if (!db.objectStoreNames.contains(CATEGORIES_STORE)) {
        db.createObjectStore(CATEGORIES_STORE, {
          keyPath: "type",
        });
      }

      if (!db.objectStoreNames.contains(RECURRING_STORE)) {
        db.createObjectStore(RECURRING_STORE, {
          keyPath: "id",
          autoIncrement: true,
        });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error("Database upgrade blocked. Close other open tabs."));
  });
}

function attachTransactionHandlers(db, tx, resolve, reject, getResult) {
  tx.oncomplete = () => {
    db.close();
    resolve(getResult ? getResult() : true);
  };
  tx.onerror = () => {
    db.close();
    reject(tx.error);
  };
  tx.onabort = () => {
    db.close();
    reject(tx.error || new Error("Database transaction aborted."));
  };
}

export async function saveTransaction(data) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const request = tx.objectStore(STORE_NAME).add(data);
    attachTransactionHandlers(db, tx, resolve, reject, () => request.result);
  });
}

export async function getTransactions() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).getAll();
    attachTransactionHandlers(db, tx, resolve, reject, () => request.result);
  });
}

export async function updateTransaction(id, data) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put({
      ...data,
      id,
    });
    attachTransactionHandlers(db, tx, resolve, reject);
  });
}

export async function deleteTransaction(id) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    attachTransactionHandlers(db, tx, resolve, reject);
  });
}

function normalizeAccountRecord(record) {
  const fallback = DEFAULT_ACCOUNTS.find((a) => a.id === record.id);
  return {
    id: record.id,
    name:
      typeof record.name === "string" && record.name.trim()
        ? record.name.trim()
        : fallback?.name || record.id,
    openingBalancePaise: Number.isSafeInteger(record.openingBalancePaise)
      ? record.openingBalancePaise
      : 0,
  };
}

// Read accounts, migrating legacy v3 records or seeding defaults when empty.
export async function getAccounts() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(ACCOUNTS_STORE, "readwrite");
    const store = tx.objectStore(ACCOUNTS_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      const records = request.result || [];
      if (records.length === 0) {
        for (const account of DEFAULT_ACCOUNTS) {
          store.put({ ...account });
        }
        return;
      }

      for (const record of records) {
        if (!record.name) {
          store.put(normalizeAccountRecord(record));
        }
      }
    };

    attachTransactionHandlers(db, tx, resolve, reject, () => {
      const records = request.result || [];
      if (records.length === 0) {
        return DEFAULT_ACCOUNTS.map((a) => ({ ...a }));
      }
      return records.map(normalizeAccountRecord);
    });
  });
}

export async function saveAccount(account) {
  if (
    !account ||
    typeof account.id !== "string" ||
    !account.id.trim() ||
    typeof account.name !== "string" ||
    !account.name.trim() ||
    !Number.isSafeInteger(account.openingBalancePaise) ||
    account.openingBalancePaise < 0
  ) {
    throw new Error("Invalid account.");
  }

  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(ACCOUNTS_STORE, "readwrite");
    tx.objectStore(ACCOUNTS_STORE).put({
      id: account.id.trim(),
      name: account.name.trim(),
      openingBalancePaise: account.openingBalancePaise,
    });
    attachTransactionHandlers(db, tx, resolve, reject);
  });
}

export async function deleteAccount(id) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(ACCOUNTS_STORE, "readwrite");
    tx.objectStore(ACCOUNTS_STORE).delete(id);
    attachTransactionHandlers(db, tx, resolve, reject);
  });
}

export async function getCategories() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(CATEGORIES_STORE, "readonly");
    const request = tx.objectStore(CATEGORIES_STORE).getAll();

    attachTransactionHandlers(db, tx, resolve, reject, () => {
      const result = {
        income: [...DEFAULT_CATEGORIES.income],
        expense: [...DEFAULT_CATEGORIES.expense],
      };

      for (const entry of request.result || []) {
        if (
          (entry.type === "income" || entry.type === "expense") &&
          Array.isArray(entry.items) &&
          entry.items.length > 0
        ) {
          result[entry.type] = [...entry.items];
        }
      }

      return result;
    });
  });
}

export async function saveCategoryList(type, items) {
  if (type !== "income" && type !== "expense") {
    throw new Error("Invalid category type.");
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("At least one category is required.");
  }

  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(CATEGORIES_STORE, "readwrite");
    tx.objectStore(CATEGORIES_STORE).put({
      type,
      items: items.map((item) => String(item).trim()).filter(Boolean),
    });
    attachTransactionHandlers(db, tx, resolve, reject);
  });
}

export async function getBudgets() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(BUDGETS_STORE, "readonly");
    const request = tx.objectStore(BUDGETS_STORE).getAll();
    attachTransactionHandlers(db, tx, resolve, reject, () => request.result);
  });
}

export async function saveBudget(month, category, limitPaise) {
  if (!/^\d{4}-\d{2}$/.test(month)) {
    throw new Error("Invalid budget month.");
  }

  if (
    typeof category !== "string" ||
    category.trim() === "" ||
    !Number.isSafeInteger(limitPaise) ||
    limitPaise < 0
  ) {
    throw new Error("Invalid budget.");
  }

  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(BUDGETS_STORE, "readwrite");

    tx.objectStore(BUDGETS_STORE).put({
      id: `${month}:${category}`,
      month,
      category,
      limitPaise,
    });

    attachTransactionHandlers(db, tx, resolve, reject);
  });
}

export async function deleteBudget(id) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(BUDGETS_STORE, "readwrite");
    tx.objectStore(BUDGETS_STORE).delete(id);
    attachTransactionHandlers(db, tx, resolve, reject);
  });
}

export async function getRecurringRules() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(RECURRING_STORE, "readonly");
    const request = tx.objectStore(RECURRING_STORE).getAll();
    attachTransactionHandlers(db, tx, resolve, reject, () => request.result);
  });
}

export async function saveRecurringRule(rule) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(RECURRING_STORE, "readwrite");
    const request = tx.objectStore(RECURRING_STORE).add(rule);
    attachTransactionHandlers(db, tx, resolve, reject, () => request.result);
  });
}

export async function updateRecurringRule(id, rule) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(RECURRING_STORE, "readwrite");
    tx.objectStore(RECURRING_STORE).put({ ...rule, id });
    attachTransactionHandlers(db, tx, resolve, reject);
  });
}

export async function deleteRecurringRule(id) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(RECURRING_STORE, "readwrite");
    tx.objectStore(RECURRING_STORE).delete(id);
    attachTransactionHandlers(db, tx, resolve, reject);
  });
}

// Atomically commit generated recurring transactions and advance rule nextDates.
export async function applyRecurringBatch(
  newTransactions = [],
  updatedRules = [],
) {
  if (newTransactions.length === 0 && updatedRules.length === 0) return true;

  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, RECURRING_STORE], "readwrite");
    const txStore = tx.objectStore(STORE_NAME);
    const recurringStore = tx.objectStore(RECURRING_STORE);

    for (const item of newTransactions) {
      txStore.add(item);
    }

    for (const rule of updatedRules) {
      recurringStore.put(rule);
    }

    attachTransactionHandlers(db, tx, resolve, reject);
  });
}

// Replace all stores atomically from a validated backup payload.
export async function restoreAllData({
  accounts,
  transactions,
  budgets,
  categories,
  recurring = [],
}) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      [
        STORE_NAME,
        ACCOUNTS_STORE,
        BUDGETS_STORE,
        CATEGORIES_STORE,
        RECURRING_STORE,
      ],
      "readwrite",
    );

    const txStore = tx.objectStore(STORE_NAME);
    const accountStore = tx.objectStore(ACCOUNTS_STORE);
    const budgetStore = tx.objectStore(BUDGETS_STORE);
    const categoryStore = tx.objectStore(CATEGORIES_STORE);
    const recurringStore = tx.objectStore(RECURRING_STORE);

    txStore.clear();
    accountStore.clear();
    budgetStore.clear();
    categoryStore.clear();
    recurringStore.clear();

    for (const account of accounts) {
      accountStore.put(account);
    }

    for (const transaction of transactions) {
      txStore.add(transaction);
    }

    for (const budget of budgets) {
      budgetStore.put(budget);
    }

    if (categories) {
      categoryStore.put({ type: "income", items: categories.income });
      categoryStore.put({ type: "expense", items: categories.expense });
    }

    for (const rule of recurring) {
      recurringStore.add(rule);
    }

    attachTransactionHandlers(db, tx, resolve, reject);
  });
}
