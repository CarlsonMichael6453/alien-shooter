/**
 * Placeholder story names. Rename them here and the campaign follows.
 * Thalvek, Dawnglass Prism, and the faction names are stand-ins.
 */

export const STORY = {
  race: 'Thalvek',
  prism: 'Dawnglass Prism',
  routes: 'Veil Routes',
  vera: 'Vera',
  engine: 'Prism Engine',
  playerCall: 'Scout',
} as const;

export interface StorySector {
  name: string;
  world: string;
  faction: string;
  boss: string;
  mini: string;
  upgrade: string;
  /** Flat tint drawn over the playfield. */
  tint: string;
  taunt: string;
}

export const STORY_SECTORS: readonly StorySector[] = [
  {
    name: 'Cinder Reach',
    world: 'ember',
    faction: 'Cinderfolk',
    boss: 'Forgewarden',
    mini: 'Kiln Captain',
    upgrade: 'Fire rate',
    tint: 'rgba(180, 50, 16, 0.22)',
    taunt: 'Take it, thief. You have no idea what you have done.',
  },
  {
    name: 'Rosefall',
    world: 'rose',
    faction: 'SuperPink',
    boss: 'Bloom Matriarch',
    mini: 'Petal Guard',
    upgrade: 'Shield',
    tint: 'rgba(180, 40, 110, 0.2)',
    taunt: 'Get off our claim, raider!',
  },
  {
    name: 'Tidehollow',
    world: 'tide',
    faction: 'Tidekin',
    boss: 'Deepmaw',
    mini: 'Submarine Fortress',
    upgrade: 'Homing torpedoes',
    tint: 'rgba(10, 80, 110, 0.28)',
    taunt: 'The Tide Prism is not yours to surface.',
  },
  {
    name: 'Hollow Drift',
    world: 'drift',
    faction: 'Drift Miners',
    boss: 'Hollow Rig',
    mini: 'Claim Jumper',
    upgrade: 'Side streams',
    tint: 'rgba(90, 70, 40, 0.2)',
    taunt: 'That rock was marked. Leave the prism in the shaft.',
  },
  {
    name: 'Rime Expanse',
    world: 'rime',
    faction: 'Rime Choir',
    boss: 'Rime Choir',
    mini: 'Frost Bell',
    upgrade: 'Laser',
    tint: 'rgba(170, 210, 230, 0.16)',
    taunt: 'You slow. The ice keeps what you came to steal.',
  },
  {
    name: 'Umbral Deep',
    world: 'umbra',
    faction: 'MegaDark',
    boss: 'Night Bastion',
    mini: 'Black Keep',
    upgrade: 'None',
    tint: 'rgba(0, 0, 0, 0.2)',
    taunt: 'Turn the ship around. The dark is keeping the last light safe.',
  },
];

export const INTRO_LINES = [
  'The extra-planetary sectors are going dark.',
  'Worlds out there are harnessing light into prisms.',
  'A scout pilot who held the Veil Routes is taken.',
  'Their ship memory core is the prize the Thalvek wanted.',
];

export const PROLOGUE_LINES: { name: string; text: string }[] = [
  { name: 'Log', text: 'You were the scout on the Veil Routes. Hidden jump paths. They lived in your ship core.' },
  { name: 'Log', text: 'The Thalvek took you for that core. You wake in a cell inside their prison ship.' },
  { name: 'Vera', text: 'Phew! I thought I lost ya.' },
  { name: 'Vera', text: 'I am Vera, command. I have been trying to raise you since the grab.' },
  { name: 'Vera', text: 'Your ship is still in their hangar bay. I can walk you to it. Move fast.' },
  { name: 'Vera', text: 'Cell is open. Bay is ahead. Shoot the locks and do not stop.' },
];

export const BREAKOUT_DEPART = 'I have to get back to base and prep the prism retrieval. You have the lane. I will stay on comms.';

/** Spoken once, in the quiet after the first wave of a sector. */
export const WAVE_CLEAR = 'That wave is down. Stay with me.';

/** Transit between Tidehollow and Hollow Drift. The name is a placeholder. */
export const SHATTER = {
  name: 'The Shatter Belt',
  tint: 'rgba(110, 86, 58, 0.2)',
} as const;

export const SHATTER_LINES = {
  open: 'Clear lane. I will keep the channel open.',
  before: 'Quiet out here. I like this stretch.',
  after: 'You alright? That came out of nowhere.',
  giant: 'Hold on. That one is not drifting past.',
  done: 'We are through. Hollow Drift is the next jump.',
} as const;

export const PRISM_WARNING = 'These worlds fold light into Dawnglass Prisms. Tiny. Dangerous. We take them.';

export const SOCKET_LINE = 'Five sockets filled. Prisms! Five prisms.';

export const BETRAYAL_LINES: { name: string; text: string }[] = [
  { name: 'Vera', text: 'Ship lock engaged. All six prisms are in my Prism Engine.' },
  { name: 'Vera', text: 'Who do you think built their prison ship? I knew every lock. I designed half of them.' },
  { name: 'Vera', text: 'I was the Thalvek prism engineer. My first test burned out a colony moon. I left with the plans.' },
  { name: 'Vera', text: 'They were trying to stop me. You carried the light straight to the weapon.' },
];

export const ENDING_LINES = [
  'The Prism Engine goes quiet.',
  'The sector map lights back up, one world at a time.',
  'The Veil Routes are just roads again.',
];

export const ALLY_RETURNS = [
  { faction: 'Cinderfolk', line: 'Forgewarden sends the fire rate back. Burn her engine, not our sky.' },
  { faction: 'SuperPink', line: 'Bloom Matriarch returns your shield. Hold.' },
  { faction: 'Tidekin', line: 'Deepmaw gives the torpedoes back. They will hunt her.' },
  { faction: 'Drift Miners', line: 'Hollow Rig unlocks the side streams.' },
  { faction: 'Rime Choir', line: 'The Choir returns the laser. Cut the dark.' },
  { faction: 'MegaDark', line: 'Night Bastion opens a lane. The last prism was never hers to fire.' },
  { faction: 'Thalvek', line: 'The Thalvek open the last lock. Finish what we could not.' },
];
