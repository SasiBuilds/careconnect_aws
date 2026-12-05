import React, { useEffect, useState } from 'react';
import {
  Bot,
  ShieldCheck,
  Pill,
  MapPin,
  HeartPulse,
  Stethoscope,
  Volume2,
  PhoneCall,
  Plus,
  Trash2,
  Key,
  Users,
  Edit3,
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
  EmergencyContact,
  CareLink,
} from '../../types';
import { storageService } from '../../services/storageService';
import { getTranslation } from '../../utils/translations';
import { getLocalDateString } from '../../utils/dateUtils';
import { calculateDailyAdherence } from '../../utils/adherenceUtils';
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
  emergencyContacts: EmergencyContact[];
  careLinks: CareLink[];
  onRefreshData: () => void;
  onProfileUpdated: (user: UserProfile) => void;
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
  emergencyContacts,
  careLinks,
  onRefreshData,
  onProfileUpdated,
  onOpenAI,
  language,
  highContrast,
  onSelectSection,
}) => {
  const t = getTranslation(language);
  const todayStr = getLocalDateString();
  const { totalDosesToday, takenToday, percentage: medPercent } = calculateDailyAdherence(
    medicines,
    logs,
    todayStr
  );

  const latestCheckIn = checkIns[0] || null;
  const todayCheckIn = latestCheckIn && latestCheckIn.localDate === todayStr ? latestCheckIn : null;

  // Medical profile edit state
  const [editingMedical, setEditingMedical] = useState(false);
  const [bloodGroup, setBloodGroup] = useState(senior.bloodGroup || '');
  const [conditionsInput, setConditionsInput] = useState((senior.chronicConditions || []).join(', '));
  const [allergiesInput, setAllergiesInput] = useState((senior.allergies || []).join(', '));
  const [docName, setDocName] = useState(senior.doctorInfo?.name || '');
  const [docHospital, setDocHospital] = useState(senior.doctorInfo?.hospital || '');
  const [docAppt, setDocAppt] = useState(senior.doctorInfo?.nextAppointment || '');
  const [savingMedical, setSavingMedical] = useState(false);
  const [medicalFeedback, setMedicalFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Emergency contacts form state
  const [showAddContact, setShowAddContact] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactRel, setContactRel] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactPrimary, setContactPrimary] = useState(true);
  const [savingContact, setSavingContact] = useState(false);
  const [contactFeedback, setContactFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Care link invite code state (Senior generates single-use code)
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [generatingInvite, setGeneratingInvite] = useState(false);
  const [linkFeedback, setLinkFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    setBloodGroup(senior.bloodGroup || '');
    setConditionsInput((senior.chronicConditions || []).join(', '));
    setAllergiesInput((senior.allergies || []).join(', '));
    setDocName(senior.doctorInfo?.name || '');
    setDocHospital(senior.doctorInfo?.hospital || '');
    setDocAppt(senior.doctorInfo?.nextAppointment || '');
  }, [
    senior.id,
    senior.bloodGroup,
    senior.chronicConditions,
    senior.allergies,
    senior.doctorInfo,
  ]);

  useEffect(() => {
    setEditingMedical(false);
    setMedicalFeedback(null);
    setContactFeedback(null);
    setLinkFeedback(null);
    setInviteCode(null);
    setShowAddContact(false);
  }, [senior.id]);

  const checkInLabel =
    todayCheckIn?.status === 'great'
      ? t.checkInGreat
      : todayCheckIn?.status === 'okay'
      ? t.checkInOkay
      : todayCheckIn?.status === 'unwell'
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

  const handleSaveMedicalDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMedical(true);
    setMedicalFeedback(null);
    try {
      const updated = await storageService.updateUserProfile({
        bloodGroup: bloodGroup.trim() || null,
        chronicConditions: conditionsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        allergies: allergiesInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        doctorInfo: docName.trim()
          ? {
              name: docName.trim(),
              specialty: senior.doctorInfo?.specialty || 'Physician',
              hospital: docHospital.trim(),
              phone: senior.doctorInfo?.phone || '',
              nextAppointment: docAppt.trim() || undefined,
            }
          : null,
      });
      onProfileUpdated(updated);
      setEditingMedical(false);
      setMedicalFeedback({ type: 'success', text: 'Medical details updated.' });
    } catch (err: any) {
      setMedicalFeedback({ type: 'error', text: err?.message || 'Failed to update medical details.' });
    } finally {
      setSavingMedical(false);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactRel.trim() || !contactPhone.trim()) return;
    setSavingContact(true);
    setContactFeedback(null);
    try {
      await storageService.addEmergencyContact({
        seniorId: senior.id,
        name: contactName.trim(),
        relationship: contactRel.trim(),
        phone: contactPhone.trim(),
        isPrimary: contactPrimary,
        notifyViaSms: true,
        notifyViaCall: true,
      });
      setContactName('');
      setContactRel('');
      setContactPhone('');
      setShowAddContact(false);
      setContactFeedback({ type: 'success', text: 'Emergency contact saved.' });
      onRefreshData();
    } catch (err: any) {
      setContactFeedback({ type: 'error', text: err?.message || 'Could not add emergency contact.' });
    } finally {
      setSavingContact(false);
    }
  };

  const handleDeleteContact = async (id: string) => {
    setContactFeedback(null);
    try {
      await storageService.deleteEmergencyContact(id, senior.id);
      setContactFeedback({ type: 'success', text: 'Contact removed.' });
      onRefreshData();
    } catch (err: any) {
      setContactFeedback({ type: 'error', text: err?.message || 'Could not delete contact.' });
    }
  };

  const handleGenerateInviteCode = async () => {
    setGeneratingInvite(true);
    setLinkFeedback(null);
    try {
      const invite = await storageService.generateInviteCode();
      setInviteCode(invite.code);
      setLinkFeedback({ type: 'success', text: 'Single-use invite code ready. Valid for 24 hours.' });
    } catch (err: any) {
      setLinkFeedback({ type: 'error', text: err?.message || 'Could not generate invite code.' });
    } finally {
      setGeneratingInvite(false);
    }
  };

  const handleRevokeLink = async (linkId: string) => {
    setLinkFeedback(null);
    try {
      await storageService.revokeCareLink(linkId);
      setLinkFeedback({ type: 'success', text: 'Caregiver link revoked.' });
      onRefreshData();
    } catch (err: any) {
      setLinkFeedback({ type: 'error', text: err?.message || 'Could not revoke caregiver link.' });
    }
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
                {careLinks.length > 0
                  ? `${careLinks.length} linked family caregiver${careLinks.length > 1 ? 's' : ''} connected.`
                  : language === 'te'
                  ? 'మీ కుటుంబ సభ్యులను లింక్ చేయడానికి ఫ్యామిలీ విభాగంలో కోడ్ సృష్టించండి.'
                  : language === 'hi'
                  ? 'परिवार को जोड़ने के लिए फैमिली अनुभाग में आमंत्रण कोड बनाएं।'
                  : 'Generate a single-use invite code in Family section to connect a caregiver.'}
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
              <span>Support &amp; Contacts</span>
            </div>
            <p className={`text-2xl sm:text-3xl font-bold mt-3 tabular-nums ${highContrast ? 'text-yellow-300' : 'text-slate-950'}`}>
              {emergencyContacts.length} Contacts
            </p>
            <p className={`text-xs font-medium mt-1 ${highContrast ? 'text-yellow-200' : 'text-slate-500'}`}>
              {volunteerTasks.filter((vt) => vt.status !== 'completed' && vt.status !== 'cancelled').length} active volunteer requests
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
          emergencyContacts={emergencyContacts}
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

      {/* 3. Daily 1-Tap Check-in, Physician Info & Emergency Contacts */}
      <div id="senior-health" className="scroll-mt-24 space-y-6">
        <CheckInSection
          seniorId={senior.id}
          recentCheckIn={latestCheckIn}
          onCheckInSaved={onRefreshData}
          language={language}
          highContrast={highContrast}
        />

        {/* Medical & Physician Details */}
        <section
          className={`rounded-3xl p-6 sm:p-8 border ${
            highContrast
              ? 'bg-black border-2 border-yellow-400 text-yellow-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center">
                <Stethoscope className="w-5 h-5" />
              </div>
              <div>
                <h3 className={`text-xl font-bold ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
                  {t.seniorMedicalTitle}
                </h3>
                <p className="text-xs text-slate-500">Synced with your Caregiver &amp; CareMitra AI</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingMedical((prev) => !prev);
                setMedicalFeedback(null);
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{editingMedical ? 'Cancel' : 'Edit Info'}</span>
            </button>
          </div>

          {medicalFeedback && (
            <div
              role={medicalFeedback.type === 'error' ? 'alert' : undefined}
              className={`mb-4 p-3 rounded-xl border text-xs font-semibold ${
                medicalFeedback.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {medicalFeedback.text}
            </div>
          )}

          {editingMedical ? (
            <form onSubmit={handleSaveMedicalDetails} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700">Primary Doctor Name</label>
                <input
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  placeholder="e.g. Dr. K. Srinivas, MD"
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Hospital / Clinic</label>
                <input
                  type="text"
                  value={docHospital}
                  onChange={(e) => setDocHospital(e.target.value)}
                  placeholder="e.g. City Elder Care Clinic"
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Next Appointment</label>
                <input
                  type="text"
                  value={docAppt}
                  onChange={(e) => setDocAppt(e.target.value)}
                  placeholder="e.g. Friday, 10:30 AM"
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Blood Group</label>
                <input
                  type="text"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  placeholder="e.g. O+"
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Chronic Conditions (comma-separated)</label>
                <input
                  type="text"
                  value={conditionsInput}
                  onChange={(e) => setConditionsInput(e.target.value)}
                  placeholder="e.g. Hypertension, Diabetes"
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Allergies (comma-separated)</label>
                <input
                  type="text"
                  value={allergiesInput}
                  onChange={(e) => setAllergiesInput(e.target.value)}
                  placeholder="e.g. Penicillin"
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingMedical}
                  className="min-h-[40px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold"
                >
                  {savingMedical ? 'Saving...' : 'Save Medical Details'}
                </button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-semibold text-slate-500">Primary Doctor</p>
                <p className="font-bold text-slate-900 mt-1">
                  {senior.doctorInfo?.name || 'Not added yet'}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {senior.doctorInfo?.hospital || 'Add via Edit Info'}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-semibold text-slate-500">Next Appointment &amp; Blood</p>
                <p className="font-bold text-slate-900 mt-1 tabular-nums">
                  {senior.doctorInfo?.nextAppointment || 'No appointment scheduled'}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Blood Group: {senior.bloodGroup || 'Not specified'}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-semibold text-slate-500">Conditions &amp; Allergies</p>
                <p className="font-bold text-slate-900 mt-1">
                  {senior.chronicConditions && senior.chronicConditions.length > 0
                    ? senior.chronicConditions.join(', ')
                    : 'None recorded'}
                </p>
                <p className="text-xs text-rose-700 mt-0.5 font-medium">
                  Allergies:{' '}
                  {senior.allergies && senior.allergies.length > 0
                    ? senior.allergies.join(', ')
                    : 'None recorded'}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Emergency Contacts Management */}
        <section
          className={`rounded-3xl p-6 sm:p-8 border ${
            highContrast
              ? 'bg-black border-2 border-yellow-400 text-yellow-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center">
                <PhoneCall className="w-5 h-5" />
              </div>
              <div>
                <h3 className={`text-xl font-bold ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
                  {t.seniorContactsTitle}
                </h3>
                <p className="text-xs text-slate-500">Notified automatically when SOS is triggered</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAddContact((p) => !p)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Add Contact</span>
            </button>
          </div>

          {contactFeedback && (
            <div
              role={contactFeedback.type === 'error' ? 'alert' : undefined}
              className={`mb-4 p-3 rounded-xl border text-xs font-semibold ${
                contactFeedback.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {contactFeedback.text}
            </div>
          )}

          {showAddContact && (
            <form onSubmit={handleAddContact} className="p-4 mb-5 rounded-2xl bg-rose-50/60 border border-rose-200 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <input
                type="text"
                placeholder="Full Name"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="p-2.5 rounded-xl border border-slate-300 bg-white text-slate-900"
                required
              />
              <input
                type="text"
                placeholder="Relationship (e.g. Daughter)"
                value={contactRel}
                onChange={(e) => setContactRel(e.target.value)}
                className="p-2.5 rounded-xl border border-slate-300 bg-white text-slate-900"
                required
              />
              <input
                type="tel"
                placeholder="Phone (+91...)"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="p-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 tabular-nums"
                required
              />
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-slate-700 font-semibold">
                  <input
                    type="checkbox"
                    checked={contactPrimary}
                    onChange={(e) => setContactPrimary(e.target.checked)}
                  />
                  Primary
                </label>
                <button
                  type="submit"
                  disabled={savingContact}
                  className="ml-auto min-h-[38px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-semibold"
                >
                  {savingContact ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          )}

          {emergencyContacts.length === 0 ? (
            <p className="text-sm text-slate-500">
              No emergency contacts added yet. Add at least one family member so SOS alerts reach them immediately.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {emergencyContacts.map((c) => (
                <div key={c.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-900 truncate">
                      {c.name} {c.isPrimary && <span className="text-xs font-semibold text-rose-700">(Primary)</span>}
                    </p>
                    <p className="text-xs text-slate-600 tabular-nums">
                      {c.relationship} · {c.phone}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={`tel:${c.phone}`}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Call</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDeleteContact(c.id)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-700"
                      aria-label={`Remove ${c.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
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

      {/* 5. Family Care Links & Feed */}
      <div id="senior-family" className="scroll-mt-24 space-y-6">
        <section
          className={`rounded-3xl p-6 sm:p-8 border ${
            highContrast
              ? 'bg-black border-2 border-yellow-400 text-yellow-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h3 className={`text-xl font-bold ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
                  {t.seniorCircleTitle}
                </h3>
                <p className="text-xs text-slate-500">
                  Generate a single-use invite code so your family caregiver can link their account
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerateInviteCode}
              disabled={generatingInvite}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold text-xs whitespace-nowrap self-start sm:self-auto"
            >
              {generatingInvite ? 'Generating...' : t.generateInviteCode}
            </button>
          </div>

          {linkFeedback && (
            <div
              role={linkFeedback.type === 'error' ? 'alert' : undefined}
              className={`mb-4 p-3 rounded-xl border text-xs font-semibold ${
                linkFeedback.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-900'
              }`}
            >
              {linkFeedback.text}
            </div>
          )}

          {inviteCode && (
            <div className="mb-5 p-4 rounded-2xl bg-indigo-50 border border-indigo-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-indigo-900">Share this code with your caregiver:</p>
                <p className="text-xs text-indigo-700">Valid for 24 hours · Single use only</p>
              </div>
              <span className="px-4 py-2 rounded-xl bg-white border border-indigo-300 font-mono text-xl font-extrabold text-indigo-950 tracking-widest tabular-nums">
                {inviteCode}
              </span>
            </div>
          )}

          {careLinks.length === 0 ? (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2.5">
              <Users className="w-4 h-4 text-slate-500 shrink-0" />
              <span>No family caregivers linked yet. Tap &ldquo;{t.generateInviteCode}&rdquo; to invite a family member.</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {careLinks.map((link) => (
                <div key={link.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-sm text-slate-900">{link.caregiverName}</p>
                    <p className="text-xs text-slate-500 tabular-nums">{link.caregiverPhone || 'Linked Family'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRevokeLink(link.id)}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 text-xs font-semibold text-slate-600"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <FamilyFeedSection
          seniorId={senior.id}
          currentUserId={senior.id}
          posts={familyPosts}
          onPostAdded={onRefreshData}
          language={language}
          highContrast={highContrast}
        />
      </div>
    </div>
  );
};
