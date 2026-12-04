/**
 * Date and Time Utilities for CareConnect
 * Specifically handles local timezone calculations (including Asia/Kolkata / IST +5:30)
 * avoiding the common UTC toISOString().split('T')[0] bug where past 5:30 PM IST becomes tomorrow.
 */

export function getLocalDateString(dateInput: Date | string | number = new Date()): string {
  const date = typeof dateInput === 'string' || typeof dateInput === 'number' 
    ? new Date(dateInput) 
    : dateInput;
  
  if (isNaN(date.getTime())) {
    const fallback = new Date();
    return formatYearMonthDay(fallback);
  }

  return formatYearMonthDay(date);
}

function formatYearMonthDay(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns formatted 12-hour time string e.g. "08:30 AM" in user's local time
 */
export function formatLocalTime(dateInput: Date | string | number = new Date()): string {
  const date = typeof dateInput === 'string' || typeof dateInput === 'number'
    ? new Date(dateInput)
    : dateInput;
  
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
}

/**
 * Parses "HH:mm" 24-hour string to a readable 12-hour string (e.g., "08:00" -> "8:00 AM", "20:00" -> "8:00 PM")
 */
export function formatScheduleTime(timeStr: string): string {
  if (!timeStr) return '';
  const [hoursStr, minutesStr] = timeStr.split(':');
  const hours = parseInt(hoursStr, 10);
  const minutes = parseInt(minutesStr, 10) || 0;
  
  if (isNaN(hours)) return timeStr;
  
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  const displayMinutes = minutes < 10 ? `0${minutes}` : `${minutes}`;
  return `${displayHours}:${displayMinutes} ${ampm}`;
}

/**
 * Returns human-friendly date string like "Today, 4 Nov" or "Yesterday" or "Nov 4, 2026"
 */
export function formatLocalDateNice(dateInput: Date | string | number = new Date(), lang: string = 'en'): string {
  const targetDateStr = getLocalDateString(dateInput);
  const todayDateStr = getLocalDateString(new Date());

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayDateStr = getLocalDateString(yesterday);

  if (targetDateStr === todayDateStr) {
    if (lang === 'te') return 'ఈరోజు';
    if (lang === 'hi') return 'आज';
    return 'Today';
  }

  if (targetDateStr === yesterdayDateStr) {
    if (lang === 'te') return 'నిన్న';
    if (lang === 'hi') return 'कल';
    return 'Yesterday';
  }

  const d = new Date(dateInput);
  return d.toLocaleDateString(lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN', {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
  });
}

/**
 * Checks if a scheduled time "HH:mm" on today's date has passed by at least minutesThreshold
 */
export function isPastScheduledTime(scheduledTimeStr: string, minutesThreshold: number = 0): boolean {
  if (!scheduledTimeStr) return false;
  const [targetH, targetM] = scheduledTimeStr.split(':').map(Number);
  if (isNaN(targetH)) return false;

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const scheduledMinutes = targetH * 60 + (targetM || 0);

  return currentMinutes >= scheduledMinutes + minutesThreshold;
}

/**
 * Categorizes a time into Morning, Afternoon, Evening, Night
 */
export function getTimeSlot(timeStr: string): 'morning' | 'afternoon' | 'evening' | 'night' {
  const [hours] = timeStr.split(':').map(Number);
  if (hours >= 5 && hours < 12) return 'morning';
  if (hours >= 12 && hours < 17) return 'afternoon';
  if (hours >= 17 && hours < 21) return 'evening';
  return 'night';
}
