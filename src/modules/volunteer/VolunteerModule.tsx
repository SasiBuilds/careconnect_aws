import React, { useEffect, useState } from 'react';
import {
  HandHelping,
  ShieldAlert,
  CheckCircle2,
  MapPin,
  PhoneCall,
  Clock,
  Pill,
  ShoppingBag,
  Stethoscope,
  Users,
  Laptop,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import {
  UserProfile,
  VolunteerTask,
  VolunteerTaskCategory,
  SOSAlert,
  SupportedLanguage,
} from '../../types';
import { storageService } from '../../services/storageService';
import { getTranslation } from '../../utils/translations';
import { formatLocalDateNice } from '../../utils/dateUtils';

export type VolunteerSectionId = 'dashboard' | 'open' | 'mine' | 'completed';

interface VolunteerModuleProps {
  volunteerUser: UserProfile;
  tasks: VolunteerTask[];
  activeSOSList: SOSAlert[];
  onRefreshData: () => void;
  onUserUpdated: (user: UserProfile) => void;
  language: SupportedLanguage;
  activeSection: VolunteerSectionId;
  onSelectSection: (section: VolunteerSectionId) => void;
}

export const VolunteerModule: React.FC<VolunteerModuleProps> = ({
  volunteerUser,
  tasks,
  activeSOSList,
  onRefreshData,
  onUserUpdated,
  language,
  activeSection,
  onSelectSection,
}) => {
  const t = getTranslation(language);

  const [categoryFilter, setCategoryFilter] = useState<'all' | VolunteerTaskCategory>('all');
  const [radiusKm, setRadiusKm] = useState<number>(volunteerUser.volunteerDetails?.radiusKm ?? 5);
  const [isAvailable, setIsAvailable] = useState<boolean>(volunteerUser.volunteerDetails?.isAvailable ?? true);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [completionNotesMap, setCompletionNotesMap] = useState<Record<string, string>>({});
  const [sosEta, setSosEta] = useState('8');
  const [acknowledgingSosId, setAcknowledgingSosId] = useState<string | null>(null);
  const [savingGeo, setSavingGeo] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const details = volunteerUser.volunteerDetails || {
    isVerified: false,
    badgeNumber: undefined,
    neighborhood: 'Local Area',
    radiusKm: 5,
    skills: ['Errands', 'Companionship'],
    isAvailable: true,
    completedTasksCount: 0,
    hoursContributed: 0,
  };

  useEffect(() => {
    setRadiusKm(volunteerUser.volunteerDetails?.radiusKm ?? 5);
    setIsAvailable(volunteerUser.volunteerDetails?.isAvailable ?? true);
  }, [
    volunteerUser.id,
    volunteerUser.volunteerDetails?.radiusKm,
    volunteerUser.volunteerDetails?.isAvailable,
  ]);

  useEffect(() => {
    setFeedback(null);
    setCompletionNotesMap({});
    setCategoryFilter('all');
  }, [volunteerUser.id]);

  const handleToggleAvailability = async () => {
    const next = !isAvailable;
    setIsAvailable(next);
    setFeedback(null);
    try {
      const updated = await storageService.updateVolunteerAvailability({
        isAvailable: next,
        radiusKm,
      });
      onUserUpdated(updated);
      setFeedback({ type: 'success', text: next ? 'You are now on duty for nearby requests.' : 'You are now marked off duty.' });
    } catch (e: any) {
      setIsAvailable(!next);
      setFeedback({ type: 'error', text: e?.message || 'Could not update availability.' });
    }
  };

  const handleRadiusChange = async (newRadius: number) => {
    const prev = radiusKm;
    setRadiusKm(newRadius);
    setFeedback(null);
    try {
      const updated = await storageService.updateVolunteerAvailability({
        isAvailable,
        radiusKm: newRadius,
      });
      onUserUpdated(updated);
      setFeedback({ type: 'success', text: `Service radius updated to ${newRadius} km.` });
    } catch (e: any) {
      setRadiusKm(prev);
      setFeedback({ type: 'error', text: e?.message || 'Could not update radius.' });
    }
  };

  const handleSetCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setFeedback({ type: 'error', text: 'Device GPS is unavailable in this browser. Locality matching remains active.' });
      return;
    }
    setSavingGeo(true);
    setFeedback(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const updated = await storageService.updateVolunteerAvailability({
            isAvailable,
            radiusKm,
            baseLat: pos.coords.latitude,
            baseLng: pos.coords.longitude,
          });
          onUserUpdated(updated);
          setFeedback({
            type: 'success',
            text: `GPS base location saved (${radiusKm} km radius matching active).`,
          });
        } catch (e: any) {
          setFeedback({ type: 'error', text: e?.message || 'Could not save GPS base location.' });
        } finally {
          setSavingGeo(false);
        }
      },
      () => {
        setSavingGeo(false);
        setFeedback({
          type: 'error',
          text: 'Location permission was denied or unavailable. Neighborhood matching remains active.',
        });
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleAcceptTask = async (taskId: string) => {
    setBusyTaskId(taskId);
    setFeedback(null);
    try {
      await storageService.acceptVolunteerTask(taskId);
      setFeedback({ type: 'success', text: 'Request accepted and added to My Tasks.' });
      onSelectSection('mine');
      onRefreshData();
    } catch (e: any) {
      setFeedback({ type: 'error', text: e?.message || 'Could not accept this request.' });
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleUpdateTaskStatus = async (taskId: string, nextStatus: 'in_progress' | 'completed') => {
    setBusyTaskId(taskId);
    setFeedback(null);
    try {
      await storageService.updateVolunteerTaskStatus(
        taskId,
        nextStatus,
        completionNotesMap[taskId]
      );
      if (nextStatus === 'completed') {
        const refreshedUser = await storageService.getCurrentUser();
        if (refreshedUser) onUserUpdated(refreshedUser);
        setFeedback({ type: 'success', text: 'Task marked completed. Thank you for helping!' });
      } else {
        setFeedback({ type: 'success', text: 'Task marked in progress.' });
      }
      onRefreshData();
    } catch (e: any) {
      setFeedback({ type: 'error', text: e?.message || 'Could not update task status.' });
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleRespondToSOS = async (alertId: string) => {
    setAcknowledgingSosId(alertId);
    setFeedback(null);
    try {
      await storageService.acknowledgeSOS(
        alertId,
        parseInt(sosEta, 10) || 8,
        `Verified neighborhood volunteer ${volunteerUser.name} is on the way to assist!`
      );
      setFeedback({ type: 'success', text: 'SOS response logged. Senior has been notified of your ETA.' });
      onRefreshData();
    } catch (e: any) {
      setFeedback({ type: 'error', text: e?.message || 'Could not acknowledge SOS alert.' });
    } finally {
      setAcknowledgingSosId(null);
    }
  };

  const getCategoryIcon = (cat: VolunteerTaskCategory) => {
    switch (cat) {
      case 'pharmacy': return <Pill className="w-4 h-4 text-emerald-700" />;
      case 'groceries': return <ShoppingBag className="w-4 h-4 text-amber-700" />;
      case 'hospital_escort': return <Stethoscope className="w-4 h-4 text-blue-700" />;
      case 'companionship': return <Users className="w-4 h-4 text-rose-700" />;
      case 'tech_help': return <Laptop className="w-4 h-4 text-indigo-700" />;
    }
  };

  const openTasks = tasks.filter((task) => task.status === 'open');
  const myActiveTasks = tasks.filter(
    (task) => task.volunteerId === volunteerUser.id && (task.status === 'accepted' || task.status === 'in_progress')
  );
  const completedTasks = tasks.filter((task) => task.status === 'completed');

  const activeQueue =
    activeSection === 'mine'
      ? 'mine'
      : activeSection === 'completed'
      ? 'completed'
      : 'open';

  const visibleTasks = (
    activeQueue === 'open' ? openTasks : activeQueue === 'mine' ? myActiveTasks : completedTasks
  ).filter((task) => (categoryFilter === 'all' ? true : task.category === categoryFilter));

  return (
    <div className="space-y-8">
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : undefined}
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* 1. Nearby Emergency SOS Backup Responder Panel */}
      {activeSOSList.length > 0 && (
        <section className="rounded-3xl p-6 sm:p-8 bg-red-600 text-white border-2 border-red-400">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white text-red-600 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-red-100">
                  Nearby Emergency SOS · Backup Volunteer Dispatch
                </p>
                <h3 className="text-2xl font-bold mt-1">
                  {activeSOSList[0].seniorName} Needs Immediate Assistance
                </h3>
                <p className="text-xs text-red-100 mt-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  {activeSOSList[0].location.address || `${activeSOSList[0].location.lat}, ${activeSOSList[0].location.lng}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activeSOSList[0].status === 'acknowledged' ? (
                <div className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Responder on the way ({activeSOSList[0].caregiverAcknowledgment?.caregiverName})</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 bg-white/15 px-3 py-2 rounded-xl text-xs font-semibold">
                    <span>ETA</span>
                    <input
                      type="number"
                      value={sosEta}
                      onChange={(e) => setSosEta(e.target.value)}
                      className="w-10 bg-white text-slate-900 rounded px-1 text-center font-bold tabular-nums"
                    />
                    <span>min</span>
                  </div>
                  <button
                    onClick={() => handleRespondToSOS(activeSOSList[0].id)}
                    disabled={acknowledgingSosId === activeSOSList[0].id}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-red-700 hover:bg-red-50 font-bold text-xs sm:text-sm whitespace-nowrap"
                  >
                    {acknowledgingSosId === activeSOSList[0].id ? 'Responding...' : 'Respond as Backup'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 2. Volunteer Profile, Duty Status & Impact Metrics (Always shown inside module) */}
      <section id="volunteer-dashboard" className="scroll-mt-24 rounded-3xl p-6 sm:p-8 bg-white border border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-200">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <HandHelping className="w-7 h-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-bold text-slate-900">{volunteerUser.name}</h2>
                {details.isVerified ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
                    <ShieldCheck className="w-4 h-4" /> {t.volunteerVerifiedBadge}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg">
                    {t.volunteerPendingBadge}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 font-medium mt-1 tabular-nums">
                {details.badgeNumber ? `Badge ${details.badgeNumber} · ` : ''}
                {details.neighborhood} · {details.skills.join(' · ')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700">
              <span>Radius</span>
              <select
                value={radiusKm}
                onChange={(e) => handleRadiusChange(Number(e.target.value))}
                className="bg-white border border-slate-300 rounded-lg px-2 py-1 font-bold tabular-nums"
              >
                <option value={2}>2 km</option>
                <option value={5}>5 km</option>
                <option value={10}>10 km</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleSetCurrentLocation}
              disabled={savingGeo}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                typeof details.baseLat === 'number' && typeof details.baseLng === 'number'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
              title="Use your device GPS for exact service-radius SOS matching"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>
                {savingGeo
                  ? 'Locating...'
                  : typeof details.baseLat === 'number' && typeof details.baseLng === 'number'
                  ? 'GPS Radius Active'
                  : 'Set GPS Location'}
              </span>
            </button>

            <button
              onClick={handleToggleAvailability}
              className={`min-h-[44px] px-4 py-2 rounded-xl font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap ${
                isAvailable
                  ? 'bg-teal-600 hover:bg-teal-700 text-white'
                  : 'bg-slate-200 hover:bg-slate-300 text-slate-800'
              }`}
            >
              {isAvailable ? t.volunteerOnDuty : t.volunteerOffDuty}
            </button>

            <button
              onClick={onRefreshData}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
              title="Refresh requests"
              aria-label="Refresh requests"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mt-6">
          <button
            type="button"
            onClick={() => onSelectSection('open')}
            className="text-left p-4 rounded-2xl bg-slate-50 border border-slate-200 hover:border-teal-300 transition-colors"
          >
            <p className="text-xs font-semibold text-slate-500">{t.volunteerOpenNearby}</p>
            <p className="text-3xl font-bold text-slate-900 mt-1 tabular-nums">{openTasks.length}</p>
            <p className="text-xs text-slate-500 mt-1">Within {radiusKm} km of {details.neighborhood.split(',')[0]}</p>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection('mine')}
            className="text-left p-4 rounded-2xl bg-slate-50 border border-slate-200 hover:border-teal-300 transition-colors"
          >
            <p className="text-xs font-semibold text-slate-500">{t.volunteerMyActive}</p>
            <p className="text-3xl font-bold text-teal-700 mt-1 tabular-nums">{myActiveTasks.length}</p>
            <p className="text-xs text-slate-500 mt-1">Seniors currently waiting on your visit</p>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection('completed')}
            className="text-left p-4 rounded-2xl bg-slate-50 border border-slate-200 hover:border-teal-300 transition-colors"
          >
            <p className="text-xs font-semibold text-slate-500">{t.volunteerServiceRecord}</p>
            <p className="text-3xl font-bold text-emerald-600 mt-1 tabular-nums">
              {details.completedTasksCount} <span className="text-sm font-semibold text-slate-600">tasks · {details.hoursContributed} hrs</span>
            </p>
            <p className="text-xs text-slate-500 mt-1">Verified community care hours</p>
          </button>
        </div>
      </section>

      {/* 3. Community Help Requests Board */}
      <section id="volunteer-board" className="scroll-mt-24 rounded-3xl p-6 sm:p-8 bg-white border border-slate-200">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h3 className="text-xl font-bold text-slate-900">{t.volunteerTitle}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{t.volunteerSubtitle}</p>
          </div>

          <div className="flex p-1 bg-slate-100 rounded-xl w-fit">
            {[
              { id: 'open', label: `${t.navOpenRequests} (${openTasks.length})` },
              { id: 'mine', label: `${t.navMyTasks} (${myActiveTasks.length})` },
              { id: 'completed', label: `${t.navCompleted} (${completedTasks.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => onSelectSection(tab.id as VolunteerSectionId)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                  activeQueue === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 my-5">
          {[
            { id: 'all', label: 'All Categories' },
            { id: 'pharmacy', label: 'Pharmacy' },
            { id: 'groceries', label: 'Groceries' },
            { id: 'hospital_escort', label: 'Hospital Escort' },
            { id: 'companionship', label: 'Companionship' },
            { id: 'tech_help', label: 'Tech Help' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategoryFilter(cat.id as 'all' | VolunteerTaskCategory)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                categoryFilter === cat.id
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="divide-y divide-slate-200">
          {visibleTasks.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <p className="text-sm font-medium">No requests in this view right now.</p>
              {activeQueue !== 'open' && (
                <button
                  onClick={() => onSelectSection('open')}
                  className="mt-3 min-h-[40px] px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold"
                >
                  Browse Open Requests
                </button>
              )}
            </div>
          ) : (
            visibleTasks.map((task) => {
              const isBusy = busyTaskId === task.id;
              return (
                <article key={task.id} className="py-5 first:pt-2 last:pb-1 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        {getCategoryIcon(task.category)}
                        <h4 className="text-base font-bold text-slate-900">{task.title}</h4>
                      </div>

                      <p className="text-xs font-medium text-slate-600 tabular-nums">
                        {task.seniorName} · {task.neighborhood} · Preferred: {task.preferredTime} ·{' '}
                        <span className={task.urgency === 'urgent' ? 'text-red-700 font-bold' : task.urgency === 'soon' ? 'text-amber-700 font-semibold' : 'text-slate-600'}>
                          {task.urgency === 'urgent' ? 'Urgent' : task.urgency === 'soon' ? 'Needed Soon' : 'Routine'}
                        </span>
                      </p>

                      <p className="text-sm text-slate-700 leading-relaxed max-w-3xl">
                        {task.description}
                      </p>

                      <p className="text-xs text-slate-400 tabular-nums">
                        Requested by {task.requestedByRole === 'caregiver' ? 'Family Caregiver' : 'Senior'} · {formatLocalDateNice(task.createdAt, language)}
                      </p>

                      {task.completionNotes && (
                        <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 mt-2">
                          Completion log: {task.completionNotes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {task.status === 'open' && (
                        <button
                          onClick={() => handleAcceptTask(task.id)}
                          disabled={isBusy || !isAvailable}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap"
                        >
                          {isBusy ? 'Accepting...' : t.volunteerAcceptTask}
                        </button>
                      )}

                      {task.status === 'accepted' && (
                        <>
                          {task.seniorPhone && (
                            <a
                              href={`tel:${task.seniorPhone}`}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <PhoneCall className="w-4 h-4" />
                              <span>Call Senior</span>
                            </a>
                          )}
                          <button
                            onClick={() => handleUpdateTaskStatus(task.id, 'in_progress')}
                            disabled={isBusy}
                            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm whitespace-nowrap"
                          >
                            {isBusy ? 'Updating...' : t.volunteerStartTask}
                          </button>
                        </>
                      )}

                      {task.status === 'in_progress' && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
                          <input
                            type="text"
                            placeholder="Add brief delivery/visit note..."
                            value={completionNotesMap[task.id] || ''}
                            onChange={(e) => setCompletionNotesMap((prev) => ({ ...prev, [task.id]: e.target.value }))}
                            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-xs sm:w-56"
                          />
                          <button
                            onClick={() => handleUpdateTaskStatus(task.id, 'completed')}
                            disabled={isBusy}
                            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{isBusy ? 'Saving...' : t.volunteerCompleteTask}</span>
                          </button>
                        </div>
                      )}

                      {task.status === 'completed' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <Clock className="w-3.5 h-3.5" /> Completed
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
