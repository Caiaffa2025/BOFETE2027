let audioCtx: AudioContext | null = null;
let soundEnabled = true;

function getContext(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    // Softly smoothed noise for warmer charcoal texture
    last = (last + 0.08 * white) / 1.08;
    const crackle = Math.random() > 0.992 ? (Math.random() * 2 - 1) * 0.9 : 0;
    data[i] = last * 2.2 + crackle;
  }
  return buffer;
}

/**
 * Subtle charcoal/ember tap sound for button interactions.
 */
export function playEmberTap(): void {
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // Gentle filtered ember puff
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 0.11);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(2900, now + 0.09);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.12);

    // Subtle warm body pulse
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.06);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(0.045, now + 0.006);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  } catch {
    // Ignore audio synthesis errors on restricted browsers
  }
}

/**
 * Light ember spark sound when selecting a candidate.
 */
export function playEmberSpark(): void {
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 0.18);

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1900, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.19);
  } catch {
    // Ignore audio errors
  }
}

/**
 * Warm celebratory confirmation chime blended with a soft ember swell.
 */
export function playVoteConfirm(): void {
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // Warm rising chord (D major triad)
    const notes = [
      { freq: 587.33, delay: 0, dur: 0.42, peak: 0.075 },
      { freq: 739.99, delay: 0.08, dur: 0.48, peak: 0.068 },
      { freq: 880.0, delay: 0.16, dur: 0.56, peak: 0.065 },
      { freq: 1174.66, delay: 0.25, dur: 0.65, peak: 0.05 },
    ];

    for (const note of notes) {
      const start = now + note.delay;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(note.peak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + note.dur + 0.02);
    }

    // Subtle ember sizzle underneath confirmation
    const sizzle = ctx.createBufferSource();
    sizzle.buffer = createNoiseBuffer(ctx, 0.34);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.28);
    filter.Q.value = 1.2;

    const sizzleGain = ctx.createGain();
    sizzleGain.gain.setValueAtTime(0.0001, now);
    sizzleGain.gain.linearRampToValueAtTime(0.055, now + 0.04);
    sizzleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    sizzle.connect(filter);
    filter.connect(sizzleGain);
    sizzleGain.connect(ctx.destination);
    sizzle.start(now);
    sizzle.stop(now + 0.36);
  } catch {
    // Ignore audio errors
  }
}

/**
 * Muted gentle knock when a vote cannot be recorded.
 */
export function playSoftError(): void {
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const freqs = [180, 138];
    freqs.forEach((freq, idx) => {
      const start = now + idx * 0.09;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.055, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.12);
    });
  } catch {
    // Ignore audio errors
  }
}

/* -------------------------------------------------------------------------- */
/*  Realistic Fireworks Audio Engine (Launch Thump + Whistle + Boom + Crackle) */
/* -------------------------------------------------------------------------- */

let cachedWhiteNoise: AudioBuffer | null = null;
let cachedBrownNoise: AudioBuffer | null = null;
let cachedDistortionCurve: Float32Array<ArrayBuffer> | null = null;
let lastBurstTime = 0;

function getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedWhiteNoise && cachedWhiteNoise.sampleRate === ctx.sampleRate) {
    return cachedWhiteNoise;
  }
  const length = ctx.sampleRate * 2.5;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedWhiteNoise = buffer;
  return buffer;
}

function getBrownNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedBrownNoise && cachedBrownNoise.sampleRate === ctx.sampleRate) {
    return cachedBrownNoise;
  }
  const length = ctx.sampleRate * 2.5;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04;
    data[i] = last * 3.4;
  }
  cachedBrownNoise = buffer;
  return buffer;
}

function getSoftClipCurve(): Float32Array<ArrayBuffer> {
  if (cachedDistortionCurve) return cachedDistortionCurve;
  const samples = 256;
  const arrayBuffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(arrayBuffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * 1.9);
  }
  cachedDistortionCurve = curve;
  return curve;
}

function createOutputNode(ctx: AudioContext, panValue: number): AudioNode {
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.85, Math.min(0.85, panValue));
    panner.connect(ctx.destination);
    return panner;
  }
  return ctx.destination;
}

export function unlockAudio(): boolean {
  const ctx = getContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    void ctx.resume();
  }
  return ctx.state === 'running';
}

export function isAudioReady(): boolean {
  return Boolean(soundEnabled && audioCtx && audioCtx.state === 'running');
}

/**
 * Authentic firework mortar launch: low tube thump + ascending "fiuuuu" whistle.
 */
export function playFireworkLaunch(pan = 0, force = false): void {
  if (!soundEnabled) return;
  const ctx = force ? getContext() : audioCtx;
  if (!ctx || ctx.state !== 'running') return;

  try {
    const now = ctx.currentTime;
    const out = createOutputNode(ctx, pan);

    // 1. Hollow mortar tube thump ("pum!")
    const thumpOsc = ctx.createOscillator();
    thumpOsc.type = 'sine';
    thumpOsc.frequency.setValueAtTime(165 + Math.random() * 25, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(42, now + 0.14);

    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.linearRampToValueAtTime(0.28, now + 0.008);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    thumpOsc.connect(thumpGain);
    thumpGain.connect(out);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.18);

    // 2. Mortar propellant puff (filtered white noise)
    const puff = ctx.createBufferSource();
    puff.buffer = getWhiteNoiseBuffer(ctx);
    const puffFilter = ctx.createBiquadFilter();
    puffFilter.type = 'lowpass';
    puffFilter.frequency.setValueAtTime(850, now);
    puffFilter.frequency.exponentialRampToValueAtTime(220, now + 0.18);

    const puffGain = ctx.createGain();
    puffGain.gain.setValueAtTime(0.0001, now);
    puffGain.gain.linearRampToValueAtTime(0.18, now + 0.01);
    puffGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    puff.connect(puffFilter);
    puffFilter.connect(puffGain);
    puffGain.connect(out);
    puff.start(now, Math.random() * 0.5, 0.24);

    // 3. Ascending whistle / whoosh ("fiuuuuuu")
    const whistleDur = 0.55 + Math.random() * 0.35;
    const baseFreq = 720 + Math.random() * 260;
    const topFreq = 1850 + Math.random() * 650;

    // Airy whistle noise band
    const air = ctx.createBufferSource();
    air.buffer = getWhiteNoiseBuffer(ctx);
    const airBand = ctx.createBiquadFilter();
    airBand.type = 'bandpass';
    airBand.Q.value = 11;
    airBand.frequency.setValueAtTime(baseFreq, now + 0.03);
    airBand.frequency.exponentialRampToValueAtTime(topFreq, now + whistleDur);

    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.0001, now + 0.03);
    airGain.gain.linearRampToValueAtTime(0.16, now + 0.11);
    airGain.gain.exponentialRampToValueAtTime(0.0001, now + whistleDur + 0.08);

    air.connect(airBand);
    airBand.connect(airGain);
    airGain.connect(out);
    air.start(now + 0.03, Math.random() * 0.6, whistleDur + 0.12);

    // Subtle pure whistle overtone on roughly 65% of rockets
    if (Math.random() > 0.35) {
      const whistle = ctx.createOscillator();
      whistle.type = 'sine';
      whistle.frequency.setValueAtTime(baseFreq * 1.15, now + 0.04);
      whistle.frequency.exponentialRampToValueAtTime(topFreq * 0.96, now + whistleDur);

      const whistleGain = ctx.createGain();
      whistleGain.gain.setValueAtTime(0.0001, now + 0.04);
      whistleGain.gain.linearRampToValueAtTime(0.032, now + 0.14);
      whistleGain.gain.exponentialRampToValueAtTime(0.0001, now + whistleDur);

      whistle.connect(whistleGain);
      whistleGain.connect(out);
      whistle.start(now + 0.04);
      whistle.stop(now + whistleDur + 0.05);
    }
  } catch {
    // Ignore audio synthesis errors
  }
}

/**
 * Authentic skyburst explosion: sharp crack + sub-bass boom + sky echo + sparkling crackle.
 */
export function playFireworkBurst(pan = 0, intensity = 1): void {
  if (!soundEnabled) return;
  const ctx = audioCtx;
  if (!ctx || ctx.state !== 'running') return;

  const now = ctx.currentTime;
  // Prevent harsh clipping when multiple rockets pop on the same frame
  if (now - lastBurstTime < 0.07) return;
  lastBurstTime = now;

  try {
    const vol = Math.max(0.45, Math.min(1.15, intensity));
    const out = createOutputNode(ctx, pan);

    // 1. Sharp initial supersonic crack / snap
    const snap = ctx.createBufferSource();
    snap.buffer = getWhiteNoiseBuffer(ctx);
    const snapFilter = ctx.createBiquadFilter();
    snapFilter.type = 'highpass';
    snapFilter.frequency.setValueAtTime(1100, now);

    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.0001, now);
    snapGain.gain.linearRampToValueAtTime(0.42 * vol, now + 0.004);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    snap.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(out);
    snap.start(now, Math.random() * 0.8, 0.11);

    // 2. Deep atmospheric sub-bass boom
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125 + Math.random() * 25, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.45);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.48 * vol, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);

    const shaper = ctx.createWaveShaper();
    shaper.curve = getSoftClipCurve();

    sub.connect(shaper);
    shaper.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + 0.58);

    // 3. Rolling open-air sky reverberation tail ("BOOOOMMmmm...")
    const tailDur = 1.2 + Math.random() * 0.65;
    const rumble = ctx.createBufferSource();
    rumble.buffer = getBrownNoiseBuffer(ctx);

    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(1050 + Math.random() * 300, now);
    rumbleFilter.frequency.exponentialRampToValueAtTime(120, now + tailDur);

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.0001, now);
    rumbleGain.gain.linearRampToValueAtTime(0.56 * vol, now + 0.018);
    rumbleGain.gain.exponentialRampToValueAtTime(0.0001, now + tailDur);

    rumble.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(out);
    rumble.start(now, Math.random() * 0.6, tailDur + 0.05);

    // 4. Secondary crackling star bursts ("tra-ta-ta-crack!")
    const crackles = 7 + Math.floor(Math.random() * 8);
    for (let i = 0; i < crackles; i++) {
      const delay = 0.08 + Math.random() * 0.72;
      const start = now + delay;
      const pop = ctx.createBufferSource();
      pop.buffer = getWhiteNoiseBuffer(ctx);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2600 + Math.random() * 4200, start);
      bp.Q.value = 1.8 + Math.random() * 2.2;

      const popGain = ctx.createGain();
      const peak = (0.1 + Math.random() * 0.14) * vol * (1 - delay * 0.55);
      const popDur = 0.025 + Math.random() * 0.035;
      popGain.gain.setValueAtTime(0.0001, start);
      popGain.gain.linearRampToValueAtTime(Math.max(0.02, peak), start + 0.003);
      popGain.gain.exponentialRampToValueAtTime(0.0001, start + popDur);

      const popOut = createOutputNode(ctx, pan + (Math.random() - 0.5) * 0.45);
      pop.connect(bp);
      bp.connect(popGain);
      popGain.connect(popOut);
      pop.start(start, Math.random() * 1.4, popDur + 0.02);
    }
  } catch {
    // Ignore audio synthesis errors
  }
}
