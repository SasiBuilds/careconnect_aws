import React, { useState } from 'react';
import { HandHelping, ShoppingBag, Pill, Stethoscope, Users, PhoneCall, CheckCircle2, Clock } from 'lucide-react';
import { SupportedLanguage, VolunteerTask, VolunteerTaskCategory } from '../../types';
import { storageService } from '../../services/storageService';
import { getTranslation } from '../../utils/translations';
import { speakText } from '../../utils/speechUtils';

interface SeniorVolunteerHelpProps {
  seniorId: string;
  seniorName: string;
  tasks: VolunteerTask[];
  onTaskUpdated: () => void;
  language: SupportedLanguage;
  highContrast: boolean;
}

export const SeniorVolunteerHelp: React.FC<SeniorVolunteerHelpProps> = ({
  seniorId,
  seniorName,
  tasks,
  onTaskUpdated,
  language,
  highContrast,
}) => {
  const t = getTranslation(language);
  const [submittingCategory, setSubmittingCategory] = useState<VolunteerTaskCategory | null>(null);
  const [customNote, setCustomNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const presets: {
    category: VolunteerTaskCategory;
    label: string;
    title: string;
    description: string;
    icon: React.ReactNode;
  }[] = [
    {
      category: 'pharmacy',
      label: language === 'te' ? 'మందులు తీసుకురావడం' : language === 'hi' ? 'दवाइयां लाना' : 'Medicine Pickup',
      title: 'Medicine Refill Pickup from Pharmacy',
      description: 'Please collect prescribed medicines from nearby pharmacy and deliver to home.',
      icon: <Pill className="w-5 h-5" />,
    },
    {
      category: 'groceries',
      label: language === 'te' ? 'కిరాణా / పాలు' : language === 'hi' ? 'किराना और दूध' : 'Groceries & Milk',
      title: 'Daily Groceries & Fresh Produce',
      description: 'Need help picking up fresh vegetables, fruits, and milk from neighborhood store.',
      icon: <ShoppingBag className="w-5 h-5" />,
    },
    {
      category: 'hospital_escort',
      label: language === 'te' ? 'ఆసుపత్రి సహాయం' : language === 'hi' ? 'अस्पताल सहायता' : 'Hospital Escort',
      title: 'Clinic / Hospital Visit Escort',
      description: 'Requesting a verified volunteer to accompany to doctor visit or lab checkup.',
      icon: <Stethoscope className="w-5 h-5" />,
    },
    {
      category: 'companionship',
      label: language === 'te' ? 'నడక & సహవాసం' : language === 'hi' ? 'टहलना और बातचीत' : 'Evening Walk & Chat',
      title: 'Friendly Walk & Companionship',
      description: 'Would appreciate company for a gentle walk or reading newspaper.',
      icon: <Users className="w-5 h-5" />,
    },
  ];

  const handleRequestPreset = async (preset: (typeof presets)[number]) => {
    setSubmittingCategory(preset.category);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await storageService.createVolunteerTask({
        seniorId,
        category: preset.category,
        title: preset.title,
        description: customNote.trim() || preset.description,
        urgency: preset.category === 'pharmacy' ? 'soon' : 'routine',
        preferredTime: 'Today',
      });
      setCustomNote('');
      setSuccessMsg(`"${preset.title}" sent to nearby verified volunteers.`);
      const msg =
        language === 'te'
          ? `${seniorName} గారు, మీ వాలంటీర్ సహాయం అభ్యర్థన పంపబడింది. దగ్గరలో ఉన్న వాలంటీర్ త్వరలో అంగీకరిస్తారు.`
          : language === 'hi'
          ? 'आपका स्वयंसेवक सहायता अनुरोध भेज दिया गया है।'
          : 'Your volunteer help request has been posted to nearby verified volunteers.';
      speakText(msg, language);
      onTaskUpdated();
    } catch (e: any) {
      setErrorMsg(e?.message || 'Could not create volunteer request. Please try again.');
    } finally {
      setSubmittingCategory(null);
    }
  };

  const activeTasks = tasks.filter(task => task.status !== 'completed' && task.status !== 'cancelled');

  return (
    <section className={`rounded-3xl p-6 sm:p-8 transition-colors ${
      highContrast
        ? 'bg-black border-2 border-yellow-400 text-yellow-300'
        : 'bg-white border border-slate-200'
    }`}>
      <div className="flex items-center gap-3 mb-5">
        <div className="w-11 h-11 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center">
          <HandHelping className="w-6 h-6" />
        </div>
        <div>
          <h2 className={`text-2xl font-bold ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
            {t.volunteerRequestHelp}
          </h2>
          <p className={`text-xs font-medium ${highContrast ? 'text-yellow-200' : 'text-slate-500'}`}>
            {t.volunteerRequestSub}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          {successMsg}
        </div>
      )}

      {/* Optional simple note */}
      <div className="mb-4">
        <input
          type="text"
          value={customNote}
          onChange={(e) => setCustomNote(e.target.value)}
          placeholder={
            language === 'te'
              ? 'అదనపు వివరాలు (ఐచ్ఛికం), ఉదా: 2 లీటర్ల పాలు కావాలి'
              : language === 'hi'
              ? 'अतिरिक्त विवरण (वैकल्पिक), जैसे: 2 लीटर दूध चाहिए'
              : 'Optional note (e.g. Need 2L milk and BP tablets)'
          }
          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-teal-600"
        />
      </div>

      {/* 1-Tap Accessible Help Presets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {presets.map((preset) => {
          const isSending = submittingCategory === preset.category;
          return (
            <button
              key={preset.category}
              onClick={() => handleRequestPreset(preset)}
              disabled={submittingCategory !== null}
              className={`min-h-[88px] p-4 rounded-2xl border text-left transition-colors flex items-center gap-3 active:scale-[0.98] ${
                highContrast
                  ? 'bg-slate-900 border-yellow-400 text-yellow-300 hover:bg-slate-800'
                  : 'bg-teal-50/60 hover:bg-teal-100/70 border-teal-200 text-slate-900'
              }`}
            >
              <div className="w-11 h-11 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                {preset.icon}
              </div>
              <div className="min-w-0">
                <p className="font-bold text-sm leading-snug">
                  {isSending ? 'Sending...' : preset.label}
                </p>
                <p className={`text-xs mt-0.5 ${highContrast ? 'text-yellow-200' : 'text-slate-600'}`}>
                  Tap to request
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Requests Status */}
      {activeTasks.length > 0 && (
        <div className="mt-6 pt-5 border-t border-slate-200 space-y-3">
          <h3 className={`text-sm font-bold ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
            Your Active Volunteer Requests ({activeTasks.length})
          </h3>
          <div className="divide-y divide-slate-100">
            {activeTasks.map((task) => (
              <div key={task.id} className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className={`font-bold text-sm ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
                    {task.title}
                  </p>
                  <p className={`text-xs mt-0.5 ${highContrast ? 'text-yellow-200' : 'text-slate-600'}`}>
                    {task.status === 'open' && (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                        <Clock className="w-3.5 h-3.5" /> Waiting for nearby verified volunteer
                      </span>
                    )}
                    {(task.status === 'accepted' || task.status === 'in_progress') && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {task.volunteerName} ({task.status === 'in_progress' ? 'On the way now' : 'Accepted'})
                      </span>
                    )}
                  </p>
                </div>

                {task.volunteerPhone && (
                  <a
                    href={`tel:${task.volunteerPhone}`}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-2 self-start sm:self-center whitespace-nowrap"
                  >
                    <PhoneCall className="w-4 h-4" />
                    <span>Call {task.volunteerName?.split(' ')[0]}</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
