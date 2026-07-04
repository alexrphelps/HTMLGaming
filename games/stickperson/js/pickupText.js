class StickpersonPickupText {
  constructor() {
    this.messages = [];
  }

  add(text, worldX, y, color = GAME_CONSTANTS.HUD.ACCENT) {
    this.messages.push({
      text,
      worldX,
      y,
      color,
      age: 0,
      duration: 1100
    });
  }

  update(deltaMs) {
    this.messages.forEach(message => {
      message.age += deltaMs;
      message.y -= 0.035 * deltaMs;
    });
    this.messages = this.messages.filter(message => message.age < message.duration);
  }

  reset() {
    this.messages = [];
  }

  draw(ctx, camera) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 18px ${GAME_CONSTANTS.HUD.FONT_FAMILY}`;

    for (const message of this.messages) {
      const progress = message.age / message.duration;
      const alpha = Math.max(0, 1 - progress);
      const screen = camera.worldToScreen(message.worldX, message.y);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = message.color;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.lineWidth = 4;
      ctx.strokeText(message.text, screen.x, screen.y);
      ctx.fillText(message.text, screen.x, screen.y);
    }

    ctx.restore();
  }
}

window.StickpersonPickupText = StickpersonPickupText;
