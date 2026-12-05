import { SOSAlert } from '../../src/types/index';
import { AuthUserRecord } from '../repositories/careRepository';

const EARTH_RADIUS_KM = 6371;

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

function normalizeLocality(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractPrimaryLocality(neighborhood?: string | null): string {
  if (!neighborhood) return '';
  const firstSegment = neighborhood.split(',')[0] || '';
  return normalizeLocality(firstSegment);
}

/**
 * Checks whether a volunteer is authorized (verified + on duty) and within
 * geographic radius or neighborhood proximity for an SOS alert.
 */
export function evaluateVolunteerSOSAuthorization(
  volunteer: AuthUserRecord,
  alert: SOSAlert
): { authorized: boolean; reason?: string } {
  if (volunteer.role !== 'volunteer') {
    return { authorized: false, reason: 'Only volunteer accounts can perform volunteer dispatch.' };
  }

  const details = volunteer.volunteerDetails;
  if (!details || !details.isVerified) {
    return { authorized: false, reason: 'Only verified volunteers can view or respond to SOS alerts.' };
  }

  if (!details.isAvailable) {
    return { authorized: false, reason: 'Mark yourself on duty before viewing or responding to SOS alerts.' };
  }

  // If volunteer has base coordinates configured, enforce strict radiusKm proximity
  if (typeof details.baseLat === 'number' && typeof details.baseLng === 'number') {
    const distanceKm = haversineDistanceKm(
      details.baseLat,
      details.baseLng,
      alert.location.lat,
      alert.location.lng
    );
    if (distanceKm <= details.radiusKm) {
      return { authorized: true };
    }
    return {
      authorized: false,
      reason: `SOS incident is outside your ${details.radiusKm} km service radius.`,
    };
  }

  // Fallback locality matching when coordinates are not set on the volunteer profile
  const volunteerLocality = extractPrimaryLocality(details.neighborhood);
  const alertAddress = normalizeLocality(alert.location.address || '');

  if (!volunteerLocality || volunteerLocality === 'local area' || !alertAddress) {
    return {
      authorized: false,
      reason: 'Insufficient neighborhood match to authorize SOS access.',
    };
  }

  const genericCityOnly = volunteerLocality === 'hyderabad' || volunteerLocality === 'india';
  if (genericCityOnly) {
    const exactMatch = alertAddress.includes(volunteerLocality) && alertAddress === volunteerLocality;
    if (!exactMatch) {
      return {
        authorized: false,
        reason: 'SOS alert requires specific neighborhood or GPS radius matching.',
      };
    }
    return { authorized: true };
  }

  if (alertAddress.includes(volunteerLocality) || volunteerLocality.includes(alertAddress)) {
    return { authorized: true };
  }

  return {
    authorized: false,
    reason: 'SOS incident is outside your registered neighborhood.',
  };
}

function maskSeniorName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || 'Senior';
  return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
}

function extractCoarseAddress(address?: string): string {
  if (!address) return 'Nearby neighborhood';
  const segments = address
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length <= 1) return segments[0] || 'Nearby neighborhood';
  // Drop likely street/door segment when multiple comma-separated segments exist
  return segments.slice(-2).join(', ');
}

/**
 * Minimizes sensitive senior PII for volunteers:
 * - Emergency contacts are never exposed to volunteers.
 * - Unacknowledged alerts only expose coarse area/coordinates and masked name/phone.
 * - Full phone and exact coordinates are revealed only to the assigned responder.
 */
export function sanitizeSOSForVolunteer(alert: SOSAlert, volunteerId: string): SOSAlert {
  const isAssignedResponder = alert.caregiverAcknowledgment?.caregiverId === volunteerId;

  if (isAssignedResponder) {
    return {
      ...alert,
      contactsNotified: [],
    };
  }

  return {
    ...alert,
    seniorName: maskSeniorName(alert.seniorName),
    seniorPhone: '',
    location: {
      lat: Number(alert.location.lat.toFixed(2)),
      lng: Number(alert.location.lng.toFixed(2)),
      address: extractCoarseAddress(alert.location.address),
    },
    contactsNotified: [],
  };
}
