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

export type PortraitId =
  | 'warden'
  | 'brann'
  | 'tilla'
  | 'peony'
  | 'briar'
  | 'murrow'
  | 'glimmer'
  | 'grist'
  | 'moss'
  | 'solenne'
  | 'brin'
  | 'nox'
  | 'kest';

/** The pilot or creature who speaks for a boss or mini-boss. The unit keeps its own name. */
export interface Speaker {
  name: string;
  portrait: PortraitId;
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
  /** Speaks the boss taunt. */
  bossVoice: Speaker;
  /** Speaks the mini-boss line. */
  miniVoice: Speaker;
  /** The mini-boss pilot's line as it appears. */
  miniLine: string;
  /** The mini-boss pilot's line as it goes down. */
  miniDefeat: string;
}

export const STORY_SECTORS: readonly StorySector[] = [
  {
    name: 'Cinder Reach',
    world: 'ember',
    faction: 'Cinderfolk',
    boss: 'Forgewarden',
    mini: 'Ember Smith',
    bossVoice: { name: 'Brann Ashforge', portrait: 'brann' },
    miniVoice: { name: 'Tilla Sparks', portrait: 'tilla' },
    miniLine: 'Forge is closed, outsider. Turn back before I hammer you flat.',
    miniDefeat: 'Ow! Fine, fine. Brann will melt you down himself.',
    upgrade: 'Fire rate',
    tint: 'rgba(180, 50, 16, 0.22)',
    taunt: 'Take it, thief. You have no idea what you have done.',
  },
  {
    name: 'Rosefall',
    world: 'rose',
    faction: 'SuperPink',
    boss: 'Bloom Matriarch',
    mini: 'Thornbow',
    bossVoice: { name: 'Mother Peony', portrait: 'peony' },
    miniVoice: { name: 'Briar', portrait: 'briar' },
    miniLine: 'Every petal out here is loaded. Smile for the thorns!',
    miniDefeat: 'My bow! Mother Peony is going to be so mad at you.',
    upgrade: 'Shield',
    tint: 'rgba(180, 40, 110, 0.2)',
    taunt: 'Get off our claim, raider!',
  },
  {
    name: 'Tidehollow',
    world: 'tide',
    faction: 'Tidekin',
    boss: 'Deepmaw',
    mini: 'Lure Herald',
    bossVoice: { name: 'Old Murrow', portrait: 'murrow' },
    miniVoice: { name: 'Glimmer', portrait: 'glimmer' },
    miniLine: 'Follow the little light, surface thing. Deeper. Deeper.',
    miniDefeat: "Light's out for me... but Old Murrow is still awake.",
    upgrade: 'Homing torpedoes',
    tint: 'rgba(10, 80, 110, 0.28)',
    taunt: 'The Tide Aurelith is not yours to surface.',
  },
  {
    name: 'Hollow Drift',
    world: 'drift',
    faction: 'Drift Miners',
    boss: 'Hollow Rig',
    mini: 'Borehound',
    bossVoice: { name: 'Foreman Grist', portrait: 'grist' },
    miniVoice: { name: 'Digger Moss', portrait: 'moss' },
    miniLine: 'Claim jumper on the line! Borehound, dig in!',
    miniDefeat: "Borehound's stuck! Foreman, they're coming your way!",
    upgrade: 'Side streams',
    tint: 'rgba(90, 70, 40, 0.2)',
    taunt: 'That rock was marked. Leave the Aurelith in the shaft.',
  },
  {
    name: 'Rime Expanse',
    world: 'rime',
    faction: 'Rime Choir',
    boss: 'Rime Choir',
    mini: 'Chime Cantor',
    bossVoice: { name: 'First Voice Solenne', portrait: 'solenne' },
    miniVoice: { name: 'Brin', portrait: 'brin' },
    miniLine: 'Hear that ring? That is the ice telling you to go home.',
    miniDefeat: 'The ring fades... the First Voice will finish my song.',
    upgrade: 'Laser',
    tint: 'rgba(170, 210, 230, 0.16)',
    taunt: 'You slow. The ice keeps what you came to steal.',
  },
  {
    name: 'Umbral Deep',
    world: 'umbra',
    faction: 'MegaDark',
    boss: 'Night Bastion',
    mini: 'Watch Spire',
    bossVoice: { name: 'Marshal Nox', portrait: 'nox' },
    miniVoice: { name: 'Sentry Kest', portrait: 'kest' },
    miniLine: 'Watch Spire sees you, pilot. The Marshal will hear of this.',
    miniDefeat: 'Spire down. Marshal, the outsider is through.',
    upgrade: 'None',
    tint: 'rgba(0, 0, 0, 0.2)',
    taunt: 'Turn the ship around. The dark is keeping the last light safe.',
  },
];

/** The Azhurel warden behind the Breakout's hangar door. */
export const HANGAR_VOICE: Speaker = { name: 'Warden Ozren', portrait: 'warden' };
export const HANGAR_TAUNT = 'Cell block breach. Turn around, prisoner. These doors do not open for you.';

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

/** Vera's second line when she arrives: she flies the pilot's wing through Cinder Reach. */
export const VERA_JOIN: VeraLine = {
  text: "I'll fly your wing through Cinder Reach. Stay close.",
  mood: 'smiling',
};

/** Vera's goodbye when the first Aurelith is taken. She flies off-screen after it. */
export const VERA_LEAVES: VeraLine = {
  text: "One Aurelith down! Good work, scout. I'm headed back to base to prep the Aurelith sockets. You stay here and keep up the good work!",
  mood: 'smiling',
};

/** Spoken once, in the quiet after the first wave of a sector. */
export const WAVE_CLEAR: VeraLine = { text: 'That wave is down. Stay with me.', mood: 'smiling' };

export const ROSE_OPEN: VeraLine = {
  text: 'These enemies are from the SuperPink Sector. Pink hulls, little bows.',
  mood: 'smiling',
};

export const DARK_OPEN: VeraLine = {
  text: 'These enemies are from the planet MegaDark. Black ships and red fire. Their walkers shoot fast and straight down, so never sit right under one.',
  mood: 'worried',
};

/** Breakout opener: the red tripwires that sweep the corridors. */
export const BREAKOUT_WIRES: VeraLine = {
  text: 'See those red tripwires? Each one covers half the corridor and climbs up the screen. Slide into the open half and let it pass.',
  mood: 'worried',
};

/** Tidehollow opener: the current pushes the ship side to side. */
export const TIDE_OPEN: VeraLine = {
  text: 'Feel that? Tidehollow has a current. It pushes you side to side, so steer against the drift and keep your eyes up.',
  mood: 'neutral',
};

/** Before Deepmaw: its whirlpool drags the ship. */
export const DEEPMAW_PULL: VeraLine = {
  text: 'Careful, Deepmaw makes whirlpools. When one opens it drags you toward it. Fly away from the swirl until it lets go.',
  mood: 'worried',
};

/** Hollow Drift opener: loose rock and mines. */
export const DRIFT_OPEN: VeraLine = {
  text: 'Hollow Drift is all loose rock and old mines. A mine pops a ring of shots soon after it shows up, so give it room or shoot it first.',
  mood: 'worried',
};

/** Rime Expanse opener: the cold slows the ship. */
export const RIME_OPEN: VeraLine = {
  text: 'Brr. The cold out here slows your thrusters, so the ship lags behind your steering. Start your dodges early.',
  mood: 'neutral',
};

/** Finale: Vera kills the lights. */
export const FINALE_DARK: VeraLine = {
  text: 'Lights out, sweet pilot. Follow your laser and my glow. That is all you get now.',
  mood: 'neutral',
};

/** Transit between Tidehollow and Hollow Drift. The name is a placeholder. */
export const SHATTER = {
  name: 'The Shatter Belt',
  tint: 'rgba(110, 86, 58, 0.2)',
} as const;

export const SHATTER_LINES = {
  open: { text: 'Clear lane through the Shatter Belt. I will keep the channel open.', mood: 'neutral' },
  before: { text: 'Quiet out here. I like this stretch.', mood: 'smiling' },
  /** Plays as the screen starts shaking, right before the meteor shower. */
  warn: { text: 'Feel that rumble? Meteor shower incoming! Keep moving, and the big rocks split when you shoot them.', mood: 'worried' },
  after: { text: 'You alright? That came out of nowhere.', mood: 'worried' },
  giant: { text: 'Hold on. That one is not drifting past. It is as wide as the lane, so stay out from under it and keep shooting.', mood: 'worried' },
  done: { text: 'We are through. Hollow Drift is the next jump.', mood: 'smiling' },
} as const satisfies Record<string, VeraLine>;

export const PRISM_WARNING: VeraLine = {
  text: 'These worlds fold light into Aureliths. Tiny. Dangerous. We take them.',
  mood: 'worried',
};

/**
 * Vera's Sector 1 lesson, queued ahead of the Ember briefing: what an
 * Aurelith is, and her cover story for collecting them.
 */
export const AURELITH_LESSON: VeraLine[] = [
  {
    text: 'Quick lesson before the shooting starts. Every world out here stores its power in the same place — an Aurelith. Light, condensed and packed solid. A whole planet\'s power in a crystal you could hold in one hand.',
    mood: 'smiling',
  },
  {
    text: 'And they\'ve stopped just storing it, sweet pilot — they\'re learning to point it. So we take them first. One world, one Aurelith at a time. A world without its Aurelith is a world disarmed — and that light stays out of the war.',
    mood: 'smiling',
  },
];

/** Vera points at Cinder Reach's Aurelith, right after the lesson. */
export const EMBER_BRIEFING: VeraLine = {
  text: 'See that glow? That\'s this world\'s — the Ember Aurelith, right at the heart of their forge. They\'ve been stockpiling. We can\'t let them keep it.',
  mood: 'worried',
};

export function prismSocketLine(upgrade: string): VeraLine {
  return { text: `${upgrade}. ${STORY.prism} is socketed.`, mood: 'smiling' };
}

export const SOCKET_LINE: VeraLine = { text: 'Five sockets filled. Prisms! Five prisms.', mood: 'neutral' };

export const BETRAYAL_LINES: { name: string; text: string; mood: VeraMood }[] = [
  { name: 'Vera', text: 'Ship lock engaged. All six Aureliths are in my Prism Engine.', mood: 'neutral' },
  { name: 'Vera', text: 'Who do you think built their prison ship? I knew every lock. I designed half of them.', mood: 'neutral' },
  { name: 'Vera', text: 'The stockpiles? The great war they were planning? I wrote that story, sweet pilot. Every word of it.', mood: 'neutral' },
  { name: 'Vera', text: 'Those worlds never had a bad intention in them. They were defending their Aureliths — from us. From Azhurel. I just needed a thief they\'d never see coming.', mood: 'neutral' },
  { name: 'Vera', text: 'Six worlds raised their hands at you for exactly one reason: you were taking their light. Everything else, they were precisely what they looked like — people protecting their homes.', mood: 'neutral' },
  { name: 'Vera', text: 'Azhurel wanted the light, and Azhurel gets what it wants. I simply found the hands to fetch it. Yours.', mood: 'neutral' },
  { name: 'Vera', text: 'I am Azhurel, sweet pilot. I always was. My first real test lit up a whole colony moon… and then it didn\'t. Command called it a disaster. Azhurel called it proof.', mood: 'neutral' },
  { name: 'Vera', text: 'So Azhurel gave me a new name and put me in your ear. And you, sweet pilot, flew me the last mile.', mood: 'neutral' },
];

/** The MegaDark leader confirms the truth as the six factions arrive. */
export const ALLY_CONFIRM_LINE = 'We told you, pilot. We were only ever defending our light. Now — let\'s take it back.';

export const ENDING_LINES = [
  'The Prism Engine goes quiet.',
  'The sector map lights back up, one world at a time.',
  'The Veil Routes are just roads again.',
];

/** Marshal Nox's gift in the last finale stage: a red nova that bursts from the ship. */
export const RED_NOVA = 'Red Nova';

/**
 * The six raided factions, and only they, come back in the finale. One pilot flies
 * each stage beside you, in the order you met them, and hands back their upgrade.
 */
export const ALLY_RETURNS = [
  { faction: 'Cinderfolk', upgrade: 'Fire rate', line: 'Brann Ashforge, back from the forge. Your fire rate is yours again. Burn her engine, not our sky.' },
  { faction: 'SuperPink', upgrade: 'Shield', line: 'Mother Peony is here, dear. Your shield is back. Stay close to the petals.' },
  { faction: 'Tidekin', upgrade: 'Homing torpedoes', line: 'Old Murrow rises. The torpedoes are yours again. Let them hunt her.' },
  { faction: 'Drift Miners', upgrade: 'Side streams', line: 'Foreman Grist on the line. Side streams unlocked. Let us dig her out.' },
  { faction: 'Rime Choir', upgrade: 'Laser', line: 'The First Voice returns. Take back your laser and cut through her light.' },
  { faction: 'MegaDark', upgrade: RED_NOVA, line: `Marshal Nox. ${ALLY_CONFIRM_LINE} Take the Red Nova.` },
];

/** Vera after each finale stage falls. The last one plays at her defeat, before the ending. */
export const VERA_STAGE_FALLS: VeraLine[] = [
  { text: 'No. That was my own wing you just beat. You were never supposed to be this good.', mood: 'worried' },
  { text: 'The Ember light is slipping out of me! Brann, that fire is not yours anymore!', mood: 'worried' },
  { text: 'My petals are wilting. Why do they keep coming back for you?', mood: 'worried' },
  { text: 'The tide is draining out of the Engine. I can feel it pulling away. Stop!', mood: 'worried' },
  { text: 'Get out of my engine! Those streams were mine. Mine!', mood: 'worried' },
  { text: 'So cold. The Choir took its light back. I cannot see the lanes anymore.', mood: 'worried' },
  { text: 'Azhurel promised... The light is leaving me, sweet pilot. All of it.', mood: 'worried' },
];
