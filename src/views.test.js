import test from "node:test";
import assert from "node:assert/strict";
import { escapeHTML, renderAppView, renderTransactionCard } from "./views.js";
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from "./ledger.js";

test("escapeHTML escapes unsafe HTML characters", () => {
  assert.equal(
    escapeHTML(`<script>alert("x'&")</script>`),
    "&lt;script&gt;alert(&quot;x&#39;&amp;&quot;)&lt;/script&gt;",
  );
});

test("renderTransactionCard escapes user-provided note and category", () => {
  const html = renderTransactionCard(
    {
      id: 7,
      type: "expense",
      accountId: "kotak",
      category: "<b>Food</b>",
      note: "<img src=x onerror=alert(1)>",
      date: "2026-12-06",
      amountPaise: 25000,
    },
    DEFAULT_ACCOUNTS,
  );

  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("&lt;b&gt;Food&lt;/b&gt;"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
});

test("renderAppView renders reports SVG trend chart and accounts controls", () => {
  const reportsHtml = renderAppView({
    activeView: "reports",
    historyTab: "transactions",
    accounts: DEFAULT_ACCOUNTS,
    transactions: [
      {
        id: 1,
        type: "income",
        accountId: "kotak",
        category: "Salary",
        date: "2026-12-01",
        amountPaise: 100000,
      },
    ],
    budgets: [],
    categories: DEFAULT_CATEGORIES,
    recurringRules: [],
    reportMonth: "2026-12",
    historyFilters: { query: "", type: "all", accountId: "all", month: "" },
  });

  assert.ok(reportsHtml.includes("6-Month Cash Flow"));
  assert.ok(reportsHtml.includes('class="trend-svg"'));

  const accountsHtml = renderAppView({
    activeView: "accounts",
    historyTab: "transactions",
    accounts: DEFAULT_ACCOUNTS,
    transactions: [],
    budgets: [],
    categories: DEFAULT_CATEGORIES,
    recurringRules: [],
    reportMonth: "2026-12",
    historyFilters: { query: "", type: "all", accountId: "all", month: "" },
  });

  assert.ok(accountsHtml.includes('id="addAccountBtn"'));
  assert.ok(accountsHtml.includes("Expense Categories"));
  assert.ok(accountsHtml.includes("Export JSON"));
});

