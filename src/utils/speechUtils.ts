import { SupportedLanguage } from '../types';
import { storageService } from '../services/storageService';

interface CachedAudioEntry {
  audioBase64: string;
  mimeType: string;
  translatedText: string;
}

let currentUtterance: SpeechSynthesisUtterance | null = null;
let currentAudio: HTMLAudioElement | null = null;
let currentObjectUrl: string | null = null;
let activeAbortController: AbortController | null = null;
let activeSessionId = 0;
let speakingActive = false;
let ttsCooldownUntil = 0;

const audioCache = new Map<string, CachedAudioEntry>();
const speakingListeners = new Set<(speaking: boolean) => void>();

function setSpeakingState(val: boolean) {
  speakingActive = val;
  speakingListeners.forEach((fn) => fn(val));
}

function revokeCurrentObjectUrl() {
  if (currentObjectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(currentObjectUrl);
    } catch {
      // ignore cleanup error
    }
  }
  currentObjectUrl = null;
}

export function subscribeSpeaking(listener: (speaking: boolean) => void): () => void {
  speakingListeners.add(listener);
  return () => speakingListeners.delete(listener);
}

export function cleanSpeechText(text: string): string {
  return text
    .replace(/[#*_`]/g, '')
    .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}]/gu, '')
    .trim();
}

export function isBrowserSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function getBcp47LanguageTag(lang: SupportedLanguage): string {
  if (lang === 'te') return 'te-IN';
  if (lang === 'hi') return 'hi-IN';
  return 'en-IN';
}

export function selectBestBrowserVoice<T extends { lang: string; default?: boolean; localService?: boolean }>(
  voices: T[],
  lang: SupportedLanguage
): T | undefined {
  if (!voices || voices.length === 0) return undefined;
  const target = getBcp47LanguageTag(lang).toLowerCase();
  const prefix = target.slice(0, 2);

  return (
    voices.find((v) => v.lang.toLowerCase() === target) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(`${prefix}-`)) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ||
    undefined
  );
}

export function decodeBase64AudioToBytes(base64Input: string): Uint8Array | null {
  if (!base64Input || typeof base64Input !== 'string') return null;
  let normalized = base64Input.trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!normalized) return null;

  const mod = normalized.length % 4;
  if (mod === 1) return null;
  if (mod > 0) {
    normalized = normalized.padEnd(normalized.length + (4 - mod), '=');
  }

  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) {
    return null;
  }

  try {
    if (typeof atob === 'function') {
      const binary = atob(normalized);
      if (!binary.length) return null;
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes;
    }
    const buf = Buffer.from(normalized, 'base64');
    return buf.length > 0 ? new Uint8Array(buf) : null;
  } catch {
    return null;
  }
}

function createAudioPlaybackSource(
  audioBase64: string,
  mimeType: string
): { src: string; isObjectUrl: boolean } | null {
  const bytes = decodeBase64AudioToBytes(audioBase64);
  if (!bytes) return null;

  if (
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy], { type: mimeType || 'audio/wav' });
    return {
      src: URL.createObjectURL(blob),
      isObjectUrl: true,
    };
  }

  const normalized = audioBase64.trim().replace(/\s+/g, '');
  return {
    src: `data:${mimeType || 'audio/wav'};base64,${normalized}`,
    isObjectUrl: false,
  };
}

async function getVoicesAsync(): Promise<SpeechSynthesisVoice[]> {
  if (!isBrowserSpeechSynthesisSupported()) return [];
  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) return existing;

  return new Promise((resolve) => {
    let resolved = false;
    const finish = () => {
      if (!resolved) {
        resolved = true;
        window.speechSynthesis.removeEventListener('voiceschanged', finish);
        resolve(window.speechSynthesis.getVoices());
      }
    };
    window.speechSynthesis.addEventListener('voiceschanged', finish);
    setTimeout(finish, 450);
  });
}

async function speakWithBrowserFallback(
  cleanText: string,
  lang: SupportedLanguage,
  sessionId: number,
  onEnd?: () => void
) {
  if (!isBrowserSpeechSynthesisSupported()) {
    if (sessionId === activeSessionId) {
      setSpeakingState(false);
    }
    if (onEnd) onEnd();
    return;
  }

  if (sessionId !== activeSessionId) return;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleanText);
  currentUtterance = utterance;
  utterance.lang = getBcp47LanguageTag(lang);
  utterance.rate = lang === 'te' ? 0.85 : lang === 'hi' ? 0.9 : 0.92;

  const voices = await getVoicesAsync();
  if (sessionId !== activeSessionId) return;

  const chosenVoice = selectBestBrowserVoice(voices, lang);
  if (chosenVoice) {
    utterance.voice = chosenVoice;
  }

  utterance.onend = () => {
    if (sessionId === activeSessionId) {
      currentUtterance = null;
      setSpeakingState(false);
      if (onEnd) onEnd();
    }
  };

  utterance.onerror = () => {
    if (sessionId === activeSessionId) {
      currentUtterance = null;
      setSpeakingState(false);
      if (onEnd) onEnd();
    }
  };

  setSpeakingState(true);
  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    if (sessionId === activeSessionId) {
      currentUtterance = null;
      setSpeakingState(false);
    }
    if (onEnd) onEnd();
  }
}

export function matchesTargetScript(text: string, lang: SupportedLanguage): boolean {
  if (lang === 'te') return /[\u0C00-\u0C7F]/.test(text);
  if (lang === 'hi') return /[\u0900-\u097F]/.test(text);
  return true;
}

export async function speakText(text: string, lang: SupportedLanguage = 'en', onEnd?: () => void) {
  stopSpeaking();
  const sessionId = ++activeSessionId;

  const cleanText = cleanSpeechText(text);
  if (!cleanText) {
    if (onEnd) onEnd();
    return;
  }

  setSpeakingState(true);

  const cacheKey = `${lang}::${cleanText}`;

  const playCachedEntry = (entry: CachedAudioEntry) => {
    if (sessionId !== activeSessionId) return;
    if (typeof Audio === 'undefined') {
      speakWithBrowserFallback(entry.translatedText || cleanText, lang, sessionId, onEnd);
      return;
    }

    const playbackSource = createAudioPlaybackSource(entry.audioBase64, entry.mimeType);
    if (!playbackSource) {
      audioCache.delete(cacheKey);
      speakWithBrowserFallback(entry.translatedText || cleanText, lang, sessionId, onEnd);
      return;
    }

    revokeCurrentObjectUrl();
    if (playbackSource.isObjectUrl) {
      currentObjectUrl = playbackSource.src;
    }

    const audio = new Audio(playbackSource.src);
    currentAudio = audio;

    audio.onended = () => {
      if (sessionId === activeSessionId) {
        currentAudio = null;
        revokeCurrentObjectUrl();
        setSpeakingState(false);
        if (onEnd) onEnd();
      }
    };

    audio.onerror = () => {
      if (sessionId === activeSessionId) {
        currentAudio = null;
        revokeCurrentObjectUrl();
        audioCache.delete(cacheKey);
        speakWithBrowserFallback(entry.translatedText || cleanText, lang, sessionId, onEnd);
      }
    };

    audio.play().catch(() => {
      if (sessionId === activeSessionId) {
        currentAudio = null;
        revokeCurrentObjectUrl();
        audioCache.delete(cacheKey);
        speakWithBrowserFallback(entry.translatedText || cleanText, lang, sessionId, onEnd);
      }
    });
  };

  const cachedEntry = audioCache.get(cacheKey);
  if (cachedEntry) {
    playCachedEntry(cachedEntry);
    return;
  }

  // If Gemini TTS is in quota cooldown and text already matches the chosen script,
  // speak directly with the browser voice without unnecessary network roundtrips.
  if (Date.now() < ttsCooldownUntil && matchesTargetScript(cleanText, lang)) {
    await speakWithBrowserFallback(cleanText, lang, sessionId, onEnd);
    return;
  }

  let textToSpeak = cleanText;

  if (storageService.isAuthenticated()) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeAbortController = controller;

    try {
      const data = await storageService.synthesizeSpeech(cleanText, lang, {
        timeoutMs: 18000,
        signal: controller?.signal,
      });

      if (activeAbortController === controller) {
        activeAbortController = null;
      }
      if (sessionId !== activeSessionId) return;

      if (data.cooldown) {
        const retryMs =
          typeof data.retryAfterMs === 'number' && data.retryAfterMs > 0
            ? data.retryAfterMs
            : 60 * 60 * 1000;
        ttsCooldownUntil = Date.now() + retryMs;
      }
      if (typeof data.translatedText === 'string' && data.translatedText.trim()) {
        textToSpeak = data.translatedText.trim();
      }
      if (data.audioBase64) {
        const entry: CachedAudioEntry = {
          audioBase64: data.audioBase64,
          mimeType: data.mimeType || 'audio/wav',
          translatedText: textToSpeak,
        };
        if (audioCache.size >= 25) {
          const oldestKey = audioCache.keys().next().value;
          if (oldestKey) audioCache.delete(oldestKey);
        }
        audioCache.set(cacheKey, entry);
        playCachedEntry(entry);
        return;
      }
    } catch {
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
      // Fall back to browser speech synthesis below
    }
  }

  if (sessionId !== activeSessionId) return;
  await speakWithBrowserFallback(textToSpeak, lang, sessionId, onEnd);
}

export function stopSpeaking() {
  activeSessionId++;
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {
      // ignore
    }
    activeAbortController = null;
  }
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // ignore
    }
    currentAudio = null;
  }
  revokeCurrentObjectUrl();
  if (isBrowserSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
    currentUtterance = null;
  }
  setSpeakingState(false);
}

export function isSpeaking(): boolean {
  if (speakingActive) return true;
  if (currentAudio && !currentAudio.paused) return true;
  if (isBrowserSpeechSynthesisSupported()) {
    return window.speechSynthesis.speaking;
  }
  return false;
}

export function resetSpeechUtilsForTest(): void {
  stopSpeaking();
  audioCache.clear();
  ttsCooldownUntil = 0;
}
