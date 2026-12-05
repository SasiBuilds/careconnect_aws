/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  AlertTriangle,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  UserProfile,
  UserRole,
  SupportedLanguage,
  CareLink,
  EmergencyContact,
  Medicine,
  MedicationLog,
  SOSAlert,
  CheckIn,
  FamilyPost,
  VolunteerTask,
  PersistedNotification,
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

const ACTIVE_SOS_STATUS_SET = new Set([
  'triggered',
  'delivering',
  'delivered',
  'partial_failure',
  'failed',
  'acknowledged',
]);

function mapNotificationSection(
  type: PersistedNotification['type'],
  role: UserRole
): string {
  switch (type) {
    case 'sos':
      return 'dashboard';
    case 'missed_dose':
    case 'low_stock':
      return role === 'senior' ? 'medicines' : role === 'caregiver' ? 'prescriptions' : 'dashboard';
    case 'check_in':
      return role === 'senior' ? 'health' : 'dashboard';
    case 'volunteer':
      return role === 'volunteer' ? 'open' : 'volunteer';
    case 'family':
      return 'family';
    default:
      return 'dashboard';
  }
}

export default function App() {
  const [viewMode, setViewMode] = useState<AppViewMode>('landing');
  const [preselectedRole, setPreselectedRole] = useState<UserRole>('senior');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [language, setLanguage] = useState<SupportedLanguage>('te');
  const [highContrast, setHighContrast] = useState(false);

  // Active Sidebar Tab per Module
  const [seniorSection, setSeniorSection] = useState<SeniorSectionId>('dashboard');
  const [caregiverSection, setCaregiverSection] = useState<CaregiverSectionId>('dashboard');
  const [volunteerSection, setVolunteerSection] = useState<VolunteerSectionId>('dashboard');

  // Authenticated User & Role-Scoped Domain Entities
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [careLinks, setCareLinks] = useState<CareLink[]>([]);
  const [selectedSeniorId, setSelectedSeniorId] = useState<string | null>(null);
  const [linkedSeniorProfile, setLinkedSeniorProfile] = useState<UserProfile | null>(null);
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [activeSOS, setActiveSOS] = useState<SOSAlert | null>(null);
  const [activeSOSList, setActiveSOSList] = useState<SOSAlert[]>([]);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [familyPosts, setFamilyPosts] = useState<FamilyPost[]>([]);
  const [volunteerTasks, setVolunteerTasks] = useState<VolunteerTask[]>([]);
  const [persistedNotifications, setPersistedNotifications] = useState<PersistedNotification[]>([]);

  // Modals, Loading, Error & Notification State
  const [showAIModal, setShowAIModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [initialDataLoaded, setInitialDataLoaded] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [readNotificationIds, setReadNotificationIds] = useState<Set<string>>(new Set());

  const currentUserRef = useRef<UserProfile | null>(null);
  const selectedSeniorIdRef = useRef<string | null>(null);
  const viewModeRef = useRef<AppViewMode>('landing');

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    selectedSeniorIdRef.current = selectedSeniorId;
  }, [selectedSeniorId]);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  const t = getTranslation(language);

  const clearDomainState = useCallback(() => {
    setCareLinks([]);
    setSelectedSeniorId(null);
    setLinkedSeniorProfile(null);
    setEmergencyContacts([]);
    setMedicines([]);
    setLogs([]);
    setActiveSOS(null);
    setActiveSOSList([]);
    setCheckIns([]);
    setFamilyPosts([]);
    setVolunteerTasks([]);
    setPersistedNotifications([]);
    setReadNotificationIds(new Set());
    setInitialDataLoaded(false);
    setDataError(null);
  }, []);

  const loadRoleData = useCallback(
    async (user: UserProfile, preferredSeniorId?: string | null) => {
      setDataLoading(true);
      setDataError(null);

      try {
        if (user.role === 'senior') {
          const [
            meds,
            logList,
            activeAlert,
            checkInList,
            posts,
            tasks,
            contacts,
            links,
            notifList,
          ] = await Promise.all([
            storageService.getMedicines(user.id),
            storageService.getMedicationLogs(user.id),
            storageService.getActiveSOS(user.id),
            storageService.getCheckIns(user.id),
            storageService.getFamilyPosts(user.id),
            storageService.getVolunteerTasks({ seniorId: user.id }),
            storageService.getEmergencyContacts(user.id),
            storageService.getCareLinks(),
            storageService.getNotifications(),
          ]);

          setSelectedSeniorId(user.id);
          setLinkedSeniorProfile(user);
          setMedicines(meds);
          setLogs(logList);
          setActiveSOS(activeAlert);
          setActiveSOSList([]);
          setCheckIns(checkInList);
          setFamilyPosts(posts);
          setVolunteerTasks(tasks);
          setEmergencyContacts(contacts);
          setCareLinks(links);
          setPersistedNotifications(notifList);
          return;
        }

        if (user.role === 'caregiver') {
          const [links, notifList] = await Promise.all([
            storageService.getCareLinks(),
            storageService.getNotifications(),
          ]);

          const activeLinks = links.filter((l) => l.status === 'active');
          const resolvedPreferred =
            preferredSeniorId && activeLinks.some((l) => l.seniorId === preferredSeniorId)
              ? preferredSeniorId
              : activeLinks[0]?.seniorId || null;

          setCareLinks(activeLinks);
          setSelectedSeniorId(resolvedPreferred);
          setPersistedNotifications(notifList);
          setActiveSOSList([]);

          if (!resolvedPreferred) {
            setLinkedSeniorProfile(null);
            setEmergencyContacts([]);
            setMedicines([]);
            setLogs([]);
            setActiveSOS(null);
            setCheckIns([]);
            setFamilyPosts([]);
            setVolunteerTasks([]);
            return;
          }

          const [meds, logList, activeAlert, checkInList, posts, tasks, contacts, summary] =
            await Promise.all([
              storageService.getMedicines(resolvedPreferred),
              storageService.getMedicationLogs(resolvedPreferred),
              storageService.getActiveSOS(resolvedPreferred),
              storageService.getCheckIns(resolvedPreferred),
              storageService.getFamilyPosts(resolvedPreferred),
              storageService.getVolunteerTasks({ seniorId: resolvedPreferred }),
              storageService.getEmergencyContacts(resolvedPreferred),
              storageService.getDoctorSummary(resolvedPreferred).catch(() => null),
            ]);

          const matchedLink = activeLinks.find((l) => l.seniorId === resolvedPreferred);
          const resolvedSenior: UserProfile | null =
            summary?.senior ||
            (matchedLink
              ? {
                  id: matchedLink.seniorId,
                  name: matchedLink.seniorName,
                  phone: matchedLink.seniorPhone,
                  role: 'senior',
                  language: 'te',
                  emergencyContacts: contacts,
                  createdAt: matchedLink.linkedAt,
                }
              : null);

          setLinkedSeniorProfile(resolvedSenior);
          setMedicines(meds);
          setLogs(logList);
          setActiveSOS(activeAlert);
          setCheckIns(checkInList);
          setFamilyPosts(posts);
          setVolunteerTasks(tasks);
          setEmergencyContacts(contacts);
          return;
        }

        // Volunteer role
        const canPollSos = Boolean(
          user.volunteerDetails?.isVerified && user.volunteerDetails?.isAvailable
        );
        const [tasks, alerts, notifList] = await Promise.all([
          storageService.getVolunteerTasks(),
          canPollSos ? storageService.getAllActiveSOS() : Promise.resolve([]),
          storageService.getNotifications(),
        ]);

        setCareLinks([]);
        setSelectedSeniorId(null);
        setLinkedSeniorProfile(null);
        setEmergencyContacts([]);
        setMedicines([]);
        setLogs([]);
        setActiveSOS(null);
        setCheckIns([]);
        setFamilyPosts([]);
        setVolunteerTasks(tasks);
        setActiveSOSList(alerts);
        setPersistedNotifications(notifList);
      } catch (err: any) {
        if (err?.status === 401) {
          setCurrentUser(null);
          clearDomainState();
          setViewMode('login');
          return;
        }
        setDataError(err?.message || 'Could not load your dashboard data. Please retry.');
      } finally {
        setDataLoading(false);
        setInitialDataLoaded(true);
      }
    },
    [clearDomainState]
  );

  const bootstrapSession = useCallback(async () => {
    setLoadingInitial(true);
    setInitError(null);
    try {
      const user = await storageService.getCurrentUser();
      if (user) {
        setCurrentUser(user);
        if (user.language) setLanguage(user.language);
        setViewMode('app');
        await loadRoleData(user);
      } else {
        setCurrentUser(null);
        clearDomainState();
        setViewMode('landing');
      }
    } catch (err: any) {
      setInitError(err?.message || 'Unable to connect to CareConnect server.');
    } finally {
      setLoadingInitial(false);
    }
  }, [clearDomainState, loadRoleData]);

  useEffect(() => {
    bootstrapSession();

    const unsubscribe = storageService.subscribe(() => {
      const activeUser = currentUserRef.current;
      if (activeUser && storageService.isAuthenticated() && viewModeRef.current === 'app') {
        loadRoleData(activeUser, selectedSeniorIdRef.current);
      }
    });

    return () => unsubscribe();
  }, [bootstrapSession, loadRoleData]);

  // Background polling for real-time SOS alerts, notifications, and volunteer board updates
  useEffect(() => {
    if (!currentUser || viewMode !== 'app') return;

    let isMounted = true;
    let inFlight = false;

    const interval = setInterval(async () => {
      if (inFlight || !isMounted) return;
      inFlight = true;
      try {
        if (currentUser.role === 'volunteer') {
          const canPollSos = Boolean(
            currentUser.volunteerDetails?.isVerified && currentUser.volunteerDetails?.isAvailable
          );
          const [allAlerts, tasks, notifList] = await Promise.all([
            canPollSos ? storageService.getAllActiveSOS() : Promise.resolve([]),
            storageService.getVolunteerTasks(),
            storageService.getNotifications(),
          ]);
          if (!isMounted) return;
          setActiveSOSList(allAlerts);
          setVolunteerTasks(tasks);
          setPersistedNotifications(notifList);
        } else if (currentUser.role === 'senior') {
          const [latestSOS, tasks, notifList] = await Promise.all([
            storageService.getActiveSOS(currentUser.id),
            storageService.getVolunteerTasks({ seniorId: currentUser.id }),
            storageService.getNotifications(),
          ]);
          if (!isMounted) return;
          setActiveSOS(latestSOS);
          setVolunteerTasks(tasks);
          setPersistedNotifications(notifList);
        } else if (currentUser.role === 'caregiver') {
          const targetSid = selectedSeniorIdRef.current;
          if (targetSid) {
            const [latestSOS, tasks, notifList] = await Promise.all([
              storageService.getActiveSOS(targetSid),
              storageService.getVolunteerTasks({ seniorId: targetSid }),
              storageService.getNotifications(),
            ]);
            if (!isMounted) return;
            setActiveSOS(latestSOS);
            setVolunteerTasks(tasks);
            setPersistedNotifications(notifList);
          } else {
            const notifList = await storageService.getNotifications();
            if (!isMounted) return;
            setPersistedNotifications(notifList);
          }
        }
      } catch {
        // Non-blocking background poll
      } finally {
        inFlight = false;
      }
    }, 5000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [currentUser, viewMode]);

  const handleUserAuthenticated = async (user: UserProfile) => {
    stopSpeaking();
    setInitialDataLoaded(false);
    setCurrentUser(user);
    if (user.role === 'senior') setSeniorSection('dashboard');
    else if (user.role === 'caregiver') setCaregiverSection('dashboard');
    else setVolunteerSection('dashboard');
    if (user.language) setLanguage(user.language);
    setViewMode('app');
    await loadRoleData(user);
  };

  const handleSignOut = async () => {
    stopSpeaking();
    try {
      await storageService.logout();
    } catch {
      // Clear local session state even if network request fails
    }
    setCurrentUser(null);
    clearDomainState();
    setShowAIModal(false);
    setShowAuthModal(false);
    setViewMode('landing');
  };

  const handleLanguageChange = (nextLang: SupportedLanguage) => {
    setLanguage(nextLang);
    if (currentUser && storageService.isAuthenticated()) {
      storageService
        .updateUserProfile({ language: nextLang })
        .then((updated) => setCurrentUser(updated))
        .catch(() => {
          // Keep UI language change active even if offline
        });
    }
  };

  const handleSelectSenior = (seniorId: string) => {
    setInitialDataLoaded(false);
    setSelectedSeniorId(seniorId);
    if (currentUser && currentUser.role === 'caregiver') {
      loadRoleData(currentUser, seniorId);
    }
  };

  const refreshActiveData = useCallback(() => {
    if (currentUser) {
      loadRoleData(currentUser, selectedSeniorIdRef.current);
    }
  }, [currentUser, loadRoleData]);

  const currentRole: UserRole = currentUser?.role || 'senior';

  const navItems: SidebarNavItem[] = useMemo(() => {
    if (currentRole === 'senior') {
      return [
        {
          id: 'dashboard',
          label: t.navDashboard,
          icon: <Home className="w-4 h-4" />,
        },
        {
          id: 'health',
          label: t.navHealth,
          icon: <HeartPulse className="w-4 h-4" />,
        },
        { id: 'medicines', label: t.navMeds, icon: <Pill className="w-4 h-4" /> },
        {
          id: 'volunteer',
          label: t.navVolunteerHelp,
          icon: <HandHelping className="w-4 h-4" />,
        },
        { id: 'family', label: t.navFamily, icon: <Users className="w-4 h-4" /> },
        { id: 'ai', label: t.navAI, icon: <Bot className="w-4 h-4" /> },
      ];
    }

    if (currentRole === 'caregiver') {
      return [
        { id: 'dashboard', label: t.navDashboard, icon: <Home className="w-4 h-4" /> },
        { id: 'prescriptions', label: t.navPrescriptions, icon: <Pill className="w-4 h-4" /> },
        { id: 'volunteer', label: t.navVolunteerDispatch, icon: <HandHelping className="w-4 h-4" /> },
        { id: 'family', label: t.navFamilyLinking, icon: <Users className="w-4 h-4" /> },
      ];
    }

    const openCount = volunteerTasks.filter((task) => task.status === 'open').length;
    const mineCount = volunteerTasks.filter(
      (task) =>
        currentUser &&
        task.volunteerId === currentUser.id &&
        (task.status === 'accepted' || task.status === 'in_progress')
    ).length;

    return [
      { id: 'dashboard', label: t.navOverview, icon: <Home className="w-4 h-4" /> },
      { id: 'open', label: t.navOpenRequests, icon: <ClipboardList className="w-4 h-4" />, badge: openCount },
      { id: 'mine', label: t.navMyTasks, icon: <CheckCircle2 className="w-4 h-4" />, badge: mineCount },
      { id: 'completed', label: t.navCompleted, icon: <Clock className="w-4 h-4" /> },
    ];
  }, [currentRole, t, volunteerTasks, currentUser]);

  const notifications: AppNotification[] = useMemo(() => {
    const items: AppNotification[] = [];
    const todayStr = getLocalDateString();

    // 1. Persisted backend notifications
    persistedNotifications.forEach((n) => {
      items.push({
        id: `db:${n.id}`,
        title: n.title,
        message: n.message,
        timestamp: new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        severity: n.severity,
        targetSection: mapNotificationSection(n.type, currentRole),
      });
    });

    // 2. Live SOS status banner notifications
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
    } else if (activeSOS && ACTIVE_SOS_STATUS_SET.has(activeSOS.status)) {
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
          ? `${activeSOS.caregiverAcknowledgment?.caregiverName || 'Responder'} · ETA ~${activeSOS.caregiverAcknowledgment?.etaMinutes || 10} min`
          : `${activeSOS.contactsNotified.filter((c) => c.status === 'delivered').length}/${activeSOS.contactsNotified.length} contacts confirmed`,
        timestamp: new Date(activeSOS.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        severity: 'critical',
        targetSection: 'dashboard',
      });
    }

    // 3. Medicine Due / Refill Alerts (Senior & Linked Caregiver)
    const activeSeniorName = linkedSeniorProfile?.name || 'Senior';
    if (currentRole !== 'volunteer' && (currentRole === 'senior' || selectedSeniorId)) {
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

      const latestCheckIn = checkIns[0];
      if (!latestCheckIn || latestCheckIn.localDate !== todayStr) {
        items.push({
          id: `checkin-pending-${todayStr}-${selectedSeniorId || currentUser?.id || 'self'}`,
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
              : `${activeSeniorName} has not logged today's check-in yet.`,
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
          message: `${activeSeniorName} reported feeling unwell today.`,
          timestamp: new Date(latestCheckIn.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          severity: 'critical',
          targetSection: currentRole === 'senior' ? 'health' : 'dashboard',
        });
      }
    }

    // 4. Volunteer Task Notifications
    if (currentRole === 'volunteer' && currentUser) {
      volunteerTasks
        .filter((task) => task.status === 'open')
        .forEach((task) => {
          items.push({
            id: `vol-open-${task.id}`,
            title: `Open Request · ${task.title}`,
            message: `${task.seniorName} (${task.neighborhood}) · ${task.preferredTime || 'Flexible'}`,
            timestamp: task.urgency === 'urgent' ? 'Urgent' : 'Open',
            severity: task.urgency === 'urgent' ? 'warning' : 'info',
            targetSection: 'open',
          });
        });

      volunteerTasks
        .filter(
          (task) =>
            task.volunteerId === currentUser.id &&
            (task.status === 'accepted' || task.status === 'in_progress')
        )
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
    }

    return items;
  }, [
    persistedNotifications,
    currentRole,
    activeSOS,
    activeSOSList,
    medicines,
    logs,
    checkIns,
    volunteerTasks,
    language,
    linkedSeniorProfile?.name,
    selectedSeniorId,
    currentUser,
  ]);

  const combinedReadIds = useMemo(() => {
    const next = new Set(readNotificationIds);
    persistedNotifications.forEach((n) => {
      if (n.isRead) next.add(`db:${n.id}`);
    });
    return next;
  }, [readNotificationIds, persistedNotifications]);

  const handleMarkNotificationRead = async (id: string) => {
    setReadNotificationIds((prev) => new Set(prev).add(id));
    if (id.startsWith('db:')) {
      const rawId = id.slice(3);
      setPersistedNotifications((prev) =>
        prev.map((n) => (n.id === rawId ? { ...n, isRead: true } : n))
      );
      try {
        await storageService.markNotificationRead(rawId);
      } catch {
        // Optimistic update stays active
      }
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    setReadNotificationIds(new Set(notifications.map((n) => n.id)));
    const hasUnreadPersisted = persistedNotifications.some((n) => !n.isRead);
    if (hasUnreadPersisted) {
      setPersistedNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      try {
        await storageService.markAllNotificationsRead();
      } catch {
        // Non-blocking
      }
    }
  };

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
            {t.checkingSession}
          </p>
        </div>
      </div>
    );
  }

  if (initError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Unable to reach CareConnect</h2>
          <p className="text-sm text-slate-600">{initError}</p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={bootstrapSession}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Retry Connection
            </button>
            <button
              type="button"
              onClick={() => {
                setInitError(null);
                setViewMode('landing');
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm"
            >
              View Overview
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 1: Introduction Landing Page
  if (viewMode === 'landing' || (viewMode === 'app' && !currentUser)) {
    return (
      <LandingPage
        language={language}
        onLanguageChange={handleLanguageChange}
        seniorName={currentUser?.role === 'senior' ? currentUser.name : undefined}
        onGetStarted={(role, mode) => {
          if (role) setPreselectedRole(role);
          setAuthMode(mode || 'register');
          setViewMode('login');
        }}
        onSignIn={() => {
          setAuthMode('login');
          setViewMode('login');
        }}
      />
    );
  }

  // Step 2: Split-Screen Role Registration & Sign In
  if (viewMode === 'login') {
    return (
      <LoginPage
        initialRole={preselectedRole}
        initialMode={authMode}
        defaultLanguage={language}
        onLanguageChange={handleLanguageChange}
        onBackToIntro={() => setViewMode('landing')}
        onLoginSuccess={handleUserAuthenticated}
      />
    );
  }

  // Step 3: Authenticated Role-Scoped Dashboard Workspace
  if (!currentUser) return null;

  const hasLiveSOS =
    currentRole === 'volunteer'
      ? activeSOSList.length > 0
      : Boolean(activeSOS && ACTIVE_SOS_STATUS_SET.has(activeSOS.status));

  return (
    <>
      <DashboardShell
        role={currentRole}
        user={currentUser}
        greetingName={currentUser.name}
        navItems={navItems}
        activeNavId={activeNavId}
        onSelectNav={handleSelectNav}
        language={language}
        onLanguageChange={handleLanguageChange}
        highContrast={highContrast}
        onToggleHighContrast={() => setHighContrast((v) => !v)}
        hasActiveSOS={hasLiveSOS}
        notifications={notifications}
        readNotificationIds={combinedReadIds}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onOpenAuth={() => setShowAuthModal(true)}
        onSignOut={handleSignOut}
      >
        {dataError && (
          <div
            role="alert"
            className="mb-5 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-900 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{dataError}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={refreshActiveData}
                disabled={dataLoading}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
                Retry
              </button>
              <button
                type="button"
                onClick={() => setDataError(null)}
                className="p-1.5 rounded-lg hover:bg-red-100 text-red-700"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {!initialDataLoaded ? (
          <div className="py-12 text-center" role="status" aria-live="polite">
            <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-600">{t.loadingWorkspace}</p>
          </div>
        ) : (
          <>
            {currentRole === 'senior' && (
              <SeniorModule
                senior={currentUser}
                medicines={medicines}
                logs={logs}
                activeSOS={activeSOS}
                onAlertChange={setActiveSOS}
                checkIns={checkIns}
                familyPosts={familyPosts}
                volunteerTasks={volunteerTasks}
                emergencyContacts={emergencyContacts}
                careLinks={careLinks}
                onRefreshData={refreshActiveData}
                onProfileUpdated={(updated) => setCurrentUser(updated)}
                onOpenAI={() => setShowAIModal(true)}
                language={language}
                highContrast={highContrast}
                onSelectSection={(sec) => handleSelectNav(sec)}
              />
            )}

            {currentRole === 'caregiver' && (
              <CaregiverModule
                caregiverUser={currentUser}
                careLinks={careLinks}
                senior={linkedSeniorProfile}
                selectedSeniorId={selectedSeniorId}
                onSelectSenior={handleSelectSenior}
                medicines={medicines}
                logs={logs}
                activeSOS={activeSOS}
                checkIns={checkIns}
                volunteerTasks={volunteerTasks}
                emergencyContacts={emergencyContacts}
                familyPosts={familyPosts}
                onRefreshData={refreshActiveData}
                language={language}
              />
            )}

            {currentRole === 'volunteer' && (
              <VolunteerModule
                volunteerUser={currentUser}
                tasks={volunteerTasks}
                activeSOSList={activeSOSList}
                onRefreshData={refreshActiveData}
                onUserUpdated={(updated) => setCurrentUser(updated)}
                language={language}
                activeSection={volunteerSection}
                onSelectSection={(sec) => handleSelectNav(sec)}
              />
            )}
          </>
        )}
      </DashboardShell>

      {currentRole === 'senior' && (
        <button
          type="button"
          onClick={() => setShowAIModal(true)}
          className="fixed bottom-5 right-5 z-40 min-h-[48px] px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-lg active:scale-95 transition-transform flex items-center gap-2 border border-white/30"
          title="Open CareMitra Voice Assistant"
        >
          <Bot className="w-5 h-5" />
          <span className="hidden sm:inline text-sm">{t.navAI}</span>
        </button>
      )}

      {showAIModal && currentRole === 'senior' && (
        <AIAssistantModal
          key={currentUser.id}
          seniorId={currentUser.id}
          language={language}
          onLanguageChange={handleLanguageChange}
          onClose={() => setShowAIModal(false)}
          highContrast={highContrast}
        />
      )}

      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onLoginSuccess={handleUserAuthenticated}
          language={language}
          currentUser={currentUser}
        />
      )}
    </>
  );
}
