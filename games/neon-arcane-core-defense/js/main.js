(function installNeonArcaneCoreDefenseMain(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function bootstrap(documentRef, hostWindow) {
    const win = hostWindow || global;
    const doc = documentRef || win.document;
    if (win.NeonArcaneCoreDefenseApp) return win.NeonArcaneCoreDefenseApp;

    if (acd.validateContentDefinitions) {
      const validation = acd.validateContentDefinitions();
      if (!validation.valid && win.console) win.console.warn('[NeonArcaneCoreDefense] content validation errors:', validation.errors);
    }

    const app = new acd.NeonArcaneCoreDefenseGame(doc, win).init();
    win.NeonArcaneCoreDefenseApp = app;
    return app;
  }

  acd.bootstrap = bootstrap;

  if (global.document && global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', () => bootstrap(global.document, global));
  } else if (global.document) {
    bootstrap(global.document, global);
  }
})(typeof window !== 'undefined' ? window : globalThis);
