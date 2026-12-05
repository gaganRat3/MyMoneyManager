var e=(e,t,n)=>()=>{if(n)throw n[0];try{return e&&(t=e(e=0)),t}catch(e){throw n=[e],e}},t=(e,t)=>()=>(t||(e((t={exports:{}}).exports,t,t.exports),e=null),t.exports);(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))n(e);new MutationObserver(e=>{for(let t of e)if(t.type===`childList`)for(let e of t.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&n(e)}).observe(document,{childList:!0,subtree:!0});function t(e){let t={};return e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t}function n(e){if(e.ep)return;e.ep=!0;let n=t(e);fetch(e.href,n)}})();function n(){return new Promise((e,t)=>{let n=indexedDB.open(f,p);n.onupgradeneeded=e=>{let t=e.target.result;if(!t.objectStoreNames.contains(m)){let e=t.createObjectStore(m,{keyPath:`id`,autoIncrement:!0});e.createIndex(`date`,`date`),e.createIndex(`type`,`type`)}t.objectStoreNames.contains(h)||t.createObjectStore(h,{keyPath:`id`}),t.objectStoreNames.contains(g)||t.createObjectStore(g,{keyPath:`id`})},n.onsuccess=()=>e(n.result),n.onerror=()=>t(n.error)})}async function r(e){let t=await n();return new Promise((n,r)=>{let i=t.transaction(m,`readwrite`),a=i.objectStore(m).add(e);a.onsuccess=()=>n(a.result),a.onerror=()=>r(a.error),i.oncomplete=()=>t.close(),i.onerror=()=>{t.close(),r(i.error)}})}async function i(){let e=await n();return new Promise((t,n)=>{let r=e.transaction(m,`readonly`),i=r.objectStore(m).getAll();i.onsuccess=()=>t(i.result),i.onerror=()=>n(i.error),r.oncomplete=()=>e.close(),r.onerror=()=>{e.close(),n(r.error)}})}async function a(e,t){let r=await n();return new Promise((n,i)=>{let a=r.transaction(m,`readwrite`);a.objectStore(m).put({...t,id:e}),a.oncomplete=()=>{r.close(),n(!0)},a.onerror=()=>{r.close(),i(a.error)},a.onabort=()=>{r.close(),i(a.error)}})}async function o(e){let t=await n();return new Promise((n,r)=>{let i=t.transaction(m,`readwrite`);i.objectStore(m).delete(e),i.oncomplete=()=>{t.close(),n(!0)},i.onerror=()=>{t.close(),r(i.error)},i.onabort=()=>{t.close(),r(i.error)}})}async function s(){let e=await n();return new Promise((t,n)=>{let r=e.transaction(h,`readonly`),i=r.objectStore(h).getAll();i.onsuccess=()=>{let e={kotak:0,cash:0};for(let t of i.result)(t.id===`kotak`||t.id===`cash`)&&(e[t.id]=t.openingBalancePaise);t(e)},i.onerror=()=>n(i.error),r.oncomplete=()=>e.close(),r.onerror=()=>{e.close(),n(r.error)}})}async function c(){let e=await n();return new Promise((t,n)=>{let r=e.transaction(g,`readonly`),i=r.objectStore(g).getAll();i.onsuccess=()=>t(i.result),i.onerror=()=>n(i.error),r.oncomplete=()=>e.close(),r.onerror=()=>{e.close(),n(r.error)}})}async function l(e,t,r){if(!/^\d{4}-\d{2}$/.test(e))throw Error(`Invalid budget month.`);if(typeof t!=`string`||t.trim()===``||!Number.isSafeInteger(r)||r<0)throw Error(`Invalid budget.`);let i=await n();return new Promise((n,a)=>{let o=i.transaction(g,`readwrite`);o.objectStore(g).put({id:`${e}:${t}`,month:e,category:t,limitPaise:r}),o.oncomplete=()=>{i.close(),n(!0)},o.onerror=()=>{i.close(),a(o.error)}})}async function u(e){let t=await n();return new Promise((n,r)=>{let i=t.transaction(g,`readwrite`);i.objectStore(g).delete(e),i.oncomplete=()=>{t.close(),n(!0)},i.onerror=()=>{t.close(),r(i.error)}})}async function d(e){for(let t of[`kotak`,`cash`]){let n=e[t];if(!Number.isSafeInteger(n)||n<0)throw Error(`Invalid opening balance for ${t}`)}let t=await n();return new Promise((n,r)=>{let i=t.transaction(h,`readwrite`),a=i.objectStore(h);a.put({id:`kotak`,openingBalancePaise:e.kotak}),a.put({id:`cash`,openingBalancePaise:e.cash}),i.oncomplete=()=>{t.close(),n(!0)},i.onerror=()=>{t.close(),r(i.error)},i.onabort=()=>{t.close(),r(i.error)}})}var f,p,m,h,g,_=e((()=>{f=`MyMoneyManager`,p=3,m=`transactions`,h=`accounts`,g=`budgets`}));t((()=>{_();var e=[{id:`kotak`,name:`Kotak Mahindra Bank`},{id:`cash`,name:`Cash`}],t={income:[`Salary`,`Bonus`,`Refund`,`Gift`,`Other`],expense:[`Food`,`Travel`,`Rent`,`Shopping`,`Bills`,`Health`,`Other`]},n=[],f={kotak:0,cash:0},p=`expense`,m=`dashboard`,h=S().slice(0,7),g=[],v=null,y=e=>new Intl.NumberFormat(`en-IN`,{style:`currency`,currency:`INR`}).format(e/100),b=e=>String(e??``).replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]);function x(t){return e.find(e=>e.id===t)?.name||`Unknown`}function S(){let e=new Date;return`${e.getFullYear()}-${String(e.getMonth()+1).padStart(2,`0`)}-${String(e.getDate()).padStart(2,`0`)}`}function C(e=n){let t={kotak:f.kotak,cash:f.cash},r=0,i=0;for(let n of e)n.type===`income`?(t[n.accountId]+=n.amountPaise,r+=n.amountPaise):n.type===`expense`?(t[n.accountId]-=n.amountPaise,i+=n.amountPaise):n.type===`transfer`&&(t[n.fromAccountId]-=n.amountPaise,t[n.toAccountId]+=n.amountPaise);return{balances:t,income:r,expenses:i,total:t.kotak+t.cash}}function w(e){let t=n.filter(t=>typeof t.date==`string`&&t.date.startsWith(e)),r=0,i=0,a={};for(let e of t)if(e.type===`income`)r+=e.amountPaise;else if(e.type===`expense`){i+=e.amountPaise;let t=e.category||`Other`;a[t]=(a[t]||0)+e.amountPaise}let o=Object.entries(a).sort((e,t)=>t[1]-e[1]);return{income:r,expenses:i,savings:r-i,categories:o,transactionCount:t.length}}function T(){let t=C();document.querySelector(`#app`).innerHTML=`
    <main class="container">
      <header>
        <p class="eyebrow">PERSONAL FINANCE</p>
        <h1>My Money Manager</h1>
        <p class="muted">Your money, your control.</p>
        <nav class="view-nav" aria-label="Primary">
          <button class="${m===`dashboard`?`active`:``}" data-view="dashboard">Dashboard</button>
          <button class="${m===`accounts`?`active`:``}" data-view="accounts">Accounts</button>
          <button class="${m===`reports`?`active`:``}" data-view="reports">Reports</button>
        </nav>
      </header>

      ${m===`accounts`?O(t):m===`reports`?E():`
      <section class="balance">
        <p class="balance-label">Total Balance</p>
        <h2>${y(t.total)}</h2>
        <div class="summary">
          <div>
            <span class="summary-label">Income</span>
            <strong class="positive">${y(t.income)}</strong>
          </div>
          <div>
            <span class="summary-label">Expenses</span>
            <strong class="negative">${y(t.expenses)}</strong>
          </div>
          <div>
            <span class="summary-label">Net</span>
            <strong>${y(t.income-t.expenses)}</strong>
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
          ${e.map(e=>`
            <article class="account">
              <span>${e.name}</span>
              <strong>${y(t.balances[e.id])}</strong>
            </article>
          `).join(``)}
        </div>
      </section>

      <section class="section">
        <h2>Recent Transactions</h2>

        ${n.length===0?`<p class="muted">No transactions yet.</p>`:[...n].sort((e,t)=>t.createdAt-e.createdAt).slice(0,20).map(e=>{let t=e.type===`transfer`?`${x(e.fromAccountId)} → ${x(e.toAccountId)}`:x(e.accountId),n=e.type===`income`?`+`:e.type===`expense`?`−`:``;return`
                <article class="transaction">
                  <div class="transaction-info">
                    <strong>${b(e.category||`Transfer`)}</strong>
                    <p class="muted">${b(e.date)} · ${t}</p>
                    ${e.note?`<p class="muted">${b(e.note)}</p>`:``}

                    <div class="transaction-actions">
                      <button class="edit-btn" data-edit="${e.id}">
                        Edit
                      </button>
                      <button class="delete-btn" data-delete="${e.id}">
                        Delete
                      </button>
                    </div>
                  </div>

                  <strong class="${e.type}">
                    ${n}${y(e.amountPaise)}
                  </strong>
                </article>
              `}).join(``)}
      </section>
      `}

      <div id="modal"></div>
      <div id="message" role="status" aria-live="polite"></div>
    </main>
  `}function E(){let e=w(h);return`
    <section class="section reports-view">
      <div class="report-heading">
        <div>
          <p class="muted">Monthly report</p>
          <h2>${new Intl.DateTimeFormat(`en-IN`,{month:`long`,year:`numeric`}).format(new Date(`${h}-01T00:00:00`))}</h2>
        </div>
        <input id="reportMonth" class="month-picker" type="month" value="${h}" aria-label="Report month" />
      </div>

      <div class="report-summary">
        <article>
          <p>Income</p>
          <strong class="positive">${y(e.income)}</strong>
        </article>
        <article>
          <p>Expenses</p>
          <strong class="negative">${y(e.expenses)}</strong>
        </article>
        <article>
          <p>Savings</p>
          <strong>${y(e.savings)}</strong>
        </article>
      </div>

      <section class="section category-report">
        <h2>Expense by category</h2>
        ${e.categories.length===0?`<p class="muted">No expenses recorded for this month.</p>`:e.categories.map(([t,n])=>{let r=e.expenses>0?Math.round(n/e.expenses*100):0;return`
                  <article class="category-row">
                    <div class="category-row-heading">
                      <strong>${b(t)}</strong>
                      <span>${y(n)} · ${r}%</span>
                    </div>
                    <div class="category-track">
                      <div class="category-fill" style="width: ${r}%"></div>
                    </div>
                  </article>
                `}).join(``)}
      </section>

      <p class="muted report-count">${e.transactionCount} saved transaction${e.transactionCount===1?``:`s`} in this month.</p>

      <section class="section budget-report">
        <div class="section-heading">
          <h2>Monthly budgets</h2>
        </div>

        <form id="budgetForm" class="budget-form">
          <select name="category" aria-label="Budget category">
            ${t.expense.map(e=>`<option value="${e}">${e}</option>`).join(``)}
          </select>
          <input name="limit" type="number" min="0.01" step="0.01" required placeholder="Limit in ₹" />
          <button class="save-budget-btn" type="submit">Set budget</button>
        </form>

        ${D(e)}
      </section>
    </section>
  `}function D(e){let t=g.filter(e=>e.month===h);if(t.length===0)return`<p class="muted">No budgets set for this month.</p>`;let n=Object.fromEntries(e.categories);return t.map(e=>{let t=n[e.category]||0,r=e.limitPaise-t,i=e.limitPaise>0?Math.min(100,Math.round(t/e.limitPaise*100)):t>0?100:0,a=t>e.limitPaise,o=!a&&t===e.limitPaise,s=a?`Over by ${y(t-e.limitPaise)}`:o?`Limit reached`:`${y(r)} remaining`;return`
        <article class="budget-row ${a?`over-budget`:o?`budget-reached`:``}">
          <div class="budget-row-heading">
            <div>
              <strong>${b(e.category)}</strong>
              <p>${y(t)} spent of ${y(e.limitPaise)}</p>
            </div>
            <span>${s}</span>
          </div>
          <div class="budget-track">
            <div class="budget-fill" style="width: ${i}%"></div>
          </div>
          <button class="delete-budget-btn" data-delete-budget="${e.id}">Remove</button>
        </article>
      `}).join(``)}function O(t){return`
    <section class="section accounts-view">
      <h2>Accounts</h2>
      ${e.map(e=>`
            <article class="account-card">
              <div>
                <h3>${e.name}</h3>
                <p class="muted">Opening balance</p>
                <strong>${y(f[e.id])}</strong>
              </div>
              <div class="account-current">
                <p class="muted">Current balance</p>
                <strong>${y(t.balances[e.id])}</strong>
                <button class="edit-opening-btn" data-edit-opening="${e.id}">Edit opening balance</button>
              </div>
            </article>
          `).join(``)}
    </section>
  `}function k(n,r=null){p=n,v=r?r.id:null;let i=n===`transfer`,a=v?`Edit Transaction`:{income:`Add Income`,expense:`Add Expense`,transfer:`Transfer Money`}[n],o=t=>e.map(e=>`
    <option value="${e.id}" ${t===e.id?`selected`:``}>
      ${e.name}
    </option>
  `).join(``),s=e=>(t[n]||[]).map(t=>`
      <option value="${t}" ${e===t?`selected`:``}>
        ${t}
      </option>
    `).join(``);document.querySelector(`#modal`).innerHTML=`
    <div class="modal-backdrop">
      <section class="form-card">
        <div class="form-heading">
          <h2>${a}</h2>
          <button type="button" class="close-btn" id="closeForm">✕</button>
        </div>

        <form id="transactionForm">
          <label>Amount (₹)</label>
          <input name="amount" type="number" min="0.01"
            step="0.01" required
            value="${r?r.amountPaise/100:``}"
            placeholder="Enter amount" />

          ${i?`
            <label>From account</label>
            <select name="fromAccountId">
              ${o(r?.fromAccountId||`kotak`)}
            </select>

            <label>To account</label>
            <select name="toAccountId">
              ${o(r?.toAccountId||`cash`)}
            </select>
          `:`
            <label>Account</label>
            <select name="accountId">
              ${o(r?.accountId||`kotak`)}
            </select>

            <label>Category</label>
            <select name="category">
              ${s(r?.category||t[n][0])}
            </select>
          `}

          <label>Date</label>
          <input name="date" type="date"
            value="${b(r?.date||S())}"
            required />

          <label>Description</label>
          <input name="note" type="text" maxlength="150"
            value="${b(r?.note||``)}"
            placeholder="Optional description" />

          <button class="save-btn" type="submit">
            ${v?`Update Transaction`:`Save Transaction`}
          </button>
        </form>
      </section>
    </div>
  `,document.querySelector(`#closeForm`).onclick=M,document.querySelector(`#modal .modal-backdrop`).addEventListener(`click`,e=>{e.target.classList.contains(`modal-backdrop`)&&M()}),document.querySelector(`#transactionForm`).addEventListener(`submit`,N)}function A(t){let n=e.find(e=>e.id===t);n&&(document.querySelector(`#modal`).innerHTML=`
    <div class="modal-backdrop">
      <section class="form-card">
        <div class="form-heading">
          <h2>Edit Opening Balance</h2>
          <button type="button" class="close-btn" id="closeOpeningForm">✕</button>
        </div>
        <form id="openingBalanceForm">
          <p class="muted">${n.name}</p>
          <label>Opening balance (₹)</label>
          <input name="openingBalance" type="number" min="0" step="0.01" required
            value="${f[t]/100}" />
          <button class="save-btn" type="submit">Save Opening Balance</button>
        </form>
      </section>
    </div>
  `,document.querySelector(`#closeOpeningForm`).onclick=M,document.querySelector(`#modal .modal-backdrop`).addEventListener(`click`,e=>{e.target.classList.contains(`modal-backdrop`)&&M()}),document.querySelector(`#openingBalanceForm`).addEventListener(`submit`,e=>j(e,t)))}async function j(t,r){t.preventDefault();let i=t.currentTarget,a=Number(new FormData(i).get(`openingBalance`));if(!Number.isFinite(a)||a<0||a>(2**53-1)/100){alert(`Enter a valid opening balance.`);return}let o=Math.round(a*100);if(!Number.isSafeInteger(o)){alert(`Enter an opening balance with up to two decimal places.`);return}if(!confirm(`Save ${y(o)} as the opening balance for ${x(r)}?`))return;let c={...f,[r]:o},l={...c};for(let e of n)e.type===`income`?l[e.accountId]+=e.amountPaise:e.type===`expense`?l[e.accountId]-=e.amountPaise:e.type===`transfer`&&(l[e.fromAccountId]-=e.amountPaise,l[e.toAccountId]+=e.amountPaise);let u=e.find(e=>l[e.id]<0);if(u){alert(`${u.name} would have a negative current balance. Reduce existing transactions or choose a larger opening balance.`);return}let p=i.querySelector(`.save-btn`);p.disabled=!0;try{await d(c),f=await s(),M(),T(),F(`Opening balance updated!`)}catch(e){console.error(e),p.disabled=!1,alert(`Could not save the opening balance. Please try again.`)}}function M(){v=null,document.querySelector(`#modal`).innerHTML=``}async function N(t){t.preventDefault();let o=t.currentTarget,s=new FormData(o),c=Number(s.get(`amount`));if(!Number.isFinite(c)||c<=0||c>(2**53-1)/100){alert(`Enter a valid amount.`);return}let l=Math.round(c*100);if(!Number.isSafeInteger(l)||l<=0){alert(`Enter a valid amount with up to two decimal places.`);return}let u={type:p,amountPaise:l,date:s.get(`date`),note:String(s.get(`note`)||``).trim(),createdAt:Date.now()};if(p===`transfer`){if(u.fromAccountId=s.get(`fromAccountId`),u.toAccountId=s.get(`toAccountId`),u.fromAccountId===u.toAccountId){alert(`Select two different accounts.`);return}}else u.accountId=s.get(`accountId`),u.category=s.get(`category`);let d=C(v===null?[...n,u]:n.map(e=>e.id===v?{...e,...u,id:e.id}:e)).balances,f=e.find(e=>d[e.id]<0);if(f){alert(`${f.name} would have a negative balance. Reduce the amount or add income first.`);return}let m=o.querySelector(`.save-btn`);m.disabled=!0;let h=v!==null;try{if(h){let e=n.find(e=>e.id===v);if(!e)throw Error(`Transaction not found.`);u.createdAt=e.createdAt,await a(v,u)}else await r(u);n=await i(),M(),T(),F(h?`Transaction updated!`:`Transaction saved!`)}catch(e){console.error(e),m.disabled=!1,alert(`Could not save changes. Please try again.`)}}async function P(e){let t=n.find(t=>t.id===e);if(t&&confirm(`Delete this ${t.type} transaction of ${y(t.amountPaise)}? This cannot be undone from the app.`))try{await o(e),n=await i(),T(),F(`Transaction deleted.`)}catch(e){console.error(e),alert(`Could not delete transaction.`)}}function F(e){let t=document.querySelector(`#message`);t.textContent=e}document.addEventListener(`submit`,I),document.addEventListener(`change`,e=>{e.target.id===`reportMonth`&&(h=e.target.value||S().slice(0,7),T())}),document.addEventListener(`click`,e=>{let t=e.target.closest(`[data-delete-budget]`);if(t){L(t.dataset.deleteBudget);return}let r=e.target.closest(`[data-view]`);if(r){m=r.dataset.view,T();return}let i=e.target.closest(`[data-edit-opening]`);if(i){A(i.dataset.editOpening);return}let a=e.target.closest(`[data-type]`);if(a){k(a.dataset.type);return}let o=e.target.closest(`[data-edit]`);if(o){let e=Number(o.dataset.edit),t=n.find(t=>t.id===e);t&&k(t.type,t);return}let s=e.target.closest(`[data-delete]`);s&&P(Number(s.dataset.delete))});async function I(e){if(e.target.id!==`budgetForm`)return;e.preventDefault();let t=new FormData(e.target),n=String(t.get(`category`)||``),r=Number(t.get(`limit`));if(!Number.isFinite(r)||r<=0||r>(2**53-1)/100){alert(`Enter a valid budget limit.`);return}let i=Math.round(r*100);if(!Number.isSafeInteger(i)||i<=0){alert(`Enter a budget with up to two decimal places.`);return}let a=e.target.querySelector(`.save-budget-btn`);a.disabled=!0;try{await l(h,n,i),g=await c(),T(),F(`Budget saved!`)}catch(e){console.error(e),a.disabled=!1,alert(`Could not save the budget. Please try again.`)}}async function L(e){let t=g.find(t=>t.id===e);if(t&&confirm(`Remove the ${t.category} budget for ${t.month}?`))try{await u(e),g=await c(),T(),F(`Budget removed.`)}catch(e){console.error(e),alert(`Could not remove the budget.`)}}async function R(){try{[f,n,g]=await Promise.all([s(),i(),c()]),T()}catch(e){console.error(e),document.querySelector(`#app`).textContent=`Unable to load financial records.`}}`serviceWorker`in navigator&&window.addEventListener(`load`,()=>{navigator.serviceWorker.register(`/sw.js`).catch(e=>{console.error(`Could not register service worker:`,e)})}),R()}))();