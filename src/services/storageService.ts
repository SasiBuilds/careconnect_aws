import {
  UserProfile,
  UserRole,
  SupportedLanguage,
  CareLink,
  InviteCode,
  Medicine,
  MedicationLog,
  SOSAlert,
  SOSTriggerResult,
  EmergencyContact,
  CheckIn,
  FamilyPost,
  VolunteerTask,
  VolunteerTaskCategory,
  VolunteerTaskStatus,
  VolunteerTaskUrgency,
  DoctorSummaryReport,
  PersistedNotification,
} from '../types';
import { getLocalDateString } from '../utils/dateUtils';

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const CSRF_COOKIE_NAME = 'careconnect_csrf';
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function getApiBaseUrl(): string {
  try {
    const raw = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_API_BASE_URL;
    if (typeof raw === 'string' && raw.trim()) {
      return raw.trim().replace(/\/+$/, '');
    }
  } catch {
    // Non-Vite test runners keep same-origin / relative URLs
  }
  return '';
}

function buildApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = getApiBaseUrl();
  return base ? `${base}${path}` : path;
}

function readCookieFromDocument(name: string): string | null {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const pairs = document.cookie.split(';');
  for (const part of pairs) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

export class StorageService {
  private csrfToken: string | null = null;
  private currentUser: UserProfile | null = null;
  private listeners: Set<() => void> = new Set();

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  public isAuthenticated(): boolean {
    return this.currentUser !== null;
  }

  public getCachedCurrentUser(): UserProfile | null {
    return this.currentUser;
  }

  public async ensureCsrfToken(forceRefresh = false): Promise<string> {
    if (!forceRefresh) {
      if (this.csrfToken) return this.csrfToken;
      const fromCookie = readCookieFromDocument(CSRF_COOKIE_NAME);
      if (fromCookie && fromCookie.length >= 24) {
        this.csrfToken = fromCookie;
        return fromCookie;
      }
    }

    const res = await fetch(buildApiUrl('/api/auth/csrf'), {
      method: 'GET',
      credentials: 'include',
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.csrfToken) {
      throw new ApiError(
        data?.error || 'Could not initialize security token.',
        res.status || 500,
        data?.code
      );
    }
    this.csrfToken = data.csrfToken;
    return data.csrfToken;
  }

  private async request<T>(
    path: string,
    options: {
      method?: string;
      body?: unknown;
      skipCsrfRetry?: boolean;
      timeoutMs?: number;
      signal?: AbortSignal;
    } = {}
  ): Promise<T> {
    const method = (options.method || 'GET').toUpperCase();
    const isMutating = MUTATING_METHODS.has(method);

    const headers: Record<string, string> = {};
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (isMutating) {
      const token = await this.ensureCsrfToken();
      headers['X-CSRF-Token'] = token;
    }

    const controller =
      typeof AbortController !== 'undefined' && (options.timeoutMs || options.signal)
        ? new AbortController()
        : null;
    let timedOut = false;
    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
    let removeAbortListener: (() => void) | undefined;

    if (controller) {
      if (options.signal) {
        if (options.signal.aborted) {
          controller.abort();
        } else {
          const onExternalAbort = () => controller.abort();
          options.signal.addEventListener('abort', onExternalAbort, { once: true });
          removeAbortListener = () => options.signal?.removeEventListener('abort', onExternalAbort);
        }
      }
      if (options.timeoutMs && options.timeoutMs > 0) {
        timeoutTimer = setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, options.timeoutMs);
      }
    }

    let res: Response;
    try {
      res = await fetch(buildApiUrl(path), {
        method,
        headers,
        credentials: 'include',
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller?.signal,
      });
    } catch (err: any) {
      if (timedOut) {
        throw new ApiError('Request timed out. Please try again.', 504, 'TIMEOUT');
      }
      if (err?.name === 'AbortError') {
        throw new ApiError('Request cancelled.', 499, 'ABORTED');
      }
      throw err;
    } finally {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (removeAbortListener) removeAbortListener();
    }

    const data = await res.json().catch(() => null);

    if (
      res.status === 403 &&
      isMutating &&
      !options.skipCsrfRetry &&
      (data?.code === 'CSRF_INVALID' || data?.code === 'CSRF_MISSING')
    ) {
      await this.ensureCsrfToken(true);
      return this.request<T>(path, { ...options, skipCsrfRetry: true });
    }

    if (!res.ok) {
      if (res.status === 401) {
        this.currentUser = null;
      }
      throw new ApiError(
        data?.error || `Request failed (${res.status})`,
        res.status,
        data?.code,
        data?.details
      );
    }

    return data as T;
  }

  // ==========================================
  // 1. AUTHENTICATION & USER PROFILE
  // ==========================================
  async register(input: {
    name: string;
    role: UserRole;
    email?: string;
    phone?: string;
    password: string;
    language?: SupportedLanguage;
    neighborhood?: string;
  }): Promise<UserProfile> {
    const data = await this.request<{ success: boolean; user: UserProfile; csrfToken?: string }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: input,
      }
    );
    if (data.csrfToken) {
      this.csrfToken = data.csrfToken;
    }
    this.currentUser = data.user;
    this.notify();
    return data.user;
  }

  async login(identifier: string, password: string): Promise<UserProfile> {
    const data = await this.request<{ success: boolean; user: UserProfile; csrfToken?: string }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: { identifier, password },
      }
    );
    if (data.csrfToken) {
      this.csrfToken = data.csrfToken;
    }
    this.currentUser = data.user;
    this.notify();
    return data.user;
  }

  async logout(): Promise<void> {
    try {
      await this.request<{ success: boolean }>('/api/auth/logout', {
        method: 'POST',
        body: {},
      });
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        throw err;
      }
    } finally {
      this.currentUser = null;
      this.csrfToken = null;
      this.notify();
    }
  }

  async getCurrentUser(): Promise<UserProfile | null> {
    try {
      const data = await this.request<{ user: UserProfile }>('/api/auth/me');
      this.currentUser = data.user;
      return data.user;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        this.currentUser = null;
        return null;
      }
      throw err;
    }
  }

  async updateUserProfile(updates: {
    name?: string;
    language?: SupportedLanguage;
    bloodGroup?: string | null;
    chronicConditions?: string[];
    allergies?: string[];
    doctorInfo?: UserProfile['doctorInfo'] | null;
  }): Promise<UserProfile> {
    const data = await this.request<{ success: boolean; user: UserProfile }>('/api/users/profile', {
      method: 'PATCH',
      body: updates,
    });
    this.currentUser = data.user;
    this.notify();
    return data.user;
  }

  // ==========================================
  // 2. EMERGENCY CONTACTS & CARE LINKS
  // ==========================================
  async getEmergencyContacts(seniorId?: string): Promise<EmergencyContact[]> {
    const qs = seniorId ? `?seniorId=${encodeURIComponent(seniorId)}` : '';
    const data = await this.request<{ contacts: EmergencyContact[] }>(`/api/emergency-contacts${qs}`);
    return data.contacts || [];
  }

  async addEmergencyContact(contact: {
    seniorId?: string;
    name: string;
    relationship: string;
    phone: string;
    email?: string;
    isPrimary?: boolean;
    notifyViaSms?: boolean;
    notifyViaEmail?: boolean;
    notifyViaCall?: boolean;
  }): Promise<EmergencyContact> {
    const data = await this.request<{ success: boolean; contact: EmergencyContact }>(
      '/api/emergency-contacts',
      {
        method: 'POST',
        body: contact,
      }
    );
    this.notify();
    return data.contact;
  }

  async deleteEmergencyContact(contactId: string, seniorId?: string): Promise<void> {
    const qs = seniorId ? `?seniorId=${encodeURIComponent(seniorId)}` : '';
    await this.request<{ success: boolean }>(
      `/api/emergency-contacts/${encodeURIComponent(contactId)}${qs}`,
      { method: 'DELETE' }
    );
    this.notify();
  }

  async generateInviteCode(): Promise<InviteCode> {
    const data = await this.request<{ success: boolean; invite: InviteCode }>(
      '/api/care-links/generate-code',
      {
        method: 'POST',
        body: {},
      }
    );
    return data.invite;
  }

  async redeemInviteCode(code: string, relationship?: string): Promise<CareLink> {
    const data = await this.request<{ success: boolean; careLink: CareLink }>(
      '/api/care-links/redeem-code',
      {
        method: 'POST',
        body: { code, ...(relationship ? { relationship } : {}) },
      }
    );
    this.notify();
    return data.careLink;
  }

  async getCareLinks(): Promise<CareLink[]> {
    const data = await this.request<{ links: CareLink[] }>('/api/care-links');
    return data.links || [];
  }

  async revokeCareLink(linkId: string): Promise<void> {
    await this.request<{ success: boolean }>(`/api/care-links/${encodeURIComponent(linkId)}`, {
      method: 'DELETE',
    });
    this.notify();
  }

  // ==========================================
  // 3. MEDICINES & ADHERENCE LOGS
  // ==========================================
  async getMedicines(seniorId?: string): Promise<Medicine[]> {
    const qs = seniorId ? `?seniorId=${encodeURIComponent(seniorId)}` : '';
    const data = await this.request<{ medicines: Medicine[] }>(`/api/medicines${qs}`);
    return data.medicines || [];
  }

  async addMedicine(medicine: {
    seniorId?: string;
    name: string;
    dosage: string;
    scheduleTimes: string[];
    mealTiming: Medicine['mealTiming'];
    instructions?: string;
    purpose?: string;
    color?: string;
    shape?: Medicine['shape'];
    inventoryRemaining: number;
    refillThreshold: number;
  }): Promise<Medicine> {
    const data = await this.request<{ success: boolean; medicine: Medicine }>('/api/medicines', {
      method: 'POST',
      body: medicine,
    });
    this.notify();
    return data.medicine;
  }

  async updateMedicine(id: string, updates: Partial<Medicine>): Promise<Medicine> {
    const data = await this.request<{ success: boolean; medicine: Medicine }>(
      `/api/medicines/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: updates,
      }
    );
    this.notify();
    return data.medicine;
  }

  async deleteMedicine(id: string): Promise<void> {
    await this.request<{ success: boolean }>(`/api/medicines/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    this.notify();
  }

  async getMedicationLogs(seniorId?: string, localDate?: string): Promise<MedicationLog[]> {
    const params = new URLSearchParams();
    if (seniorId) params.set('seniorId', seniorId);
    if (localDate) params.set('date', localDate);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const data = await this.request<{ logs: MedicationLog[] }>(`/api/medicines/logs${qs}`);
    return data.logs || [];
  }

  async logMedication(log: {
    seniorId?: string;
    medicineId: string;
    scheduledTime: string;
    localDate?: string;
    status: 'taken' | 'skipped' | 'delayed' | 'missed';
    notes?: string;
  }): Promise<MedicationLog> {
    const data = await this.request<{ success: boolean; log: MedicationLog }>('/api/medicines/log', {
      method: 'POST',
      body: {
        ...log,
        localDate: log.localDate || getLocalDateString(),
      },
    });
    this.notify();
    return data.log;
  }

  // ==========================================
  // 4. SOS EMERGENCY SYSTEM
  // ==========================================
  async triggerSOS(input: {
    seniorId?: string;
    location: { lat: number; lng: number; accuracy?: number; address?: string };
    batteryLevel?: number;
  }): Promise<SOSTriggerResult> {
    const data = await this.request<{
      success: boolean;
      alert: SOSAlert;
      anyDelivered: boolean;
      deduplicated?: boolean;
      manualFallback?: SOSTriggerResult['manualFallback'];
    }>('/api/sos/trigger', {
      method: 'POST',
      body: input,
    });
    this.notify();
    return {
      alert: data.alert,
      anyDelivered: data.anyDelivered,
      deduplicated: data.deduplicated,
      manualFallback: data.manualFallback,
    };
  }

  async getActiveSOS(seniorId?: string): Promise<SOSAlert | null> {
    const qs = seniorId ? `?seniorId=${encodeURIComponent(seniorId)}` : '';
    const data = await this.request<{ activeAlert: SOSAlert | null }>(`/api/sos/active${qs}`);
    return data.activeAlert || null;
  }

  async getSOSHistory(seniorId?: string): Promise<SOSAlert[]> {
    const qs = seniorId ? `?seniorId=${encodeURIComponent(seniorId)}` : '';
    const data = await this.request<{ alerts: SOSAlert[] }>(`/api/sos/history${qs}`);
    return data.alerts || [];
  }

  async getAllActiveSOS(): Promise<SOSAlert[]> {
    const data = await this.request<{ alerts: SOSAlert[] }>('/api/volunteer/sos-alerts');
    return data.alerts || [];
  }

  async acknowledgeSOS(
    alertId: string,
    etaMinutes?: number,
    message?: string
  ): Promise<SOSAlert> {
    const data = await this.request<{ success: boolean; alert: SOSAlert }>('/api/sos/acknowledge', {
      method: 'POST',
      body: {
        alertId,
        ...(etaMinutes !== undefined ? { etaMinutes } : {}),
        ...(message ? { message } : {}),
      },
    });
    this.notify();
    return data.alert;
  }

  async cancelSOS(alertId: string, reason?: string): Promise<SOSAlert> {
    const data = await this.request<{ success: boolean; alert: SOSAlert }>('/api/sos/cancel', {
      method: 'POST',
      body: { alertId, ...(reason ? { reason } : {}) },
    });
    this.notify();
    return data.alert;
  }

  async pingLocation(alertId: string, lat: number, lng: number, batteryLevel?: number): Promise<void> {
    try {
      await this.request('/api/sos/ping-location', {
        method: 'POST',
        body: { alertId, lat, lng, batteryLevel },
      });
    } catch {
      // Non-blocking periodic background ping
    }
  }

  // ==========================================
  // 5. CHECK-INS & FAMILY FEED
  // ==========================================
  async getCheckIns(seniorId?: string): Promise<CheckIn[]> {
    const qs = seniorId ? `?seniorId=${encodeURIComponent(seniorId)}` : '';
    const data = await this.request<{ checkIns: CheckIn[] }>(`/api/check-ins${qs}`);
    return data.checkIns || [];
  }

  async recordCheckIn(
    seniorId: string | undefined,
    status: 'great' | 'okay' | 'unwell',
    note?: string,
    symptoms?: string[]
  ): Promise<CheckIn> {
    const data = await this.request<{ success: boolean; checkIn: CheckIn }>('/api/check-ins', {
      method: 'POST',
      body: {
        ...(seniorId ? { seniorId } : {}),
        status,
        ...(note ? { note } : {}),
        ...(symptoms ? { symptoms } : {}),
        localDate: getLocalDateString(),
      },
    });
    this.notify();
    return data.checkIn;
  }

  async getFamilyPosts(seniorId?: string): Promise<FamilyPost[]> {
    const qs = seniorId ? `?seniorId=${encodeURIComponent(seniorId)}` : '';
    const data = await this.request<{ posts: FamilyPost[] }>(`/api/family-feed${qs}`);
    return data.posts || [];
  }

  async addFamilyPost(post: {
    seniorId?: string;
    message: string;
    imageUrl?: string;
  }): Promise<FamilyPost> {
    const payload = {
      ...(post.seniorId ? { seniorId: post.seniorId } : {}),
      message: post.message,
      ...(post.imageUrl ? { imageUrl: post.imageUrl } : {}),
    };
    const data = await this.request<{ success: boolean; post: FamilyPost }>('/api/family-feed', {
      method: 'POST',
      body: payload,
    });
    this.notify();
    return data.post;
  }

  async reactToFamilyPost(postId: string, emoji: string = '❤️'): Promise<FamilyPost> {
    const data = await this.request<{ success: boolean; post: FamilyPost }>(
      `/api/family-feed/${encodeURIComponent(postId)}/react`,
      {
        method: 'POST',
        body: { emoji },
      }
    );
    this.notify();
    return data.post;
  }

  // ==========================================
  // 6. VOLUNTEER TASKS & AVAILABILITY
  // ==========================================
  async getVolunteerTasks(params?: {
    seniorId?: string;
    volunteerId?: string;
    status?: VolunteerTaskStatus;
  }): Promise<VolunteerTask[]> {
    const search = new URLSearchParams();
    if (params?.seniorId) search.set('seniorId', params.seniorId);
    if (params?.volunteerId) search.set('volunteerId', params.volunteerId);
    if (params?.status) search.set('status', params.status);
    const qs = search.toString() ? `?${search.toString()}` : '';
    const data = await this.request<{ tasks: VolunteerTask[] }>(`/api/volunteer/tasks${qs}`);
    return data.tasks || [];
  }

  async createVolunteerTask(taskData: {
    seniorId?: string;
    category: VolunteerTaskCategory;
    title: string;
    description: string;
    urgency: VolunteerTaskUrgency;
    preferredTime?: string;
    neighborhood?: string;
  }): Promise<VolunteerTask> {
    const data = await this.request<{ success: boolean; task: VolunteerTask }>(
      '/api/volunteer/tasks',
      {
        method: 'POST',
        body: taskData,
      }
    );
    this.notify();
    return data.task;
  }

  async acceptVolunteerTask(taskId: string): Promise<VolunteerTask> {
    const data = await this.request<{ success: boolean; task: VolunteerTask }>(
      `/api/volunteer/tasks/${encodeURIComponent(taskId)}/accept`,
      {
        method: 'POST',
        body: {},
      }
    );
    this.notify();
    return data.task;
  }

  async updateVolunteerTaskStatus(
    taskId: string,
    status: 'in_progress' | 'completed' | 'cancelled',
    completionNotes?: string
  ): Promise<VolunteerTask> {
    const data = await this.request<{ success: boolean; task: VolunteerTask }>(
      `/api/volunteer/tasks/${encodeURIComponent(taskId)}/status`,
      {
        method: 'POST',
        body: {
          status,
          ...(completionNotes ? { completionNotes } : {}),
        },
      }
    );
    this.notify();
    return data.task;
  }

  async updateVolunteerAvailability(updates: {
    isAvailable?: boolean;
    radiusKm?: number;
    neighborhood?: string;
    baseLat?: number;
    baseLng?: number;
  }): Promise<UserProfile> {
    const data = await this.request<{ success: boolean; user: UserProfile }>(
      '/api/volunteer/availability',
      {
        method: 'POST',
        body: updates,
      }
    );
    this.currentUser = data.user;
    this.notify();
    return data.user;
  }

  // ==========================================
  // 7. DOCTOR SUMMARY, NOTIFICATIONS & AI
  // ==========================================
  async getDoctorSummary(seniorId?: string): Promise<DoctorSummaryReport> {
    const qs = seniorId ? `?seniorId=${encodeURIComponent(seniorId)}` : '';
    const data = await this.request<{ summary: DoctorSummaryReport }>(`/api/doctor-summary${qs}`);
    return data.summary;
  }

  async getNotifications(): Promise<PersistedNotification[]> {
    const data = await this.request<{ notifications: PersistedNotification[] }>('/api/notifications');
    return data.notifications || [];
  }

  async markNotificationRead(id: string): Promise<void> {
    await this.request<{ success: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
      body: {},
    });
  }

  async markAllNotificationsRead(): Promise<void> {
    await this.request<{ success: boolean }>('/api/notifications/read-all', {
      method: 'POST',
      body: {},
    });
  }

  async askAIAssistant(
    seniorId: string | undefined,
    prompt: string,
    language: SupportedLanguage,
    history?: Array<{ sender: 'user' | 'assistant'; text: string }>,
    options?: { timeoutMs?: number; signal?: AbortSignal }
  ): Promise<string> {
    const data = await this.request<{ reply: string; model?: string }>('/api/ai-assistant', {
      method: 'POST',
      timeoutMs: options?.timeoutMs ?? 22000,
      signal: options?.signal,
      body: {
        ...(seniorId ? { seniorId } : {}),
        prompt,
        language,
        ...(history && history.length > 0 ? { history } : {}),
      },
    });
    return data.reply;
  }

  async synthesizeSpeech(
    text: string,
    language: SupportedLanguage,
    options?: { timeoutMs?: number; signal?: AbortSignal }
  ): Promise<{
    audioBase64?: string;
    mimeType?: string;
    translatedText?: string;
    cooldown?: boolean;
    retryAfterMs?: number;
    fallback?: boolean;
  }> {
    return this.request('/api/tts', {
      method: 'POST',
      timeoutMs: options?.timeoutMs ?? 18000,
      signal: options?.signal,
      body: { text, language },
    });
  }
}

export const storageService = new StorageService();
