(function () {
  'use strict';

  const UI = window.SpendTrackUI;
  const Store = window.SpendTrackStore;

  UI.initThemeAndSidebar();

  const tabLogin = document.getElementById('tab-login');
  const tabRegister = document.getElementById('tab-register');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const alertBox = document.getElementById('auth-alert');

  function showAlert(msg) {
    alertBox.textContent = msg;
    alertBox.hidden = false;
  }

  function switchTab(mode) {
    alertBox.hidden = true;
    const isLogin = mode === 'login';
    loginForm.hidden = !isLogin;
    registerForm.hidden = isLogin;

    tabLogin.className = isLogin
      ? 'flex-1 py-gutter-sm rounded font-label text-label-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container'
      : 'flex-1 py-gutter-sm rounded font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant';
    tabRegister.className = !isLogin
      ? 'flex-1 py-gutter-sm rounded font-label text-label-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container'
      : 'flex-1 py-gutter-sm rounded font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant';
  }

  tabLogin.addEventListener('click', function () { switchTab('login'); });
  tabRegister.addEventListener('click', function () { switchTab('register'); });

  const session = Store.getSession();
  if (session && session.authenticated) {
    window.location.replace('dashboard.html');
    return;
  }

  loginForm.addEventListener('submit', function (e) {
    e.preventDefault();
    alertBox.hidden = true;
    try {
      Store.login({
        email: document.getElementById('login-email').value.trim(),
        password: document.getElementById('login-password').value,
      });
      window.location.replace('dashboard.html');
    } catch (err) {
      showAlert(err.message);
    }
  });

  registerForm.addEventListener('submit', function (e) {
    e.preventDefault();
    alertBox.hidden = true;
    const pw = document.getElementById('reg-password').value;
    const confirm = document.getElementById('reg-password-confirm').value;

    if (pw !== confirm) {
      showAlert('Passwords do not match.');
      return;
    }

    try {
      Store.register({
        full_name: document.getElementById('reg-name').value.trim(),
        email: document.getElementById('reg-email').value.trim(),
        password: pw,
      });
      window.location.replace('dashboard.html');
    } catch (err) {
      showAlert(err.message);
    }
  });
})();
