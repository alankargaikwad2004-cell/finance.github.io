(function () {
  'use strict';

  const UI = window.SpendTrackUI;
  const Store = window.SpendTrackStore;

  let activeMonth = UI.getActiveMonth();

  function loadCategoriesForSelect() {
    const data = Store.getCategories(activeMonth);
    const sel = document.getElementById('b-cat');
    sel.textContent = '';
    const uncatOpt = document.createElement('option');
    uncatOpt.value = '';
    uncatOpt.textContent = (data.items && data.items.length) ? 'Select category (or Uncategorized)' : 'Uncategorized';
    sel.appendChild(uncatOpt);
    (data.items || []).forEach(function (c) {
      const opt = document.createElement('option');
      opt.value = String(c.id);
      opt.textContent = c.name;
      sel.appendChild(opt);
    });
  }

  function loadBills() {
    try {
      const data = Store.getBills(activeMonth);
      const sum = data.summary || { total: 0, paid: 0, pending: 0, overdue_count: 0 };

      document.getElementById('sum-total').textContent = UI.formatCurrency(sum.total);
      document.getElementById('sum-paid').textContent = UI.formatCurrency(sum.paid);
      document.getElementById('sum-pending').textContent = UI.formatCurrency(sum.pending);
      document.getElementById('sum-overdue').textContent = String(sum.overdue_count);

      const grid = document.getElementById('bills-grid');
      grid.textContent = '';

      const items = data.items || [];
      if (items.length === 0) {
        grid.appendChild(UI.el('p', 'col-span-full p-gutter-lg rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant', 'No recurring bills yet. Click "Add Bill" to track subscriptions or rent.'));
        return;
      }

      const badgeMap = {
        paid: { label: 'Paid', cls: 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container' },
        due: { label: 'Due Soon', cls: 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container' },
        overdue: { label: 'Overdue', cls: 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container' }
      };

      items.forEach(function (b) {
        const badge = badgeMap[b.status] || badgeMap.due;
        const card = UI.el('article', 'h-full p-gutter-lg rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-gutter-md');

        const header = UI.el('header', 'flex items-start justify-between gap-gutter-sm');
        const hLeft = UI.el('div', 'min-w-0');
        hLeft.appendChild(UI.el('h2', 'font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate', b.title));
        hLeft.appendChild(UI.el('p', 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant', b.category_name + ' · Due day ' + b.due_day));
        header.appendChild(hLeft);
        header.appendChild(UI.el('span', 'font-headline text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums shrink-0', UI.formatCurrency(b.amount)));

        const mid = UI.el('div', 'flex items-center justify-between gap-gutter-sm');
        mid.appendChild(UI.el('span', 'inline-flex items-center px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm ' + badge.cls, badge.label));
        mid.appendChild(UI.el('span', 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant', b.autopay ? 'Auto-pay On' : 'Manual UPI'));

        const footer = UI.el('footer', 'pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-sm');
        const delBtn = UI.el('button', 'p-gutter-xs rounded hover:bg-light-error-container dark:hover:bg-dark-error-container text-light-error dark:text-dark-error');
        delBtn.type = 'button';
        delBtn.setAttribute('aria-label', 'Delete bill');
        delBtn.appendChild(UI.iconEl('delete'));
        delBtn.addEventListener('click', function () {
          if (!window.confirm('Delete recurring bill "' + b.title + '"?')) return;
          try {
            Store.deleteBill(b.id);
            loadBills();
          } catch (err) {
            UI.showConnectionBanner(err.message);
          }
        });

        const toggleBtn = UI.el('button', 'px-gutter-sm py-gutter-xs rounded font-label text-label-sm transition-colors ' + (b.status === 'paid'
          ? 'border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
          : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'),
          b.status === 'paid' ? 'Mark Unpaid' : 'Mark as Paid');
        toggleBtn.type = 'button';
        toggleBtn.addEventListener('click', function () {
          try {
            Store.toggleBillPayment({
              id: b.id,
              month: activeMonth,
              status: b.status === 'paid' ? 'due' : 'paid',
            });
            loadBills();
          } catch (err) {
            UI.showConnectionBanner(err.message);
          }
        });

        footer.appendChild(delBtn);
        footer.appendChild(toggleBtn);

        card.appendChild(header);
        card.appendChild(mid);
        card.appendChild(footer);
        grid.appendChild(card);
      });
    } catch (err) {
      UI.showConnectionBanner(err.message);
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    const user = UI.requireAuthAndInit();
    if (!user) return;

    UI.populateMonthSelect(document.getElementById('month-select'), function (newMonth) {
      activeMonth = newMonth;
      loadBills();
    });

    const modal = document.getElementById('add-bill-modal');
    document.getElementById('open-add-bill-btn').addEventListener('click', function () { modal.showModal(); });
    document.getElementById('close-bill-modal').addEventListener('click', function () { modal.close(); });
    document.getElementById('cancel-bill-modal').addEventListener('click', function () { modal.close(); });

    document.getElementById('bill-form').addEventListener('submit', function (e) {
      e.preventDefault();
      try {
        Store.createBill({
          title: document.getElementById('b-title').value.trim(),
          amount: Number(document.getElementById('b-amount').value),
          due_day: Number(document.getElementById('b-day').value),
          category_id: Number(document.getElementById('b-cat').value) || null,
          autopay: document.getElementById('b-autopay').checked,
          remind_before_due: document.getElementById('b-remind').checked,
        });
        modal.close();
        e.target.reset();
        loadBills();
      } catch (err) {
        UI.showConnectionBanner(err.message);
      }
    });

    loadCategoriesForSelect();
    loadBills();
  });
})();
