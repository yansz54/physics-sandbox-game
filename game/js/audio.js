// Tiny synthesized sound effects: WebAudio oscillators and filtered noise, no audio files,
// no network. Every call is guarded so the game plays silently when audio is unavailable.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensure() {
    if (this.ctx) return this.ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  // A short low thud: a sine that drops in pitch, for breaks and landings.
  thud(strength = 1) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140 + strength * 40, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.12);
      gain.gain.setValueAtTime(Math.min(0.25, 0.08 + strength * 0.1), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    } catch { /* audio is decoration, never fatal */ }
  }

  // A bright click for tool picks and placements.
  click() {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, t);
      gain.gain.setValueAtTime(0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.07);
    } catch { /* audio is decoration, never fatal */ }
  }

  // A two-note chime for a completed challenge.
  chime() {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const t = ctx.currentTime;
      [523.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + i * 0.09);
        gain.gain.setValueAtTime(0.12, t + i * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.35);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t + i * 0.09);
        osc.stop(t + i * 0.09 + 0.4);
      });
    } catch { /* audio is decoration, never fatal */ }
  }

  // Filtered noise burst for an explosion.
  boom() {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const t = ctx.currentTime;
      const len = Math.floor(ctx.sampleRate * 0.35);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, t);
      filter.frequency.exponentialRampToValueAtTime(120, t + 0.3);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t);
    } catch { /* audio is decoration, never fatal */ }
  }
}
