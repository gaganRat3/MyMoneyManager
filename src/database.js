const DB_NAME = "MyMoneyManager";
const DB_VERSION = 3;
const STORE_NAME = "transactions";
const ACCOUNTS_STORE = "accounts";
const BUDGETS_STORE = "budgets";

export function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      // Preserve the existing transaction store.
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: "id",
          autoIncrement: true,
        });

        store.createIndex("date", "date");
        store.createIndex("type", "type");
      }

      // Add a separate store for opening balances.
      if (!db.objectStoreNames.contains(ACCOUNTS_STORE)) {
        db.createObjectStore(ACCOUNTS_STORE, {
          keyPath: "id",
        });
      }

      // Add a separate store for monthly category budgets.
      if (!db.objectStoreNames.contains(BUDGETS_STORE)) {
        db.createObjectStore(BUDGETS_STORE, {
          keyPath: "id",
        });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveTransaction(data) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const request = tx.objectStore(STORE_NAME).add(data);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);

    tx.oncomplete = () => db.close();
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function getTransactions() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).getAll();

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);

    tx.oncomplete = () => db.close();
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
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

    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };

    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };

    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function deleteTransaction(id) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");

    tx.objectStore(STORE_NAME).delete(id);

    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };

    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };

    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}

// Read opening balances. Missing accounts default to zero.
export async function getOpeningBalances() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(ACCOUNTS_STORE, "readonly");
    const request = tx.objectStore(ACCOUNTS_STORE).getAll();

    request.onsuccess = () => {
      const balances = {
        kotak: 0,
        cash: 0,
      };

      for (const account of request.result) {
        if (account.id === "kotak" || account.id === "cash") {
          balances[account.id] = account.openingBalancePaise;
        }
      }

      resolve(balances);
    };

    request.onerror = () => reject(request.error);

    tx.oncomplete = () => db.close();
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

// Save both account opening balances atomically.
export async function getBudgets() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(BUDGETS_STORE, "readonly");
    const request = tx.objectStore(BUDGETS_STORE).getAll();

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);

    tx.oncomplete = () => db.close();
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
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

    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function deleteBudget(id) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(BUDGETS_STORE, "readwrite");

    tx.objectStore(BUDGETS_STORE).delete(id);

    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function saveOpeningBalances(balances) {
  for (const id of ["kotak", "cash"]) {
    const value = balances[id];

    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`Invalid opening balance for ${id}`);
    }
  }

  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(ACCOUNTS_STORE, "readwrite");
    const store = tx.objectStore(ACCOUNTS_STORE);

    store.put({
      id: "kotak",
      openingBalancePaise: balances.kotak,
    });

    store.put({
      id: "cash",
      openingBalancePaise: balances.cash,
    });

    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };

    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };

    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}
