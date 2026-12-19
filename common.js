(function (global) {
  'use strict';

  const ALLOWED_ICONS = new Set([
    'restaurant', 'directions_subway', 'laptop_mac', 'lunch_dining',
    'medication', 'music_note', 'local_taxi', 'home', 'receipt',
    'shopping_bag', 'school', 'autorenew', 'fitness_center',
    'category', 'bolt', 'wifi', 'payments', 'savings', 'movie',
    'flight', 'local_cafe', 'subscriptions', 'work'
  ]);

  const state = {
    user: {
      full_name: 'User',
      email: '',
      plan_name: 'Personal Plan',
      currency: 'INR',
      month_start_day: 1,
      bill_reminders: 1,
      theme_preference: 'light',
    },
    activeMonth: '',
  };

  function getCurrentMonthStr() {
    const now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  }

  function getActiveMonth() {
    if (state.activeMonth) return state.activeMonth;
    const params = new URLSearchParams(window.location.search);
    const qp = params.get('month');
    if (qp && /^\d{4}-(0[1-9]|1[0-2])$/.test(qp)) {
      state.activeMonth = qp;
      return qp;
    }
    try {
      const saved = sessionStorage.getItem('spendtrack-active-month');
      if (saved && /^\d{4}-(0[1-9]|1[0-2])$/.test(saved)) {
        state.activeMonth = saved;
        return saved;
      }
    } catch (e) {}
    state.activeMonth = getCurrentMonthStr();
    return state.activeMonth;
  }

  function setActiveMonth(ym) {
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) {
      state.activeMonth = ym;
      try { sessionStorage.setItem('spendtrack-active-month', ym); } catch (e) {}
    }
  }

  function populateMonthSelect(selectEl, onChange) {
    if (!selectEl) return;
    const active = getActiveMonth();
    const now = new Date();
    const options = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const val = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      const label = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      options.push({ val: val, label: label });
    }
    if (!options.some(function (o) { return o.val === active; })) {
      options.unshift({ val: active, label: active });
    }
    selectEl.textContent = '';
    options.forEach(function (o) {
      const opt = document.createElement('option');
      opt.value = o.val;
      opt.textContent = o.label;
      if (o.val === active) opt.selected = true;
      selectEl.appendChild(opt);
    });
    selectEl.addEventListener('change', function () {
      setActiveMonth(selectEl.value);
      if (typeof onChange === 'function') onChange(selectEl.value);
    });
  }

  function applyTheme(isDark) {
    document.documentElement.classList.toggle('dark', isDark);
    const themeIcon = document.getElementById('theme-icon');
    if (themeIcon) themeIcon.textContent = isDark ? 'light_mode' : 'dark_mode';
    const darkSwitch = document.getElementById('settings-dark-switch');
    if (darkSwitch) darkSwitch.checked = isDark;
    try { localStorage.setItem('spendtrack-theme', isDark ? 'dark' : 'light'); } catch (e) {}
  }

  function initThemeAndSidebar() {
    try {
      if (localStorage.getItem('spendtrack-theme') === 'dark') applyTheme(true);
    } catch (e) {}

    const themeBtn = document.getElementById('theme-toggle-btn');
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        applyTheme(!document.documentElement.classList.contains('dark'));
      });
    }

    const sidebar = document.getElementById('app-sidebar');
    const collapseBtn = document.getElementById('sidebar-collapse-btn');
    if (sidebar && collapseBtn) {
      collapseBtn.addEventListener('click', function () {
        const collapsed = sidebar.classList.toggle('w-[72px]');
        sidebar.classList.toggle('w-60', !collapsed);
        document.querySelectorAll('.sidebar-label').forEach(function (el) {
          el.classList.toggle('hidden', collapsed);
        });
      });
    }
  }

  function getInitials(name) {
    const parts = String(name || 'U').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function renderUserBadge(user) {
    if (!user) return;
    state.user = Object.assign(state.user, user);
    const initialsEl = document.getElementById('sidebar-user-initials');
    const nameEl = document.getElementById('sidebar-user-name');
    const planEl = document.getElementById('sidebar-user-plan');
    if (initialsEl) initialsEl.textContent = getInitials(user.full_name);
    if (nameEl) nameEl.textContent = user.full_name || 'Account';
    if (planEl) planEl.textContent = user.plan_name || 'Personal Plan';
  }

  function wireLogoutButtons() {
    document.querySelectorAll('[data-logout-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        global.SpendTrackStore.logout();
        window.location.replace('login.html');
      });
    });
  }

  function showConnectionBanner(message) {
    const main = document.querySelector('main');
    if (!main) return;
    let banner = document.getElementById('app-connection-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'app-connection-banner';
      banner.className = 'p-gutter-md rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm flex items-center justify-between gap-gutter-sm';
      main.insertBefore(banner, main.firstChild);
    }
    banner.textContent = message;
    banner.hidden = false;
  }

  function requireAuthAndInit() {
    initThemeAndSidebar();
    wireLogoutButtons();

    const session = global.SpendTrackStore.getSession();
    if (!session || !session.authenticated || !session.user) {
      window.location.replace('login.html');
      return null;
    }
    renderUserBadge(session.user);
    if (session.user.theme_preference === 'dark' && !localStorage.getItem('spendtrack-theme')) {
      applyTheme(true);
    }
    return session.user;
  }

  function formatCurrency(amount) {
    const num = Number(amount || 0);
    if (state.user.currency === 'USD') {
      return '$' + num.toLocaleString('en-US', { maximumFractionDigits: 2 });
    }
    return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }

  function formatDateShort(isoDate) {
    if (!isoDate) return '';
    const d = new Date(isoDate + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  }

  function formatDateFull(isoDate) {
    if (!isoDate) return '';
    const d = new Date(isoDate + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function sanitizeIcon(icon) {
    return ALLOWED_ICONS.has(icon) ? icon : 'receipt';
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function iconEl(iconName, extraClass) {
    const span = el('span', 'material-symbols-outlined ' + (extraClass || 'text-title-md'), sanitizeIcon(iconName));
    span.setAttribute('aria-hidden', 'true');
    return span;
  }

  function escapeCsvCell(value) {
    let str = String(value === null || value === undefined ? '' : value);
    if (/^[=+\-@\t\r]/.test(str)) str = "'" + str;
    return '"' + str.replace(/"/g, '""') + '"';
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function showNotice(elementId, message, isError) {
    const box = document.getElementById(elementId);
    if (!box) return;
    box.textContent = message;
    box.hidden = false;
    box.className = isError
      ? 'p-gutter-sm rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm'
      : 'p-gutter-sm rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm';
  }

  global.SpendTrackUI = {
    state: state,
    getActiveMonth: getActiveMonth,
    setActiveMonth: setActiveMonth,
    populateMonthSelect: populateMonthSelect,
    applyTheme: applyTheme,
    initThemeAndSidebar: initThemeAndSidebar,
    renderUserBadge: renderUserBadge,
    requireAuthAndInit: requireAuthAndInit,
    formatCurrency: formatCurrency,
    formatDateShort: formatDateShort,
    formatDateFull: formatDateFull,
    sanitizeIcon: sanitizeIcon,
    el: el,
    iconEl: iconEl,
    escapeCsvCell: escapeCsvCell,
    downloadFile: downloadFile,
    showNotice: showNotice,
    showConnectionBanner: showConnectionBanner,
  };
})(window);
