import "./style.css";
import {
  saveTransaction,
  getTransactions,
  updateTransaction,
  deleteTransaction,
  getOpeningBalances,
  saveOpeningBalances,
  getBudgets,
  saveBudget,
  deleteBudget,
} from "./database.js";

const accounts = [
  { id: "kotak", name: "Kotak Mahindra Bank" },
  { id: "cash", name: "Cash" },
];

const categories = {
  income: ["Salary", "Bonus", "Refund", "Gift", "Other"],
  expense: ["Food", "Travel", "Rent", "Shopping", "Bills", "Health", "Other"],
};

let transactions = [];
let openingBalances = { kotak: 0, cash: 0 };
let activeType = "expense";
let activeView = "dashboard";
let reportMonth = localDate().slice(0, 7);
let budgets = [];
let editingId = null;

const money = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(paise / 100);

const escapeHTML = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );

function accountName(id) {
  return accounts.find((a) => a.id === id)?.name || "Unknown";
}

function localDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function calculateBalances(transactionList = transactions) {
  const balances = {
    kotak: openingBalances.kotak,
    cash: openingBalances.cash,
  };
  let income = 0;
  let expenses = 0;

  for (const t of transactionList) {
    if (t.type === "income") {
      balances[t.accountId] += t.amountPaise;
      income += t.amountPaise;
    } else if (t.type === "expense") {
      balances[t.accountId] -= t.amountPaise;
      expenses += t.amountPaise;
    } else if (t.type === "transfer") {
      balances[t.fromAccountId] -= t.amountPaise;
      balances[t.toAccountId] += t.amountPaise;
    }
  }

  return {
    balances,
    income,
    expenses,
    total: balances.kotak + balances.cash,
  };
}

function calculateReport(month) {
  const monthly = transactions.filter(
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

function render() {
  const result = calculateBalances();

  document.querySelector("#app").innerHTML = `
    <main class="container">
      <header>
        <p class="eyebrow">PERSONAL FINANCE</p>
        <h1>My Money Manager</h1>
        <p class="muted">Your money, your control.</p>
        <nav class="view-nav" aria-label="Primary">
          <button class="${activeView === "dashboard" ? "active" : ""}" data-view="dashboard">Dashboard</button>
          <button class="${activeView === "accounts" ? "active" : ""}" data-view="accounts">Accounts</button>
          <button class="${activeView === "reports" ? "active" : ""}" data-view="reports">Reports</button>
        </nav>
      </header>

      ${
        activeView === "accounts"
          ? renderAccounts(result)
          : activeView === "reports"
            ? renderReports()
            : `
      <section class="balance">
        <p class="balance-label">Total Balance</p>
        <h2>${money(result.total)}</h2>
        <div class="summary">
          <div>
            <span class="summary-label">Income</span>
            <strong class="positive">${money(result.income)}</strong>
          </div>
          <div>
            <span class="summary-label">Expenses</span>
            <strong class="negative">${money(result.expenses)}</strong>
          </div>
          <div>
            <span class="summary-label">Net</span>
            <strong>${money(result.income - result.expenses)}</strong>
          </div>
        </div>
      </section>

      <section class="actions">
        <button class="action income-btn" data-type="income">+ Income</button>
        <button class="action expense-btn" data-type="expense">− Expense</button>
        <button class="action transfer-btn" data-type="transfer">↔ Transfer</button>
      </section>

      <section class="section">
        <div class="section-heading">
          <h2>Accounts</h2>
          <button class="text-button" data-view="accounts">Manage</button>
        </div>
        <div class="dashboard-accounts">
          ${accounts
            .map(
              (a) => `
            <article class="account">
              <span>${a.name}</span>
              <strong>${money(result.balances[a.id])}</strong>
            </article>
          `,
            )
            .join("")}
        </div>
      </section>

      <section class="section">
        <h2>Recent Transactions</h2>

        ${
          transactions.length === 0
            ? '<p class="muted">No transactions yet.</p>'
            : [...transactions]
                .sort((a, b) => b.createdAt - a.createdAt)
                .slice(0, 20)
                .map((t) => {
                  const label =
                    t.type === "transfer"
                      ? `${accountName(t.fromAccountId)} → ${accountName(t.toAccountId)}`
                      : accountName(t.accountId);

                  const sign =
                    t.type === "income" ? "+" : t.type === "expense" ? "−" : "";

                  return `
                <article class="transaction">
                  <div class="transaction-info">
                    <strong>${escapeHTML(t.category || "Transfer")}</strong>
                    <p class="muted">${escapeHTML(t.date)} · ${label}</p>
                    ${t.note ? `<p class="muted">${escapeHTML(t.note)}</p>` : ""}

                    <div class="transaction-actions">
                      <button class="edit-btn" data-edit="${t.id}">
                        Edit
                      </button>
                      <button class="delete-btn" data-delete="${t.id}">
                        Delete
                      </button>
                    </div>
                  </div>

                  <strong class="${t.type}">
                    ${sign}${money(t.amountPaise)}
                  </strong>
                </article>
              `;
                })
                .join("")
        }
      </section>
      `
      }

      <div id="modal"></div>
      <div id="message" role="status" aria-live="polite"></div>
    </main>
  `;
}

function renderReports() {
  const report = calculateReport(reportMonth);
  const monthLabel = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
  }).format(new Date(`${reportMonth}-01T00:00:00`));

  return `
    <section class="section reports-view">
      <div class="report-heading">
        <div>
          <p class="muted">Monthly report</p>
          <h2>${monthLabel}</h2>
        </div>
        <input id="reportMonth" class="month-picker" type="month" value="${reportMonth}" aria-label="Report month" />
      </div>

      <div class="report-summary">
        <article>
          <p>Income</p>
          <strong class="positive">${money(report.income)}</strong>
        </article>
        <article>
          <p>Expenses</p>
          <strong class="negative">${money(report.expenses)}</strong>
        </article>
        <article>
          <p>Savings</p>
          <strong>${money(report.savings)}</strong>
        </article>
      </div>

      <section class="section category-report">
        <h2>Expense by category</h2>
        ${
          report.categories.length === 0
            ? '<p class="muted">No expenses recorded for this month.</p>'
            : report.categories
                .map(([category, amount]) => {
                  const percentage =
                    report.expenses > 0
                      ? Math.round((amount / report.expenses) * 100)
                      : 0;
                  return `
                  <article class="category-row">
                    <div class="category-row-heading">
                      <strong>${escapeHTML(category)}</strong>
                      <span>${money(amount)} · ${percentage}%</span>
                    </div>
                    <div class="category-track">
                      <div class="category-fill" style="width: ${percentage}%"></div>
                    </div>
                  </article>
                `;
                })
                .join("")
        }
      </section>

      <p class="muted report-count">${report.transactionCount} saved transaction${report.transactionCount === 1 ? "" : "s"} in this month.</p>

      <section class="section budget-report">
        <div class="section-heading">
          <h2>Monthly budgets</h2>
        </div>

        <form id="budgetForm" class="budget-form">
          <select name="category" aria-label="Budget category">
            ${categories.expense
              .map(
                (category) =>
                  `<option value="${category}">${category}</option>`,
              )
              .join("")}
          </select>
          <input name="limit" type="number" min="0.01" step="0.01" required placeholder="Limit in ₹" />
          <button class="save-budget-btn" type="submit">Set budget</button>
        </form>

        ${renderBudgetRows(report)}
      </section>
    </section>
  `;
}

function renderBudgetRows(report) {
  const monthlyBudgets = budgets.filter(
    (budget) => budget.month === reportMonth,
  );

  if (monthlyBudgets.length === 0) {
    return '<p class="muted">No budgets set for this month.</p>';
  }

  const spentByCategory = Object.fromEntries(report.categories);

  return monthlyBudgets
    .map((budget) => {
      const spent = spentByCategory[budget.category] || 0;
      const remaining = budget.limitPaise - spent;
      const percentage =
        budget.limitPaise > 0
          ? Math.min(100, Math.round((spent / budget.limitPaise) * 100))
          : spent > 0
            ? 100
            : 0;
      const exceeded = spent > budget.limitPaise;
      const reached = !exceeded && spent === budget.limitPaise;
      const status = exceeded
        ? `Over by ${money(spent - budget.limitPaise)}`
        : reached
          ? "Limit reached"
          : `${money(remaining)} remaining`;

      return `
        <article class="budget-row ${exceeded ? "over-budget" : reached ? "budget-reached" : ""}">
          <div class="budget-row-heading">
            <div>
              <strong>${escapeHTML(budget.category)}</strong>
              <p>${money(spent)} spent of ${money(budget.limitPaise)}</p>
            </div>
            <span>${status}</span>
          </div>
          <div class="budget-track">
            <div class="budget-fill" style="width: ${percentage}%"></div>
          </div>
          <button class="delete-budget-btn" data-delete-budget="${budget.id}">Remove</button>
        </article>
      `;
    })
    .join("");
}

function renderAccounts(result) {
  return `
    <section class="section accounts-view">
      <h2>Accounts</h2>
      ${accounts
        .map(
          (account) => `
            <article class="account-card">
              <div>
                <h3>${account.name}</h3>
                <p class="muted">Opening balance</p>
                <strong>${money(openingBalances[account.id])}</strong>
              </div>
              <div class="account-current">
                <p class="muted">Current balance</p>
                <strong>${money(result.balances[account.id])}</strong>
                <button class="edit-opening-btn" data-edit-opening="${account.id}">Edit opening balance</button>
              </div>
            </article>
          `,
        )
        .join("")}
    </section>
  `;
}

function showForm(type, existing = null) {
  activeType = type;
  editingId = existing ? existing.id : null;

  const isTransfer = type === "transfer";
  const title = editingId
    ? "Edit Transaction"
    : {
        income: "Add Income",
        expense: "Add Expense",
        transfer: "Transfer Money",
      }[type];

  const accountOptions = (selected) =>
    accounts
      .map(
        (a) => `
    <option value="${a.id}" ${selected === a.id ? "selected" : ""}>
      ${a.name}
    </option>
  `,
      )
      .join("");

  const categoryOptions = (selected) =>
    (categories[type] || [])
      .map(
        (c) => `
      <option value="${c}" ${selected === c ? "selected" : ""}>
        ${c}
      </option>
    `,
      )
      .join("");

  document.querySelector("#modal").innerHTML = `
    <div class="modal-backdrop">
      <section class="form-card">
        <div class="form-heading">
          <h2>${title}</h2>
          <button type="button" class="close-btn" id="closeForm">✕</button>
        </div>

        <form id="transactionForm">
          <label>Amount (₹)</label>
          <input name="amount" type="number" min="0.01"
            step="0.01" required
            value="${existing ? existing.amountPaise / 100 : ""}"
            placeholder="Enter amount" />

          ${
            isTransfer
              ? `
            <label>From account</label>
            <select name="fromAccountId">
              ${accountOptions(existing?.fromAccountId || "kotak")}
            </select>

            <label>To account</label>
            <select name="toAccountId">
              ${accountOptions(existing?.toAccountId || "cash")}
            </select>
          `
              : `
            <label>Account</label>
            <select name="accountId">
              ${accountOptions(existing?.accountId || "kotak")}
            </select>

            <label>Category</label>
            <select name="category">
              ${categoryOptions(existing?.category || categories[type][0])}
            </select>
          `
          }

          <label>Date</label>
          <input name="date" type="date"
            value="${escapeHTML(existing?.date || localDate())}"
            required />

          <label>Description</label>
          <input name="note" type="text" maxlength="150"
            value="${escapeHTML(existing?.note || "")}"
            placeholder="Optional description" />

          <button class="save-btn" type="submit">
            ${editingId ? "Update Transaction" : "Save Transaction"}
          </button>
        </form>
      </section>
    </div>
  `;

  document.querySelector("#closeForm").onclick = closeForm;

  document
    .querySelector("#modal .modal-backdrop")
    .addEventListener("click", (e) => {
      if (e.target.classList.contains("modal-backdrop")) closeForm();
    });

  document
    .querySelector("#transactionForm")
    .addEventListener("submit", handleSubmit);
}

function showOpeningBalanceForm(accountId) {
  const account = accounts.find((item) => item.id === accountId);
  if (!account) return;

  document.querySelector("#modal").innerHTML = `
    <div class="modal-backdrop">
      <section class="form-card">
        <div class="form-heading">
          <h2>Edit Opening Balance</h2>
          <button type="button" class="close-btn" id="closeOpeningForm">✕</button>
        </div>
        <form id="openingBalanceForm">
          <p class="muted">${account.name}</p>
          <label>Opening balance (₹)</label>
          <input name="openingBalance" type="number" min="0" step="0.01" required
            value="${openingBalances[accountId] / 100}" />
          <button class="save-btn" type="submit">Save Opening Balance</button>
        </form>
      </section>
    </div>
  `;

  document.querySelector("#closeOpeningForm").onclick = closeForm;
  document
    .querySelector("#modal .modal-backdrop")
    .addEventListener("click", (event) => {
      if (event.target.classList.contains("modal-backdrop")) closeForm();
    });
  document
    .querySelector("#openingBalanceForm")
    .addEventListener("submit", (event) =>
      handleOpeningBalanceSubmit(event, accountId),
    );
}

async function handleOpeningBalanceSubmit(event, accountId) {
  event.preventDefault();

  const form = event.currentTarget;
  const amount = Number(new FormData(form).get("openingBalance"));

  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    amount > Number.MAX_SAFE_INTEGER / 100
  ) {
    alert("Enter a valid opening balance.");
    return;
  }

  const openingBalancePaise = Math.round(amount * 100);
  if (!Number.isSafeInteger(openingBalancePaise)) {
    alert("Enter an opening balance with up to two decimal places.");
    return;
  }

  if (
    !confirm(
      `Save ${money(openingBalancePaise)} as the opening balance for ${accountName(accountId)}?`,
    )
  ) {
    return;
  }

  const proposedOpeningBalances = {
    ...openingBalances,
    [accountId]: openingBalancePaise,
  };

  const proposedBalances = { ...proposedOpeningBalances };
  for (const transaction of transactions) {
    if (transaction.type === "income") {
      proposedBalances[transaction.accountId] += transaction.amountPaise;
    } else if (transaction.type === "expense") {
      proposedBalances[transaction.accountId] -= transaction.amountPaise;
    } else if (transaction.type === "transfer") {
      proposedBalances[transaction.fromAccountId] -= transaction.amountPaise;
      proposedBalances[transaction.toAccountId] += transaction.amountPaise;
    }
  }

  const negativeAccount = accounts.find(
    (account) => proposedBalances[account.id] < 0,
  );
  if (negativeAccount) {
    alert(
      `${negativeAccount.name} would have a negative current balance. Reduce existing transactions or choose a larger opening balance.`,
    );
    return;
  }

  const saveButton = form.querySelector(".save-btn");
  saveButton.disabled = true;

  try {
    await saveOpeningBalances(proposedOpeningBalances);
    openingBalances = await getOpeningBalances();
    closeForm();
    render();
    showMessage("Opening balance updated!");
  } catch (error) {
    console.error(error);
    saveButton.disabled = false;
    alert("Could not save the opening balance. Please try again.");
  }
}

function closeForm() {
  editingId = null;
  document.querySelector("#modal").innerHTML = "";
}

async function handleSubmit(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const data = new FormData(form);
  const amount = Number(data.get("amount"));

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > Number.MAX_SAFE_INTEGER / 100
  ) {
    alert("Enter a valid amount.");
    return;
  }

  const amountPaise = Math.round(amount * 100);

  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    alert("Enter a valid amount with up to two decimal places.");
    return;
  }

  const transaction = {
    type: activeType,
    amountPaise,
    date: data.get("date"),
    note: String(data.get("note") || "").trim(),
    createdAt: Date.now(),
  };

  if (activeType === "transfer") {
    transaction.fromAccountId = data.get("fromAccountId");
    transaction.toAccountId = data.get("toAccountId");

    if (transaction.fromAccountId === transaction.toAccountId) {
      alert("Select two different accounts.");
      return;
    }
  } else {
    transaction.accountId = data.get("accountId");
    transaction.category = data.get("category");
  }

  const proposedTransactions =
    editingId !== null
      ? transactions.map((existing) =>
          existing.id === editingId
            ? { ...existing, ...transaction, id: existing.id }
            : existing,
        )
      : [...transactions, transaction];

  const proposedBalances = calculateBalances(proposedTransactions).balances;
  const negativeAccount = accounts.find(
    (account) => proposedBalances[account.id] < 0,
  );

  if (negativeAccount) {
    alert(
      `${negativeAccount.name} would have a negative balance. Reduce the amount or add income first.`,
    );
    return;
  }

  const saveButton = form.querySelector(".save-btn");
  saveButton.disabled = true;

  const wasEditing = editingId !== null;

  try {
    if (wasEditing) {
      const old = transactions.find((t) => t.id === editingId);
      if (!old) throw new Error("Transaction not found.");

      transaction.createdAt = old.createdAt;
      await updateTransaction(editingId, transaction);
    } else {
      await saveTransaction(transaction);
    }

    transactions = await getTransactions();
    closeForm();
    render();
    showMessage(wasEditing ? "Transaction updated!" : "Transaction saved!");
  } catch (error) {
    console.error(error);
    saveButton.disabled = false;
    alert("Could not save changes. Please try again.");
  }
}

async function removeTransaction(id) {
  const transaction = transactions.find((t) => t.id === id);
  if (!transaction) return;

  const confirmed = confirm(
    `Delete this ${transaction.type} transaction of ${money(transaction.amountPaise)}? This cannot be undone from the app.`,
  );

  if (!confirmed) return;

  try {
    await deleteTransaction(id);
    transactions = await getTransactions();
    render();
    showMessage("Transaction deleted.");
  } catch (error) {
    console.error(error);
    alert("Could not delete transaction.");
  }
}

function showMessage(message) {
  const element = document.querySelector("#message");
  element.textContent = message;
}

document.addEventListener("submit", handleBudgetSubmit);

document.addEventListener("change", (event) => {
  if (event.target.id === "reportMonth") {
    reportMonth = event.target.value || localDate().slice(0, 7);
    render();
  }
});

document.addEventListener("click", (event) => {
  const budgetDeleteButton = event.target.closest("[data-delete-budget]");
  if (budgetDeleteButton) {
    removeBudget(budgetDeleteButton.dataset.deleteBudget);
    return;
  }

  const viewButton = event.target.closest("[data-view]");
  if (viewButton) {
    activeView = viewButton.dataset.view;
    render();
    return;
  }

  const openingEditButton = event.target.closest("[data-edit-opening]");
  if (openingEditButton) {
    showOpeningBalanceForm(openingEditButton.dataset.editOpening);
    return;
  }

  const typeButton = event.target.closest("[data-type]");
  if (typeButton) {
    showForm(typeButton.dataset.type);
    return;
  }

  const editButton = event.target.closest("[data-edit]");
  if (editButton) {
    const id = Number(editButton.dataset.edit);
    const transaction = transactions.find((t) => t.id === id);
    if (transaction) showForm(transaction.type, transaction);
    return;
  }

  const deleteButton = event.target.closest("[data-delete]");
  if (deleteButton) {
    removeTransaction(Number(deleteButton.dataset.delete));
  }
});

async function handleBudgetSubmit(event) {
  if (event.target.id !== "budgetForm") return;
  event.preventDefault();

  const data = new FormData(event.target);
  const category = String(data.get("category") || "");
  const limit = Number(data.get("limit"));

  if (
    !Number.isFinite(limit) ||
    limit <= 0 ||
    limit > Number.MAX_SAFE_INTEGER / 100
  ) {
    alert("Enter a valid budget limit.");
    return;
  }

  const limitPaise = Math.round(limit * 100);
  if (!Number.isSafeInteger(limitPaise) || limitPaise <= 0) {
    alert("Enter a budget with up to two decimal places.");
    return;
  }

  const saveButton = event.target.querySelector(".save-budget-btn");
  saveButton.disabled = true;

  try {
    await saveBudget(reportMonth, category, limitPaise);
    budgets = await getBudgets();
    render();
    showMessage("Budget saved!");
  } catch (error) {
    console.error(error);
    saveButton.disabled = false;
    alert("Could not save the budget. Please try again.");
  }
}

async function removeBudget(id) {
  const budget = budgets.find((item) => item.id === id);
  if (!budget) return;

  if (!confirm(`Remove the ${budget.category} budget for ${budget.month}?`))
    return;

  try {
    await deleteBudget(id);
    budgets = await getBudgets();
    render();
    showMessage("Budget removed.");
  } catch (error) {
    console.error(error);
    alert("Could not remove the budget.");
  }
}

function openQuickTransactionFromURL() {
  const quickType = new URLSearchParams(window.location.search).get("quick");
  if (!["income", "expense", "transfer"].includes(quickType)) return;

  showForm(quickType);

  const cleanURL = new URL(window.location.href);
  cleanURL.searchParams.delete("quick");
  window.history.replaceState({}, "", cleanURL);
}

async function startApp() {
  try {
    [openingBalances, transactions, budgets] = await Promise.all([
      getOpeningBalances(),
      getTransactions(),
      getBudgets(),
    ]);
    render();
    openQuickTransactionFromURL();
  } catch (error) {
    console.error(error);
    document.querySelector("#app").textContent =
      "Unable to load financial records.";
  }
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.error("Could not register service worker:", error);
    });
  });
}

startApp();
