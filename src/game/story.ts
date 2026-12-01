/**
 * Placeholder story names. Rename them here and the campaign follows.
 * Azhurel, Aurelith, and the faction names are stand-ins.
 */

export const STORY = {
  race: 'Azhurel',
  prism: 'Aurelith',
  routes: 'Veil Routes',
  vera: 'Vera',
  engine: 'Prism Engine',
  playerCall: 'Scout',
} as const;

export type VeraMood = 'neutral' | 'smiling' | 'worried';

export interface VeraLine {
  text: string;
  mood: VeraMood;
}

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

export const INTRO_TEXT =
  "You were sent on an exploratory mission to map the Veil Routes, hidden jump paths to worlds not yet reached. They're the only known way to cross the dark unseen.\n\nAmong your travels, your path was interrupted by an obscure race called the Azhurel, who captured you shortly afterward with intent to extract the mapped data from your ship's memory core.\n\nYou wake in a cell inside their ship.";

export const TRANSMISSION_LINE = 'Transmission incoming...';

export const CELL_COMMAND =
  "This is Vera from command. I've managed to breach the security system on the Azhurel ship you're on. I'm going to get you out, but I need you to move fast before they boot me out. Follow my instructions closely and I'll meet you on the outside.";

export const PROLOGUE_LINES: { name: string; text: string; mood?: VeraMood }[] = [
  { name: 'Vera', text: 'Phew! I thought I lost ya.', mood: 'smiling' },
  { name: 'Vera', text: "This is Vera from command. I've managed to breach the security system on the Azhurel ship you're on.", mood: 'smiling' },
  { name: 'Vera', text: "I'm going to get you out, but I need you to move fast before they boot me out.", mood: 'worried' },
  { name: 'Vera', text: "Follow my instructions closely and I'll meet you on the outside.", mood: 'smiling' },
];

export const BREAKOUT_SECTIONS = ['Cell block', 'Corridors', 'Hangar bay'] as const;

/** One line when each escape section ends. */
export const BREAKOUT_DIRECTIONS: VeraLine[] = [
  { text: 'Left corridor. Keep moving.', mood: 'neutral' },
  { text: 'Hangar bay is open. Stay along the wall.', mood: 'worried' },
  { text: 'Those doors are closing in. Break them.', mood: 'worried' },
];

export const BREAKOUT_CLEAR: VeraLine = {
  text: "There you are. I'm right here with you.",
  mood: 'smiling',
};

/** Spoken once, in the quiet after the first wave of a sector. */
export const WAVE_CLEAR: VeraLine = { text: 'That wave is down. Stay with me.', mood: 'smiling' };

export const ROSE_OPEN: VeraLine = {
  text: 'These enemies are from the SuperPink Sector. Pink hulls, little bows.',
  mood: 'smiling',
};

export const DARK_OPEN: VeraLine = {
  text: 'These enemies are from the planet MegaDark. Black ships and red fire.',
  mood: 'worried',
};

/** Transit between Tidehollow and Hollow Drift. The name is a placeholder. */
export const SHATTER = {
  name: 'The Shatter Belt',
  tint: 'rgba(110, 86, 58, 0.2)',
} as const;

export const SHATTER_LINES = {
  open: { text: 'Clear lane. I will keep the channel open.', mood: 'neutral' },
  before: { text: 'Quiet out here. I like this stretch.', mood: 'smiling' },
  after: { text: 'You alright? That came out of nowhere.', mood: 'worried' },
  giant: { text: 'Hold on. That one is not drifting past.', mood: 'worried' },
  done: { text: 'We are through. Hollow Drift is the next jump.', mood: 'smiling' },
} as const satisfies Record<string, VeraLine>;

export const PRISM_WARNING: VeraLine = {
  text: 'These worlds fold light into Aurelith prisms. Tiny. Dangerous. We take them.',
  mood: 'worried',
};

export function prismSocketLine(upgrade: string): VeraLine {
  return { text: `${upgrade}. ${STORY.prism} is socketed.`, mood: 'smiling' };
}

export const SOCKET_LINE: VeraLine = { text: 'Five sockets filled. Prisms! Five prisms.', mood: 'neutral' };

export const BETRAYAL_LINES: { name: string; text: string; mood: VeraMood }[] = [
  { name: 'Vera', text: 'Ship lock engaged. All six prisms are in my Prism Engine.', mood: 'neutral' },
  { name: 'Vera', text: 'Who do you think built their prison ship? I knew every lock. I designed half of them.', mood: 'neutral' },
  { name: 'Vera', text: 'I was the Azhurel prism engineer. My first test burned out a colony moon. I left with the plans.', mood: 'neutral' },
  { name: 'Vera', text: 'They were trying to stop me. You carried the light straight to the weapon.', mood: 'neutral' },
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
  { faction: 'Azhurel', line: 'The Azhurel open the last lock. Finish what we could not.' },
];
