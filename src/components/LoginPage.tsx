import React, { useState, useEffect } from 'react';
import {
  HeartPulse,
  Users,
  ShieldCheck,
  Shield,
  UserCheck,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import { UserProfile, UserRole } from '../types';
import { storageService } from '../services/storageService';

interface LoginPageProps {
  initialRole?: UserRole;
  onBackToIntro: () => void;
  onLoginSuccess: (user: UserProfile) => void;
}

const ROLE_DEFAULTS: Record<UserRole, { profileId: string; name: string; phone: string }> = {
  senior: {
    profileId: 'senior-001',
    name: 'Rama Rao Garu',
    phone: '+91 98765 43210',
  },
  caregiver: {
    profileId: 'caregiver-001',
    name: 'Priya Rao',
    phone: '+91 98480 22338',
  },
  volunteer: {
    profileId: 'volunteer-001',
    name: 'Karthikeya Sharma',
    phone: '+91 98480 77889',
  },
};

export const LoginPage: React.FC<LoginPageProps> = ({
  initialRole = 'senior',
  onBackToIntro,
  onLoginSuccess,
}) => {
  const [role, setRole] = useState<UserRole>(initialRole);
  const [phone, setPhone] = useState(ROLE_DEFAULTS[initialRole].phone);
  const [name, setName] = useState(ROLE_DEFAULTS[initialRole].name);
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [otp, setOtp] = useState('');
  const [debugCode, setDebugCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setRole(initialRole);
    setPhone(ROLE_DEFAULTS[initialRole].phone);
    setName(ROLE_DEFAULTS[initialRole].name);
    setStep('phone');
    setErrorMsg(null);
  }, [initialRole]);

  const handleSelectRole = (selected: UserRole) => {
    setRole(selected);
    setPhone(ROLE_DEFAULTS[selected].phone);
    setName(ROLE_DEFAULTS[selected].name);
    setErrorMsg(null);
  };

  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) {
      setErrorMsg('Please enter your mobile number.');
      return;
    }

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
        setErrorMsg(res.message || 'Could not send verification code.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Network error while sending code.');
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
      } else {
        setErrorMsg(res.error || 'Invalid verification code.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleInstantRoleDemo = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const profileId = ROLE_DEFAULTS[role].profileId;
      const user = await storageService.getCurrentUser(profileId);
      if (user) {
        onLoginSuccess(user);
      } else {
        setErrorMsg('Could not load profile. Try OTP verification.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Sign-in error.');
    } finally {
      setLoading(false);
    }
  };

  const roleCards: {
    id: UserRole;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'senior',
      title: 'Senior',
      subtitle: 'Stay safe, healthy and connected',
      icon: <HeartPulse className="w-5 h-5" />,
    },
    {
      id: 'caregiver',
      title: 'Family',
      subtitle: 'Stay connected with your loved ones',
      icon: <Users className="w-5 h-5" />,
    },
    {
      id: 'volunteer',
      title: 'Volunteer',
      subtitle: 'Help seniors when they need you',
      icon: <ShieldCheck className="w-5 h-5" />,
    },
  ];

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white font-sans antialiased">
      {/* Left Dark Gradient Panel matching reference login screenshot */}
      <div className="bg-gradient-to-br from-[#060d18] via-[#071923] to-[#0b2b29] text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between gap-10">
        <div className="flex items-center justify-between">
          <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
            <HeartPulse className="w-5 h-5 text-white" />
          </div>

          <button
            type="button"
            onClick={onBackToIntro}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to CareConnect</span>
          </button>
        </div>

        <div className="max-w-md space-y-5 my-auto">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-400">
            WELCOME BACK
          </p>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.08]">
            Care that feels
            <span className="block mt-1">closer.</span>
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            One simple platform connecting seniors, families and volunteers when it matters most.
          </p>
        </div>

        <div className="rounded-2xl bg-white/5 border border-white/10 p-5 flex items-start gap-3.5 max-w-md">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-white">Always connected</p>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Emergency support, family updates and assistance — all in one place.
            </p>
          </div>
        </div>
      </div>

      {/* Right White Sign-In & Role Selection Panel */}
      <div className="flex items-center justify-center p-6 sm:p-10 lg:p-16 bg-white">
        <div className="w-full max-w-md space-y-6">
          <div>
            <p className="text-sm font-bold text-emerald-600">CareConnect</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-950 mt-1">
              How will you use CareConnect?
            </h2>
            <p className="text-sm text-slate-500 mt-1">Choose your role to continue.</p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {/* Stacked Role Selection Cards */}
          <div className="space-y-3" role="radiogroup" aria-label="Select your role">
            {roleCards.map((item) => {
              const selected = role === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => handleSelectRole(item.id)}
                  className={`w-full p-4 rounded-2xl border text-left transition-all flex items-center justify-between gap-4 ${
                    selected
                      ? 'bg-[#0b1220] border-[#0b1220] text-white shadow-md'
                      : 'bg-white border-slate-200 hover:border-slate-300 text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-white/10 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.icon}
                    </div>
                    <div>
                      <p className={`text-sm font-bold ${selected ? 'text-white' : 'text-slate-900'}`}>
                        {item.title}
                      </p>
                      <p className={`text-xs mt-0.5 ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  {/* Radio Ring */}
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-2 ${
                      selected
                        ? 'border-white bg-white'
                        : 'border-slate-300 bg-transparent'
                    }`}
                  >
                    {selected && <div className="w-2 h-2 rounded-full bg-[#0b1220]" />}
                  </div>
                </button>
              );
            })}
          </div>

          {step === 'phone' ? (
            <form onSubmit={handleSendOTP} className="space-y-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mobile number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter your mobile number"
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900 tabular-nums"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] py-3 rounded-xl bg-[#0b1220] hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <span>{loading ? 'Sending Verification OTP...' : 'Continue'}</span>
                <UserCheck className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleInstantRoleDemo}
                disabled={loading}
                className="w-full min-h-[38px] py-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition-colors"
              >
                Quick Enter as {role === 'caregiver' ? 'Family Caregiver' : role === 'volunteer' ? 'Volunteer' : 'Senior'} ({ROLE_DEFAULTS[role].name})
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOTP} className="space-y-4 pt-1">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                Verification code sent to{' '}
                <span className="font-bold text-slate-900 tabular-nums">{phone}</span>
                {debugCode && (
                  <span className="block mt-1 text-emerald-700 font-semibold tabular-nums">
                    Verification OTP: <span className="font-mono">{debugCode}</span> (auto-filled)
                  </span>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  6-Digit Verification OTP
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="123456"
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center font-mono text-lg tracking-widest font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900 tabular-nums"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] py-3 rounded-xl bg-[#0b1220] hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{loading ? 'Verifying...' : 'Verify & Open Dashboard'}</span>
              </button>

              <button
                type="button"
                onClick={() => setStep('phone')}
                className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-800 py-1"
              >
                Change mobile number or role
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
