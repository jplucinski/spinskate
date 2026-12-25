let context: AudioContext | undefined;
/** one second of white noise, the raw material of most sounds */
let noise: AudioBuffer | undefined;
let rolling: { gain: GainNode; filter: BiquadFilterNode } | undefined;

/** Browsers only allow sound after a tap, so this is called on every tap; the first one builds the graph. */
export function unlockAudio() {
  try {
    context ??= new AudioContext();
    void context.resume();
    if (noise) return;
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(context.destination);
    source.start();
    rolling = { gain, filter };
  } catch {
    /* the game is playable without sound */
  }
}

/** The audio context, once it is allowed to play. */
export const audible = () => (context?.state === 'running' ? context : undefined);

/** Wheels on concrete, or metal on a rail: volume 0 = silent. */
export function setRolling(volume: number, frequency: number) {
  if (!rolling || !context) return;
  rolling.gain.gain.setTargetAtTime(volume, context.currentTime, 0.03);
  rolling.filter.frequency.setTargetAtTime(frequency, context.currentTime, 0.02);
}

interface Tone {
  type?: OscillatorType;
  from: number;
  to?: number;
  /** how long the pitch slides */
  slide?: number;
  volume: number;
  length: number;
  delay?: number;
}

export function playTone({ type = 'sine', from, to = from, slide, volume, length, delay = 0 }: Tone) {
  const ac = audible();
  if (!ac) return;
  const start = ac.currentTime + delay;
  const oscillator = ac.createOscillator();
  const gain = ac.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, start + (slide ?? length));
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  oscillator.connect(gain).connect(ac.destination);
  oscillator.start(start);
  oscillator.stop(start + length + 0.02);
}

interface Burst {
  filter: 'bandpass' | 'highpass';
  frequency: number;
  volume: number;
  length: number;
  delay?: number;
}

/** A short burst of filtered noise. */
export function playNoise({ filter, frequency, volume, length, delay = 0 }: Burst) {
  const ac = audible();
  if (!ac || !noise) return;
  const start = ac.currentTime + delay;
  const source = ac.createBufferSource();
  const biquad = ac.createBiquadFilter();
  const gain = ac.createGain();
  source.buffer = noise;
  biquad.type = filter;
  biquad.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  source.connect(biquad).connect(gain).connect(ac.destination);
  source.start(start, Math.random() * 0.5);
  source.stop(start + length + 0.01);
}

/** Air around the board: noise sweeping up and back down. */
export function playSweep(peak: number, volume: number, length: number) {
  const ac = audible();
  if (!ac || !noise) return;
  const t = ac.currentTime;
  const source = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  const gain = ac.createGain();
  source.buffer = noise;
  filter.type = 'bandpass';
  filter.Q.value = 1.6;
  filter.frequency.setValueAtTime(350, t);
  filter.frequency.exponentialRampToValueAtTime(peak, t + length * 0.45);
  filter.frequency.exponentialRampToValueAtTime(420, t + length);
  gain.gain.setValueAtTime(0.001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + length * 0.4);
  gain.gain.exponentialRampToValueAtTime(0.001, t + length);
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start(t, Math.random() * 0.3);
  source.stop(t + length);
}
