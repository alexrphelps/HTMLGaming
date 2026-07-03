(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;

  function bootstrap(documentRef, windowRef) {
    const hostWindow = windowRef || global;
    if (hostWindow.ArcaneCoreDefenseApp) return hostWindow.ArcaneCoreDefenseApp;
    const app = new acd.ArcaneCoreDefenseGame(documentRef || hostWindow.document, hostWindow);
    hostWindow.ArcaneCoreDefenseApp = app.init();
    return hostWindow.ArcaneCoreDefenseApp;
  }

  acd.bootstrap = bootstrap;

  if (global.document && global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', () => bootstrap(global.document, global));
  } else if (global.document) {
    bootstrap(global.document, global);
  }
})(typeof window !== 'undefined' ? window : globalThis);
