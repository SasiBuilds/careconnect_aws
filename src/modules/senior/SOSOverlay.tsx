import React, { useState, useEffect, useRef } from 'react';
import {
  AlertTriangle,
  PhoneCall,
  CheckCircle2,
  ShieldAlert,
  MapPin,
  BatteryCharging,
  Radio,
} from 'lucide-react';
import { EmergencyContact, SOSAlert, SupportedLanguage } from '../../types';
import { storageService } from '../../services/storageService';
import { getTranslation } from '../../utils/translations';
import { speakText } from '../../utils/speechUtils';

interface SOSOverlayProps {
  seniorId: string;
  seniorName: string;
  language: SupportedLanguage;
  activeAlert: SOSAlert | null;
  onAlertChange: (alert: SOSAlert | null) => void;
  emergencyContacts?: EmergencyContact[];
  highContrast: boolean;
}

const ACTIVE_SOS_STATUS_SET = new Set([
  'triggered',
  'delivering',
  'delivered',
  'partial_failure',
  'failed',
  'acknowledged',
]);

export const SOSOverlay: React.FC<SOSOverlayProps> = ({
  seniorId,
  language,
  activeAlert,
  onAlertChange,
  emergencyContacts = [],
  highContrast,
}) => {
  const t = getTranslation(language);
  const [holding, setHolding] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sosError, setSosError] = useState<string | null>(null);
  const [cancelModal, setCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('Accidental button press');
  const [isCancelling, setIsCancelling] = useState(false);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  const progressIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!activeAlert || !ACTIVE_SOS_STATUS_SET.has(activeAlert.status)) {
      return;
    }

    const interval = setInterval(async () => {
      try {
        const refreshed = await storageService.getActiveSOS(seniorId);
        if (refreshed) {
          if (refreshed.status === 'acknowledged' && activeAlert.status !== 'acknowledged') {
            const responderLabel = refreshed.caregiverAcknowledgment?.caregiverName || 'Responder';
            const ackMsg =
              language === 'te'
                ? `${responderLabel} మీ సమాచారం చూశారు. సహాయం కోసం వస్తున్నారు!`
                : language === 'hi'
                ? `${responderLabel} आपकी मदद के लिए निकल चुके हैं!`
                : `${responderLabel} has acknowledged and is on the way!`;
            speakText(ackMsg, language);
          }
          onAlertChange(refreshed);
        }
      } catch {
        // Non-fatal background refresh error
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [activeAlert, seniorId, language, onAlertChange]);

  // Live location pings strictly gated on an active SOS incident
  useEffect(() => {
    if (!activeAlert || !ACTIVE_SOS_STATUS_SET.has(activeAlert.status)) {
      setGeoStatus(null);
      return;
    }

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGeoStatus('Device GPS unavailable — using last saved coordinates.');
      return;
    }

    let cancelled = false;
    const alertId = activeAlert.id;

    const pushLocationUpdate = () => {
      if (cancelled) return;
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          if (cancelled) return;
          setGeoStatus('Live GPS sharing active');
          let batteryLevel: number | undefined;
          try {
            const navAny = navigator as Navigator & { getBattery?: () => Promise<{ level: number }> };
            if (typeof navAny.getBattery === 'function') {
              const battery = await navAny.getBattery();
              batteryLevel = Math.round(battery.level * 100);
            }
          } catch {
            // optional
          }
          if (!cancelled) {
            await storageService.pingLocation(
              alertId,
              pos.coords.latitude,
              pos.coords.longitude,
              batteryLevel
            );
          }
        },
        (err) => {
          if (cancelled) return;
          if (err.code === 1) {
            setGeoStatus('Location permission denied — emergency responders see fallback location.');
          } else {
            setGeoStatus('Waiting for GPS signal — using last saved coordinates.');
          }
        },
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 10000 }
      );
    };

    pushLocationUpdate();
    const locationInterval = setInterval(pushLocationUpdate, 15000);

    return () => {
      cancelled = true;
      clearInterval(locationInterval);
    };
  }, [activeAlert?.id, activeAlert?.status]);

  const startHold = () => {
    if (activeAlert || isSubmitting) return;
    setSosError(null);
    setHolding(true);
    setHoldProgress(0);

    const startTime = Date.now();
    const duration = 2500;

    if ('vibrate' in navigator) {
      navigator.vibrate(60);
    }

    progressIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(100, Math.floor((elapsed / duration) * 100));
      setHoldProgress(progress);

      if (progress >= 100) {
        triggerEmergencySOS();
      }
    }, 50);
  };

  const endHold = () => {
    if (holdProgress < 100) {
      setHolding(false);
      setHoldProgress(0);
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    }
  };

  const triggerEmergencySOS = async () => {
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    setHolding(false);
    setIsSubmitting(true);
    setSosError(null);

    if ('vibrate' in navigator) {
      navigator.vibrate([300, 150, 300, 150, 500]);
    }

    let locationData = { lat: 17.385, lng: 78.4867, address: 'Device location unavailable (manual fallback)' };
    try {
      if ('geolocation' in navigator) {
        await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              locationData = {
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                address: `Lat: ${pos.coords.latitude.toFixed(4)}, Lng: ${pos.coords.longitude.toFixed(4)}`,
              };
              resolve(true);
            },
            () => resolve(true),
            { timeout: 3000 }
          );
        });
      }
    } catch {
      // keep fallback coordinates
    }

    let batteryLevel: number | undefined;
    try {
      const navAny = navigator as Navigator & { getBattery?: () => Promise<{ level: number }> };
      if (typeof navAny.getBattery === 'function') {
        const battery = await navAny.getBattery();
        batteryLevel = Math.round(battery.level * 100);
      }
    } catch {
      // battery API optional
    }

    try {
      const result = await storageService.triggerSOS({
        seniorId,
        location: locationData,
        ...(batteryLevel !== undefined ? { batteryLevel } : {}),
      });
      onAlertChange(result.alert);

      const spoken = !result.anyDelivered
        ? language === 'te'
          ? 'అత్యవసర అలర్ట్ నమోదయింది, కానీ SMS పంపలేకపోయాము. దయచేసి 108 లేదా కుటుంబ సభ్యులకు నేరుగా ఫోన్ చేయండి.'
          : language === 'hi'
          ? 'आपातकालीन अलर्ट दर्ज हुआ, लेकिन SMS नहीं जा सका। कृपया 108 या परिवार को सीधे कॉल करें।'
          : 'Emergency alert saved, but automated SMS delivery failed. Please call 108 or your family directly.'
        : language === 'te'
        ? 'అత్యవసర రక్షణ అలర్ట్ పంపబడింది. కుటుంబ సభ్యులకు సమాచారం చేరుతోంది. దయచేసి ధైర్యంగా కూర్చోండి.'
        : language === 'hi'
        ? 'आपातकालीन अलर्ट भेज दिया गया है। परिवार को सूचित किया जा रहा है।'
        : 'Emergency alert triggered. Please remain calm and seated.';
      speakText(spoken, language);
    } catch (e: any) {
      setSosError(e?.message || 'Unable to trigger SOS over network. Please call 108 or 112 directly.');
    } finally {
      setIsSubmitting(false);
      setHoldProgress(0);
    }
  };

  const handleCancelSOS = async () => {
    if (!activeAlert || isCancelling) return;
    setIsCancelling(true);
    setSosError(null);
    try {
      await storageService.cancelSOS(activeAlert.id, cancelReason);
      onAlertChange(null);
      setCancelModal(false);
      const msg =
        language === 'te'
          ? 'అలర్ట్ రద్దు చేయబడింది'
          : language === 'hi'
          ? 'अलर्ट रद्द किया गया'
          : 'SOS alert cancelled';
      speakText(msg, language);
    } catch (e: any) {
      setSosError(e?.message || 'Could not cancel alert. Please try again.');
    } finally {
      setIsCancelling(false);
    }
  };

  if (activeAlert && ACTIVE_SOS_STATUS_SET.has(activeAlert.status)) {
    const isAck = activeAlert.status === 'acknowledged';
    const isFailed = activeAlert.status === 'failed';
    const isPartialFailure = activeAlert.status === 'partial_failure';
    const isVolunteerAck = activeAlert.caregiverAcknowledgment?.responderRole === 'volunteer';

    const bannerSubtitle = isAck
      ? isVolunteerAck
        ? 'Verified Volunteer Responding'
        : 'Caregiver On The Way'
      : isFailed
      ? 'SMS Delivery Failed — Use Direct Call'
      : isPartialFailure
      ? 'Partial SMS Delivery — Backup Call Recommended'
      : 'Emergency Dispatch Active';

    const bannerTitle = isAck
      ? t.sosCaregiverAcknowledged
      : isFailed
      ? 'SOS Active — Call Family or 108 Now'
      : t.sosSending;

    return (
      <section className="rounded-3xl p-6 sm:p-8 bg-red-600 text-white border-2 border-red-400">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-6 border-b border-red-400/50">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="w-16 h-16 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-10 h-10 text-white" />
            </div>
            <div>
              <p className="text-xs font-bold tracking-wider uppercase text-red-100">
                {bannerSubtitle}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold mt-1">{bannerTitle}</h2>
            </div>
          </div>

          <button
            onClick={() => setCancelModal(true)}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/20 hover:bg-white/30 text-white font-semibold text-sm transition-colors border border-white/30 whitespace-nowrap shrink-0"
          >
            {t.sosCancelPrompt}
          </button>
        </div>

        {sosError && (
          <div role="alert" className="mt-4 p-3 rounded-xl bg-black/30 border border-white/30 text-xs font-semibold text-amber-200">
            {sosError}
          </div>
        )}

        {isAck && activeAlert.caregiverAcknowledgment && (
          <div className="mt-6 p-5 rounded-2xl bg-emerald-600 text-white border border-emerald-300">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-7 h-7 shrink-0 text-white" />
              <div>
                <p className="font-bold text-lg">
                  {activeAlert.caregiverAcknowledgment.caregiverName} {t.sosCaregiverOnWay}
                </p>
                <p className="text-sm mt-1 opacity-95">
                  &ldquo;{activeAlert.caregiverAcknowledgment.message}&rdquo;
                </p>
                {activeAlert.caregiverAcknowledgment.etaMinutes && (
                  <p className="text-xs mt-2 font-semibold text-emerald-100 tabular-nums">
                    Estimated arrival: ~{activeAlert.caregiverAcknowledgment.etaMinutes} minutes
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Per-contact honest dispatch status */}
        <div className="mt-6 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-red-100">
            <span>Emergency Contact Notification Status</span>
            <span className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-emerald-200" /> Tracked Delivery
            </span>
          </div>

          {activeAlert.contactsNotified.length === 0 ? (
            <div className="p-4 rounded-xl bg-black/25 border border-white/20 text-xs text-red-100">
              No emergency contacts or linked caregivers were configured for automated SMS. Use the direct emergency call buttons below immediately.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeAlert.contactsNotified.map((contact, idx) => {
                const statusLabel =
                  contact.status === 'delivered'
                    ? 'Delivered'
                    : contact.status === 'sent'
                    ? contact.provider === 'local-dev-mock'
                      ? 'Test Log Only (Dev)'
                      : 'Accepted by Gateway'
                    : contact.status === 'failed'
                    ? 'Delivery Failed'
                    : 'Sending...';

                return (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-black/20 border border-white/15 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-white truncate">{contact.name}</p>
                      <p className="text-xs text-red-100 tabular-nums">{contact.phone}</p>
                      {contact.errorMessage && (
                        <p className="text-[11px] text-amber-200 mt-1">{contact.errorMessage}</p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`text-xs font-bold ${
                          contact.status === 'delivered' || contact.status === 'sent'
                            ? 'text-emerald-200'
                            : contact.status === 'failed'
                            ? 'text-amber-200'
                            : 'text-red-100'
                        }`}
                      >
                        {statusLabel}
                      </span>
                      {contact.phone && (
                        <a
                          href={`tel:${contact.phone}`}
                          className="text-[11px] font-bold underline text-white hover:text-red-100"
                        >
                          Call directly
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Always-available Direct Manual Call Fallback */}
        <div className="mt-5 p-4 rounded-2xl bg-black/20 border border-white/20 flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-bold text-red-100 mr-1">Manual Emergency Call:</span>
          <a
            href="tel:108"
            className="min-h-[40px] px-4 py-2 rounded-xl bg-white text-red-700 hover:bg-red-50 font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Call Ambulance (108)</span>
          </a>
          <a
            href="tel:112"
            className="min-h-[40px] px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/30 font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>National Helpline (112)</span>
          </a>
          {emergencyContacts.slice(0, 2).map((c) => (
            <a
              key={c.id}
              href={`tel:${c.phone}`}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/30 font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Call {c.name}</span>
            </a>
          ))}
        </div>

        <div className="mt-5 pt-4 border-t border-red-400/30 flex flex-wrap items-center justify-between gap-3 text-xs text-red-100 font-medium">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-white" />
              <span>{activeAlert.location.address || `${activeAlert.location.lat}, ${activeAlert.location.lng}`}</span>
            </div>
            {geoStatus && <span className="text-[11px] text-red-100/90 pl-6">{geoStatus}</span>}
          </div>
          {activeAlert.batteryLevel !== undefined && (
            <div className="flex items-center gap-2 tabular-nums">
              <BatteryCharging className="w-4 h-4 text-emerald-200" />
              <span>Phone Battery: {activeAlert.batteryLevel}%</span>
            </div>
          )}
        </div>

        {cancelModal && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white text-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl">
              <h3 className="text-xl font-bold text-slate-900">Cancel Emergency Alert?</h3>
              <p className="text-sm text-slate-600 mt-2">
                If this was an accidental press or you are now safe, confirm cancellation so your family knows you are fine.
              </p>
              <div className="mt-4">
                <label className="text-xs font-semibold text-slate-600">Reason for cancelling</label>
                <select
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full mt-1 p-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800"
                >
                  <option value="Accidental button press">Pressed by mistake</option>
                  <option value="False alarm / Feeling fine now">False alarm / Feeling fine now</option>
                  <option value="Family already arrived">Family already arrived</option>
                </select>
              </div>
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setCancelModal(false)}
                  disabled={isCancelling}
                  className="flex-1 min-h-[44px] py-3 rounded-xl border border-slate-300 font-semibold text-slate-700 text-sm"
                >
                  Keep Alert Active
                </button>
                <button
                  onClick={handleCancelSOS}
                  disabled={isCancelling}
                  className="flex-1 min-h-[44px] py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold text-sm"
                >
                  {isCancelling ? 'Cancelling...' : 'Yes, Cancel Alert'}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      className={`rounded-3xl p-6 sm:p-8 text-center transition-colors ${
        highContrast ? 'bg-black border-2 border-yellow-400 text-yellow-300' : 'bg-rose-50/70 border border-rose-200'
      }`}
    >
      <div className="max-w-lg mx-auto">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-red-700 mb-2">
          <AlertTriangle className="w-4 h-4 text-red-600" />
          <span>{t.navSOS}</span>
        </div>

        <h2 className={`text-2xl sm:text-3xl font-bold ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
          {t.sosButtonLabel}
        </h2>
        <p className={`text-sm mt-1.5 mb-6 font-medium ${highContrast ? 'text-yellow-200' : 'text-slate-600'}`}>
          {t.sosHoldPrompt}
        </p>

        {sosError && (
          <div role="alert" className="mb-4 p-3 rounded-xl bg-red-100 border border-red-300 text-red-900 text-xs font-semibold">
            {sosError}
          </div>
        )}

        <div className="relative inline-block my-2">
          <svg className="w-48 h-48 -rotate-90 transform" aria-hidden="true">
            <circle
              cx="96"
              cy="96"
              r="84"
              stroke="currentColor"
              strokeWidth="10"
              className={highContrast ? 'text-slate-800' : 'text-red-200'}
              fill="transparent"
            />
            <circle
              cx="96"
              cy="96"
              r="84"
              stroke="currentColor"
              strokeWidth="10"
              strokeDasharray={2 * Math.PI * 84}
              strokeDashoffset={2 * Math.PI * 84 * (1 - holdProgress / 100)}
              strokeLinecap="round"
              className={highContrast ? 'text-yellow-400 transition-all duration-75' : 'text-red-600 transition-all duration-75'}
              fill="transparent"
            />
          </svg>

          <button
            onMouseDown={startHold}
            onMouseUp={endHold}
            onMouseLeave={endHold}
            onTouchStart={startHold}
            onTouchEnd={endHold}
            disabled={isSubmitting}
            aria-label={t.sosButtonLabel}
            className={`absolute inset-4 rounded-full flex flex-col items-center justify-center font-bold transition-transform active:scale-95 select-none ${
              highContrast
                ? 'bg-red-700 text-yellow-300 border-4 border-yellow-400'
                : 'bg-red-600 hover:bg-red-700 text-white shadow-lg'
            }`}
          >
            <ShieldAlert className="w-12 h-12" />
            <span className="text-xl font-extrabold mt-1">SOS</span>
            <span className="text-xs font-semibold opacity-95 tabular-nums">
              {isSubmitting ? 'SENDING...' : holding ? `${Math.ceil((100 - holdProgress) / 33)}s...` : 'PRESS & HOLD'}
            </span>
          </button>
        </div>

        <div className="mt-6 pt-5 border-t border-rose-200/70 flex flex-wrap items-center justify-center gap-3 text-xs font-semibold">
          <a
            href="tel:108"
            className="min-h-[44px] flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-red-700 border border-red-200 hover:bg-red-50 whitespace-nowrap"
          >
            <PhoneCall className="w-4 h-4 text-red-600" />
            <span>Ambulance (108)</span>
          </a>
          <a
            href="tel:112"
            className="min-h-[44px] flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-slate-800 border border-slate-200 hover:bg-slate-50 whitespace-nowrap"
          >
            <PhoneCall className="w-4 h-4 text-slate-600" />
            <span>National Helpline (112)</span>
          </a>
        </div>
      </div>
    </section>
  );
};
