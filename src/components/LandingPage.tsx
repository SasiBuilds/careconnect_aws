import React from 'react';
import {
  HeartPulse,
  ArrowRight,
  ShieldCheck,
  MapPin,
  Users,
  Sparkles,
  Pill,
  Bot,
  HandHelping,
  FileText,
  PhoneCall,
} from 'lucide-react';
import { SupportedLanguage, UserRole } from '../types';

interface LandingPageProps {
  onGetStarted: (preselectedRole?: UserRole) => void;
  onSignIn: () => void;
  language: SupportedLanguage;
  onLanguageChange: (lang: SupportedLanguage) => void;
  seniorName?: string;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onGetStarted,
  onSignIn,
  language,
  onLanguageChange,
  seniorName = 'Rama Rao Garu',
}) => {
  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/40 text-slate-900 font-sans antialiased">
      {/* Top Bar matching reference landing screenshot */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Left Logo */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <p className="text-lg font-bold text-slate-900 leading-tight">CareConnect</p>
              <p className="text-[11px] font-medium text-slate-500 leading-tight">
                Care. Connect. Protect.
              </p>
            </div>
          </div>

          {/* Right Navigation & Sign In */}
          <div className="flex items-center gap-3 sm:gap-6">
            <nav aria-label="Landing navigation" className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => scrollToSection('features')}
                className="hover:text-slate-900 transition-colors"
              >
                Features
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('about')}
                className="hover:text-slate-900 transition-colors"
              >
                About
              </button>
            </nav>

            <div className="hidden md:flex rounded-lg p-0.5 bg-slate-100 border border-slate-200">
              {(['te', 'hi', 'en'] as SupportedLanguage[]).map((langCode) => (
                <button
                  key={langCode}
                  type="button"
                  onClick={() => onLanguageChange(langCode)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    language === langCode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {langCode === 'te' ? 'తెలుగు' : langCode === 'hi' ? 'हिन्दी' : 'EN'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onSignIn}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Split Hero Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Hero Copy */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-blue-100 text-blue-600 text-xs font-semibold shadow-xs">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI-powered senior care</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-950 leading-[1.08]">
              Care that feels
              <span className="block text-blue-600 mt-1">closer.</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-lg">
              A simple and intelligent platform helping senior citizens stay safe,
              healthy and connected with the people who care about them — across
              Seniors, Family Caregivers, and Verified Volunteers.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => onGetStarted()}
                className="min-h-[48px] px-7 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm sm:text-base transition-colors inline-flex items-center gap-2 shadow-sm whitespace-nowrap"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => scrollToSection('features')}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-semibold text-sm sm:text-base transition-colors whitespace-nowrap"
              >
                Explore CareConnect
              </button>
            </div>
          </div>

          {/* Right Interactive Preview Card matching screenshot */}
          <div className="lg:col-span-6">
            <div className="max-w-md mx-auto bg-white rounded-3xl p-5 sm:p-6 shadow-xl border border-slate-100 space-y-6">
              {/* Top Gradient Greeting Card */}
              <div className="rounded-2xl bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-700 text-white p-5 sm:p-6 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-blue-100">Good Morning</p>
                    <p className="text-xl sm:text-2xl font-bold mt-0.5">
                      {seniorName} <span aria-hidden="true">👋</span>
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <HeartPulse className="w-5 h-5 text-white" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white/15 backdrop-blur-xs p-3.5">
                    <p className="text-[11px] font-medium text-blue-100">Heart Rate</p>
                    <p className="text-xl font-bold mt-0.5 tabular-nums">
                      72 <span className="text-xs font-semibold text-blue-100">BPM</span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/15 backdrop-blur-xs p-3.5">
                    <p className="text-[11px] font-medium text-blue-100">Health</p>
                    <p className="text-xl font-bold mt-0.5 tabular-nums">92%</p>
                  </div>
                </div>
              </div>

              {/* Center SOS Preview */}
              <div className="text-center py-2">
                <button
                  type="button"
                  onClick={() => onGetStarted('senior')}
                  className="w-28 h-28 rounded-full bg-red-500 hover:bg-red-600 text-white mx-auto flex flex-col items-center justify-center ring-8 ring-red-50 shadow-lg transition-transform active:scale-95"
                  aria-label="Preview Senior SOS"
                >
                  <span className="text-2xl font-extrabold leading-none">SOS</span>
                  <span className="text-[10px] font-bold tracking-wider mt-1 opacity-90">
                    EMERGENCY
                  </span>
                </button>
                <p className="text-xs font-medium text-slate-500 mt-4">
                  Hold for emergency assistance
                </p>
              </div>

              {/* Bottom 3 Status Tiles */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 mb-1.5" />
                  <p className="text-xs font-bold text-slate-900">Safe</p>
                  <p className="text-[11px] text-slate-500">Protected 24/7</p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <MapPin className="w-4 h-4 text-blue-600 mb-1.5" />
                  <p className="text-xs font-bold text-slate-900">Location</p>
                  <p className="text-[11px] text-slate-500">Live GPS share</p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <Users className="w-4 h-4 text-indigo-600 mb-1.5" />
                  <p className="text-xs font-bold text-slate-900">Family</p>
                  <p className="text-[11px] text-slate-500">Always linked</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dedicated 3-Module Features Section */}
      <section id="features" className="bg-white border-t border-slate-100 py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-12">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
              Three Dedicated Modules
            </p>
            <h2 className="text-3xl font-bold text-slate-950 mt-2">
              Built specifically for Seniors, Families, and Volunteers
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Every person in the circle of care gets a tailored workspace with real-time coordination.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Senior Module Card */}
            <div className="rounded-3xl p-6 sm:p-7 bg-slate-50 border border-slate-200 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center">
                  <HeartPulse className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-slate-900">Senior Portal</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  High-legibility safety dashboard with 3-second-hold Emergency SOS, daily medicine reminders, 1-tap wellness check-ins, and Telugu, Hindi &amp; English voice assistance.
                </p>
                <ul className="space-y-2 text-xs font-medium text-slate-700 pt-1">
                  <li className="flex items-center gap-2">
                    <Pill className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Visual Medicine Timeline &amp; Voice Readout</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Bot className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>CareMitra AI in Telugu, Hindi &amp; English</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <PhoneCall className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Live GPS SOS &amp; 1-Tap Volunteer Help</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onGetStarted('senior')}
                className="min-h-[44px] w-full rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 text-emerald-700 font-semibold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <span>Open as Senior</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Family / Caregiver Module Card */}
            <div className="rounded-3xl p-6 sm:p-7 bg-slate-50 border border-slate-200 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center">
                  <Users className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-slate-900">Family Caregiver Portal</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Monitor medication adherence, acknowledge active SOS alerts with live arrival ETA, manage prescriptions, and generate printable clinical reports for doctor visits.
                </p>
                <ul className="space-y-2 text-xs font-medium text-slate-700 pt-1">
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Verified Single-Use Invite Code Linking</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Printable Doctor Visit Summary Reports</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <HandHelping className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Dispatch Local Volunteers Anytime</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onGetStarted('caregiver')}
                className="min-h-[44px] w-full rounded-xl bg-white hover:bg-blue-50 border border-slate-200 text-blue-700 font-semibold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <span>Open as Family</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Volunteer Module Card */}
            <div className="rounded-3xl p-6 sm:p-7 bg-slate-50 border border-slate-200 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center">
                  <HandHelping className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-slate-900">Volunteer Portal</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Verified neighborhood volunteers can toggle availability, accept pharmacy or clinic escort requests, and act as rapid local backup responders during SOS emergencies.
                </p>
                <ul className="space-y-2 text-xs font-medium text-slate-700 pt-1">
                  <li className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-teal-600 shrink-0" />
                    <span>Adjustable Neighborhood Radius &amp; Duty Toggle</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
                    <span>Backup Emergency SOS Responder Dispatch</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-teal-600 shrink-0" />
                    <span>Accept, Track &amp; Complete Assistance Tasks</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onGetStarted('volunteer')}
                className="min-h-[44px] w-full rounded-xl bg-white hover:bg-teal-50 border border-slate-200 text-teal-700 font-semibold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <span>Open as Volunteer</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="py-16 bg-slate-50 border-t border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
              About CareConnect
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-950">
              Designed for dignity, local languages, and peace of mind
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Whether a parent lives independently in Hyderabad while children work in another city, CareConnect keeps everyone coordinated with honest emergency tracking, regional Telugu and Hindi voice support, and trusted neighborhood volunteers.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onGetStarted()}
            className="min-h-[48px] px-7 py-3 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white font-semibold text-sm transition-colors inline-flex items-center gap-2 shrink-0 whitespace-nowrap"
          >
            <span>Sign In to Continue</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </div>
  );
};
