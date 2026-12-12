// Audio (Worker 7) — WebAudio only, no assets.
// Engine = saw + square detuned oscillators -> lowpass, freq 60->220 Hz by rpm.
// Skid = filtered noise loop, gain by amount. Crash = noise burst + low thud.
// Beep = sine 440/880 Hz short. Master gain 0.5 through a compressor.
// Every method no-ops safely before start() (and if WebAudio is unavailable).

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;   // sawtooth
  let engineSub = null;   // square, detuned
  let engineFilter = null;
  let engineGain = null;
  let skidSource = null;
  let skidFilter = null;
  let skidGain = null;
  let started = false;

  const api = {
    muted: false,
    start,
    setEngine,
    setSkid,
    crash,
    countBeep,
    toggleMute,
  };

  function start() {
    if (started) {
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return; // no-op: methods remain safe no-ops
    try {
      ctx = new AC();
    } catch {
      return;
    }

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 24;
    comp.ratio.value = 8;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    comp.connect(ctx.destination);

    master = ctx.createGain();
    master.gain.value = api.muted ? 0 : 0.5;
    master.connect(comp);

    // --- Engine: saw + detuned square -> lowpass -> gain ---
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 600;
    engineFilter.Q.value = 1.2;

    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0; // audible level driven by setEngine(rpm01, load)

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;

    engineSub = ctx.createOscillator();
    engineSub.type = 'square';
    engineSub.frequency.value = 30;
    engineSub.detune.value = -1205; // ~one octave below saw, slightly detuned feel

    // Sub gain kept modest so the square adds body without muddiness.
    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;

    engineOsc.connect(engineFilter);
    engineSub.connect(subGain);
    subGain.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineSub.start();

    // --- Skid: looping noise -> bandpass -> gain ---
    skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 900;
    skidFilter.Q.value = 0.9;

    skidGain = ctx.createGain();
    skidGain.gain.value = 0;

    skidSource = ctx.createBufferSource();
    skidSource.buffer = makeNoiseBuffer(ctx, 2);
    skidSource.loop = true;
    skidSource.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(master);
    skidSource.start();

    started = true;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function setEngine(rpm01, load) {
    if (!started || !ctx) return;
    const rpm = clamp01(rpm01 || 0);
    const ld = load === undefined ? 0.5 : clamp01(load);
    const t = ctx.currentTime;
    const freq = 60 + rpm * 160; // 60 -> 220 Hz
    // Smooth to avoid zipper noise / clicks between frames.
    engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    engineSub.frequency.setTargetAtTime(freq * 0.5, t, 0.05);
    engineFilter.frequency.setTargetAtTime(400 + rpm * 1600 + ld * 600, t, 0.08);
    engineFilter.Q.setTargetAtTime(1 + ld * 2, t, 0.08);
    // Idle hum even at rpm 0; load raises level.
    engineGain.gain.setTargetAtTime(0.10 + rpm * 0.14 + ld * 0.10, t, 0.08);
  }

  function setSkid(amount) {
    if (!started || !ctx) return;
    const a = clamp01(amount || 0);
    skidGain.gain.setTargetAtTime(a * 0.35, ctx.currentTime, 0.06);
    skidFilter.frequency.setTargetAtTime(700 + a * 600, ctx.currentTime, 0.06);
  }

  function crash() {
    if (!started || !ctx) return;
    const t = ctx.currentTime;

    // Noise burst.
    const burst = ctx.createBufferSource();
    burst.buffer = makeNoiseBuffer(ctx, 0.4);
    const burstFilter = ctx.createBiquadFilter();
    burstFilter.type = 'lowpass';
    burstFilter.frequency.setValueAtTime(5000, t);
    burstFilter.frequency.exponentialRampToValueAtTime(200, t + 0.35);
    const burstGain = ctx.createGain();
    burstGain.gain.setValueAtTime(0.7, t);
    burstGain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    burst.connect(burstFilter);
    burstFilter.connect(burstGain);
    burstGain.connect(master);
    burst.start(t);
    burst.stop(t + 0.45);

    // Low thud oscillator.
    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(110, t);
    thud.frequency.exponentialRampToValueAtTime(35, t + 0.25);
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.8, t);
    thudGain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    thud.connect(thudGain);
    thudGain.connect(master);
    thud.start(t);
    thud.stop(t + 0.4);
  }

  function countBeep(final) {
    if (!started || !ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = final ? 880 : 440;
    const g = ctx.createGain();
    const dur = final ? 0.35 : 0.15;
    // Short envelope to avoid clicks.
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(final ? 0.35 : 0.25, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function toggleMute() {
    api.muted = !api.muted;
    if (started && ctx && master) {
      master.gain.setTargetAtTime(api.muted ? 0 : 0.5, ctx.currentTime, 0.03);
    }
    return api.muted;
  }

  return api;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function makeNoiseBuffer(ctx, seconds) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
