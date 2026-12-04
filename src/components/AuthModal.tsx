import React, { useState } from 'react';
import { Lock, X, CheckCircle2, ArrowRight } from 'lucide-react';
import { UserProfile, UserRole, SupportedLanguage } from '../types';
import { storageService } from '../services/storageService';

interface AuthModalProps {
  onClose: () => void;
  onLoginSuccess: (user: UserProfile) => void;
  language: SupportedLanguage;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  onClose,
  onLoginSuccess,
}) => {
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('+91 98765 43210');
  const [name, setName] = useState('Rama Rao Garu');
  const [role, setRole] = useState<UserRole>('senior');
  const [otp, setOtp] = useState('');
  const [debugCode, setDebugCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSelectRole = (selected: UserRole) => {
    setRole(selected);
    if (selected === 'senior') {
      setName('Rama Rao Garu');
      setPhone('+91 98765 43210');
    } else if (selected === 'caregiver') {
      setName('Priya Rao');
      setPhone('+91 98480 22338');
    } else {
      setName('Karthikeya Sharma');
      setPhone('+91 98480 77889');
    }
  };

  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) return;

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await storageService.sendOTP(phone.trim(), role, name.trim());
      if (res.success) {
        if (res.debugCode) {
          setDebugCode(res.debugCode);
          setOtp(res.debugCode);
        }
        setStep('otp');
      } else {
        setErrorMsg(res.message || 'Failed to send OTP.');
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Network error.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp.trim()) return;

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await storageService.verifyOTP(phone.trim(), otp.trim());
      if (res.success && res.user) {
        onLoginSuccess(res.user);
        onClose();
      } else {
        setErrorMsg(res.error || 'Invalid verification code.');
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Verification error.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickSwitch = async (profileId: string) => {
    setLoading(true);
    try {
      const user = await storageService.getCurrentUser(profileId);
      if (user) {
        onLoginSuccess(user);
        onClose();
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white text-slate-900 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
          aria-label="Close sign in"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-slate-900">Phone Authentication</h3>
            <p className="text-xs text-slate-500">Sign in as Senior, Caregiver, or Volunteer</p>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        {step === 'phone' ? (
          <form onSubmit={handleSendOTP} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-slate-700">Account Module Role</label>
              <div className="grid grid-cols-3 gap-2 mt-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectRole('senior')}
                  className={`min-h-[44px] p-2.5 rounded-xl text-xs font-semibold border transition-colors text-center ${
                    role === 'senior'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  Senior
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectRole('caregiver')}
                  className={`min-h-[44px] p-2.5 rounded-xl text-xs font-semibold border transition-colors text-center ${
                    role === 'caregiver'
                      ? 'border-blue-600 bg-blue-50 text-blue-950'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  Caregiver
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectRole('volunteer')}
                  className={`min-h-[44px] p-2.5 rounded-xl text-xs font-semibold border transition-colors text-center ${
                    role === 'volunteer'
                      ? 'border-teal-600 bg-teal-50 text-teal-950'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  Volunteer
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rama Rao Garu"
                className="w-full mt-1 min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                required
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Mobile Phone Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full mt-1 min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-medium tabular-nums"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2"
            >
              <span>{loading ? 'Sending Code...' : 'Send Verification OTP'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOTP} className="space-y-4">
            <p className="text-xs text-slate-600">
              Enter the 6-digit verification code sent to <span className="font-semibold text-slate-900 tabular-nums">{phone}</span>.
            </p>

            {debugCode && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-center justify-between">
                <span>Verification Code: <strong className="font-mono text-base tabular-nums">{debugCode}</strong></span>
                <span className="text-xs font-semibold">Auto-filled</span>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-slate-700">6-Digit Code</label>
              <input
                type="text"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
                className="w-full mt-1 p-3.5 rounded-xl border border-slate-300 text-center font-mono text-xl tracking-widest font-bold tabular-nums"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>{loading ? 'Verifying...' : 'Verify & Sign In'}</span>
            </button>

            <button
              type="button"
              onClick={() => setStep('phone')}
              className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Change Phone Number
            </button>
          </form>
        )}

        <div className="mt-6 pt-5 border-t border-slate-200">
          <p className="text-xs font-semibold text-slate-500 mb-2">
            Quick Profile Switcher
          </p>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <button
              type="button"
              onClick={() => handleQuickSwitch('senior-001')}
              className="min-h-[40px] px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-semibold text-slate-800 text-center truncate"
            >
              Rama Rao (Senior)
            </button>
            <button
              type="button"
              onClick={() => handleQuickSwitch('caregiver-001')}
              className="min-h-[40px] px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-semibold text-slate-800 text-center truncate"
            >
              Priya (Caregiver)
            </button>
            <button
              type="button"
              onClick={() => handleQuickSwitch('volunteer-001')}
              className="min-h-[40px] px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-semibold text-slate-800 text-center truncate"
            >
              Karthikeya (Vol)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
