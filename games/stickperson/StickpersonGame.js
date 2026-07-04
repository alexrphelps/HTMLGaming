/**
 * Stickperson Game Integration for GameHub.
 * Uses an iframe so the standalone browser-script game stays isolated.
 */

class StickpersonGame {
    constructor() {
        this.gameContainer = null;
        this.iframe = null;
        this.isInitialized = false;
        this.isRunning = false;

        console.log('Stickperson Game wrapper created');
    }

    async init() {
        try {
            console.log('Initializing Stickperson game with iframe approach...');
            this.isInitialized = false;
            this.createGameContainer();
            this.createStickpersonIframe();
            this.isInitialized = true;
            console.log('Stickperson game initialized successfully');
        } catch (error) {
            console.error('Error initializing Stickperson game:', error);
            throw error;
        }
    }

    createGameContainer() {
        this.gameContainer = document.getElementById('game-screen');
        if (!this.gameContainer) {
            console.error('GameHub game screen not found');
            throw new Error('GameHub game screen not found');
        }

        this.gameContainer.innerHTML = '';
        console.log('Game container created');
    }

    createStickpersonIframe() {
        this.iframe = document.createElement('iframe');
        this.iframe.src = 'games/stickperson/index.html';
        this.iframe.style.width = '100%';
        this.iframe.style.height = '100%';
        this.iframe.style.border = 'none';
        this.iframe.style.background = '#000';
        this.iframe.title = 'Stickperson Game';

        this.gameContainer.appendChild(this.iframe);

        this.iframe.onload = () => {
            console.log('Stickperson game iframe loaded successfully');
            this.isRunning = true;
        };

        this.iframe.onerror = (error) => {
            console.error('Error loading Stickperson game iframe:', error);
        };

        console.log('Stickperson game iframe created');
    }

    start() {
        if (!this.isInitialized) {
            console.error('Stickperson game not initialized');
            return;
        }

        console.log('Starting Stickperson game...');
        if (this.iframe) {
            this.iframe.focus();
            this.iframe.contentWindow?.stickpersonGame?.start?.();
        }
        this.isRunning = true;
        console.log('Stickperson game started');
    }

    stop() {
        this.iframe?.contentWindow?.stickpersonGame?.stop?.();
        console.log('Stopping Stickperson game...');
        this.isRunning = false;
        console.log('Stickperson game stopped');
    }

    handleGameHubBack() {
        console.log('Handling GameHub back button...');
        this.stop();

        if (this.iframe && this.iframe.parentNode) {
            this.iframe.contentWindow?.stickpersonGame?.destroy?.();
            this.iframe.parentNode.removeChild(this.iframe);
            this.iframe = null;
        }

        console.log('Stickperson game cleaned up');
    }

    async cleanup() {
        console.log('Cleaning up Stickperson game...');
        this.handleGameHubBack();
        this.isInitialized = false;
        console.log('Stickperson game cleanup complete');
    }

    get isGameRunning() {
        return this.isRunning;
    }

    get isPaused() {
        return false;
    }

    resume() {}

    pause() {}
}

window.StickpersonGame = StickpersonGame;
