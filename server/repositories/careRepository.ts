import { and, desc, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';
import { getDb, AppDatabase } from '../../src/db/index';
import {
  careLinks,
  checkIns,
  DoctorInfoJson,
  emergencyContacts,
  familyPosts,
  inviteCodes,
  medicationLogs,
  medicines,
  notifications,
  sosAlerts,
  sosNotifications,
  userSessions,
  users,
  VolunteerDetailsJson,
  volunteerTasks,
} from '../../src/db/schema';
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
} from '../../src/types/index';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors';

export interface AuthUserRecord {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
  passwordHash: string;
  role: UserRole;
  language: 'en' | 'te' | 'hi';
  bloodGroup: string | null;
  chronicConditions: string[];
  allergies: string[];
  doctorInfo: DoctorInfoJson | null;
  volunteerDetails: VolunteerDetailsJson | null;
  isActive: boolean;
  createdAt: Date;
  lastActiveAt: Date | null;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface PersistedNotification {
  id: string;
  userId: string;
  seniorId?: string | null;
  type: 'sos' | 'missed_dose' | 'low_stock' | 'check_in' | 'volunteer' | 'family';
  severity: 'critical' | 'warning' | 'info' | 'success';
  title: string;
  message: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface CareRepository {
  // Users & Auth
  createUser(input: {
    email?: string | null;
    phone?: string | null;
    name: string;
    passwordHash: string;
    role: UserRole;
    language: 'en' | 'te' | 'hi';
    volunteerDetails?: VolunteerDetailsJson | null;
  }): Promise<AuthUserRecord>;
  findUserById(id: string): Promise<AuthUserRecord | null>;
  findUserByIdentifier(opts: { email?: string; phone?: string }): Promise<AuthUserRecord | null>;
  updateUserProfile(
    userId: string,
    updates: {
      name?: string;
      language?: 'en' | 'te' | 'hi';
      bloodGroup?: string | null;
      chronicConditions?: string[];
      allergies?: string[];
      doctorInfo?: DoctorInfoJson | null;
    }
  ): Promise<AuthUserRecord | null>;
  updateVolunteerAvailability(
    volunteerId: string,
    updates: {
      isAvailable?: boolean;
      radiusKm?: number;
      neighborhood?: string;
      baseLat?: number;
      baseLng?: number;
    }
  ): Promise<AuthUserRecord | null>;
  setVolunteerVerification(
    volunteerId: string,
    isVerified: boolean,
    badgeNumber?: string
  ): Promise<AuthUserRecord | null>;
  toUserProfile(user: AuthUserRecord): Promise<UserProfile>;

  // Sessions
  createSession(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    userAgent?: string;
    ipAddress?: string;
  }): Promise<SessionRecord>;
  findValidSessionWithUser(tokenHash: string): Promise<{ session: SessionRecord; user: AuthUserRecord } | null>;
  revokeSession(sessionId: string): Promise<void>;

  // Emergency Contacts
  getEmergencyContacts(seniorId: string): Promise<EmergencyContact[]>;
  addEmergencyContact(
    seniorId: string,
    contact: Omit<EmergencyContact, 'id'> & { email?: string; notifyViaEmail?: boolean }
  ): Promise<EmergencyContact>;
  deleteEmergencyContact(seniorId: string, contactId: string): Promise<boolean>;

  // Care Links & Invites
  isCaregiverLinkedToSenior(caregiverId: string, seniorId: string): Promise<boolean>;
  getCareLinksForCaregiver(caregiverId: string): Promise<CareLink[]>;
  getCareLinksForSenior(seniorId: string): Promise<CareLink[]>;
  revokeCareLink(linkId: string, actorUserId: string): Promise<boolean>;
  createInviteCode(seniorId: string, createdById: string, code: string, expiresAt: Date): Promise<InviteCode>;
  redeemInviteCode(code: string, caregiverId: string, relationship?: string): Promise<CareLink>;

  // Medicines & Logs
  getMedicines(seniorId: string): Promise<Medicine[]>;
  getMedicineById(id: string): Promise<Medicine | null>;
  addMedicine(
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
  ): Promise<Medicine>;
  updateMedicine(
    id: string,
    seniorId: string,
    updates: Partial<{
      name: string;
      dosage: string;
      scheduleTimes: string[];
      mealTiming: 'before' | 'after' | 'with' | 'any';
      instructions: string;
      purpose: string;
      color: string;
      shape: 'tablet' | 'capsule' | 'syrup' | 'injection' | 'drop';
      inventoryRemaining: number;
      refillThreshold: number;
      isActive: boolean;
    }>
  ): Promise<Medicine | null>;
  deleteMedicine(id: string, seniorId: string): Promise<boolean>;
  getMedicationLogs(seniorId: string, localDate?: string): Promise<MedicationLog[]>;
  upsertMedicationLog(input: {
    seniorId: string;
    medicineId: string;
    medicineName: string;
    dosage: string;
    scheduledTime: string;
    localDate: string;
    status: 'taken' | 'skipped' | 'delayed' | 'missed';
    notes?: string;
    loggedByUserId: string;
  }): Promise<MedicationLog>;

  // Check-ins
  getCheckIns(seniorId: string, limit?: number): Promise<CheckIn[]>;
  recordCheckIn(input: {
    seniorId: string;
    localDate: string;
    status: 'great' | 'okay' | 'unwell';
    note?: string;
    symptoms?: string[];
    caregiverAlerted: boolean;
  }): Promise<CheckIn>;

  // SOS Alerts & Dispatch Records
  getActiveSOSAlert(seniorId: string): Promise<SOSAlert | null>;
  getAllActiveSOSAlerts(): Promise<SOSAlert[]>;
  getSOSHistory(seniorId: string, limit?: number): Promise<SOSAlert[]>;
  getSOSAlertById(alertId: string): Promise<SOSAlert | null>;
  createSOSAlert(input: {
    seniorId: string;
    location: { lat: number; lng: number; accuracy?: number; address?: string };
    batteryLevel?: number;
  }): Promise<SOSAlert>;
  saveSOSDispatchResults(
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
  ): Promise<SOSAlert>;
  acknowledgeSOS(
    alertId: string,
    responder: { id: string; name: string; role: 'caregiver' | 'volunteer'; etaMinutes: number; message: string }
  ): Promise<SOSAlert | null>;
  cancelSOS(alertId: string, reason: string): Promise<SOSAlert | null>;
  updateSOSLocation(alertId: string, location: { lat: number; lng: number; batteryLevel?: number }): Promise<boolean>;

  // Family Feed
  getFamilyPosts(seniorId: string): Promise<FamilyPost[]>;
  getFamilyPostById(postId: string): Promise<FamilyPost | null>;
  addFamilyPost(input: {
    seniorId: string;
    authorId: string;
    authorRoleLabel: string;
    message: string;
    imageUrl?: string;
  }): Promise<FamilyPost>;
  toggleFamilyPostReaction(
    postId: string,
    actorUserId: string,
    emoji?: string
  ): Promise<FamilyPost | null>;

  // Volunteer Tasks
  getVolunteerTasks(filter?: {
    seniorId?: string;
    volunteerId?: string;
    status?: VolunteerTaskStatus;
  }): Promise<VolunteerTask[]>;
  getVolunteerTaskById(taskId: string): Promise<VolunteerTask | null>;
  createVolunteerTask(input: {
    seniorId: string;
    requestedById: string;
    requestedByRole: 'senior' | 'caregiver';
    category: VolunteerTaskCategory;
    title: string;
    description: string;
    urgency: VolunteerTaskUrgency;
    preferredTime?: string;
    neighborhood: string;
  }): Promise<VolunteerTask>;
  acceptVolunteerTask(taskId: string, volunteerId: string): Promise<VolunteerTask>;
  updateVolunteerTaskStatus(
    taskId: string,
    status: VolunteerTaskStatus,
    completionNotes?: string,
    incrementCompletedVolunteerId?: string
  ): Promise<VolunteerTask>;

  // Notifications
  createNotification(input: {
    userId: string;
    seniorId?: string;
    type: PersistedNotification['type'];
    severity: PersistedNotification['severity'];
    title: string;
    message: string;
  }): Promise<PersistedNotification>;
  getNotificationsForUser(userId: string, limit?: number): Promise<PersistedNotification[]>;
  markNotificationRead(userId: string, notificationId: string): Promise<boolean>;
  markAllNotificationsRead(userId: string): Promise<void>;

  // Doctor Summary
  generateDoctorSummary(seniorId: string): Promise<DoctorSummaryReport | null>;
}

const ACTIVE_SOS_STATUSES = ['triggered', 'delivering', 'delivered', 'partial_failure', 'failed', 'acknowledged'] as const;
const UNACKNOWLEDGED_SOS_STATUSES = ['triggered', 'delivering', 'delivered', 'partial_failure', 'failed'] as const;

export const VALID_VOLUNTEER_TASK_TRANSITIONS: Record<VolunteerTaskStatus, VolunteerTaskStatus[]> = {
  open: ['cancelled'],
  accepted: ['in_progress', 'completed', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export class PgCareRepository implements CareRepository {
  private get db(): AppDatabase {
    return getDb();
  }

  private mapUserRow(row: typeof users.$inferSelect): AuthUserRecord {
    return {
      id: row.id,
      email: row.email,
      phone: row.phone,
      name: row.name,
      passwordHash: row.passwordHash,
      role: row.role,
      language: row.language,
      bloodGroup: row.bloodGroup,
      chronicConditions: row.chronicConditions || [],
      allergies: row.allergies || [],
      doctorInfo: row.doctorInfo || null,
      volunteerDetails: row.volunteerDetails || null,
      isActive: row.isActive,
      createdAt: row.createdAt,
      lastActiveAt: row.lastActiveAt,
    };
  }

  async createUser(input: {
    email?: string | null;
    phone?: string | null;
    name: string;
    passwordHash: string;
    role: UserRole;
    language: 'en' | 'te' | 'hi';
    volunteerDetails?: VolunteerDetailsJson | null;
  }): Promise<AuthUserRecord> {
    const [created] = await this.db
      .insert(users)
      .values({
        email: input.email || null,
        phone: input.phone || null,
        name: input.name,
        passwordHash: input.passwordHash,
        role: input.role,
        language: input.language,
        volunteerDetails: input.volunteerDetails || null,
        lastActiveAt: new Date(),
      })
      .returning();

    return this.mapUserRow(created);
  }

  async findUserById(id: string): Promise<AuthUserRecord | null> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return row ? this.mapUserRow(row) : null;
  }

  async findUserByIdentifier(opts: { email?: string; phone?: string }): Promise<AuthUserRecord | null> {
    const conditions = [];
    if (opts.email) conditions.push(eq(users.email, opts.email));
    if (opts.phone) conditions.push(eq(users.phone, opts.phone));
    if (conditions.length === 0) return null;

    const whereClause = conditions.length === 1 ? conditions[0] : or(...conditions);
    const [row] = await this.db.select().from(users).where(whereClause).limit(1);
    return row ? this.mapUserRow(row) : null;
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
    const [updated] = await this.db
      .update(users)
      .set({
        ...updates,
        updatedAt: new Date(),
        lastActiveAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();

    return updated ? this.mapUserRow(updated) : null;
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
    const existing = await this.findUserById(volunteerId);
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

    const [updated] = await this.db
      .update(users)
      .set({
        volunteerDetails: nextDetails,
        updatedAt: new Date(),
        lastActiveAt: new Date(),
      })
      .where(eq(users.id, volunteerId))
      .returning();

    return updated ? this.mapUserRow(updated) : null;
  }

  async setVolunteerVerification(
    volunteerId: string,
    isVerified: boolean,
    badgeNumber?: string
  ): Promise<AuthUserRecord | null> {
    const existing = await this.findUserById(volunteerId);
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

    const [updated] = await this.db
      .update(users)
      .set({
        volunteerDetails: nextDetails,
        updatedAt: new Date(),
      })
      .where(eq(users.id, volunteerId))
      .returning();

    return updated ? this.mapUserRow(updated) : null;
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
    userAgent?: string;
    ipAddress?: string;
  }): Promise<SessionRecord> {
    const [session] = await this.db
      .insert(userSessions)
      .values({
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        userAgent: input.userAgent?.slice(0, 240) || null,
        ipAddress: input.ipAddress?.slice(0, 64) || null,
      })
      .returning();

    return {
      id: session.id,
      userId: session.userId,
      tokenHash: session.tokenHash,
      expiresAt: session.expiresAt,
      revokedAt: session.revokedAt,
    };
  }

  async findValidSessionWithUser(tokenHash: string): Promise<{ session: SessionRecord; user: AuthUserRecord } | null> {
    const now = new Date();
    const rows = await this.db
      .select({
        session: userSessions,
        user: users,
      })
      .from(userSessions)
      .innerJoin(users, eq(userSessions.userId, users.id))
      .where(
        and(
          eq(userSessions.tokenHash, tokenHash),
          isNull(userSessions.revokedAt),
          gt(userSessions.expiresAt, now),
          eq(users.isActive, true)
        )
      )
      .limit(1);

    if (rows.length === 0) return null;

    return {
      session: {
        id: rows[0].session.id,
        userId: rows[0].session.userId,
        tokenHash: rows[0].session.tokenHash,
        expiresAt: rows[0].session.expiresAt,
        revokedAt: rows[0].session.revokedAt,
      },
      user: this.mapUserRow(rows[0].user),
    };
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(eq(userSessions.id, sessionId));
  }

  async getEmergencyContacts(seniorId: string): Promise<EmergencyContact[]> {
    const rows = await this.db
      .select()
      .from(emergencyContacts)
      .where(eq(emergencyContacts.seniorId, seniorId))
      .orderBy(desc(emergencyContacts.isPrimary));

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      relationship: r.relationship,
      phone: r.phone,
      email: r.email || undefined,
      isPrimary: r.isPrimary,
      notifyViaSms: r.notifyViaSms,
      notifyViaEmail: r.notifyViaEmail,
      notifyViaCall: r.notifyViaCall,
    }));
  }

  async addEmergencyContact(
    seniorId: string,
    contact: Omit<EmergencyContact, 'id'> & { email?: string; notifyViaEmail?: boolean }
  ): Promise<EmergencyContact> {
    const [created] = await this.db
      .insert(emergencyContacts)
      .values({
        seniorId,
        name: contact.name,
        relationship: contact.relationship,
        phone: contact.phone,
        email: contact.email || null,
        isPrimary: contact.isPrimary,
        notifyViaSms: contact.notifyViaSms,
        notifyViaEmail: contact.notifyViaEmail ?? false,
        notifyViaCall: contact.notifyViaCall,
      })
      .returning();

    return {
      id: created.id,
      name: created.name,
      relationship: created.relationship,
      phone: created.phone,
      email: created.email || undefined,
      isPrimary: created.isPrimary,
      notifyViaSms: created.notifyViaSms,
      notifyViaEmail: created.notifyViaEmail,
      notifyViaCall: created.notifyViaCall,
    };
  }

  async deleteEmergencyContact(seniorId: string, contactId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(emergencyContacts)
      .where(and(eq(emergencyContacts.id, contactId), eq(emergencyContacts.seniorId, seniorId)))
      .returning({ id: emergencyContacts.id });
    return deleted.length > 0;
  }

  async isCaregiverLinkedToSenior(caregiverId: string, seniorId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: careLinks.id })
      .from(careLinks)
      .where(
        and(
          eq(careLinks.caregiverId, caregiverId),
          eq(careLinks.seniorId, seniorId),
          eq(careLinks.status, 'active')
        )
      )
      .limit(1);
    return rows.length > 0;
  }

  async getCareLinksForCaregiver(caregiverId: string): Promise<CareLink[]> {
    const links = await this.db
      .select()
      .from(careLinks)
      .where(and(eq(careLinks.caregiverId, caregiverId), eq(careLinks.status, 'active')));

    if (links.length === 0) return [];

    const userIds = Array.from(new Set(links.flatMap((l) => [l.seniorId, l.caregiverId])));
    const userRows = await this.db.select().from(users).where(inArray(users.id, userIds));
    const userMap = new Map(userRows.map((u) => [u.id, u]));

    return links.map((l) => {
      const senior = userMap.get(l.seniorId);
      const caregiver = userMap.get(l.caregiverId);
      return {
        id: l.id,
        seniorId: l.seniorId,
        seniorName: senior?.name || 'Senior',
        seniorPhone: senior?.phone || '',
        caregiverId: l.caregiverId,
        caregiverName: caregiver?.name || 'Caregiver',
        caregiverPhone: caregiver?.phone || '',
        status: l.status,
        linkedAt: l.linkedAt.toISOString(),
      };
    });
  }

  async getCareLinksForSenior(seniorId: string): Promise<CareLink[]> {
    const links = await this.db
      .select()
      .from(careLinks)
      .where(and(eq(careLinks.seniorId, seniorId), eq(careLinks.status, 'active')));

    if (links.length === 0) return [];

    const userIds = Array.from(new Set(links.flatMap((l) => [l.seniorId, l.caregiverId])));
    const userRows = await this.db.select().from(users).where(inArray(users.id, userIds));
    const userMap = new Map(userRows.map((u) => [u.id, u]));

    return links.map((l) => {
      const senior = userMap.get(l.seniorId);
      const caregiver = userMap.get(l.caregiverId);
      return {
        id: l.id,
        seniorId: l.seniorId,
        seniorName: senior?.name || 'Senior',
        seniorPhone: senior?.phone || '',
        caregiverId: l.caregiverId,
        caregiverName: caregiver?.name || 'Caregiver',
        caregiverPhone: caregiver?.phone || '',
        status: l.status,
        linkedAt: l.linkedAt.toISOString(),
      };
    });
  }

  async revokeCareLink(linkId: string, actorUserId: string): Promise<boolean> {
    const updated = await this.db
      .update(careLinks)
      .set({ status: 'revoked', revokedAt: new Date() })
      .where(
        and(
          eq(careLinks.id, linkId),
          or(eq(careLinks.seniorId, actorUserId), eq(careLinks.caregiverId, actorUserId))
        )
      )
      .returning({ id: careLinks.id });
    return updated.length > 0;
  }

  async createInviteCode(seniorId: string, createdById: string, code: string, expiresAt: Date): Promise<InviteCode> {
    const senior = await this.findUserById(seniorId);
    if (!senior || senior.role !== 'senior') {
      throw new NotFoundError('Senior profile not found.');
    }

    const [created] = await this.db
      .insert(inviteCodes)
      .values({
        code,
        seniorId,
        createdById,
        expiresAt,
      })
      .returning();

    return {
      code: created.code,
      seniorId: created.seniorId,
      seniorName: senior.name,
      createdAt: created.createdAt.toISOString(),
      expiresAt: created.expiresAt.toISOString(),
      isUsed: Boolean(created.usedAt),
      usedByCaregiverId: created.usedByCaregiverId || undefined,
    };
  }

  async redeemInviteCode(code: string, caregiverId: string, relationship?: string): Promise<CareLink> {
    const normalized = code.trim().toUpperCase();

    return this.db.transaction(async (tx) => {
      const caregiver = await tx
        .select()
        .from(users)
        .where(eq(users.id, caregiverId))
        .limit(1);

      if (caregiver.length === 0 || caregiver[0].role !== 'caregiver') {
        throw new ForbiddenError('Only a caregiver account can redeem an invite code.');
      }

      const now = new Date();
      // Atomically claim an unused, non-expired invite code in one statement
      const [claimedInvite] = await tx
        .update(inviteCodes)
        .set({
          usedAt: now,
          usedByCaregiverId: caregiverId,
        })
        .where(
          and(
            eq(inviteCodes.code, normalized),
            isNull(inviteCodes.usedAt),
            gt(inviteCodes.expiresAt, now)
          )
        )
        .returning();

      if (!claimedInvite) {
        const [existingInvite] = await tx
          .select()
          .from(inviteCodes)
          .where(eq(inviteCodes.code, normalized))
          .limit(1);

        if (!existingInvite) throw new NotFoundError('Invalid invite code.');
        if (existingInvite.usedAt) throw new ConflictError('This invite code has already been redeemed.');
        throw new ConflictError('Invite code has expired. Please request a new code.');
      }

      if (claimedInvite.seniorId === caregiverId) {
        throw new ConflictError('Cannot link a caregiver account to itself.');
      }

      const [senior] = await tx
        .select()
        .from(users)
        .where(eq(users.id, claimedInvite.seniorId))
        .limit(1);

      if (!senior) {
        throw new NotFoundError('Senior profile for this invite code no longer exists.');
      }

      const [link] = await tx
        .insert(careLinks)
        .values({
          seniorId: senior.id,
          caregiverId: caregiver[0].id,
          relationship: relationship || 'Family Caregiver',
          status: 'active',
        })
        .onConflictDoUpdate({
          target: [careLinks.seniorId, careLinks.caregiverId],
          set: {
            status: 'active',
            revokedAt: null,
            relationship: relationship || 'Family Caregiver',
          },
        })
        .returning();

      return {
        id: link.id,
        seniorId: senior.id,
        seniorName: senior.name,
        seniorPhone: senior.phone || '',
        caregiverId: caregiver[0].id,
        caregiverName: caregiver[0].name,
        caregiverPhone: caregiver[0].phone || '',
        status: link.status,
        linkedAt: link.linkedAt.toISOString(),
      };
    });
  }

  private mapMedicineRow(row: typeof medicines.$inferSelect): Medicine {
    return {
      id: row.id,
      seniorId: row.seniorId,
      name: row.name,
      dosage: row.dosage,
      scheduleTimes: row.scheduleTimes,
      mealTiming: row.mealTiming,
      instructions: row.instructions || undefined,
      purpose: row.purpose || undefined,
      color: row.color || undefined,
      shape: row.shape || undefined,
      inventoryRemaining: row.inventoryRemaining,
      refillThreshold: row.refillThreshold,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async getMedicines(seniorId: string): Promise<Medicine[]> {
    const rows = await this.db
      .select()
      .from(medicines)
      .where(and(eq(medicines.seniorId, seniorId), eq(medicines.isActive, true)));
    return rows.map((r) => this.mapMedicineRow(r));
  }

  async getMedicineById(id: string): Promise<Medicine | null> {
    const [row] = await this.db.select().from(medicines).where(eq(medicines.id, id)).limit(1);
    return row ? this.mapMedicineRow(row) : null;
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
    const [created] = await this.db
      .insert(medicines)
      .values({
        seniorId,
        createdById,
        name: input.name,
        dosage: input.dosage,
        scheduleTimes: input.scheduleTimes,
        mealTiming: input.mealTiming,
        instructions: input.instructions || null,
        purpose: input.purpose || null,
        color: input.color || '#10B981',
        shape: input.shape || 'tablet',
        inventoryRemaining: input.inventoryRemaining,
        refillThreshold: input.refillThreshold,
        isActive: true,
      })
      .returning();

    return this.mapMedicineRow(created);
  }

  async updateMedicine(
    id: string,
    seniorId: string,
    updates: Partial<{
      name: string;
      dosage: string;
      scheduleTimes: string[];
      mealTiming: 'before' | 'after' | 'with' | 'any';
      instructions: string;
      purpose: string;
      color: string;
      shape: 'tablet' | 'capsule' | 'syrup' | 'injection' | 'drop';
      inventoryRemaining: number;
      refillThreshold: number;
      isActive: boolean;
    }>
  ): Promise<Medicine | null> {
    const [updated] = await this.db
      .update(medicines)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(and(eq(medicines.id, id), eq(medicines.seniorId, seniorId)))
      .returning();

    return updated ? this.mapMedicineRow(updated) : null;
  }

  async deleteMedicine(id: string, seniorId: string): Promise<boolean> {
    const updated = await this.db
      .update(medicines)
      .set({ isActive: false, updatedAt: new Date() })
      .where(and(eq(medicines.id, id), eq(medicines.seniorId, seniorId)))
      .returning({ id: medicines.id });
    return updated.length > 0;
  }

  async getMedicationLogs(seniorId: string, localDate?: string): Promise<MedicationLog[]> {
    const whereClause = localDate
      ? and(eq(medicationLogs.seniorId, seniorId), eq(medicationLogs.localDate, localDate))
      : eq(medicationLogs.seniorId, seniorId);

    const rows = await this.db
      .select()
      .from(medicationLogs)
      .where(whereClause)
      .orderBy(desc(medicationLogs.recordedAt));

    return rows.map((r) => ({
      id: r.id,
      seniorId: r.seniorId,
      medicineId: r.medicineId,
      medicineName: r.medicineName,
      dosage: r.dosage,
      scheduledTime: r.scheduledTime,
      recordedAt: r.recordedAt.toISOString(),
      localDate: r.localDate,
      status: r.status,
      notes: r.notes || undefined,
    }));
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
    return this.db.transaction(async (tx) => {
      // Lock the parent medicine row first so concurrent dose logs serialize and never double-decrement
      await tx
        .select({ id: medicines.id })
        .from(medicines)
        .where(and(eq(medicines.id, input.medicineId), eq(medicines.seniorId, input.seniorId)))
        .for('update');

      const [existing] = await tx
        .select()
        .from(medicationLogs)
        .where(
          and(
            eq(medicationLogs.seniorId, input.seniorId),
            eq(medicationLogs.medicineId, input.medicineId),
            eq(medicationLogs.scheduledTime, input.scheduledTime),
            eq(medicationLogs.localDate, input.localDate)
          )
        )
        .limit(1);

      const wasTakenBefore = existing?.status === 'taken';

      const [saved] = await tx
        .insert(medicationLogs)
        .values({
          seniorId: input.seniorId,
          medicineId: input.medicineId,
          medicineName: input.medicineName,
          dosage: input.dosage,
          scheduledTime: input.scheduledTime,
          localDate: input.localDate,
          status: input.status,
          notes: input.notes || null,
          loggedByUserId: input.loggedByUserId,
          recordedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [
            medicationLogs.seniorId,
            medicationLogs.medicineId,
            medicationLogs.scheduledTime,
            medicationLogs.localDate,
          ],
          set: {
            status: input.status,
            notes: input.notes || null,
            loggedByUserId: input.loggedByUserId,
            recordedAt: new Date(),
          },
        })
        .returning();

      if (input.status === 'taken' && !wasTakenBefore) {
        await tx
          .update(medicines)
          .set({
            inventoryRemaining: sql`GREATEST(0, ${medicines.inventoryRemaining} - 1)`,
            updatedAt: new Date(),
          })
          .where(and(eq(medicines.id, input.medicineId), eq(medicines.seniorId, input.seniorId)));
      }

      return {
        id: saved.id,
        seniorId: saved.seniorId,
        medicineId: saved.medicineId,
        medicineName: saved.medicineName,
        dosage: saved.dosage,
        scheduledTime: saved.scheduledTime,
        recordedAt: saved.recordedAt.toISOString(),
        localDate: saved.localDate,
        status: saved.status,
        notes: saved.notes || undefined,
      };
    });
  }

  async getCheckIns(seniorId: string, limit: number = 14): Promise<CheckIn[]> {
    const rows = await this.db
      .select()
      .from(checkIns)
      .where(eq(checkIns.seniorId, seniorId))
      .orderBy(desc(checkIns.recordedAt))
      .limit(limit);

    return rows.map((r) => ({
      id: r.id,
      seniorId: r.seniorId,
      localDate: r.localDate,
      timestamp: r.recordedAt.toISOString(),
      status: r.status,
      note: r.note || undefined,
      symptoms: r.symptoms,
      caregiverAlerted: r.caregiverAlerted,
    }));
  }

  async recordCheckIn(input: {
    seniorId: string;
    localDate: string;
    status: 'great' | 'okay' | 'unwell';
    note?: string;
    symptoms?: string[];
    caregiverAlerted: boolean;
  }): Promise<CheckIn> {
    const [created] = await this.db
      .insert(checkIns)
      .values({
        seniorId: input.seniorId,
        localDate: input.localDate,
        status: input.status,
        note: input.note || null,
        symptoms: input.symptoms || [],
        caregiverAlerted: input.caregiverAlerted,
      })
      .returning();

    return {
      id: created.id,
      seniorId: created.seniorId,
      localDate: created.localDate,
      timestamp: created.recordedAt.toISOString(),
      status: created.status,
      note: created.note || undefined,
      symptoms: created.symptoms,
      caregiverAlerted: created.caregiverAlerted,
    };
  }

  private async hydrateSOSAlerts(rows: Array<typeof sosAlerts.$inferSelect>): Promise<SOSAlert[]> {
    if (rows.length === 0) return [];
    const alertIds = rows.map((r) => r.id);
    const userIds = Array.from(
      new Set(
        rows.flatMap((r) => (r.acknowledgedById ? [r.seniorId, r.acknowledgedById] : [r.seniorId]))
      )
    );

    const [userRows, notifRows] = await Promise.all([
      this.db.select().from(users).where(inArray(users.id, userIds)),
      this.db.select().from(sosNotifications).where(inArray(sosNotifications.sosAlertId, alertIds)),
    ]);

    const userMap = new Map(userRows.map((u) => [u.id, u]));
    const notifMap = new Map<string, ContactNotificationStatus[]>();
    for (const n of notifRows) {
      const list = notifMap.get(n.sosAlertId) || [];
      list.push({
        name: n.recipientName,
        phone: n.recipientPhone,
        channel: n.channel,
        status: n.status,
        provider: n.provider,
        providerMessageId: n.providerMessageId || undefined,
        errorMessage: n.errorMessage || undefined,
        timestamp: n.attemptedAt.toISOString(),
      });
      notifMap.set(n.sosAlertId, list);
    }

    return rows.map((r) => {
      const senior = userMap.get(r.seniorId);
      const ackUser = r.acknowledgedById ? userMap.get(r.acknowledgedById) : undefined;
      return {
        id: r.id,
        seniorId: r.seniorId,
        seniorName: senior?.name || 'Senior',
        seniorPhone: senior?.phone || '',
        timestamp: r.createdAt.toISOString(),
        status: r.status,
        location: {
          lat: r.latitude,
          lng: r.longitude,
          accuracy: r.accuracy ?? undefined,
          address: r.address || undefined,
        },
        batteryLevel: r.batteryLevel ?? undefined,
        contactsNotified: notifMap.get(r.id) || [],
        caregiverAcknowledgment:
          r.acknowledgedById && r.acknowledgedAt
            ? {
                caregiverId: r.acknowledgedById,
                caregiverName: ackUser?.name || 'Responder',
                responderRole: r.acknowledgedRole || 'caregiver',
                timestamp: r.acknowledgedAt.toISOString(),
                message: r.acknowledgmentMessage || undefined,
                etaMinutes: r.etaMinutes ?? undefined,
              }
            : undefined,
        cancellationReason: r.cancellationReason || undefined,
        resolvedAt: r.resolvedAt?.toISOString(),
      };
    });
  }

  async getActiveSOSAlert(seniorId: string): Promise<SOSAlert | null> {
    const rows = await this.db
      .select()
      .from(sosAlerts)
      .where(
        and(
          eq(sosAlerts.seniorId, seniorId),
          inArray(sosAlerts.status, [...ACTIVE_SOS_STATUSES])
        )
      )
      .orderBy(desc(sosAlerts.createdAt))
      .limit(1);

    const hydrated = await this.hydrateSOSAlerts(rows);
    return hydrated[0] || null;
  }

  async getAllActiveSOSAlerts(): Promise<SOSAlert[]> {
    const rows = await this.db
      .select()
      .from(sosAlerts)
      .where(inArray(sosAlerts.status, [...ACTIVE_SOS_STATUSES]))
      .orderBy(desc(sosAlerts.createdAt))
      .limit(25);

    return this.hydrateSOSAlerts(rows);
  }

  async getSOSHistory(seniorId: string, limit: number = 25): Promise<SOSAlert[]> {
    const rows = await this.db
      .select()
      .from(sosAlerts)
      .where(eq(sosAlerts.seniorId, seniorId))
      .orderBy(desc(sosAlerts.createdAt))
      .limit(limit);

    return this.hydrateSOSAlerts(rows);
  }

  async getSOSAlertById(alertId: string): Promise<SOSAlert | null> {
    const rows = await this.db.select().from(sosAlerts).where(eq(sosAlerts.id, alertId)).limit(1);
    const hydrated = await this.hydrateSOSAlerts(rows);
    return hydrated[0] || null;
  }

  async createSOSAlert(input: {
    seniorId: string;
    location: { lat: number; lng: number; accuracy?: number; address?: string };
    batteryLevel?: number;
  }): Promise<SOSAlert> {
    // Prevent duplicate active emergency alerts for the same senior
    const existing = await this.getActiveSOSAlert(input.seniorId);
    if (existing) {
      return existing;
    }

    const [created] = await this.db
      .insert(sosAlerts)
      .values({
        seniorId: input.seniorId,
        status: 'delivering',
        latitude: input.location.lat,
        longitude: input.location.lng,
        accuracy: input.location.accuracy ?? null,
        address: input.location.address || null,
        batteryLevel: input.batteryLevel ?? null,
      })
      .returning();

    const hydrated = await this.hydrateSOSAlerts([created]);
    return hydrated[0];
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
    if (deliveries.length > 0) {
      await this.db.insert(sosNotifications).values(
        deliveries.map((d) => ({
          sosAlertId: alertId,
          contactId: d.contactId || null,
          recipientName: d.recipientName,
          recipientPhone: d.recipientPhone,
          recipientEmail: d.recipientEmail || null,
          channel: d.channel,
          provider: d.provider,
          providerMessageId: d.providerMessageId || null,
          status: d.status,
          errorMessage: d.errorMessage || null,
        }))
      );
    }

    await this.db
      .update(sosAlerts)
      .set({ status: overallStatus })
      .where(eq(sosAlerts.id, alertId));

    const updated = await this.getSOSAlertById(alertId);
    if (!updated) throw new NotFoundError('SOS alert not found after dispatch.');
    return updated;
  }

  async acknowledgeSOS(
    alertId: string,
    responder: { id: string; name: string; role: 'caregiver' | 'volunteer'; etaMinutes: number; message: string }
  ): Promise<SOSAlert | null> {
    const [updated] = await this.db
      .update(sosAlerts)
      .set({
        status: 'acknowledged',
        acknowledgedById: responder.id,
        acknowledgedRole: responder.role,
        etaMinutes: responder.etaMinutes,
        acknowledgmentMessage: responder.message,
        acknowledgedAt: new Date(),
      })
      .where(and(eq(sosAlerts.id, alertId), inArray(sosAlerts.status, [...UNACKNOWLEDGED_SOS_STATUSES])))
      .returning();

    if (!updated) return null;
    return this.getSOSAlertById(updated.id);
  }

  async cancelSOS(alertId: string, reason: string): Promise<SOSAlert | null> {
    const [updated] = await this.db
      .update(sosAlerts)
      .set({
        status: 'cancelled',
        cancellationReason: reason,
        resolvedAt: new Date(),
      })
      .where(and(eq(sosAlerts.id, alertId), inArray(sosAlerts.status, [...ACTIVE_SOS_STATUSES])))
      .returning();

    if (!updated) return this.getSOSAlertById(alertId);
    return this.getSOSAlertById(updated.id);
  }

  async updateSOSLocation(
    alertId: string,
    location: { lat: number; lng: number; batteryLevel?: number }
  ): Promise<boolean> {
    const updated = await this.db
      .update(sosAlerts)
      .set({
        latitude: location.lat,
        longitude: location.lng,
        ...(location.batteryLevel !== undefined ? { batteryLevel: location.batteryLevel } : {}),
      })
      .where(and(eq(sosAlerts.id, alertId), inArray(sosAlerts.status, [...ACTIVE_SOS_STATUSES])))
      .returning({ id: sosAlerts.id });
    return updated.length > 0;
  }

  async getFamilyPosts(seniorId: string): Promise<FamilyPost[]> {
    const rows = await this.db
      .select({
        post: familyPosts,
        authorName: users.name,
      })
      .from(familyPosts)
      .innerJoin(users, eq(familyPosts.authorId, users.id))
      .where(eq(familyPosts.seniorId, seniorId))
      .orderBy(desc(familyPosts.createdAt))
      .limit(50);

    return rows.map((r) => ({
      id: r.post.id,
      seniorId: r.post.seniorId,
      authorId: r.post.authorId,
      authorName: r.authorName,
      authorRole: r.post.authorRoleLabel,
      message: r.post.message,
      imageUrl: r.post.imageUrl || undefined,
      createdAt: r.post.createdAt.toISOString(),
      reactions: r.post.reactions,
    }));
  }

  async getFamilyPostById(postId: string): Promise<FamilyPost | null> {
    const rows = await this.db
      .select({
        post: familyPosts,
        authorName: users.name,
      })
      .from(familyPosts)
      .innerJoin(users, eq(familyPosts.authorId, users.id))
      .where(eq(familyPosts.id, postId))
      .limit(1);

    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      id: r.post.id,
      seniorId: r.post.seniorId,
      authorId: r.post.authorId,
      authorName: r.authorName,
      authorRole: r.post.authorRoleLabel,
      message: r.post.message,
      imageUrl: r.post.imageUrl || undefined,
      createdAt: r.post.createdAt.toISOString(),
      reactions: r.post.reactions,
    };
  }

  async addFamilyPost(input: {
    seniorId: string;
    authorId: string;
    authorRoleLabel: string;
    message: string;
    imageUrl?: string;
  }): Promise<FamilyPost> {
    const [created] = await this.db
      .insert(familyPosts)
      .values({
        seniorId: input.seniorId,
        authorId: input.authorId,
        authorRoleLabel: input.authorRoleLabel,
        message: input.message,
        imageUrl: input.imageUrl || null,
        reactions: [],
      })
      .returning();

    const author = await this.findUserById(input.authorId);

    return {
      id: created.id,
      seniorId: created.seniorId,
      authorId: created.authorId,
      authorName: author?.name || 'Family Member',
      authorRole: created.authorRoleLabel,
      message: created.message,
      imageUrl: created.imageUrl || undefined,
      createdAt: created.createdAt.toISOString(),
      reactions: created.reactions,
    };
  }

  async toggleFamilyPostReaction(
    postId: string,
    actorUserId: string,
    emoji: string = '❤️'
  ): Promise<FamilyPost | null> {
    const updatedPostId = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(familyPosts)
        .where(eq(familyPosts.id, postId))
        .for('update')
        .limit(1);
      if (!row) return null;

      const marker = `${emoji}:${actorUserId}`;
      const current = row.reactions || [];
      const hasMarker = current.includes(marker);
      const nextReactions = hasMarker
        ? current.filter((item) => item !== marker)
        : [...current, marker];

      await tx
        .update(familyPosts)
        .set({ reactions: nextReactions })
        .where(eq(familyPosts.id, postId));

      return row.id;
    });

    if (!updatedPostId) return null;
    return this.getFamilyPostById(updatedPostId);
  }

  private async hydrateVolunteerTasks(rows: Array<typeof volunteerTasks.$inferSelect>): Promise<VolunteerTask[]> {
    if (rows.length === 0) return [];
    const userIds = Array.from(
      new Set(rows.flatMap((r) => (r.volunteerId ? [r.seniorId, r.volunteerId] : [r.seniorId])))
    );
    const userRows = await this.db.select().from(users).where(inArray(users.id, userIds));
    const userMap = new Map(userRows.map((u) => [u.id, u]));

    return rows.map((r) => {
      const senior = userMap.get(r.seniorId);
      const volunteer = r.volunteerId ? userMap.get(r.volunteerId) : undefined;
      return {
        id: r.id,
        seniorId: r.seniorId,
        seniorName: senior?.name || 'Senior',
        seniorPhone: senior?.phone || '',
        neighborhood: r.neighborhood,
        requestedById: r.requestedById,
        requestedByRole: r.requestedByRole,
        category: r.category,
        title: r.title,
        description: r.description,
        urgency: r.urgency,
        preferredTime: r.preferredTime || undefined,
        status: r.status,
        volunteerId: r.volunteerId || undefined,
        volunteerName: volunteer?.name || undefined,
        volunteerPhone: volunteer?.phone || undefined,
        completionNotes: r.completionNotes || undefined,
        createdAt: r.createdAt.toISOString(),
        acceptedAt: r.acceptedAt?.toISOString(),
        completedAt: r.completedAt?.toISOString(),
      };
    });
  }

  async getVolunteerTasks(filter?: {
    seniorId?: string;
    volunteerId?: string;
    status?: VolunteerTaskStatus;
  }): Promise<VolunteerTask[]> {
    const conditions = [];
    if (filter?.seniorId) conditions.push(eq(volunteerTasks.seniorId, filter.seniorId));
    if (filter?.volunteerId) conditions.push(eq(volunteerTasks.volunteerId, filter.volunteerId));
    if (filter?.status) conditions.push(eq(volunteerTasks.status, filter.status));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const rows = await this.db
      .select()
      .from(volunteerTasks)
      .where(whereClause)
      .orderBy(desc(volunteerTasks.createdAt))
      .limit(100);

    return this.hydrateVolunteerTasks(rows);
  }

  async getVolunteerTaskById(taskId: string): Promise<VolunteerTask | null> {
    const rows = await this.db
      .select()
      .from(volunteerTasks)
      .where(eq(volunteerTasks.id, taskId))
      .limit(1);
    const hydrated = await this.hydrateVolunteerTasks(rows);
    return hydrated[0] || null;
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
    const [created] = await this.db
      .insert(volunteerTasks)
      .values({
        seniorId: input.seniorId,
        requestedById: input.requestedById,
        requestedByRole: input.requestedByRole,
        category: input.category,
        title: input.title,
        description: input.description,
        urgency: input.urgency,
        preferredTime: input.preferredTime || 'Today',
        neighborhood: input.neighborhood,
        status: 'open',
      })
      .returning();

    const hydrated = await this.hydrateVolunteerTasks([created]);
    return hydrated[0];
  }

  async acceptVolunteerTask(taskId: string, volunteerId: string): Promise<VolunteerTask> {
    const updated = await this.db
      .update(volunteerTasks)
      .set({
        status: 'accepted',
        volunteerId,
        acceptedAt: new Date(),
      })
      .where(and(eq(volunteerTasks.id, taskId), eq(volunteerTasks.status, 'open')))
      .returning();

    if (updated.length === 0) {
      const exists = await this.getVolunteerTaskById(taskId);
      if (!exists) throw new NotFoundError('Volunteer task not found.');
      throw new ConflictError('Task is already assigned or closed.');
    }

    const hydrated = await this.hydrateVolunteerTasks(updated);
    return hydrated[0];
  }

  async updateVolunteerTaskStatus(
    taskId: string,
    status: VolunteerTaskStatus,
    completionNotes?: string,
    incrementCompletedVolunteerId?: string
  ): Promise<VolunteerTask> {
    const existing = await this.getVolunteerTaskById(taskId);
    if (!existing) {
      throw new NotFoundError('Volunteer task not found.');
    }

    const allowedNext = VALID_VOLUNTEER_TASK_TRANSITIONS[existing.status] || [];
    if (!allowedNext.includes(status)) {
      throw new ConflictError(
        `Cannot change volunteer task status from '${existing.status}' to '${status}'.`
      );
    }

    const updated = await this.db
      .update(volunteerTasks)
      .set({
        status,
        ...(completionNotes ? { completionNotes } : {}),
        ...(status === 'completed' ? { completedAt: new Date() } : {}),
      })
      .where(and(eq(volunteerTasks.id, taskId), eq(volunteerTasks.status, existing.status)))
      .returning();

    if (updated.length === 0) {
      throw new ConflictError('Volunteer task was updated concurrently. Please refresh and try again.');
    }

    if (status === 'completed' && incrementCompletedVolunteerId) {
      const vol = await this.findUserById(incrementCompletedVolunteerId);
      if (vol && vol.volunteerDetails) {
        const nextDetails: VolunteerDetailsJson = {
          ...vol.volunteerDetails,
          completedTasksCount: vol.volunteerDetails.completedTasksCount + 1,
          hoursContributed: vol.volunteerDetails.hoursContributed + 1,
        };
        await this.db
          .update(users)
          .set({ volunteerDetails: nextDetails, updatedAt: new Date() })
          .where(eq(users.id, incrementCompletedVolunteerId));
      }
    }

    const hydrated = await this.hydrateVolunteerTasks(updated);
    return hydrated[0];
  }

  async createNotification(input: {
    userId: string;
    seniorId?: string;
    type: PersistedNotification['type'];
    severity: PersistedNotification['severity'];
    title: string;
    message: string;
  }): Promise<PersistedNotification> {
    const [created] = await this.db
      .insert(notifications)
      .values({
        userId: input.userId,
        seniorId: input.seniorId || null,
        type: input.type,
        severity: input.severity,
        title: input.title,
        message: input.message,
      })
      .returning();

    return {
      id: created.id,
      userId: created.userId,
      seniorId: created.seniorId,
      type: created.type,
      severity: created.severity,
      title: created.title,
      message: created.message,
      isRead: created.isRead,
      readAt: created.readAt?.toISOString() || null,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async getNotificationsForUser(userId: string, limit: number = 50): Promise<PersistedNotification[]> {
    const rows = await this.db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit);

    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      seniorId: r.seniorId,
      type: r.type,
      severity: r.severity,
      title: r.title,
      message: r.message,
      isRead: r.isRead,
      readAt: r.readAt?.toISOString() || null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async markNotificationRead(userId: string, notificationId: string): Promise<boolean> {
    const updated = await this.db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
      .returning({ id: notifications.id });
    return updated.length > 0;
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    await this.db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));
  }

  async generateDoctorSummary(seniorId: string): Promise<DoctorSummaryReport | null> {
    const seniorUser = await this.findUserById(seniorId);
    if (!seniorUser) return null;

    const [seniorProfile, meds, logs, checkInRows, sosRows] = await Promise.all([
      this.toUserProfile(seniorUser),
      this.getMedicines(seniorId),
      this.getMedicationLogs(seniorId),
      this.getCheckIns(seniorId, 14),
      this.getSOSHistory(seniorId, 30),
    ]);

    const totalDosesScheduled = meds.reduce((sum, m) => sum + m.scheduleTimes.length * 7, 0);
    const totalDosesTaken = logs.filter((l) => l.status === 'taken').length;
    const totalDosesMissed = logs.filter((l) => l.status === 'skipped' || l.status === 'missed').length;
    const denominator = totalDosesTaken + totalDosesMissed;
    const adherencePercentage =
      denominator > 0 ? Math.min(100, Math.round((totalDosesTaken / denominator) * 100)) : 100;

    return {
      senior: seniorProfile,
      dateGenerated: new Date().toISOString(),
      adherencePercentage,
      totalDosesScheduled,
      totalDosesTaken,
      totalDosesMissed,
      activeMedicines: meds,
      recentLogs: logs.slice(0, 20),
      recentCheckIns: checkInRows,
      recentSOSCount: sosRows.length,
      doctorNotes: seniorProfile.doctorInfo?.notes,
    };
  }
}
