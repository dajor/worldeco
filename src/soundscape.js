export class AmbientSoundscape {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.graphReady = false;
    this.values = [1, 9, 13, 4, 9, 20, 23, 0];
    this.timer = null;
    this.suspendTimer = null;
    this.nodes = {};
    this.nextHornAt = 0;
    this.nextSirenAt = 0;
  }

  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) this.buildGraph();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      this.startScheduler();
    } catch { /* WebAudio optional */ }
  }

  update(values, enabled) {
    if (Array.isArray(values)) this.values = values;
    const wasEnabled = this.enabled;
    this.enabled = Boolean(enabled);
    if (this.enabled && !wasEnabled) this.unlock();
    if (!this.enabled && wasEnabled) this.stopSound();
  }

  buildGraph() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    const len = Math.floor(ctx.sampleRate * 3);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = buffer;
    noiseSrc.loop = true;
    const cityFilter = ctx.createBiquadFilter();
    cityFilter.type = 'lowpass';
    cityFilter.frequency.value = 320;
    const cityGain = ctx.createGain();
    cityGain.gain.value = 0.3;
    noiseSrc.connect(cityFilter).connect(cityGain).connect(master);
    noiseSrc.start();

    const murmurSrc = ctx.createBufferSource();
    murmurSrc.buffer = buffer;
    murmurSrc.loop = true;
    murmurSrc.playbackRate.value = 1.35;
    const murmurFilter = ctx.createBiquadFilter();
    murmurFilter.type = 'bandpass';
    murmurFilter.frequency.value = 760;
    murmurFilter.Q.value = 1.6;
    const murmurGain = ctx.createGain();
    murmurGain.gain.value = 0;
    murmurSrc.connect(murmurFilter).connect(murmurGain).connect(master);
    murmurSrc.start(0, 1.1);

    const humOsc = ctx.createOscillator();
    humOsc.type = 'sine';
    humOsc.frequency.value = 58;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.08;
    humOsc.connect(humGain).connect(master);
    humOsc.start();

    this.master = master;
    this.nodes = { cityGain, murmurGain, humGain };
    this.graphReady = true;
    this.nextHornAt = performance.now() + 14000;
    this.nextSirenAt = performance.now() + 9000;
    master.gain.setTargetAtTime(0.22, ctx.currentTime, 0.6);
  }

  startScheduler() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), 650);
  }

  tick() {
    if (!this.enabled || !this.ctx || !this.graphReady) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const v = this.values;
    const cityLevel = 0.2 + Math.min(0.4, Math.max(0, (v[6] - 15) / 90));
    const murmurBase = v[7] < -1 ? Math.min(1, (-v[7] - 1) / 10) * 0.75 : 0;
    const crowdWave = 0.65 + 0.35 * Math.sin(now * 2.4);
    this.nodes.cityGain.gain.setTargetAtTime(cityLevel, now, 0.5);
    this.nodes.murmurGain.gain.setTargetAtTime(murmurBase * crowdWave, now, 0.4);
    this.nodes.humGain.gain.setTargetAtTime(Math.min(1, Math.max(0.1, v[1] / 25)) * 0.12, now, 0.6);

    const clean = Math.max(0, Math.min(1, 1 - (v[2] - 4) / 16)) * Math.min(1.1, Math.max(0.15, v[0] / 15));
    if (Math.random() < clean * 0.55) this.playBirdChirp();
    const nowMs = performance.now();
    if (nowMs >= this.nextHornAt && v[2] < 18) {
      this.playHarborHorn();
      this.nextHornAt = nowMs + 22000 + Math.random() * 18000;
    }
    if (nowMs >= this.nextSirenAt && v[7] <= -6) {
      this.playDistantSiren();
      this.nextSirenAt = nowMs + 16000 + Math.random() * 14000;
    }
  }

  playBirdChirp() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + 0.03;
    const count = 2 + Math.floor(Math.random() * 3);
    const baseFreq = 2300 + Math.random() * 900;
    for (let i = 0; i < count; i++) {
      const t = t0 + i * 0.105;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.32, t + 0.055);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.085);
      osc.onended = () => { try { osc.disconnect(); gain.disconnect(); } catch { /* ignore */ } };
    }
  }

  playHarborHorn() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.05;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(132, t);
    osc.frequency.exponentialRampToValueAtTime(124, t + 1.1);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.09, t + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 1.3);
    osc.onended = () => { try { osc.disconnect(); gain.disconnect(); } catch { /* ignore */ } };
  }

  playDistantSiren() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + 0.05;
    for (let i = 0; i < 4; i++) {
      const t = t0 + i * 0.32;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i % 2 === 0 ? 660 : 520, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.07, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.3);
      osc.onended = () => { try { osc.disconnect(); gain.disconnect(); } catch { /* ignore */ } };
    }
  }

  stopSound() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.ctx && this.master && this.ctx.state !== 'closed') {
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
      clearTimeout(this.suspendTimer);
      this.suspendTimer = setTimeout(() => {
        if (!this.enabled && this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
      }, 700);
    }
  }
}
