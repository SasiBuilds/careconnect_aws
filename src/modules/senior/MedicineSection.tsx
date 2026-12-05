import React, { useState } from 'react';
import { Pill, CheckCircle2, Clock, Volume2, ShieldAlert } from 'lucide-react';
import { Medicine, MedicationLog, SupportedLanguage } from '../../types';
import { storageService } from '../../services/storageService';
import { getTranslation } from '../../utils/translations';
import { getLocalDateString, formatScheduleTime, getTimeSlot, isPastScheduledTime } from '../../utils/dateUtils';
import { speakText } from '../../utils/speechUtils';

interface MedicineSectionProps {
  seniorId: string;
  medicines: Medicine[];
  logs: MedicationLog[];
  onLogUpdate: () => void;
  language: SupportedLanguage;
  highContrast: boolean;
}

export const MedicineSection: React.FC<MedicineSectionProps> = ({
  seniorId,
  medicines,
  logs,
  onLogUpdate,
  language,
  highContrast,
}) => {
  const t = getTranslation(language);
  const todayStr = getLocalDateString();
  const [activeTab, setActiveTab] = useState<'all' | 'morning' | 'afternoon' | 'evening' | 'night'>('all');
  const [loggingId, setLoggingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  interface ScheduledDose {
    medicine: Medicine;
    time: string;
    slot: 'morning' | 'afternoon' | 'evening' | 'night';
    log?: MedicationLog;
    isPastDue: boolean;
  }

  const todayDoses: ScheduledDose[] = [];

  medicines.forEach((med) => {
    if (!med.isActive) return;
    med.scheduleTimes.forEach((time) => {
      const slot = getTimeSlot(time);
      const log = logs.find(
        (l) => l.medicineId === med.id && l.scheduledTime === time && l.localDate === todayStr
      );
      const isPastDue = !log && isPastScheduledTime(time, 30);

      todayDoses.push({
        medicine: med,
        time,
        slot,
        log,
        isPastDue,
      });
    });
  });

  todayDoses.sort((a, b) => a.time.localeCompare(b.time));

  const filteredDoses = activeTab === 'all'
    ? todayDoses
    : todayDoses.filter((d) => d.slot === activeTab);

  const handleMarkTaken = async (dose: ScheduledDose) => {
    const key = `${dose.medicine.id}-${dose.time}`;
    setLoggingId(key);
    setErrorMsg(null);

    try {
      await storageService.logMedication({
        seniorId,
        medicineId: dose.medicine.id,
        scheduledTime: dose.time,
        localDate: todayStr,
        status: 'taken',
        notes: `Taken at ${new Date().toLocaleTimeString()}`,
      });

      const speakMsg =
        language === 'te'
          ? `${dose.medicine.name} మందు వేసుకున్నట్లు నమోదయింది.`
          : language === 'hi'
          ? `${dose.medicine.name} दवा दर्ज कर ली गई है।`
          : `${dose.medicine.name} marked as taken.`;
      speakText(speakMsg, language);

      onLogUpdate();
    } catch (e: any) {
      setErrorMsg(e?.message || 'Could not save medication dose. Please try again.');
    } finally {
      setLoggingId(null);
    }
  };

  const handleReadScheduleOut = () => {
    if (todayDoses.length === 0) return;
    const pending = todayDoses.filter((d) => !d.log);

    let speechText = '';
    if (language === 'te') {
      if (pending.length === 0) {
        speechText = 'ఈరోజు వేసుకోవాల్సిన మందులన్నీ పూర్తి అయ్యాయి. మీరు చాలా బాగా చూసుకుంటున్నారు!';
      } else {
        speechText = `ఈరోజు మీరు ఇంకా ${pending.length} మందులు వేసుకోవాలి: ` +
          pending.map((p) => `${p.medicine.name}, ${p.time} సమయానికి`).join(', ');
      }
    } else if (language === 'hi') {
      if (pending.length === 0) {
        speechText = 'आज की सभी दवाएं पूरी हो चुकी हैं। बहुत बढ़िया!';
      } else {
        speechText = `आज आपको ${pending.length} दवाएं और लेनी हैं: ` +
          pending.map((p) => `${p.medicine.name}, ${p.time} बजे`).join(', ');
      }
    } else {
      if (pending.length === 0) {
        speechText = 'All scheduled medications for today are completed. Great job!';
      } else {
        speechText = `You have ${pending.length} pending medication doses today: ` +
          pending.map((p) => `${p.medicine.name} at ${formatScheduleTime(p.time)}`).join(', ');
      }
    }

    speakText(speechText, language);
  };

  const totalDosesCount = todayDoses.length;
  const takenCount = todayDoses.filter((d) => d.log?.status === 'taken').length;
  const progressPercent = totalDosesCount > 0 ? Math.round((takenCount / totalDosesCount) * 100) : 100;

  return (
    <section className={`rounded-3xl p-6 sm:p-8 transition-colors ${
      highContrast 
        ? 'bg-black border-2 border-yellow-400 text-yellow-300' 
        : 'bg-white border border-slate-200'
    }`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Pill className="w-6 h-6" />
          </div>
          <div>
            <h2 className={`text-2xl font-bold ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
              {t.todayMeds}
            </h2>
            <p className={`text-xs font-medium tabular-nums ${highContrast ? 'text-yellow-200' : 'text-slate-500'}`}>
              {takenCount} of {totalDosesCount} completed today · {progressPercent}%
            </p>
          </div>
        </div>

        <button
          onClick={handleReadScheduleOut}
          className="min-h-[44px] flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition-colors active:scale-95 self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <Volume2 className="w-4 h-4" />
          <span>{t.voiceReadOut}</span>
        </button>
      </div>

      <div className="my-5">
        <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
          <div
            className="bg-emerald-600 h-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-xl w-fit mb-6">
        {[
          { id: 'all', label: 'All' },
          { id: 'morning', label: t.morning },
          { id: 'afternoon', label: t.afternoon },
          { id: 'evening', label: t.evening },
          { id: 'night', label: t.night },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as 'all' | 'morning' | 'afternoon' | 'evening' | 'night')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div role="alert" className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      <div className="divide-y divide-slate-100">
        {filteredDoses.length === 0 ? (
          <div className="text-center py-10 text-slate-500 font-medium">
            <p>
              {medicines.length === 0
                ? 'No prescriptions added yet. Linked caregivers can add medicines from the Family Dashboard.'
                : 'No medicines scheduled in this time slot.'}
            </p>
          </div>
        ) : (
          filteredDoses.map((dose, idx) => {
            const isTaken = dose.log?.status === 'taken';
            const doseKey = `${dose.medicine.id}-${dose.time}`;
            const isLoading = loggingId === doseKey;

            return (
              <div
                key={idx}
                className={`py-5 first:pt-1 last:pb-1 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  dose.isPastDue && !isTaken ? 'bg-amber-50/50 -mx-3 px-3 rounded-xl' : ''
                }`}
              >
                <div className="flex items-start gap-4">
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: dose.medicine.color || '#10B981' }}
                  >
                    <Pill className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className={`text-lg font-bold ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
                      {dose.medicine.name}
                    </h3>

                    <div className={`flex flex-wrap items-center gap-2 mt-1 text-xs font-medium ${highContrast ? 'text-yellow-200' : 'text-slate-600'}`}>
                      <span className="font-semibold text-slate-900 dark:text-inherit">{dose.medicine.dosage}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {formatScheduleTime(dose.time)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {dose.medicine.mealTiming === 'after'
                          ? t.afterFood
                          : dose.medicine.mealTiming === 'before'
                          ? t.beforeFood
                          : t.withFood}
                      </span>
                      {dose.medicine.purpose && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500">{dose.medicine.purpose}</span>
                        </>
                      )}
                      {dose.medicine.inventoryRemaining <= dose.medicine.refillThreshold && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 font-semibold tabular-nums">
                            {dose.medicine.inventoryRemaining} {t.pillsRemaining} ({t.refillNeeded})
                          </span>
                        </>
                      )}
                    </div>

                    {dose.medicine.instructions && (
                      <p className="text-xs text-slate-500 mt-1">
                        {dose.medicine.instructions}
                      </p>
                    )}

                    {dose.isPastDue && !isTaken && (
                      <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>{t.missedAlert}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                  {isTaken ? (
                    <div className="min-h-[44px] flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-50 text-emerald-800 font-semibold text-sm border border-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>{t.pillTaken}</span>
                    </div>
                  ) : (
                    <button
                      onClick={() => handleMarkTaken(dose)}
                      disabled={isLoading}
                      className="min-h-[48px] px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-base transition-colors flex items-center gap-2 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                      <span>{isLoading ? 'Saving...' : t.takePill}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
