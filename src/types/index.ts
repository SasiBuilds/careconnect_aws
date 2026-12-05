export type UserRole = 'senior' | 'caregiver' | 'volunteer';

export type SupportedLanguage = 'en' | 'te' | 'hi';

export interface EmergencyContact {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  email?: string;
  isPrimary: boolean;
  notifyViaSms: boolean;
  notifyViaEmail?: boolean;
  notifyViaCall: boolean;
}

export interface DoctorInfo {
  name: string;
  specialty: string;
  hospital: string;
  phone: string;
  nextAppointment?: string;
  notes?: string;
}

export interface VolunteerProfileDetails {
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

export interface UserProfile {
  id: string;
  email?: string;
  phone: string;
  name: string;
  role: UserRole;
  language: SupportedLanguage;
  bloodGroup?: string;
  chronicConditions?: string[];
  allergies?: string[];
  emergencyContacts: EmergencyContact[];
  doctorInfo?: DoctorInfo;
  volunteerDetails?: VolunteerProfileDetails;
  createdAt: string;
  lastActiveAt?: string;
}

export interface CareLink {
  id: string;
  seniorId: string;
  seniorName: string;
  seniorPhone: string;
  caregiverId: string;
  caregiverName: string;
  caregiverPhone: string;
  status: 'active' | 'revoked';
  linkedAt: string;
}

export interface InviteCode {
  code: string;
  seniorId: string;
  seniorName: string;
  createdAt: string;
  expiresAt: string;
  isUsed: boolean;
  usedByCaregiverId?: string;
}

export type MealTiming = 'before' | 'after' | 'with' | 'any';

export interface Medicine {
  id: string;
  seniorId: string;
  name: string;
  dosage: string;
  scheduleTimes: string[]; // e.g. ["08:00", "13:00", "20:00"]
  mealTiming: MealTiming;
  instructions?: string;
  purpose?: string;
  color?: string;
  shape?: 'tablet' | 'capsule' | 'syrup' | 'injection' | 'drop';
  inventoryRemaining: number;
  refillThreshold: number;
  isActive: boolean;
  createdAt?: string;
}

export interface MedicationLog {
  id: string;
  seniorId: string;
  medicineId: string;
  medicineName: string;
  dosage: string;
  scheduledTime: string; // e.g. "08:00"
  recordedAt: string;    // ISO timestamp
  localDate: string;     // YYYY-MM-DD in user's local timezone
  status: 'taken' | 'skipped' | 'delayed' | 'missed';
  notes?: string;
}

export type SOSStatus = 
  | 'triggered'
  | 'delivering'
  | 'delivered'
  | 'partial_failure'
  | 'failed'
  | 'acknowledged'
  | 'resolved'
  | 'cancelled';

export interface ContactNotificationStatus {
  name: string;
  phone: string;
  channel?: 'sms' | 'email';
  status: 'queued' | 'sent' | 'delivered' | 'failed';
  provider: string; // e.g., 'local-dev-mock', 'aws-sns', 'unconfigured'
  providerMessageId?: string;
  errorMessage?: string;
  timestamp: string;
}

export interface CaregiverAcknowledgment {
  caregiverId: string;
  caregiverName: string;
  responderRole?: 'caregiver' | 'volunteer';
  timestamp: string;
  message?: string;
  etaMinutes?: number;
}

export interface SOSAlert {
  id: string;
  seniorId: string;
  seniorName: string;
  seniorPhone: string;
  timestamp: string;
  status: SOSStatus;
  location: {
    lat: number;
    lng: number;
    accuracy?: number;
    address?: string;
  };
  batteryLevel?: number;
  contactsNotified: ContactNotificationStatus[];
  caregiverAcknowledgment?: CaregiverAcknowledgment;
  cancellationReason?: string;
  resolvedAt?: string;
}

export interface CheckIn {
  id: string;
  seniorId: string;
  localDate: string;
  timestamp: string;
  status: 'great' | 'okay' | 'unwell';
  note?: string;
  symptoms?: string[];
  caregiverAlerted: boolean;
}

export interface FamilyPost {
  id: string;
  seniorId: string;
  authorId: string;
  authorName: string;
  authorRole: string; // e.g. "Daughter", "Grandson"
  message: string;
  imageUrl?: string;
  createdAt: string;
  reactions?: string[];
}

export type VolunteerTaskCategory =
  | 'pharmacy'
  | 'groceries'
  | 'hospital_escort'
  | 'companionship'
  | 'tech_help';

export type VolunteerTaskStatus =
  | 'open'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type VolunteerTaskUrgency = 'routine' | 'soon' | 'urgent';

export interface VolunteerTask {
  id: string;
  seniorId: string;
  seniorName: string;
  seniorPhone: string;
  neighborhood: string;
  requestedById: string;
  requestedByRole: 'senior' | 'caregiver';
  category: VolunteerTaskCategory;
  title: string;
  description: string;
  urgency: VolunteerTaskUrgency;
  preferredTime?: string;
  status: VolunteerTaskStatus;
  volunteerId?: string;
  volunteerName?: string;
  volunteerPhone?: string;
  completionNotes?: string;
  createdAt: string;
  acceptedAt?: string;
  completedAt?: string;
}

export interface DoctorSummaryReport {
  senior: UserProfile;
  dateGenerated: string;
  adherencePercentage: number;
  totalDosesScheduled: number;
  totalDosesTaken: number;
  totalDosesMissed: number;
  activeMedicines: Medicine[];
  recentLogs: MedicationLog[];
  recentCheckIns: CheckIn[];
  recentSOSCount: number;
  doctorNotes?: string;
}

export interface AIAssistantMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  isAudio?: boolean;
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

export interface SOSTriggerResult {
  alert: SOSAlert;
  anyDelivered: boolean;
  deduplicated?: boolean;
  manualFallback?: {
    emergencyNumbers: string[];
    contacts: EmergencyContact[];
  };
}

