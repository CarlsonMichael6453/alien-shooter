import { Asset } from 'expo-asset';
import { BACKDROP_SPRITES } from './backdropSprites';
import { ENEMY_SPRITES } from './enemySprites';
import { SHIP_SPRITES } from './shipSprites';

/** Painted boss and mini-boss frames, keyed `<boss>-<idle|attack|hurt>` (see src/game/bossArt.ts). */
export const BOSS_SPRITES: Record<string, number> = {
  'hangar-idle': require('../../assets/bosses/hangar-idle.webp'),
  'hangar-attack': require('../../assets/bosses/hangar-attack.webp'),
  'hangar-hurt': require('../../assets/bosses/hangar-hurt.webp'),
  'forgewarden-idle': require('../../assets/bosses/forgewarden-idle.webp'),
  'forgewarden-attack': require('../../assets/bosses/forgewarden-attack.webp'),
  'forgewarden-hurt': require('../../assets/bosses/forgewarden-hurt.webp'),
  'bloom-idle': require('../../assets/bosses/bloom-idle.webp'),
  'bloom-attack': require('../../assets/bosses/bloom-attack.webp'),
  'bloom-hurt': require('../../assets/bosses/bloom-hurt.webp'),
  'deepmaw-idle': require('../../assets/bosses/deepmaw-idle.webp'),
  'deepmaw-attack': require('../../assets/bosses/deepmaw-attack.webp'),
  'deepmaw-hurt': require('../../assets/bosses/deepmaw-hurt.webp'),
  'rig-idle': require('../../assets/bosses/rig-idle.webp'),
  'rig-attack': require('../../assets/bosses/rig-attack.webp'),
  'rig-hurt': require('../../assets/bosses/rig-hurt.webp'),
  'rime-idle': require('../../assets/bosses/rime-idle.webp'),
  'rime-attack': require('../../assets/bosses/rime-attack.webp'),
  'rime-hurt': require('../../assets/bosses/rime-hurt.webp'),
  'bastion-idle': require('../../assets/bosses/bastion-idle.webp'),
  'bastion-attack': require('../../assets/bosses/bastion-attack.webp'),
  'bastion-hurt': require('../../assets/bosses/bastion-hurt.webp'),
  'prism-idle': require('../../assets/bosses/prism-idle.webp'),
  'prism-attack': require('../../assets/bosses/prism-attack.webp'),
  'prism-hurt': require('../../assets/bosses/prism-hurt.webp'),
  // The Prism Engine loses a gem each finale stage (prismArtKey in src/game/bossArt.ts).
  'prism1-idle': require('../../assets/bosses/prism1-idle.webp'),
  'prism1-attack': require('../../assets/bosses/prism1-attack.webp'),
  'prism2-idle': require('../../assets/bosses/prism2-idle.webp'),
  'prism2-attack': require('../../assets/bosses/prism2-attack.webp'),
  'prism3-idle': require('../../assets/bosses/prism3-idle.webp'),
  'prism3-attack': require('../../assets/bosses/prism3-attack.webp'),
  'prism4-idle': require('../../assets/bosses/prism4-idle.webp'),
  'prism4-attack': require('../../assets/bosses/prism4-attack.webp'),
  'prism5-idle': require('../../assets/bosses/prism5-idle.webp'),
  'prism5-attack': require('../../assets/bosses/prism5-attack.webp'),
  'prism5-hurt': require('../../assets/bosses/prism5-hurt.webp'),
  'prism6-hurt': require('../../assets/bosses/prism6-hurt.webp'),
  'ember-idle': require('../../assets/minibosses/ember-idle.webp'),
  'ember-attack': require('../../assets/minibosses/ember-attack.webp'),
  'ember-hurt': require('../../assets/minibosses/ember-hurt.webp'),
  'thornbow-idle': require('../../assets/minibosses/thornbow-idle.webp'),
  'thornbow-attack': require('../../assets/minibosses/thornbow-attack.webp'),
  'thornbow-hurt': require('../../assets/minibosses/thornbow-hurt.webp'),
  'lure-idle': require('../../assets/minibosses/lure-idle.webp'),
  'lure-attack': require('../../assets/minibosses/lure-attack.webp'),
  'lure-hurt': require('../../assets/minibosses/lure-hurt.webp'),
  'borehound-idle': require('../../assets/minibosses/borehound-idle.webp'),
  'borehound-attack': require('../../assets/minibosses/borehound-attack.webp'),
  'borehound-hurt': require('../../assets/minibosses/borehound-hurt.webp'),
  'chime-idle': require('../../assets/minibosses/chime-idle.webp'),
  'chime-attack': require('../../assets/minibosses/chime-attack.webp'),
  'chime-hurt': require('../../assets/minibosses/chime-hurt.webp'),
  'spire-idle': require('../../assets/minibosses/spire-idle.webp'),
  'spire-attack': require('../../assets/minibosses/spire-attack.webp'),
  'spire-hurt': require('../../assets/minibosses/spire-hurt.webp'),
};

/** Resolve every boss, grunt and premium ship frame to a URI the platform loader can fetch. */
export async function bossSpriteUris(local: boolean): Promise<Array<[string, string]>> {
  const out: Array<[string, string]> = [];
  await Promise.all(
    Object.entries({ ...BOSS_SPRITES, ...ENEMY_SPRITES, ...SHIP_SPRITES, ...BACKDROP_SPRITES }).map(async ([key, mod]) => {
      try {
        const asset = Asset.fromModule(mod);
        if (local) await asset.downloadAsync();
        const uri = (local ? asset.localUri : null) ?? asset.uri;
        if (uri) out.push([key, uri]);
      } catch {
        // A missing frame falls back to the drawn shapes.
      }
    }),
  );
  return out;
}
