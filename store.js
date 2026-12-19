(function (global) {
  'use strict';

  const DB_KEY = 'spendtrack_v1_db';
  const SESSION_KEY = 'spendtrack_v1_session';
  const DEFAULT_GLOBAL_BUDGET = 60000;
  const SESSION_IDLE_MS = 30 * 60 * 1000;
  const LOGIN_MAX_ATTEMPTS = 5;
  const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;

  const COLOR_PALETTE = ['#4F46E5', '#10B981', '#F59E0B', '#818CF8', '#EF4444', '#047857', '#B45309'];
  const ALLOWED_MODES = ['UPI', 'Card', 'Cash', 'Net Banking'];

  function emptyDb() {
    return {
      nextIds: { users: 1, categories: 1, expenses: 1, recurring_bills: 1, audit_logs: 1 },
      users: [],
      categories: [],
      monthly_budgets: [],
      expenses: [],
      recurring_bills: [],
      bill_payments: [],
      audit_logs: [],
      login_attempts: {},
    };
  }

  function loadDb() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (!raw) return emptyDb();
      const parsed = JSON.parse(raw);
      return Object.assign(emptyDb(), parsed || {});
    } catch (e) {
      return emptyDb();
    }
  }

  function saveDb(db) {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  }

  function nowIso() {
    return new Date().toISOString().replace('T', ' ').slice(0, 19);
  }

  function currentMonthStr() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function prevMonthStr(ym) {
    const parts = ym.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 2, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function monthLabel(ym) {
    const parts = ym.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, 1);
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }

  function daysInMonth(ym) {
    const parts = ym.split('-').map(Number);
    return new Date(parts[0], parts[1], 0).getDate();
  }

  // Pure-JS SHA-256 so password hashing works reliably on file:// and http://
  function sha256Hex(str) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const bytes = new TextEncoder().encode(str);
    const words = [];
    for (let i = 0; i < bytes.length; i++) {
      words[i >> 2] |= bytes[i] << (24 - (i % 4) * 8);
    }
    const bitLen = bytes.length * 8;
    words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
    words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;

    const k = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Array(64);

    for (let i = 0; i < words.length; i += 16) {
      for (let t = 0; t < 16; t++) w[t] = words[i + t] | 0;
      for (let t = 16; t < 64; t++) {
        const s0 = rightRotate(w[t - 15], 7) ^ rightRotate(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        const s1 = rightRotate(w[t - 2], 17) ^ rightRotate(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let t = 0; t < 64; t++) {
        const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
        const ch = (e & f) ^ ((~e) & g);
        const temp1 = (h + S1 + ch + k[t] + w[t]) | 0;
        const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }

    return [h0, h1, h2, h3, h4, h5, h6, h7]
      .map((n) => (n >>> 0).toString(16).padStart(8, '0'))
      .join('');
  }

  function randomHex(len) {
    const arr = new Uint8Array(len);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < len; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function stretchPassword(password, salt) {
    let acc = salt + ':' + password;
    for (let i = 0; i < 1500; i++) {
      acc = sha256Hex(acc + ':' + i);
    }
    return acc;
  }

  function constantTimeEquals(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  function validatePasswordStrength(password) {
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return 'Password must be between 8 and 128 characters.';
    }
    if (!/[A-Z]/.test(password)) return 'Password must include at least one uppercase letter.';
    if (!/[a-z]/.test(password)) return 'Password must include at least one lowercase letter.';
    if (!/[0-9]/.test(password)) return 'Password must include at least one number.';
    if (!/[^A-Za-z0-9]/.test(password)) return 'Password must include at least one special character.';
    return null;
  }

  function cleanText(val, maxLen) {
    return String(val === null || val === undefined ? '' : val)
      .replace(/[\x00-\x1F\x7F]/g, '')
      .trim()
      .slice(0, maxLen || 140);
  }

  function addAudit(db, userId, eventType, details) {
    db.audit_logs.unshift({
      id: db.nextIds.audit_logs++,
      user_id: userId,
      event_type: eventType,
      ip_address: 'local-browser',
      details: details || '',
      created_at: nowIso(),
    });
    if (db.audit_logs.length > 200) db.audit_logs.length = 200;
  }

  function publicUser(u) {
    if (!u) return null;
    return {
      id: u.id,
      full_name: u.full_name,
      email: u.email,
      plan_name: u.plan_name || 'Personal Plan',
      currency: u.currency || 'INR',
      month_start_day: u.month_start_day || 1,
      bill_reminders: u.bill_reminders !== undefined ? u.bill_reminders : 1,
      theme_preference: u.theme_preference || 'light',
    };
  }

  function getActiveSessionUser(db) {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const sess = JSON.parse(raw);
      if (!sess || !sess.user_id) return null;
      if (Date.now() - Number(sess.last_activity || 0) > SESSION_IDLE_MS) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      const user = db.users.find((u) => u.id === sess.user_id);
      if (!user) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      sess.last_activity = Date.now();
      localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
      return user;
    } catch (e) {
      return null;
    }
  }

  function requireUser(db) {
    const u = getActiveSessionUser(db);
    if (!u) throw new Error('Authentication required.');
    return u;
  }

  function setSession(userId) {
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      user_id: userId,
      token: randomHex(16),
      last_activity: Date.now(),
    }));
  }

  function getGlobalLimit(db, userId, month) {
    const row = db.monthly_budgets.find((b) => b.user_id === userId && b.budget_month === month);
    return row ? Number(row.global_limit) : DEFAULT_GLOBAL_BUDGET;
  }

  const Store = {
    getSession: function () {
      const db = loadDb();
      const user = getActiveSessionUser(db);
      return {
        authenticated: Boolean(user),
        user: publicUser(user),
      };
    },

    register: function (payload) {
      const db = loadDb();
      const fullName = cleanText(payload.full_name, 100);
      const email = cleanText(payload.email, 190).toLowerCase();
      const password = String(payload.password || '');

      if (fullName.length < 2) throw new Error('Full name must be at least 2 characters.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Please enter a valid email address.');
      const pwErr = validatePasswordStrength(password);
      if (pwErr) throw new Error(pwErr);

      if (db.users.some((u) => u.email === email)) {
        throw new Error('An account with this email already exists.');
      }

      const salt = randomHex(16);
      const hash = stretchPassword(password, salt);
      const user = {
        id: db.nextIds.users++,
        full_name: fullName,
        email: email,
        salt: salt,
        password_hash: hash,
        plan_name: 'Personal Plan',
        currency: 'INR',
        month_start_day: 1,
        bill_reminders: 1,
        theme_preference: 'light',
        created_at: nowIso(),
      };
      db.users.push(user);
      addAudit(db, user.id, 'REGISTER', 'Account created');
      saveDb(db);
      setSession(user.id);
      return { user: publicUser(user) };
    },

    login: function (payload) {
      const db = loadDb();
      const email = cleanText(payload.email, 190).toLowerCase();
      const password = String(payload.password || '');

      const now = Date.now();
      const attempts = (db.login_attempts[email] || []).filter((ts) => now - ts < LOGIN_LOCKOUT_MS);
      if (attempts.length >= LOGIN_MAX_ATTEMPTS) {
        throw new Error('Too many failed login attempts. Please wait 15 minutes before trying again.');
      }

      const user = db.users.find((u) => u.email === email);
      if (!user || !constantTimeEquals(stretchPassword(password, user.salt), user.password_hash)) {
        attempts.push(now);
        db.login_attempts[email] = attempts;
        addAudit(db, user ? user.id : null, 'LOGIN_FAILED', 'Invalid credentials for ' + email);
        saveDb(db);
        throw new Error('Invalid email or password.');
      }

      delete db.login_attempts[email];
      addAudit(db, user.id, 'LOGIN_SUCCESS', 'Authenticated');
      saveDb(db);
      setSession(user.id);
      return { user: publicUser(user) };
    },

    logout: function () {
      const db = loadDb();
      const user = getActiveSessionUser(db);
      if (user) {
        addAudit(db, user.id, 'LOGOUT', 'User signed out');
        saveDb(db);
      }
      localStorage.removeItem(SESSION_KEY);
    },

    changePassword: function (payload) {
      const db = loadDb();
      const user = requireUser(db);
      const cur = String(payload.current_password || '');
      const next = String(payload.new_password || '');

      const pwErr = validatePasswordStrength(next);
      if (pwErr) throw new Error(pwErr);

      if (!constantTimeEquals(stretchPassword(cur, user.salt), user.password_hash)) {
        addAudit(db, user.id, 'PASSWORD_CHANGE_FAILED', 'Wrong current password');
        saveDb(db);
        throw new Error('Current password is incorrect.');
      }

      user.salt = randomHex(16);
      user.password_hash = stretchPassword(next, user.salt);
      addAudit(db, user.id, 'PASSWORD_CHANGED', 'Password updated');
      saveDb(db);
      setSession(user.id);
    },

    getCategories: function (month) {
      const db = loadDb();
      const user = requireUser(db);
      const targetMonth = month || currentMonthStr();
      const cats = db.categories.filter((c) => c.user_id === user.id);
      const monthExps = db.expenses.filter((e) => e.user_id === user.id && e.expense_date.startsWith(targetMonth));

      const items = cats.map((c) => {
        const spent = monthExps
          .filter((e) => e.category_id === c.id)
          .reduce((sum, e) => sum + Number(e.amount), 0);
        return Object.assign({}, c, { spent: Math.round(spent * 100) / 100 });
      });
      return { month: targetMonth, items: items };
    },

    createCategory: function (payload) {
      const db = loadDb();
      const user = requireUser(db);
      const name = cleanText(payload.name, 80);
      const type = payload.budget_type === 'Fixed' ? 'Fixed' : 'Variable';
      const limit = Math.round(Number(payload.monthly_limit) * 100) / 100;

      if (name.length < 2) throw new Error('Category name must be at least 2 characters.');
      if (!Number.isFinite(limit) || limit < 1) throw new Error('Monthly limit must be a positive number.');
      if (db.categories.some((c) => c.user_id === user.id && c.name.toLowerCase() === name.toLowerCase())) {
        throw new Error('A category with this name already exists.');
      }

      const color = COLOR_PALETTE[db.categories.filter((c) => c.user_id === user.id).length % COLOR_PALETTE.length];
      const cat = {
        id: db.nextIds.categories++,
        user_id: user.id,
        name: name,
        budget_type: type,
        monthly_limit: limit,
        icon: payload.icon || 'category',
        color_hex: color,
      };
      db.categories.push(cat);
      saveDb(db);
      return cat;
    },

    updateCategory: function (payload) {
      const db = loadDb();
      const user = requireUser(db);
      const cat = db.categories.find((c) => c.id === Number(payload.id) && c.user_id === user.id);
      if (!cat) throw new Error('Category not found.');
      const name = cleanText(payload.name, 80);
      const limit = Math.round(Number(payload.monthly_limit) * 100) / 100;
      if (name.length < 2) throw new Error('Category name must be at least 2 characters.');
      if (!Number.isFinite(limit) || limit < 1) throw new Error('Monthly limit must be a positive number.');

      cat.name = name;
      cat.budget_type = payload.budget_type === 'Fixed' ? 'Fixed' : 'Variable';
      cat.monthly_limit = limit;
      saveDb(db);
      return cat;
    },

    deleteCategory: function (id) {
      const db = loadDb();
      const user = requireUser(db);
      const idx = db.categories.findIndex((c) => c.id === Number(id) && c.user_id === user.id);
      if (idx === -1) throw new Error('Category not found.');
      db.categories.splice(idx, 1);
      db.expenses.forEach((e) => { if (e.user_id === user.id && e.category_id === Number(id)) e.category_id = null; });
      db.recurring_bills.forEach((b) => { if (b.user_id === user.id && b.category_id === Number(id)) b.category_id = null; });
      saveDb(db);
    },

    getBudget: function (month) {
      const db = loadDb();
      const user = requireUser(db);
      const targetMonth = month || currentMonthStr();
      const globalLimit = getGlobalLimit(db, user.id, targetMonth);
      const totalSpent = db.expenses
        .filter((e) => e.user_id === user.id && e.expense_date.startsWith(targetMonth))
        .reduce((sum, e) => sum + Number(e.amount), 0);
      const catCount = db.categories.filter((c) => c.user_id === user.id).length;

      return {
        month: targetMonth,
        global_limit: globalLimit,
        total_spent: Math.round(totalSpent * 100) / 100,
        remaining: Math.round((globalLimit - totalSpent) * 100) / 100,
        category_count: catCount,
      };
    },

    updateBudget: function (payload) {
      const db = loadDb();
      const user = requireUser(db);
      const month = payload.month || currentMonthStr();
      const limit = Math.round(Number(payload.global_limit) * 100) / 100;
      if (!Number.isFinite(limit) || limit < 100) throw new Error('Monthly budget limit must be at least 100.');

      const existing = db.monthly_budgets.find((b) => b.user_id === user.id && b.budget_month === month);
      if (existing) existing.global_limit = limit;
      else db.monthly_budgets.push({ user_id: user.id, budget_month: month, global_limit: limit });
      saveDb(db);
      return { month: month, global_limit: limit };
    },

    getExpenses: function (query) {
      const db = loadDb();
      const user = requireUser(db);
      const q = cleanText(query.search, 80).toLowerCase();
      const catId = query.category_id && query.category_id !== 'all' ? Number(query.category_id) : 0;
      const mode = query.mode || 'all';
      const month = query.month || 'all';
      const page = Math.max(1, Number(query.page || 1));
      const perPage = Math.max(1, Number(query.per_page || 6));

      const catMap = new Map(db.categories.filter((c) => c.user_id === user.id).map((c) => [c.id, c.name]));

      let list = db.expenses
        .filter((e) => e.user_id === user.id)
        .filter((e) => month === 'all' || e.expense_date.startsWith(month))
        .filter((e) => !catId || e.category_id === catId)
        .filter((e) => mode === 'all' || e.payment_mode === mode)
        .filter((e) => !q || e.title.toLowerCase().includes(q) || (e.tag || '').toLowerCase().includes(q))
        .sort((a, b) => (b.expense_date.localeCompare(a.expense_date) || (b.id - a.id)))
        .map((e) => Object.assign({}, e, { category_name: catMap.get(e.category_id) || 'Uncategorized' }));

      const total = list.length;
      if (!query.exportAll) {
        const start = (page - 1) * perPage;
        list = list.slice(start, start + perPage);
      }

      return { items: list, total: total, page: page, per_page: perPage };
    },

    createExpense: function (payload) {
      const db = loadDb();
      const user = requireUser(db);
      const title = cleanText(payload.title, 140);
      const amount = Math.round(Number(payload.amount) * 100) / 100;
      const catId = payload.category_id ? Number(payload.category_id) : null;
      const mode = ALLOWED_MODES.includes(payload.payment_mode) ? payload.payment_mode : 'UPI';
      const tag = cleanText(payload.tag || 'general', 60) || 'general';
      const edate = cleanText(payload.expense_date || new Date().toISOString().slice(0, 10), 10);

      if (!title) throw new Error('Expense title is required.');
      if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount must be a positive number.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(edate)) throw new Error('Invalid expense date.');

      let icon = 'receipt';
      if (catId !== null) {
        const cat = db.categories.find((c) => c.id === catId && c.user_id === user.id);
        if (!cat) throw new Error('Selected category does not exist.');
        icon = cat.icon || 'receipt';
      }

      const exp = {
        id: db.nextIds.expenses++,
        user_id: user.id,
        category_id: catId,
        title: title,
        amount: amount,
        payment_mode: mode,
        tag: tag,
        notes: '',
        expense_date: edate,
        icon: icon,
        created_at: nowIso(),
      };
      db.expenses.push(exp);
      saveDb(db);
      return exp;
    },

    updateExpense: function (payload) {
      const db = loadDb();
      const user = requireUser(db);
      const exp = db.expenses.find((e) => e.id === Number(payload.id) && e.user_id === user.id);
      if (!exp) throw new Error('Expense not found.');

      const title = cleanText(payload.title, 140);
      const amount = Math.round(Number(payload.amount) * 100) / 100;
      const catId = payload.category_id ? Number(payload.category_id) : null;
      const mode = ALLOWED_MODES.includes(payload.payment_mode) ? payload.payment_mode : 'UPI';
      const tag = cleanText(payload.tag || 'general', 60) || 'general';
      const edate = cleanText(payload.expense_date, 10);

      if (!title) throw new Error('Expense title is required.');
      if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount must be a positive number.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(edate)) throw new Error('Invalid expense date.');

      exp.title = title;
      exp.amount = amount;
      exp.category_id = catId;
      exp.payment_mode = mode;
      exp.tag = tag;
      exp.expense_date = edate;
      saveDb(db);
      return exp;
    },

    deleteExpense: function (id) {
      const db = loadDb();
      const user = requireUser(db);
      const idx = db.expenses.findIndex((e) => e.id === Number(id) && e.user_id === user.id);
      if (idx === -1) throw new Error('Expense not found.');
      db.expenses.splice(idx, 1);
      saveDb(db);
    },

    getBills: function (month) {
      const db = loadDb();
      const user = requireUser(db);
      const targetMonth = month || currentMonthStr();
      const curMonth = currentMonthStr();
      const curDay = new Date().getDate();
      const catMap = new Map(db.categories.filter((c) => c.user_id === user.id).map((c) => [c.id, c.name]));

      let total = 0, paid = 0, pending = 0, overdueCount = 0;
      const items = db.recurring_bills
        .filter((b) => b.user_id === user.id && b.is_active)
        .sort((a, b) => a.due_day - b.due_day)
        .map((b) => {
          const pay = db.bill_payments.find((p) => p.bill_id === b.id && p.user_id === user.id && p.billing_month === targetMonth);
          let status = pay ? pay.status : 'due';
          if (status !== 'paid') {
            if (targetMonth < curMonth || (targetMonth === curMonth && b.due_day < curDay)) status = 'overdue';
            else status = 'due';
          }
          const amt = Number(b.amount);
          total += amt;
          if (status === 'paid') paid += amt;
          else {
            pending += amt;
            if (status === 'overdue') overdueCount++;
          }
          return {
            id: b.id,
            category_id: b.category_id,
            category_name: catMap.get(b.category_id) || 'Uncategorized',
            title: b.title,
            amount: amt,
            due_day: b.due_day,
            autopay: Boolean(b.autopay),
            remind_before_due: Boolean(b.remind_before_due),
            status: status,
          };
        });

      return {
        month: targetMonth,
        summary: {
          total: Math.round(total * 100) / 100,
          paid: Math.round(paid * 100) / 100,
          pending: Math.round(pending * 100) / 100,
          overdue_count: overdueCount,
        },
        items: items,
      };
    },

    createBill: function (payload) {
      const db = loadDb();
      const user = requireUser(db);
      const title = cleanText(payload.title, 140);
      const amount = Math.round(Number(payload.amount) * 100) / 100;
      const dueDay = Number(payload.due_day);
      const catId = payload.category_id ? Number(payload.category_id) : null;

      if (!title) throw new Error('Bill title is required.');
      if (!Number.isFinite(amount) || amount <= 0) throw new Error('Bill amount must be positive.');
      if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) throw new Error('Due day must be between 1 and 31.');

      const bill = {
        id: db.nextIds.recurring_bills++,
        user_id: user.id,
        category_id: catId,
        title: title,
        amount: amount,
        due_day: dueDay,
        autopay: Boolean(payload.autopay),
        remind_before_due: payload.remind_before_due !== false,
        is_active: true,
      };
      db.recurring_bills.push(bill);
      saveDb(db);
      return bill;
    },

    deleteBill: function (id) {
      const db = loadDb();
      const user = requireUser(db);
      const idx = db.recurring_bills.findIndex((b) => b.id === Number(id) && b.user_id === user.id);
      if (idx === -1) throw new Error('Recurring bill not found.');
      db.recurring_bills.splice(idx, 1);
      db.bill_payments = db.bill_payments.filter((p) => !(p.bill_id === Number(id) && p.user_id === user.id));
      saveDb(db);
    },

    toggleBillPayment: function (payload) {
      const db = loadDb();
      const user = requireUser(db);
      const billId = Number(payload.id);
      const month = payload.month || currentMonthStr();
      const status = payload.status === 'paid' ? 'paid' : 'due';

      const bill = db.recurring_bills.find((b) => b.id === billId && b.user_id === user.id);
      if (!bill) throw new Error('Recurring bill not found.');

      const existing = db.bill_payments.find((p) => p.bill_id === billId && p.user_id === user.id && p.billing_month === month);
      if (existing) {
        existing.status = status;
        existing.paid_at = status === 'paid' ? nowIso() : null;
      } else {
        db.bill_payments.push({
          bill_id: billId,
          user_id: user.id,
          billing_month: month,
          status: status,
          paid_at: status === 'paid' ? nowIso() : null,
        });
      }
      saveDb(db);
    },

    getDashboard: function (month) {
      const db = loadDb();
      const user = requireUser(db);
      const targetMonth = month || currentMonthStr();
      const pMonth = prevMonthStr(targetMonth);
      const globalLimit = getGlobalLimit(db, user.id, targetMonth);

      const userExps = db.expenses.filter((e) => e.user_id === user.id);
      const monthExps = userExps.filter((e) => e.expense_date.startsWith(targetMonth));
      const prevExps = userExps.filter((e) => e.expense_date.startsWith(pMonth));

      const totalSpent = Math.round(monthExps.reduce((s, e) => s + Number(e.amount), 0) * 100) / 100;
      const prevSpent = Math.round(prevExps.reduce((s, e) => s + Number(e.amount), 0) * 100) / 100;
      const remaining = Math.round((globalLimit - totalSpent) * 100) / 100;
      const momDelta = prevSpent > 0 ? Math.round(((totalSpent - prevSpent) / prevSpent) * 1000) / 10 : 0;

      const totalDays = daysInMonth(targetMonth);
      const curM = currentMonthStr();
      let daysLeft = 1;
      if (targetMonth === curM) daysLeft = Math.max(1, totalDays - new Date().getDate() + 1);
      else if (targetMonth > curM) daysLeft = totalDays;
      const dailySafe = remaining > 0 ? Math.round(remaining / daysLeft) : 0;

      const catMap = new Map(db.categories.filter((c) => c.user_id === user.id).map((c) => [c.id, c]));
      const catTotals = new Map();
      monthExps.forEach((e) => {
        const c = catMap.get(e.category_id);
        const key = c ? String(c.id) : '0';
        const cur = catTotals.get(key) || {
          id: c ? c.id : 0,
          name: c ? c.name : 'Uncategorized',
          color_hex: c ? c.color_hex : '#64748B',
          total: 0,
        };
        cur.total += Number(e.amount);
        catTotals.set(key, cur);
      });

      const categoryBreakdown = Array.from(catTotals.values())
        .filter((x) => x.total > 0)
        .sort((a, b) => b.total - a.total)
        .map((x) => ({
          id: x.id,
          name: x.name,
          color_hex: x.color_hex,
          total: Math.round(x.total * 100) / 100,
          percentage: totalSpent > 0 ? Math.round((x.total / totalSpent) * 100) : 0,
        }));

      // 6-month trend
      const [y, m] = targetMonth.split('-').map(Number);
      const trend = [];
      for (let i = -5; i <= 0; i++) {
        const d = new Date(y, m - 1 + i, 1);
        const ym = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
        const tot = userExps
          .filter((e) => e.expense_date.startsWith(ym))
          .reduce((s, e) => s + Number(e.amount), 0);
        trend.push({
          month: ym,
          label: d.toLocaleDateString('en-US', { month: 'short' }),
          full_label: d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          total: Math.round(tot * 100) / 100,
        });
      }

      const billsData = Store.getBills(targetMonth);
      const unpaidBills = billsData.items.filter((b) => b.status !== 'paid');
      const recentTransactions = monthExps
        .slice()
        .sort((a, b) => (b.expense_date.localeCompare(a.expense_date) || (b.id - a.id)))
        .slice(0, 6)
        .map((e) => ({
          id: e.id,
          title: e.title,
          amount: e.amount,
          payment_mode: e.payment_mode,
          tag: e.tag,
          expense_date: e.expense_date,
          icon: e.icon,
          category_name: catMap.get(e.category_id) ? catMap.get(e.category_id).name : 'Uncategorized',
        }));

      return {
        month: targetMonth,
        month_label: monthLabel(targetMonth),
        kpis: {
          total_spent: totalSpent,
          prev_spent: prevSpent,
          mom_delta_pct: momDelta,
          global_limit: globalLimit,
          remaining: remaining,
          daily_safe: dailySafe,
          days_left: daysLeft,
          upcoming_total: billsData.summary.pending,
          upcoming_count: unpaidBills.length,
        },
        category_breakdown: categoryBreakdown,
        trend: trend,
        upcoming_bills: unpaidBills.slice(0, 5),
        recent_transactions: recentTransactions,
      };
    },

    getReport: function (month) {
      const db = loadDb();
      const user = requireUser(db);
      const targetMonth = month || currentMonthStr();
      const dash = Store.getDashboard(targetMonth);
      const monthExps = db.expenses.filter((e) => e.user_id === user.id && e.expense_date.startsWith(targetMonth));

      const totalSpent = dash.kpis.total_spent;
      const globalLimit = dash.kpis.global_limit;
      const savingsAmt = Math.round((globalLimit - totalSpent) * 100) / 100;
      const savingsRate = globalLimit > 0 ? Math.round((savingsAmt / globalLimit) * 1000) / 10 : 0;

      // Highest expense day
      const dayTotals = new Map();
      monthExps.forEach((e) => {
        const cur = dayTotals.get(e.expense_date) || { date: e.expense_date, total: 0, maxAmt: -1, top_title: '' };
        const amt = Number(e.amount);
        cur.total += amt;
        if (amt > cur.maxAmt) {
          cur.maxAmt = amt;
          cur.top_title = e.title;
        }
        dayTotals.set(e.expense_date, cur);
      });
      const highestDay = Array.from(dayTotals.values()).sort((a, b) => b.total - a.total)[0] || null;

      const paymentModes = ALLOWED_MODES.map((mName) => {
        const tot = monthExps
          .filter((e) => e.payment_mode === mName)
          .reduce((s, e) => s + Number(e.amount), 0);
        return {
          mode: mName,
          total: Math.round(tot * 100) / 100,
          percentage: totalSpent > 0 ? Math.round((tot / totalSpent) * 100) : 0,
        };
      });

      const maxDay = targetMonth === currentMonthStr() ? new Date().getDate() : daysInMonth(targetMonth);
      const dailyTrend = [];
      for (let d = 1; d <= maxDay; d++) {
        const dateKey = targetMonth + '-' + String(d).padStart(2, '0');
        const info = dayTotals.get(dateKey);
        dailyTrend.push({ day: d, total: info ? Math.round(info.total * 100) / 100 : 0 });
      }
      const dailyAvg = maxDay > 0 ? Math.round(totalSpent / maxDay) : 0;

      return {
        month: targetMonth,
        month_label: dash.month_label,
        total_spent: totalSpent,
        prev_spent: dash.kpis.prev_spent,
        mom_delta_pct: dash.kpis.mom_delta_pct,
        global_limit: globalLimit,
        savings_amount: savingsAmt,
        savings_rate_pct: savingsRate,
        top_category: dash.category_breakdown[0] || null,
        highest_day: highestDay ? { date: highestDay.date, total: Math.round(highestDay.total * 100) / 100, top_title: highestDay.top_title } : null,
        category_breakdown: dash.category_breakdown,
        payment_modes: paymentModes,
        daily_trend: dailyTrend,
        daily_average: dailyAvg,
      };
    },

    getSettings: function () {
      const db = loadDb();
      const user = requireUser(db);
      const logs = db.audit_logs.filter((l) => l.user_id === user.id).slice(0, 8);
      return { profile: publicUser(user), audit_logs: logs };
    },

    updateSettings: function (payload) {
      const db = loadDb();
      const user = requireUser(db);
      const fullName = cleanText(payload.full_name, 100);
      const email = cleanText(payload.email, 190).toLowerCase();

      if (fullName.length < 2) throw new Error('Full name must be at least 2 characters.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Valid email address is required.');
      if (db.users.some((u) => u.email === email && u.id !== user.id)) {
        throw new Error('That email is already in use by another account.');
      }

      user.full_name = fullName;
      user.email = email;
      user.currency = payload.currency === 'USD' ? 'USD' : 'INR';
      user.month_start_day = [1, 5, 10, 15].includes(Number(payload.month_start_day)) ? Number(payload.month_start_day) : 1;
      user.bill_reminders = payload.bill_reminders ? 1 : 0;
      user.theme_preference = payload.theme_preference === 'dark' ? 'dark' : 'light';
      addAudit(db, user.id, 'PROFILE_UPDATED', 'Updated profile & preferences');
      saveDb(db);
      return { profile: publicUser(user) };
    },

    exportAll: function () {
      const db = loadDb();
      const user = requireUser(db);
      addAudit(db, user.id, 'DATA_EXPORT', 'Exported full JSON backup');
      saveDb(db);
      return {
        exported_at: nowIso(),
        profile: publicUser(user),
        categories: db.categories.filter((c) => c.user_id === user.id),
        monthly_budgets: db.monthly_budgets.filter((b) => b.user_id === user.id),
        expenses: db.expenses.filter((e) => e.user_id === user.id),
        recurring_bills: db.recurring_bills.filter((r) => r.user_id === user.id),
      };
    },

    clearUserData: function () {
      const db = loadDb();
      const user = requireUser(db);
      db.bill_payments = db.bill_payments.filter((p) => p.user_id !== user.id);
      db.recurring_bills = db.recurring_bills.filter((b) => b.user_id !== user.id);
      db.expenses = db.expenses.filter((e) => e.user_id !== user.id);
      db.categories = db.categories.filter((c) => c.user_id !== user.id);
      db.monthly_budgets = db.monthly_budgets.filter((m) => m.user_id !== user.id);
      addAudit(db, user.id, 'CLEAR_USER_DATA', 'Cleared all user financial records');
      saveDb(db);
    },
  };

  global.SpendTrackStore = Store;
})(window);
