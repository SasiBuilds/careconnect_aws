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
} from '../../types';
import { storageService } from '../../services/storageService';
import { getTranslation } from '../../utils/translations';
import { getLocalDateString, formatScheduleTime, formatLocalDateNice } from '../../utils/dateUtils';
import { DoctorSummaryModal } from './DoctorSummaryModal';

export type CaregiverSectionId =
  | 'dashboard'
  | 'prescriptions'
  | 'volunteer'
  | 'family';

interface CaregiverModuleProps {
  caregiverUser: UserProfile;
  senior: UserProfile;
  medicines: Medicine[];
  logs: MedicationLog[];
  activeSOS: SOSAlert | null;
  checkIns: CheckIn[];
  volunteerTasks: VolunteerTask[];
  onRefreshData: () => void;
  language: SupportedLanguage;
}

export const CaregiverModule: React.FC<CaregiverModuleProps> = ({
  caregiverUser,
  senior,
  medicines,
  logs,
  activeSOS,
  checkIns,
  volunteerTasks,
  onRefreshData,
  language,
}) => {
  const t = getTranslation(language);
  const [showDoctorModal, setShowDoctorModal] = useState(false);
  const [doctorSummary, setDoctorSummary] = useState<DoctorSummaryReport | null>(null);

  const [generatedInviteCode, setGeneratedInviteCode] = useState<string | null>(null);
  const [redeemCodeInput, setRedeemCodeInput] = useState('');
  const [redeemStatus, setRedeemStatus] = useState<string | null>(null);

  const [showAddMed, setShowAddMed] = useState(false);
  const [newMedName, setNewMedName] = useState('');
  const [newMedDosage, setNewMedDosage] = useState('');
  const [newMedTime, setNewMedTime] = useState('08:00');
  const [newMedMeal, setNewMedMeal] = useState<'before' | 'after' | 'with'>('after');
  const [newMedPurpose, setNewMedPurpose] = useState('');
  const [newMedStock, setNewMedStock] = useState('30');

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

  const handleGenerateCode = async () => {
    try {
      const invite = await storageService.generateInviteCode(senior.id);
      setGeneratedInviteCode(invite.code);
    } catch (e) {
      console.error(e);
    }
  };

  const handleRedeemCode = async () => {
    if (!redeemCodeInput.trim()) return;
    try {
      const res = await storageService.redeemInviteCode(redeemCodeInput.trim(), caregiverUser.id);
      if (res.success) {
        setRedeemStatus('Senior successfully linked.');
        setRedeemCodeInput('');
        onRefreshData();
      } else {
        setRedeemStatus(`Error: ${res.error}`);
      }
    } catch (e: any) {
      setRedeemStatus(`Error: ${e.message}`);
    }
  };

  const handleAcknowledgeSOS = async () => {
    if (!activeSOS) return;
    setIsAcknowledging(true);
    try {
      await storageService.acknowledgeSOS(
        activeSOS.id,
        caregiverUser.id,
        parseInt(etaInput, 10) || 10,
        "I'm on my way! Please stay calm and seated.",
        'caregiver'
      );
      onRefreshData();
    } catch (e) {
      console.error('Error acknowledging SOS:', e);
    } finally {
      setIsAcknowledging(false);
    }
  };

  const handleCreateMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMedName.trim() || !newMedDosage.trim()) return;

    try {
      await storageService.addMedicine({
        seniorId: senior.id,
        name: newMedName.trim(),
        dosage: newMedDosage.trim(),
        scheduleTimes: [newMedTime],
        mealTiming: newMedMeal,
        purpose: newMedPurpose.trim() || 'Prescription',
        inventoryRemaining: parseInt(newMedStock, 10) || 30,
        refillThreshold: 5,
        isActive: true,
      });

      setShowAddMed(false);
      setNewMedName('');
      setNewMedDosage('');
      setNewMedPurpose('');
      onRefreshData();
    } catch (e) {
      console.error('Error adding medicine:', e);
    }
  };

  const handleCreateVolunteerRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!volTitle.trim()) return;
    setIsCreatingTask(true);
    try {
      await storageService.createVolunteerTask({
        seniorId: senior.id,
        requestedById: caregiverUser.id,
        requestedByRole: 'caregiver',
        category: volCategory,
        title: volTitle.trim(),
        description: volDesc.trim() || 'Requested by family caregiver.',
        urgency: volUrgency,
        preferredTime: volPreferredTime.trim() || 'Today',
      });
      setVolTitle('');
      setVolDesc('');
      setShowVolForm(false);
      onRefreshData();
    } catch (e) {
      console.error('Error creating volunteer request:', e);
    } finally {
      setIsCreatingTask(false);
    }
  };

  const handleOpenDoctorSummary = async () => {
    try {
      const summary = await storageService.getDoctorSummary(senior.id);
      setDoctorSummary(summary);
      setShowDoctorModal(true);
    } catch (e) {
      console.error('Error loading doctor summary:', e);
    }
  };

  const handlePostFamilyMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!familyNote.trim()) return;

    setIsPostingNote(true);
    try {
      await storageService.addFamilyPost({
        seniorId: senior.id,
        authorId: caregiverUser.id,
        authorName: caregiverUser.name || 'Caregiver',
        authorRole: 'Family Caregiver',
        message: familyNote.trim(),
        imageUrl: familyImgUrl.trim() || undefined,
      });
      setFamilyNote('');
      setFamilyImgUrl('');
      onRefreshData();
    } catch (e) {
      console.error('Error posting family greeting:', e);
    } finally {
      setIsPostingNote(false);
    }
  };

  const todayStr = getLocalDateString();
  const todayLogs = logs.filter((l) => l.localDate === todayStr);
  const totalDosesToday = medicines.reduce((sum, m) => sum + (m.isActive ? m.scheduleTimes.length : 0), 0);
  const takenToday = todayLogs.filter((l) => l.status === 'taken').length;
  const adherenceToday = totalDosesToday > 0 ? Math.round((takenToday / totalDosesToday) * 100) : 100;
  const latestCheckIn = checkIns[0];

  return (
    <div className="space-y-8">
      {/* 1. Critical Active SOS Banner */}
      {activeSOS && ['triggered', 'delivering', 'delivered', 'acknowledged'].includes(activeSOS.status) && (
        <section className="rounded-3xl p-6 sm:p-8 bg-red-600 text-white border-2 border-red-400">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-red-400/50">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-white text-red-600 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-red-100">
                  {t.activeSOSAlertBanner}
                </p>
                <h3 className="text-2xl sm:text-3xl font-bold mt-1">
                  {senior.name} Pressed Emergency SOS
                </h3>
                <p className="text-sm text-red-100 font-medium mt-1 tabular-nums">
                  Triggered: {new Date(activeSOS.timestamp).toLocaleTimeString()} · Phone: {senior.phone}
                </p>
              </div>
            </div>

            <a
              href={`tel:${senior.phone}`}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-red-700 hover:bg-red-50 font-bold text-sm flex items-center gap-2 self-start md:self-auto whitespace-nowrap"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Call Senior Directly</span>
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-5 text-sm">
            <div className="p-4 rounded-2xl bg-black/20 border border-white/20">
              <p className="text-xs font-semibold text-red-100">Live GPS Coordinates</p>
              <p className="font-semibold text-white mt-1 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-white" />
                {activeSOS.location.address || `${activeSOS.location.lat}, ${activeSOS.location.lng}`}
              </p>
              <p className="text-xs text-red-100 mt-2 flex items-center gap-1.5 tabular-nums">
                <BatteryCharging className="w-4 h-4 text-emerald-300" />
                Phone Battery: {activeSOS.batteryLevel}%
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-black/20 border border-white/20">
              <p className="text-xs font-semibold text-red-100">Contact Delivery Tracking</p>
              <div className="space-y-1.5 mt-2">
                {activeSOS.contactsNotified.map((c, i) => (
                  <div key={i} className="flex justify-between text-xs font-medium">
                    <span>{c.name}</span>
                    <span className="text-emerald-200 font-semibold">
                      {c.status === 'delivered' ? 'Delivered' : 'Sending...'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white text-slate-900 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h4 className="font-bold text-base text-slate-900">
                Acknowledge Emergency &amp; Reassure Senior
              </h4>
              <p className="text-xs text-slate-600">
                {activeSOS.status === 'acknowledged'
                  ? `Already acknowledged by ${activeSOS.caregiverAcknowledgment?.caregiverName}`
                  : 'Updates the senior screen immediately with your arrival ETA.'}
              </p>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-2 rounded-xl text-xs font-semibold">
                <span>ETA</span>
                <input
                  type="number"
                  value={etaInput}
                  onChange={(e) => setEtaInput(e.target.value)}
                  className="w-12 bg-white px-1.5 py-0.5 rounded border border-slate-300 text-center font-bold tabular-nums"
                />
                <span>min</span>
              </div>

              <button
                onClick={handleAcknowledgeSOS}
                disabled={isAcknowledging}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isAcknowledging ? 'Updating...' : t.imOnMyWay}</span>
              </button>
            </div>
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
                Active Care Link · Phone: {senior.phone} · Blood Group: {senior.bloodGroup || 'B+'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleOpenDoctorSummary}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              <span>{t.doctorSummary}</span>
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
                {latestCheckIn?.status === 'great' ? 'Feeling Great' : latestCheckIn?.status === 'okay' ? 'A Bit Tired' : latestCheckIn?.status === 'unwell' ? 'Feeling Unwell' : 'Pending'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {latestCheckIn ? formatLocalDateNice(latestCheckIn.timestamp, language) : 'No recent log'}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Next Doctor Appointment</p>
            <p className="text-base font-bold text-slate-900 mt-2">
              {senior.doctorInfo?.name || 'Dr. K. Srinivas, MD'}
            </p>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
              {senior.doctorInfo?.nextAppointment || 'Nov 14, 10:30 AM'}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Prescription Manager */}
      <section id="caregiver-prescriptions" className="scroll-mt-24 rounded-3xl p-6 sm:p-8 bg-white border border-slate-200">
        <div className="flex items-center justify-between pb-6 border-b border-slate-200">
          <div>
            <h3 className="text-xl font-bold text-slate-900">Senior Prescriptions &amp; Schedule</h3>
            <p className="text-xs text-slate-500">
              Manage medications, doses, and refill thresholds
            </p>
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
                className="min-h-[40px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                Save Prescription
              </button>
            </div>
          </form>
        )}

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

              <span className={`text-xs font-semibold shrink-0 ${
                med.inventoryRemaining <= med.refillThreshold ? 'text-amber-700' : 'text-emerald-700'
              }`}>
                {med.inventoryRemaining <= med.refillThreshold ? 'Refill Needed' : 'In Stock'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Volunteer Support Coordination */}
      <section id="caregiver-volunteer" className="scroll-mt-24 rounded-3xl p-6 sm:p-8 bg-white border border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <HandHelping className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-900">Community Volunteer Assistance</h3>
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
            <span>Request Volunteer Help</span>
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
                className="min-h-[40px] px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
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
                    <span className={
                      task.status === 'completed'
                        ? 'text-emerald-700 font-semibold'
                        : task.status === 'open'
                        ? 'text-amber-700 font-semibold'
                        : 'text-blue-700 font-semibold'
                    }>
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

      {/* 5. Family Linking & Greeting */}
      <div id="caregiver-family" className="scroll-mt-24 space-y-6">
        <section className="rounded-3xl p-6 sm:p-8 bg-white border border-slate-200">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-900">Verified Caregiver Account Linking</h3>
              <p className="text-xs text-slate-500">
                Single-use invite codes with 24-hour expiration
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4">
            <div className="p-5 rounded-2xl bg-indigo-50/50 border border-indigo-200">
              <p className="font-bold text-sm text-indigo-950">Generate Invite Code for New Caregiver</p>
              <p className="text-xs text-indigo-800 mt-1">
                Share this single-use code with a family member to link their account to {senior.name}.
              </p>
              <div className="mt-4 flex items-center gap-3">
                <button
                  onClick={handleGenerateCode}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs whitespace-nowrap"
                >
                  {t.generateInviteCode}
                </button>
                {generatedInviteCode && (
                  <span className="px-3 py-1.5 rounded-xl bg-white border border-indigo-400 font-mono font-bold text-indigo-900 text-base tabular-nums">
                    {generatedInviteCode}
                  </span>
                )}
              </div>
              {generatedInviteCode && (
                <p className="text-xs text-indigo-700 mt-2 font-medium">
                  Valid for 24 hours · Single use only
                </p>
              )}
            </div>

            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="font-bold text-sm text-slate-900">Link Another Senior to Your Dashboard</p>
              <p className="text-xs text-slate-600 mt-1">
                Enter the single-use invite code generated on another parent&apos;s device.
              </p>
              <div className="mt-4 flex items-center gap-2">
                <input
                  type="text"
                  placeholder="e.g. CARE99"
                  value={redeemCodeInput}
                  onChange={(e) => setRedeemCodeInput(e.target.value.toUpperCase())}
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold uppercase bg-white"
                />
                <button
                  onClick={handleRedeemCode}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs whitespace-nowrap"
                >
                  Link Senior
                </button>
              </div>
              {redeemStatus && (
                <p className="text-xs font-semibold mt-2 text-indigo-700">{redeemStatus}</p>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-3xl p-6 sm:p-8 bg-white border border-slate-200">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Heart className="w-5 h-5 fill-current" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-900">Post Photo &amp; Greeting</h3>
              <p className="text-xs text-slate-500">
                Appears directly on the senior&apos;s home screen
              </p>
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
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs sm:text-sm transition-colors flex items-center gap-2 self-end sm:self-auto whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                <span>{isPostingNote ? 'Sharing...' : 'Share to Senior Screen'}</span>
              </button>
            </div>
          </form>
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
