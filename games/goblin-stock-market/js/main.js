(function (window, document) {
    'use strict';

    function boot() {
        if (!document.getElementById('goblin-stock-market')) return;
        window.GoblinStockMarket.app = new window.GoblinStockMarket.GoblinStockMarketApp(document);
        window.GoblinStockMarket.app.start();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})(window, document);
