import { SupportedLanguage } from '../types';

export function getCareMitraWelcomeText(lang: SupportedLanguage): string {
  if (lang === 'te') {
    return 'నమస్కారం! నేను మీ కేర్ మిత్రను. ఈరోజు మందుల సమయాలు, డాక్టర్ అపాయింట్‌మెంట్ లేదా వాలంటీర్ సహాయం గురించి ఏదైనా నన్ను అడగండి.';
  }
  if (lang === 'hi') {
    return 'नमस्ते! मैं आपका केयर मित्र हूँ। आज की दवाएं, डॉक्टर का समय या स्वयंसेवक सहायता के बारे में कुछ भी पूछें।';
  }
  return 'Namaskaram! I am CareMitra, your personal elder companion. Ask me about your medicine timings, doctor appointments, or volunteer help anytime.';
}

export function getCareMitraQuickPrompts(lang: SupportedLanguage): string[] {
  if (lang === 'te') {
    return [
      'ఈరోజు నేను ఏ మందులు వేసుకోవాలి?',
      'డాక్టర్ అపాయింట్‌మెంట్ వివరాలు చెప్పండి',
      'నా అత్యవసర కాంటాక్టులు ఎవరు?',
      'ఈరోజు నా ఆరోగ్య చెక్-ఇన్ స్థితి ఏమిటి?',
    ];
  }
  if (lang === 'hi') {
    return [
      'आज मुझे कौन सी दवाएं लेनी हैं?',
      'डॉक्टर के बारे में जानकारी बताएं',
      'मेरे आपातकालीन संपर्क कौन हैं?',
      'आज का हालचाल रिकॉर्ड क्या है?',
    ];
  }
  return [
    'What medicines do I take today?',
    'Who is my primary doctor?',
    'List my emergency contacts',
    'Summarize my latest wellness check-in',
  ];
}

export function getCareMitraLocalizedCopy(lang: SupportedLanguage) {
  if (lang === 'te') {
    return {
      subtitle: 'తెలుగు వాయిస్ & మందుల సహాయకుడు',
      reviewing: 'మీ వివరాలను పరిశీలిస్తోంది...',
      micStartLabel: 'మీ ప్రశ్నను మాట్లాడండి',
      micStopLabel: 'వినడం ఆపండి',
      micUnsupported:
        'ఈ బ్రౌజర్‌లో వాయిస్ టైపింగ్ అందుబాటులో లేదు. మీరు కింద టైప్ చేయవచ్చు లేదా త్వరిత ప్రశ్నను నొక్కండి.',
      micListeningHint: 'వింటోంది... తెలుగులో స్పష్టంగా మాట్లాడండి.',
      sendLabel: 'సందేశం పంపండి',
    };
  }
  if (lang === 'hi') {
    return {
      subtitle: 'हिन्दी आवाज़ और दवा सहायक',
      reviewing: 'आपकी जानकारी देखी जा रही है...',
      micStartLabel: 'अपना प्रश्न बोलें',
      micStopLabel: 'सुनना बंद करें',
      micUnsupported:
        'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है। आप नीचे टाइप कर सकते हैं या त्वरित प्रश्न चुन सकते हैं।',
      micListeningHint: 'सुन रहा है... कृपया स्पष्ट बोलें।',
      sendLabel: 'संदेश भेजें',
    };
  }
  return {
    subtitle: 'English Voice & Schedule Companion',
    reviewing: 'Reviewing your records...',
    micStartLabel: 'Speak your question',
    micStopLabel: 'Stop listening',
    micUnsupported:
      'Voice input is not supported in this browser. Please type your question or tap a quick prompt below.',
    micListeningHint: 'Listening... Please speak clearly.',
    sendLabel: 'Send message',
  };
}

export function mapSpeechRecognitionError(errorCode: string | undefined, lang: SupportedLanguage): string {
  const code = (errorCode || '').toLowerCase();

  if (code === 'not-allowed' || code === 'service-not-allowed') {
    if (lang === 'te') {
      return 'మైక్రోఫోన్ అనుమతి నిరాకరించబడింది. దయచేసి బ్రౌజర్ సెట్టింగ్స్‌లో మైక్ అనుమతి ఇవ్వండి లేదా కింద టైప్ చేయండి.';
    }
    if (lang === 'hi') {
      return 'माइक्रोफ़ोन की अनुमति अस्वीकार कर दी गई है। कृपया ब्राउज़र सेटिंग्स में अनुमति दें या नीचे टाइप करें।';
    }
    return 'Microphone permission was denied. Please allow microphone access in your browser settings or type your question below.';
  }

  if (code === 'audio-capture') {
    if (lang === 'te') {
      return 'మైక్రోఫోన్ కనుగొనబడలేదు. దయచేసి మీ పరికరం మైక్‌ను తనిఖీ చేయండి లేదా టైప్ చేయండి.';
    }
    if (lang === 'hi') {
      return 'कोई माइक्रोफ़ोन नहीं मिला। कृपया अपने डिवाइस का माइक जांचें या नीचे टाइप करें।';
    }
    return 'No microphone was detected. Please check your device microphone or type your question below.';
  }

  if (code === 'no-speech') {
    if (lang === 'te') {
      return 'మాటలు వినిపించలేదు. దయచేసి మైక్ దగ్గరగా మాట్లాడండి లేదా టైప్ చేయండి.';
    }
    if (lang === 'hi') {
      return 'कोई आवाज़ सुनाई नहीं दी। कृपया फिर से स्पष्ट बोलें या नीचे टाइप करें।';
    }
    return 'No speech was heard. Please tap the microphone and speak clearly, or type below.';
  }

  if (code === 'network') {
    if (lang === 'te') {
      return 'వాయిస్ గుర్తింపుకు ఇంటర్నెట్ సమస్య ఉంది. దయచేసి టైప్ చేసి అడగండి.';
    }
    if (lang === 'hi') {
      return 'वॉइस पहचान के लिए नेटवर्क समस्या है। कृपया नीचे टाइप करके पूछें।';
    }
    return 'Network error during speech recognition. Please type your question below.';
  }

  if (lang === 'te') {
    return 'వాయిస్ ఇన్‌పుట్ ప్రారంభించలేకపోయాము. దయచేసి మీ ప్రశ్నను టైప్ చేయండి.';
  }
  if (lang === 'hi') {
    return 'वॉइस इनपुट शुरू नहीं हो सका। कृपया अपना प्रश्न नीचे टाइप करें।';
  }
  return 'Could not start voice input. Please type your question below.';
}

export function getLocalizedCareMitraFallback(
  err: { status?: number; code?: string; message?: string } | undefined,
  lang: SupportedLanguage
): string {
  const status = err?.status;
  const code = err?.code;

  if (status === 429 || code === 'RATE_LIMITED') {
    if (lang === 'te') {
      return 'కేర్ మిత్ర AI ప్రస్తుతం ఎక్కువ వినియోగంలో ఉంది. దయచేసి కొద్దిసేపటి తర్వాత మళ్ళీ ప్రయత్నించండి. అత్యవసరమైతే డాష్‌బోర్డ్‌లోని ఎర్రటి SOS బటన్ నొక్కండి లేదా 108 కు కాల్ చేయండి.';
    }
    if (lang === 'hi') {
      return 'केयर मित्र AI अभी अधिक उपयोग के कारण व्यस्त है। कृपया थोड़ी देर बाद फिर प्रयास करें। आपात स्थिति में लाल SOS बटन दबाएं या 108 पर कॉल करें।';
    }
    return 'CareMitra AI is temporarily busy due to high demand. Please wait a moment and try again, or use the red SOS button / call 108 for urgent help.';
  }

  if (status === 504 || code === 'AI_TIMEOUT') {
    if (lang === 'te') {
      return 'సమాధానం రావడానికి ఎక్కువ సమయం పట్టింది. దయచేసి మళ్ళీ ప్రయత్నించండి లేదా డాష్‌బోర్డ్‌లో మీ మందుల వివరాలు చూడండి.';
    }
    if (lang === 'hi') {
      return 'जवाब आने में समय लग गया। कृपया फिर से प्रयास करें या डैशबोर्ड पर अपनी दवाएं देखें।';
    }
    return 'CareMitra AI took too long to respond. Please try again, or check your medicines directly on the dashboard.';
  }

  if (err?.message && !/^Request failed \(\d+\)$/.test(err.message)) {
    return err.message;
  }

  if (lang === 'te') {
    return 'కేర్ మిత్ర AI సేవ ప్రస్తుతం అందుబాటులో లేదు. మీరు డాష్‌బోర్డ్‌లో మందులు చూడవచ్చు లేదా అత్యవసరమైతే SOS / 108 ఉపయోగించవచ్చు.';
  }
  if (lang === 'hi') {
    return 'केयर मित्र AI सेवा अभी उपलब्ध नहीं है। आप डैशबोर्ड पर दवाएं देख सकते हैं या आपातकाल में SOS / 108 का उपयोग कर सकते हैं।';
  }
  return 'CareMitra AI service is currently unavailable. Please view your schedule on the dashboard or call your caregiver / 108 in an emergency.';
}
