import type { ImageSourcePropType } from 'react-native';
import type { VeraMood } from '../game/story';

const PORTRAITS: Record<VeraMood, ImageSourcePropType> = {
  neutral: require('../../assets/vera/vera-neutral.webp'),
  smiling: require('../../assets/vera/vera-smiling.webp'),
  worried: require('../../assets/vera/vera-worried.webp'),
};

/** Vera in the finale, one form per stage: human at the betrayal, most alien at her defeat. */
const FINALE_FORMS: ImageSourcePropType[] = [
  require('../../assets/vera/vera-finale-1.webp'),
  require('../../assets/vera/vera-finale-2.webp'),
  require('../../assets/vera/vera-finale-3.webp'),
  require('../../assets/vera/vera-finale-4.webp'),
  require('../../assets/vera/vera-finale-5.webp'),
  require('../../assets/vera/vera-finale-6.webp'),
  require('../../assets/vera/vera-finale-7.webp'),
];

/** `form` is the finale stage (1 to 7); 0 is her normal face for the mood. */
export function veraPortrait(mood: VeraMood, form = 0): ImageSourcePropType {
  if (form >= 1) return FINALE_FORMS[Math.min(FINALE_FORMS.length, Math.floor(form)) - 1];
  return PORTRAITS[mood];
}
