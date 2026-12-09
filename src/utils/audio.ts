// iOS-Safari-safe SpeechSynthesis + warm Japanese pentatonic Web Audio sound effects

let audioCtx: AudioContext | null = null;
let cachedJaVoice: SpeechSynthesisVoice | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function findJapaneseVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return cachedJaVoice;

  // Prefer natural iOS Kyoko/O-ren or Google/Apple ja-JP voices
  const jaVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('ja'));
  if (!jaVoices.length) return null;

  const preferred =
    jaVoices.find((v) => /kyoko|o-ren|hattori|google 日本語/i.test(v.name)) ||
    jaVoices.find((v) => v.localService) ||
    jaVoices[0];

  cachedJaVoice = preferred;
  return preferred;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    findJapaneseVoice();
  };
}

export function speakJapanese(text: string, slow = false): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ja-JP';
    const voice = findJapaneseVoice();
    if (voice) {
      utter.voice = voice;
    }
    utter.rate = slow ? 0.62 : 0.92;
    utter.pitch = 1.02;
    utter.volume = 1;
    window.speechSynthesis.speak(utter);
  } catch {
    // Gracefully ignore speech errors in unsupported browsers
  }
}

export function stopSpeaking(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

// Gentle warm wooden/koto-inspired Web Audio chimes
function playTone(
  freq: number,
  duration: number,
  startOffset = 0,
  volume = 0.09,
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
