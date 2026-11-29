import type { ImageSourcePropType } from 'react-native';
import type { VeraMood } from '../game/story';

const PORTRAITS: Record<VeraMood, ImageSourcePropType> = {
  neutral: require('../../assets/vera/vera-neutral.webp'),
  smiling: require('../../assets/vera/vera-smiling.webp'),
  worried: require('../../assets/vera/vera-worried.webp'),
};

export function veraPortrait(mood: VeraMood): ImageSourcePropType {
  return PORTRAITS[mood];
}
