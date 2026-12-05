import "./style.css";
import {
  saveTransaction,
  getTransactions,
  updateTransaction,
  deleteTransaction,
  getAccounts,
  saveAccount,
  deleteAccount,
  getCategories,
  saveCategoryList,
  getBudgets,
  saveBudget,
  deleteBudget,
  getRecurringRules,
  saveRecurringRule,
  updateRecurringRule,
  deleteRecurringRule,
  applyRecurringBatch,
  restoreAllData,
} from "./database.js";
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_CATEGORIES,
  accountHasTransactions,
  slugifyAccountId,
  localDate,
  parseRupeesToPaise,
  findNegativeBalanceAccount,
  advanceRecurringDate,
  collectDueRecurringTransactions,
  filterTransactions,
  transactionsToCSV,
  validateBackupPayload,
} from "./ledger.js";
import {
  money,
  escapeHTML,
  renderAppView,
  renderViewStage,
  renderTransactionCard,
} from "./views.js";

let accounts = [...DEFAULT_ACCOUNTS];
let categories = {
  income: [...DEFAULT_CATEGORIES.income],
  expense: [...DEFAULT_CATEGORIES.expense],
};
let transactions = [];
let budgets = [];
let recurringRules = [];

let activeType = "expense";
let activeView = "dashboard";
let historyTab = "transactions";
let reportMonth = localDate().slice(0, 7);
let editingId = null;

let historyFilters = {
  query: "",
  type: "all",
  accountId: "all",
  month: "",
};

let messageTimer = null;
let modalCloseTimer = null;
let lastFocusedElement = null;

function ensureAppShell() {
  const app = document.querySelector("#app");
  if (!app.querySelector("#view")) {
    app.innerHTML = `
      <div id="view"></div>
      <div id="modal"></div>
      <div id="message" role="status" aria-live="polite"></div>
    `;
  }
}

function render({ animateStage = false } = {}) {
  ensureAppShell();
  const state = {
    activeView,
    historyTab,
    accounts,
    transactions,
    budgets,
    categories,
    recurringRules,
    reportMonth,
    historyFilters,
  };

  const viewEl = document.querySelector("#view");
  const stageEl = viewEl.querySelector("#view-stage");

  if (!stageEl) {
    viewEl.innerHTML = renderAppView(state);
    return;
  }

  for (const navBtn of viewEl.querySelectorAll(".view-nav button[data-view]")) {
    navBtn.classList.toggle("active", navBtn.dataset.view === activeView);
  }

  stageEl.innerHTML = renderViewStage(state);
  if (animateStage) {
    stageEl.style.animation = "none";
    void stageEl.offsetWidth;
    stageEl.style.animation = "";
  }
}

function updateHistoryResultsOnly() {
  const listEl = document.querySelector("#historyList");
  const countEl = document.querySelector("#historyCount");
  if (!listEl || !countEl) return;

  const filtered = filterTransactions(transactions, historyFilters);
  countEl.textContent = `Showing ${filtered.length} of ${transactions.length} transaction${transactions.length === 1 ? "" : "s"}`;
  listEl.innerHTML =
    filtered.length === 0
      ? '<p class="muted">No matching transactions found.</p>'
      : filtered.map((t) => renderTransactionCard(t, accounts)).join("");
}

function openModal(html, focusSelector) {
  ensureAppShell();
  if (modalCloseTimer) {
    clearTimeout(modalCloseTimer);
    modalCloseTimer = null;
  }

  lastFocusedElement =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

  const modal = document.querySelector("#modal");
  modal.innerHTML = `
    <div class="modal-backdrop">
      <section class="form-card" role="dialog" aria-modal="true">
        ${html}
      </section>
    </div>
  `;

  modal
    .querySelector(".modal-backdrop")
    .addEventListener("click", (event) => {
      if (event.target.classList.contains("modal-backdrop")) closeModal();
    });

  const target = focusSelector
    ? modal.querySelector(focusSelector)
    : modal.querySelector("input, select, button");
  target?.focus();
}

function closeModal() {
  editingId = null;
  const modal = document.querySelector("#modal");
  if (!modal || modal.innerHTML.trim() === "") return;

  const finishClose = () => {
    modalCloseTimer = null;
    modal.innerHTML = "";
    if (lastFocusedElement && document.contains(lastFocusedElement)) {
      lastFocusedElement.focus();
    }
    lastFocusedElement = null;
  };

  const prefersReducedMotion = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const backdrop = modal.querySelector(".modal-backdrop");

  if (!backdrop || prefersReducedMotion) {
    finishClose();
    return;
  }

  backdrop.classList.add("closing");
  if (modalCloseTimer) clearTimeout(modalCloseTimer);
  modalCloseTimer = setTimeout(finishClose, 160);
}

function setFormError(selector, message) {
  const el = document.querySelector(selector);
  if (el) el.textContent = message;
}

function showConfirmModal({
  title,
  message,
  confirmText = "Confirm",
  danger = false,
  onConfirm,
}) {
  openModal(
    `
      <div class="form-heading">
        <h2>${escapeHTML(title)}</h2>
        <button type="button" class="close-btn" id="closeDialogBtn" aria-label="Close">✕</button>
      </div>
      <p class="dialog-message">${escapeHTML(message)}</p>
      <div class="dialog-actions">
        <button type="button" class="dialog-cancel-btn" id="cancelDialogBtn">Cancel</button>
        <button type="button" class="dialog-confirm-btn ${danger ? "danger" : ""}" id="confirmDialogBtn">${escapeHTML(confirmText)}</button>
      </div>
    `,
    "#confirmDialogBtn",
  );

  document.querySelector("#closeDialogBtn").onclick = closeModal;
  document.querySelector("#cancelDialogBtn").onclick = closeModal;
  document.querySelector("#confirmDialogBtn").onclick = async () => {
    const confirmBtn = document.querySelector("#confirmDialogBtn");
    confirmBtn.disabled = true;
    await onConfirm();
  };
}

function showNoticeModal({ title, message }) {
  openModal(
    `
      <div class="form-heading">
        <h2>${escapeHTML(title)}</h2>
        <button type="button" class="close-btn" id="closeNoticeBtn" aria-label="Close">✕</button>
      </div>
      <p class="dialog-message">${escapeHTML(message)}</p>
      <button type="button" class="save-btn" id="okNoticeBtn">OK</button>
    `,
    "#okNoticeBtn",
  );

  document.querySelector("#closeNoticeBtn").onclick = closeModal;
  document.querySelector("#okNoticeBtn").onclick = closeModal;
}

function accountOptionsHTML(selected) {
  return accounts
    .map(
      (a) => `
    <option value="${escapeHTML(a.id)}" ${selected === a.id ? "selected" : ""}>
      ${escapeHTML(a.name)}
    </option>
  `,
    )
    .join("");
}

function categoryOptionsHTML(type, selected) {
  const list = categories[type] || [];
  const options = list.includes(selected) || !selected ? list : [selected, ...list];
  return options
    .map(
      (c) => `
      <option value="${escapeHTML(c)}" ${selected === c ? "selected" : ""}>
        ${escapeHTML(c)}
      </option>
    `,
    )
    .join("");
}

function showForm(type, existing = null) {
  if (type === "transfer" && accounts.length < 2) {
    showNoticeModal({
      title: "Transfer unavailable",
      message: "Add at least two accounts before creating a transfer.",
    });
    return;
  }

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

  const defaultPrimaryAccount = accounts[0]?.id || "kotak";
  const defaultSecondaryAccount = accounts[1]?.id || defaultPrimaryAccount;

  openModal(
    `
      <div class="form-heading">
        <h2>${title}</h2>
        <button type="button" class="close-btn" id="closeForm" aria-label="Close">✕</button>
      </div>

      <form id="transactionForm">
        <label for="txAmount">Amount (₹)</label>
        <input id="txAmount" name="amount" type="number" min="0.01"
          step="0.01" required
          value="${existing ? (existing.amountPaise / 100).toFixed(2) : ""}"
          placeholder="Enter amount" />

        ${
          isTransfer
            ? `
          <label for="txFrom">From account</label>
          <select id="txFrom" name="fromAccountId">
            ${accountOptionsHTML(existing?.fromAccountId || defaultPrimaryAccount)}
          </select>

          <label for="txTo">To account</label>
          <select id="txTo" name="toAccountId">
            ${accountOptionsHTML(existing?.toAccountId || defaultSecondaryAccount)}
          </select>
        `
            : `
          <label for="txAccount">Account</label>
          <select id="txAccount" name="accountId">
            ${accountOptionsHTML(existing?.accountId || defaultPrimaryAccount)}
          </select>

          <label for="txCategory">Category</label>
          <select id="txCategory" name="category">
            ${categoryOptionsHTML(type, existing?.category || categories[type][0])}
          </select>
        `
        }

        <label for="txDate">Date</label>
        <input id="txDate" name="date" type="date"
          value="${escapeHTML(existing?.date || localDate())}"
          required />

        ${
          !editingId
            ? `
          <label for="txRepeat">Repeat</label>
          <select id="txRepeat" name="repeat">
            <option value="none">Does not repeat</option>
            <option value="monthly">Monthly</option>
            <option value="weekly">Weekly</option>
          </select>
        `
            : ""
        }

        <label for="txNote">Description</label>
        <input id="txNote" name="note" type="text" maxlength="150"
          value="${escapeHTML(existing?.note || "")}"
          placeholder="Optional description" />

        <p id="txFormError" class="form-error" role="alert"></p>

        <button class="save-btn" type="submit">
          ${editingId ? "Update Transaction" : "Save Transaction"}
        </button>
      </form>
    `,
    "#txAmount",
  );

  document.querySelector("#closeForm").onclick = closeModal;
  document
    .querySelector("#transactionForm")
    .addEventListener("submit", handleSubmit);
}

function showRecurringForm() {
  const defaultPrimaryAccount = accounts[0]?.id || "kotak";
  const defaultSecondaryAccount = accounts[1]?.id || defaultPrimaryAccount;

  openModal(
    `
      <div class="form-heading">
        <h2>New Recurring Rule</h2>
        <button type="button" class="close-btn" id="closeRecurringForm" aria-label="Close">✕</button>
      </div>

      <form id="recurringForm">
        <label for="recType">Type</label>
        <select id="recType" name="type">
          <option value="expense">Expense</option>
          <option value="income">Income</option>
          ${accounts.length >= 2 ? '<option value="transfer">Transfer</option>' : ""}
        </select>

        <label for="recAmount">Amount (₹)</label>
        <input id="recAmount" name="amount" type="number" min="0.01" step="0.01" required placeholder="Enter amount" />

        <div id="recDynamicFields">
          <label for="recAccount">Account</label>
          <select id="recAccount" name="accountId">
            ${accountOptionsHTML(defaultPrimaryAccount)}
          </select>
          <label for="recCategory">Category</label>
          <select id="recCategory" name="category">
            ${categoryOptionsHTML("expense", categories.expense[0])}
          </select>
        </div>

        <label for="recFrequency">Frequency</label>
        <select id="recFrequency" name="frequency">
          <option value="monthly">Monthly</option>
          <option value="weekly">Weekly</option>
        </select>

        <label for="recNextDate">Next date</label>
        <input id="recNextDate" name="nextDate" type="date" value="${escapeHTML(localDate())}" required />

        <label for="recNote">Description</label>
        <input id="recNote" name="note" type="text" maxlength="150" placeholder="Optional description" />

        <p id="recFormError" class="form-error" role="alert"></p>
        <button class="save-btn" type="submit">Save Recurring Rule</button>
      </form>
    `,
    "#recAmount",
  );

  document.querySelector("#closeRecurringForm").onclick = closeModal;

  const typeSelect = document.querySelector("#recType");
  const dynamicFields = document.querySelector("#recDynamicFields");
  typeSelect.addEventListener("change", () => {
    const selectedType = typeSelect.value;
    if (selectedType === "transfer") {
      dynamicFields.innerHTML = `
        <label for="recFrom">From account</label>
        <select id="recFrom" name="fromAccountId">
          ${accountOptionsHTML(defaultPrimaryAccount)}
        </select>
        <label for="recTo">To account</label>
        <select id="recTo" name="toAccountId">
          ${accountOptionsHTML(defaultSecondaryAccount)}
        </select>
      `;
    } else {
      dynamicFields.innerHTML = `
        <label for="recAccount">Account</label>
        <select id="recAccount" name="accountId">
          ${accountOptionsHTML(defaultPrimaryAccount)}
        </select>
        <label for="recCategory">Category</label>
        <select id="recCategory" name="category">
          ${categoryOptionsHTML(selectedType, categories[selectedType][0])}
        </select>
      `;
    }
  });

  document
    .querySelector("#recurringForm")
    .addEventListener("submit", handleRecurringSubmit);
}

async function handleRecurringSubmit(event) {
  event.preventDefault();
  setFormError("#recFormError", "");

  const form = event.currentTarget;
  const data = new FormData(form);
  const type = String(data.get("type") || "expense");
  const amountPaise = parseRupeesToPaise(data.get("amount"));

  if (amountPaise === null) {
    setFormError(
      "#recFormError",
      "Enter a valid amount greater than zero with up to two decimal places.",
    );
    return;
  }

  const frequency = String(data.get("frequency") || "monthly");
  const nextDate = String(data.get("nextDate") || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
    setFormError("#recFormError", "Enter a valid next date.");
    return;
  }

  const rule = {
    type,
    amountPaise,
    frequency,
    nextDate,
    note: String(data.get("note") || "").trim(),
    active: true,
  };

  if (type === "transfer") {
    rule.fromAccountId = data.get("fromAccountId");
    rule.toAccountId = data.get("toAccountId");
    if (rule.fromAccountId === rule.toAccountId) {
      setFormError("#recFormError", "Select two different accounts.");
      return;
    }
  } else {
    rule.accountId = data.get("accountId");
    rule.category = data.get("category");
  }

  const saveButton = form.querySelector(".save-btn");
  saveButton.disabled = true;

  try {
    await saveRecurringRule(rule);
    recurringRules = await getRecurringRules();
    await runDueRecurring({ silentIfEmpty: true });
    closeModal();
    render();
    showMessage("Recurring rule saved!");
  } catch (error) {
    console.error(error);
    saveButton.disabled = false;
    setFormError("#recFormError", "Could not save recurring rule.");
  }
}

function showAccountModal(account = null) {
  const isEditing = Boolean(account);

  openModal(
    `
      <div class="form-heading">
        <h2>${isEditing ? "Edit Account" : "Add Account"}</h2>
        <button type="button" class="close-btn" id="closeAccountForm" aria-label="Close">✕</button>
      </div>
      <form id="accountForm">
        <label for="accountNameInput">Account name</label>
        <input id="accountNameInput" name="name" type="text" maxlength="50" required
          placeholder="e.g. HDFC Savings"
          value="${escapeHTML(account?.name || "")}" />

        <label for="openingBalanceInput">Opening balance (₹)</label>
        <input id="openingBalanceInput" name="openingBalance" type="number" min="0" step="0.01" required
          value="${account ? (account.openingBalancePaise / 100).toFixed(2) : "0.00"}" />

        <p id="accountFormError" class="form-error" role="alert"></p>
        <button class="save-btn" type="submit">${isEditing ? "Save Changes" : "Create Account"}</button>
      </form>
    `,
    "#accountNameInput",
  );

  document.querySelector("#closeAccountForm").onclick = closeModal;
  document
    .querySelector("#accountForm")
    .addEventListener("submit", (event) =>
      handleAccountSubmit(event, account),
    );
}

async function handleAccountSubmit(event, existingAccount) {
  event.preventDefault();
  setFormError("#accountFormError", "");

  const form = event.currentTarget;
  const data = new FormData(form);
  const name = String(data.get("name") || "").trim();

  if (!name) {
    setFormError("#accountFormError", "Enter an account name.");
    return;
  }

  const openingBalancePaise = parseRupeesToPaise(data.get("openingBalance"), {
    allowZero: true,
  });

  if (openingBalancePaise === null) {
    setFormError(
      "#accountFormError",
      "Enter a valid opening balance with up to two decimal places.",
    );
    return;
  }

  const duplicateName = accounts.find(
    (a) =>
      a.name.toLowerCase() === name.toLowerCase() &&
      a.id !== existingAccount?.id,
  );
  if (duplicateName) {
    setFormError("#accountFormError", "An account with this name already exists.");
    return;
  }

  const accountRecord = {
    id: existingAccount ? existingAccount.id : slugifyAccountId(name, accounts),
    name,
    openingBalancePaise,
  };

  const proposedAccounts = existingAccount
    ? accounts.map((a) => (a.id === existingAccount.id ? accountRecord : a))
    : [...accounts, accountRecord];

  const negativeAccount = findNegativeBalanceAccount(
    transactions,
    proposedAccounts,
  );
  if (negativeAccount) {
    setFormError(
      "#accountFormError",
      `${negativeAccount.name} would have a negative current balance. Reduce existing transactions or choose a larger opening balance.`,
    );
    return;
  }

  const saveButton = form.querySelector(".save-btn");
  saveButton.disabled = true;

  try {
    await saveAccount(accountRecord);
    accounts = await getAccounts();
    closeModal();
    render();
    showMessage(existingAccount ? "Account updated!" : "Account added!");
  } catch (error) {
    console.error(error);
    saveButton.disabled = false;
    setFormError(
      "#accountFormError",
      "Could not save the account. Please try again.",
    );
  }
}

function removeAccount(accountId) {
  if (accounts.length <= 1) {
    showNoticeModal({
      title: "Cannot delete account",
      message: "You must keep at least one account.",
    });
    return;
  }

  const account = accounts.find((a) => a.id === accountId);
  if (!account) return;

  if (accountHasTransactions(accountId, transactions)) {
    showNoticeModal({
      title: "Account in use",
      message: `${account.name} has saved transactions. Delete or move those transactions first before deleting this account.`,
    });
    return;
  }

  showConfirmModal({
    title: "Delete Account",
    message: `Delete "${account.name}"?`,
    confirmText: "Delete",
    danger: true,
    onConfirm: async () => {
      try {
        await deleteAccount(accountId);
        accounts = await getAccounts();
        if (historyFilters.accountId === accountId) {
          historyFilters.accountId = "all";
        }
        closeModal();
        render();
        showMessage("Account deleted.");
      } catch (error) {
        console.error(error);
        closeModal();
        showNoticeModal({
          title: "Delete failed",
          message: "Could not delete account.",
        });
      }
    },
  });
}

async function handleSubmit(event) {
  event.preventDefault();
  setFormError("#txFormError", "");

  const form = event.currentTarget;
  const data = new FormData(form);
  const amountPaise = parseRupeesToPaise(data.get("amount"));

  if (amountPaise === null) {
    setFormError(
      "#txFormError",
      "Enter a valid amount greater than zero with up to two decimal places.",
    );
    return;
  }

  const transaction = {
    type: activeType,
    amountPaise,
    date: String(data.get("date") || ""),
    note: String(data.get("note") || "").trim(),
    createdAt: Date.now(),
  };

  if (activeType === "transfer") {
    transaction.fromAccountId = data.get("fromAccountId");
    transaction.toAccountId = data.get("toAccountId");

    if (transaction.fromAccountId === transaction.toAccountId) {
      setFormError("#txFormError", "Select two different accounts.");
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

  const negativeAccount = findNegativeBalanceAccount(
    proposedTransactions,
    accounts,
  );

  if (negativeAccount) {
    setFormError(
      "#txFormError",
      `${negativeAccount.name} would have a negative balance. Reduce the amount or add income first.`,
    );
    return;
  }

  const saveButton = form.querySelector(".save-btn");
  saveButton.disabled = true;

  const wasEditing = editingId !== null;
  const repeatFrequency = String(data.get("repeat") || "none");

  try {
    if (wasEditing) {
      const old = transactions.find((t) => t.id === editingId);
      if (!old) throw new Error("Transaction not found.");

      transaction.createdAt = old.createdAt;
      await updateTransaction(editingId, transaction);
    } else {
      await saveTransaction(transaction);
      if (repeatFrequency === "monthly" || repeatFrequency === "weekly") {
        const nextDate = advanceRecurringDate(transaction.date, repeatFrequency);
        if (nextDate) {
          await saveRecurringRule({
            type: transaction.type,
            amountPaise: transaction.amountPaise,
            frequency: repeatFrequency,
            nextDate,
            note: transaction.note,
            active: true,
            ...(transaction.type === "transfer"
              ? {
                  fromAccountId: transaction.fromAccountId,
                  toAccountId: transaction.toAccountId,
                }
              : {
                  accountId: transaction.accountId,
                  category: transaction.category,
                }),
          });
        }
      }
    }

    [transactions, recurringRules] = await Promise.all([
      getTransactions(),
      getRecurringRules(),
    ]);
    closeModal();
    render();
    showMessage(wasEditing ? "Transaction updated!" : "Transaction saved!");
  } catch (error) {
    console.error(error);
    saveButton.disabled = false;
    setFormError(
      "#txFormError",
      "Could not save changes. Please try again.",
    );
  }
}

function removeTransaction(id) {
  const transaction = transactions.find((t) => t.id === id);
  if (!transaction) return;

  const remainingTransactions = transactions.filter((t) => t.id !== id);
  const negativeAccount = findNegativeBalanceAccount(
    remainingTransactions,
    accounts,
  );

  if (negativeAccount) {
    showNoticeModal({
      title: "Cannot delete transaction",
      message: `Deleting this ${transaction.type} would cause ${negativeAccount.name} to have a negative balance. Adjust or delete later expenses/transfers first.`,
    });
    return;
  }

  showConfirmModal({
    title: "Delete Transaction",
    message: `Delete this ${transaction.type} transaction of ${money(transaction.amountPaise)}? This cannot be undone.`,
    confirmText: "Delete",
    danger: true,
    onConfirm: async () => {
      try {
        await deleteTransaction(id);
        transactions = await getTransactions();
        closeModal();
        render();
        showMessage("Transaction deleted.");
      } catch (error) {
        console.error(error);
        closeModal();
        showNoticeModal({
          title: "Delete failed",
          message: "Could not delete transaction. Please try again.",
        });
      }
    },
  });
}

function showMessage(message) {
  ensureAppShell();
  const element = document.querySelector("#message");
  element.textContent = message;
  // Restart toast entrance animation for consecutive notifications.
  element.style.animation = "none";
  void element.offsetWidth;
  element.style.animation = "";

  if (messageTimer) {
    clearTimeout(messageTimer);
  }
  messageTimer = setTimeout(() => {
    element.textContent = "";
    messageTimer = null;
  }, 3200);
}

function triggerButtonRipple(button, clientX, clientY) {
  if (
    !button ||
    button.disabled ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  const rect = button.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const size = Math.max(rect.width, rect.height);
  const ripple = document.createElement("span");
  ripple.className = "btn-ripple";
  ripple.style.width = `${size}px`;
  ripple.style.height = `${size}px`;
  ripple.style.left = `${clientX ? clientX - rect.left : rect.width / 2}px`;
  ripple.style.top = `${clientY ? clientY - rect.top : rect.height / 2}px`;

  button.appendChild(ripple);
  ripple.addEventListener("animationend", () => ripple.remove(), {
    once: true,
  });
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function exportJsonBackup() {
  const payload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    accounts,
    categories,
    transactions,
    budgets,
    recurring: recurringRules,
  };
  downloadFile(
    `mymoneymanager-backup-${localDate()}.json`,
    JSON.stringify(payload, null, 2),
    "application/json",
  );
  showMessage("JSON backup exported!");
}

function exportCsvTransactions() {
  const csv = transactionsToCSV(transactions, accounts);
  downloadFile(
    `mymoneymanager-transactions-${localDate()}.csv`,
    csv,
    "text/csv;charset=utf-8",
  );
  showMessage("CSV exported!");
}

async function handleImportFile(file) {
  if (!file) return;

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const validated = validateBackupPayload(parsed);

    showConfirmModal({
      title: "Restore Backup",
      message: `Replace all current data with ${validated.accounts.length} account(s), ${validated.transactions.length} transaction(s), ${validated.budgets.length} budget(s), and ${validated.recurring.length} recurring rule(s)?`,
      confirmText: "Restore",
      danger: true,
      onConfirm: async () => {
        try {
          await restoreAllData(validated);
          [accounts, categories, transactions, budgets, recurringRules] =
            await Promise.all([
              getAccounts(),
              getCategories(),
              getTransactions(),
              getBudgets(),
              getRecurringRules(),
            ]);
          historyFilters.accountId = "all";
          closeModal();
          render();
          showMessage("Backup restored!");
        } catch (error) {
          console.error(error);
          closeModal();
          showNoticeModal({
            title: "Restore failed",
            message: "Could not restore backup into IndexedDB.",
          });
        }
      },
    });
  } catch (error) {
    showNoticeModal({
      title: "Invalid backup file",
      message: error.message || "Could not read backup JSON file.",
    });
  }
}

async function runDueRecurring({ silentIfEmpty = false } = {}) {
  const { generatedTransactions, updatedRules, skippedRules } =
    collectDueRecurringTransactions(recurringRules, transactions, accounts);

  if (generatedTransactions.length > 0 || updatedRules.length > 0) {
    await applyRecurringBatch(generatedTransactions, updatedRules);
    [transactions, recurringRules] = await Promise.all([
      getTransactions(),
      getRecurringRules(),
    ]);
  }

  if (generatedTransactions.length > 0) {
    showMessage(
      `Applied ${generatedTransactions.length} recurring transaction${generatedTransactions.length === 1 ? "" : "s"}.`,
    );
  } else if (!silentIfEmpty && skippedRules.length > 0) {
    showMessage(
      `${skippedRules.length} recurring expense skipped due to insufficient balance.`,
    );
  }
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    const modal = document.querySelector("#modal");
    if (modal && modal.innerHTML.trim() !== "") {
      closeModal();
    }
  }
});

document.addEventListener("submit", async (event) => {
  if (event.target.id === "budgetForm") {
    await handleBudgetSubmit(event);
    return;
  }

  const categoryForm = event.target.closest("[data-category-form]");
  if (categoryForm) {
    event.preventDefault();
    const type = categoryForm.dataset.categoryForm;
    const input = categoryForm.querySelector('input[name="name"]');
    const name = String(input.value || "").trim();
    if (!name) return;

    const existing = categories[type] || [];
    if (existing.some((c) => c.toLowerCase() === name.toLowerCase())) {
      showMessage(`Category "${name}" already exists.`);
      return;
    }

    try {
      await saveCategoryList(type, [...existing, name]);
      categories = await getCategories();
      render();
      showMessage(`Added "${name}" category!`);
    } catch (error) {
      console.error(error);
      showNoticeModal({
        title: "Save failed",
        message: "Could not save category.",
      });
    }
  }
});

document.addEventListener("input", (event) => {
  if (event.target.id === "historySearch") {
    historyFilters.query = event.target.value;
    updateHistoryResultsOnly();
    const clearBtn = document.querySelector("#clearHistoryFilters");
    const hasFilter =
      Boolean(historyFilters.query) ||
      historyFilters.type !== "all" ||
      historyFilters.accountId !== "all" ||
      Boolean(historyFilters.month);
    if (hasFilter && !clearBtn) {
      const heading = document.querySelector(".history-view .section-heading");
      if (heading) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "text-button";
        btn.id = "clearHistoryFilters";
        btn.textContent = "Clear filters";
        heading.appendChild(btn);
      }
    } else if (!hasFilter && clearBtn) {
      clearBtn.remove();
    }
  }
});

document.addEventListener("change", (event) => {
  if (event.target.id === "reportMonth") {
    reportMonth = event.target.value || localDate().slice(0, 7);
    render();
    return;
  }

  if (event.target.id === "historyType") {
    historyFilters.type = event.target.value;
    render();
    return;
  }

  if (event.target.id === "historyAccount") {
    historyFilters.accountId = event.target.value;
    render();
    return;
  }

  if (event.target.id === "historyMonth") {
    historyFilters.month = event.target.value;
    render();
    return;
  }

  if (event.target.id === "importFileInput") {
    const file = event.target.files?.[0];
    event.target.value = "";
    handleImportFile(file);
  }
});

document.addEventListener("click", async (event) => {
  const clickedButton = event.target.closest("button");
  if (clickedButton) {
    triggerButtonRipple(clickedButton, event.clientX, event.clientY);
  }

  const historyTabBtn = event.target.closest("[data-history-tab]");
  if (historyTabBtn) {
    historyTab = historyTabBtn.dataset.historyTab;
    render({ animateStage: true });
    return;
  }

  if (event.target.id === "clearHistoryFilters") {
    historyFilters = { query: "", type: "all", accountId: "all", month: "" };
    render();
    return;
  }

  if (event.target.id === "addAccountBtn") {
    showAccountModal(null);
    return;
  }

  if (event.target.id === "addRecurringBtn") {
    showRecurringForm();
    return;
  }

  if (event.target.id === "exportJsonBtn") {
    exportJsonBackup();
    return;
  }

  if (event.target.id === "exportCsvBtn") {
    exportCsvTransactions();
    return;
  }

  if (event.target.id === "importJsonBtn") {
    document.querySelector("#importFileInput")?.click();
    return;
  }

  const removeCategoryBtn = event.target.closest("[data-remove-category]");
  if (removeCategoryBtn) {
    const value = removeCategoryBtn.dataset.removeCategory;
    const colonIdx = value.indexOf(":");
    const type = value.slice(0, colonIdx);
    const catName = value.slice(colonIdx + 1);
    const list = categories[type] || [];
    if (list.length <= 1) return;

    try {
      await saveCategoryList(
        type,
        list.filter((c) => c !== catName),
      );
      categories = await getCategories();
      render();
      showMessage(`Removed "${catName}" category.`);
    } catch (error) {
      console.error(error);
    }
    return;
  }

  const toggleRecurringBtn = event.target.closest("[data-toggle-recurring]");
  if (toggleRecurringBtn) {
    const id = Number(toggleRecurringBtn.dataset.toggleRecurring);
    const rule = recurringRules.find((r) => r.id === id);
    if (!rule) return;
    try {
      await updateRecurringRule(id, { ...rule, active: !rule.active });
      recurringRules = await getRecurringRules();
      render();
      showMessage(rule.active ? "Rule paused." : "Rule resumed.");
    } catch (error) {
      console.error(error);
    }
    return;
  }

  const deleteRecurringBtn = event.target.closest("[data-delete-recurring]");
  if (deleteRecurringBtn) {
    const id = Number(deleteRecurringBtn.dataset.deleteRecurring);
    showConfirmModal({
      title: "Delete Recurring Rule",
      message: "Stop and delete this recurring rule? Past transactions remain saved.",
      confirmText: "Delete",
      danger: true,
      onConfirm: async () => {
        try {
          await deleteRecurringRule(id);
          recurringRules = await getRecurringRules();
          closeModal();
          render();
          showMessage("Recurring rule deleted.");
        } catch (error) {
          console.error(error);
          closeModal();
        }
      },
    });
    return;
  }

  const budgetDeleteButton = event.target.closest("[data-delete-budget]");
  if (budgetDeleteButton) {
    removeBudget(budgetDeleteButton.dataset.deleteBudget);
    return;
  }

  const viewButton = event.target.closest("[data-view]");
  if (viewButton) {
    activeView = viewButton.dataset.view;
    render({ animateStage: true });
    return;
  }

  const accountEditBtn = event.target.closest("[data-edit-account]");
  if (accountEditBtn) {
    const account = accounts.find(
      (a) => a.id === accountEditBtn.dataset.editAccount,
    );
    if (account) showAccountModal(account);
    return;
  }

  const accountDeleteBtn = event.target.closest("[data-delete-account]");
  if (accountDeleteBtn) {
    removeAccount(accountDeleteBtn.dataset.deleteAccount);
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
  event.preventDefault();
  setFormError("#budgetError", "");

  const data = new FormData(event.target);
  const category = String(data.get("category") || "");
  const limitPaise = parseRupeesToPaise(data.get("limit"));

  if (limitPaise === null) {
    setFormError(
      "#budgetError",
      "Enter a valid budget greater than zero with up to two decimal places.",
    );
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
    setFormError(
      "#budgetError",
      "Could not save the budget. Please try again.",
    );
  }
}

function removeBudget(id) {
  const budget = budgets.find((item) => item.id === id);
  if (!budget) return;

  showConfirmModal({
    title: "Remove Budget",
    message: `Remove the ${budget.category} budget for ${budget.month}?`,
    confirmText: "Remove",
    danger: true,
    onConfirm: async () => {
      try {
        await deleteBudget(id);
        budgets = await getBudgets();
        closeModal();
        render();
        showMessage("Budget removed.");
      } catch (error) {
        console.error(error);
        closeModal();
        showNoticeModal({
          title: "Remove failed",
          message: "Could not remove the budget. Please try again.",
        });
      }
    },
  });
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
    [accounts, categories, transactions, budgets, recurringRules] =
      await Promise.all([
        getAccounts(),
        getCategories(),
        getTransactions(),
        getBudgets(),
        getRecurringRules(),
      ]);

    await runDueRecurring({ silentIfEmpty: true });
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
