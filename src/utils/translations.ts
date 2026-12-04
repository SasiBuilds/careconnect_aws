import { SupportedLanguage } from '../types';

export const translations = {
  en: {
    appTitle: 'CareConnect',
    tagline: 'Compassionate Elder Care & Safety',
    seniorMode: 'Senior',
    caregiverMode: 'Caregiver',
    volunteerMode: 'Volunteer',
    
    // Navigation
    navHome: 'Home',
    navMeds: 'Medicines',
    navSOS: 'Emergency SOS',
    navCheckIn: 'Check-in',
    navFamily: 'Family Feed',
    navAI: 'Care Companion',
    
    // Accessibility / Voice
    voiceReadOut: 'Read Out',
    speaking: 'Speaking...',
    highContrast: 'High Contrast',
    textSize: 'Text Size',
    
    // SOS
    sosButtonLabel: 'EMERGENCY SOS',
    sosHoldPrompt: 'Hold for 3 seconds to send emergency alert',
    sosSending: 'Sending Emergency Alert to Contacts...',
    sosDelivered: 'Alert Delivered to Contacts',
    sosCaregiverAcknowledged: 'Help Acknowledged!',
    sosCaregiverOnWay: 'is on the way to help you',
    sosCancelPrompt: 'Tap if pressed by mistake',
    sosCancelled: 'SOS Alert Cancelled',
    sosDispatchingSms: 'Sending high-priority SMS via Gateway...',
    sosLocating: 'Sharing GPS Location & Battery status...',
    
    // Medicines
    todayMeds: "Today's Medicines",
    morning: 'Morning',
    afternoon: 'Afternoon',
    evening: 'Evening',
    night: 'Night',
    beforeFood: 'Before Food',
    afterFood: 'After Food',
    withFood: 'With Food',
    takePill: 'Mark as Taken',
    pillTaken: 'Taken',
    pillSkipped: 'Skip',
    missedAlert: 'Missed Dose — Alerting Caregiver',
    pillsRemaining: 'left in box',
    refillNeeded: 'Refill Needed Soon',
    
    // Check-in
    checkInTitle: 'How are you feeling today?',
    checkInGreat: 'Feeling Great',
    checkInOkay: 'A Bit Tired',
    checkInUnwell: 'Feeling Unwell',
    checkInSaved: 'Check-in recorded! Family notified.',
    checkInUnwellAlert: 'Caregiver has been alerted that you are unwell.',
    
    // Family Feed
    familyTitle: 'Family Messages & Photos',
    noFamilyPosts: 'No new posts from family yet.',
    sendLove: 'Send Love',
    
    // AI Assistant
    aiAssistantTitle: 'CareMitra AI Companion',
    aiPlaceholder: 'Ask about your medicines, contacts, or doctor...',
    aiVoiceListen: 'Listening...',
    aiDisclaimer: 'CareMitra provides schedule reminders and information. For medical diagnoses or prescription changes, always consult your physician.',
    
    // Caregiver
    caregiverTitle: 'Caregiver Command Dashboard',
    activeSenior: 'Monitored Senior',
    medAdherenceRate: '7-Day Adherence',
    lastCheckIn: 'Last Check-In',
    batteryLevel: 'Battery Level',
    imOnMyWay: "I'm On My Way",
    callSenior: 'Call Senior',
    callAmbulance: 'Call Ambulance (108/112)',
    generateInviteCode: 'Generate Link Code',
    enterInviteCode: 'Enter Senior Link Code',
    doctorSummary: 'Doctor Visit Summary',
    printReport: 'Print / Download Report',
    addNewMedicine: 'Add Prescription',
    activeSOSAlertBanner: 'CRITICAL EMERGENCY ALERT ACTIVE',

    // Volunteer
    volunteerTitle: 'Community Volunteer Desk',
    volunteerSubtitle: 'Verified neighborhood assistance & emergency backup response',
    volunteerRequestHelp: 'Request Volunteer Help',
    volunteerRequestSub: 'Verified neighbors can pick up medicines, groceries, or escort you to appointments',
    volunteerAcceptTask: 'Accept Request',
    volunteerStartTask: 'Start Assistance',
    volunteerCompleteTask: 'Mark Completed',
    volunteerOnDuty: 'Available for Nearby Help',
    volunteerOffDuty: 'Off Duty',
  },
  
  te: {
    appTitle: 'కేర్ కనెక్ట్',
    tagline: 'తల్లిదండ్రుల రక్షణ & శ్రద్ధ',
    seniorMode: 'పెద్దవారు',
    caregiverMode: 'సంరక్షకులు',
    volunteerMode: 'వాలంటీర్',
    
    // Navigation
    navHome: 'హోమ్',
    navMeds: 'మందులు',
    navSOS: 'అత్యవసర SOS',
    navCheckIn: 'క్షేమ సమాచారం',
    navFamily: 'కుటుంబం',
    navAI: 'కేర్ మిత్ర',
    
    // Accessibility / Voice
    voiceReadOut: 'చదవండి (వాయిస్)',
    speaking: 'చదువుతోంది...',
    highContrast: 'స్పష్టమైన రంగులు',
    textSize: 'అక్షరాల పరిమాణం',
    
    // SOS
    sosButtonLabel: 'అత్యవసర రక్షణ (SOS)',
    sosHoldPrompt: 'రక్షణ హెచ్చరిక పంపడానికి 3 సెకన్లు నొక్కి పట్టుకోండి',
    sosSending: 'కుటుంబ సభ్యులకు అత్యవసర సమాచారం పంపుతోంది...',
    sosDelivered: 'కుటుంబ సభ్యులకు చేరింది',
    sosCaregiverAcknowledged: 'సమాచారం అందింది!',
    sosCaregiverOnWay: 'మీకు సహాయం చేయడానికి బయలుదేరారు',
    sosCancelPrompt: 'పొరపాటున నొక్కితే ఇక్కడ తాకండి',
    sosCancelled: 'హెచ్చరిక రద్దు చేయబడింది',
    sosDispatchingSms: 'SMS ద్వారా అత్యవసర మెసేజ్ వెళ్తోంది...',
    sosLocating: 'మీ లొకేషన్ పంచుతోంది...',
    
    // Medicines
    todayMeds: 'ఈరోజు వేసుకోవాల్సిన మందులు',
    morning: 'ఉదయం',
    afternoon: 'మధ్యాహ్నం',
    evening: 'సాయంత్రం',
    night: 'రాత్రి',
    beforeFood: 'భోజనానికి ముందు',
    afterFood: 'భోజనం తర్వాత',
    withFood: 'భోజనంతో పాటు',
    takePill: 'వేసుకున్నాను',
    pillTaken: 'వేసుకున్నారు',
    pillSkipped: 'దాటవేయండి',
    missedAlert: 'మందు వేసుకోలేదు — కుటుంబానికి సమాచారం పంపబడుతోంది',
    pillsRemaining: 'మాత్రలు మిగిలి ఉన్నాయి',
    refillNeeded: 'మందులు అయిపోతున్నాయి',
    
    // Check-in
    checkInTitle: 'ఈరోజు మీ ఆరోగ్యం ఎలా ఉంది?',
    checkInGreat: 'చాలా బాగున్నాను',
    checkInOkay: 'కొంచెం అలసటగా ఉంది',
    checkInUnwell: 'బాగోలేదు / నీరసంగా ఉంది',
    checkInSaved: 'సమాచారం నమోదయింది! పిల్లలకు అందింది.',
    checkInUnwellAlert: 'మీకు బాగోలేదని సంరక్షకులకు తెలియజేశాము.',
    
    // Family Feed
    familyTitle: 'కుటుంబ ఫోటోలు & శుభాకాంక్షలు',
    noFamilyPosts: 'కుటుంబ సందేశాలు లేవు.',
    sendLove: 'ఆశీస్సులు',
    
    // AI Assistant
    aiAssistantTitle: 'కేర్ మిత్ర సహాయకుడు',
    aiPlaceholder: 'మీ మందులు లేదా డాక్టర్ సమయం గురించి అడగండి...',
    aiVoiceListen: 'వింటోంది...',
    aiDisclaimer: 'కేర్ మిత్ర మీకు మందుల సమయాలు గుర్తుచేస్తుంది. చికిత్స సలహాల కోసం ఎల్లప్పుడూ డాక్టర్‌ను సంప్రదించండి.',
    
    // Caregiver
    caregiverTitle: 'సంరక్షకుల పర్యవేక్షణ డాష్‌బోర్డ్',
    activeSenior: 'పర్యవేక్షణలో ఉన్న పెద్దవారు',
    medAdherenceRate: '7 రోజుల మందుల శాతం',
    lastCheckIn: 'చివరి క్షేమ సమాచారం',
    batteryLevel: 'ఫోన్ బ్యాటరీ',
    imOnMyWay: 'నేను వస్తున్నాను (సమాచారం పంపు)',
    callSenior: 'ఫోన్ చేయండి',
    callAmbulance: 'అంబులెన్స్ (108/112)',
    generateInviteCode: 'లింక్ కోడ్ సృష్టించండి',
    enterInviteCode: 'సీనియర్ లింక్ కోడ్ నమోదు చేయండి',
    doctorSummary: 'డాక్టర్ కోసం నివేదిక',
    printReport: 'నివేదిక ప్రింట్ / డౌన్‌లోడ్',
    addNewMedicine: 'కొత్త ప్రిస్క్రిప్షన్ చేర్చండి',
    activeSOSAlertBanner: 'అత్యవసర రక్షణ అలర్ట్ క్రియాశీలకంగా ఉంది!',

    // Volunteer
    volunteerTitle: 'కమ్యూనిటీ వాలంటీర్ సేవలు',
    volunteerSubtitle: 'స్థానిక వాలంటీర్ల సహాయం మరియు అత్యవసర స్పందన',
    volunteerRequestHelp: 'వాలంటీర్ సహాయం కోరండి',
    volunteerRequestSub: 'మందులు తీసుకురావడం, కిరాణా లేదా ఆసుపత్రి సహాయం కోసం స్థానిక వాలంటీర్లను పిలవండి',
    volunteerAcceptTask: 'సహాయం అంగీకరించండి',
    volunteerStartTask: 'సహాయం ప్రారంభించండి',
    volunteerCompleteTask: 'పూర్తయిందిగా గుర్తించండి',
    volunteerOnDuty: 'సహాయానికి సిద్ధంగా ఉన్నారు',
    volunteerOffDuty: 'డ్యూటీలో లేరు',
  },
  
  hi: {
    appTitle: 'केयर कनेक्ट',
    tagline: 'बुजुर्गों की सुरक्षा और देखभाल',
    seniorMode: 'बुजुर्ग',
    caregiverMode: 'देखभालकर्ता',
    volunteerMode: 'स्वयंसेवक',
    
    // Navigation
    navHome: 'होम',
    navMeds: 'दवाइयां',
    navSOS: 'आपातकालीन SOS',
    navCheckIn: 'हालचाल',
    navFamily: 'परिवार',
    navAI: 'केयर मित्र',
    
    // Accessibility / Voice
    voiceReadOut: 'बोलकर सुनाएं',
    speaking: 'बोल रहा है...',
    highContrast: 'हाई कंट्रास्ट',
    textSize: 'अक्षर का आकार',
    
    // SOS
    sosButtonLabel: 'आपातकालीन सहायता (SOS)',
    sosHoldPrompt: 'आपातकालीन अलर्ट भेजने के लिए 3 सेकंड दबाए रखें',
    sosSending: 'संपर्कों को आपातकालीन संदेश भेजा जा रहा है...',
    sosDelivered: 'परिवार को संदेश पहुंच गया',
    sosCaregiverAcknowledged: 'सहायता पुष्टि हो गई!',
    sosCaregiverOnWay: 'आपकी मदद के लिए निकल चुके हैं',
    sosCancelPrompt: 'गलती से दबा हो तो यहां टैप करें',
    sosCancelled: 'अलर्ट रद्द कर दिया गया',
    sosDispatchingSms: 'SMS द्वारा आपातकालीन संदेश जा रहा है...',
    sosLocating: 'स्थान साझा किया जा रहा है...',
    
    // Medicines
    todayMeds: 'आज की दवाइयां',
    morning: 'सुबह',
    afternoon: 'दोपहर',
    evening: 'शाम',
    night: 'रात',
    beforeFood: 'खाने से पहले',
    afterFood: 'खाने के बाद',
    withFood: 'खाने के साथ',
    takePill: 'दवा ले ली',
    pillTaken: 'ले ली गई',
    pillSkipped: 'छोड़ें',
    missedAlert: 'दवा छूट गई — देखभालकर्ता को सूचना भेजी जा रही है',
    pillsRemaining: 'गोलियां बची हैं',
    refillNeeded: 'दवा जल्द मंगवाएं',
    
    // Check-in
    checkInTitle: 'आज आप कैसा महसूस कर रहे हैं?',
    checkInGreat: 'बहुत अच्छा',
    checkInOkay: 'थोड़ी थकान',
    checkInUnwell: 'तबीयत ठीक नहीं',
    checkInSaved: 'हालचाल दर्ज हुआ! परिवार को बता दिया गया।',
    checkInUnwellAlert: 'तबीयत ठीक न होने की सूचना परिवार को भेज दी गई है।',
    
    // Family Feed
    familyTitle: 'पारिवारिक फोटो और संदेश',
    noFamilyPosts: 'परिवार से कोई नया संदेश नहीं है।',
    sendLove: 'प्यार और आशीर्वाद',
    
    // AI Assistant
    aiAssistantTitle: 'केयर मित्र सहायक',
    aiPlaceholder: 'अपनी दवा या डॉक्टर के बारे में पूछें...',
    aiVoiceListen: 'सुन रहा है...',
    aiDisclaimer: 'केयर मित्र दवा का समय याद दिलाता है। किसी भी चिकित्सीय परामर्श के लिए हमेशा अपने डॉक्टर से मिलें।',
    
    // Caregiver
    caregiverTitle: 'देखभालकर्ता डैशबोर्ड',
    activeSenior: 'निगरानी में वरिष्ठजन',
    medAdherenceRate: '7-दिन दवा नियमितता',
    lastCheckIn: 'अंतिम हालचाल',
    batteryLevel: 'बैटरी स्तर',
    imOnMyWay: 'मैं रास्ते में हूँ (सूचित करें)',
    callSenior: 'कॉल करें',
    callAmbulance: 'एम्बुलेंस (108/112)',
    generateInviteCode: 'लिंक कोड बनाएं',
    enterInviteCode: 'वरिष्ठ लिंक कोड दर्ज करें',
    doctorSummary: 'डॉक्टर सारांश रिपोर्ट',
    printReport: 'रिपोर्ट प्रिंट / डाउनलोड करें',
    addNewMedicine: 'नई दवा जोड़ें',
    activeSOSAlertBanner: 'आपातकालीन अलर्ट सक्रिय है!',

    // Volunteer
    volunteerTitle: 'सामुदायिक स्वयंसेवक सेवा',
    volunteerSubtitle: 'सत्यापित पड़ोसी सहायता और आपातकालीन सहयोग',
    volunteerRequestHelp: 'स्वयंसेवक सहायता मांगें',
    volunteerRequestSub: 'सत्यापित स्वयंसेवक दवाइयां, किराना लाने या अस्पताल जाने में मदद कर सकते हैं',
    volunteerAcceptTask: 'अनुरोध स्वीकार करें',
    volunteerStartTask: 'सहायता शुरू करें',
    volunteerCompleteTask: 'पूर्ण चिह्नित करें',
    volunteerOnDuty: 'सहायता के लिए उपलब्ध',
    volunteerOffDuty: 'ड्यूटी से बाहर',
  }
};

export function getTranslation(lang: SupportedLanguage = 'en') {
  return translations[lang] || translations.en;
}
