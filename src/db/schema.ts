import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export interface DoctorInfoJson {
  name: string;
  specialty: string;
  hospital: string;
  phone: string;
  nextAppointment?: string;
  notes?: string;
}

export interface VolunteerDetailsJson {
  isVerified: boolean;
  badgeNumber?: string;
  neighborhood: string;
  radiusKm: number;
  baseLat?: number;
  baseLng?: number;
  skills: string[];
  isAvailable: boolean;
  completedTasksCount: number;
  hoursContributed: number;
}

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: text('email').unique(),
    phone: text('phone').unique(),
    name: text('name').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').$type<'senior' | 'caregiver' | 'volunteer'>().notNull(),
    language: text('language').$type<'en' | 'te' | 'hi'>().notNull().default('en'),
    bloodGroup: text('blood_group'),
    chronicConditions: jsonb('chronic_conditions').$type<string[]>().notNull().default([]),
    allergies: jsonb('allergies').$type<string[]>().notNull().default([]),
    doctorInfo: jsonb('doctor_info').$type<DoctorInfoJson | null>(),
    volunteerDetails: jsonb('volunteer_details').$type<VolunteerDetailsJson | null>(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }),
  },
  (table) => [index('users_role_idx').on(table.role)]
);

export const userSessions = pgTable(
  'user_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    userAgent: text('user_agent'),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('user_sessions_user_id_idx').on(table.userId),
    index('user_sessions_expires_at_idx').on(table.expiresAt),
  ]
);

export const emergencyContacts = pgTable(
  'emergency_contacts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    seniorId: uuid('senior_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    relationship: text('relationship').notNull(),
    phone: text('phone').notNull(),
    email: text('email'),
    isPrimary: boolean('is_primary').notNull().default(false),
    notifyViaSms: boolean('notify_via_sms').notNull().default(true),
    notifyViaEmail: boolean('notify_via_email').notNull().default(false),
    notifyViaCall: boolean('notify_via_call').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('emergency_contacts_senior_id_idx').on(table.seniorId)]
);

export const careLinks = pgTable(
  'care_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    seniorId: uuid('senior_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    caregiverId: uuid('caregiver_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    relationship: text('relationship').notNull().default('Family Caregiver'),
    status: text('status').$type<'active' | 'revoked'>().notNull().default('active'),
    linkedAt: timestamp('linked_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('care_links_senior_caregiver_uidx').on(table.seniorId, table.caregiverId),
    index('care_links_caregiver_idx').on(table.caregiverId),
  ]
);

export const inviteCodes = pgTable(
  'invite_codes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    seniorId: uuid('senior_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdById: uuid('created_by_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    usedByCaregiverId: uuid('used_by_caregiver_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('invite_codes_senior_idx').on(table.seniorId)]
);

export const medicines = pgTable(
  'medicines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    seniorId: uuid('senior_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdById: uuid('created_by_id').references(() => users.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    dosage: text('dosage').notNull(),
    scheduleTimes: jsonb('schedule_times').$type<string[]>().notNull(),
    mealTiming: text('meal_timing').$type<'before' | 'after' | 'with' | 'any'>().notNull().default('after'),
    instructions: text('instructions'),
    purpose: text('purpose'),
    color: text('color').default('#10B981'),
    shape: text('shape').$type<'tablet' | 'capsule' | 'syrup' | 'injection' | 'drop'>().default('tablet'),
    inventoryRemaining: integer('inventory_remaining').notNull().default(30),
    refillThreshold: integer('refill_threshold').notNull().default(5),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('medicines_senior_active_idx').on(table.seniorId, table.isActive)]
);

export const medicationLogs = pgTable(
  'medication_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    seniorId: uuid('senior_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    medicineId: uuid('medicine_id')
      .notNull()
      .references(() => medicines.id, { onDelete: 'cascade' }),
    medicineName: text('medicine_name').notNull(),
    dosage: text('dosage').notNull(),
    scheduledTime: text('scheduled_time').notNull(),
    localDate: text('local_date').notNull(),
    status: text('status').$type<'taken' | 'skipped' | 'delayed' | 'missed'>().notNull(),
    notes: text('notes'),
    loggedByUserId: uuid('logged_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('medication_logs_unique_dose_uidx').on(
      table.seniorId,
      table.medicineId,
      table.scheduledTime,
      table.localDate
    ),
    index('medication_logs_senior_date_idx').on(table.seniorId, table.localDate),
  ]
);

export const sosAlerts = pgTable(
  'sos_alerts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    seniorId: uuid('senior_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status')
      .$type<
        | 'triggered'
        | 'delivering'
        | 'delivered'
        | 'partial_failure'
        | 'failed'
        | 'acknowledged'
        | 'resolved'
        | 'cancelled'
      >()
      .notNull()
      .default('triggered'),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    accuracy: doublePrecision('accuracy'),
    address: text('address'),
    batteryLevel: integer('battery_level'),
    acknowledgedById: uuid('acknowledged_by_id').references(() => users.id, { onDelete: 'set null' }),
    acknowledgedRole: text('acknowledged_role').$type<'caregiver' | 'volunteer'>(),
    etaMinutes: integer('eta_minutes'),
    acknowledgmentMessage: text('acknowledgment_message'),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
    cancellationReason: text('cancellation_reason'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('sos_alerts_senior_status_idx').on(table.seniorId, table.status)]
);

export const sosNotifications = pgTable(
  'sos_notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sosAlertId: uuid('sos_alert_id')
      .notNull()
      .references(() => sosAlerts.id, { onDelete: 'cascade' }),
    contactId: uuid('contact_id').references(() => emergencyContacts.id, { onDelete: 'set null' }),
    recipientName: text('recipient_name').notNull(),
    recipientPhone: text('recipient_phone').notNull(),
    recipientEmail: text('recipient_email'),
    channel: text('channel').$type<'sms' | 'email'>().notNull().default('sms'),
    provider: text('provider').notNull(),
    providerMessageId: text('provider_message_id'),
    status: text('status').$type<'queued' | 'sent' | 'delivered' | 'failed'>().notNull().default('queued'),
    errorMessage: text('error_message'),
    attemptedAt: timestamp('attempted_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('sos_notifications_alert_idx').on(table.sosAlertId)]
);

export const checkIns = pgTable(
  'check_ins',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    seniorId: uuid('senior_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    localDate: text('local_date').notNull(),
    status: text('status').$type<'great' | 'okay' | 'unwell'>().notNull(),
    note: text('note'),
    symptoms: jsonb('symptoms').$type<string[]>().notNull().default([]),
    caregiverAlerted: boolean('caregiver_alerted').notNull().default(false),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('check_ins_senior_date_idx').on(table.seniorId, table.localDate)]
);

export const familyPosts = pgTable(
  'family_posts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    seniorId: uuid('senior_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    authorRoleLabel: text('author_role_label').notNull().default('Family'),
    message: text('message').notNull(),
    imageUrl: text('image_url'),
    reactions: jsonb('reactions').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('family_posts_senior_idx').on(table.seniorId, table.createdAt)]
);

export const volunteerTasks = pgTable(
  'volunteer_tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    seniorId: uuid('senior_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    requestedById: uuid('requested_by_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    requestedByRole: text('requested_by_role').$type<'senior' | 'caregiver'>().notNull(),
    category: text('category')
      .$type<'pharmacy' | 'groceries' | 'hospital_escort' | 'companionship' | 'tech_help'>()
      .notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    urgency: text('urgency').$type<'routine' | 'soon' | 'urgent'>().notNull().default('routine'),
    preferredTime: text('preferred_time').default('Today'),
    neighborhood: text('neighborhood').notNull(),
    status: text('status')
      .$type<'open' | 'accepted' | 'in_progress' | 'completed' | 'cancelled'>()
      .notNull()
      .default('open'),
    volunteerId: uuid('volunteer_id').references(() => users.id, { onDelete: 'set null' }),
    completionNotes: text('completion_notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    index('volunteer_tasks_status_idx').on(table.status),
    index('volunteer_tasks_senior_idx').on(table.seniorId),
  ]
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    seniorId: uuid('senior_id').references(() => users.id, { onDelete: 'cascade' }),
    type: text('type')
      .$type<'sos' | 'missed_dose' | 'low_stock' | 'check_in' | 'volunteer' | 'family'>()
      .notNull(),
    severity: text('severity').$type<'critical' | 'warning' | 'info' | 'success'>().notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('notifications_user_read_idx').on(table.userId, table.isRead, table.createdAt)]
);

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(userSessions),
  emergencyContacts: many(emergencyContacts),
  medicines: many(medicines),
  medicationLogs: many(medicationLogs),
  sosAlerts: many(sosAlerts),
  checkIns: many(checkIns),
  familyPosts: many(familyPosts),
  notifications: many(notifications),
}));

export const sosAlertsRelations = relations(sosAlerts, ({ one, many }) => ({
  senior: one(users, {
    fields: [sosAlerts.seniorId],
    references: [users.id],
  }),
  notifications: many(sosNotifications),
}));

export const sosNotificationsRelations = relations(sosNotifications, ({ one }) => ({
  alert: one(sosAlerts, {
    fields: [sosNotifications.sosAlertId],
    references: [sosAlerts.id],
  }),
}));
