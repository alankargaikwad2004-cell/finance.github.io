(function () {
  'use strict';

  const UI = window.SpendTrackUI;
  const Store = window.SpendTrackStore;

  function renderAuditLogs(logs) {
    const list = document.getElementById('audit-logs-list');
    if (!list) return;
    list.textContent = '';
    if (!logs || logs.length === 0) {
      list.appendChild(UI.el('li', 'py-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant', 'No recent security events.'));
      return;
    }
    logs.forEach(function (item) {
      const li = UI.el('li', 'py-gutter-xs flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-xs font-body text-body-sm');
      li.appendChild(UI.el('span', 'font-label text-light-on-surface dark:text-dark-on-surface', item.event_type + (item.details ? ' — ' + item.details : '')));
      li.appendChild(UI.el('span', 'font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant', item.created_at));
      list.appendChild(li);
    });
  }

  function loadSettings() {
    try {
      const data = Store.getSettings();
      const p = data.profile;
      if (!p) return;

      UI.renderUserBadge(p);
      document.getElementById('s-name').value = p.full_name || '';
      document.getElementById('s-email').value = p.email || '';
      document.getElementById('s-currency').value = p.currency || 'INR';
      document.getElementById('s-start').value = String(p.month_start_day || 1);
      document.getElementById('settings-reminders-switch').checked = Boolean(Number(p.bill_reminders));

      UI.applyTheme(p.theme_preference === 'dark');
      renderAuditLogs(data.audit_logs);
    } catch (err) {
      UI.showConnectionBanner(err.message);
    }
  }

  function savePreferences(customMsg) {
    const res = Store.updateSettings({
      full_name: document.getElementById('s-name').value.trim(),
      email: document.getElementById('s-email').value.trim(),
      currency: document.getElementById('s-currency').value,
      month_start_day: Number(document.getElementById('s-start').value),
      bill_reminders: document.getElementById('settings-reminders-switch').checked,
      theme_preference: document.getElementById('settings-dark-switch').checked ? 'dark' : 'light',
    });
    if (res && res.profile) {
      UI.renderUserBadge(res.profile);
    }
    UI.showNotice('settings-toast', customMsg || 'Profile and preferences saved.');
  }

  document.addEventListener('DOMContentLoaded', function () {
    const user = UI.requireAuthAndInit();
    if (!user) return;

    const darkSwitch = document.getElementById('settings-dark-switch');
    darkSwitch.addEventListener('change', function () {
      UI.applyTheme(darkSwitch.checked);
      try {
        savePreferences('Appearance updated.');
      } catch (err) {
        UI.showConnectionBanner(err.message);
      }
    });

    document.getElementById('settings-reminders-switch').addEventListener('change', function () {
      try {
        savePreferences('Notification preference saved.');
      } catch (err) {
        UI.showConnectionBanner(err.message);
      }
    });

    document.getElementById('profile-form').addEventListener('submit', function (e) {
      e.preventDefault();
      try {
        savePreferences('Profile details saved.');
      } catch (err) {
        UI.showNotice('settings-toast', err.message, true);
      }
    });

    document.getElementById('password-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const curPw = document.getElementById('pw-current').value;
      const newPw = document.getElementById('pw-new').value;
      const confPw = document.getElementById('pw-confirm').value;

      if (newPw !== confPw) {
        UI.showNotice('settings-toast', 'New passwords do not match.', true);
        return;
      }

      try {
        Store.changePassword({
          current_password: curPw,
          new_password: newPw,
        });
        e.target.reset();
        UI.showNotice('settings-toast', 'Password changed securely.');
        loadSettings();
      } catch (err) {
        UI.showNotice('settings-toast', err.message, true);
      }
    });

    document.getElementById('export-json-btn').addEventListener('click', function () {
      try {
        const snapshot = Store.exportAll();
        UI.downloadFile(
          'spendtrack-backup-' + new Date().toISOString().slice(0, 10) + '.json',
          JSON.stringify(snapshot, null, 2),
          'application/json;charset=utf-8'
        );
        UI.showNotice('settings-toast', 'Full JSON backup downloaded.');
      } catch (err) {
        UI.showNotice('settings-toast', err.message, true);
      }
    });

    document.getElementById('clear-data-btn').addEventListener('click', function () {
      if (!window.confirm('Permanently delete all your expenses, recurring bills, categories, and budgets?')) return;
      try {
        Store.clearUserData();
        UI.showNotice('settings-toast', 'All financial records have been cleared.');
        loadSettings();
      } catch (err) {
        UI.showNotice('settings-toast', err.message, true);
      }
    });

    loadSettings();
  });
})();
