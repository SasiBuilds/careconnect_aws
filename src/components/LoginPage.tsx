import React, { useState, useEffect } from 'react';
import {
  HeartPulse,
  Users,
  ShieldCheck,
  Shield,
  ArrowLeft,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
} from 'lucide-react';
import { SupportedLanguage, UserProfile, UserRole } from '../types';
import { storageService } from '../services/storageService';
import { getTranslation } from '../utils/translations';

interface LoginPageProps {
  initialRole?: UserRole;
  initialMode?: 'login' | 'register';
  defaultLanguage?: SupportedLanguage;
  onLanguageChange?: (lang: SupportedLanguage) => void;
  onBackToIntro: () => void;
  onLoginSuccess: (user: UserProfile) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  initialRole = 'senior',
  initialMode = 'login',
  defaultLanguage = 'te',
  onLanguageChange,
  onBackToIntro,
  onLoginSuccess,
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>(initialMode);
  const [role, setRole] = useState<UserRole>(initialRole);

  // Shared & Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [language, setLanguage] = useState<SupportedLanguage>(defaultLanguage);
  const [neighborhood, setNeighborhood] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setRole(initialRole);
    setAuthMode(initialMode);
    setLanguage(defaultLanguage);
    setErrorMsg(null);
  }, [initialRole, initialMode, defaultLanguage]);

  const handleSwitchMode = (nextMode: 'login' | 'register') => {
    setAuthMode(nextMode);
    setErrorMsg(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setErrorMsg('Please enter your email or phone number and password.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const user = await storageService.login(identifier.trim(), password);
      onLoginSuccess(user);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to sign in. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!email.trim() && !phone.trim()) {
      setErrorMsg('Please enter either an email address or a mobile phone number.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const user = await storageService.register({
        name: name.trim(),
        role,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        password,
        language,
        neighborhood: role === 'volunteer' && neighborhood.trim() ? neighborhood.trim() : undefined,
      });
      onLoginSuccess(user);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create account. Please review your details.');
    } finally {
      setLoading(false);
    }
  };

  const t = getTranslation(language);

  const handleLanguageSelect = (nextLang: SupportedLanguage) => {
    setLanguage(nextLang);
    onLanguageChange?.(nextLang);
  };

  const roleCards: {
    id: UserRole;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'senior',
      title: t.roleSeniorTitle,
      subtitle: t.roleSeniorSub,
      icon: <HeartPulse className="w-5 h-5" />,
    },
    {
      id: 'caregiver',
      title: t.roleFamilyTitle,
      subtitle: t.roleFamilySub,
      icon: <Users className="w-5 h-5" />,
    },
    {
      id: 'volunteer',
      title: t.roleVolunteerTitle,
      subtitle: t.roleVolunteerSub,
      icon: <ShieldCheck className="w-5 h-5" />,
    },
  ];

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white font-sans antialiased">
      {/* Left Dark Gradient Panel */}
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
            <span>{t.backToIntro}</span>
          </button>
        </div>

        <div className="max-w-md space-y-5 my-auto">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-400">
            {authMode === 'login' ? t.loginWelcomeBack : t.loginCreateHeader}
          </p>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.08]">
            {t.landingHeroLead}
            <span className="block mt-1">{t.landingHeroAccent}</span>
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            {t.tagline}
          </p>
        </div>

        <div className="rounded-2xl bg-white/5 border border-white/10 p-5 flex items-start gap-3.5 max-w-md">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-white">CareConnect Security</p>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Role-scoped access, verified family care links, and secure emergency coordination in one place.
            </p>
          </div>
        </div>
      </div>

      {/* Right White Authentication Panel */}
      <div className="flex items-center justify-center p-6 sm:p-10 lg:p-16 bg-white">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-emerald-600">CareConnect</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-950 mt-1">
                {authMode === 'login' ? t.loginSignInTitle : t.loginRegisterTitle}
              </h2>
            </div>

            <div className="flex rounded-lg p-0.5 bg-slate-100 border border-slate-200 shrink-0">
              {(['te', 'hi', 'en'] as SupportedLanguage[]).map((langCode) => (
                <button
                  key={langCode}
                  type="button"
                  onClick={() => handleLanguageSelect(langCode)}
                  className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    language === langCode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {langCode === 'te' ? 'తెలుగు' : langCode === 'hi' ? 'हिन्दी' : 'EN'}
                </button>
              ))}
            </div>
          </div>

          {/* Auth Mode Switcher Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => handleSwitchMode('login')}
              className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                authMode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.signIn}
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('register')}
              className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                authMode === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.createAccount}
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold"
            >
              {errorMsg}
            </div>
          )}

          {authMode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-identifier" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.loginIdentifierLabel}
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="name@example.com or +919876543210"
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900"
                  required
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.loginPasswordLabel}
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[46px] pl-4 pr-11 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500 hover:text-slate-800"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] py-3 rounded-xl bg-[#0b1220] hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>{loading ? '...' : t.loginSubmitBtn}</span>
              </button>

              <p className="text-center text-xs text-slate-500 pt-1">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('register')}
                  className="font-semibold text-emerald-700 hover:underline"
                >
                  {t.createAccount}
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              {/* Stacked Role Selection Cards */}
              <div className="space-y-2.5" role="radiogroup" aria-label="Select your role">
                {roleCards.map((item) => {
                  const selected = role === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setRole(item.id);
                        setErrorMsg(null);
                      }}
                      className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-4 ${
                        selected
                          ? 'bg-[#0b1220] border-[#0b1220] text-white shadow-md'
                          : 'bg-white border-slate-200 hover:border-slate-300 text-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            selected ? 'bg-white/10 text-white' : 'bg-slate-100 text-slate-600'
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

                      <div
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-2 ${
                          selected ? 'border-white bg-white' : 'border-slate-300 bg-transparent'
                        }`}
                      >
                        {selected && <div className="w-2 h-2 rounded-full bg-[#0b1220]" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div>
                <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.fullNameLabel}
                </label>
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t.fullNameLabel}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.emailLabel}
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.phoneLabel}
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900 tabular-nums"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 -mt-2">
                Provide at least an email address or phone number.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.loginPasswordLabel} (min 8 chars)
                  </label>
                  <div className="relative">
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full min-h-[44px] pl-3.5 pr-10 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center text-slate-500 hover:text-slate-800"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-language" className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.preferredLanguageLabel}
                  </label>
                  <select
                    id="reg-language"
                    value={language}
                    onChange={(e) => handleLanguageSelect(e.target.value as SupportedLanguage)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900"
                  >
                    <option value="te">తెలుగు (Telugu)</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>

              {role === 'volunteer' && (
                <div>
                  <label htmlFor="reg-neighborhood" className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.neighborhoodLabel}
                  </label>
                  <input
                    id="reg-neighborhood"
                    type="text"
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    placeholder="e.g. Banjara Hills, Hyderabad"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] py-3 rounded-xl bg-[#0b1220] hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                <span>{loading ? '...' : t.registerSubmitBtn}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
