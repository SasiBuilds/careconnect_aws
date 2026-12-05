import crypto from 'crypto';
import {
  AuthUserRecord,
  CareRepository,
  PersistedNotification,
  SessionRecord,
  VALID_VOLUNTEER_TASK_TRANSITIONS,
} from '../server/repositories/careRepository';
import { ConflictError, ForbiddenError, NotFoundError } from '../server/utils/errors';
import { DoctorInfoJson, VolunteerDetailsJson } from '../src/db/schema';
import {
  CareLink,
  CheckIn,
  ContactNotificationStatus,
  DoctorSummaryReport,
  EmergencyContact,
  FamilyPost,
  InviteCode,
  MedicationLog,
  Medicine,
  SOSAlert,
  UserProfile,
  UserRole,
  VolunteerTask,
  VolunteerTaskCategory,
  VolunteerTaskStatus,
  VolunteerTaskUrgency,
} from '../src/types/index';

export class InMemoryCareRepository implements CareRepository {
  private users = new Map<string, AuthUserRecord>();
  private sessions = new Map<string, SessionRecord>();
  private contacts = new Map<string, Array<EmergencyContact & { seniorId: string }>>();
  private careLinks: Array<CareLink & { relationship: string; revokedAt?: Date | null }> = [];
  private invites = new Map<
    string,
    InviteCode & { id: string; createdById: string; usedAt?: Date | null; expiresAtDate: Date }
  >();
  private medicines = new Map<string, Medicine & { createdById: string }>();
  private medLogs: Array<MedicationLog & { loggedByUserId: string }> = [];
  private checkIns: CheckIn[] = [];
  private sosAlerts: SOSAlert[] = [];
  private familyPosts: FamilyPost[] = [];
  private volunteerTasks: VolunteerTask[] = [];
  private notifications: PersistedNotification[] = [];

  async createUser(input: {
    email?: string | null;
    phone?: string | null;
    name: string;
    passwordHash: string;
    role: UserRole;
    language: 'en' | 'te' | 'hi';
    volunteerDetails?: VolunteerDetailsJson | null;
  }): Promise<AuthUserRecord> {
    if (input.email) {
      for (const u of this.users.values()) {
        if (u.email === input.email) throw new ConflictError('Duplicate email');
      }
    }
    if (input.phone) {
      for (const u of this.users.values()) {
        if (u.phone === input.phone) throw new ConflictError('Duplicate phone');
      }
    }

    const now = new Date();
    const record: AuthUserRecord = {
      id: crypto.randomUUID(),
      email: input.email || null,
      phone: input.phone || null,
      name: input.name,
      passwordHash: input.passwordHash,
      role: input.role,
      language: input.language,
      bloodGroup: null,
      chronicConditions: [],
      allergies: [],
      doctorInfo: null,
      volunteerDetails: input.volunteerDetails || null,
      isActive: true,
      createdAt: now,
      lastActiveAt: now,
    };
    this.users.set(record.id, record);
    return record;
  }

  async findUserById(id: string): Promise<AuthUserRecord | null> {
    return this.users.get(id) || null;
  }

  async findUserByIdentifier(opts: { email?: string; phone?: string }): Promise<AuthUserRecord | null> {
    for (const u of this.users.values()) {
      if (opts.email && u.email === opts.email) return u;
      if (opts.phone && u.phone === opts.phone) return u;
    }
    return null;
  }

  async updateUserProfile(
    userId: string,
    updates: {
      name?: string;
      language?: 'en' | 'te' | 'hi';
      bloodGroup?: string | null;
      chronicConditions?: string[];
      allergies?: string[];
      doctorInfo?: DoctorInfoJson | null;
    }
  ): Promise<AuthUserRecord | null> {
    const existing = this.users.get(userId);
    if (!existing) return null;
    const updated: AuthUserRecord = {
      ...existing,
      ...updates,
      lastActiveAt: new Date(),
    };
    this.users.set(userId, updated);
    return updated;
  }

  async updateVolunteerAvailability(
    volunteerId: string,
    updates: {
      isAvailable?: boolean;
      radiusKm?: number;
      neighborhood?: string;
      baseLat?: number;
      baseLng?: number;
    }
  ): Promise<AuthUserRecord | null> {
    const existing = this.users.get(volunteerId);
    if (!existing || existing.role !== 'volunteer') return null;

    const nextDetails: VolunteerDetailsJson = {
      isVerified: existing.volunteerDetails?.isVerified ?? false,
      badgeNumber: existing.volunteerDetails?.badgeNumber,
      neighborhood: updates.neighborhood ?? existing.volunteerDetails?.neighborhood ?? 'Hyderabad',
      radiusKm: updates.radiusKm ?? existing.volunteerDetails?.radiusKm ?? 5,
      baseLat: updates.baseLat ?? existing.volunteerDetails?.baseLat,
      baseLng: updates.baseLng ?? existing.volunteerDetails?.baseLng,
      skills: existing.volunteerDetails?.skills ?? ['Errands', 'Companionship'],
      isAvailable: updates.isAvailable ?? existing.volunteerDetails?.isAvailable ?? true,
      completedTasksCount: existing.volunteerDetails?.completedTasksCount ?? 0,
      hoursContributed: existing.volunteerDetails?.hoursContributed ?? 0,
    };
    const updated = { ...existing, volunteerDetails: nextDetails, lastActiveAt: new Date() };
    this.users.set(volunteerId, updated);
    return updated;
  }

  async setVolunteerVerification(
    volunteerId: string,
    isVerified: boolean,
    badgeNumber?: string
  ): Promise<AuthUserRecord | null> {
    const existing = this.users.get(volunteerId);
    if (!existing || existing.role !== 'volunteer') return null;

    const nextDetails: VolunteerDetailsJson = {
      isVerified,
      badgeNumber:
        badgeNumber ??
        existing.volunteerDetails?.badgeNumber ??
        (isVerified ? `CC-VOL-${volunteerId.slice(0, 4).toUpperCase()}` : undefined),
      neighborhood: existing.volunteerDetails?.neighborhood ?? 'Hyderabad',
      radiusKm: existing.volunteerDetails?.radiusKm ?? 5,
      baseLat: existing.volunteerDetails?.baseLat,
      baseLng: existing.volunteerDetails?.baseLng,
      skills: existing.volunteerDetails?.skills ?? ['Errands', 'Companionship'],
      isAvailable: existing.volunteerDetails?.isAvailable ?? true,
      completedTasksCount: existing.volunteerDetails?.completedTasksCount ?? 0,
      hoursContributed: existing.volunteerDetails?.hoursContributed ?? 0,
    };
    const updated = { ...existing, volunteerDetails: nextDetails };
    this.users.set(volunteerId, updated);
    return updated;
  }

  async toUserProfile(user: AuthUserRecord): Promise<UserProfile> {
    const contacts = user.role === 'senior' ? await this.getEmergencyContacts(user.id) : [];
    return {
      id: user.id,
      email: user.email || undefined,
      phone: user.phone || '',
      name: user.name,
      role: user.role,
      language: user.language,
      bloodGroup: user.bloodGroup || undefined,
      chronicConditions: user.chronicConditions,
      allergies: user.allergies,
      emergencyContacts: contacts,
      doctorInfo: user.doctorInfo || undefined,
      volunteerDetails: user.volunteerDetails || undefined,
      createdAt: user.createdAt.toISOString(),
      lastActiveAt: user.lastActiveAt?.toISOString(),
    };
  }

  async createSession(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<SessionRecord> {
    const session: SessionRecord = {
      id: crypto.randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      revokedAt: null,
    };
    this.sessions.set(session.id, session);
    return session;
  }

  async findValidSessionWithUser(
    tokenHash: string
  ): Promise<{ session: SessionRecord; user: AuthUserRecord } | null> {
    const now = Date.now();
    for (const session of this.sessions.values()) {
      if (
        session.tokenHash === tokenHash &&
        !session.revokedAt &&
        session.expiresAt.getTime() > now
      ) {
        const user = this.users.get(session.userId);
        if (user && user.isActive) {
          return { session, user };
        }
      }
    }
    return null;
  }

  async revokeSession(sessionId: string): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (s) {
      s.revokedAt = new Date();
      this.sessions.set(sessionId, s);
    }
  }

  async getEmergencyContacts(seniorId: string): Promise<EmergencyContact[]> {
    return (this.contacts.get(seniorId) || []).map(({ seniorId: _s, ...c }) => c);
  }

  async addEmergencyContact(
    seniorId: string,
    contact: Omit<EmergencyContact, 'id'> & { email?: string; notifyViaEmail?: boolean }
  ): Promise<EmergencyContact> {
    const entry = {
      ...contact,
      id: crypto.randomUUID(),
      seniorId,
    };
    const list = this.contacts.get(seniorId) || [];
    list.push(entry);
    this.contacts.set(seniorId, list);
    const { seniorId: _s, ...out } = entry;
    return out;
  }

  async deleteEmergencyContact(seniorId: string, contactId: string): Promise<boolean> {
    const list = this.contacts.get(seniorId) || [];
    const next = list.filter((c) => c.id !== contactId);
    if (next.length === list.length) return false;
    this.contacts.set(seniorId, next);
    return true;
  }

  async isCaregiverLinkedToSenior(caregiverId: string, seniorId: string): Promise<boolean> {
    return this.careLinks.some(
      (l) => l.caregiverId === caregiverId && l.seniorId === seniorId && l.status === 'active'
    );
  }

  async getCareLinksForCaregiver(caregiverId: string): Promise<CareLink[]> {
    return this.careLinks
      .filter((l) => l.caregiverId === caregiverId && l.status === 'active')
      .map(({ relationship: _r, revokedAt: _rev, ...l }) => l);
  }

  async getCareLinksForSenior(seniorId: string): Promise<CareLink[]> {
    return this.careLinks
      .filter((l) => l.seniorId === seniorId && l.status === 'active')
      .map(({ relationship: _r, revokedAt: _rev, ...l }) => l);
  }

  async revokeCareLink(linkId: string, actorUserId: string): Promise<boolean> {
    const link = this.careLinks.find(
      (l) => l.id === linkId && (l.seniorId === actorUserId || l.caregiverId === actorUserId)
    );
    if (!link) return false;
    link.status = 'revoked';
    link.revokedAt = new Date();
    return true;
  }

  async createInviteCode(
    seniorId: string,
    createdById: string,
    code: string,
    expiresAt: Date
  ): Promise<InviteCode> {
    const senior = this.users.get(seniorId);
    if (!senior || senior.role !== 'senior') throw new NotFoundError('Senior not found');

    const record = {
      id: crypto.randomUUID(),
      code: code.toUpperCase(),
      seniorId,
      seniorName: senior.name,
      createdById,
      createdAt: new Date().toISOString(),
      expiresAt: expiresAt.toISOString(),
      expiresAtDate: expiresAt,
      isUsed: false,
      usedAt: null,
      usedByCaregiverId: undefined,
    };
    this.invites.set(record.code, record);
    return {
      code: record.code,
      seniorId: record.seniorId,
      seniorName: record.seniorName,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      isUsed: false,
    };
  }

  async redeemInviteCode(code: string, caregiverId: string, relationship?: string): Promise<CareLink> {
    const invite = this.invites.get(code.trim().toUpperCase());
    if (!invite) throw new NotFoundError('Invalid invite code.');
    if (invite.isUsed) throw new ConflictError('This invite code has already been redeemed.');
    if (invite.expiresAtDate.getTime() < Date.now()) {
      throw new ConflictError('Invite code has expired.');
    }

    const senior = this.users.get(invite.seniorId);
    const caregiver = this.users.get(caregiverId);
    if (!senior || !caregiver || caregiver.role !== 'caregiver') {
      throw new ForbiddenError('Only a caregiver account can redeem an invite code.');
    }

    invite.isUsed = true;
    invite.usedAt = new Date();
    invite.usedByCaregiverId = caregiverId;

    const existing = this.careLinks.find(
      (l) => l.seniorId === senior.id && l.caregiverId === caregiver.id
    );
    if (existing) {
      existing.status = 'active';
      existing.revokedAt = null;
      existing.relationship = relationship || 'Family Caregiver';
      const { relationship: _r, revokedAt: _rev, ...out } = existing;
      return out;
    }

    const created = {
      id: crypto.randomUUID(),
      seniorId: senior.id,
      seniorName: senior.name,
      seniorPhone: senior.phone || '',
      caregiverId: caregiver.id,
      caregiverName: caregiver.name,
      caregiverPhone: caregiver.phone || '',
      relationship: relationship || 'Family Caregiver',
      status: 'active' as const,
      linkedAt: new Date().toISOString(),
      revokedAt: null,
    };
    this.careLinks.push(created);
    const { relationship: _r, revokedAt: _rev, ...out } = created;
    return out;
  }

  async getMedicines(seniorId: string): Promise<Medicine[]> {
    return Array.from(this.medicines.values())
      .filter((m) => m.seniorId === seniorId && m.isActive)
      .map(({ createdById: _c, ...m }) => m);
  }

  async getMedicineById(id: string): Promise<Medicine | null> {
    const m = this.medicines.get(id);
    if (!m) return null;
    const { createdById: _c, ...out } = m;
    return out;
  }

  async addMedicine(
    seniorId: string,
    createdById: string,
    input: {
      name: string;
      dosage: string;
      scheduleTimes: string[];
      mealTiming: 'before' | 'after' | 'with' | 'any';
      instructions?: string;
      purpose?: string;
      color?: string;
      shape?: 'tablet' | 'capsule' | 'syrup' | 'injection' | 'drop';
      inventoryRemaining: number;
      refillThreshold: number;
    }
  ): Promise<Medicine> {
    const med: Medicine & { createdById: string } = {
      id: crypto.randomUUID(),
      seniorId,
      createdById,
      name: input.name,
      dosage: input.dosage,
      scheduleTimes: input.scheduleTimes,
      mealTiming: input.mealTiming,
      instructions: input.instructions,
      purpose: input.purpose,
      color: input.color || '#10B981',
      shape: input.shape || 'tablet',
      inventoryRemaining: input.inventoryRemaining,
      refillThreshold: input.refillThreshold,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    this.medicines.set(med.id, med);
    const { createdById: _c, ...out } = med;
    return out;
  }

  async updateMedicine(
    id: string,
    seniorId: string,
    updates: Partial<Medicine>
  ): Promise<Medicine | null> {
    const existing = this.medicines.get(id);
    if (!existing || existing.seniorId !== seniorId) return null;
    const updated = { ...existing, ...updates };
    this.medicines.set(id, updated);
    const { createdById: _c, ...out } = updated;
    return out;
  }

  async deleteMedicine(id: string, seniorId: string): Promise<boolean> {
    const existing = this.medicines.get(id);
    if (!existing || existing.seniorId !== seniorId) return false;
    existing.isActive = false;
    this.medicines.set(id, existing);
    return true;
  }

  async getMedicationLogs(seniorId: string, localDate?: string): Promise<MedicationLog[]> {
    return this.medLogs
      .filter((l) => l.seniorId === seniorId && (!localDate || l.localDate === localDate))
      .map(({ loggedByUserId: _u, ...l }) => l);
  }

  async upsertMedicationLog(input: {
    seniorId: string;
    medicineId: string;
    medicineName: string;
    dosage: string;
    scheduledTime: string;
    localDate: string;
    status: 'taken' | 'skipped' | 'delayed' | 'missed';
    notes?: string;
    loggedByUserId: string;
  }): Promise<MedicationLog> {
    const idx = this.medLogs.findIndex(
      (l) =>
        l.seniorId === input.seniorId &&
        l.medicineId === input.medicineId &&
        l.scheduledTime === input.scheduledTime &&
        l.localDate === input.localDate
    );
    const wasTakenBefore = idx >= 0 && this.medLogs[idx].status === 'taken';
    const saved: MedicationLog & { loggedByUserId: string } = {
      id: idx >= 0 ? this.medLogs[idx].id : crypto.randomUUID(),
      seniorId: input.seniorId,
      medicineId: input.medicineId,
      medicineName: input.medicineName,
      dosage: input.dosage,
      scheduledTime: input.scheduledTime,
      localDate: input.localDate,
      recordedAt: new Date().toISOString(),
      status: input.status,
      notes: input.notes,
      loggedByUserId: input.loggedByUserId,
    };

    if (idx >= 0) this.medLogs[idx] = saved;
    else this.medLogs.unshift(saved);

    if (input.status === 'taken' && !wasTakenBefore) {
      const med = this.medicines.get(input.medicineId);
      if (med && med.inventoryRemaining > 0) {
        med.inventoryRemaining -= 1;
      }
    }

    const { loggedByUserId: _u, ...out } = saved;
    return out;
  }

  async getCheckIns(seniorId: string, limit: number = 14): Promise<CheckIn[]> {
    return this.checkIns.filter((c) => c.seniorId === seniorId).slice(0, limit);
  }

  async recordCheckIn(input: {
    seniorId: string;
    localDate: string;
    status: 'great' | 'okay' | 'unwell';
    note?: string;
    symptoms?: string[];
    caregiverAlerted: boolean;
  }): Promise<CheckIn> {
    const checkIn: CheckIn = {
      id: crypto.randomUUID(),
      seniorId: input.seniorId,
      localDate: input.localDate,
      timestamp: new Date().toISOString(),
      status: input.status,
      note: input.note,
      symptoms: input.symptoms || [],
      caregiverAlerted: input.caregiverAlerted,
    };
    this.checkIns.unshift(checkIn);
    return checkIn;
  }

  private isActiveStatus(status: SOSAlert['status']): boolean {
    return (
      status === 'triggered' ||
      status === 'delivering' ||
      status === 'delivered' ||
      status === 'partial_failure' ||
      status === 'failed' ||
      status === 'acknowledged'
    );
  }

  async getActiveSOSAlert(seniorId: string): Promise<SOSAlert | null> {
    return (
      this.sosAlerts.find((a) => a.seniorId === seniorId && this.isActiveStatus(a.status)) || null
    );
  }

  async getAllActiveSOSAlerts(): Promise<SOSAlert[]> {
    return this.sosAlerts.filter((a) => this.isActiveStatus(a.status));
  }

  async getSOSHistory(seniorId: string, limit: number = 25): Promise<SOSAlert[]> {
    return this.sosAlerts.filter((a) => a.seniorId === seniorId).slice(0, limit);
  }

  async getSOSAlertById(alertId: string): Promise<SOSAlert | null> {
    return this.sosAlerts.find((a) => a.id === alertId) || null;
  }

  async createSOSAlert(input: {
    seniorId: string;
    location: { lat: number; lng: number; accuracy?: number; address?: string };
    batteryLevel?: number;
  }): Promise<SOSAlert> {
    const existing = await this.getActiveSOSAlert(input.seniorId);
    if (existing) return existing;

    const senior = this.users.get(input.seniorId);
    const created: SOSAlert = {
      id: crypto.randomUUID(),
      seniorId: input.seniorId,
      seniorName: senior?.name || 'Senior',
      seniorPhone: senior?.phone || '',
      timestamp: new Date().toISOString(),
      status: 'delivering',
      location: input.location,
      batteryLevel: input.batteryLevel,
      contactsNotified: [],
    };
    this.sosAlerts.unshift(created);
    return created;
  }

  async saveSOSDispatchResults(
    alertId: string,
    overallStatus: SOSAlert['status'],
    deliveries: Array<{
      contactId?: string;
      recipientName: string;
      recipientPhone: string;
      recipientEmail?: string | null;
      channel: 'sms' | 'email';
      provider: string;
      providerMessageId?: string;
      status: 'queued' | 'sent' | 'delivered' | 'failed';
      errorMessage?: string;
    }>
  ): Promise<SOSAlert> {
    const alert = this.sosAlerts.find((a) => a.id === alertId);
    if (!alert) throw new NotFoundError('SOS alert not found');
    alert.status = overallStatus;
    alert.contactsNotified = deliveries.map<ContactNotificationStatus>((d) => ({
      name: d.recipientName,
      phone: d.recipientPhone,
      channel: d.channel,
      status: d.status,
      provider: d.provider,
      providerMessageId: d.providerMessageId,
      errorMessage: d.errorMessage,
      timestamp: new Date().toISOString(),
    }));
    return alert;
  }

  async acknowledgeSOS(
    alertId: string,
    responder: { id: string; name: string; role: 'caregiver' | 'volunteer'; etaMinutes: number; message: string }
  ): Promise<SOSAlert | null> {
    const alert = this.sosAlerts.find(
      (a) => a.id === alertId && this.isActiveStatus(a.status) && a.status !== 'acknowledged'
    );
    if (!alert) return null;
    alert.status = 'acknowledged';
    alert.caregiverAcknowledgment = {
      caregiverId: responder.id,
      caregiverName: responder.name,
      responderRole: responder.role,
      timestamp: new Date().toISOString(),
      message: responder.message,
      etaMinutes: responder.etaMinutes,
    };
    return alert;
  }

  async cancelSOS(alertId: string, reason: string): Promise<SOSAlert | null> {
    const alert = this.sosAlerts.find((a) => a.id === alertId);
    if (!alert) return null;
    alert.status = 'cancelled';
    alert.cancellationReason = reason;
    alert.resolvedAt = new Date().toISOString();
    return alert;
  }

  async updateSOSLocation(
    alertId: string,
    location: { lat: number; lng: number; batteryLevel?: number }
  ): Promise<boolean> {
    const alert = this.sosAlerts.find((a) => a.id === alertId && this.isActiveStatus(a.status));
    if (!alert) return false;
    alert.location = { ...alert.location, lat: location.lat, lng: location.lng };
    if (location.batteryLevel !== undefined) alert.batteryLevel = location.batteryLevel;
    return true;
  }

  async getFamilyPosts(seniorId: string): Promise<FamilyPost[]> {
    return this.familyPosts.filter((p) => p.seniorId === seniorId);
  }

  async getFamilyPostById(postId: string): Promise<FamilyPost | null> {
    return this.familyPosts.find((p) => p.id === postId) || null;
  }

  async addFamilyPost(input: {
    seniorId: string;
    authorId: string;
    authorRoleLabel: string;
    message: string;
    imageUrl?: string;
  }): Promise<FamilyPost> {
    const author = this.users.get(input.authorId);
    const post: FamilyPost = {
      id: crypto.randomUUID(),
      seniorId: input.seniorId,
      authorId: input.authorId,
      authorName: author?.name || 'Family Member',
      authorRole: input.authorRoleLabel,
      message: input.message,
      imageUrl: input.imageUrl,
      createdAt: new Date().toISOString(),
      reactions: [],
    };
    this.familyPosts.unshift(post);
    return post;
  }

  async toggleFamilyPostReaction(
    postId: string,
    actorUserId: string,
    emoji: string = '❤️'
  ): Promise<FamilyPost | null> {
    const post = this.familyPosts.find((p) => p.id === postId);
    if (!post) return null;
    const marker = `${emoji}:${actorUserId}`;
    const current = post.reactions || [];
    post.reactions = current.includes(marker)
      ? current.filter((r) => r !== marker)
      : [...current, marker];
    return { ...post };
  }

  async getVolunteerTasks(filter?: {
    seniorId?: string;
    volunteerId?: string;
    status?: VolunteerTaskStatus;
  }): Promise<VolunteerTask[]> {
    return this.volunteerTasks.filter((t) => {
      if (filter?.seniorId && t.seniorId !== filter.seniorId) return false;
      if (filter?.volunteerId && t.volunteerId !== filter.volunteerId) return false;
      if (filter?.status && t.status !== filter.status) return false;
      return true;
    });
  }

  async getVolunteerTaskById(taskId: string): Promise<VolunteerTask | null> {
    return this.volunteerTasks.find((t) => t.id === taskId) || null;
  }

  async createVolunteerTask(input: {
    seniorId: string;
    requestedById: string;
    requestedByRole: 'senior' | 'caregiver';
    category: VolunteerTaskCategory;
    title: string;
    description: string;
    urgency: VolunteerTaskUrgency;
    preferredTime?: string;
    neighborhood: string;
  }): Promise<VolunteerTask> {
    const senior = this.users.get(input.seniorId);
    const task: VolunteerTask = {
      id: crypto.randomUUID(),
      seniorId: input.seniorId,
      seniorName: senior?.name || 'Senior',
      seniorPhone: senior?.phone || '',
      neighborhood: input.neighborhood,
      requestedById: input.requestedById,
      requestedByRole: input.requestedByRole,
      category: input.category,
      title: input.title,
      description: input.description,
      urgency: input.urgency,
      preferredTime: input.preferredTime || 'Today',
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.volunteerTasks.unshift(task);
    return task;
  }

  async acceptVolunteerTask(taskId: string, volunteerId: string): Promise<VolunteerTask> {
    const task = this.volunteerTasks.find((t) => t.id === taskId);
    if (!task) throw new NotFoundError('Volunteer task not found.');
    if (task.status !== 'open') throw new ConflictError('Task is already assigned or closed.');
    const volunteer = this.users.get(volunteerId);
    task.status = 'accepted';
    task.volunteerId = volunteerId;
    task.volunteerName = volunteer?.name;
    task.volunteerPhone = volunteer?.phone || '';
    task.acceptedAt = new Date().toISOString();
    return task;
  }

  async updateVolunteerTaskStatus(
    taskId: string,
    status: VolunteerTaskStatus,
    completionNotes?: string,
    incrementCompletedVolunteerId?: string
  ): Promise<VolunteerTask> {
    const task = this.volunteerTasks.find((t) => t.id === taskId);
    if (!task) throw new NotFoundError('Volunteer task not found.');

    const allowedNext = VALID_VOLUNTEER_TASK_TRANSITIONS[task.status] || [];
    if (!allowedNext.includes(status)) {
      throw new ConflictError(
        `Cannot change volunteer task status from '${task.status}' to '${status}'.`
      );
    }

    task.status = status;
    if (completionNotes) task.completionNotes = completionNotes;
    if (status === 'completed') task.completedAt = new Date().toISOString();
    if (status === 'completed' && incrementCompletedVolunteerId) {
      const vol = this.users.get(incrementCompletedVolunteerId);
      if (vol?.volunteerDetails) {
        vol.volunteerDetails.completedTasksCount += 1;
        vol.volunteerDetails.hoursContributed += 1;
      }
    }
    return task;
  }

  async createNotification(input: {
    userId: string;
    seniorId?: string;
    type: PersistedNotification['type'];
    severity: PersistedNotification['severity'];
    title: string;
    message: string;
  }): Promise<PersistedNotification> {
    const notif: PersistedNotification = {
      id: crypto.randomUUID(),
      userId: input.userId,
      seniorId: input.seniorId || null,
      type: input.type,
      severity: input.severity,
      title: input.title,
      message: input.message,
      isRead: false,
      readAt: null,
      createdAt: new Date().toISOString(),
    };
    this.notifications.unshift(notif);
    return notif;
  }

  async getNotificationsForUser(userId: string, limit: number = 50): Promise<PersistedNotification[]> {
    return this.notifications.filter((n) => n.userId === userId).slice(0, limit);
  }

  async markNotificationRead(userId: string, notificationId: string): Promise<boolean> {
    const n = this.notifications.find((item) => item.id === notificationId && item.userId === userId);
    if (!n) return false;
    n.isRead = true;
    n.readAt = new Date().toISOString();
    return true;
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    for (const n of this.notifications) {
      if (n.userId === userId && !n.isRead) {
        n.isRead = true;
        n.readAt = new Date().toISOString();
      }
    }
  }

  async generateDoctorSummary(seniorId: string): Promise<DoctorSummaryReport | null> {
    const senior = this.users.get(seniorId);
    if (!senior) return null;
    const [profile, meds, logs, checkInRows, sosRows] = await Promise.all([
      this.toUserProfile(senior),
      this.getMedicines(seniorId),
      this.getMedicationLogs(seniorId),
      this.getCheckIns(seniorId, 14),
      this.getSOSHistory(seniorId, 30),
    ]);
    const totalDosesScheduled = meds.reduce((s, m) => s + m.scheduleTimes.length * 7, 0);
    const totalDosesTaken = logs.filter((l) => l.status === 'taken').length;
    const totalDosesMissed = logs.filter((l) => l.status === 'skipped' || l.status === 'missed').length;
    const denom = totalDosesTaken + totalDosesMissed;
    return {
      senior: profile,
      dateGenerated: new Date().toISOString(),
      adherencePercentage: denom > 0 ? Math.min(100, Math.round((totalDosesTaken / denom) * 100)) : 100,
      totalDosesScheduled,
      totalDosesTaken,
      totalDosesMissed,
      activeMedicines: meds,
      recentLogs: logs.slice(0, 20),
      recentCheckIns: checkInRows,
      recentSOSCount: sosRows.length,
      doctorNotes: profile.doctorInfo?.notes,
    };
  }
}
