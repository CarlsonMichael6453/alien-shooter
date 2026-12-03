import type { ImageSourcePropType } from 'react-native';
import type { PortraitId } from '../game/story';

const PORTRAITS: Record<PortraitId, ImageSourcePropType> = {
  warden: require('../../assets/portraits/warden.webp'),
  brann: require('../../assets/portraits/brann.webp'),
  tilla: require('../../assets/portraits/tilla.webp'),
  peony: require('../../assets/portraits/peony.webp'),
  briar: require('../../assets/portraits/briar.webp'),
  murrow: require('../../assets/portraits/murrow.webp'),
  glimmer: require('../../assets/portraits/glimmer.webp'),
  grist: require('../../assets/portraits/grist.webp'),
  moss: require('../../assets/portraits/moss.webp'),
  solenne: require('../../assets/portraits/solenne.webp'),
  brin: require('../../assets/portraits/brin.webp'),
  nox: require('../../assets/portraits/nox.webp'),
  kest: require('../../assets/portraits/kest.webp'),
};

export function bossPortrait(id: string): ImageSourcePropType | null {
  return (PORTRAITS as Record<string, ImageSourcePropType>)[id] ?? null;
}
