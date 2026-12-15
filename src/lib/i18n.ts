import { BrandMode, Lang, UserProfile } from '../types';

export function tr(lang: Lang, bn: string, en: string): string {
  return lang === 'en' ? en : bn;
}

export function getBrandNames(profile: UserProfile): {
  primary: string;
  secondary: string;
  combined: string;
  shortTag: string;
} {
  const mode: BrandMode = profile.brandMode || 'DUAL';
  if (mode === 'OPUS') {
    return {
      primary: 'OPUS INTERNATIONAL LTD.',
      secondary: 'Commercial Vehicles Division',
      combined: 'OPUS INTERNATIONAL LTD.',
      shortTag: 'OPUS INTERNATIONAL',
    };
  }
  if (mode === 'FAW') {
    return {
      primary: 'FAW CHANGAN BD LIMITED',
      secondary: 'Authorized Commercial Vehicles',
      combined: 'FAW CHANGAN BD LIMITED',
      shortTag: 'FAW CHANGAN BD',
    };
  }
  return {
    primary: 'OPUS INTERNATIONAL LTD.',
    secondary: 'FAW CHANGAN BD LIMITED',
    combined: 'OPUS INTERNATIONAL LTD. | FAW CHANGAN BD LIMITED',
    shortTag: 'OPUS × FAW CHANGAN BD',
  };
}
