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
