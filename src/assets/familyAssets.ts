import sciencePrizeImg from './images/family_science_prize_1796229604573.jpg';
import sundayLunchImg from './images/family_sunday_lunch_1796229605802.jpg';

const BUNDLED_FAMILY_IMAGES: Record<string, string> = {
  'local:science_prize': sciencePrizeImg,
  'local:sunday_lunch': sundayLunchImg,
};

export function resolveFamilyImageUrl(imageUrl?: string): string | null {
  if (!imageUrl) return null;
  if (BUNDLED_FAMILY_IMAGES[imageUrl]) {
    return BUNDLED_FAMILY_IMAGES[imageUrl];
  }
  try {
    const parsed = new URL(imageUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}
