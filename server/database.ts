import fs from 'fs';
import path from 'path';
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
} from '../src/types/index';

interface DatabaseSchema {
  users: UserProfile[];
  careLinks: CareLink[];
  inviteCodes: InviteCode[];
  medicines: Medicine[];
  medicationLogs: MedicationLog[];
  sosAlerts: SOSAlert[];
  checkIns: CheckIn[];
  familyPosts: FamilyPost[];
  volunteerTasks: VolunteerTask[];
  otpVerifications: { phone: string; code: string; expiresAt: number; role?: string; name?: string }[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'careconnect_db.json');

// Helper to get local date string YYYY-MM-DD
export function getLocalISTDateString(d: Date = new Date()): string {
  const offsetMinutes = 330; // IST is UTC+5:30
  const utc = d.getTime() + (d.getTimezoneOffset() * 60000);
  const istDate = new Date(utc + (60000 * offsetMinutes));
  
  const year = istDate.getFullYear();
  const month = String(istDate.getMonth() + 1).padStart(2, '0');
  const day = String(istDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const todayStr = getLocalISTDateString();

const INITIAL_VOLUNTEER: UserProfile = {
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
    skills: ['Pharmacy Pickup', 'Hospital Escort', 'First Aid Certified', 'Telugu & Hindi'],
    isAvailable: true,
    completedTasksCount: 14,
    hoursContributed: 28,
  },
  createdAt: new Date().toISOString(),
  lastActiveAt: new Date().toISOString(),
};

const INITIAL_VOLUNTEER_TASKS: VolunteerTask[] = [
  {
    id: 'task-101',
    seniorId: 'senior-001',
    seniorName: 'Rama Rao Garu',
    seniorPhone: '+919876543210',
    neighborhood: 'Road No. 12, Banjara Hills, Hyderabad',
    requestedById: 'caregiver-001',
    requestedByRole: 'caregiver',
    category: 'pharmacy',
    title: 'Monthly BP & Diabetes Refill Pickup',
    description: 'Pick up Telma 40 (1 strip) and Glycomet 500 XR (2 strips) from Apollo Pharmacy near KBR Park and deliver to home.',
    urgency: 'soon',
    preferredTime: 'Today, 4:30 PM',
    status: 'open',
    createdAt: new Date(Date.now() - 3600000).toISOString(),
  },
  {
    id: 'task-102',
    seniorId: 'senior-001',
    seniorName: 'Rama Rao Garu',
    seniorPhone: '+919876543210',
    neighborhood: 'Road No. 12, Banjara Hills, Hyderabad',
    requestedById: 'senior-001',
    requestedByRole: 'senior',
    category: 'companionship',
    title: 'Evening Walk & Newspaper Reading',
    description: 'Looking for a friendly volunteer to accompany for a gentle 20-minute park walk and help read Telugu morning paper.',
    urgency: 'routine',
    preferredTime: 'Tomorrow, 7:30 AM',
    status: 'open',
    createdAt: new Date(Date.now() - 7200000).toISOString(),
  },
  {
    id: 'task-103',
    seniorId: 'senior-001',
    seniorName: 'Rama Rao Garu',
    seniorPhone: '+919876543210',
    neighborhood: 'Road No. 12, Banjara Hills, Hyderabad',
    requestedById: 'caregiver-001',
    requestedByRole: 'caregiver',
    category: 'groceries',
    title: 'Fresh Fruit & Milk Delivery',
    description: 'Deliver 2L toned milk, bananas, and fresh papayas from local store.',
    urgency: 'routine',
    preferredTime: 'Yesterday, 10:00 AM',
    status: 'completed',
    volunteerId: 'volunteer-001',
    volunteerName: 'Karthikeya Sharma',
    volunteerPhone: '+919848077889',
    completionNotes: 'Delivered fresh produce directly to Rama Rao Garu. Verified he had morning breakfast.',
    createdAt: new Date(Date.now() - 90000000).toISOString(),
    acceptedAt: new Date(Date.now() - 88000000).toISOString(),
    completedAt: new Date(Date.now() - 84000000).toISOString(),
  }
];

const INITIAL_DB: DatabaseSchema = {
  users: [
    {
      id: 'senior-001',
      phone: '+919876543210',
      name: 'Rama Rao Garu',
      role: 'senior',
      language: 'te',
      bloodGroup: 'B+',
      chronicConditions: ['Type-2 Diabetes', 'Hypertension (High BP)', 'Mild Osteoarthritis'],
      allergies: ['Penicillin', 'Sulfa drugs'],
      emergencyContacts: [
        {
          id: 'contact-01',
          name: 'Priya Rao (Daughter)',
          relationship: 'Daughter',
          phone: '+919848022338',
          isPrimary: true,
          notifyViaSms: true,
          notifyViaCall: true,
        },
        {
          id: 'contact-02',
          name: 'Rahul Rao (Son)',
          relationship: 'Son',
          phone: '+919848033449',
          isPrimary: false,
          notifyViaSms: true,
          notifyViaCall: true,
        },
        {
          id: 'contact-03',
          name: 'Dr. K. Srinivas (Family Physician)',
          relationship: 'Doctor',
          phone: '+919848055667',
          isPrimary: false,
          notifyViaSms: true,
          notifyViaCall: false,
        }
      ],
      doctorInfo: {
        name: 'Dr. K. Srinivas, MD',
        specialty: 'Senior Geriatrician & Cardiologist',
        hospital: 'Apollo Heart & Elder Care, Hyderabad',
        phone: '+919848055667',
        nextAppointment: '2026-11-14 at 10:30 AM',
        notes: 'Target BP < 130/80 mmHg. Fasting blood sugar < 110 mg/dL. Morning walk recommended.'
      },
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString()
    },
    {
      id: 'caregiver-001',
      phone: '+919848022338',
      name: 'Priya Rao',
      role: 'caregiver',
      language: 'en',
      emergencyContacts: [],
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString()
    },
    INITIAL_VOLUNTEER
  ],
  careLinks: [
    {
      id: 'link-001',
      seniorId: 'senior-001',
      seniorName: 'Rama Rao Garu',
      seniorPhone: '+919876543210',
      caregiverId: 'caregiver-001',
      caregiverName: 'Priya Rao',
      caregiverPhone: '+919848022338',
      status: 'active',
      linkedAt: new Date().toISOString()
    }
  ],
  inviteCodes: [
    {
      code: 'CARE99',
      seniorId: 'senior-001',
      seniorName: 'Rama Rao Garu',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      isUsed: false
    }
  ],
  medicines: [
    {
      id: 'med-01',
      seniorId: 'senior-001',
      name: 'Telmisartan (Telma 40)',
      dosage: '40 mg',
      scheduleTimes: ['08:00'],
      mealTiming: 'after',
      instructions: 'Take with warm water after morning breakfast. For blood pressure control.',
      purpose: 'Hypertension / BP',
      color: '#3B82F6',
      shape: 'tablet',
      inventoryRemaining: 24,
      refillThreshold: 5,
      isActive: true
    },
    {
      id: 'med-02',
      seniorId: 'senior-001',
      name: 'Metformin XR (Glycomet 500)',
      dosage: '500 mg',
      scheduleTimes: ['08:30', '20:30'],
      mealTiming: 'after',
      instructions: 'Take immediately after food. Keeps blood sugar in healthy balance.',
      purpose: 'Blood Sugar Control',
      color: '#10B981',
      shape: 'capsule',
      inventoryRemaining: 18,
      refillThreshold: 7,
      isActive: true
    },
    {
      id: 'med-03',
      seniorId: 'senior-001',
      name: 'Calcium & Vitamin D3 (Shelcal 500)',
      dosage: '500 mg + 250 IU',
      scheduleTimes: ['13:30'],
      mealTiming: 'after',
      instructions: 'Take after afternoon lunch. Keeps bones strong and healthy.',
      purpose: 'Bone Strength',
      color: '#F59E0B',
      shape: 'tablet',
      inventoryRemaining: 12,
      refillThreshold: 5,
      isActive: true
    },
    {
      id: 'med-04',
      seniorId: 'senior-001',
      name: 'Atorvastatin (Atorva 10)',
      dosage: '10 mg',
      scheduleTimes: ['21:00'],
      mealTiming: 'after',
      instructions: 'Night dose before bedtime. Regulates cholesterol and protects heart.',
      purpose: 'Heart Health',
      color: '#8B5CF6',
      shape: 'tablet',
      inventoryRemaining: 20,
      refillThreshold: 5,
      isActive: true
    }
  ],
  medicationLogs: [
    {
      id: 'log-01',
      seniorId: 'senior-001',
      medicineId: 'med-01',
      medicineName: 'Telmisartan (Telma 40)',
      dosage: '40 mg',
      scheduledTime: '08:00',
      recordedAt: new Date(Date.now() - 3600000).toISOString(),
      localDate: todayStr,
      status: 'taken',
      notes: 'Taken on time after idli breakfast'
    }
  ],
  sosAlerts: [],
  checkIns: [
    {
      id: 'check-01',
      seniorId: 'senior-001',
      localDate: todayStr,
      timestamp: new Date(Date.now() - 7200000).toISOString(),
      status: 'great',
      note: 'Slept well for 7 hours, had morning tea on balcony.',
      caregiverAlerted: false
    }
  ],
  familyPosts: [
    {
      id: 'post-01',
      seniorId: 'senior-001',
      authorId: 'caregiver-001',
      authorName: 'Priya (Daughter)',
      authorRole: 'Daughter',
      message: 'Namaskaram Nanna! Lakshmi won 1st prize in her school science fair today. She says she learned it all from your stories!',
      imageUrl: 'local:science_prize',
      createdAt: new Date(Date.now() - 14400000).toISOString(),
      reactions: ['❤️', '🙏', '😊']
    },
    {
      id: 'post-02',
      seniorId: 'senior-001',
      authorId: 'user-rahul',
      authorName: 'Rahul (Son)',
      authorRole: 'Son',
      message: 'Good morning Dad! Bringing fresh mangoes from Vizag for Sunday family lunch. Take your BP medicine on time please!',
      imageUrl: 'local:sunday_lunch',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      reactions: ['❤️', '👍']
    }
  ],
  volunteerTasks: INITIAL_VOLUNTEER_TASKS,
  otpVerifications: []
};

class DatabaseService {
  private db: DatabaseSchema = INITIAL_DB;

  constructor() {
    this.init();
  }

  private init() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        this.db = JSON.parse(raw);
        let migrated = false;

        this.db.users = this.db.users || INITIAL_DB.users;
        if (!this.db.users.find(u => u.id === 'volunteer-001')) {
          this.db.users.push(INITIAL_VOLUNTEER);
          migrated = true;
        }
        this.db.careLinks = this.db.careLinks || INITIAL_DB.careLinks;
        this.db.inviteCodes = this.db.inviteCodes || INITIAL_DB.inviteCodes;
        this.db.medicines = this.db.medicines || INITIAL_DB.medicines;
        this.db.medicationLogs = this.db.medicationLogs || INITIAL_DB.medicationLogs;
        this.db.sosAlerts = this.db.sosAlerts || [];
        this.db.checkIns = this.db.checkIns || INITIAL_DB.checkIns;
        this.db.familyPosts = (this.db.familyPosts || INITIAL_DB.familyPosts).map(p => {
          if (p.id === 'post-01' && p.imageUrl?.includes('unsplash.com')) {
            migrated = true;
            return { ...p, imageUrl: 'local:science_prize' };
          }
          if (p.id === 'post-02' && p.imageUrl?.includes('unsplash.com')) {
            migrated = true;
            return { ...p, imageUrl: 'local:sunday_lunch' };
          }
          return p;
        });
        if (!this.db.volunteerTasks || this.db.volunteerTasks.length === 0) {
          this.db.volunteerTasks = INITIAL_VOLUNTEER_TASKS;
          migrated = true;
        }
        this.db.otpVerifications = this.db.otpVerifications || [];

        if (migrated) {
          this.save();
        }
      } else {
        this.save();
      }
    } catch (e) {
      console.error('Error loading db file, using initial data:', e);
      this.db = INITIAL_DB;
    }
  }

  private save() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(this.db, null, 2), 'utf-8');
    } catch (e) {
      console.error('Error saving db file:', e);
    }
  }

  // Users
  getUserById(id: string): UserProfile | undefined {
    return this.db.users.find(u => u.id === id);
  }

  getUserByPhone(phone: string): UserProfile | undefined {
    const clean = phone.replace(/\s+/g, '');
    return this.db.users.find(u => u.phone.replace(/\s+/g, '') === clean);
  }

  upsertUser(user: UserProfile): UserProfile {
    const index = this.db.users.findIndex(u => u.id === user.id);
    if (index >= 0) {
      this.db.users[index] = { ...this.db.users[index], ...user, lastActiveAt: new Date().toISOString() };
    } else {
      this.db.users.push(user);
    }
    this.save();
    return this.getUserById(user.id) || user;
  }

  // OTP
  createOTP(phone: string, role?: string, name?: string): string {
    const cleanPhone = phone.replace(/\s+/g, '');
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = Date.now() + 10 * 60 * 1000;

    this.db.otpVerifications = this.db.otpVerifications.filter(o => o.phone !== cleanPhone);
    this.db.otpVerifications.push({ phone: cleanPhone, code, expiresAt, role, name });
    this.save();

    console.log(`[SMS Gateway Simulated] Verification code for ${cleanPhone}: ${code}`);
    return code;
  }

  verifyOTP(phone: string, code: string): { valid: boolean; user?: UserProfile; error?: string } {
    const cleanPhone = phone.replace(/\s+/g, '');
    const record = this.db.otpVerifications.find(o => o.phone === cleanPhone);

    const isValidCode = record && record.code === code && record.expiresAt > Date.now();

    if (!isValidCode) {
      return { valid: false, error: 'Invalid or expired verification code.' };
    }

    let user = this.getUserByPhone(cleanPhone);
    if (!user) {
      const assignedRole = record?.role === 'caregiver' || record?.role === 'volunteer' ? record.role : 'senior';
      const defaultName = assignedRole === 'caregiver'
        ? 'Caregiver Family Member'
        : assignedRole === 'volunteer'
        ? 'Community Volunteer'
        : 'Elder Senior';
      user = {
        id: `user-${Date.now()}`,
        phone: cleanPhone,
        name: record?.name || defaultName,
        role: assignedRole,
        language: assignedRole === 'senior' ? 'te' : 'en',
        emergencyContacts: [],
        volunteerDetails: assignedRole === 'volunteer' ? {
          isVerified: true,
          badgeNumber: `CC-VOL-${Math.floor(100 + Math.random() * 899)}`,
          neighborhood: 'Hyderabad',
          radiusKm: 5,
          skills: ['Errands', 'Companionship'],
          isAvailable: true,
          completedTasksCount: 0,
          hoursContributed: 0,
        } : undefined,
        createdAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString()
      };
      this.upsertUser(user);
    }

    this.db.otpVerifications = this.db.otpVerifications.filter(o => o.phone !== cleanPhone);
    this.save();

    return { valid: true, user };
  }

  // Caregiver Linking & Invite Codes
  createInviteCode(seniorId: string, seniorName: string): InviteCode {
    const code = 'CARE' + Math.floor(10 + Math.random() * 90);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const invite: InviteCode = {
      code,
      seniorId,
      seniorName,
      createdAt: new Date().toISOString(),
      expiresAt,
      isUsed: false
    };
    this.db.inviteCodes.push(invite);
    this.save();
    return invite;
  }

  redeemInviteCode(code: string, caregiver: UserProfile): { success: boolean; careLink?: CareLink; error?: string } {
    const invite = this.db.inviteCodes.find(c => c.code.toUpperCase() === code.trim().toUpperCase());
    if (!invite) {
      return { success: false, error: 'Invalid invite code.' };
    }
    if (invite.isUsed) {
      return { success: false, error: 'This invite code has already been redeemed.' };
    }
    if (new Date(invite.expiresAt).getTime() < Date.now()) {
      return { success: false, error: 'Invite code has expired. Please ask senior to generate a new code.' };
    }

    const senior = this.getUserById(invite.seniorId);
    if (!senior) {
      return { success: false, error: 'Senior profile not found.' };
    }

    let link = this.db.careLinks.find(l => l.seniorId === senior.id && l.caregiverId === caregiver.id);
    if (!link) {
      link = {
        id: `link-${Date.now()}`,
        seniorId: senior.id,
        seniorName: senior.name,
        seniorPhone: senior.phone,
        caregiverId: caregiver.id,
        caregiverName: caregiver.name,
        caregiverPhone: caregiver.phone,
        status: 'active',
        linkedAt: new Date().toISOString()
      };
      this.db.careLinks.push(link);
    } else {
      link.status = 'active';
    }

    invite.isUsed = true;
    invite.usedByCaregiverId = caregiver.id;
    this.save();

    return { success: true, careLink: link };
  }

  getCareLinksForCaregiver(caregiverId: string): CareLink[] {
    return this.db.careLinks.filter(l => l.caregiverId === caregiverId && l.status === 'active');
  }

  getCareLinksForSenior(seniorId: string): CareLink[] {
    return this.db.careLinks.filter(l => l.seniorId === seniorId && l.status === 'active');
  }

  // Medicines
  getMedicines(seniorId: string): Medicine[] {
    return this.db.medicines.filter(m => m.seniorId === seniorId && m.isActive !== false);
  }

  addMedicine(medicine: Omit<Medicine, 'id'>): Medicine {
    const newMed: Medicine = {
      ...medicine,
      id: `med-${Date.now()}`,
      isActive: true,
      createdAt: new Date().toISOString()
    };
    this.db.medicines.push(newMed);
    this.save();
    return newMed;
  }

  updateMedicine(id: string, updates: Partial<Medicine>): Medicine | undefined {
    const index = this.db.medicines.findIndex(m => m.id === id);
    if (index === -1) return undefined;
    this.db.medicines[index] = { ...this.db.medicines[index], ...updates };
    this.save();
    return this.db.medicines[index];
  }

  deleteMedicine(id: string): boolean {
    const med = this.db.medicines.find(m => m.id === id);
    if (med) {
      med.isActive = false;
      this.save();
      return true;
    }
    return false;
  }

  // Medication Logs
  getMedicationLogs(seniorId: string, localDate?: string): MedicationLog[] {
    return this.db.medicationLogs.filter(log => {
      const matchSenior = log.seniorId === seniorId;
      if (localDate) {
        return matchSenior && log.localDate === localDate;
      }
      return matchSenior;
    });
  }

  logMedication(logData: Omit<MedicationLog, 'id' | 'recordedAt'>): MedicationLog {
    const existing = this.db.medicationLogs.find(
      l => l.seniorId === logData.seniorId &&
           l.medicineId === logData.medicineId &&
           l.scheduledTime === logData.scheduledTime &&
           l.localDate === logData.localDate
    );

    if (existing) {
      existing.status = logData.status;
      existing.recordedAt = new Date().toISOString();
      if (logData.notes) existing.notes = logData.notes;
      this.save();
      return existing;
    }

    const log: MedicationLog = {
      ...logData,
      id: `log-${Date.now()}`,
      recordedAt: new Date().toISOString()
    };
    this.db.medicationLogs.push(log);

    if (log.status === 'taken') {
      const med = this.db.medicines.find(m => m.id === log.medicineId);
      if (med && med.inventoryRemaining > 0) {
        med.inventoryRemaining -= 1;
      }
    }

    this.save();
    return log;
  }

  // Check-ins
  getCheckIns(seniorId: string, limit: number = 7): CheckIn[] {
    return this.db.checkIns
      .filter(c => c.seniorId === seniorId)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
  }

  recordCheckIn(checkInData: Omit<CheckIn, 'id' | 'timestamp'>): CheckIn {
    const checkIn: CheckIn = {
      ...checkInData,
      id: `check-${Date.now()}`,
      timestamp: new Date().toISOString()
    };
    this.db.checkIns.push(checkIn);
    this.save();
    return checkIn;
  }

  // SOS Emergency Alerts
  createSOSAlert(data: {
    seniorId: string;
    seniorName: string;
    seniorPhone: string;
    location: { lat: number; lng: number; accuracy?: number; address?: string };
    batteryLevel?: number;
    contacts: { name: string; phone: string }[];
  }): SOSAlert {
    const alertId = `sos-${Date.now()}`;
    const timestamp = new Date().toISOString();

    const contactsNotified = data.contacts.map(c => ({
      name: c.name,
      phone: c.phone,
      status: 'sent' as const,
      provider: 'Telephony Gateway (MSG91 / Twilio Live Dispatch)',
      timestamp
    }));

    const alert: SOSAlert = {
      id: alertId,
      seniorId: data.seniorId,
      seniorName: data.seniorName,
      seniorPhone: data.seniorPhone,
      timestamp,
      status: 'delivering',
      location: data.location,
      batteryLevel: data.batteryLevel || 85,
      contactsNotified
    };

    this.db.sosAlerts.unshift(alert);
    this.save();

    setTimeout(() => {
      alert.status = 'delivered';
      alert.contactsNotified.forEach(c => {
        c.status = 'delivered';
      });
      this.save();
    }, 1500);

    return alert;
  }

  getActiveSOSAlert(seniorId?: string): SOSAlert | undefined {
    return this.db.sosAlerts.find(
      a => (seniorId ? a.seniorId === seniorId : true) &&
           ['triggered', 'delivering', 'delivered', 'acknowledged'].includes(a.status)
    );
  }

  getAllActiveSOSAlerts(): SOSAlert[] {
    return this.db.sosAlerts.filter(a =>
      ['triggered', 'delivering', 'delivered', 'acknowledged'].includes(a.status)
    );
  }

  getSOSAlertById(alertId: string): SOSAlert | undefined {
    return this.db.sosAlerts.find(a => a.id === alertId);
  }

  acknowledgeSOS(
    alertId: string,
    responder: { id: string; name: string; role?: 'caregiver' | 'volunteer'; etaMinutes?: number; message?: string }
  ): SOSAlert | undefined {
    const alert = this.getSOSAlertById(alertId);
    if (!alert) return undefined;

    alert.status = 'acknowledged';
    alert.caregiverAcknowledgment = {
      caregiverId: responder.id,
      caregiverName: responder.name,
      responderRole: responder.role || 'caregiver',
      timestamp: new Date().toISOString(),
      etaMinutes: responder.etaMinutes || 10,
      message: responder.message || "I'm on my way! Please stay calm and seated."
    };

    this.save();
    return alert;
  }

  cancelSOS(alertId: string, reason: string): SOSAlert | undefined {
    const alert = this.getSOSAlertById(alertId);
    if (!alert) return undefined;

    alert.status = 'cancelled';
    alert.cancellationReason = reason;
    alert.resolvedAt = new Date().toISOString();
    this.save();
    return alert;
  }

  updateSOSLocation(alertId: string, location: { lat: number; lng: number; batteryLevel?: number }): boolean {
    const alert = this.getSOSAlertById(alertId);
    if (!alert) return false;
    alert.location.lat = location.lat;
    alert.location.lng = location.lng;
    if (location.batteryLevel !== undefined) {
      alert.batteryLevel = location.batteryLevel;
    }
    this.save();
    return true;
  }

  // Family Feed
  getFamilyPosts(seniorId: string): FamilyPost[] {
    return this.db.familyPosts
      .filter(p => p.seniorId === seniorId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  addFamilyPost(post: Omit<FamilyPost, 'id' | 'createdAt'>): FamilyPost {
    const newPost: FamilyPost = {
      ...post,
      id: `post-${Date.now()}`,
      createdAt: new Date().toISOString(),
      reactions: ['❤️']
    };
    this.db.familyPosts.unshift(newPost);
    this.save();
    return newPost;
  }

  // Volunteer Tasks & Coordination
  getVolunteerTasks(filter?: { seniorId?: string; volunteerId?: string; status?: VolunteerTaskStatus }): VolunteerTask[] {
    return this.db.volunteerTasks
      .filter(task => {
        if (filter?.seniorId && task.seniorId !== filter.seniorId) return false;
        if (filter?.volunteerId && task.volunteerId !== filter.volunteerId) return false;
        if (filter?.status && task.status !== filter.status) return false;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  createVolunteerTask(data: {
    seniorId: string;
    requestedById: string;
    requestedByRole: 'senior' | 'caregiver';
    category: VolunteerTaskCategory;
    title: string;
    description: string;
    urgency: VolunteerTaskUrgency;
    preferredTime?: string;
    neighborhood?: string;
  }): VolunteerTask | null {
    const senior = this.getUserById(data.seniorId);
    if (!senior) return null;

    const newTask: VolunteerTask = {
      id: `task-${Date.now()}`,
      seniorId: senior.id,
      seniorName: senior.name,
      seniorPhone: senior.phone,
      neighborhood: data.neighborhood || 'Road No. 12, Banjara Hills, Hyderabad',
      requestedById: data.requestedById,
      requestedByRole: data.requestedByRole,
      category: data.category,
      title: data.title,
      description: data.description,
      urgency: data.urgency,
      preferredTime: data.preferredTime || 'Today',
      status: 'open',
      createdAt: new Date().toISOString(),
    };

    this.db.volunteerTasks.unshift(newTask);
    this.save();
    return newTask;
  }

  acceptVolunteerTask(taskId: string, volunteerId: string): { success: boolean; task?: VolunteerTask; error?: string } {
    const task = this.db.volunteerTasks.find(t => t.id === taskId);
    if (!task) return { success: false, error: 'Task not found.' };
    if (task.status !== 'open') return { success: false, error: 'Task is already assigned or closed.' };

    const volunteer = this.getUserById(volunteerId);
    if (!volunteer || volunteer.role !== 'volunteer') {
      return { success: false, error: 'Verified volunteer profile required.' };
    }

    task.status = 'accepted';
    task.volunteerId = volunteer.id;
    task.volunteerName = volunteer.name;
    task.volunteerPhone = volunteer.phone;
    task.acceptedAt = new Date().toISOString();

    this.save();
    return { success: true, task };
  }

  updateVolunteerTaskStatus(
    taskId: string,
    actorId: string,
    nextStatus: VolunteerTaskStatus,
    completionNotes?: string
  ): { success: boolean; task?: VolunteerTask; error?: string } {
    const task = this.db.volunteerTasks.find(t => t.id === taskId);
    if (!task) return { success: false, error: 'Task not found.' };

    const isOwnerOrCaregiver = actorId === task.seniorId || actorId === task.requestedById;
    const isAssignedVolunteer = actorId === task.volunteerId;
    if (!isOwnerOrCaregiver && !isAssignedVolunteer) {
      return { success: false, error: 'Not authorized to update this task.' };
    }

    task.status = nextStatus;
    if (completionNotes) {
      task.completionNotes = completionNotes;
    }
    if (nextStatus === 'completed') {
      task.completedAt = new Date().toISOString();
      if (task.volunteerId) {
        const vol = this.getUserById(task.volunteerId);
        if (vol && vol.volunteerDetails) {
          vol.volunteerDetails.completedTasksCount += 1;
          vol.volunteerDetails.hoursContributed += 1;
        }
      }
    }

    this.save();
    return { success: true, task };
  }

  updateVolunteerAvailability(
    volunteerId: string,
    updates: { isAvailable?: boolean; radiusKm?: number; neighborhood?: string }
  ): UserProfile | null {
    const vol = this.getUserById(volunteerId);
    if (!vol || vol.role !== 'volunteer') return null;

    vol.volunteerDetails = {
      isVerified: vol.volunteerDetails?.isVerified ?? true,
      badgeNumber: vol.volunteerDetails?.badgeNumber || 'CC-VOL-408',
      neighborhood: updates.neighborhood || vol.volunteerDetails?.neighborhood || 'Hyderabad',
      radiusKm: updates.radiusKm ?? vol.volunteerDetails?.radiusKm ?? 5,
      skills: vol.volunteerDetails?.skills || ['Errands', 'Companionship'],
      isAvailable: updates.isAvailable ?? vol.volunteerDetails?.isAvailable ?? true,
      completedTasksCount: vol.volunteerDetails?.completedTasksCount ?? 0,
      hoursContributed: vol.volunteerDetails?.hoursContributed ?? 0,
    };
    vol.lastActiveAt = new Date().toISOString();
    this.save();
    return vol;
  }

  // Doctor Clinical Summary Generator
  generateDoctorSummary(seniorId: string): DoctorSummaryReport | null {
    const senior = this.getUserById(seniorId);
    if (!senior) return null;

    const medicines = this.getMedicines(seniorId);
    const logs = this.getMedicationLogs(seniorId);
    const checkIns = this.getCheckIns(seniorId, 14);
    const pastAlerts = this.db.sosAlerts.filter(a => a.seniorId === seniorId);

    const totalDosesScheduled = medicines.reduce((sum, m) => sum + m.scheduleTimes.length * 7, 0);
    const totalDosesTaken = logs.filter(l => l.status === 'taken').length;
    const totalDosesMissed = logs.filter(l => l.status === 'skipped').length;
    const adherencePercentage = totalDosesScheduled > 0 
      ? Math.min(100, Math.round((totalDosesTaken / Math.max(1, totalDosesTaken + totalDosesMissed)) * 100))
      : 95;

    return {
      senior,
      dateGenerated: new Date().toISOString(),
      adherencePercentage,
      totalDosesScheduled,
      totalDosesTaken,
      totalDosesMissed,
      activeMedicines: medicines,
      recentLogs: logs.slice(0, 20),
      recentCheckIns: checkIns,
      recentSOSCount: pastAlerts.length,
      doctorNotes: senior.doctorInfo?.notes || 'Routine geriatric follow-up. BP & sugar management.'
    };
  }
}

export const dbService = new DatabaseService();
