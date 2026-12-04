import React from 'react';
import { User } from 'lucide-react';
import { SupportedLanguage, UserProfile, UserRole } from '../types';
import { getTranslation } from '../utils/translations';

interface HeaderProps {
  currentRole: UserRole;
  onRoleToggle: (role: UserRole) => void;
  language: SupportedLanguage;
  highContrast: boolean;
  user: UserProfile | null;
  onOpenAuth: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentRole,
  onRoleToggle,
  language,
  highContrast,
  user,
  onOpenAuth,
}) => {
  const t = getTranslation(language);

  const modules: { id: UserRole; label: string }[] = [
    { id: 'senior', label: t.seniorMode },
    { id: 'caregiver', label: t.caregiverMode },
    { id: 'volunteer', label: t.volunteerMode },
  ];

  return (
    <header
      className={`sticky top-0 z-40 border-b transition-colors ${
        highContrast
          ? 'bg-black text-yellow-300 border-yellow-400'
          : 'bg-white/95 backdrop-blur-md text-slate-900 border-slate-200'
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Title */}
        <span className="text-xl font-bold tracking-tight whitespace-nowrap shrink-0">
          {t.appTitle}
        </span>

        {/* Zone 2: Dedicated Module Switcher */}
        <nav
          aria-label="CareConnect Modules"
          className={`flex items-center gap-1 p-1 rounded-xl border ${
            highContrast
              ? 'bg-slate-900 border-yellow-400'
              : 'bg-slate-100 border-slate-200'
          }`}
        >
          {modules.map((mod) => {
            const isActive = currentRole === mod.id;
            return (
              <button
                key={mod.id}
                onClick={() => onRoleToggle(mod.id)}
                className={`min-h-[38px] px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? highContrast
                      ? 'bg-yellow-400 text-black'
                      : mod.id === 'senior'
                      ? 'bg-emerald-600 text-white'
                      : mod.id === 'caregiver'
                      ? 'bg-blue-600 text-white'
                      : 'bg-teal-600 text-white'
                    : highContrast
                    ? 'text-yellow-200 hover:text-yellow-100'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mod.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Account Action */}
        <button
          onClick={onOpenAuth}
          className={`min-h-[40px] flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
            highContrast
              ? 'bg-slate-900 border-yellow-400 text-yellow-300'
              : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
          }`}
        >
          <User className="w-4 h-4 shrink-0" />
          <span className="max-w-[110px] truncate">{user?.name || 'Sign In'}</span>
        </button>
      </div>
    </header>
  );
};
