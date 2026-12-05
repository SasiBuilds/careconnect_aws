import React, { useState, useEffect, useRef } from 'react';
import {
  HeartPulse,
  Bell,
  Menu,
  X,
  LogOut,
  Eye,
  VolumeX,
  Volume2,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { SupportedLanguage, UserProfile, UserRole } from '../types';
import { getTranslation } from '../utils/translations';
import { isSpeaking, stopSpeaking, subscribeSpeaking, speakText } from '../utils/speechUtils';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  severity: 'critical' | 'warning' | 'info' | 'success';
  targetSection?: string;
}

interface DashboardShellProps {
  role: UserRole;
  user: UserProfile | null;
  greetingName: string;
  navItems: SidebarNavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  language: SupportedLanguage;
  onLanguageChange: (lang: SupportedLanguage) => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
  hasActiveSOS?: boolean;
  notifications: AppNotification[];
  readNotificationIds: Set<string>;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  role,
  user,
  greetingName,
  navItems,
  activeNavId,
  onSelectNav,
  language,
  onLanguageChange,
  highContrast,
  onToggleHighContrast,
  hasActiveSOS = false,
  notifications,
  readNotificationIds,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenAuth,
  onSignOut,
  children,
}) => {
  const t = getTranslation(language);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [speaking, setSpeaking] = useState(() => isSpeaking());
  const notifContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsub = subscribeSpeaking(setSpeaking);
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [notifOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [mobileMenuOpen]);

  const unreadCount = notifications.filter((n) => !readNotificationIds.has(n.id)).length;

  const roleAccent =
    role === 'senior'
      ? {
          iconBg: 'bg-emerald-600',
          subtitle: t.seniorDashSubtitle,
          headerLabel: t.seniorDashHeader,
          navActive: highContrast
            ? 'bg-yellow-400 text-black border-yellow-400'
            : 'bg-emerald-50 text-emerald-700 border-emerald-200',
          avatarBg: 'bg-emerald-100 text-emerald-800',
        }
      : role === 'caregiver'
      ? {
          iconBg: 'bg-blue-600',
          subtitle: t.caregiverDashSubtitle,
          headerLabel: t.caregiverDashHeader,
          navActive: highContrast
            ? 'bg-yellow-400 text-black border-yellow-400'
            : 'bg-blue-50 text-blue-700 border-blue-200',
          avatarBg: 'bg-blue-100 text-blue-800',
        }
      : {
          iconBg: 'bg-teal-600',
          subtitle: t.volunteerDashSubtitle,
          headerLabel: t.volunteerDashHeader,
          navActive: highContrast
            ? 'bg-yellow-400 text-black border-yellow-400'
            : 'bg-teal-50 text-teal-700 border-teal-200',
          avatarBg: 'bg-teal-100 text-teal-800',
        };

  const greetingText =
    role === 'senior'
      ? language === 'te'
        ? `నమస్కారం, ${greetingName}`
        : language === 'hi'
        ? `नमस्ते, ${greetingName}`
        : `Good morning, ${greetingName}`
      : role === 'caregiver'
      ? language === 'te'
        ? `స్వాగతం, ${greetingName}`
        : language === 'hi'
        ? `स्वागत है, ${greetingName}`
        : `Welcome, ${greetingName}`
      : language === 'te'
      ? `డ్యూటీలో ఉన్నారు, ${greetingName}`
      : language === 'hi'
      ? `ड्यूटी पर सक्रिय, ${greetingName}`
      : `On Duty, ${greetingName}`;

  const initialChar = (user?.name || greetingName || 'C').charAt(0).toUpperCase();

  const renderSeverityIcon = (severity: AppNotification['severity']) => {
    switch (severity) {
      case 'critical':
        return <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />;
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />;
      case 'info':
      default:
        return <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />;
    }
  };

  const SidebarContent = (
    <div
      className={`h-full flex flex-col justify-between p-4 ${
        highContrast ? 'bg-black text-yellow-300 border-r border-yellow-400' : 'bg-white text-slate-800'
      }`}
    >
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2 pt-1">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl ${roleAccent.iconBg} text-white flex items-center justify-center shrink-0`}>
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <p className={`text-base font-bold leading-tight ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
                CareConnect
              </p>
              <p className={`text-xs font-medium ${highContrast ? 'text-yellow-200' : 'text-slate-500'}`}>
                {roleAccent.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Dashboard sections" className="space-y-1.5">
          {navItems.map((item) => {
            const isActive = activeNavId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm font-semibold flex items-center justify-between gap-2.5 transition-colors ${
                  isActive
                    ? roleAccent.navActive
                    : highContrast
                    ? 'border-transparent text-yellow-200 hover:bg-slate-900'
                    : 'border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-900 text-white tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-4 border-t border-slate-200">
        <div className={`p-3 rounded-xl border ${highContrast ? 'border-yellow-400 bg-slate-900' : 'border-slate-200 bg-slate-50'}`}>
          <p className={`text-[11px] font-bold uppercase tracking-wider ${highContrast ? 'text-yellow-200' : 'text-slate-400'}`}>
            {t.signedInRole}
          </p>
          <p className={`text-xs font-bold mt-0.5 truncate ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
            {user?.name || greetingName} · {role === 'caregiver' ? t.roleFamilyTitle : role === 'volunteer' ? t.roleVolunteerTitle : t.roleSeniorTitle}
          </p>
          <button
            type="button"
            onClick={() => {
              onOpenAuth();
              setMobileMenuOpen(false);
            }}
            className={`mt-2 w-full min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              highContrast
                ? 'border-yellow-400 text-yellow-300 hover:bg-slate-800'
                : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
            }`}
          >
            {t.switchAccount}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleHighContrast}
            className={`flex-1 min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              highContrast
                ? 'bg-yellow-400 text-black border-yellow-400'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{t.highContrast}</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-600 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            title={t.signOut}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`min-h-screen flex font-sans antialiased transition-colors ${
        highContrast ? 'bg-black text-yellow-300' : 'bg-slate-50 text-slate-800'
      }`}
    >
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-white sticky top-0 h-screen overflow-y-auto">
        {SidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full bg-white z-10 shadow-2xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header
          className={`sticky top-0 z-30 border-b px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4 ${
            highContrast
              ? 'bg-black border-yellow-400 text-yellow-300'
              : 'bg-white/95 backdrop-blur-md border-slate-200 text-slate-900'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="min-w-0">
              <p className={`text-xs font-medium ${highContrast ? 'text-yellow-200' : 'text-slate-500'}`}>
                {roleAccent.headerLabel}
              </p>
              <h1 className={`text-lg sm:text-xl font-bold truncate ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
                {greetingText} <span aria-hidden="true">👋</span>
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {speaking && (
              <button
                type="button"
                onClick={() => stopSpeaking()}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <VolumeX className="w-4 h-4" />
                <span>{t.speaking}</span>
              </button>
            )}

            <div className="flex rounded-xl p-0.5 bg-slate-100 border border-slate-200">
              {(['te', 'hi', 'en'] as SupportedLanguage[]).map((langCode) => (
                <button
                  key={langCode}
                  type="button"
                  onClick={() => onLanguageChange(langCode)}
                  className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    language === langCode
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {langCode === 'te' ? 'తెలుగు' : langCode === 'hi' ? 'हिन्दी' : 'EN'}
                </button>
              ))}
            </div>

            {/* Interactive Notification Bell & Popover */}
            <div className="relative" ref={notifContainerRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-expanded={notifOpen}
                aria-label="Open notifications"
                className={`relative min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center transition-colors ${
                  notifOpen
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 ? (
                  <span
                    className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center tabular-nums ${
                      hasActiveSOS ? 'bg-red-600' : 'bg-emerald-600'
                    }`}
                  >
                    {unreadCount}
                  </span>
                ) : (
                  <span
                    className={`absolute top-2 right-2 w-2 h-2 rounded-full ${
                      hasActiveSOS ? 'bg-red-600 animate-ping' : 'bg-emerald-500'
                    }`}
                  />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white text-slate-900 border border-slate-200 shadow-2xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {t.notificationsTitle}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {unreadCount > 0 ? `${unreadCount} ${t.unreadLabel}` : t.allCaughtUp}
                      </p>
                    </div>

                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllNotificationsRead}
                        className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 px-2 py-1 rounded-lg hover:bg-emerald-50 transition-colors"
                      >
                        {language === 'te'
                          ? 'అన్నీ చదివినట్లు గుర్తించు'
                          : language === 'hi'
                          ? 'सभी पढ़ा हुआ चिह्नित करें'
                          : 'Mark all read'}
                      </button>
                    )}
                  </div>

                  <div className="max-h-[65vh] overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        {language === 'te'
                          ? 'ప్రస్తుతం కొత్త అలర్ట్‌లు లేవు.'
                          : language === 'hi'
                          ? 'अभी कोई नई सूचना नहीं है।'
                          : 'No active alerts or reminders right now.'}
                      </div>
                    ) : (
                      notifications.map((notif) => {
                        const isUnread = !readNotificationIds.has(notif.id);
                        return (
                          <div
                            key={notif.id}
                            className={`p-3.5 transition-colors flex items-start gap-3 ${
                              isUnread ? 'bg-emerald-50/40' : 'bg-white'
                            } hover:bg-slate-50`}
                          >
                            {renderSeverityIcon(notif.severity)}

                            <button
                              type="button"
                              onClick={() => {
                                onMarkNotificationRead(notif.id);
                                if (notif.targetSection) {
                                  onSelectNav(notif.targetSection);
                                }
                                setNotifOpen(false);
                              }}
                              className="flex-1 text-left min-w-0"
                            >
                              <div className="flex items-center gap-2">
                                <p className="text-xs font-bold text-slate-900 truncate">
                                  {notif.title}
                                </p>
                                {isUnread && (
                                  <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                                )}
                              </div>
                              <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                                {notif.message}
                              </p>
                              <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                                {notif.timestamp}
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMarkNotificationRead(notif.id);
                                speakText(`${notif.title}. ${notif.message}`, language);
                              }}
                              className="min-h-[32px] min-w-[32px] rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0"
                              title={t.voiceReadOut}
                              aria-label="Read notification aloud"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenAuth}
              className={`min-h-[40px] min-w-[40px] px-2.5 rounded-xl ${roleAccent.avatarBg} font-bold text-sm flex items-center justify-center gap-2 transition-opacity hover:opacity-90`}
              title={user?.name || 'Switch Account'}
            >
              <span>{initialChar}</span>
              <span className="hidden md:inline text-xs font-semibold max-w-[100px] truncate">
                {user?.name?.split(' ')[0]}
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
};
