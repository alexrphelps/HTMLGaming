class StickpersonResponsiveCanvas {
  constructor(canvas, shell = null) {
    this.canvas = canvas;
    this.shell = shell;
  }

  static calculateScale(viewWidth, viewHeight, canvasWidth = GAME_CONSTANTS.CANVAS.WIDTH, canvasHeight = GAME_CONSTANTS.CANVAS.HEIGHT) {
    const availableWidth = Math.max(320, viewWidth - 32);
    const availableHeight = Math.max(240, viewHeight - 32);
    return Math.min(1, availableWidth / canvasWidth, availableHeight / canvasHeight);
  }

  apply(viewWidth = window.innerWidth, viewHeight = window.innerHeight) {
    const scale = StickpersonResponsiveCanvas.calculateScale(viewWidth, viewHeight);
    const displayWidth = Math.round(GAME_CONSTANTS.CANVAS.WIDTH * scale);
    const displayHeight = Math.round(GAME_CONSTANTS.CANVAS.HEIGHT * scale);
    this.canvas.style.width = `${displayWidth}px`;
    this.canvas.style.height = `${displayHeight}px`;
    if (this.shell) {
      this.shell.style.width = `${displayWidth}px`;
      this.shell.style.height = `${displayHeight}px`;
    }
    return { scale, displayWidth, displayHeight };
  }
}

window.StickpersonResponsiveCanvas = StickpersonResponsiveCanvas;
