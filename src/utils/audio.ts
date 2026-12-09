// High-quality Japanese neural audio engine (iOS Safari AudioContext-safe)
// with instant Web Audio buffer caching + warm Japanese pentatonic SFX.

import {
  KANA_AUDIO_NORMAL,
  KANA_AUDIO_SLOW,
  WORD_AUDIO,
} from '../data/audioManifest';

let audioCtx: AudioContext | null = null;
const bufferCache = new Map<string, AudioBuffer>();
const pendingDecode = new Map<string, Promise<AudioBuffer | null>>();
let activeSource: AudioBufferSourceNode | null = null;
let activeHtmlAudio: HTMLAudioElement | null = null;
let cachedJaVoice: SpeechSynthesisVoice | null = null;
let audioUnlocked = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Unlocks Web Audio on iOS Safari during the very first user gesture so that
 * subsequent clips (including auto-played listening quiz prompts) play smoothly.
 */
export function unlockAudio(): void {
  if (audioUnlocked) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const silent = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
    audioUnlocked = true;
  } catch {
    // ignore
  }
}

if (typeof window !== 'undefined') {
  const onFirstGesture = () => {
    unlockAudio();
    window.removeEventListener('pointerdown', onFirstGesture);
    window.removeEventListener('touchstart', onFirstGesture);
  };
  window.addEventListener('pointerdown', onFirstGesture, { passive: true });
  window.addEventListener('touchstart', onFirstGesture, { passive: true });
}

function resolveAudioUrl(text: string, slow: boolean): string | null {
  const trimmed = text.trim();
  if (slow && KANA_AUDIO_SLOW[trimmed]) {
    return KANA_AUDIO_SLOW[trimmed];
  }
  if (KANA_AUDIO_NORMAL[trimmed]) {
    return KANA_AUDIO_NORMAL[trimmed];
  }
  if (WORD_AUDIO[trimmed]) {
    return WORD_AUDIO[trimmed];
  }
  return null;
}

async function loadAudioBuffer(url: string): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(url);
  if (cached) return cached;

  const inflight = pendingDecode.get(url);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const ctx = getAudioContext();
      if (!ctx) return null;
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const arrayBuf = await resp.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      bufferCache.set(url, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      pendingDecode.delete(url);
    }
  })();

  pendingDecode.set(url, promise);
  return promise;
}

export function preloadJapaneseAudio(texts: string[], slow = false): void {
  for (const t of texts) {
    const url = resolveAudioUrl(t, slow);
    if (url && !bufferCache.has(url)) {
      void loadAudioBuffer(url);
    }
  }
}

export function stopSpeaking(): void {
  if (activeSource) {
    try {
      activeSource.stop();
    } catch {
      // ignore already stopped
    }
    activeSource = null;
  }
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeHtmlAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function fallbackSpeechSynthesis(text: string, slow: boolean): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ja-JP';
    const voices = window.speechSynthesis.getVoices();
    const jaVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith('ja')
    );
    const preferred =
      jaVoices.find((v) => /kyoko|o-ren|hattori|google 日本語/i.test(v.name)) ||
      jaVoices[0] ||
      cachedJaVoice;
    if (preferred) {
      cachedJaVoice = preferred;
      utter.voice = preferred;
    }
    utter.rate = slow ? 0.65 : 0.85;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore
  }
}

function playViaHtmlAudio(url: string, playbackRate = 1): void {
  try {
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.playbackRate = playbackRate;
    activeHtmlAudio = audio;
    void audio.play().catch(() => {});
  } catch {
    // ignore
  }
}

/**
 * Plays studio-quality pre-generated native Japanese neural audio (ja-JP-NanamiNeural)
 * for all kana and vocabulary words, with seamless fallback if needed.
 */
export function speakJapanese(text: string, slow = false): void {
  if (typeof window === 'undefined') return;
  unlockAudio();
  stopSpeaking();

  const url = resolveAudioUrl(text, slow);
  if (!url) {
    fallbackSpeechSynthesis(text, slow);
    return;
  }

  // If word is requested in slow mode (we store normal word MP3), gently slow playbackRate
  const isWordSlow = slow && !KANA_AUDIO_SLOW[text.trim()] && Boolean(WORD_AUDIO[text.trim()]);
  const rate = isWordSlow ? 0.78 : 1.0;

  const ctx = getAudioContext();
  if (!ctx) {
    playViaHtmlAudio(url, rate);
    return;
  }

  const playBuffer = (buffer: AudioBuffer) => {
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;

      const gain = ctx.createGain();
      gain.gain.value = 1.05;
      source.connect(gain);
      gain.connect(ctx.destination);

      activeSource = source;
      source.onended = () => {
        if (activeSource === source) activeSource = null;
      };
      source.start(0);
    } catch {
      playViaHtmlAudio(url, rate);
    }
  };

  const cached = bufferCache.get(url);
  if (cached) {
    playBuffer(cached);
    return;
  }

  // Fetch & decode cleanly; fallback to HTMLAudio if decoding fails
  void loadAudioBuffer(url).then((buf) => {
    if (buf) {
      playBuffer(buf);
    } else {
      playViaHtmlAudio(url, rate);
    }
  });
}

// Gentle warm wooden/koto-inspired Web Audio chimes
function playTone(
  freq: number,
  duration: number,
  startOffset = 0,
  volume = 0.085,
  type: OscillatorType = 'sine'
) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playTapSfx(enabled: boolean): void {
  if (!enabled) return;
  playTone(523.25, 0.06, 0, 0.045, 'triangle');
}

export function playStrokeOkSfx(enabled: boolean, strokeIndex = 0): void {
  if (!enabled) return;
  // Gentle ascending wooden marimba note for each completed stroke
  const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  const note = scale[strokeIndex % scale.length];
  playTone(note, 0.13, 0, 0.07, 'sine');
}

export function playCorrectSfx(enabled: boolean): void {
  if (!enabled) return;
  // Bright Japanese Yo-scale ascending chime (D5 -> G5 -> A5)
  playTone(587.33, 0.14, 0, 0.08, 'sine');
  playTone(783.99, 0.16, 0.07, 0.09, 'sine');
  playTone(880.0, 0.24, 0.14, 0.08, 'triangle');
}

export function playWrongSfx(enabled: boolean): void {
  if (!enabled) return;
  // Soft warm wooden thud (never harsh)
  playTone(246.94, 0.14, 0, 0.07, 'triangle');
  playTone(220.0, 0.18, 0.08, 0.06, 'sine');
}

export function playCelebrateSfx(enabled: boolean): void {
  if (!enabled) return;
  // Joyful spring sakura arpeggio (C5 -> D5 -> E5 -> G5 -> C6)
  const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    playTone(n, 0.28, idx * 0.075, 0.085, idx % 2 === 0 ? 'sine' : 'triangle');
  });
}
