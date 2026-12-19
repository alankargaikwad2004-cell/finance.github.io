(function () {
  'use strict';

  const UI = window.SpendTrackUI;
  const Store = window.SpendTrackStore;

  let activeMonth = UI.getActiveMonth();
  let page = 1;
  const perPage = 6;
  let totalItems = 0;
  let currentItems = [];

  function loadCategories() {
    const data = Store.getCategories(activeMonth);
    const cats = data.items || [];

    const filterCat = document.getElementById('filter-category');
    const modalCat = document.getElementById('f-cat');
    const currentFilter = filterCat.value;

    filterCat.textContent = '';
    const allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = 'All Categories';
    filterCat.appendChild(allOpt);

    modalCat.textContent = '';
    const uncatModalOpt = document.createElement('option');
    uncatModalOpt.value = '';
    uncatModalOpt.textContent = cats.length ? 'Select category (or Uncategorized)' : 'Uncategorized';
    modalCat.appendChild(uncatModalOpt);

    cats.forEach(function (c) {
      const opt1 = document.createElement('option');
      opt1.value = String(c.id);
      opt1.textContent = c.name;
      filterCat.appendChild(opt1);

      const opt2 = document.createElement('option');
      opt2.value = String(c.id);
      opt2.textContent = c.name;
      modalCat.appendChild(opt2);
    });

    if (currentFilter && currentFilter !== 'all') {
      filterCat.value = currentFilter;
    }
  }

  function buildFilterObj(exportAll) {
    return {
      month: activeMonth,
      search: document.getElementById('filter-search').value.trim(),
      category_id: document.getElementById('filter-category').value || 'all',
      mode: document.getElementById('filter-mode').value || 'all',
      page: page,
      per_page: perPage,
      exportAll: Boolean(exportAll),
    };
  }

  function renderTable() {
    const tbody = document.getElementById('ledger-body');
    tbody.textContent = '';

    if (currentItems.length === 0) {
      const tr = document.createElement('tr');
      const td = UI.el('td', 'px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant', 'No matching expenses found.');
      td.colSpan = 6;
      tr.appendChild(td);
      tbody.appendChild(tr);
      document.getElementById('ledger-count').textContent = 'No matching expenses';
      return;
    }

    const startIdx = (page - 1) * perPage;
    currentItems.forEach(function (item) {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors';

      const tdTitle = UI.el('td', 'px-gutter-sm sm:px-gutter-md py-gutter-sm min-w-[160px]');
      const titleWrap = UI.el('div', 'flex items-center gap-gutter-sm');
      titleWrap.appendChild(UI.iconEl(item.icon, 'text-title-md text-light-primary dark:text-dark-primary shrink-0'));
      titleWrap.appendChild(UI.el('span', 'font-label text-label-lg text-light-on-surface dark:text-dark-on-surface', item.title));
      tdTitle.appendChild(titleWrap);

      const tdCat = UI.el('td', 'px-gutter-sm sm:px-gutter-md py-gutter-sm whitespace-nowrap');
      const catWrap = UI.el('div', 'flex items-center gap-gutter-xs');
      catWrap.appendChild(UI.el('span', 'px-gutter-sm py-gutter-xs rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm', item.category_name));
      catWrap.appendChild(UI.el('span', 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant', '#' + (item.tag || 'general')));
      tdCat.appendChild(catWrap);

      const tdMode = UI.el('td', 'px-gutter-sm sm:px-gutter-md py-gutter-sm whitespace-nowrap');
      tdMode.appendChild(UI.el('span', 'px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm', item.payment_mode));

      const tdDate = UI.el('td', 'px-gutter-sm sm:px-gutter-md py-gutter-sm whitespace-nowrap');
      tdDate.appendChild(UI.el('span', 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums', UI.formatDateFull(item.expense_date)));

      const tdAmt = UI.el('td', 'px-gutter-sm sm:px-gutter-md py-gutter-sm text-right whitespace-nowrap');
      tdAmt.appendChild(UI.el('span', 'font-label text-label-lg text-light-on-surface dark:text-dark-on-surface tabular-nums', UI.formatCurrency(item.amount)));

      const tdActions = UI.el('td', 'px-gutter-sm sm:px-gutter-md py-gutter-sm text-right whitespace-nowrap');
      const actWrap = UI.el('div', 'inline-flex items-center gap-gutter-xs');

      const editBtn = UI.el('button', 'p-gutter-xs rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant');
      editBtn.type = 'button';
      editBtn.setAttribute('aria-label', 'Edit expense');
      editBtn.appendChild(UI.iconEl('edit'));
      editBtn.addEventListener('click', function () { openEditModal(item); });

      const delBtn = UI.el('button', 'p-gutter-xs rounded hover:bg-light-error-container dark:hover:bg-dark-error-container text-light-error dark:text-dark-error');
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', 'Delete expense');
      delBtn.appendChild(UI.iconEl('delete'));
      delBtn.addEventListener('click', function () {
        if (!window.confirm('Delete "' + item.title + '"?')) return;
        try {
          Store.deleteExpense(item.id);
          if (currentItems.length === 1 && page > 1) page--;
          loadExpenses();
        } catch (err) {
          UI.showConnectionBanner(err.message);
        }
      });

      actWrap.appendChild(editBtn);
      actWrap.appendChild(delBtn);
      tdActions.appendChild(actWrap);

      tr.appendChild(tdTitle);
      tr.appendChild(tdCat);
      tr.appendChild(tdMode);
      tr.appendChild(tdDate);
      tr.appendChild(tdAmt);
      tr.appendChild(tdActions);
      tbody.appendChild(tr);
    });

    const endIdx = Math.min(startIdx + currentItems.length, totalItems);
    document.getElementById('ledger-count').textContent = 'Showing ' + (startIdx + 1) + '–' + endIdx + ' of ' + totalItems + ' expenses';
  }

  function loadExpenses() {
    try {
      const data = Store.getExpenses(buildFilterObj(false));
      currentItems = data.items || [];
      totalItems = Number(data.total || 0);
      renderTable();
    } catch (err) {
      UI.showConnectionBanner(err.message);
    }
  }

  function openEditModal(item) {
    document.getElementById('edit-id').value = String(item.id);
    document.getElementById('expense-modal-title').textContent = 'Edit Expense';
    document.getElementById('f-amount').value = item.amount;
    document.getElementById('f-title').value = item.title;
    document.getElementById('f-cat').value = item.category_id ? String(item.category_id) : '';
    document.getElementById('f-mode').value = item.payment_mode;
    document.getElementById('f-date').value = item.expense_date;
    document.getElementById('f-notes').value = item.tag || '';
    document.getElementById('expense-modal').showModal();
  }

  document.addEventListener('DOMContentLoaded', function () {
    const user = UI.requireAuthAndInit();
    if (!user) return;

    UI.populateMonthSelect(document.getElementById('month-select'), function (newMonth) {
      activeMonth = newMonth;
      page = 1;
      loadExpenses();
    });

    ['filter-search', 'filter-category', 'filter-mode'].forEach(function (id) {
      const ev = id === 'filter-search' ? 'input' : 'change';
      document.getElementById(id).addEventListener(ev, function () {
        page = 1;
        loadExpenses();
      });
    });

    document.getElementById('prev-page-btn').addEventListener('click', function () {
      if (page > 1) { page--; loadExpenses(); }
    });
    document.getElementById('next-page-btn').addEventListener('click', function () {
      if (page * perPage < totalItems) { page++; loadExpenses(); }
    });

    const modal = document.getElementById('expense-modal');
    document.getElementById('open-add-expense-btn').addEventListener('click', function () {
      document.getElementById('edit-id').value = '';
      document.getElementById('expense-modal-title').textContent = 'Add Expense';
      document.getElementById('expense-form').reset();
      document.getElementById('f-date').value = new Date().toISOString().slice(0, 10);
      modal.showModal();
    });
    document.getElementById('close-modal-btn').addEventListener('click', function () { modal.close(); });
    document.getElementById('cancel-modal-btn').addEventListener('click', function () { modal.close(); });

    document.getElementById('expense-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const editId = document.getElementById('edit-id').value;
      const payload = {
        title: document.getElementById('f-title').value.trim(),
        amount: Number(document.getElementById('f-amount').value),
        category_id: Number(document.getElementById('f-cat').value) || null,
        payment_mode: document.getElementById('f-mode').value,
        expense_date: document.getElementById('f-date').value,
        tag: document.getElementById('f-notes').value.trim() || 'general',
      };
      try {
        if (editId) {
          payload.id = Number(editId);
          Store.updateExpense(payload);
        } else {
          Store.createExpense(payload);
        }
        modal.close();
        loadExpenses();
      } catch (err) {
        UI.showConnectionBanner(err.message);
      }
    });

    document.getElementById('export-csv-btn').addEventListener('click', function () {
      try {
        const data = Store.getExpenses(buildFilterObj(true));
        const rows = data.items || [];
        const lines = [['Title', 'Category', 'Tag', 'Payment Mode', 'Date', 'Amount'].map(UI.escapeCsvCell).join(',')];
        rows.forEach(function (r) {
          lines.push([r.title, r.category_name, r.tag, r.payment_mode, r.expense_date, r.amount].map(UI.escapeCsvCell).join(','));
        });
        UI.downloadFile('spendtrack-expenses-' + activeMonth + '.csv', lines.join('\n'), 'text/csv;charset=utf-8');
        document.getElementById('csv-notice-text').textContent = 'Downloaded CSV ledger for ' + activeMonth + ' (' + rows.length + ' entries).';
        document.getElementById('csv-notice').hidden = false;
      } catch (err) {
        UI.showConnectionBanner(err.message);
      }
    });

    document.getElementById('dismiss-csv').addEventListener('click', function () {
      document.getElementById('csv-notice').hidden = true;
    });

    loadCategories();
    loadExpenses();
  });
})();
