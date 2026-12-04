import { SupportedLanguage } from '../types';

let currentUtterance: SpeechSynthesisUtterance | null = null;
let currentAudio: HTMLAudioElement | null = null;
let activeSessionId = 0;
let speakingActive = false;

const audioCache = new Map<string, string>();
const speakingListeners = new Set<(speaking: boolean) => void>();

function setSpeakingState(val: boolean) {
  speakingActive = val;
  speakingListeners.forEach((fn) => fn(val));
}

export function subscribeSpeaking(listener: (speaking: boolean) => void): () => void {
  speakingListeners.add(listener);
  return () => speakingListeners.delete(listener);
}

function cleanSpeechText(text: string): string {
  return text
    .replace(/[#*_`]/g, '')
    .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}]/gu, '')
    .trim();
}

async function getVoicesAsync(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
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
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    setSpeakingState(false);
    if (onEnd) onEnd();
    return;
  }

  if (sessionId !== activeSessionId) return;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleanText);
  currentUtterance = utterance;

  switch (lang) {
    case 'te':
      utterance.lang = 'te-IN';
      utterance.rate = 0.85;
      break;
    case 'hi':
      utterance.lang = 'hi-IN';
      utterance.rate = 0.9;
      break;
    case 'en':
    default:
      utterance.lang = 'en-IN';
      utterance.rate = 0.92;
      break;
  }

  const voices = await getVoicesAsync();
  if (sessionId !== activeSessionId) return;

  const langPrefix = utterance.lang.slice(0, 2).toLowerCase();
  const exactVoice = voices.find((v) => v.lang.toLowerCase() === utterance.lang.toLowerCase());
  const prefixVoice = voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const chosenVoice = exactVoice || prefixVoice;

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
  window.speechSynthesis.speak(utterance);
}

let ttsCooldownUntil = 0;

function matchesTargetScript(text: string, lang: SupportedLanguage): boolean {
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
  const playAudioUrl = (dataUrl: string) => {
    if (sessionId !== activeSessionId) return;
    const audio = new Audio(dataUrl);
    currentAudio = audio;

    audio.onended = () => {
      if (sessionId === activeSessionId) {
        currentAudio = null;
        setSpeakingState(false);
        if (onEnd) onEnd();
      }
    };

    audio.onerror = () => {
      if (sessionId === activeSessionId) {
        currentAudio = null;
        speakWithBrowserFallback(cleanText, lang, sessionId, onEnd);
      }
    };

    audio.play().catch(() => {
      if (sessionId === activeSessionId) {
        currentAudio = null;
        speakWithBrowserFallback(cleanText, lang, sessionId, onEnd);
      }
    });
  };

  const cachedUrl = audioCache.get(cacheKey);
  if (cachedUrl) {
    playAudioUrl(cachedUrl);
    return;
  }

  // If Gemini TTS is in quota cooldown and the text already matches the chosen language script,
  // speak directly with the browser voice without unnecessary network roundtrips.
  if (Date.now() < ttsCooldownUntil && matchesTargetScript(cleanText, lang)) {
    await speakWithBrowserFallback(cleanText, lang, sessionId, onEnd);
    return;
  }

  let textToSpeak = cleanText;

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleanText, language: lang }),
    });

    if (sessionId !== activeSessionId) return;

    if (res.ok) {
      const data = await res.json();
      if (data.cooldown) {
        const retryMs = typeof data.retryAfterMs === 'number' && data.retryAfterMs > 0 ? data.retryAfterMs : 60 * 60 * 1000;
        ttsCooldownUntil = Date.now() + retryMs;
      }
      if (typeof data.translatedText === 'string' && data.translatedText.trim()) {
        textToSpeak = data.translatedText.trim();
      }
      if (data.audioBase64) {
        const mime = data.mimeType || 'audio/wav';
        const dataUrl = `data:${mime};base64,${data.audioBase64}`;
        if (audioCache.size >= 25) {
          const oldestKey = audioCache.keys().next().value;
          if (oldestKey) audioCache.delete(oldestKey);
        }
        audioCache.set(cacheKey, dataUrl);
        playAudioUrl(dataUrl);
        return;
      }
    }
  } catch {
    // Fall back silently to browser speech synthesis
  }

  if (sessionId !== activeSessionId) return;
  await speakWithBrowserFallback(textToSpeak, lang, sessionId, onEnd);
}

export function stopSpeaking() {
  activeSessionId++;
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // ignore
    }
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    currentUtterance = null;
  }
  setSpeakingState(false);
}

export function isSpeaking(): boolean {
  if (speakingActive) return true;
  if (currentAudio && !currentAudio.paused) return true;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    return window.speechSynthesis.speaking;
  }
  return false;
}
