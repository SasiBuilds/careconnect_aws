import { 
  UserProfile, 
  CareLink, 
  InviteCode, 
  Medicine, 
  MedicationLog, 
  SOSAlert, 
  CheckIn, 
  FamilyPost,
  VolunteerTask,
  VolunteerTaskCategory,
  VolunteerTaskStatus,
  VolunteerTaskUrgency,
  DoctorSummaryReport
} from '../types';
import { getLocalDateString } from '../utils/dateUtils';

class StorageService {
  // Keep bearer token strictly in JS memory rather than localStorage
  private token: string | null = null;
  private currentUser: UserProfile | null = null;
  private listeners: Set<() => void> = new Set();

  constructor() {
    this.loadCachedUser();
  }

  private loadCachedUser() {
    try {
      const cachedUser = localStorage.getItem('careconnect_user');
      if (cachedUser) {
        this.currentUser = JSON.parse(cachedUser);
      }
    } catch (e) {
      console.warn('LocalStorage not available', e);
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach(fn => fn());
  }

  private getHeaders(): HeadersInit {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    return headers;
  }

  // Auth & Profile
  async sendOTP(phone: string, role?: string, name?: string): Promise<{ success: boolean; message: string; debugCode?: string }> {
    const res = await fetch('/api/auth/send-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, role, name })
    });
    return res.json();
  }

  async verifyOTP(phone: string, code: string): Promise<{ success: boolean; token?: string; user?: UserProfile; error?: string }> {
    const res = await fetch('/api/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, code })
    });
    const data = await res.json();
    if (data.success && data.user) {
      this.token = data.token;
      this.currentUser = data.user;
      localStorage.setItem('careconnect_user', JSON.stringify(data.user));
      this.notify();
    }
    return data;
  }

  async getCurrentUser(fallbackId?: string): Promise<UserProfile | null> {
    try {
      const url = fallbackId ? `/api/auth/me?userId=${encodeURIComponent(fallbackId)}` : '/api/auth/me';
      const res = await fetch(url, { headers: this.getHeaders() });
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          this.currentUser = data.user;
          localStorage.setItem('careconnect_user', JSON.stringify(data.user));
          return data.user;
        }
      }
    } catch (e) {
      console.warn('Network error loading user, falling back to cache:', e);
    }
    return this.currentUser;
  }

  setCurrentUser(user: UserProfile) {
    this.currentUser = user;
    localStorage.setItem('careconnect_user', JSON.stringify(user));
    this.notify();
  }

  async updateUserProfile(updates: Partial<UserProfile>): Promise<UserProfile> {
    const res = await fetch('/api/users/profile', {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ ...this.currentUser, ...updates })
    });
    const data = await res.json();
    if (data.user) {
      this.currentUser = data.user;
      localStorage.setItem('careconnect_user', JSON.stringify(data.user));
      this.notify();
      return data.user;
    }
    throw new Error('Failed to update profile');
  }

  logout() {
    this.token = null;
    this.currentUser = null;
    localStorage.removeItem('careconnect_user');
    this.notify();
  }

  // Caregiver Linking
  async generateInviteCode(seniorId: string): Promise<InviteCode> {
    const res = await fetch('/api/care-links/generate-code', {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ seniorId })
    });
    const data = await res.json();
    if (data.invite) return data.invite;
    throw new Error(data.error || 'Failed to generate invite code');
  }

  async redeemInviteCode(code: string, caregiverId: string): Promise<{ success: boolean; careLink?: CareLink; error?: string }> {
    const res = await fetch('/api/care-links/redeem-code', {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ code, caregiverId })
    });
    const data = await res.json();
    if (data.success) {
      this.notify();
    }
    return data;
  }

  async getCareLinks(userId: string, role: string): Promise<CareLink[]> {
    try {
      const res = await fetch(`/api/care-links?userId=${encodeURIComponent(userId)}&role=${role}`, {
        headers: this.getHeaders()
      });
      if (!res.ok) return [];
      const data = await res.json();
      return data.links || [];
    } catch {
      return [];
    }
  }

  // Medicines
  async getMedicines(seniorId: string): Promise<Medicine[]> {
    try {
      const res = await fetch(`/api/medicines?seniorId=${encodeURIComponent(seniorId)}`, {
        headers: this.getHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        if (data.medicines) {
          localStorage.setItem(`careconnect_meds_${seniorId}`, JSON.stringify(data.medicines));
          return data.medicines;
        }
      }
    } catch (e) {
      console.warn('Network error loading medicines, using cache:', e);
    }
    try {
      const cached = localStorage.getItem(`careconnect_meds_${seniorId}`);
      if (cached) return JSON.parse(cached);
    } catch {
      // ignore cache parse errors
    }
    return [];
  }

  async addMedicine(medicine: Omit<Medicine, 'id'>): Promise<Medicine> {
    const res = await fetch('/api/medicines', {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(medicine)
    });
    const data = await res.json();
    this.notify();
    return data.medicine;
  }

  async updateMedicine(id: string, updates: Partial<Medicine>): Promise<Medicine> {
    const res = await fetch(`/api/medicines/${id}`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(updates)
    });
    const data = await res.json();
    this.notify();
    return data.medicine;
  }

  async deleteMedicine(id: string): Promise<boolean> {
    const res = await fetch(`/api/medicines/${id}`, {
      method: 'DELETE',
      headers: this.getHeaders()
    });
    const data = await res.json();
    this.notify();
    return data.success;
  }

  // Medication Logs
  async getMedicationLogs(seniorId: string, localDate?: string): Promise<MedicationLog[]> {
    try {
      const dateParam = localDate ? `&date=${encodeURIComponent(localDate)}` : '';
      const res = await fetch(`/api/medicines/logs?seniorId=${encodeURIComponent(seniorId)}${dateParam}`, {
        headers: this.getHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        const logs: MedicationLog[] = data.logs || [];
        if (!localDate) {
          localStorage.setItem(`careconnect_med_logs_${seniorId}`, JSON.stringify(logs));
        }
        return logs;
      }
    } catch (e) {
      console.warn('Network error loading medication logs, using cache:', e);
    }
    try {
      const cached = localStorage.getItem(`careconnect_med_logs_${seniorId}`);
      if (cached) {
        const parsed: MedicationLog[] = JSON.parse(cached);
        return localDate ? parsed.filter((l) => l.localDate === localDate) : parsed;
      }
    } catch {
      // ignore cache errors
    }
    return [];
  }

  async logMedication(log: {
    seniorId: string;
    medicineId: string;
    medicineName: string;
    dosage: string;
    scheduledTime: string;
    localDate: string;
    status: 'taken' | 'skipped' | 'delayed';
    notes?: string;
  }): Promise<MedicationLog> {
    const res = await fetch('/api/medicines/log', {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(log)
    });
    const data = await res.json();
    this.notify();
    return data.log;
  }

  // SOS Emergency Alerts
  async triggerSOS(data: {
    seniorId: string;
    location?: { lat: number; lng: number; address?: string };
    batteryLevel?: number;
  }): Promise<SOSAlert> {
    const res = await fetch('/api/sos/trigger', {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data)
    });
    const result = await res.json();
    this.notify();
    return result.alert;
  }

  async getActiveSOS(seniorId?: string): Promise<SOSAlert | null> {
    try {
      const url = seniorId ? `/api/sos/active?seniorId=${encodeURIComponent(seniorId)}` : '/api/sos/active';
      const res = await fetch(url, { headers: this.getHeaders() });
      if (!res.ok) return null;
      const data = await res.json();
      return data.activeAlert || null;
    } catch {
      return null;
    }
  }

  async getAllActiveSOS(): Promise<SOSAlert[]> {
    try {
      const res = await fetch('/api/volunteer/sos-alerts', { headers: this.getHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return data.alerts || [];
    } catch {
      return [];
    }
  }

  async acknowledgeSOS(
    alertId: string,
    responderId: string,
    etaMinutes?: number,
    message?: string,
    responderRole: 'caregiver' | 'volunteer' = 'caregiver'
  ): Promise<SOSAlert> {
    const res = await fetch('/api/sos/acknowledge', {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({
        alertId,
        caregiverId: responderId,
        responderId,
        responderRole,
        etaMinutes,
        message
      })
    });
    const data = await res.json();
    this.notify();
    return data.alert;
  }

  async cancelSOS(alertId: string, reason: string): Promise<SOSAlert> {
    const res = await fetch('/api/sos/cancel', {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ alertId, reason })
    });
    const data = await res.json();
    this.notify();
    return data.alert;
  }

  async pingLocation(alertId: string, lat: number, lng: number, batteryLevel?: number) {
    try {
      await fetch('/api/sos/ping-location', {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ alertId, lat, lng, batteryLevel })
      });
    } catch {
      // Non-blocking background ping
    }
  }

  // Check-Ins
  async getCheckIns(seniorId: string): Promise<CheckIn[]> {
    try {
      const res = await fetch(`/api/check-ins?seniorId=${encodeURIComponent(seniorId)}`, {
        headers: this.getHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        const checkIns: CheckIn[] = data.checkIns || [];
        localStorage.setItem(`careconnect_checkins_${seniorId}`, JSON.stringify(checkIns));
        return checkIns;
      }
    } catch (e) {
      console.warn('Network error loading check-ins, using cache:', e);
    }
    try {
      const cached = localStorage.getItem(`careconnect_checkins_${seniorId}`);
      if (cached) return JSON.parse(cached);
    } catch {
      // ignore cache errors
    }
    return [];
  }

  async recordCheckIn(seniorId: string, status: 'great' | 'okay' | 'unwell', note?: string): Promise<CheckIn> {
    const res = await fetch('/api/check-ins', {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ seniorId, status, note, localDate: getLocalDateString() })
    });
    const data = await res.json();
    this.notify();
    return data.checkIn;
  }

  // Family Feed
  async getFamilyPosts(seniorId: string): Promise<FamilyPost[]> {
    try {
      const res = await fetch(`/api/family-feed?seniorId=${encodeURIComponent(seniorId)}`, {
        headers: this.getHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        const posts: FamilyPost[] = data.posts || [];
        localStorage.setItem(`careconnect_posts_${seniorId}`, JSON.stringify(posts));
        return posts;
      }
    } catch (e) {
      console.warn('Network error loading family posts, using cache:', e);
    }
    try {
      const cached = localStorage.getItem(`careconnect_posts_${seniorId}`);
      if (cached) return JSON.parse(cached);
    } catch {
      // ignore cache errors
    }
    return [];
  }

  async addFamilyPost(post: { seniorId: string; authorId: string; authorName: string; authorRole: string; message: string; imageUrl?: string }): Promise<FamilyPost> {
    const res = await fetch('/api/family-feed', {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(post)
    });
    const data = await res.json();
    this.notify();
    return data.post;
  }

  // Volunteer Tasks & Availability
  async getVolunteerTasks(params?: { seniorId?: string; volunteerId?: string; status?: VolunteerTaskStatus }): Promise<VolunteerTask[]> {
    try {
      const search = new URLSearchParams();
      if (params?.seniorId) search.set('seniorId', params.seniorId);
      if (params?.volunteerId) search.set('volunteerId', params.volunteerId);
      if (params?.status) search.set('status', params.status);
      const qs = search.toString() ? `?${search.toString()}` : '';
      const res = await fetch(`/api/volunteer/tasks${qs}`, {
        headers: this.getHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        const tasks: VolunteerTask[] = data.tasks || [];
        if (!params?.seniorId && !params?.volunteerId && !params?.status) {
          localStorage.setItem('careconnect_volunteer_tasks', JSON.stringify(tasks));
        }
        return tasks;
      }
    } catch (e) {
      console.warn('Network error loading volunteer tasks, using cache:', e);
    }
    try {
      const cached = localStorage.getItem('careconnect_volunteer_tasks');
      if (cached) {
        let tasks: VolunteerTask[] = JSON.parse(cached);
        if (params?.seniorId) tasks = tasks.filter((t) => t.seniorId === params.seniorId);
        if (params?.volunteerId) tasks = tasks.filter((t) => t.volunteerId === params.volunteerId);
        if (params?.status) tasks = tasks.filter((t) => t.status === params.status);
        return tasks;
      }
    } catch {
      // ignore cache errors
    }
    return [];
  }

  async createVolunteerTask(taskData: {
    seniorId: string;
    requestedById: string;
    requestedByRole: 'senior' | 'caregiver';
    category: VolunteerTaskCategory;
    title: string;
    description: string;
    urgency: VolunteerTaskUrgency;
    preferredTime?: string;
    neighborhood?: string;
  }): Promise<VolunteerTask> {
    const res = await fetch('/api/volunteer/tasks', {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(taskData)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create volunteer request');
    this.notify();
    return data.task;
  }

  async acceptVolunteerTask(taskId: string, volunteerId: string): Promise<VolunteerTask> {
    const res = await fetch(`/api/volunteer/tasks/${encodeURIComponent(taskId)}/accept`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ volunteerId })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not accept task');
    this.notify();
    return data.task;
  }

  async updateVolunteerTaskStatus(
    taskId: string,
    actorId: string,
    status: VolunteerTaskStatus,
    completionNotes?: string
  ): Promise<VolunteerTask> {
    const res = await fetch(`/api/volunteer/tasks/${encodeURIComponent(taskId)}/status`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ actorId, status, completionNotes })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not update task status');
    this.notify();
    return data.task;
  }

  async updateVolunteerAvailability(
    volunteerId: string,
    updates: { isAvailable?: boolean; radiusKm?: number; neighborhood?: string }
  ): Promise<UserProfile> {
    const res = await fetch('/api/volunteer/availability', {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ volunteerId, ...updates })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update availability');
    this.notify();
    return data.user;
  }

  // Doctor Clinical Summary
  async getDoctorSummary(seniorId: string): Promise<DoctorSummaryReport> {
    const res = await fetch(`/api/doctor-summary?seniorId=${encodeURIComponent(seniorId)}`, {
      headers: this.getHeaders()
    });
    const data = await res.json();
    return data.summary;
  }

  // AI Assistant
  async askAIAssistant(seniorId: string, prompt: string, language: string): Promise<string> {
    const res = await fetch('/api/ai-assistant', {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ seniorId, prompt, language })
    });
    const data = await res.json();
    return data.reply || 'CareMitra is here with you.';
  }
}

export const storageService = new StorageService();
