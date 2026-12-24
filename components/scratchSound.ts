/**
 * Procedural scratch sound — white noise through a bandpass filter,
 * shaped by gain envelopes. No audio files needed.
 */

let ctx: AudioContext | null = null;
let noiseSrc: AudioBufferSourceNode | null = null;
let filter: BiquadFilterNode | null = null;
let gain: GainNode | null = null;

function ensureContext(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (!ctx) {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return false;

      ctx = new AC();

      // 2s of white noise, looped
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buffer;
      noiseSrc.loop = true;

      filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 2600;
      filter.Q.value = 0.7;

      gain = ctx.createGain();
      gain.gain.value = 0;

      noiseSrc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noiseSrc.start();
    }
    unlock(ctx);
    return true;
  } catch {
    ctx = null;
    return false;
  }
}

/**
 * Mobile (esp. iOS Safari) keeps AudioContext suspended until it is resumed
 * inside a real user gesture — and even then often needs a tiny silent buffer
 * to actually unlock audio output.
 */
function unlock(c: AudioContext) {
  if (c.state === "running") return;
  try {
    const silent = c.createBuffer(1, 1, 22050);
    const src = c.createBufferSource();
    src.buffer = silent;
    src.connect(c.destination);
    src.start(0);
  } catch {
    // ignore — resume below is the important part
  }
  void c.resume().catch(() => {});
}

/** begin scratching — ramps the noise in */
export function startScratch() {
  if (!ensureContext() || !ctx || !gain) return;
  unlock(ctx); // mobile: re-assert inside every gesture
  gain.gain.cancelScheduledValues(ctx.currentTime);
  gain.gain.setTargetAtTime(0.12, ctx.currentTime, 0.03);
}

/**
 * keep the texture alive while the pointer moves
 * @param intensity 0..1 — how fast the pointer is moving
 */
export function updateScratch(intensity: number) {
  if (!ctx || !gain || !filter) return;
  if (ctx.state !== "running") unlock(ctx);
  const t = ctx.currentTime;
  const k = Math.max(0, Math.min(1, intensity));
  // faster drag → higher, brighter, louder friction
  filter.frequency.setTargetAtTime(1700 + k * 3400 + Math.random() * 450, t, 0.04);
  gain.gain.setTargetAtTime(0.07 + k * 0.14, t, 0.05);
}

/** stop scratching — quick fade out to avoid clicks */
export function stopScratch() {
  if (!ctx || !gain) return;
  gain.gain.cancelScheduledValues(ctx.currentTime);
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.045);
}

/** tear everything down (unmount) */
export function disposeScratchSound() {
  try {
    noiseSrc?.stop();
    noiseSrc?.disconnect();
    filter?.disconnect();
    gain?.disconnect();
  } catch {
    // already stopped
  }
  try {
    void ctx?.close();
  } catch {
    // ignore
  }
  ctx = null;
  noiseSrc = null;
  filter = null;
  gain = null;
}
