(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    const session = window.SpendTrackStore.getSession();
    if (session && session.authenticated) {
      window.location.replace('dashboard.html');
    } else {
      window.location.replace('login.html');
    }
  });
})();
