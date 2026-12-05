import {
  accountName,
  accountHasTransactions,
  calculateBalances,
  calculateReport,
  calculateMonthlyTrend,
  sortTransactions,
  filterTransactions,
} from "./ledger.js";

export const money = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(paise / 100);

export const escapeHTML = (value) =>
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

export function renderAppView({
  activeView,
  historyTab,
  accounts,
  transactions,
  budgets,
  categories,
  recurringRules,
  reportMonth,
  historyFilters,
}) {
  return `
    <main class="container">
      <header>
        <p class="eyebrow">PERSONAL FINANCE</p>
        <h1>My Money Manager</h1>
        <p class="muted">Your money, your control.</p>
        <nav class="view-nav" aria-label="Primary">
          <button class="${activeView === "dashboard" ? "active" : ""}" data-view="dashboard">Dashboard</button>
          <button class="${activeView === "history" ? "active" : ""}" data-view="history">History</button>
          <button class="${activeView === "accounts" ? "active" : ""}" data-view="accounts">Accounts</button>
          <button class="${activeView === "reports" ? "active" : ""}" data-view="reports">Reports</button>
        </nav>
      </header>

      <div id="view-stage" class="view-stage">
      ${renderViewStage({
        activeView,
        historyTab,
        accounts,
        transactions,
        budgets,
        categories,
        recurringRules,
        reportMonth,
        historyFilters,
      })}
      </div>
    </main>
  `;
}

export function renderViewStage({
  activeView,
  historyTab,
  accounts,
  transactions,
  budgets,
  categories,
  recurringRules,
  reportMonth,
  historyFilters,
}) {
  const result = calculateBalances(transactions, accounts);

  return activeView === "history"
    ? renderHistory({
        historyTab,
        accounts,
        transactions,
        recurringRules,
        historyFilters,
      })
    : activeView === "accounts"
      ? renderAccounts({ accounts, transactions, categories, result })
      : activeView === "reports"
        ? renderReports({
            transactions,
            budgets,
            categories,
            reportMonth,
          })
        : renderDashboard({ accounts, transactions, result });
}

function renderDashboard({ accounts, transactions, result }) {
  const recent = sortTransactions(transactions).slice(0, 10);

  return `
    <section class="balance">
      <p class="balance-label">Total Balance</p>
      <h2>${money(result.total)}</h2>
      <div class="summary">
        <div>
          <span class="summary-label">All-time Income</span>
          <strong class="positive">${money(result.income)}</strong>
        </div>
        <div>
          <span class="summary-label">All-time Expenses</span>
          <strong class="negative">${money(result.expenses)}</strong>
        </div>
        <div>
          <span class="summary-label">All-time Net</span>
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
            <span>${escapeHTML(a.name)}</span>
            <strong>${money(result.balances[a.id] || 0)}</strong>
          </article>
        `,
          )
          .join("")}
      </div>
    </section>

    <section class="section">
      <div class="section-heading">
        <h2>Recent Transactions</h2>
        ${
          transactions.length > 0
            ? `<button class="text-button" data-view="history">View all (${transactions.length})</button>`
            : ""
        }
      </div>

      ${
        recent.length === 0
          ? '<p class="muted">No transactions yet.</p>'
          : recent.map((t) => renderTransactionCard(t, accounts)).join("")
      }
    </section>
  `;
}

export function renderTransactionCard(t, accounts) {
  const label =
    t.type === "transfer"
      ? `${accountName(t.fromAccountId, accounts)} → ${accountName(t.toAccountId, accounts)}`
      : accountName(t.accountId, accounts);

  const sign = t.type === "income" ? "+" : t.type === "expense" ? "−" : "";

  return `
    <article class="transaction">
      <div class="transaction-info">
        <strong>${escapeHTML(t.category || "Transfer")}</strong>
        <p class="muted">${escapeHTML(t.date)} · ${escapeHTML(label)}</p>
        ${t.note ? `<p class="muted">${escapeHTML(t.note)}</p>` : ""}

        <div class="transaction-actions">
          <button class="edit-btn" data-edit="${t.id}">Edit</button>
          <button class="delete-btn" data-delete="${t.id}">Delete</button>
        </div>
      </div>

      <strong class="${t.type}">
        ${sign}${money(t.amountPaise)}
      </strong>
    </article>
  `;
}

function renderHistory({
  historyTab,
  accounts,
  transactions,
  recurringRules,
  historyFilters,
}) {
  return `
    <section class="section history-view">
      <div class="sub-nav" role="tablist" aria-label="History sections">
        <button type="button" role="tab" aria-selected="${historyTab === "transactions"}" class="${historyTab === "transactions" ? "active" : ""}" data-history-tab="transactions">
          Transactions (${transactions.length})
        </button>
        <button type="button" role="tab" aria-selected="${historyTab === "recurring"}" class="${historyTab === "recurring" ? "active" : ""}" data-history-tab="recurring">
          Recurring (${recurringRules.length})
        </button>
      </div>

      ${
        historyTab === "recurring"
          ? renderRecurringPanel(recurringRules, accounts)
          : renderTransactionsPanel(transactions, accounts, historyFilters)
      }
    </section>
  `;
}

function renderTransactionsPanel(transactions, accounts, historyFilters) {
  const filtered = filterTransactions(transactions, historyFilters);
  const hasActiveFilter =
    Boolean(historyFilters.query) ||
    historyFilters.type !== "all" ||
    historyFilters.accountId !== "all" ||
    Boolean(historyFilters.month);

  return `
    <div class="section-heading">
      <h2>All Transactions</h2>
      ${
        hasActiveFilter
          ? `<button type="button" class="text-button" id="clearHistoryFilters">Clear filters</button>`
          : ""
      }
    </div>

    <div class="history-filters">
      <input
        id="historySearch"
        type="search"
        placeholder="Search category, note, or date..."
        aria-label="Search transactions"
        value="${escapeHTML(historyFilters.query)}"
      />
      <div class="history-filter-row">
        <select id="historyType" aria-label="Filter by type">
          <option value="all" ${historyFilters.type === "all" ? "selected" : ""}>All types</option>
          <option value="income" ${historyFilters.type === "income" ? "selected" : ""}>Income</option>
          <option value="expense" ${historyFilters.type === "expense" ? "selected" : ""}>Expense</option>
          <option value="transfer" ${historyFilters.type === "transfer" ? "selected" : ""}>Transfer</option>
        </select>

        <select id="historyAccount" aria-label="Filter by account">
          <option value="all" ${historyFilters.accountId === "all" ? "selected" : ""}>All accounts</option>
          ${accounts
            .map(
              (a) =>
                `<option value="${escapeHTML(a.id)}" ${historyFilters.accountId === a.id ? "selected" : ""}>${escapeHTML(a.name)}</option>`,
            )
            .join("")}
        </select>

        <input
          id="historyMonth"
          type="month"
          aria-label="Filter by month"
          value="${escapeHTML(historyFilters.month)}"
        />
      </div>
    </div>

    <p id="historyCount" class="muted history-count">
      Showing ${filtered.length} of ${transactions.length} transaction${transactions.length === 1 ? "" : "s"}
    </p>

    <div id="historyList">
      ${
        filtered.length === 0
          ? '<p class="muted">No matching transactions found.</p>'
          : filtered.map((t) => renderTransactionCard(t, accounts)).join("")
      }
    </div>
  `;
}

function renderRecurringPanel(recurringRules, accounts) {
  return `
    <div class="section-heading">
      <h2>Recurring Rules</h2>
      <button type="button" class="small-primary-btn" id="addRecurringBtn">+ Add Rule</button>
    </div>
    <p class="muted recurring-intro">Active rules automatically log due transactions when you open the app.</p>

    ${
      recurringRules.length === 0
        ? '<p class="muted">No recurring rules yet. Add one here or choose Repeat when creating a transaction.</p>'
        : recurringRules
            .map((rule) => {
              const label =
                rule.type === "transfer"
                  ? `${accountName(rule.fromAccountId, accounts)} → ${accountName(rule.toAccountId, accounts)}`
                  : accountName(rule.accountId, accounts);
              const sign =
                rule.type === "income"
                  ? "+"
                  : rule.type === "expense"
                    ? "−"
                    : "";
              const freqLabel =
                rule.frequency === "weekly" ? "Weekly" : "Monthly";

              return `
                <article class="transaction ${rule.active ? "" : "rule-paused"}">
                  <div class="transaction-info">
                    <strong>${escapeHTML(rule.category || "Transfer")} · ${freqLabel}</strong>
                    <p class="muted">Next: ${escapeHTML(rule.nextDate)} · ${escapeHTML(label)}${rule.active ? "" : " · Paused"}</p>
                    ${rule.note ? `<p class="muted">${escapeHTML(rule.note)}</p>` : ""}

                    <div class="transaction-actions">
                      <button class="toggle-rule-btn" data-toggle-recurring="${rule.id}">
                        ${rule.active ? "Pause" : "Resume"}
                      </button>
                      <button class="delete-btn" data-delete-recurring="${rule.id}">Delete</button>
                    </div>
                  </div>

                  <strong class="${rule.type}">
                    ${sign}${money(rule.amountPaise)}
                  </strong>
                </article>
              `;
            })
            .join("")
    }
  `;
}

function renderAccounts({ accounts, transactions, categories, result }) {
  return `
    <section class="section accounts-view">
      <div class="section-heading">
        <h2>Accounts</h2>
        <button type="button" class="small-primary-btn" id="addAccountBtn">+ Add Account</button>
      </div>

      ${accounts
        .map((account) => {
          const inUse = accountHasTransactions(account.id, transactions);
          return `
            <article class="account-card">
              <div>
                <h3>${escapeHTML(account.name)}</h3>
                <p class="muted">Opening balance</p>
                <strong>${money(account.openingBalancePaise)}</strong>
              </div>
              <div class="account-current">
                <p class="muted">Current balance</p>
                <strong>${money(result.balances[account.id] || 0)}</strong>
                <div class="account-card-actions">
                  <button class="edit-opening-btn" data-edit-account="${escapeHTML(account.id)}">Edit</button>
                  ${
                    accounts.length > 1
                      ? `<button class="delete-account-btn" data-delete-account="${escapeHTML(account.id)}" ${inUse ? 'title="Cannot delete an account with transactions"' : ""}>Delete</button>`
                      : ""
                  }
                </div>
              </div>
            </article>
          `;
        })
        .join("")}

      <section class="section categories-section">
        <h2>Categories</h2>
        ${renderCategoryManager("expense", "Expense Categories", categories.expense)}
        ${renderCategoryManager("income", "Income Categories", categories.income)}
      </section>

      <section class="section backup-section">
        <h2>Data &amp; Backup</h2>
        <p class="muted backup-note">Your records are stored locally in this browser. Export a backup regularly.</p>
        <div class="backup-actions">
          <button type="button" class="backup-btn" id="exportJsonBtn">Export JSON</button>
          <button type="button" class="backup-btn" id="exportCsvBtn">Export CSV</button>
          <button type="button" class="backup-btn import-btn" id="importJsonBtn">Import JSON</button>
          <input type="file" id="importFileInput" accept="application/json,.json" hidden />
        </div>
      </section>
    </section>
  `;
}

function renderCategoryManager(type, heading, items) {
  return `
    <div class="category-group">
      <h3>${heading}</h3>
      <div class="category-chips">
        ${items
          .map(
            (cat) => `
            <span class="category-chip">
              <span>${escapeHTML(cat)}</span>
              ${
                items.length > 1
                  ? `<button type="button" class="chip-remove" data-remove-category="${type}:${escapeHTML(cat)}" aria-label="Remove ${escapeHTML(cat)}">×</button>`
                  : ""
              }
            </span>
          `,
          )
          .join("")}
      </div>
      <form class="category-add-form" data-category-form="${type}">
        <input name="name" type="text" maxlength="40" placeholder="New ${type} category" required />
        <button type="submit" class="small-primary-btn">Add</button>
      </form>
    </div>
  `;
}

function renderReports({ transactions, budgets, categories, reportMonth }) {
  const report = calculateReport(transactions, reportMonth);
  const parsedDate = new Date(`${reportMonth}-01T00:00:00`);
  const monthLabel = Number.isNaN(parsedDate.getTime())
    ? reportMonth
    : new Intl.DateTimeFormat("en-IN", {
        month: "long",
        year: "numeric",
      }).format(parsedDate);

  const trend = calculateMonthlyTrend(transactions, reportMonth, 6);

  return `
    <section class="section reports-view">
      <div class="report-heading">
        <div>
          <p class="muted">Monthly report</p>
          <h2>${escapeHTML(monthLabel)}</h2>
        </div>
        <input id="reportMonth" class="month-picker" type="month" value="${escapeHTML(reportMonth)}" aria-label="Report month" />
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

      ${renderTrendChart(trend)}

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
                  `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`,
              )
              .join("")}
          </select>
          <input name="limit" type="number" min="0.01" step="0.01" required placeholder="Limit in ₹" />
          <button class="save-budget-btn" type="submit">Set budget</button>
        </form>
        <p id="budgetError" class="form-error" role="alert"></p>

        ${renderBudgetRows(report, budgets, reportMonth)}
      </section>
    </section>
  `;
}

function renderTrendChart(trend) {
  const maxVal = Math.max(
    1,
    ...trend.flatMap((m) => [m.income, m.expenses]),
  );
  const chartHeight = 120;
  const groupWidth = 56;
  const barWidth = 16;
  const svgWidth = trend.length * groupWidth;

  const shortMonth = (ym) => {
    const d = new Date(`${ym}-01T00:00:00`);
    return Number.isNaN(d.getTime())
      ? ym.slice(5)
      : new Intl.DateTimeFormat("en-IN", { month: "short" }).format(d);
  };

  const bars = trend
    .map((m, idx) => {
      const x = idx * groupWidth + 10;
      const incH =
        m.income > 0 ? Math.max(4, Math.round((m.income / maxVal) * chartHeight)) : 0;
      const expH =
        m.expenses > 0
          ? Math.max(4, Math.round((m.expenses / maxVal) * chartHeight))
          : 0;
      const incY = chartHeight - incH;
      const expY = chartHeight - expH;

      return `
        <g>
          <title>${escapeHTML(m.month)}: Income ${escapeHTML(money(m.income))}, Expenses ${escapeHTML(money(m.expenses))}</title>
          <rect x="${x}" y="${incY}" width="${barWidth}" height="${incH}" rx="4" fill="#34d399" />
          <rect x="${x + barWidth + 4}" y="${expY}" width="${barWidth}" height="${expH}" rx="4" fill="#fb7185" />
          <text x="${x + barWidth + 2}" y="${chartHeight + 18}" text-anchor="middle" fill="#9ca3af" font-size="11">${escapeHTML(shortMonth(m.month))}</text>
        </g>
      `;
    })
    .join("");

  return `
    <section class="section trend-card">
      <div class="section-heading">
        <h2>6-Month Cash Flow</h2>
        <div class="trend-legend">
          <span><i class="legend-dot income-dot"></i>Income</span>
          <span><i class="legend-dot expense-dot"></i>Expenses</span>
        </div>
      </div>
      <svg class="trend-svg" viewBox="0 0 ${svgWidth} ${chartHeight + 26}" role="img" aria-label="6-month income and expense bar chart">
        <line x1="0" y1="${chartHeight}" x2="${svgWidth}" y2="${chartHeight}" stroke="#263247" stroke-width="1" />
        ${bars}
      </svg>
    </section>
  `;
}

function renderBudgetRows(report, budgets, reportMonth) {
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
          <button class="delete-budget-btn" data-delete-budget="${escapeHTML(budget.id)}">Remove</button>
        </article>
      `;
    })
    .join("");
}

