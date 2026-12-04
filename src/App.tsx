/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Heart,
  Home,
  HeartPulse,
  Pill,
  Users,
  Bot,
  HandHelping,
  ClipboardList,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  UserProfile,
  UserRole,
  SupportedLanguage,
  Medicine,
  MedicationLog,
  SOSAlert,
  CheckIn,
  FamilyPost,
  VolunteerTask,
} from './types';
import { storageService } from './services/storageService';
import { getTranslation } from './utils/translations';
import { stopSpeaking } from './utils/speechUtils';
import { getLocalDateString, isPastScheduledTime, formatScheduleTime } from './utils/dateUtils';
import { LandingPage } from './components/LandingPage';
import { LoginPage } from './components/LoginPage';
import { DashboardShell, SidebarNavItem, AppNotification } from './components/DashboardShell';
import { AuthModal } from './components/AuthModal';
import { SeniorModule, SeniorSectionId } from './modules/senior/SeniorModule';
import { AIAssistantModal } from './modules/senior/AIAssistantModal';
import { CaregiverModule, CaregiverSectionId } from './modules/caregiver/CaregiverModule';
import { VolunteerModule, VolunteerSectionId } from './modules/volunteer/VolunteerModule';

type AppViewMode = 'landing' | 'login' | 'app';

export default function App() {
  const [viewMode, setViewMode] = useState<AppViewMode>('landing');
  const [preselectedRole, setPreselectedRole] = useState<UserRole>('senior');
  const [currentRole, setCurrentRole] = useState<UserRole>('senior');
  const [language, setLanguage] = useState<SupportedLanguage>('te');
  const [highContrast, setHighContrast] = useState(false);

  // Active Sidebar Tab per Module
  const [seniorSection, setSeniorSection] = useState<SeniorSectionId>('dashboard');
  const [caregiverSection, setCaregiverSection] = useState<CaregiverSectionId>('dashboard');
  const [volunteerSection, setVolunteerSection] = useState<VolunteerSectionId>('dashboard');

  // Core entities
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [seniorProfile, setSeniorProfile] = useState<UserProfile | null>(null);
  const [caregiverProfile, setCaregiverProfile] = useState<UserProfile | null>(null);
  const [volunteerProfile, setVolunteerProfile] = useState<UserProfile | null>(null);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [activeSOS, setActiveSOS] = useState<SOSAlert | null>(null);
  const [activeSOSList, setActiveSOSList] = useState<SOSAlert[]>([]);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [familyPosts, setFamilyPosts] = useState<FamilyPost[]>([]);
  const [volunteerTasks, setVolunteerTasks] = useState<VolunteerTask[]>([]);

  // Modals & Notifications
  const [showAIModal, setShowAIModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [readNotificationIds, setReadNotificationIds] = useState<Set<string>>(new Set());

  const t = getTranslation(language);

  const loadData = useCallback(async (sid: string) => {
    try {
      const [meds, logList, activeAlert, allAlerts, checkInList, posts, tasks] = await Promise.all([
        storageService.getMedicines(sid),
        storageService.getMedicationLogs(sid),
        storageService.getActiveSOS(sid),
        storageService.getAllActiveSOS(),
        storageService.getCheckIns(sid),
        storageService.getFamilyPosts(sid),
        storageService.getVolunteerTasks(),
      ]);

      setMedicines(meds);
      setLogs(logList);
      setActiveSOS(activeAlert);
      setActiveSOSList(allAlerts);
      setCheckIns(checkInList);
      setFamilyPosts(posts);
      setVolunteerTasks(tasks);
    } catch (e) {
      console.error('Error fetching data:', e);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      try {
        const [seniorUser, caregiverUser, volunteerUser] = await Promise.all([
          storageService.getCurrentUser('senior-001'),
          storageService.getCurrentUser('caregiver-001'),
          storageService.getCurrentUser('volunteer-001'),
        ]);
        if (seniorUser) {
          setSeniorProfile(seniorUser);
          setCurrentUser(seniorUser);
          if (seniorUser.language) setLanguage(seniorUser.language);
        }
        if (caregiverUser) setCaregiverProfile(caregiverUser);
        if (volunteerUser) setVolunteerProfile(volunteerUser);

        await loadData('senior-001');
      } catch (e) {
        console.error('Init error:', e);
      } finally {
        setLoadingInitial(false);
      }
    };
    init();

    const unsubscribe = storageService.subscribe(() => {
      loadData('senior-001');
    });

    return () => unsubscribe();
  }, [loadData]);

  useEffect(() => {
    let isMounted = true;
    let inFlight = false;

    const interval = setInterval(async () => {
      if (inFlight || !isMounted) return;
      inFlight = true;
      try {
        const [latestSOS, allAlerts, tasks] = await Promise.all([
          storageService.getActiveSOS('senior-001'),
          storageService.getAllActiveSOS(),
          storageService.getVolunteerTasks(),
        ]);
        if (!isMounted) return;
        setActiveSOS(latestSOS);
        setActiveSOSList(allAlerts);
        setVolunteerTasks(tasks);
      } catch (e) {
        console.warn('Background poll skipped due to transient network error:', e);
      } finally {
        inFlight = false;
      }
    }, 3000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  const handleRoleToggle = (role: UserRole) => {
    stopSpeaking();
    setCurrentRole(role);
    if (role === 'senior' && seniorProfile) {
      setCurrentUser(seniorProfile);
    } else if (role === 'caregiver' && caregiverProfile) {
      setCurrentUser(caregiverProfile);
    } else if (role === 'volunteer' && volunteerProfile) {
      setCurrentUser(volunteerProfile);
    }
  };

  const handleUserAuthenticated = (user: UserProfile) => {
    const targetRole = user.role || preselectedRole;
    setCurrentUser(user);
    setCurrentRole(targetRole);
    if (targetRole === 'senior') {
      setSeniorProfile(user);
      setSeniorSection('dashboard');
    } else if (targetRole === 'caregiver') {
      setCaregiverProfile(user);
      setCaregiverSection('dashboard');
    } else {
      setVolunteerProfile(user);
      setVolunteerSection('dashboard');
    }
    if (user.language) setLanguage(user.language);
    setViewMode('app');
  };

  const activeSeniorId = seniorProfile?.id || 'senior-001';
  const defaultSeniorUser: UserProfile = seniorProfile || {
    id: activeSeniorId,
    phone: '+919876543210',
    name: 'Rama Rao Garu',
    role: 'senior',
    language: 'te',
    emergencyContacts: [],
    createdAt: new Date().toISOString(),
  };

  const defaultCaregiverUser: UserProfile =
    currentUser?.role === 'caregiver'
      ? currentUser
      : caregiverProfile || {
          id: 'caregiver-001',
          phone: '+919848022338',
          name: 'Priya Rao',
          role: 'caregiver',
          language: 'en',
          emergencyContacts: [],
          createdAt: new Date().toISOString(),
        };

  const defaultVolunteerUser: UserProfile =
    currentUser?.role === 'volunteer'
      ? currentUser
      : volunteerProfile || {
          id: 'volunteer-001',
          phone: '+919848077889',
          name: 'Karthikeya Sharma',
          role: 'volunteer',
          language: 'en',
          emergencyContacts: [],
          volunteerDetails: {
            isVerified: true,
            badgeNumber: 'CC-VOL-408',
            neighborhood: 'Banjara Hills, Hyderabad',
            radiusKm: 5,
            skills: ['Pharmacy Pickup', 'Hospital Escort', 'First Aid Certified'],
            isAvailable: true,
            completedTasksCount: 14,
            hoursContributed: 28,
          },
          createdAt: new Date().toISOString(),
        };

  const navItems: SidebarNavItem[] = useMemo(() => {
    if (currentRole === 'senior') {
      return [
        { id: 'dashboard', label: language === 'te' ? 'డాష్‌బోర్డ్' : language === 'hi' ? 'डैशबोर्ड' : 'Dashboard', icon: <Home className="w-4 h-4" /> },
        { id: 'health', label: language === 'te' ? 'ఆరోగ్యం' : language === 'hi' ? 'स्वास्थ्य' : 'Health', icon: <HeartPulse className="w-4 h-4" /> },
        { id: 'medicines', label: t.navMeds, icon: <Pill className="w-4 h-4" /> },
        { id: 'volunteer', label: language === 'te' ? 'వాలంటీర్ సహాయం' : language === 'hi' ? 'स्वयंसेवक सहायता' : 'Volunteer Help', icon: <HandHelping className="w-4 h-4" /> },
        { id: 'family', label: t.navFamily, icon: <Users className="w-4 h-4" /> },
        { id: 'ai', label: t.navAI, icon: <Bot className="w-4 h-4" /> },
      ];
    }

    if (currentRole === 'caregiver') {
      return [
        { id: 'dashboard', label: 'Dashboard', icon: <Home className="w-4 h-4" /> },
        { id: 'prescriptions', label: 'Prescriptions', icon: <Pill className="w-4 h-4" /> },
        { id: 'volunteer', label: 'Volunteer Dispatch', icon: <HandHelping className="w-4 h-4" /> },
        { id: 'family', label: 'Family & Linking', icon: <Users className="w-4 h-4" /> },
      ];
    }

    const openCount = volunteerTasks.filter((task) => task.status === 'open').length;
    const mineCount = volunteerTasks.filter(
      (task) => task.volunteerId === defaultVolunteerUser.id && (task.status === 'accepted' || task.status === 'in_progress')
    ).length;

    return [
      { id: 'dashboard', label: 'Overview', icon: <Home className="w-4 h-4" /> },
      { id: 'open', label: 'Open Requests', icon: <ClipboardList className="w-4 h-4" />, badge: openCount },
      { id: 'mine', label: 'My Tasks', icon: <CheckCircle2 className="w-4 h-4" />, badge: mineCount },
      { id: 'completed', label: 'Completed', icon: <Clock className="w-4 h-4" /> },
    ];
  }, [currentRole, language, t, volunteerTasks, defaultVolunteerUser.id]);

  const notifications: AppNotification[] = useMemo(() => {
    const items: AppNotification[] = [];
    const todayStr = getLocalDateString();

    // 1. SOS Notifications
    if (currentRole === 'volunteer') {
      activeSOSList.forEach((alert) => {
        items.push({
          id: `sos-${alert.id}-${alert.status}`,
          title:
            alert.status === 'acknowledged'
              ? `SOS Acknowledged · ${alert.seniorName}`
              : `Emergency SOS Nearby · ${alert.seniorName}`,
          message:
            alert.status === 'acknowledged'
              ? `${alert.caregiverAcknowledgment?.caregiverName || 'Responder'} is heading over.`
              : `${alert.location.address || 'Nearby'} — backup responder needed.`,
          timestamp: new Date(alert.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          severity: 'critical',
          targetSection: 'dashboard',
        });
      });
    } else if (activeSOS && ['triggered', 'delivering', 'delivered', 'acknowledged'].includes(activeSOS.status)) {
      const isAck = activeSOS.status === 'acknowledged';
      items.push({
        id: `sos-${activeSOS.id}-${activeSOS.status}`,
        title: isAck
          ? language === 'te'
            ? 'సహాయం వస్తోంది!'
            : language === 'hi'
            ? 'सहायता आ रही है!'
            : 'Emergency Help Acknowledged'
          : language === 'te'
          ? 'అత్యవసర SOS క్రియాశీలకంగా ఉంది'
          : language === 'hi'
          ? 'आपातकालीन SOS सक्रिय है'
          : 'Active Emergency SOS',
        message: isAck
          ? `${activeSOS.caregiverAcknowledgment?.caregiverName || 'Family'} · ETA ~${activeSOS.caregiverAcknowledgment?.etaMinutes || 10} min`
          : `${activeSOS.contactsNotified.filter((c) => c.status === 'delivered').length}/${activeSOS.contactsNotified.length} contacts notified`,
        timestamp: new Date(activeSOS.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        severity: 'critical',
        targetSection: 'dashboard',
      });
    }

    // 2. Medicine Due / Refill Alerts (Senior & Caregiver)
    if (currentRole !== 'volunteer') {
      const todayLogs = logs.filter((l) => l.localDate === todayStr);
      medicines.forEach((med) => {
        if (!med.isActive) return;
        med.scheduleTimes.forEach((time) => {
          const logged = todayLogs.some((l) => l.medicineId === med.id && l.scheduledTime === time);
          if (!logged && isPastScheduledTime(time, 30)) {
            items.push({
              id: `med-due-${med.id}-${time}`,
              title:
                language === 'te'
                  ? `మందు సమయం దాటింది: ${med.name}`
                  : language === 'hi'
                  ? `दवा का समय: ${med.name}`
                  : `Medication Pending: ${med.name}`,
              message:
                language === 'te'
                  ? `${formatScheduleTime(time)} డోస్ (${med.dosage}) ఇంకా వేసుకోలేదు.`
                  : language === 'hi'
                  ? `${formatScheduleTime(time)} की खुराक (${med.dosage}) अभी बाकी है।`
                  : `${formatScheduleTime(time)} dose (${med.dosage}) is still unlogged today.`,
              timestamp: formatScheduleTime(time),
              severity: 'warning',
              targetSection: currentRole === 'senior' ? 'medicines' : 'prescriptions',
            });
          }
        });

        if (med.inventoryRemaining <= med.refillThreshold) {
          items.push({
            id: `med-refill-${med.id}-${med.inventoryRemaining}`,
            title:
              language === 'te'
                ? `మందు రీఫిల్ అవసరం: ${med.name}`
                : language === 'hi'
                ? `दवा रिफिल आवश्यक: ${med.name}`
                : `Refill Needed: ${med.name}`,
            message: `${med.inventoryRemaining} tablets remaining in pack.`,
            timestamp: 'Inventory',
            severity: 'warning',
            targetSection: currentRole === 'senior' ? 'medicines' : 'prescriptions',
          });
        }
      });

      // 3. Wellness Check-in notification
      const latestCheckIn = checkIns[0];
      if (!latestCheckIn || latestCheckIn.localDate !== todayStr) {
        items.push({
          id: `checkin-pending-${todayStr}`,
          title:
            language === 'te'
              ? 'ఈరోజు క్షేమ సమాచారం'
              : language === 'hi'
              ? 'दैनिक हालचाल बाकी'
              : 'Daily Wellness Check-in',
          message:
            currentRole === 'senior'
              ? language === 'te'
                ? 'మీ కుటుంబం కోసం ఈరోజు మీ ఆరోగ్య స్థితిని ఒక్క ట్యాప్‌తో తెలియజేయండి.'
                : language === 'hi'
                ? 'अपने परिवार को बताने के लिए आज की तबीयत दर्ज करें।'
                : 'Tap once to let your family know how you are feeling today.'
              : `${defaultSeniorUser.name} has not logged today's check-in yet.`,
          timestamp: 'Today',
          severity: 'info',
          targetSection: currentRole === 'senior' ? 'health' : 'dashboard',
        });
      } else if (latestCheckIn.status === 'unwell') {
        items.push({
          id: `checkin-unwell-${latestCheckIn.id}`,
          title:
            language === 'te'
              ? 'ఆరోగ్య హెచ్చరిక: నీరసంగా ఉన్నారు'
              : language === 'hi'
              ? 'स्वास्थ्य अलर्ट: तबीयत ठीक नहीं'
              : 'Wellness Alert: Feeling Unwell',
          message: `${defaultSeniorUser.name} reported feeling unwell today.`,
          timestamp: new Date(latestCheckIn.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          severity: 'critical',
          targetSection: currentRole === 'senior' ? 'health' : 'dashboard',
        });
      }
    }

    // 4. Volunteer Task Notifications
    if (currentRole === 'volunteer') {
      volunteerTasks
        .filter((task) => task.status === 'open')
        .forEach((task) => {
          items.push({
            id: `vol-open-${task.id}`,
            title: `Open Request · ${task.title}`,
            message: `${task.seniorName} (${task.neighborhood}) · ${task.preferredTime}`,
            timestamp: task.urgency === 'urgent' ? 'Urgent' : 'Open',
            severity: task.urgency === 'urgent' ? 'warning' : 'info',
            targetSection: 'open',
          });
        });

      volunteerTasks
        .filter((task) => task.volunteerId === defaultVolunteerUser.id && (task.status === 'accepted' || task.status === 'in_progress'))
        .forEach((task) => {
          items.push({
            id: `vol-mine-${task.id}-${task.status}`,
            title: `Active Task · ${task.title}`,
            message: `${task.seniorName} is waiting (${task.status.replace('_', ' ')}).`,
            timestamp: task.preferredTime || 'Today',
            severity: 'success',
            targetSection: 'mine',
          });
        });
    } else {
      volunteerTasks
        .filter((task) => task.seniorId === activeSeniorId && (task.status === 'accepted' || task.status === 'in_progress'))
        .forEach((task) => {
          items.push({
            id: `vol-update-${task.id}-${task.status}`,
            title:
              language === 'te'
                ? `వాలంటీర్ సహాయం: ${task.title}`
                : language === 'hi'
                ? `स्वयंसेवक अपडेट: ${task.title}`
                : `Volunteer Update: ${task.title}`,
            message: `${task.volunteerName || 'Verified Volunteer'} (${task.status === 'in_progress' ? 'On the way' : 'Accepted'})`,
            timestamp: task.preferredTime || 'Today',
            severity: 'success',
            targetSection: 'volunteer',
          });
        });
    }

    // 5. Latest Family Post for Senior
    if (currentRole === 'senior' && familyPosts[0]) {
      items.push({
        id: `family-post-${familyPosts[0].id}`,
        title:
          language === 'te'
            ? `${familyPosts[0].authorName} నుండి సందేశం`
            : language === 'hi'
            ? `${familyPosts[0].authorName} का संदेश`
            : `Message from ${familyPosts[0].authorName}`,
        message: familyPosts[0].message.slice(0, 90),
        timestamp: new Date(familyPosts[0].createdAt).toLocaleDateString(),
        severity: 'info',
        targetSection: 'family',
      });
    }

    return items;
  }, [
    currentRole,
    activeSOS,
    activeSOSList,
    medicines,
    logs,
    checkIns,
    volunteerTasks,
    familyPosts,
    language,
    defaultSeniorUser.name,
    defaultVolunteerUser.id,
    activeSeniorId,
  ]);

  const activeNavId =
    currentRole === 'senior'
      ? seniorSection
      : currentRole === 'caregiver'
      ? caregiverSection
      : volunteerSection;

  const scrollToElement = (elementId: string) => {
    setTimeout(() => {
      const el = document.getElementById(elementId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 30);
  };

  const handleSelectNav = (id: string) => {
    if (currentRole === 'senior') {
      const next = id as SeniorSectionId;
      setSeniorSection(next);
      if (next === 'ai') {
        setShowAIModal(true);
      } else {
        scrollToElement(`senior-${next}`);
      }
    } else if (currentRole === 'caregiver') {
      const next = id as CaregiverSectionId;
      setCaregiverSection(next);
      scrollToElement(`caregiver-${next}`);
    } else {
      const next = id as VolunteerSectionId;
      setVolunteerSection(next);
      scrollToElement(next === 'dashboard' ? 'volunteer-dashboard' : 'volunteer-board');
    }
  };

  if (loadingInitial) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center">
          <div className="w-16 h-16 rounded-3xl bg-blue-600 text-white flex items-center justify-center mx-auto mb-4">
            <Heart className="w-8 h-8 fill-current" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">CareConnect</h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Loading Senior, Family &amp; Volunteer portals...
          </p>
        </div>
      </div>
    );
  }

  // Step 1: Introduction Landing Page
  if (viewMode === 'landing') {
    return (
      <LandingPage
        language={language}
        onLanguageChange={setLanguage}
        seniorName={defaultSeniorUser.name}
        onGetStarted={(role) => {
          if (role) setPreselectedRole(role);
          setViewMode('login');
        }}
        onSignIn={() => setViewMode('login')}
      />
    );
  }

  // Step 2: Split-Screen Role Selection & Sign In
  if (viewMode === 'login') {
    return (
      <LoginPage
        initialRole={preselectedRole}
        onBackToIntro={() => setViewMode('landing')}
        onLoginSuccess={handleUserAuthenticated}
      />
    );
  }

  // Step 3: Dedicated Sidebar Dashboard Workspace
  const activeGreetingName =
    currentRole === 'senior'
      ? defaultSeniorUser.name
      : currentRole === 'caregiver'
      ? defaultCaregiverUser.name
      : defaultVolunteerUser.name;

  const hasLiveSOS =
    currentRole === 'volunteer'
      ? activeSOSList.length > 0
      : Boolean(activeSOS && ['triggered', 'delivering', 'delivered', 'acknowledged'].includes(activeSOS.status));

  return (
    <>
      <DashboardShell
        role={currentRole}
        user={
          currentRole === 'senior'
            ? defaultSeniorUser
            : currentRole === 'caregiver'
            ? defaultCaregiverUser
            : defaultVolunteerUser
        }
        greetingName={activeGreetingName}
        navItems={navItems}
        activeNavId={activeNavId}
        onSelectNav={handleSelectNav}
        onRoleSwitch={handleRoleToggle}
        language={language}
        onLanguageChange={setLanguage}
        highContrast={highContrast}
        onToggleHighContrast={() => setHighContrast(!highContrast)}
        hasActiveSOS={hasLiveSOS}
        notifications={notifications}
        readNotificationIds={readNotificationIds}
        onMarkNotificationRead={(id) => {
          setReadNotificationIds((prev) => new Set(prev).add(id));
        }}
        onMarkAllNotificationsRead={() => {
          setReadNotificationIds(new Set(notifications.map((n) => n.id)));
        }}
        onOpenAuth={() => setShowAuthModal(true)}
        onSignOut={() => {
          stopSpeaking();
          storageService.logout();
          setViewMode('landing');
        }}
      >
        {currentRole === 'senior' && (
          <SeniorModule
            senior={defaultSeniorUser}
            medicines={medicines}
            logs={logs}
            activeSOS={activeSOS}
            onAlertChange={setActiveSOS}
            checkIns={checkIns}
            familyPosts={familyPosts}
            volunteerTasks={volunteerTasks.filter((task) => task.seniorId === activeSeniorId)}
            onRefreshData={() => loadData(activeSeniorId)}
            onOpenAI={() => setShowAIModal(true)}
            language={language}
            highContrast={highContrast}
            onSelectSection={(sec) => handleSelectNav(sec)}
          />
        )}

        {currentRole === 'caregiver' && (
          <CaregiverModule
            caregiverUser={defaultCaregiverUser}
            senior={defaultSeniorUser}
            medicines={medicines}
            logs={logs}
            activeSOS={activeSOS}
            checkIns={checkIns}
            volunteerTasks={volunteerTasks.filter((task) => task.seniorId === activeSeniorId)}
            onRefreshData={() => loadData(activeSeniorId)}
            language={language}
          />
        )}

        {currentRole === 'volunteer' && (
          <VolunteerModule
            volunteerUser={defaultVolunteerUser}
            tasks={volunteerTasks}
            activeSOSList={activeSOSList}
            onRefreshData={() => loadData(activeSeniorId)}
            onUserUpdated={(updated) => {
              setVolunteerProfile(updated);
              if (currentUser?.id === updated.id) setCurrentUser(updated);
            }}
            language={language}
            activeSection={volunteerSection}
            onSelectSection={(sec) => handleSelectNav(sec)}
          />
        )}
      </DashboardShell>

      {currentRole === 'senior' && (
        <button
          onClick={() => setShowAIModal(true)}
          className="fixed bottom-5 right-5 z-40 min-h-[48px] px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-lg active:scale-95 transition-transform flex items-center gap-2 border border-white/30"
          title="Open CareMitra Voice Assistant"
        >
          <Bot className="w-5 h-5" />
          <span className="hidden sm:inline text-sm">{t.navAI}</span>
        </button>
      )}

      {showAIModal && (
        <AIAssistantModal
          seniorId={activeSeniorId}
          language={language}
          onLanguageChange={setLanguage}
          onClose={() => setShowAIModal(false)}
          highContrast={highContrast}
        />
      )}

      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onLoginSuccess={handleUserAuthenticated}
          language={language}
        />
      )}
    </>
  );
}
