import React, { useState } from 'react';
import { Smile, CheckCircle2 } from 'lucide-react';
import { CheckIn, SupportedLanguage } from '../../types';
import { storageService } from '../../services/storageService';
import { getTranslation } from '../../utils/translations';
import { getLocalDateString } from '../../utils/dateUtils';
import { speakText } from '../../utils/speechUtils';

interface CheckInSectionProps {
  seniorId: string;
  recentCheckIn: CheckIn | null;
  onCheckInSaved: () => void;
  language: SupportedLanguage;
  highContrast: boolean;
}

export const CheckInSection: React.FC<CheckInSectionProps> = ({
  seniorId,
  recentCheckIn,
  onCheckInSaved,
  language,
  highContrast,
}) => {
  const t = getTranslation(language);
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const todayStr = getLocalDateString();
  const isTodayLogged = Boolean(recentCheckIn && recentCheckIn.localDate === todayStr);

  const handleRecord = async (status: 'great' | 'okay' | 'unwell') => {
    setSubmitting(true);
    setErrorMsg(null);

    try {
      await storageService.recordCheckIn(seniorId, status);
      setEditing(false);

      let spoken = '';
      if (status === 'great') {
        spoken =
          language === 'te'
            ? 'మీరు బాగున్నారని విని సంతోషం! సమాచారం పిల్లలకు చేరింది.'
            : language === 'hi'
            ? 'यह जानकर खुशी हुई कि आप अच्छा महसूस कर रहे हैं।'
            : 'Great to hear you are feeling well! Family has been updated.';
      } else if (status === 'unwell') {
        spoken =
          language === 'te'
            ? 'మీకు నీరసంగా ఉందని మీ సంరక్షకులకు వెంటనే తెలియజేశాము. దయచేసి విశ్రాంతి తీసుకోండి.'
            : language === 'hi'
            ? 'आपकी तबीयत ठीक न होने की सूचना परिवार को भेज दी गई है। कृपया विश्राम करें।'
            : 'Caregiver has been alerted that you are unwell. Please rest comfortably.';
      } else {
        spoken =
          language === 'te'
            ? 'సమాచారం నమోదయింది.'
            : language === 'hi'
            ? 'हालचाल दर्ज हुआ।'
            : 'Check-in recorded.';
      }

      speakText(spoken, language);
      onCheckInSaved();
    } catch (e: any) {
      setErrorMsg(e?.message || 'Unable to save daily check-in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      className={`rounded-3xl p-6 sm:p-8 transition-colors ${
        highContrast
          ? 'bg-black border-2 border-yellow-400 text-yellow-300'
          : 'bg-white border border-slate-200'
      }`}
    >
      <div className="flex items-center gap-3 mb-6">
        <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center">
          <Smile className="w-6 h-6" />
        </div>
        <div>
          <h2 className={`text-2xl font-bold ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
            {t.checkInTitle}
          </h2>
          <p className={`text-xs font-medium ${highContrast ? 'text-yellow-200' : 'text-slate-500'}`}>
            One tap to reassure your family that you are safe and comfortable
          </p>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {isTodayLogged && !editing && recentCheckIn ? (
        <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
            <div>
              <p className="font-bold text-slate-900 text-sm">{t.checkInSaved}</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Today&apos;s Status:{' '}
                {recentCheckIn.status === 'great'
                  ? t.checkInGreat
                  : recentCheckIn.status === 'okay'
                  ? t.checkInOkay
                  : t.checkInUnwell}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="min-h-[40px] px-3 text-xs font-semibold text-emerald-700 hover:underline whitespace-nowrap"
          >
            Update
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => handleRecord('great')}
            disabled={submitting}
            className="min-h-[112px] p-5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 active:scale-95 border border-emerald-200 transition-colors text-center flex flex-col items-center justify-center gap-2"
          >
            <span className="text-3xl" aria-hidden="true">😊</span>
            <span className="font-bold text-base text-emerald-950">{t.checkInGreat}</span>
          </button>

          <button
            type="button"
            onClick={() => handleRecord('okay')}
            disabled={submitting}
            className="min-h-[112px] p-5 rounded-2xl bg-amber-50 hover:bg-amber-100 disabled:opacity-60 active:scale-95 border border-amber-200 transition-colors text-center flex flex-col items-center justify-center gap-2"
          >
            <span className="text-3xl" aria-hidden="true">😐</span>
            <span className="font-bold text-base text-amber-950">{t.checkInOkay}</span>
          </button>

          <button
            type="button"
            onClick={() => handleRecord('unwell')}
            disabled={submitting}
            className="min-h-[112px] p-5 rounded-2xl bg-rose-50 hover:bg-rose-100 disabled:opacity-60 active:scale-95 border border-rose-200 transition-colors text-center flex flex-col items-center justify-center gap-1.5"
          >
            <span className="text-3xl" aria-hidden="true">😟</span>
            <span className="font-bold text-base text-rose-950">{t.checkInUnwell}</span>
            <span className="text-xs font-medium text-rose-700">Auto-alerts caregiver</span>
          </button>
        </div>
      )}
    </section>
  );
};
