import React, { useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  MapPin,
  BatteryCharging,
  PhoneCall,
  Plus,
  Key,
  FileText,
  Heart,
  RefreshCw,
  Send,
  HandHelping,
  Trash2,
  Users,
} from 'lucide-react';
import {
  UserProfile,
  Medicine,
  MedicationLog,
  SOSAlert,
  CheckIn,
  VolunteerTask,
  VolunteerTaskCategory,
  VolunteerTaskUrgency,
  DoctorSummaryReport,
  SupportedLanguage,
  CareLink,
  EmergencyContact,
  FamilyPost,
} from '../../types';
import { storageService } from '../../services/storageService';
import { getTranslation } from '../../utils/translations';
import { getLocalDateString, formatScheduleTime, formatLocalDateNice } from '../../utils/dateUtils';
import { calculateDailyAdherence } from '../../utils/adherenceUtils';
import { DoctorSummaryModal } from './DoctorSummaryModal';

export type CaregiverSectionId =
  | 'dashboard'
  | 'prescriptions'
  | 'volunteer'
  | 'family';

interface CaregiverModuleProps {
  caregiverUser: UserProfile;
  careLinks: CareLink[];
  senior: UserProfile | null;
  selectedSeniorId: string | null;
  onSelectSenior: (seniorId: string) => void;
  medicines: Medicine[];
  logs: MedicationLog[];
  activeSOS: SOSAlert | null;
  checkIns: CheckIn[];
  volunteerTasks: VolunteerTask[];
  emergencyContacts: EmergencyContact[];
  familyPosts: FamilyPost[];
  onRefreshData: () => void;
  language: SupportedLanguage;
}

const ACTIVE_SOS_STATUS_SET = new Set([
  'triggered',
  'delivering',
  'delivered',
  'partial_failure',
  'failed',
  'acknowledged',
]);

export const CaregiverModule: React.FC<CaregiverModuleProps> = ({
  caregiverUser,
  careLinks,
  senior,
  selectedSeniorId,
  onSelectSenior,
  medicines,
  logs,
  activeSOS,
  checkIns,
  volunteerTasks,
  emergencyContacts,
  familyPosts,
  onRefreshData,
  language,
}) => {
  const t = getTranslation(language);
  const [showDoctorModal, setShowDoctorModal] = useState(false);
  const [doctorSummary, setDoctorSummary] = useState<DoctorSummaryReport | null>(null);
  const [loadingDoctorSummary, setLoadingDoctorSummary] = useState(false);

  const [redeemCodeInput, setRedeemCodeInput] = useState('');
  const [redeemRelationship, setRedeemRelationship] = useState('Family Caregiver');
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [redeemFeedback, setRedeemFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const [showAddMed, setShowAddMed] = useState(false);
  const [newMedName, setNewMedName] = useState('');
  const [newMedDosage, setNewMedDosage] = useState('');
  const [newMedTime, setNewMedTime] = useState('08:00');
  const [newMedMeal, setNewMedMeal] = useState<'before' | 'after' | 'with'>('after');
  const [newMedPurpose, setNewMedPurpose] = useState('');
  const [newMedStock, setNewMedStock] = useState('30');
  const [isSavingMed, setIsSavingMed] = useState(false);

  const [etaInput, setEtaInput] = useState('10');
  const [isAcknowledging, setIsAcknowledging] = useState(false);

  const [familyNote, setFamilyNote] = useState('');
  const [familyImgUrl, setFamilyImgUrl] = useState('');
  const [isPostingNote, setIsPostingNote] = useState(false);

  const [showVolForm, setShowVolForm] = useState(false);
  const [volCategory, setVolCategory] = useState<VolunteerTaskCategory>('pharmacy');
  const [volTitle, setVolTitle] = useState('');
  const [volDesc, setVolDesc] = useState('');
  const [volUrgency, setVolUrgency] = useState<VolunteerTaskUrgency>('soon');
  const [volPreferredTime, setVolPreferredTime] = useState('Today, 5:00 PM');
  const [isCreatingTask, setIsCreatingTask] = useState(false);

  const [showAddContact, setShowAddContact] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactRel, setContactRel] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [isSavingContact, setIsSavingContact] = useState(false);

  const [actionFeedback, setActionFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const handleRedeemCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!redeemCodeInput.trim() || isRedeeming) return;
    setIsRedeeming(true);
    setRedeemFeedback(null);
    try {
      const link = await storageService.redeemInviteCode(
        redeemCodeInput.trim().toUpperCase(),
        redeemRelationship.trim() || undefined
      );
      setRedeemFeedback({ type: 'success', text: `Linked with ${link.seniorName} successfully.` });
      setRedeemCodeInput('');
      onSelectSenior(link.seniorId);
      onRefreshData();
    } catch (err: any) {
      setRedeemFeedback({ type: 'error', text: err?.message || 'Could not redeem invite code.' });
    } finally {
      setIsRedeeming(false);
    }
  };

  const handleRevokeLink = async (linkId: string) => {
    setActionFeedback(null);
    try {
      await storageService.revokeCareLink(linkId);
      setActionFeedback({ type: 'success', text: 'Care link removed.' });
      onRefreshData();
    } catch (err: any) {
      setActionFeedback({ type: 'error', text: err?.message || 'Could not remove care link.' });
    }
  };

  const handleAcknowledgeSOS = async () => {
    if (!activeSOS || isAcknowledging) return;
    setIsAcknowledging(true);
    setActionFeedback(null);
    try {
      await storageService.acknowledgeSOS(
        activeSOS.id,
        parseInt(etaInput, 10) || 10,
        "I'm on my way! Please stay calm and seated."
      );
      setActionFeedback({ type: 'success', text: 'SOS acknowledged. Senior notified of your arrival ETA.' });
      onRefreshData();
    } catch (e: any) {
      setActionFeedback({ type: 'error', text: e?.message || 'Could not acknowledge SOS alert.' });
    } finally {
      setIsAcknowledging(false);
    }
  };

  const handleCreateMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!senior || !newMedName.trim() || !newMedDosage.trim() || isSavingMed) return;
    setIsSavingMed(true);
    setActionFeedback(null);

    try {
      await storageService.addMedicine({
        seniorId: senior.id,
        name: newMedName.trim(),
        dosage: newMedDosage.trim(),
        scheduleTimes: [newMedTime],
        mealTiming: newMedMeal,
        purpose: newMedPurpose.trim() || 'Prescription',
        inventoryRemaining: Math.max(0, parseInt(newMedStock, 10) || 30),
        refillThreshold: 5,
      });

      setShowAddMed(false);
      setNewMedName('');
      setNewMedDosage('');
      setNewMedPurpose('');
      setActionFeedback({ type: 'success', text: 'Prescription added to schedule.' });
      onRefreshData();
    } catch (e: any) {
      setActionFeedback({ type: 'error', text: e?.message || 'Could not save prescription.' });
    } finally {
      setIsSavingMed(false);
    }
  };

  const handleRefillMedicine = async (med: Medicine) => {
    setActionFeedback(null);
    try {
      await storageService.updateMedicine(med.id, {
        inventoryRemaining: med.inventoryRemaining + 15,
      });
      setActionFeedback({ type: 'success', text: `Updated stock for ${med.name}.` });
      onRefreshData();
    } catch (e: any) {
      setActionFeedback({ type: 'error', text: e?.message || 'Could not update stock.' });
    }
  };

  const handleDeleteMedicine = async (med: Medicine) => {
    setActionFeedback(null);
    try {
      await storageService.deleteMedicine(med.id);
      setActionFeedback({ type: 'success', text: `Removed ${med.name} from active prescriptions.` });
      onRefreshData();
    } catch (e: any) {
      setActionFeedback({ type: 'error', text: e?.message || 'Could not remove medicine.' });
    }
  };

  const handleCreateVolunteerRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!senior || !volTitle.trim() || isCreatingTask) return;
    setIsCreatingTask(true);
    setActionFeedback(null);
    try {
      await storageService.createVolunteerTask({
        seniorId: senior.id,
        category: volCategory,
        title: volTitle.trim(),
        description: volDesc.trim() || 'Requested by family caregiver.',
        urgency: volUrgency,
        preferredTime: volPreferredTime.trim() || 'Today',
      });
      setVolTitle('');
      setVolDesc('');
      setShowVolForm(false);
      setActionFeedback({ type: 'success', text: 'Volunteer assistance request dispatched.' });
      onRefreshData();
    } catch (e: any) {
      setActionFeedback({ type: 'error', text: e?.message || 'Failed to create volunteer request.' });
    } finally {
      setIsCreatingTask(false);
    }
  };

  const handleOpenDoctorSummary = async () => {
    if (!senior || loadingDoctorSummary) return;
    setLoadingDoctorSummary(true);
    setActionFeedback(null);
    try {
      const summary = await storageService.getDoctorSummary(senior.id);
      setDoctorSummary(summary);
      setShowDoctorModal(true);
    } catch (e: any) {
      setActionFeedback({ type: 'error', text: e?.message || 'Could not load doctor visit summary.' });
    } finally {
      setLoadingDoctorSummary(false);
    }
  };

  const handlePostFamilyMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!senior || !familyNote.trim() || isPostingNote) return;

    setIsPostingNote(true);
    setActionFeedback(null);
    try {
      await storageService.addFamilyPost({
        seniorId: senior.id,
        message: familyNote.trim(),
        imageUrl: familyImgUrl.trim() || undefined,
      });
      setFamilyNote('');
      setFamilyImgUrl('');
      setActionFeedback({ type: 'success', text: 'Message shared to your parent’s screen.' });
      onRefreshData();
    } catch (e: any) {
      setActionFeedback({ type: 'error', text: e?.message || 'Could not post family greeting.' });
    } finally {
      setIsPostingNote(false);
    }
  };

  const handleAddEmergencyContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!senior || !contactName.trim() || !contactRel.trim() || !contactPhone.trim() || isSavingContact) return;
    setIsSavingContact(true);
    setActionFeedback(null);
    try {
      await storageService.addEmergencyContact({
        seniorId: senior.id,
        name: contactName.trim(),
        relationship: contactRel.trim(),
        phone: contactPhone.trim(),
        isPrimary: emergencyContacts.length === 0,
        notifyViaSms: true,
        notifyViaCall: true,
      });
      setContactName('');
      setContactRel('');
      setContactPhone('');
      setShowAddContact(false);
      setActionFeedback({ type: 'success', text: 'Emergency contact added.' });
      onRefreshData();
    } catch (e: any) {
      setActionFeedback({ type: 'error', text: e?.message || 'Could not add emergency contact.' });
    } finally {
      setIsSavingContact(false);
    }
  };

  const handleDeleteEmergencyContact = async (contactId: string) => {
    if (!senior) return;
    setActionFeedback(null);
    try {
      await storageService.deleteEmergencyContact(contactId, senior.id);
      setActionFeedback({ type: 'success', text: 'Emergency contact removed.' });
      onRefreshData();
    } catch (e: any) {
      setActionFeedback({ type: 'error', text: e?.message || 'Could not delete emergency contact.' });
    }
  };

  // Onboarding Empty State when Caregiver has not linked a Senior yet
  if (careLinks.length === 0 || !senior) {
    return (
      <div className="space-y-6">
        <section id="caregiver-dashboard" className="rounded-3xl p-6 sm:p-10 bg-white border border-slate-200 max-w-2xl mx-auto">
          <div className="flex items-center gap-3.5 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <Key className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900">{t.caregiverLinkTitle}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Signed in as {caregiverUser.name}. Enter a single-use invite code from a senior&apos;s Family Care Circle section.
              </p>
            </div>
          </div>

          {redeemFeedback && (
            <div
              role={redeemFeedback.type === 'error' ? 'alert' : undefined}
              className={`mb-4 p-3.5 rounded-xl border text-xs font-semibold ${
                redeemFeedback.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {redeemFeedback.text}
            </div>
          )}

          <form onSubmit={handleRedeemCode} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Senior Invite Code
                </label>
                <input
                  type="text"
                  placeholder="e.g. A7K9P2"
                  value={redeemCodeInput}
                  onChange={(e) => setRedeemCodeInput(e.target.value.toUpperCase())}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold uppercase bg-slate-50 focus:bg-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Your Relationship
                </label>
                <input
                  type="text"
                  placeholder="e.g. Daughter, Son, Spouse"
                  value={redeemRelationship}
                  onChange={(e) => setRedeemRelationship(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-slate-50 focus:bg-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isRedeeming || !redeemCodeInput.trim()}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm transition-colors"
            >
              {isRedeeming ? 'Verifying & Linking...' : 'Link Senior Dashboard'}
            </button>
          </form>
        </section>
      </div>
    );
  }

  const todayStr = getLocalDateString();
  const { totalDosesToday, takenToday, percentage: adherenceToday } = calculateDailyAdherence(
    medicines,
    logs,
    todayStr
  );
  const latestCheckIn = checkIns[0];

  return (
    <div className="space-y-8">
      {actionFeedback && (
        <div
          role={actionFeedback.type === 'error' ? 'alert' : undefined}
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            actionFeedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{actionFeedback.text}</span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-xs underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Multi-senior switcher when linked to >1 senior */}
      {careLinks.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 bg-white p-3 rounded-2xl border border-slate-200">
          <span className="text-xs font-semibold text-slate-500 px-2 flex items-center gap-1.5">
            <Users className="w-4 h-4" /> {t.activeSenior}:
          </span>
          {careLinks.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => onSelectSenior(link.seniorId)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                selectedSeniorId === link.seniorId
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              {link.seniorName}
            </button>
          ))}
        </div>
      )}

      {/* 1. Critical Active SOS Banner */}
      {activeSOS && ACTIVE_SOS_STATUS_SET.has(activeSOS.status) && (
        <section className="rounded-3xl p-6 sm:p-8 bg-red-600 text-white border-2 border-red-400">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-red-400/50">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-white text-red-600 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-red-100">
                  {t.activeSOSAlertBanner}
                  {activeSOS.status === 'failed'
                    ? ' · SMS DELIVERY FAILED'
                    : activeSOS.status === 'partial_failure'
                    ? ' · PARTIAL DELIVERY'
                    : ''}
                </p>
                <h3 className="text-2xl sm:text-3xl font-bold mt-1">
                  {senior.name} Pressed Emergency SOS
                </h3>
                <p className="text-sm text-red-100 font-medium mt-1 tabular-nums">
                  Triggered: {new Date(activeSOS.timestamp).toLocaleTimeString()} · Phone: {senior.phone || 'Not provided'}
                </p>
              </div>
            </div>

            {senior.phone && (
              <a
                href={`tel:${senior.phone}`}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-red-700 hover:bg-red-50 font-bold text-sm flex items-center gap-2 self-start md:self-auto whitespace-nowrap"
              >
                <PhoneCall className="w-4 h-4" />
                <span>Call Senior Directly</span>
              </a>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-5 text-sm">
            <div className="p-4 rounded-2xl bg-black/20 border border-white/20">
              <p className="text-xs font-semibold text-red-100">Live GPS Coordinates</p>
              <p className="font-semibold text-white mt-1 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-white" />
                {activeSOS.location.address || `${activeSOS.location.lat}, ${activeSOS.location.lng}`}
              </p>
              {activeSOS.batteryLevel !== undefined && (
                <p className="text-xs text-red-100 mt-2 flex items-center gap-1.5 tabular-nums">
                  <BatteryCharging className="w-4 h-4 text-emerald-300" />
                  Phone Battery: {activeSOS.batteryLevel}%
                </p>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-black/20 border border-white/20">
              <p className="text-xs font-semibold text-red-100">Contact Delivery Tracking</p>
              <div className="space-y-1.5 mt-2">
                {activeSOS.contactsNotified.length === 0 ? (
                  <p className="text-xs text-amber-200">No contacts notified automatically — call senior or 108 directly.</p>
                ) : (
                  activeSOS.contactsNotified.map((c, i) => (
                    <div key={i} className="flex justify-between gap-2 text-xs font-medium">
                      <span>{c.name}</span>
                      <span
                        className={`font-semibold ${
                          c.status === 'failed' ? 'text-amber-200' : 'text-emerald-200'
                        }`}
                      >
                        {c.status === 'delivered'
                          ? 'Delivered'
                          : c.status === 'sent'
                          ? c.provider === 'local-dev-mock'
                            ? 'Sent (Local Test)'
                            : 'Sent'
                          : c.status === 'failed'
                          ? 'Failed'
                          : 'Sending...'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white text-slate-900 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h4 className="font-bold text-base text-slate-900">
                {activeSOS.status === 'acknowledged'
                  ? 'Emergency Response Confirmed'
                  : 'Acknowledge Emergency & Reassure Senior'}
              </h4>
              <p className="text-xs text-slate-600">
                {activeSOS.status === 'acknowledged'
                  ? `Responded by ${activeSOS.caregiverAcknowledgment?.caregiverName || 'Responder'}${
                      activeSOS.caregiverAcknowledgment?.etaMinutes
                        ? ` (ETA ~${activeSOS.caregiverAcknowledgment.etaMinutes} min)`
                        : ''
                    }.`
                  : 'Updates the senior screen immediately with your arrival ETA.'}
              </p>
            </div>

            {activeSOS.status === 'acknowledged' ? (
              <div className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-100 text-emerald-900 font-bold text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>Acknowledged</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-2 rounded-xl text-xs font-semibold">
                  <span>ETA</span>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={etaInput}
                    onChange={(e) => setEtaInput(e.target.value)}
                    className="w-12 bg-white px-1.5 py-0.5 rounded border border-slate-300 text-center font-bold tabular-nums"
                  />
                  <span>min</span>
                </div>

                <button
                  onClick={handleAcknowledgeSOS}
                  disabled={isAcknowledging}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isAcknowledging ? 'Updating...' : t.imOnMyWay}</span>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 2. Senior Overview & Metrics */}
      <section id="caregiver-dashboard" className="scroll-mt-24 rounded-3xl p-6 sm:p-8 bg-white border border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center text-2xl shrink-0" aria-hidden="true">
              👵
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900">{senior.name}</h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5 tabular-nums">
                Active Care Link · Phone: {senior.phone || 'Not provided'} · Blood Group: {senior.bloodGroup || 'Not recorded'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleOpenDoctorSummary}
              disabled={loadingDoctorSummary}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              <span>{loadingDoctorSummary ? 'Loading Brief...' : t.doctorSummary}</span>
            </button>
            <button
              onClick={onRefreshData}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
              title="Refresh data"
              aria-label="Refresh data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mt-6">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">{t.medAdherenceRate}</p>
            <div className="flex items-baseline gap-2 mt-2 tabular-nums">
              <span className="text-3xl font-bold text-emerald-600">{adherenceToday}%</span>
              <span className="text-xs text-slate-600 font-medium">
                {takenToday}/{totalDosesToday} doses today
              </span>
            </div>
            <div className="w-full bg-slate-200 rounded-full h-2 mt-3 overflow-hidden">
              <div className="bg-emerald-600 h-full" style={{ width: `${adherenceToday}%` }} />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">{t.lastCheckIn}</p>
            <div className="mt-2">
              <p className="text-base font-bold text-slate-900">
                {latestCheckIn?.status === 'great'
                  ? t.checkInGreat
                  : latestCheckIn?.status === 'okay'
                  ? t.checkInOkay
                  : latestCheckIn?.status === 'unwell'
                  ? t.checkInUnwell
                  : 'No check-in yet'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {latestCheckIn ? formatLocalDateNice(latestCheckIn.timestamp, language) : 'Waiting for check-in'}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Primary Physician</p>
            <p className="text-base font-bold text-slate-900 mt-2">
              {senior.doctorInfo?.name || 'Not recorded yet'}
            </p>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
              {senior.doctorInfo?.nextAppointment || 'No appointment scheduled'}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Prescription Manager */}
      <section id="caregiver-prescriptions" className="scroll-mt-24 rounded-3xl p-6 sm:p-8 bg-white border border-slate-200">
        <div className="flex items-center justify-between pb-6 border-b border-slate-200">
          <div>
            <h3 className="text-xl font-bold text-slate-900">{t.caregiverPrescriptionsTitle}</h3>
            <p className="text-xs text-slate-500">Manage medications, doses, and refill thresholds</p>
          </div>
          <button
            onClick={() => setShowAddMed(!showAddMed)}
            className="min-h-[44px] flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addNewMedicine}</span>
          </button>
        </div>

        {showAddMed && (
          <form onSubmit={handleCreateMedicine} className="p-5 my-6 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-4">
            <h4 className="font-bold text-sm text-emerald-950">Add New Prescription</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">Medicine Name</label>
                <input
                  type="text"
                  placeholder="e.g. Amlodipine 5mg"
                  value={newMedName}
                  onChange={(e) => setNewMedName(e.target.value)}
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Dosage</label>
                <input
                  type="text"
                  placeholder="e.g. 5 mg / 1 tablet"
                  value={newMedDosage}
                  onChange={(e) => setNewMedDosage(e.target.value)}
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Schedule Time</label>
                <input
                  type="time"
                  value={newMedTime}
                  onChange={(e) => setNewMedTime(e.target.value)}
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 text-xs bg-white font-semibold tabular-nums"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Meal Relation</label>
                <select
                  value={newMedMeal}
                  onChange={(e) => setNewMedMeal(e.target.value as 'before' | 'after' | 'with')}
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  <option value="after">After Food</option>
                  <option value="before">Before Food</option>
                  <option value="with">With Food</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Purpose</label>
                <input
                  type="text"
                  placeholder="e.g. Blood Pressure"
                  value={newMedPurpose}
                  onChange={(e) => setNewMedPurpose(e.target.value)}
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Stock Count</label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={newMedStock}
                  onChange={(e) => setNewMedStock(e.target.value)}
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 text-xs bg-white font-semibold tabular-nums"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddMed(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingMed}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold"
              >
                {isSavingMed ? 'Saving...' : 'Save Prescription'}
              </button>
            </div>
          </form>
        )}

        {medicines.length === 0 ? (
          <p className="py-6 text-sm text-slate-500">
            No prescriptions added for {senior.name} yet. Click &ldquo;{t.addNewMedicine}&rdquo; above to create one.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
            {medicines.map((med) => (
              <div key={med.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    {med.name} · <span className="font-medium text-slate-600">{med.dosage}</span>
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 tabular-nums">
                    {med.scheduleTimes.map(formatScheduleTime).join(', ')} · {med.mealTiming} food
                  </p>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    Remaining: {med.inventoryRemaining} tablets
                  </p>
                </div>

                <div className="flex flex-col items-end gap-2 shrink-0">
                  <span
                    className={`text-xs font-semibold ${
                      med.inventoryRemaining <= med.refillThreshold ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {med.inventoryRemaining <= med.refillThreshold ? 'Refill Needed' : 'In Stock'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRefillMedicine(med)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 text-[11px] font-semibold text-emerald-700"
                    >
                      +15 Stock
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteMedicine(med)}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-700"
                      aria-label={`Delete ${med.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Volunteer Support Coordination */}
      <section id="caregiver-volunteer" className="scroll-mt-24 rounded-3xl p-6 sm:p-8 bg-white border border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <HandHelping className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-900">{t.caregiverVolunteerTitle}</h3>
              <p className="text-xs text-slate-500">
                Dispatch verified local volunteers for pharmacy pickups, groceries, or clinic escorts
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowVolForm(!showVolForm)}
            className="min-h-[44px] flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs sm:text-sm transition-colors self-start sm:self-auto whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.volunteerRequestHelp}</span>
          </button>
        </div>

        {showVolForm && (
          <form onSubmit={handleCreateVolunteerRequest} className="p-5 my-5 rounded-2xl bg-teal-50/60 border border-teal-200 space-y-4">
            <h4 className="font-bold text-sm text-teal-950">New Volunteer Request for {senior.name}</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">Category</label>
                <select
                  value={volCategory}
                  onChange={(e) => setVolCategory(e.target.value as VolunteerTaskCategory)}
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  <option value="pharmacy">Pharmacy Pickup</option>
                  <option value="groceries">Groceries &amp; Essentials</option>
                  <option value="hospital_escort">Hospital Escort</option>
                  <option value="companionship">Companionship Visit</option>
                  <option value="tech_help">Phone / Tech Help</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Request Title</label>
                <input
                  type="text"
                  value={volTitle}
                  onChange={(e) => setVolTitle(e.target.value)}
                  placeholder="e.g. Collect BP tablets"
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Urgency</label>
                <select
                  value={volUrgency}
                  onChange={(e) => setVolUrgency(e.target.value as VolunteerTaskUrgency)}
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  <option value="routine">Routine</option>
                  <option value="soon">Today / Soon</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Preferred Time</label>
                <input
                  type="text"
                  value={volPreferredTime}
                  onChange={(e) => setVolPreferredTime(e.target.value)}
                  placeholder="Today, 5:00 PM"
                  className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Instructions for Volunteer</label>
              <textarea
                value={volDesc}
                onChange={(e) => setVolDesc(e.target.value)}
                rows={2}
                placeholder="Include pharmacy name, items needed, or gate instructions..."
                className="w-full mt-1 p-2.5 rounded-xl border border-slate-300 text-xs bg-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowVolForm(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isCreatingTask}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-semibold"
              >
                {isCreatingTask ? 'Dispatching...' : 'Dispatch to Volunteers'}
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-100 mt-4">
          {volunteerTasks.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">No volunteer requests created yet.</p>
          ) : (
            volunteerTasks.slice(0, 6).map((task) => (
              <div key={task.id} className="py-4 first:pt-2 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="font-bold text-sm text-slate-900">{task.title}</h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {task.category.replace('_', ' ')} · {task.preferredTime} ·{' '}
                    <span
                      className={
                        task.status === 'completed'
                          ? 'text-emerald-700 font-semibold'
                          : task.status === 'open'
                          ? 'text-amber-700 font-semibold'
                          : 'text-blue-700 font-semibold'
                      }
                    >
                      {task.status === 'open'
                        ? 'Waiting for volunteer'
                        : task.status === 'accepted'
                        ? `Accepted by ${task.volunteerName}`
                        : task.status === 'in_progress'
                        ? `In progress (${task.volunteerName})`
                        : `Completed by ${task.volunteerName || 'Volunteer'}`}
                    </span>
                  </p>
                  {task.completionNotes && (
                    <p className="text-xs text-slate-500 mt-1">Note: {task.completionNotes}</p>
                  )}
                </div>

                {task.volunteerPhone && task.status !== 'completed' && (
                  <a
                    href={`tel:${task.volunteerPhone}`}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-center whitespace-nowrap"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Call {task.volunteerName?.split(' ')[0]}</span>
                  </a>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* 5. Emergency Contacts, Care Linking & Family Greeting */}
      <div id="caregiver-family" className="scroll-mt-24 space-y-6">
        <section className="rounded-3xl p-6 sm:p-8 bg-white border border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center">
                <PhoneCall className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900">{t.caregiverContactsTitle} · {senior.name}</h3>
                <p className="text-xs text-slate-500">Notified immediately when SOS is triggered</p>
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

          {showAddContact && (
            <form onSubmit={handleAddEmergencyContact} className="p-4 mb-5 rounded-2xl bg-rose-50/60 border border-rose-200 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <input
                type="text"
                placeholder="Contact Name"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="p-2.5 rounded-xl border border-slate-300 bg-white"
                required
              />
              <input
                type="text"
                placeholder="Relationship"
                value={contactRel}
                onChange={(e) => setContactRel(e.target.value)}
                className="p-2.5 rounded-xl border border-slate-300 bg-white"
                required
              />
              <input
                type="tel"
                placeholder="Phone (+91...)"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="p-2.5 rounded-xl border border-slate-300 bg-white tabular-nums"
                required
              />
              <button
                type="submit"
                disabled={isSavingContact}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-semibold"
              >
                {isSavingContact ? 'Saving...' : 'Save Contact'}
              </button>
            </form>
          )}

          {emergencyContacts.length === 0 ? (
            <p className="text-sm text-slate-500">No emergency contacts added for {senior.name} yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {emergencyContacts.map((c) => (
                <div key={c.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-900 truncate">{c.name}</p>
                    <p className="text-xs text-slate-600 tabular-nums">
                      {c.relationship} · {c.phone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteEmergencyContact(c.id)}
                    className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-700"
                    aria-label={`Remove ${c.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-3xl p-6 sm:p-8 bg-white border border-slate-200">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-900">{t.caregiverLinkingTitle}</h3>
              <p className="text-xs text-slate-500">Manage your active senior links or link another parent using an invite code</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4">
            <div className="p-5 rounded-2xl bg-indigo-50/50 border border-indigo-200 space-y-3">
              <p className="font-bold text-sm text-indigo-950">Active Linked Seniors ({careLinks.length})</p>
              <div className="space-y-2">
                {careLinks.map((link) => (
                  <div key={link.id} className="p-3 rounded-xl bg-white border border-indigo-100 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{link.seniorName}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">{link.seniorPhone || 'Linked account'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeLink(link.id)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-700 text-[11px] font-semibold text-slate-600"
                    >
                      Unlink
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="font-bold text-sm text-slate-900">Link Another Senior to Your Dashboard</p>
              <p className="text-xs text-slate-600 mt-1">
                Enter the single-use invite code generated on your parent&apos;s device.
              </p>
              <form onSubmit={handleRedeemCode} className="mt-4 flex items-center gap-2">
                <input
                  type="text"
                  placeholder="e.g. A7K9P2"
                  value={redeemCodeInput}
                  onChange={(e) => setRedeemCodeInput(e.target.value.toUpperCase())}
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold uppercase bg-white"
                />
                <button
                  type="submit"
                  disabled={isRedeeming || !redeemCodeInput.trim()}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-xs whitespace-nowrap"
                >
                  {isRedeeming ? 'Linking...' : 'Link Senior'}
                </button>
              </form>
              {redeemFeedback && (
                <p
                  className={`text-xs font-semibold mt-2 ${
                    redeemFeedback.type === 'error' ? 'text-rose-700' : 'text-indigo-700'
                  }`}
                >
                  {redeemFeedback.text}
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-3xl p-6 sm:p-8 bg-white border border-slate-200 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Heart className="w-5 h-5 fill-current" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-900">{t.caregiverGreetingTitle}</h3>
              <p className="text-xs text-slate-500">Appears directly on {senior.name}&apos;s home screen</p>
            </div>
          </div>

          <form onSubmit={handlePostFamilyMessage} className="space-y-3">
            <textarea
              value={familyNote}
              onChange={(e) => setFamilyNote(e.target.value)}
              placeholder="Write a warm message for your parent..."
              className="w-full p-3.5 rounded-2xl border border-slate-300 text-sm focus:outline-none focus:border-rose-500"
              rows={3}
            />
            <div className="flex flex-col sm:flex-row items-center gap-2">
              <input
                type="url"
                placeholder="Photo URL (optional, https://...)"
                value={familyImgUrl}
                onChange={(e) => setFamilyImgUrl(e.target.value)}
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-xs w-full"
              />
              <button
                type="submit"
                disabled={isPostingNote || !familyNote.trim()}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-semibold text-xs sm:text-sm transition-colors flex items-center gap-2 self-end sm:self-auto whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                <span>{isPostingNote ? 'Sharing...' : 'Share to Senior Screen'}</span>
              </button>
            </div>
          </form>

          {familyPosts.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <p className="text-xs font-semibold text-slate-500">Recent Family Messages ({familyPosts.length})</p>
              <div className="space-y-2">
                {familyPosts.slice(0, 3).map((post) => (
                  <div key={post.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <span className="font-bold text-slate-900">{post.authorName}:</span>{' '}
                    <span className="text-slate-700">{post.message}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {showDoctorModal && doctorSummary && (
        <DoctorSummaryModal
          summary={doctorSummary}
          onClose={() => setShowDoctorModal(false)}
          language={language}
        />
      )}
    </div>
  );
};
