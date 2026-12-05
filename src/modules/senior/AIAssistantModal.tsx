import React, { useState, useEffect, useRef } from 'react';
import { Bot, Send, Volume2, VolumeX, Mic, MicOff, AlertCircle, X } from 'lucide-react';
import { SupportedLanguage } from '../../types';
import { storageService } from '../../services/storageService';
import { getTranslation } from '../../utils/translations';
import { speakText, stopSpeaking, subscribeSpeaking, isSpeaking, getBcp47LanguageTag } from '../../utils/speechUtils';
import {
  getCareMitraLocalizedCopy,
  getCareMitraQuickPrompts,
  getCareMitraWelcomeText,
  getLocalizedCareMitraFallback,
  mapSpeechRecognitionError,
} from '../../utils/careMitraHelpers';

interface AIAssistantModalProps {
  seniorId: string;
  language: SupportedLanguage;
  onLanguageChange: (lang: SupportedLanguage) => void;
  onClose: () => void;
  highContrast: boolean;
}

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

function getSpeechRecognitionCtor(): (new () => any) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => any;
    webkitSpeechRecognition?: new () => any;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export const AIAssistantModal: React.FC<AIAssistantModalProps> = ({
  seniorId,
  language,
  onLanguageChange,
  onClose,
  highContrast,
}) => {
  const t = getTranslation(language);
  const copy = getCareMitraLocalizedCopy(language);
  const quickPrompts = getCareMitraQuickPrompts(language);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(() => isSpeaking());
  const [speechSupported, setSpeechSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: getCareMitraWelcomeText(language),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const recognitionRef = useRef<any>(null);
  const sendingRef = useRef(false);
  const mountedRef = useRef(true);
  const chatAbortRef = useRef<AbortController | null>(null);
  const endOfMessagesRef = useRef<HTMLDivElement | null>(null);

  const stopActiveRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort?.();
      } catch {
        // ignore abort errors
      }
      recognitionRef.current = null;
    }
    if (mountedRef.current) {
      setIsListening(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    setSpeechSupported(Boolean(getSpeechRecognitionCtor()));
    const unsub = subscribeSpeaking(setSpeaking);
    return () => {
      mountedRef.current = false;
      unsub();
      stopActiveRecognition();
      if (chatAbortRef.current) {
        chatAbortRef.current.abort();
        chatAbortRef.current = null;
      }
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    setMessages([
      {
        id: 'welcome',
        sender: 'assistant',
        text: getCareMitraWelcomeText(language),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setVoiceError(null);
    stopActiveRecognition();
  }, [seniorId]);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === 'welcome' ? { ...m, text: getCareMitraWelcomeText(language) } : m))
    );
  }, [language]);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopActiveRecognition();
        stopSpeaking();
        onClose();
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handleSelectVoiceLanguage = (nextLang: SupportedLanguage) => {
    stopActiveRecognition();
    stopSpeaking();
    setVoiceError(null);
    onLanguageChange(nextLang);
    speakText(getCareMitraWelcomeText(nextLang), nextLang);
  };

  const handleSend = async (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || loading || sendingRef.current) return;

    sendingRef.current = true;
    setVoiceError(null);

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome' && !m.id.startsWith('err-'))
      .slice(-8)
      .map((m) => ({ sender: m.sender, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (textToSend === undefined) {
      setInput('');
    }
    setLoading(true);

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    chatAbortRef.current = controller;

    try {
      const reply = await storageService.askAIAssistant(seniorId, query, language, historyPayload, {
        timeoutMs: 22000,
        signal: controller?.signal,
      });

      if (!mountedRef.current) return;

      const assistantMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: 'assistant',
        text: reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      speakText(reply, language);
    } catch (e: any) {
      if (!mountedRef.current || e?.code === 'ABORTED') return;
      const errText = getLocalizedCareMitraFallback(e, language);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'assistant',
          text: errText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
      }
      sendingRef.current = false;
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  };

  const handleVoiceInput = () => {
    setVoiceError(null);

    const SpeechRecognition = getSpeechRecognitionCtor();
    if (!SpeechRecognition) {
      setSpeechSupported(false);
      setVoiceError(copy.micUnsupported);
      return;
    }

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        stopActiveRecognition();
      }
      setIsListening(false);
      return;
    }

    stopSpeaking();
    stopActiveRecognition();

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.lang = getBcp47LanguageTag(language);
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        if (mountedRef.current) {
          setIsListening(true);
        }
      };

      recognition.onresult = (event: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => {
        const transcript = event?.results?.[0]?.[0]?.transcript?.trim() || '';
        stopActiveRecognition();
        if (!mountedRef.current) return;
        if (!transcript) {
          setVoiceError(mapSpeechRecognitionError('no-speech', language));
          return;
        }
        setInput(transcript);
        handleSend(transcript);
      };

      recognition.onerror = (event: { error?: string }) => {
        const errorCode = event?.error;
        stopActiveRecognition();
        if (!mountedRef.current || errorCode === 'aborted') return;
        setVoiceError(mapSpeechRecognitionError(errorCode, language));
      };

      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
        if (mountedRef.current) {
          setIsListening(false);
        }
      };

      recognition.start();
    } catch {
      stopActiveRecognition();
      setVoiceError(mapSpeechRecognitionError(undefined, language));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-assistant-title"
    >
      <div
        className={`w-full max-w-2xl rounded-3xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden ${
          highContrast ? 'bg-black border-2 border-yellow-400 text-yellow-300' : 'bg-white text-slate-900'
        }`}
      >
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-emerald-700 text-white">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center">
              <Bot className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 id="ai-assistant-title" className="text-lg sm:text-xl font-bold">
                {t.aiAssistantTitle}
              </h3>
              <p className="text-xs text-emerald-100">{copy.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Voice Language Selector inside CareMitra */}
            <div className="flex rounded-xl p-0.5 bg-black/20 border border-white/15">
              {(['te', 'hi', 'en'] as SupportedLanguage[]).map((langCode) => (
                <button
                  key={langCode}
                  type="button"
                  onClick={() => handleSelectVoiceLanguage(langCode)}
                  className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    language === langCode
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-emerald-50 hover:bg-white/10'
                  }`}
                >
                  {langCode === 'te' ? 'తెలుగు' : langCode === 'hi' ? 'हिन्दी' : 'English'}
                </button>
              ))}
            </div>

            {speaking && (
              <button
                type="button"
                onClick={() => stopSpeaking()}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <VolumeX className="w-4 h-4" />
                <span>{t.speaking}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                stopActiveRecognition();
                stopSpeaking();
                onClose();
              }}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
              aria-label="Close assistant"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] p-4 rounded-2xl text-sm sm:text-base leading-relaxed ${
                  m.sender === 'user'
                    ? 'bg-emerald-600 text-white rounded-br-none'
                    : m.id.startsWith('err-')
                    ? 'bg-amber-50 text-amber-950 rounded-bl-none border border-amber-200'
                    : 'bg-slate-100 text-slate-800 rounded-bl-none border border-slate-200'
                }`}
              >
                <p className="font-medium whitespace-pre-wrap">{m.text}</p>
                {m.sender === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => speakText(m.text, language)}
                    className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 bg-white px-2.5 py-1 rounded-lg border border-slate-200"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{t.voiceReadOut}</span>
                  </button>
                )}
              </div>
              <span className="text-xs text-slate-400 mt-1 px-1 tabular-nums">{m.timestamp}</span>
            </div>
          ))}

          {loading && (
            <div
              role="status"
              aria-live="polite"
              className="p-3 rounded-2xl bg-slate-100 w-fit text-xs font-semibold text-slate-600"
            >
              {copy.reviewing}
            </div>
          )}
          <div ref={endOfMessagesRef} />
        </div>

        <div className="p-3 bg-slate-50 border-t border-slate-200 overflow-x-auto flex gap-2">
          {quickPrompts.map((q, idx) => (
            <button
              key={idx}
              type="button"
              disabled={loading}
              onClick={() => handleSend(q)}
              className="shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-50 disabled:opacity-50 border border-slate-300 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
            >
              {q}
            </button>
          ))}
        </div>

        <div className="p-4 border-t border-slate-200 bg-white">
          {isListening && (
            <div
              role="status"
              aria-live="polite"
              className="mb-2.5 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800"
            >
              {copy.micListeningHint}
            </div>
          )}

          {voiceError && (
            <div
              role="alert"
              className="mb-2.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 flex items-center justify-between gap-2"
            >
              <span>{voiceError}</span>
              <button
                type="button"
                onClick={() => setVoiceError(null)}
                className="underline shrink-0"
              >
                OK
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={handleVoiceInput}
              disabled={loading}
              aria-pressed={isListening}
              aria-label={isListening ? copy.micStopLabel : copy.micStartLabel}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl font-bold transition-colors disabled:opacity-50 ${
                isListening
                  ? 'bg-red-600 text-white'
                  : speechSupported
                  ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800'
                  : 'bg-slate-100 text-slate-500'
              }`}
              title={isListening ? copy.micStopLabel : copy.micStartLabel}
            >
              {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.aiPlaceholder}
              className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm sm:text-base focus:outline-none focus:border-emerald-600 text-slate-900 bg-white"
            />

            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label={copy.sendLabel}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold transition-colors"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>

          <div className="mt-2.5 flex items-start gap-1.5 text-xs text-slate-500 font-medium">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>{t.aiDisclaimer}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
