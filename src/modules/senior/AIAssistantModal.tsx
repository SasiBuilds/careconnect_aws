import React, { useState, useEffect } from 'react';
import { Bot, Send, Volume2, VolumeX, Mic, MicOff, AlertCircle, X } from 'lucide-react';
import { SupportedLanguage } from '../../types';
import { storageService } from '../../services/storageService';
import { getTranslation } from '../../utils/translations';
import { speakText, stopSpeaking, subscribeSpeaking, isSpeaking } from '../../utils/speechUtils';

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

function getWelcomeText(lang: SupportedLanguage): string {
  if (lang === 'te') {
    return 'నమస్కారం! నేను మీ కేర్ మిత్రను. ఈరోజు మందుల సమయాలు, డాక్టర్ అపాయింట్‌మెంట్ లేదా వాలంటీర్ సహాయం గురించి ఏదైనా నన్ను అడగండి.';
  }
  if (lang === 'hi') {
    return 'नमस्ते! मैं आपका केयर मित्र हूँ। आज की दवाएं, डॉक्टर का समय या स्वयंसेवक सहायता के बारे में कुछ भी पूछें।';
  }
  return 'Namaskaram! I am CareMitra, your personal elder companion. Ask me about your medicine timings, doctor appointments, or volunteer help anytime.';
}

export const AIAssistantModal: React.FC<AIAssistantModalProps> = ({
  seniorId,
  language,
  onLanguageChange,
  onClose,
  highContrast,
}) => {
  const t = getTranslation(language);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speaking, setSpeaking] = useState(() => isSpeaking());
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: getWelcomeText(language),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  useEffect(() => {
    const unsub = subscribeSpeaking(setSpeaking);
    return () => unsub();
  }, []);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === 'welcome' ? { ...m, text: getWelcomeText(language) } : m))
    );
  }, [language]);

  const handleSelectVoiceLanguage = (nextLang: SupportedLanguage) => {
    stopSpeaking();
    onLanguageChange(nextLang);
    speakText(getWelcomeText(nextLang), nextLang);
  };

  const quickPrompts = language === 'te'
    ? [
        'రాత్రి ఏ మందులు వేసుకోవాలి?',
        'డాక్టర్ అపాయింట్‌మెంట్ ఎప్పుడు?',
        'టెల్మా 40 మాత్ర దేనికి?',
        'నా కుమార్తె ప్రియ ఫోన్ నంబర్ ఎంత?'
      ]
    : language === 'hi'
    ? [
        'रात को कौन सी दवाएं लेनी हैं?',
        'डॉक्टर से कब मिलना है?',
        'टेल्मा 40 दवा किसलिए है?',
        'बेटी प्रिया का फोन नंबर क्या है?'
      ]
    : [
        'What medicines do I take tonight?',
        'When is my next doctor appointment?',
        'What is Telma 40 tablet for?',
        "What is my daughter Priya's phone number?"
      ];

  const handleSend = async (textToSend?: string) => {
    const query = textToSend || input;
    if (!query.trim() || loading) return;

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const reply = await storageService.askAIAssistant(seniorId, query, language);
      const assistantMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: 'assistant',
        text: reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, assistantMsg]);

      speakText(reply, language);
    } catch (e) {
      console.error('AI assistant error:', e);
      const fallbackErr = language === 'te'
        ? 'నేను మీతోనే ఉన్నాను. దయచేసి మళ్ళీ అడగండి లేదా మీ కుటుంబ సభ్యులకు ఫోన్ చేయండి.'
        : language === 'hi'
        ? 'मैं आपके साथ हूँ। कृपया फिर से पूछें या परिवार को कॉल करें।'
        : 'I am here with you. Please ask your question again or call your family directly.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'assistant',
          text: fallbackErr,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      speakText(fallbackErr, language);
    } finally {
      setLoading(false);
    }
  };

  const handleVoiceInput = () => {
    if (typeof window === 'undefined') return;

    const SpeechRecognition = (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any }).SpeechRecognition
      || (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      return;
    }

    if (isListening) {
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = language === 'te' ? 'te-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
      setIsListening(false);
      handleSend(transcript);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognition.start();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className={`w-full max-w-2xl rounded-3xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden ${
        highContrast ? 'bg-black border-2 border-yellow-400 text-yellow-300' : 'bg-white text-slate-900'
      }`}>
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-emerald-700 text-white">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center">
              <Bot className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-bold">{t.aiAssistantTitle}</h3>
              <p className="text-xs text-emerald-100">
                {language === 'te'
                  ? 'తెలుగు వాయిస్ & మందుల సహాయకుడు'
                  : language === 'hi'
                  ? 'हिन्दी आवाज़ और दवा सहायक'
                  : 'English Voice & Schedule Companion'}
              </p>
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
                onClick={() => stopSpeaking()}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <VolumeX className="w-4 h-4" />
                <span>{t.speaking}</span>
              </button>
            )}
            <button
              onClick={() => {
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
                    : 'bg-slate-100 text-slate-800 rounded-bl-none border border-slate-200'
                }`}
              >
                <p className="font-medium whitespace-pre-wrap">{m.text}</p>
                {m.sender === 'assistant' && (
                  <button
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
            <div className="p-3 rounded-2xl bg-slate-100 w-fit text-xs font-semibold text-slate-600">
              Reviewing your records...
            </div>
          )}
        </div>

        <div className="p-3 bg-slate-50 border-t border-slate-200 overflow-x-auto flex gap-2">
          {quickPrompts.map((q, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(q)}
              className="shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-50 border border-slate-300 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
            >
              {q}
            </button>
          ))}
        </div>

        <div className="p-4 border-t border-slate-200 bg-white">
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
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl font-bold transition-colors ${
                isListening
                  ? 'bg-red-600 text-white'
                  : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800'
              }`}
              title="Speak your question"
            >
              {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.aiPlaceholder}
              className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm sm:text-base focus:outline-none focus:border-emerald-600"
            />

            <button
              type="submit"
              disabled={!input.trim() || loading}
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
