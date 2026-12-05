import { z } from 'zod';

const roleEnum = z.enum(['senior', 'caregiver', 'volunteer']);
const langEnum = z.enum(['en', 'te', 'hi']);

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    role: roleEnum,
    email: z.string().trim().email('Invalid email address').max(120).optional().or(z.literal('')),
    phone: z
      .string()
      .trim()
      .min(7, 'Phone number is too short')
      .max(20, 'Phone number is too long')
      .regex(/^[+\d\s\-()]+$/, 'Invalid phone number characters')
      .optional()
      .or(z.literal('')),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password must be at most 128 characters'),
    language: langEnum.optional(),
    neighborhood: z.string().trim().max(120).optional(),
    baseLat: z.number().min(-90).max(90).optional(),
    baseLng: z.number().min(-180).max(180).optional(),
  })
  .refine((data) => Boolean(data.email?.trim() || data.phone?.trim()), {
    message: 'Either an email address or phone number is required.',
    path: ['email'],
  });

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(3).max(120).optional(),
    email: z.string().trim().max(120).optional(),
    phone: z.string().trim().max(25).optional(),
    password: z.string().min(1, 'Password is required').max(128),
  })
  .refine((data) => Boolean((data.identifier || data.email || data.phone)?.trim()), {
    message: 'Email or phone number is required.',
    path: ['identifier'],
  });

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  language: langEnum.optional(),
  bloodGroup: z.string().trim().max(10).optional().nullable(),
  chronicConditions: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  allergies: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  doctorInfo: z
    .object({
      name: z.string().trim().min(2).max(100),
      specialty: z.string().trim().max(100).default('Physician'),
      hospital: z.string().trim().max(120).default(''),
      phone: z.string().trim().max(25).default(''),
      nextAppointment: z.string().trim().max(80).optional(),
      notes: z.string().trim().max(500).optional(),
    })
    .optional()
    .nullable(),
});

export const emergencyContactCreateSchema = z.object({
  seniorId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(80),
  relationship: z.string().trim().min(2).max(40),
  phone: z
    .string()
    .trim()
    .min(7)
    .max(20)
    .regex(/^[+\d\s\-()]+$/, 'Invalid phone number'),
  email: z.string().trim().email().max(120).optional().or(z.literal('')),
  isPrimary: z.boolean().optional().default(false),
  notifyViaSms: z.boolean().optional().default(true),
  notifyViaEmail: z.boolean().optional().default(false),
  notifyViaCall: z.boolean().optional().default(true),
});

export const generateInviteSchema = z.object({
  seniorId: z.string().uuid().optional(),
});

export const redeemInviteSchema = z.object({
  code: z.string().trim().min(4).max(24),
  relationship: z.string().trim().min(2).max(40).optional(),
});

export const medicineCreateSchema = z.object({
  seniorId: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(100),
  dosage: z.string().trim().min(1).max(60),
  scheduleTimes: z
    .array(z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be HH:MM (24h)'))
    .min(1)
    .max(8),
  mealTiming: z.enum(['before', 'after', 'with', 'any']).default('after'),
  instructions: z.string().trim().max(300).optional(),
  purpose: z.string().trim().max(100).optional(),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  shape: z.enum(['tablet', 'capsule', 'syrup', 'injection', 'drop']).optional(),
  inventoryRemaining: z.number().int().min(0).max(1000).default(30),
  refillThreshold: z.number().int().min(0).max(200).default(5),
});

export const medicineUpdateSchema = medicineCreateSchema.omit({ seniorId: true }).partial().extend({
  isActive: z.boolean().optional(),
});

export const medicationLogSchema = z.object({
  seniorId: z.string().uuid().optional(),
  medicineId: z.string().uuid(),
  scheduledTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(['taken', 'skipped', 'delayed', 'missed']),
  notes: z.string().trim().max(300).optional(),
});

export const checkInSchema = z.object({
  seniorId: z.string().uuid().optional(),
  status: z.enum(['great', 'okay', 'unwell']),
  note: z.string().trim().max(400).optional(),
  symptoms: z.array(z.string().trim().max(60)).max(15).optional(),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const sosTriggerSchema = z.object({
  seniorId: z.string().uuid().optional(),
  location: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(50000).optional(),
    address: z.string().trim().max(240).optional(),
  }),
  batteryLevel: z.number().int().min(0).max(100).optional(),
});

export const sosAckSchema = z.object({
  alertId: z.string().uuid(),
  etaMinutes: z.number().int().min(1).max(180).optional(),
  message: z.string().trim().max(240).optional(),
});

export const sosCancelSchema = z.object({
  alertId: z.string().uuid(),
  reason: z.string().trim().min(2).max(240).optional(),
});

export const sosPingLocationSchema = z.object({
  alertId: z.string().uuid(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  batteryLevel: z.number().int().min(0).max(100).optional(),
});

export const familyPostSchema = z.object({
  seniorId: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(600),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) => {
        if (!val || val.startsWith('local:')) return true;
        try {
          const u = new URL(val);
          return u.protocol === 'https:' || u.protocol === 'http:';
        } catch {
          return false;
        }
      },
      { message: 'Image URL must be http(s) or local asset key.' }
    )
    .optional(),
});

export const volunteerTaskCreateSchema = z.object({
  seniorId: z.string().uuid().optional(),
  category: z.enum(['pharmacy', 'groceries', 'hospital_escort', 'companionship', 'tech_help']),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(500).optional().default(''),
  urgency: z.enum(['routine', 'soon', 'urgent']).default('routine'),
  preferredTime: z.string().trim().max(60).optional(),
  neighborhood: z.string().trim().max(120).optional(),
});

export const volunteerTaskStatusSchema = z.object({
  status: z.enum(['in_progress', 'completed', 'cancelled']),
  completionNotes: z.string().trim().max(400).optional(),
});

export const familyReactionSchema = z.object({
  emoji: z.string().trim().min(1).max(16).optional().default('❤️'),
});

export const volunteerAvailabilitySchema = z.object({
  isAvailable: z.boolean().optional(),
  radiusKm: z.number().int().min(1).max(25).optional(),
  neighborhood: z.string().trim().min(2).max(100).optional(),
  baseLat: z.number().min(-90).max(90).optional(),
  baseLng: z.number().min(-180).max(180).optional(),
});

export const aiAssistantSchema = z.object({
  seniorId: z.string().uuid().optional(),
  prompt: z.string().trim().min(1).max(1000),
  language: langEnum.optional().default('en'),
  history: z
    .array(
      z.object({
        sender: z.enum(['user', 'assistant']),
        text: z.string().trim().max(1000),
      })
    )
    .max(12)
    .optional(),
});
