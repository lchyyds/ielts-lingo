import { DialogueLine } from '../types';

let audioCtx: AudioContext | null = null;
let activeDialogueToken = 0;
let sharedAudio: HTMLAudioElement | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getAudioEl(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
  }
  return sharedAudio;
}

export type SfxKind = 'correct' | 'wrong' | 'click' | 'complete' | 'match';

export function playSfx(kind: SfxKind, enabled = true): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const tone = (freq: number, start: number, dur: number, type: OscillatorType = 'sine', gainVal = 0.14) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(0.001, now + start);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + dur + 0.02);
  };

  if (kind === 'correct') {
    tone(523.25, 0, 0.12, 'triangle', 0.16);
    tone(659.25, 0.09, 0.14, 'triangle', 0.16);
    tone(783.99, 0.18, 0.24, 'triangle', 0.18);
  } else if (kind === 'match') {
    tone(587.33, 0, 0.09, 'sine', 0.13);
    tone(880, 0.07, 0.16, 'sine', 0.13);
  } else if (kind === 'wrong') {
    tone(220, 0, 0.14, 'sawtooth', 0.08);
    tone(175, 0.12, 0.22, 'sawtooth', 0.08);
  } else if (kind === 'click') {
    tone(520, 0, 0.04, 'sine', 0.05);
  } else if (kind === 'complete') {
    tone(523.25, 0, 0.13, 'triangle', 0.16);
    tone(659.25, 0.11, 0.13, 'triangle', 0.16);
    tone(783.99, 0.22, 0.16, 'triangle', 0.16);
    tone(1046.5, 0.36, 0.38, 'triangle', 0.19);
  }
}

export function stopSpeech(): void {
  activeDialogueToken += 1;
  if (sharedAudio) {
    try {
      sharedAudio.onended = null;
      sharedAudio.onerror = null;
      sharedAudio.pause();
      sharedAudio.currentTime = 0;
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

const PREMIUM_VOICE_HINTS = [
  'natural',
  'neural',
  'online',
  'siri',
  'daniel',
  'serena',
  'martha',
  'arthur',
  'samantha',
  'ava',
  'allison',
  'google uk english',
  'google us english',
  'hollie',
  'oliver',
  'sonia',
  'ryan',
  'jenny',
  'aria',
];

function scoreVoice(v: SpeechSynthesisVoice, accent: 'en-GB' | 'en-US'): number {
  const name = v.name.toLowerCase();
  const lang = v.lang.toLowerCase().replace('_', '-');
  let score = 0;
  if (lang.startsWith(accent.toLowerCase())) score += 100;
  else if (lang.startsWith('en')) score += 40;
  else return -1;
  if (v.localService === false) score += 20;
  for (const hint of PREMIUM_VOICE_HINTS) {
    if (name.includes(hint)) {
      score += 30;
      break;
    }
  }
  if (name.includes('espeak') || name.includes('compact')) score -= 30;
  return score;
}

function pickVoice(accent: 'en-GB' | 'en-US', role: 'A' | 'B' | 'narrator' = 'narrator'): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const ranked = voices
    .map((v) => ({ v, s: scoreVoice(v, accent) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);
  if (!ranked.length) return null;
  if (role === 'B' && ranked.length > 1) return ranked[1].v;
  return ranked[0].v;
}

export interface SpeakOptions {
  accent?: 'en-GB' | 'en-US';
  rate?: number;
  role?: 'A' | 'B' | 'narrator';
  onEnd?: () => void;
}

function speakFallback(text: string, options: SpeakOptions = {}, token?: number): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onEnd?.();
    return;
  }
  if (token !== undefined && token !== activeDialogueToken) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const accent = options.accent || 'en-US';
  utterance.lang = accent;
  utterance.rate = options.rate ?? 0.96;
  utterance.pitch = options.role === 'B' ? 0.92 : options.role === 'A' ? 1.04 : 1.0;
  const voice = pickVoice(accent, options.role);
  if (voice) utterance.voice = voice;
  utterance.onend = () => {
    if (token === undefined || token === activeDialogueToken) options.onEnd?.();
  };
  utterance.onerror = () => {
    if (token === undefined || token === activeDialogueToken) options.onEnd?.();
  };
  window.speechSynthesis.speak(utterance);
}

/**
 * Play a real MP3 file (neural TTS or dictionary audio), smoothly falling back
 * to the highest-quality browser speechSynthesis voice if offline or unavailable.
 */
export function playAudioUrl(
  url: string,
  fallbackText: string,
  options: SpeakOptions = {},
): void {
  stopSpeech();
  const token = activeDialogueToken;
  const audio = getAudioEl();
  if (!audio) {
    speakFallback(fallbackText, options, token);
    return;
  }
  let fellBack = false;
  const fallback = () => {
    if (fellBack || token !== activeDialogueToken) return;
    fellBack = true;
    speakFallback(fallbackText, options, token);
  };
  audio.src = url;
  audio.playbackRate = Math.min(1.6, Math.max(0.6, options.rate ?? 1.0));
  if ('preservesPitch' in audio) {
    (audio as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = true;
  }
  audio.onended = () => {
    if (token === activeDialogueToken) options.onEnd?.();
  };
  audio.onerror = fallback;
  audio.play().catch(fallback);
}

/**
 * Real human dictionary pronunciation for any English word/phrase.
 * Uses Youdao real UK (type=1) / US (type=2) studio recordings with automatic fallback.
 */
export function playWordAudio(text: string, options: SpeakOptions = {}): void {
  const clean = text.trim();
  if (!clean) {
    options.onEnd?.();
    return;
  }
  const wordCount = clean.split(/\s+/).length;
  // Real human Youdao dictionary MP3 works great for words & short phrases
  if (wordCount <= 4 && typeof navigator !== 'undefined' && navigator.onLine !== false) {
    const type = options.accent === 'en-US' ? 2 : 1;
    const url = `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(clean)}&type=${type}`;
    playAudioUrl(url, clean, options);
    return;
  }
  stopSpeech();
  speakFallback(clean, options, activeDialogueToken);
}

export function speakText(text: string, options: SpeakOptions & { audioUrl?: string } = {}): void {
  if (options.audioUrl) {
    playAudioUrl(options.audioUrl, text, options);
    return;
  }
  playWordAudio(text, options);
}

export function playListeningLine(
  labId: string | undefined,
  lineIdx: number,
  text: string,
  options: SpeakOptions = {},
): void {
  if (labId) {
    const url = `${import.meta.env.BASE_URL}audio/listening/${labId}-${lineIdx}.mp3`;
    playAudioUrl(url, text, options);
    return;
  }
  stopSpeech();
  speakFallback(text, options, activeDialogueToken);
}

export interface DialogueOptions {
  labId?: string;
  accent?: 'en-GB' | 'en-US';
  rate?: number;
  onLineChange?: (index: number) => void;
  onComplete?: () => void;
}

export function playDialogue(lines: DialogueLine[], options: DialogueOptions = {}): void {
  if (!lines.length) {
    options.onComplete?.();
    return;
  }
  stopSpeech();
  const token = activeDialogueToken;
  const accent = options.accent || 'en-US';
  const rate = options.rate ?? 1.0;

  const playAt = (idx: number) => {
    if (token !== activeDialogueToken) return;
    if (idx >= lines.length) {
      options.onLineChange?.(-1);
      options.onComplete?.();
      return;
    }
    const line = lines[idx];
    options.onLineChange?.(idx);

    const advance = () => {
      if (token !== activeDialogueToken) return;
      window.setTimeout(() => playAt(idx + 1), 280);
    };

    const audio = getAudioEl();
    if (options.labId && audio) {
      let fellBack = false;
      const fallback = () => {
        if (fellBack || token !== activeDialogueToken) return;
        fellBack = true;
        speakFallback(line.text, { accent, rate, role: line.role, onEnd: advance }, token);
      };
      audio.src = `${import.meta.env.BASE_URL}audio/listening/${options.labId}-${idx}.mp3`;
      audio.playbackRate = Math.min(1.6, Math.max(0.6, rate));
      if ('preservesPitch' in audio) {
        (audio as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = true;
      }
      audio.onended = advance;
      audio.onerror = fallback;
      audio.play().catch(fallback);
    } else {
      speakFallback(line.text, { accent, rate, role: line.role, onEnd: advance }, token);
    }
  };

  playAt(0);
}
