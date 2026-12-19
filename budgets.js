(function () {
  'use strict';

  const UI = window.SpendTrackUI;
  const Store = window.SpendTrackStore;

  let activeMonth = UI.getActiveMonth();

  function loadBudgetsAndCategories() {
    try {
      const budgetData = Store.getBudget(activeMonth);
      const catData = Store.getCategories(activeMonth);

      document.getElementById('global-budget-display').textContent = UI.formatCurrency(budgetData.global_limit);
      document.getElementById('global-input').value = budgetData.global_limit;
      document.getElementById('global-budget-summary').textContent =
        UI.formatCurrency(budgetData.total_spent) + ' spent so far · ' +
        UI.formatCurrency(budgetData.remaining) + ' remaining across ' +
        budgetData.category_count + ' categories';

      renderCategories(catData.items || []);
    } catch (err) {
      UI.showConnectionBanner(err.message);
    }
  }

  function renderCategories(categories) {
    const grid = document.getElementById('categories-grid');
    grid.textContent = '';

    if (categories.length === 0) {
      grid.appendChild(UI.el('p', 'col-span-full p-gutter-lg rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant', 'No categories yet. Click "Create Category" to add one.'));
      return;
    }

    categories.forEach(function (c) {
      const limit = Math.max(1, Number(c.monthly_limit || 1));
      const spent = Number(c.spent || 0);
      const pct = Math.min(100, Math.round((spent / limit) * 100));
      const rem = limit - spent;

      let barColor = 'bg-emerald-green';
      let statusText = 'On Track';
      let statusCls = 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container';
      if (pct >= 95) {
        barColor = 'bg-coral-red';
        statusText = 'Near Limit';
        statusCls = 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container';
      } else if (pct >= 75) {
        barColor = 'bg-amber';
        statusText = 'Watch';
        statusCls = 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container';
      }

      const card = UI.el('article', 'h-full p-gutter-lg rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-gutter-md');

      const header = UI.el('header', 'flex items-start justify-between gap-gutter-sm');
      const left = UI.el('div', 'flex items-center gap-gutter-sm min-w-0');
      left.appendChild(UI.iconEl(c.icon, 'text-title-md text-light-primary dark:text-dark-primary shrink-0'));
      const titleWrap = UI.el('div', 'min-w-0');
      titleWrap.appendChild(UI.el('h2', 'font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate', c.name));
      titleWrap.appendChild(UI.el('p', 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums', c.budget_type + ' · Limit ' + UI.formatCurrency(limit)));
      left.appendChild(titleWrap);

      header.appendChild(left);
      header.appendChild(UI.el('span', 'px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm shrink-0 ' + statusCls, statusText));

      const progressSection = UI.el('div', 'flex flex-col gap-gutter-xs');
      const track = UI.el('div', 'w-full h-2.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container overflow-hidden');
      const fill = UI.el('div', 'h-full rounded-full ' + barColor);
      fill.style.width = pct + '%';
      track.appendChild(fill);

      const meta = UI.el('div', 'flex items-center justify-between font-body text-body-sm tabular-nums');
      meta.appendChild(UI.el('span', 'text-light-on-surface dark:text-dark-on-surface', 'Spent: ' + UI.formatCurrency(spent)));
      meta.appendChild(UI.el('span', 'text-light-on-surface-variant dark:text-dark-on-surface-variant', UI.formatCurrency(rem) + ' left'));

      progressSection.appendChild(track);
      progressSection.appendChild(meta);

      const footer = UI.el('footer', 'pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-end gap-gutter-xs');
      const editBtn = UI.el('button', 'px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container', 'Edit');
      editBtn.type = 'button';
      editBtn.addEventListener('click', function () {
        document.getElementById('c-id').value = String(c.id);
        document.getElementById('cat-modal-title').textContent = 'Edit Category';
        document.getElementById('c-submit-btn').textContent = 'Save Category';
        document.getElementById('c-name').value = c.name;
        document.getElementById('c-type').value = c.budget_type;
        document.getElementById('c-limit').value = c.monthly_limit;
        document.getElementById('cat-modal').showModal();
      });

      const delBtn = UI.el('button', 'p-gutter-xs rounded hover:bg-light-error-container dark:hover:bg-dark-error-container text-light-error dark:text-dark-error');
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', 'Delete category');
      delBtn.appendChild(UI.iconEl('delete'));
      delBtn.addEventListener('click', function () {
        if (!window.confirm('Delete category "' + c.name + '"? Existing expenses will remain uncategorized.')) return;
        try {
          Store.deleteCategory(c.id);
          loadBudgetsAndCategories();
        } catch (err) {
          UI.showConnectionBanner(err.message);
        }
      });

      footer.appendChild(editBtn);
      footer.appendChild(delBtn);

      card.appendChild(header);
      card.appendChild(progressSection);
      card.appendChild(footer);
      grid.appendChild(card);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    const user = UI.requireAuthAndInit();
    if (!user) return;

    UI.populateMonthSelect(document.getElementById('month-select'), function (newMonth) {
      activeMonth = newMonth;
      loadBudgetsAndCategories();
    });

    const editBtn = document.getElementById('edit-global-btn');
    const editForm = document.getElementById('global-edit-form');
    editBtn.addEventListener('click', function () {
      editForm.hidden = !editForm.hidden;
    });
    editForm.addEventListener('submit', function (e) {
      e.preventDefault();
      try {
        Store.updateBudget({
          month: activeMonth,
          global_limit: Number(document.getElementById('global-input').value),
        });
        editForm.hidden = true;
        loadBudgetsAndCategories();
      } catch (err) {
        UI.showConnectionBanner(err.message);
      }
    });

    const modal = document.getElementById('cat-modal');
    document.getElementById('open-cat-modal-btn').addEventListener('click', function () {
      document.getElementById('c-id').value = '';
      document.getElementById('cat-modal-title').textContent = 'Create Category';
      document.getElementById('c-submit-btn').textContent = 'Create Category';
      document.getElementById('cat-form').reset();
      modal.showModal();
    });
    document.getElementById('close-cat-modal').addEventListener('click', function () { modal.close(); });
    document.getElementById('cancel-cat-modal').addEventListener('click', function () { modal.close(); });

    document.getElementById('cat-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const id = document.getElementById('c-id').value;
      const payload = {
        name: document.getElementById('c-name').value.trim(),
        budget_type: document.getElementById('c-type').value,
        monthly_limit: Number(document.getElementById('c-limit').value),
      };
      try {
        if (id) {
          payload.id = Number(id);
          Store.updateCategory(payload);
        } else {
          Store.createCategory(payload);
        }
        modal.close();
        e.target.reset();
        loadBudgetsAndCategories();
      } catch (err) {
        UI.showConnectionBanner(err.message);
      }
    });

    loadBudgetsAndCategories();
  });
})();
