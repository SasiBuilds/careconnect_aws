import { MedicationLog, Medicine } from '../types';

export interface DailyAdherenceSummary {
  totalDosesToday: number;
  takenToday: number;
  percentage: number;
}

/**
 * Calculates daily medication adherence strictly against currently active medicines,
 * ignoring orphaned/deleted medicine logs and clamping percentage to [0, 100].
 */
export function calculateDailyAdherence(
  medicines: Medicine[],
  logs: MedicationLog[],
  localDate: string
): DailyAdherenceSummary {
  const activeMedicines = medicines.filter((m) => m.isActive);
  const activeMedIds = new Set(activeMedicines.map((m) => m.id));
  const totalDosesToday = activeMedicines.reduce((sum, m) => sum + m.scheduleTimes.length, 0);

  const takenRaw = logs.filter(
    (l) => l.localDate === localDate && l.status === 'taken' && activeMedIds.has(l.medicineId)
  ).length;

  const takenToday = Math.min(takenRaw, totalDosesToday);
  const percentage =
    totalDosesToday > 0 ? Math.min(100, Math.round((takenToday / totalDosesToday) * 100)) : 100;

  return {
    totalDosesToday,
    takenToday,
    percentage,
  };
}
