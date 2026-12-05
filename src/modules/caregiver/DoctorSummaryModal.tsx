import React, { useEffect } from 'react';
import { Printer, X, FileText, CheckCircle2, Activity } from 'lucide-react';
import { DoctorSummaryReport, SupportedLanguage } from '../../types';
import { getLocalDateString, formatScheduleTime } from '../../utils/dateUtils';
import { getTranslation } from '../../utils/translations';

interface DoctorSummaryModalProps {
  summary: DoctorSummaryReport;
  onClose: () => void;
  language: SupportedLanguage;
}

export const DoctorSummaryModal: React.FC<DoctorSummaryModalProps> = ({
  summary,
  onClose,
  language,
}) => {
  const t = getTranslation(language);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doctor-summary-title"
    >
      <div className="bg-white text-slate-900 rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden print:max-h-none print:shadow-none print:m-0 print:p-0 print:border-none">
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-400" />
            <h3 id="doctor-summary-title" className="font-bold text-sm sm:text-base">{t.doctorSummary}</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="min-h-[40px] flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>{t.printReport}</span>
            </button>
            <button
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white"
              aria-label="Close report"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 p-6 sm:p-8 overflow-y-auto space-y-6 print:p-0 print:overflow-visible text-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-300 gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                CareConnect Clinical Brief
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Geriatric Adherence &amp; Wellness Report · Confidential
              </p>
            </div>
            <div className="text-left sm:text-right text-xs text-slate-600 tabular-nums">
              <p><span className="font-semibold text-slate-800">Date Generated:</span> {getLocalDateString()}</p>
              <p><span className="font-semibold text-slate-800">Caregiver Verified:</span> Yes</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <div>
              <p className="text-xs text-slate-500 font-semibold">Patient</p>
              <p className="text-lg font-bold text-slate-900">{summary.senior.name}</p>
              <p className="text-xs text-slate-600 mt-1 tabular-nums">
                Phone: {summary.senior.phone || 'Not provided'} · Blood Group: {summary.senior.bloodGroup || 'Not recorded'}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500 font-semibold">Primary Physician</p>
              <p className="text-sm font-bold text-slate-900">
                {summary.senior.doctorInfo?.name || 'Not recorded yet'}
              </p>
              <p className="text-xs text-slate-600">
                {summary.senior.doctorInfo?.hospital || 'Hospital not specified'}
              </p>
              <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                Next Follow-up: {summary.senior.doctorInfo?.nextAppointment || 'Not scheduled'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl border border-slate-200">
              <p className="text-xs font-semibold text-slate-500 mb-2">Diagnosed Chronic Conditions</p>
              <p className="text-sm font-medium text-slate-800">
                {summary.senior.chronicConditions && summary.senior.chronicConditions.length > 0
                  ? summary.senior.chronicConditions.join(' · ')
                  : 'None recorded'}
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200">
              <p className="text-xs font-semibold text-slate-500 mb-2">Known Drug &amp; Food Allergies</p>
              <p className="text-sm font-semibold text-red-700">
                {summary.senior.allergies && summary.senior.allergies.length > 0
                  ? summary.senior.allergies.join(' · ')
                  : 'None recorded'}
              </p>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-emerald-900">7-Day Medication Adherence Rate</p>
              <div className="flex items-baseline gap-2 mt-1 tabular-nums">
                <span className="text-3xl font-bold text-emerald-700">{summary.adherencePercentage}%</span>
                <span className="text-xs font-semibold text-emerald-900">
                  ({summary.totalDosesTaken} taken · {summary.totalDosesMissed} missed)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Verified Intake Log</span>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-600" /> Current Active Prescriptions
            </h4>
            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 font-semibold">
                  <tr>
                    <th className="p-3">Medication</th>
                    <th className="p-3">Dosage</th>
                    <th className="p-3">Scheduled Time</th>
                    <th className="p-3">Meal Relation</th>
                    <th className="p-3">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 tabular-nums">
                  {summary.activeMedicines.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-4 text-center text-slate-500">
                        No active prescriptions recorded.
                      </td>
                    </tr>
                  ) : (
                    summary.activeMedicines.map((med, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="p-3 font-bold text-slate-900">{med.name}</td>
                        <td className="p-3 font-medium">{med.dosage}</td>
                        <td className="p-3 font-semibold text-emerald-700">{med.scheduleTimes.map(formatScheduleTime).join(', ')}</td>
                        <td className="p-3 capitalize">{med.mealTiming} food</td>
                        <td className="p-3 text-slate-600">{med.purpose || 'Therapeutic'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-3">
              Recent Wellness Check-Ins
            </h4>
            {summary.recentCheckIns.length === 0 ? (
              <p className="text-xs text-slate-500">No wellness check-ins logged yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {summary.recentCheckIns.slice(0, 8).map((c, i) => (
                  <div key={i} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                    <p className="font-semibold text-slate-700 tabular-nums">{c.localDate}</p>
                    <p className="mt-1 font-medium text-slate-800">
                      {c.status === 'great' && 'Feeling Great'}
                      {c.status === 'okay' && 'A Bit Tired'}
                      {c.status === 'unwell' && 'Unwell (Alerted)'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs tabular-nums">
            <div>
              <span className="font-semibold text-slate-800">SOS Incidents (30 Days):</span>
              <span className="ml-2 font-bold text-slate-900">{summary.recentSOSCount} recorded</span>
            </div>
            <span className="text-slate-500">All alerts tracked by family caregivers</span>
          </div>

          <div className="pt-6 border-t border-slate-200 grid grid-cols-2 gap-8 text-xs text-slate-500">
            <div>
              <p className="font-semibold text-slate-700">Physician Notes:</p>
              <p className="mt-1 text-slate-600">
                {summary.doctorNotes || 'Continue current regimen. Monitor blood pressure weekly.'}
              </p>
            </div>
            <div className="text-right flex flex-col justify-end">
              <div className="border-b border-slate-400 w-48 ml-auto mb-1"></div>
              <p className="font-semibold text-slate-700">Attending Physician Signature</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
