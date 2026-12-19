(function () {
  'use strict';

  const UI = window.SpendTrackUI;
  const Store = window.SpendTrackStore;

  let activeMonth = UI.getActiveMonth();
  let lastReport = null;

  function renderCategoryBars(list) {
    const container = document.getElementById('report-cat-bars');
    container.textContent = '';

    if (!list || list.length === 0) {
      container.appendChild(UI.el('p', 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant', 'No expenses recorded for this period.'));
      return;
    }

    const maxCat = Math.max(1, list[0].total);
    list.forEach(function (item) {
      const wrap = UI.el('div');
      const row = UI.el('div', 'flex justify-between font-body text-body-sm mb-gutter-xs');
      row.appendChild(UI.el('span', '', item.name));
      row.appendChild(UI.el('span', 'tabular-nums', UI.formatCurrency(item.total) + ' (' + item.percentage + '%)'));

      const track = UI.el('div', 'w-full h-2.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container overflow-hidden');
      const bar = UI.el('div', 'h-full rounded-full');
      bar.style.width = Math.max(4, Math.round((item.total / maxCat) * 100)) + '%';
      bar.style.backgroundColor = item.color_hex || '#4F46E5';
      track.appendChild(bar);

      wrap.appendChild(row);
      wrap.appendChild(track);
      container.appendChild(wrap);
    });
  }

  function renderPaymentSplit(modes) {
    const grid = document.getElementById('report-mode-grid');
    grid.textContent = '';

    (modes || []).forEach(function (m) {
      const card = UI.el('div', 'p-gutter-md rounded bg-light-surface-container-low dark:bg-dark-surface-container');
      card.appendChild(UI.el('p', 'font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant', m.mode));
      card.appendChild(UI.el('p', 'font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums', m.percentage + '%'));
      card.appendChild(UI.el('p', 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums', UI.formatCurrency(m.total)));
      grid.appendChild(card);
    });
  }

  function renderDailyTrend(dailyTrend, dailyAvg) {
    document.getElementById('daily-avg-label').textContent = 'Avg: ' + UI.formatCurrency(dailyAvg) + ' / day';
    const svg = document.getElementById('daily-trend-svg');
    svg.textContent = '';

    const data = dailyTrend || [];
    if (data.length === 0) return;

    const maxAmt = Math.max(1, Math.max.apply(null, data.map(function (d) { return d.total; })));
    const width = 600;
    const height = 120;
    const padX = 12;
    const padY = 14;

    const points = data.map(function (d, idx) {
      const x = data.length === 1 ? width / 2 : padX + (idx / (data.length - 1)) * (width - padX * 2);
      const y = height - padY - ((d.total / maxAmt) * (height - padY * 2));
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');

    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    poly.setAttribute('fill', 'none');
    poly.setAttribute('stroke', '#4F46E5');
    poly.setAttribute('stroke-width', '3');
    poly.setAttribute('stroke-linecap', 'round');
    poly.setAttribute('stroke-linejoin', 'round');
    poly.setAttribute('points', points);
    svg.appendChild(poly);
  }

  function loadReport() {
    try {
      const r = Store.getReport(activeMonth);
      lastReport = r;

      const deltaBadge = document.getElementById('mom-badge');
      deltaBadge.textContent = r.prev_spent > 0
        ? 'MoM: ' + (r.mom_delta_pct > 0 ? '+' : '') + r.mom_delta_pct + '%'
        : r.month_label;

      if (r.top_category) {
        document.getElementById('insight-top-cat').textContent = r.top_category.name;
        document.getElementById('insight-top-cat-sub').textContent =
          UI.formatCurrency(r.top_category.total) + ' (' + r.top_category.percentage + '% of total)';
      } else {
        document.getElementById('insight-top-cat').textContent = 'No Data';
        document.getElementById('insight-top-cat-sub').textContent = 'Log expenses to view insights';
      }

      if (r.highest_day) {
        document.getElementById('insight-high-day').textContent = UI.formatDateFull(r.highest_day.date);
        document.getElementById('insight-high-day-sub').textContent =
          UI.formatCurrency(r.highest_day.total) + (r.highest_day.top_title ? ' (' + r.highest_day.top_title + ')' : '');
      } else {
        document.getElementById('insight-high-day').textContent = '—';
        document.getElementById('insight-high-day-sub').textContent = 'No spending days yet';
      }

      document.getElementById('insight-savings-rate').textContent = r.savings_rate_pct + '%';
      document.getElementById('insight-savings-sub').textContent =
        UI.formatCurrency(r.savings_amount) + ' vs ' + UI.formatCurrency(r.global_limit) + ' cap';

      document.getElementById('report-cat-sub').textContent = r.month_label + ' spending distribution';
      document.getElementById('daily-trend-title').textContent = 'Daily Spending Trend (' + r.month_label + ')';

      renderCategoryBars(r.category_breakdown);
      renderPaymentSplit(r.payment_modes);
      renderDailyTrend(r.daily_trend, r.daily_average);
    } catch (err) {
      UI.showConnectionBanner(err.message);
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    const user = UI.requireAuthAndInit();
    if (!user) return;

    UI.populateMonthSelect(document.getElementById('month-select'), function (newMonth) {
      activeMonth = newMonth;
      loadReport();
    });

    document.getElementById('prepare-report-btn').addEventListener('click', function () {
      if (!lastReport) return;
      UI.downloadFile(
        'spendtrack-report-' + activeMonth + '.json',
        JSON.stringify(lastReport, null, 2),
        'application/json;charset=utf-8'
      );
      document.getElementById('report-banner-text').textContent =
        lastReport.month_label + ' Monthly Summary downloaded as JSON.';
      document.getElementById('report-banner').hidden = false;
    });

    document.getElementById('close-report-banner').addEventListener('click', function () {
      document.getElementById('report-banner').hidden = true;
    });

    loadReport();
  });
})();
