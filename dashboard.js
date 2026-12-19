(function () {
  'use strict';

  const UI = window.SpendTrackUI;
  const Store = window.SpendTrackStore;

  let activeMonth = UI.getActiveMonth();

  function renderDonut(breakdown, totalSpent, monthLabel) {
    const svg = document.getElementById('donut-svg');
    const legend = document.getElementById('donut-legend');
    const tooltip = document.getElementById('donut-tooltip');
    const centerMonth = document.getElementById('donut-center-month');
    const centerTotal = document.getElementById('donut-center-total');

    svg.textContent = '';
    legend.textContent = '';
    tooltip.textContent = 'Total: ' + UI.formatCurrency(totalSpent);
    centerMonth.textContent = monthLabel.split(' ')[0] || activeMonth;
    centerTotal.textContent = UI.formatCurrency(totalSpent);

    const circumference = 2 * Math.PI * 44;

    if (!breakdown || breakdown.length === 0 || totalSpent <= 0) {
      const bgCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      bgCircle.setAttribute('cx', '60');
      bgCircle.setAttribute('cy', '60');
      bgCircle.setAttribute('r', '44');
      bgCircle.setAttribute('fill', 'none');
      bgCircle.setAttribute('stroke-width', '16');
      bgCircle.setAttribute('stroke', '#CBD5E1');
      svg.appendChild(bgCircle);

      legend.appendChild(UI.el('li', 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant', 'No expenses recorded for this month yet.'));
      return;
    }

    let offset = 0;
    breakdown.slice(0, 6).forEach(function (cat) {
      const share = cat.total / totalSpent;
      const dashLen = Math.max(2, share * circumference);
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', '60');
      circle.setAttribute('cy', '60');
      circle.setAttribute('r', '44');
      circle.setAttribute('fill', 'none');
      circle.setAttribute('stroke-width', '16');
      circle.setAttribute('stroke', cat.color_hex || '#4F46E5');
      circle.setAttribute('stroke-dasharray', dashLen.toFixed(1) + ' ' + circumference.toFixed(1));
      circle.setAttribute('stroke-dashoffset', (-offset).toFixed(1));
      circle.setAttribute('class', 'cursor-pointer transition-opacity hover:opacity-80');

      const labelText = cat.name + ': ' + UI.formatCurrency(cat.total) + ' (' + cat.percentage + '%)';
      circle.addEventListener('mouseenter', function () {
        tooltip.textContent = labelText;
      });
      svg.appendChild(circle);
      offset += dashLen;

      const li = UI.el('li', 'flex items-center justify-between gap-gutter-sm font-body text-body-sm');
      const left = UI.el('span', 'flex items-center gap-gutter-sm text-light-on-surface dark:text-dark-on-surface min-w-0 truncate');
      const dot = UI.el('span', 'w-2.5 h-2.5 rounded-full shrink-0');
      dot.style.backgroundColor = cat.color_hex || '#4F46E5';
      left.appendChild(dot);
      left.appendChild(document.createTextNode(cat.name));
      const right = UI.el('span', 'font-label text-light-on-surface dark:text-dark-on-surface tabular-nums shrink-0', UI.formatCurrency(cat.total));
      li.appendChild(left);
      li.appendChild(right);
      legend.appendChild(li);
    });
  }

  function renderTrend(trend) {
    const container = document.getElementById('trend-bars');
    const tooltip = document.getElementById('trend-tooltip');
    container.textContent = '';

    if (!trend || trend.length === 0) return;

    const maxVal = Math.max(1, Math.max.apply(null, trend.map(function (t) { return t.total; })));
    const last = trend[trend.length - 1];
    tooltip.textContent = last.label + ': ' + UI.formatCurrency(last.total);

    trend.forEach(function (item, idx) {
      const isCurrent = idx === trend.length - 1;
      const pct = item.total > 0 ? Math.max(8, Math.round((item.total / maxVal) * 100)) : 4;
      const btn = UI.el('button', 'trend-bar group flex flex-col items-center gap-gutter-xs h-full justify-end');
      btn.type = 'button';

      const bar = UI.el('div', isCurrent
        ? 'w-full max-w-[36px] rounded-t bg-light-primary dark:bg-dark-primary transition-opacity group-hover:opacity-90'
        : 'w-full max-w-[36px] rounded-t bg-light-primary-container dark:bg-dark-primary-container group-hover:bg-light-primary dark:group-hover:bg-dark-primary transition-colors');
      bar.style.height = pct + '%';

      const lbl = UI.el('span', isCurrent
        ? 'font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'
        : 'font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant', item.label);

      const info = item.full_label + ': ' + UI.formatCurrency(item.total);
      btn.addEventListener('mouseenter', function () { tooltip.textContent = info; });
      btn.addEventListener('click', function () { tooltip.textContent = info; });

      btn.appendChild(bar);
      btn.appendChild(lbl);
      container.appendChild(btn);
    });
  }

  function renderUpcomingBills(bills) {
    const list = document.getElementById('upcoming-bills-list');
    list.textContent = '';

    if (!bills || bills.length === 0) {
      list.appendChild(UI.el('li', 'py-gutter-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant', 'No pending recurring bills for this month.'));
      return;
    }

    bills.forEach(function (bill) {
      const li = UI.el('li', 'py-gutter-sm flex items-center justify-between gap-gutter-sm');
      const info = UI.el('div', 'min-w-0');
      info.appendChild(UI.el('p', 'font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate', bill.title));
      info.appendChild(UI.el('p', 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums', 'Due day ' + bill.due_day + ' · ' + UI.formatCurrency(bill.amount)));

      const btn = UI.el('button', 'shrink-0 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:bg-light-secondary-container dark:hover:bg-dark-secondary-container font-label text-label-sm transition-colors duration-state-change', 'Mark as Paid');
      btn.type = 'button';
      btn.addEventListener('click', function () {
        try {
          Store.toggleBillPayment({ id: bill.id, month: activeMonth, status: 'paid' });
          loadDashboard();
        } catch (err) {
          UI.showConnectionBanner(err.message);
        }
      });

      li.appendChild(info);
      li.appendChild(btn);
      list.appendChild(li);
    });
  }

  function renderRecentTransactions(txs) {
    const tbody = document.getElementById('recent-tx-body');
    tbody.textContent = '';

    if (!txs || txs.length === 0) {
      const tr = document.createElement('tr');
      const td = UI.el('td', 'px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant', 'No transactions recorded this month. Click "Add Expense" to log one.');
      td.colSpan = 5;
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    txs.forEach(function (tx) {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors';

      const tdTitle = UI.el('td', 'px-gutter-sm sm:px-gutter-md py-gutter-sm max-w-[180px] sm:max-w-none');
      tdTitle.appendChild(UI.el('span', 'block font-body text-body-md text-light-on-surface dark:text-dark-on-surface truncate', tx.title));

      const tdCat = UI.el('td', 'px-gutter-sm sm:px-gutter-md py-gutter-sm whitespace-nowrap');
      tdCat.appendChild(UI.el('span', 'px-gutter-sm py-gutter-xs rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm', tx.category_name));

      const tdMode = UI.el('td', 'px-gutter-sm sm:px-gutter-md py-gutter-sm whitespace-nowrap');
      tdMode.appendChild(UI.el('span', 'font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant', tx.payment_mode));

      const tdDate = UI.el('td', 'px-gutter-sm sm:px-gutter-md py-gutter-sm whitespace-nowrap');
      tdDate.appendChild(UI.el('span', 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums', UI.formatDateShort(tx.expense_date)));

      const tdAmt = UI.el('td', 'px-gutter-sm sm:px-gutter-md py-gutter-sm text-right whitespace-nowrap');
      tdAmt.appendChild(UI.el('span', 'font-label text-label-lg text-light-on-surface dark:text-dark-on-surface tabular-nums', UI.formatCurrency(tx.amount)));

      tr.appendChild(tdTitle);
      tr.appendChild(tdCat);
      tr.appendChild(tdMode);
      tr.appendChild(tdDate);
      tr.appendChild(tdAmt);
      tbody.appendChild(tr);
    });
  }

  function updateBudgetHealth(kpis) {
    const pct = kpis.global_limit > 0 ? Math.min(100, Math.round((kpis.total_spent / kpis.global_limit) * 1000) / 10) : 0;
    const badge = document.getElementById('budget-pct-badge');
    const ratio = document.getElementById('budget-ratio-text');
    const bar = document.getElementById('budget-progress-bar');

    badge.textContent = pct.toFixed(1) + '% used';
    ratio.textContent = UI.formatCurrency(kpis.total_spent) + ' / ' + UI.formatCurrency(kpis.global_limit);
    bar.style.width = pct + '%';

    bar.classList.remove('bg-emerald-green', 'bg-amber', 'bg-coral-red');
    badge.className = 'inline-flex items-center px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm tabular-nums ';
    if (pct >= 95) {
      bar.classList.add('bg-coral-red');
      badge.className += 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container';
    } else if (pct >= 75) {
      bar.classList.add('bg-amber');
      badge.className += 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container';
    } else {
      bar.classList.add('bg-emerald-green');
      badge.className += 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container';
    }

    document.getElementById('budget-warn-label').textContent = '75% Warning (' + UI.formatCurrency(kpis.global_limit * 0.75) + ')';
    document.getElementById('budget-crit-label').textContent = '95% Critical (' + UI.formatCurrency(kpis.global_limit * 0.95) + ')';
    document.getElementById('budget-max-label').textContent = UI.formatCurrency(kpis.global_limit);
    document.getElementById('budget-min-label').textContent = UI.formatCurrency(0);
  }

  function loadDashboard() {
    try {
      const dash = Store.getDashboard(activeMonth);
      const cats = Store.getCategories(activeMonth);

      const catSelect = document.getElementById('exp-cat');
      catSelect.textContent = '';
      const uncatOpt = document.createElement('option');
      uncatOpt.value = '';
      uncatOpt.textContent = (cats.items && cats.items.length) ? 'Select category (or Uncategorized)' : 'Uncategorized';
      catSelect.appendChild(uncatOpt);
      (cats.items || []).forEach(function (c) {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.name;
        catSelect.appendChild(opt);
      });

      const k = dash.kpis;
      document.getElementById('kpi-total-spent').textContent = UI.formatCurrency(k.total_spent);
      document.getElementById('kpi-mom-delta').textContent = k.prev_spent > 0
        ? Math.abs(k.mom_delta_pct) + '% ' + (k.mom_delta_pct <= 0 ? 'lower' : 'higher') + ' than last month'
        : 'No spending recorded last month';

      document.getElementById('kpi-remaining').textContent = UI.formatCurrency(k.remaining);
      document.getElementById('kpi-limit-sub').textContent = 'Out of ' + UI.formatCurrency(k.global_limit) + ' limit';

      document.getElementById('kpi-daily').textContent = UI.formatCurrency(k.daily_safe);
      document.getElementById('kpi-days-sub').textContent = k.days_left + ' days left in period';

      document.getElementById('kpi-upcoming').textContent = UI.formatCurrency(k.upcoming_total);
      document.getElementById('kpi-upcoming-sub').textContent = k.upcoming_count + ' unpaid bills this month';

      updateBudgetHealth(k);
      renderDonut(dash.category_breakdown, k.total_spent, dash.month_label);
      renderTrend(dash.trend);
      renderUpcomingBills(dash.upcoming_bills);
      renderRecentTransactions(dash.recent_transactions);
    } catch (err) {
      UI.showConnectionBanner(err.message);
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    const user = UI.requireAuthAndInit();
    if (!user) return;

    UI.populateMonthSelect(document.getElementById('month-select'), function (newMonth) {
      activeMonth = newMonth;
      loadDashboard();
    });

    const modal = document.getElementById('add-expense-modal');
    const openModal = function () {
      document.getElementById('exp-date').value = new Date().toISOString().slice(0, 10);
      modal.showModal();
    };
    document.getElementById('open-add-expense-btn').addEventListener('click', openModal);
    document.getElementById('quick-search-btn').addEventListener('click', openModal);
    document.getElementById('close-expense-modal').addEventListener('click', function () { modal.close(); });
    document.getElementById('cancel-expense-modal').addEventListener('click', function () { modal.close(); });

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openModal();
      }
    });

    document.getElementById('quick-expense-form').addEventListener('submit', function (e) {
      e.preventDefault();
      try {
        Store.createExpense({
          amount: Number(document.getElementById('exp-amount').value),
          title: document.getElementById('exp-title').value.trim(),
          category_id: Number(document.getElementById('exp-cat').value) || null,
          payment_mode: document.getElementById('exp-mode').value,
          expense_date: document.getElementById('exp-date').value,
        });
        modal.close();
        e.target.reset();
        loadDashboard();
      } catch (err) {
        UI.showConnectionBanner(err.message);
      }
    });

    loadDashboard();
  });
})();
