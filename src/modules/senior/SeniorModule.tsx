import React from 'react';
import {
  Bot,
  ShieldCheck,
  Pill,
  MapPin,
  HeartPulse,
  Stethoscope,
  Volume2,
} from 'lucide-react';
import {
  UserProfile,
  SupportedLanguage,
  Medicine,
  MedicationLog,
  SOSAlert,
  CheckIn,
  FamilyPost,
  VolunteerTask,
} from '../../types';
import { getTranslation } from '../../utils/translations';
import { getLocalDateString } from '../../utils/dateUtils';
import { speakText } from '../../utils/speechUtils';
import { SOSOverlay } from './SOSOverlay';
import { MedicineSection } from './MedicineSection';
import { CheckInSection } from './CheckInSection';
import { SeniorVolunteerHelp } from './SeniorVolunteerHelp';
import { FamilyFeedSection } from './FamilyFeedSection';

export type SeniorSectionId =
  | 'dashboard'
  | 'health'
  | 'medicines'
  | 'volunteer'
  | 'family'
  | 'ai';

interface SeniorModuleProps {
  senior: UserProfile;
  medicines: Medicine[];
  logs: MedicationLog[];
  activeSOS: SOSAlert | null;
  onAlertChange: (alert: SOSAlert | null) => void;
  checkIns: CheckIn[];
  familyPosts: FamilyPost[];
  volunteerTasks: VolunteerTask[];
  onRefreshData: () => void;
  onOpenAI: () => void;
  language: SupportedLanguage;
  highContrast: boolean;
  onSelectSection: (section: SeniorSectionId) => void;
}

export const SeniorModule: React.FC<SeniorModuleProps> = ({
  senior,
  medicines,
  logs,
  activeSOS,
  onAlertChange,
  checkIns,
  volunteerTasks,
  familyPosts,
  onRefreshData,
  onOpenAI,
  language,
  highContrast,
  onSelectSection,
}) => {
  const t = getTranslation(language);
  const todayStr = getLocalDateString();
  const todayLogs = logs.filter((l) => l.localDate === todayStr);
  const totalDosesToday = medicines.reduce(
    (sum, m) => sum + (m.isActive ? m.scheduleTimes.length : 0),
    0
  );
  const takenToday = todayLogs.filter((l) => l.status === 'taken').length;
  const medPercent =
    totalDosesToday > 0 ? Math.round((takenToday / totalDosesToday) * 100) : 100;

  const latestCheckIn = checkIns[0] || null;

  const checkInLabel =
    latestCheckIn?.status === 'great'
      ? t.checkInGreat
      : latestCheckIn?.status === 'okay'
      ? t.checkInOkay
      : latestCheckIn?.status === 'unwell'
      ? t.checkInUnwell
      : language === 'te'
      ? 'నమోదు చేయండి'
      : language === 'hi'
      ? 'बाकी है'
      : 'Pending';

  const handleSpeakSummary = () => {
    const summaryText =
      language === 'te'
        ? `నమస్కారం ${senior.name}. మీరు క్షేమంగా ఉన్నారు. ఈరోజు ${totalDosesToday} మందులలో ${takenToday} వేసుకున్నారు. సహాయం కావాలంటే ఎర్రటి SOS బటన్ నొక్కండి లేదా కేర్ మిత్రతో మాట్లాడండి.`
        : language === 'hi'
        ? `नमस्ते ${senior.name}। आप सुरक्षित हैं। आज की ${totalDosesToday} दवाओं में से ${takenToday} ले ली हैं। मदद के लिए लाल SOS बटन दबाएं।`
        : `Hello ${senior.name}. You are safe and connected. You have taken ${takenToday} of ${totalDosesToday} medicines today.`;
    speakText(summaryText, language);
  };

  return (
    <div className="space-y-8">
      {/* 1. Overview & Reassurance Banner */}
      <div id="senior-dashboard" className="scroll-mt-24 space-y-6">
        <section
          className={`rounded-2xl p-4 sm:p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            highContrast
              ? 'bg-slate-900 border-yellow-400 text-yellow-300'
              : 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold">
                {language === 'te'
                  ? 'మీరు సురక్షితంగా మరియు కుటుంబంతో అనుసంధానమై ఉన్నారు'
                  : language === 'hi'
                  ? 'आप सुरक्षित हैं और परिवार से जुड़े हुए हैं'
                  : "You're safe and connected"}
              </p>
              <p className={`text-xs mt-0.5 ${highContrast ? 'text-yellow-200' : 'text-emerald-800'}`}>
                {language === 'te'
                  ? 'మీ కుటుంబ సభ్యులు మరియు వాలంటీర్లు ఎల్లప్పుడూ మీ క్షేమాన్ని గమనిస్తున్నారు.'
                  : language === 'hi'
                  ? 'आपका परिवार और स्वयंसेवक लगातार आपकी सुरक्षा का ध्यान रख रहे हैं।'
                  : 'Your family is monitoring your wellbeing.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={handleSpeakSummary}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Volume2 className="w-4 h-4" />
              <span>{t.voiceReadOut}</span>
            </button>
            <button
              type="button"
              onClick={onOpenAI}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Bot className="w-4 h-4" />
              <span>{t.aiAssistantTitle}</span>
            </button>
          </div>
        </section>

        {/* 3 Summary Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          <button
            type="button"
            onClick={() => onSelectSection('medicines')}
            className={`text-left rounded-2xl p-5 border transition-colors ${
              highContrast
                ? 'bg-black border-yellow-400 text-yellow-300'
                : 'bg-white border-slate-200 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2.5 text-slate-500 text-xs font-semibold">
              <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                <Pill className="w-4 h-4" />
              </div>
              <span>{t.todayMeds}</span>
            </div>
            <p className={`text-2xl sm:text-3xl font-bold mt-3 tabular-nums ${highContrast ? 'text-yellow-300' : 'text-slate-950'}`}>
              {takenToday}/{totalDosesToday}
            </p>
            <p className={`text-xs font-medium mt-1 ${highContrast ? 'text-yellow-200' : 'text-emerald-700'}`}>
              {medPercent}% {language === 'te' ? 'పూర్తి' : language === 'hi' ? 'पूर्ण' : 'completed today'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection('health')}
            className={`text-left rounded-2xl p-5 border transition-colors ${
              highContrast
                ? 'bg-black border-yellow-400 text-yellow-300'
                : 'bg-white border-slate-200 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2.5 text-slate-500 text-xs font-semibold">
              <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                <HeartPulse className="w-4 h-4" />
              </div>
              <span>{t.navCheckIn}</span>
            </div>
            <p className={`text-2xl sm:text-3xl font-bold mt-3 ${highContrast ? 'text-yellow-300' : 'text-slate-950'}`}>
              {checkInLabel}
            </p>
            <p className={`text-xs font-medium mt-1 ${highContrast ? 'text-yellow-200' : 'text-slate-500'}`}>
              {language === 'te'
                ? 'ఆరోగ్య వివరాలు & చెక్-ఇన్'
                : language === 'hi'
                ? 'दैनिक स्वास्थ्य स्थिति'
                : 'Daily wellness & check-in'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection('volunteer')}
            className={`text-left rounded-2xl p-5 border transition-colors ${
              highContrast
                ? 'bg-black border-yellow-400 text-yellow-300'
                : 'bg-white border-slate-200 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2.5 text-slate-500 text-xs font-semibold">
              <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                <MapPin className="w-4 h-4" />
              </div>
              <span>Location &amp; Support</span>
            </div>
            <p className={`text-2xl sm:text-3xl font-bold mt-3 ${highContrast ? 'text-yellow-300' : 'text-slate-950'}`}>
              Home
            </p>
            <p className={`text-xs font-medium mt-1 ${highContrast ? 'text-yellow-200' : 'text-slate-500'}`}>
              Location sharing active · {volunteerTasks.filter((vt) => vt.status !== 'completed').length} help requests
            </p>
          </button>
        </div>

        {/* Emergency SOS */}
        <SOSOverlay
          seniorId={senior.id}
          seniorName={senior.name}
          language={language}
          activeAlert={activeSOS}
          onAlertChange={onAlertChange}
          highContrast={highContrast}
        />
      </div>

      {/* 2. Today's Medicines */}
      <div id="senior-medicines" className="scroll-mt-24">
        <MedicineSection
          seniorId={senior.id}
          medicines={medicines}
          logs={logs}
          onLogUpdate={onRefreshData}
          language={language}
          highContrast={highContrast}
        />
      </div>

      {/* 3. Daily 1-Tap Check-in & Physician Info */}
      <div id="senior-health" className="scroll-mt-24 space-y-6">
        <CheckInSection
          seniorId={senior.id}
          recentCheckIn={latestCheckIn}
          onCheckInSaved={onRefreshData}
          language={language}
          highContrast={highContrast}
        />

        <section
          className={`rounded-3xl p-6 sm:p-8 border ${
            highContrast
              ? 'bg-black border-2 border-yellow-400 text-yellow-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h3 className={`text-xl font-bold ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
                Medical &amp; Physician Details
              </h3>
              <p className="text-xs text-slate-500">Synced with your Caregiver &amp; CareMitra AI</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-xs font-semibold text-slate-500">Primary Doctor</p>
              <p className="font-bold text-slate-900 mt-1">
                {senior.doctorInfo?.name || 'Dr. K. Srinivas, MD'}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {senior.doctorInfo?.hospital || 'Apollo Hospital, Jubilee Hills'}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-xs font-semibold text-slate-500">Next Appointment</p>
              <p className="font-bold text-slate-900 mt-1 tabular-nums">
                {senior.doctorInfo?.nextAppointment || 'Nov 14, 10:30 AM'}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Blood Group: {senior.bloodGroup || 'B+'}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-xs font-semibold text-slate-500">Conditions &amp; Allergies</p>
              <p className="font-bold text-slate-900 mt-1">
                {(senior.chronicConditions && senior.chronicConditions.join(', ')) || 'Hypertension, Type-2 Diabetes'}
              </p>
              <p className="text-xs text-rose-700 mt-0.5 font-medium">
                Allergies: {(senior.allergies && senior.allergies.join(', ')) || 'Penicillin'}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* 4. Community Volunteer Help Requests */}
      <div id="senior-volunteer" className="scroll-mt-24">
        <SeniorVolunteerHelp
          seniorId={senior.id}
          seniorName={senior.name}
          tasks={volunteerTasks}
          onTaskUpdated={onRefreshData}
          language={language}
          highContrast={highContrast}
        />
      </div>

      {/* 5. Family Love & Photos */}
      <div id="senior-family" className="scroll-mt-24">
        <FamilyFeedSection
          seniorId={senior.id}
          posts={familyPosts}
          onPostAdded={onRefreshData}
          language={language}
          highContrast={highContrast}
        />
      </div>
    </div>
  );
};
