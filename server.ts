import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { dbService, getLocalISTDateString } from './server/database';
import { VolunteerTaskCategory, VolunteerTaskStatus, VolunteerTaskUrgency } from './src/types/index';

dotenv.config();

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json({ limit: '1mb' }));

// Initialize Google GenAI
const geminiApiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;
if (geminiApiKey) {
  ai = new GoogleGenAI({
    apiKey: geminiApiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isSafeHttpUrl(rawUrl?: string): boolean {
  if (!rawUrl) return true;
  if (rawUrl.startsWith('local:')) return true;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractActorId(req: express.Request, fallbackId?: string): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer careconnect-token-')) {
    const withoutPrefix = authHeader.replace('Bearer careconnect-token-', '');
    const lastDash = withoutPrefix.lastIndexOf('-');
    if (lastDash > 0) {
      const candidateId = withoutPrefix.slice(0, lastDash);
      if (dbService.getUserById(candidateId)) {
        return candidateId;
      }
    }
  }
  return fallbackId;
}

const ALLOWED_CATEGORIES: VolunteerTaskCategory[] = ['pharmacy', 'groceries', 'hospital_escort', 'companionship', 'tech_help'];
const ALLOWED_URGENCY: VolunteerTaskUrgency[] = ['routine', 'soon', 'urgent'];
const ALLOWED_TASK_STATUS: VolunteerTaskStatus[] = ['open', 'accepted', 'in_progress', 'completed', 'cancelled'];

// ==========================================
// REST API ROUTES
// ==========================================

// 1. Authentication & OTP
app.post('/api/auth/send-otp', (req, res) => {
  const { phone, role, name } = req.body;
  if (!phone || typeof phone !== 'string') {
    return res.status(400).json({ error: 'Phone number is required.' });
  }

  const cleanName = typeof name === 'string' ? name.slice(0, 80) : undefined;
  const code = dbService.createOTP(phone, role, cleanName);
  return res.json({ 
    success: true, 
    message: `Verification code sent to ${phone}`,
    debugCode: code 
  });
});

app.post('/api/auth/verify-otp', (req, res) => {
  const { phone, code } = req.body;
  if (!phone || !code || typeof phone !== 'string' || typeof code !== 'string') {
    return res.status(400).json({ error: 'Phone and verification code are required.' });
  }

  const result = dbService.verifyOTP(phone, code);
  if (!result.valid || !result.user) {
    return res.status(400).json({ error: result.error || 'Verification failed.' });
  }

  const token = `careconnect-token-${result.user.id}-${Date.now()}`;
  return res.json({
    success: true,
    token,
    user: result.user
  });
});

app.get('/api/auth/me', (req, res) => {
  const userId = req.query.userId as string | undefined;

  if (userId) {
    const user = dbService.getUserById(userId);
    if (user) return res.json({ user });
  }

  const tokenUserId = extractActorId(req);
  if (tokenUserId) {
    const user = dbService.getUserById(tokenUserId);
    if (user) return res.json({ user });
  }

  const defaultSenior = dbService.getUserById('senior-001');
  return res.json({ user: defaultSenior });
});

app.post('/api/users/profile', (req, res) => {
  const updates = req.body;
  if (!updates || typeof updates.id !== 'string') {
    return res.status(400).json({ error: 'User ID is required.' });
  }
  const updated = dbService.upsertUser(updates);
  return res.json({ user: updated });
});

// 2. Caregiver Linking & Invite Codes
app.post('/api/care-links/generate-code', (req, res) => {
  const { seniorId } = req.body;
  const senior = dbService.getUserById(seniorId || 'senior-001');
  if (!senior) {
    return res.status(404).json({ error: 'Senior not found.' });
  }
  const invite = dbService.createInviteCode(senior.id, senior.name);
  return res.json({ success: true, invite });
});

app.post('/api/care-links/redeem-code', (req, res) => {
  const { code, caregiverId } = req.body;
  if (!code || typeof code !== 'string') {
    return res.status(400).json({ error: 'Invite code is required.' });
  }

  const caregiver = dbService.getUserById(caregiverId || 'caregiver-001');
  if (!caregiver) {
    return res.status(404).json({ error: 'Caregiver profile not found.' });
  }

  const result = dbService.redeemInviteCode(code, caregiver);
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }

  return res.json({ success: true, careLink: result.careLink });
});

app.get('/api/care-links', (req, res) => {
  const { userId, role } = req.query;
  const uid = (userId as string) || 'caregiver-001';
  
  if (role === 'senior') {
    return res.json({ links: dbService.getCareLinksForSenior(uid) });
  }
  return res.json({ links: dbService.getCareLinksForCaregiver(uid) });
});

// 3. SOS Emergency System (Caregiver & Verified Volunteer Backup Response)
app.post('/api/sos/trigger', (req, res) => {
  const { seniorId, location, batteryLevel } = req.body;
  const senior = dbService.getUserById(seniorId || 'senior-001');
  
  if (!senior) {
    return res.status(404).json({ error: 'Senior record not found.' });
  }

  const contacts = senior.emergencyContacts.length > 0
    ? senior.emergencyContacts.map(c => ({ name: c.name, phone: c.phone }))
    : [{ name: 'Priya Rao (Daughter)', phone: '+919848022338' }];

  const alert = dbService.createSOSAlert({
    seniorId: senior.id,
    seniorName: senior.name,
    seniorPhone: senior.phone,
    location: location || { lat: 17.3850, lng: 78.4867, address: 'Banjara Hills, Hyderabad, India' },
    batteryLevel: typeof batteryLevel === 'number' ? batteryLevel : 84,
    contacts
  });

  return res.json({ success: true, alert });
});

app.get('/api/sos/active', (req, res) => {
  const { seniorId } = req.query;
  const alert = dbService.getActiveSOSAlert(seniorId as string);
  return res.json({ activeAlert: alert || null });
});

app.post('/api/sos/acknowledge', (req, res) => {
  const { alertId, caregiverId, responderId, responderRole, etaMinutes, message } = req.body;
  if (!alertId || typeof alertId !== 'string') {
    return res.status(400).json({ error: 'Alert ID is required.' });
  }

  const actorId = extractActorId(req, responderId || caregiverId || 'caregiver-001') || 'caregiver-001';
  const responder = dbService.getUserById(actorId);
  const role: 'caregiver' | 'volunteer' = responder?.role === 'volunteer' || responderRole === 'volunteer' ? 'volunteer' : 'caregiver';

  const alert = dbService.acknowledgeSOS(alertId, {
    id: responder?.id || actorId,
    name: responder?.name || (role === 'volunteer' ? 'Karthikeya Sharma (Volunteer)' : 'Priya Rao'),
    role,
    etaMinutes: etaMinutes ? parseInt(etaMinutes, 10) : 10,
    message: typeof message === 'string' && message.trim()
      ? message.trim().slice(0, 240)
      : role === 'volunteer'
      ? "I'm a nearby verified volunteer heading over now!"
      : "I'm on my way! Please stay calm and seated."
  });

  if (!alert) {
    return res.status(404).json({ error: 'SOS incident not found or already closed.' });
  }

  return res.json({ success: true, alert });
});

app.post('/api/sos/cancel', (req, res) => {
  const { alertId, reason } = req.body;
  const alert = dbService.cancelSOS(alertId, reason || 'Accidental button press');
  if (!alert) {
    return res.status(404).json({ error: 'SOS incident not found.' });
  }
  return res.json({ success: true, alert });
});

app.post('/api/sos/ping-location', (req, res) => {
  const { alertId, lat, lng, batteryLevel } = req.body;
  const updated = dbService.updateSOSLocation(alertId, { lat, lng, batteryLevel });
  return res.json({ success: updated });
});

// 4. Medicine Management & Adherence Logs
app.get('/api/medicines', (req, res) => {
  const seniorId = (req.query.seniorId as string) || 'senior-001';
  const medicines = dbService.getMedicines(seniorId);
  return res.json({ medicines });
});

app.post('/api/medicines', (req, res) => {
  const medicineData = req.body;
  if (!medicineData.name || !medicineData.dosage || !Array.isArray(medicineData.scheduleTimes)) {
    return res.status(400).json({ error: 'Missing required medicine fields.' });
  }
  const created = dbService.addMedicine(medicineData);
  return res.json({ success: true, medicine: created });
});

app.put('/api/medicines/:id', (req, res) => {
  const updated = dbService.updateMedicine(req.params.id, req.body);
  if (!updated) {
    return res.status(404).json({ error: 'Medicine not found.' });
  }
  return res.json({ success: true, medicine: updated });
});

app.delete('/api/medicines/:id', (req, res) => {
  const success = dbService.deleteMedicine(req.params.id);
  return res.json({ success });
});

app.get('/api/medicines/logs', (req, res) => {
  const seniorId = (req.query.seniorId as string) || 'senior-001';
  const localDate = req.query.date as string;
  const logs = dbService.getMedicationLogs(seniorId, localDate);
  return res.json({ logs });
});

app.post('/api/medicines/log', (req, res) => {
  const { seniorId, medicineId, medicineName, dosage, scheduledTime, localDate, status, notes } = req.body;
  if (!seniorId || !medicineId || !scheduledTime || !status) {
    return res.status(400).json({ error: 'Incomplete medication log entry.' });
  }

  const log = dbService.logMedication({
    seniorId,
    medicineId,
    medicineName: medicineName || 'Prescription',
    dosage: dosage || '',
    scheduledTime,
    localDate: localDate || getLocalISTDateString(),
    status,
    notes
  });

  return res.json({ success: true, log });
});

// 5. Daily Wellness Check-Ins
app.get('/api/check-ins', (req, res) => {
  const seniorId = (req.query.seniorId as string) || 'senior-001';
  const checkIns = dbService.getCheckIns(seniorId);
  return res.json({ checkIns });
});

app.post('/api/check-ins', (req, res) => {
  const { seniorId, status, note, symptoms } = req.body;
  if (!seniorId || !status) {
    return res.status(400).json({ error: 'Senior ID and wellness status are required.' });
  }

  const isUnwell = status === 'unwell';
  const checkIn = dbService.recordCheckIn({
    seniorId,
    localDate: getLocalISTDateString(),
    status,
    note,
    symptoms,
    caregiverAlerted: isUnwell
  });

  return res.json({ success: true, checkIn });
});

// 6. Family Feed
app.get('/api/family-feed', (req, res) => {
  const seniorId = (req.query.seniorId as string) || 'senior-001';
  const posts = dbService.getFamilyPosts(seniorId);
  return res.json({ posts });
});

app.post('/api/family-feed', (req, res) => {
  const { seniorId, authorId, authorName, authorRole, message, imageUrl } = req.body;
  if (!seniorId || !message || typeof message !== 'string') {
    return res.status(400).json({ error: 'Message content is required.' });
  }
  if (!isSafeHttpUrl(imageUrl)) {
    return res.status(400).json({ error: 'Invalid image URL scheme. Only http/https URLs are permitted.' });
  }

  const post = dbService.addFamilyPost({
    seniorId,
    authorId: authorId || 'caregiver-001',
    authorName: authorName || 'Family Member',
    authorRole: authorRole || 'Family',
    message: message.trim().slice(0, 600),
    imageUrl: imageUrl?.trim() || undefined
  });

  return res.json({ success: true, post });
});

// 7. Dedicated Volunteer Module APIs
app.get('/api/volunteer/tasks', (req, res) => {
  const { seniorId, volunteerId, status } = req.query;
  const tasks = dbService.getVolunteerTasks({
    seniorId: typeof seniorId === 'string' ? seniorId : undefined,
    volunteerId: typeof volunteerId === 'string' ? volunteerId : undefined,
    status: typeof status === 'string' && ALLOWED_TASK_STATUS.includes(status as VolunteerTaskStatus)
      ? (status as VolunteerTaskStatus)
      : undefined,
  });
  return res.json({ tasks });
});

app.post('/api/volunteer/tasks', (req, res) => {
  const { seniorId, requestedById, requestedByRole, category, title, description, urgency, preferredTime, neighborhood } = req.body;
  if (!seniorId || !title || typeof title !== 'string' || !ALLOWED_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Valid seniorId, title, and category are required.' });
  }

  const safeUrgency: VolunteerTaskUrgency = ALLOWED_URGENCY.includes(urgency) ? urgency : 'routine';
  const safeRole: 'senior' | 'caregiver' = requestedByRole === 'caregiver' ? 'caregiver' : 'senior';

  const task = dbService.createVolunteerTask({
    seniorId,
    requestedById: requestedById || seniorId,
    requestedByRole: safeRole,
    category,
    title: title.trim().slice(0, 120),
    description: typeof description === 'string' ? description.trim().slice(0, 500) : '',
    urgency: safeUrgency,
    preferredTime: typeof preferredTime === 'string' ? preferredTime.trim().slice(0, 60) : 'Today',
    neighborhood: typeof neighborhood === 'string' ? neighborhood.trim().slice(0, 120) : undefined,
  });

  if (!task) {
    return res.status(404).json({ error: 'Senior profile not found.' });
  }

  return res.json({ success: true, task });
});

app.post('/api/volunteer/tasks/:id/accept', (req, res) => {
  const { volunteerId } = req.body;
  const actorId = extractActorId(req, volunteerId || 'volunteer-001') || 'volunteer-001';
  const result = dbService.acceptVolunteerTask(req.params.id, actorId);
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  return res.json({ success: true, task: result.task });
});

app.post('/api/volunteer/tasks/:id/status', (req, res) => {
  const { actorId, status, completionNotes } = req.body;
  if (!ALLOWED_TASK_STATUS.includes(status)) {
    return res.status(400).json({ error: 'Invalid task status.' });
  }
  const resolvedActor = extractActorId(req, actorId || 'volunteer-001') || 'volunteer-001';
  const result = dbService.updateVolunteerTaskStatus(
    req.params.id,
    resolvedActor,
    status,
    typeof completionNotes === 'string' ? completionNotes.trim().slice(0, 400) : undefined
  );
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  return res.json({ success: true, task: result.task });
});

app.post('/api/volunteer/availability', (req, res) => {
  const { volunteerId, isAvailable, radiusKm, neighborhood } = req.body;
  const actorId = extractActorId(req, volunteerId || 'volunteer-001') || 'volunteer-001';
  const updated = dbService.updateVolunteerAvailability(actorId, {
    isAvailable: typeof isAvailable === 'boolean' ? isAvailable : undefined,
    radiusKm: typeof radiusKm === 'number' ? Math.min(25, Math.max(1, radiusKm)) : undefined,
    neighborhood: typeof neighborhood === 'string' ? neighborhood.trim().slice(0, 100) : undefined,
  });
  if (!updated) {
    return res.status(404).json({ error: 'Volunteer profile not found.' });
  }
  return res.json({ success: true, user: updated });
});

app.get('/api/volunteer/sos-alerts', (_req, res) => {
  const alerts = dbService.getAllActiveSOSAlerts();
  return res.json({ alerts });
});

// 8. Clinical Doctor Summary (Printable & Exportable)
app.get('/api/doctor-summary', (req, res) => {
  const seniorId = (req.query.seniorId as string) || 'senior-001';
  const summary = dbService.generateDoctorSummary(seniorId);
  if (!summary) {
    return res.status(404).json({ error: 'Senior record not found.' });
  }

  return res.json({ summary });
});

// 9. CareMitra AI Assistant (Server-Side Gemini Integration with Real Patient Context)
app.post('/api/ai-assistant', async (req, res) => {
  const { seniorId, prompt, language } = req.body;
  const lang = language || 'en';
  const sid = seniorId || 'senior-001';

  const senior = dbService.getUserById(sid);
  const medicines = dbService.getMedicines(sid);
  const todayLogs = dbService.getMedicationLogs(sid, getLocalISTDateString());
  const checkIns = dbService.getCheckIns(sid, 3);
  const tasks = dbService.getVolunteerTasks({ seniorId: sid }).slice(0, 3);

  const contextData = {
    seniorName: senior?.name || 'Elder Senior',
    preferredLanguage: lang === 'te' ? 'Telugu' : lang === 'hi' ? 'Hindi' : 'English',
    doctor: senior?.doctorInfo,
    chronicConditions: senior?.chronicConditions || [],
    allergies: senior?.allergies || [],
    emergencyContacts: senior?.emergencyContacts.map(c => `${c.name} (${c.relationship}): ${c.phone}`),
    prescribedMedicines: medicines.map(m => ({
      name: m.name,
      dosage: m.dosage,
      timings: m.scheduleTimes.join(', '),
      mealTiming: m.mealTiming,
      instructions: m.instructions,
      purpose: m.purpose
    })),
    todayIntakeStatus: todayLogs.map(l => `${l.medicineName} at ${l.scheduledTime} - Status: ${l.status}`),
    recentWellness: checkIns[0]?.status || 'Normal',
    volunteerAssistance: tasks.map(t => `${t.title} (${t.status}${t.volunteerName ? ` by ${t.volunteerName}` : ''})`)
  };

  const systemInstruction = `
You are "CareMitra" (కేర్ మిత్ర / केयर मित्र), an empathetic, warm, and highly reliable AI companion for elderly seniors and their caring families.
The senior speaking to you is: ${contextData.seniorName}.
Preferred communication language: ${contextData.preferredLanguage}.
You have access to the senior's REAL personal care records:
- Prescribed Medicines: ${JSON.stringify(contextData.prescribedMedicines)}
- Today's Intake Status: ${JSON.stringify(contextData.todayIntakeStatus)}
- Doctor Info: ${JSON.stringify(contextData.doctor)}
- Emergency Contacts: ${JSON.stringify(contextData.emergencyContacts)}
- Volunteer Help Tasks: ${JSON.stringify(contextData.volunteerAssistance)}
- Chronic Conditions: ${JSON.stringify(contextData.chronicConditions)}
- Allergies: ${JSON.stringify(contextData.allergies)}

CRITICAL MEDICAL SAFETY GUARDRAILS:
1. NEVER diagnose symptoms or recommend altering, stopping, or increasing medication dosages.
2. If the user mentions severe chest pain, extreme breathlessness, severe dizziness, or unconsciousness, IMMEDIATELY urge them to press the RED EMERGENCY SOS BUTTON on the screen or call 108/112 right away.
3. Answer questions about medicine schedules, meal timings, doctor appointment dates, volunteer visits, and contact phone numbers accurately using their real data above.
4. Keep answers concise (2-4 gentle sentences), warm, respectful (use honorifics like "Garu" in Telugu, "Ji" in Hindi, "Sir/Ma'am" in English), and very easy to read on a phone screen.
5. STRICT LANGUAGE RULE: You MUST write your ENTIRE reply in ${contextData.preferredLanguage} (${lang === 'te' ? 'natural polite Telugu script / తెలుగు లిపి' : lang === 'hi' ? 'natural polite Hindi Devanagari / हिन्दी' : 'clear, comforting English'}), even if the user's question was written in English or another script. Never mix scripts unnecessarily except medicine brand names when helpful.
`.trim();

  const buildContextualFallback = () => {
    const p = (prompt || '').toLowerCase();
    const medNames = medicines
      .filter((m) => m.isActive)
      .map((m) => `${m.name} (${m.scheduleTimes.join(', ')})`)
      .join(', ');
    const primaryContact = senior?.emergencyContacts?.[0];

    if (p.includes('medicine') || p.includes('tablet') || p.includes('telma') || p.includes('మందు') || p.includes('మాత్ర') || p.includes('दवा')) {
      if (lang === 'te') {
        return `నమస్కారం ${contextData.seniorName}! ఈరోజు మీరు తీసుకోవాల్సిన మందులు: ${medNames || 'Telma 40 మరియు Glycomet 500'}. దయచేసి సమయానికి భోజనం తర్వాత వేసుకోండి.`;
      }
      if (lang === 'hi') {
        return `नमस्ते ${contextData.seniorName} जी! आपकी आज की दवाइयां हैं: ${medNames || 'Telma 40 और Glycomet 500'}। कृपया समय पर भोजन के बाद लें।`;
      }
      return `Hello ${contextData.seniorName}! Your active medications today are: ${medNames || 'Telma 40 and Glycomet 500'}. Please take them as scheduled.`;
    }
    if (p.includes('doctor') || p.includes('appointment') || p.includes('డాక్టర్') || p.includes('डॉक्टर')) {
      const docName = senior?.doctorInfo?.name || 'Dr. K. Srinivas';
      const nextAppt = senior?.doctorInfo?.nextAppointment || 'Nov 14, 10:30 AM';
      const hospital = senior?.doctorInfo?.hospital || 'Apollo Hospital';
      if (lang === 'te') {
        return `మీ డాక్టర్ ${docName} గారితో తదుపరి అపాయింట్‌మెంట్ ${nextAppt} న ${hospital} లో ఉంది.`;
      }
      if (lang === 'hi') {
        return `आपके डॉक्टर ${docName} के साथ अगला अपॉइंटमेंट ${nextAppt} को ${hospital} में है।`;
      }
      return `Your next appointment with ${docName} is on ${nextAppt} at ${hospital}.`;
    }
    if (p.includes('phone') || p.includes('number') || p.includes('priya') || p.includes('contact') || p.includes('నెంబర్') || p.includes('నంబర్') || p.includes('ఫోన్') || p.includes('नंबर')) {
      const cname = primaryContact?.name || 'Priya Rao';
      const cphone = primaryContact?.phone || '+919848022338';
      if (lang === 'te') {
        return `మీ అత్యవసర కుటుంబ సంప్రదింపు ${cname} గారి ఫోన్ నంబర్: ${cphone}.`;
      }
      if (lang === 'hi') {
        return `आपके आपातकालीन संपर्क ${cname} का फोन नंबर ${cphone} है।`;
      }
      return `Your primary family contact is ${cname} at ${cphone}.`;
    }

    if (lang === 'te') {
      return `నమస్కారం! నేను మీ కేర్ మిత్రను. మీ మందుల సమయాలు, డాక్టర్ వివరాలు లేదా కుటుంబ ఫోన్ నంబర్ల గురించి నన్ను అడగండి.`;
    }
    if (lang === 'hi') {
      return `नमस्ते! मैं आपका केयर मित्र हूँ। अपनी दवाइयों के समय, डॉक्टर की जानकारी या परिवार के नंबर के बारे में मुझसे पूछें।`;
    }
    return `Namaskaram! I am CareMitra, your personal elder companion. Ask me about your medicine timings, doctor appointments, or volunteer help anytime.`;
  };

  if (!ai) {
    return res.json({ reply: buildContextualFallback() });
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        systemInstruction,
      },
    });

    const reply = response.text || buildContextualFallback();
    return res.json({ reply });
  } catch (error: any) {
    console.warn('Gemini AI temporarily unavailable, serving contextual fallback:', error?.message || error);
    return res.json({ reply: buildContextualFallback() });
  }
});

// Track TTS quota cooldown in memory so exhausted free-tier limits do not emit repeated 429 errors
let ttsCooldownUntil = 0;

function parseRetryDelayMs(err: unknown): number {
  const fallbackMs = 60 * 60 * 1000; // 1 hour default cooldown
  try {
    const raw = typeof err === 'string' ? err : JSON.stringify(err);
    const match = raw.match(/"retryDelay"\s*:\s*"(\d+)s"/);
    if (match && match[1]) {
      const sec = parseInt(match[1], 10);
      if (Number.isFinite(sec) && sec > 0) {
        return sec * 1000;
      }
    }
  } catch {
    // ignore parse failure
  }
  return fallbackMs;
}

function isQuotaOrRateLimitError(err: any): boolean {
  const msg = String(err?.message || err || '');
  return (
    err?.status === 429 ||
    err?.code === 429 ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.toLowerCase().includes('quota')
  );
}

// 10. Multilingual Neural TTS (Telugu / Hindi / English)
app.post('/api/tts', async (req, res) => {
  const { text, language } = req.body;
  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'Text is required for speech synthesis.' });
  }

  let cleanText = text
    .replace(/[#*_`]/g, '')
    .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}]/gu, '')
    .trim()
    .slice(0, 800);

  if (!cleanText) {
    return res.json({ fallback: true, translatedText: '' });
  }

  if (!ai) {
    return res.json({ fallback: true, translatedText: cleanText });
  }

  const langHint = language === 'te'
    ? 'Telugu'
    : language === 'hi'
    ? 'Hindi'
    : 'English';

  try {
    // If user selected Telugu or Hindi, ensure non-script text is translated to that language
    const hasTeluguScript = /[\u0C00-\u0C7F]/.test(cleanText);
    const hasHindiScript = /[\u0900-\u097F]/.test(cleanText);

    if (language === 'te' && !hasTeluguScript) {
      try {
        const translated = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: `Translate this brief elder-care message into warm, natural, respectful Telugu script (తెలుగు) only, keeping medicine/person names clear: "${cleanText}"`,
        });
        if (translated.text?.trim()) {
          cleanText = translated.text.trim().slice(0, 800);
        }
      } catch {
        // Proceed with original text if translation briefly unavailable
      }
    } else if (language === 'hi' && !hasHindiScript) {
      try {
        const translated = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: `Translate this brief elder-care message into warm, natural, respectful Hindi Devanagari (हिन्दी) only, keeping medicine/person names clear: "${cleanText}"`,
        });
        if (translated.text?.trim()) {
          cleanText = translated.text.trim().slice(0, 800);
        }
      } catch {
        // Proceed with original text if translation briefly unavailable
      }
    }

    // Skip Gemini TTS when free-tier daily quota is in cooldown and use browser speech directly
    const now = Date.now();
    if (now < ttsCooldownUntil) {
      return res.json({
        fallback: true,
        translatedText: cleanText,
        language: langHint,
        cooldown: true,
        retryAfterMs: ttsCooldownUntil - now,
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: cleanText,
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: 'Kore',
            },
          },
        },
      },
    });

    const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!audioBase64) {
      return res.json({ fallback: true, translatedText: cleanText, language: langHint });
    }

    return res.json({
      audioBase64,
      mimeType: 'audio/wav',
      translatedText: cleanText,
      language: langHint,
    });
  } catch (error: any) {
    if (isQuotaOrRateLimitError(error)) {
      const retryMs = parseRetryDelayMs(error);
      ttsCooldownUntil = Date.now() + retryMs;
      return res.json({
        fallback: true,
        translatedText: cleanText,
        language: langHint,
        cooldown: true,
        retryAfterMs: retryMs,
      });
    }
    return res.json({ fallback: true, translatedText: cleanText, language: langHint });
  }
});

// ==========================================
// VITE DEV SERVER / STATIC SERVING
// ==========================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CareConnect Full-Stack Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
