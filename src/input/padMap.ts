/**
 * Gamepad mapping. Pure functions only: nothing here touches the browser, so the
 * button layout, dead zones and prompt labels are all covered by `npm test`.
 *
 * Buttons follow the W3C "standard" layout, which Chrome, Edge, Firefox and Safari
 * use for Xbox, PlayStation, Switch Pro and Steam Deck / Steam Input pads:
 *   0 south (A / Cross / Switch B)   1 east (B / Circle / Switch A)
 *   2 west (X / Square / Switch Y)   3 north (Y / Triangle / Switch X)
 *   4 left bumper   5 right bumper   6 left trigger   7 right trigger
 *   8 back / select   9 start   10 left stick click   11 right stick click
 *   12 d-pad up   13 down   14 left   15 right   16 home
 * Axes: 0 / 1 left stick x / y, 2 / 3 right stick x / y.
 */

export type PadFamily = 'xbox' | 'playstation' | 'switch' | 'deck' | 'generic';

export interface PadButtonLike {
  pressed: boolean;
  value: number;
}

export interface GamepadLike {
  id: string;
  index: number;
  connected: boolean;
  mapping?: string;
  axes: readonly number[];
  buttons: readonly PadButtonLike[];
}

export const BTN = {
  south: 0,
  east: 1,
  west: 2,
  north: 3,
  lb: 4,
  rb: 5,
  lt: 6,
  rt: 7,
  select: 8,
  start: 9,
  l3: 10,
  r3: 11,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;

/** Left-stick dead zone as a fraction of full travel. Stick drift on worn pads stays under this. */
export const MOVE_DEAD_ZONE = 0.2;
/** Right-stick dead zone for laser aim. */
export const AIM_DEAD_ZONE = 0.3;
/** A trigger counts as held past this much travel. */
export const TRIGGER_THRESHOLD = 0.35;
/** A stick pushed past this engages a menu direction; it must fall below RELEASE to re-arm. */
export const NAV_ENGAGE = 0.6;
export const NAV_RELEASE = 0.4;

export interface Vec2 {
  x: number;
  y: number;
}

/**
 * Radial dead zone: inside `dead` the stick reads zero, outside it the travel is
 * rescaled so the rim still reads 1. Output length is in [0, 1].
 */
export function radialDeadZone(x: number, y: number, dead: number): Vec2 {
  const raw = Math.hypot(x, y);
  if (!Number.isFinite(raw) || raw <= dead) return { x: 0, y: 0 };
  const length = Math.min(1, raw);
  const scaled = (length - dead) / (1 - dead);
  return { x: (x / raw) * scaled, y: (y / raw) * scaled };
}

/**
 * Ship steering from a stick. Same response curve as the touch joystick
 * (`stickResponse` in controls.ts): travel to the power 1.5, so a light push creeps
 * and a full push reaches full speed.
 */
export function moveFromStick(x: number, y: number): Vec2 {
  const out = radialDeadZone(x, y, MOVE_DEAD_ZONE);
  const mag = Math.hypot(out.x, out.y);
  if (mag === 0) return out;
  const speed = mag ** 1.5;
  return { x: (out.x / mag) * speed, y: (out.y / mag) * speed };
}

export function padFamily(id: string): PadFamily {
  const text = id.toLowerCase();
  // "Xbox Wireless Controller" also contains "wireless controller", so Xbox is checked first.
  if (/(xbox|045e|xinput|microsoft)/.test(text)) return 'xbox';
  if (/(054c|dualshock|dualsense|playstation|wireless controller|ps4|ps5)/.test(text)) return 'playstation';
  if (/(057e|nintendo|pro controller|switch)/.test(text)) return 'switch';
  if (/(28de|steam|valve)/.test(text)) return 'deck';
  return 'generic';
}

function pressed(pad: GamepadLike, index: number): boolean {
  const button = pad.buttons[index];
  return !!button && (button.pressed || button.value > 0.5);
}

function trigger(pad: GamepadLike, index: number): boolean {
  const button = pad.buttons[index];
  return !!button && (button.pressed || button.value > TRIGGER_THRESHOLD);
}

function axis(pad: GamepadLike, index: number): number {
  const value = pad.axes[index];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** Everything one pad is doing this instant, already mapped to game meaning. */
export interface PadReading {
  /** Analog ship steering in [-1, 1]. The stick wins over the d-pad when both are used. */
  moveX: number;
  moveY: number;
  /** Raw right stick after its dead zone, for laser aim. */
  aimX: number;
  aimY: number;
  aimActive: boolean;
  /** Fire button: right trigger, right bumper, or the south face button. */
  fireTrigger: boolean;
  south: boolean;
  east: boolean;
  /** Power-up slots 1 to 3: west, north, east face buttons. */
  slots: [boolean, boolean, boolean];
  start: boolean;
  /** Menu direction from the d-pad or left stick, '' for none. */
  dir: '' | 'up' | 'down' | 'left' | 'right';
  /** Any button down or stick off center. Drives "a controller is the active input". */
  active: boolean;
}

export function readPad(pad: GamepadLike): PadReading {
  const lx = axis(pad, 0);
  const ly = axis(pad, 1);
  const stick = moveFromStick(lx, ly);
  const up = pressed(pad, BTN.up);
  const down = pressed(pad, BTN.down);
  const left = pressed(pad, BTN.left);
  const right = pressed(pad, BTN.right);
  let moveX = stick.x;
  let moveY = stick.y;
  if (up || down || left || right) {
    // The d-pad is digital: full speed in its direction, diagonals normalized. It overrides the stick.
    let dx = (right ? 1 : 0) - (left ? 1 : 0);
    let dy = (down ? 1 : 0) - (up ? 1 : 0);
    const mag = Math.hypot(dx, dy);
    if (mag > 0) {
      dx /= mag;
      dy /= mag;
      moveX = dx;
      moveY = dy;
    }
  }
  const aim = radialDeadZone(axis(pad, 2), axis(pad, 3), AIM_DEAD_ZONE);
  const aimActive = aim.x !== 0 || aim.y !== 0;
  const south = pressed(pad, BTN.south);
  const east = pressed(pad, BTN.east);
  const west = pressed(pad, BTN.west);
  const north = pressed(pad, BTN.north);
  const start = pressed(pad, BTN.start);
  let dir: PadReading['dir'] = '';
  if (up) dir = 'up';
  else if (down) dir = 'down';
  else if (left) dir = 'left';
  else if (right) dir = 'right';
  else {
    const ax = Math.abs(lx);
    const ay = Math.abs(ly);
    if (Math.max(ax, ay) >= NAV_ENGAGE) {
      dir = ax > ay ? (lx < 0 ? 'left' : 'right') : ly < 0 ? 'up' : 'down';
    }
  }
  const anyButton = pad.buttons.some((button) => button.pressed || button.value > TRIGGER_THRESHOLD);
  const active = anyButton || stick.x !== 0 || stick.y !== 0 || aimActive;
  return {
    moveX,
    moveY,
    aimX: aim.x,
    aimY: aim.y,
    aimActive,
    fireTrigger: trigger(pad, BTN.rt) || pressed(pad, BTN.rb),
    south,
    east,
    slots: [west, north, east],
    start,
    dir,
    active,
  };
}

export type InputFamily = PadFamily | 'keyboard';

export interface PromptSet {
  confirm: string;
  back: string;
  fire: string;
  slots: [string, string, string];
  pause: string;
  move: string;
  aim: string;
  menuMove: string;
}

const XBOX: PromptSet = {
  confirm: 'A',
  back: 'B',
  fire: 'RT',
  slots: ['X', 'Y', 'B'],
  pause: 'Menu',
  move: 'L Stick',
  aim: 'R Stick',
  menuMove: 'D-pad',
};

const PROMPTS: Record<InputFamily, PromptSet> = {
  xbox: XBOX,
  deck: XBOX,
  generic: XBOX,
  playstation: {
    confirm: '✕',
    back: '○',
    fire: 'R2',
    slots: ['□', '△', '○'],
    pause: 'Options',
    move: 'L Stick',
    aim: 'R Stick',
    menuMove: 'D-pad',
  },
  // Nintendo labels sit where the face buttons physically are: the standard "south" button is B.
  switch: {
    confirm: 'B',
    back: 'A',
    fire: 'ZR',
    slots: ['Y', 'X', 'A'],
    pause: '+',
    move: 'L Stick',
    aim: 'R Stick',
    menuMove: 'D-pad',
  },
  keyboard: {
    confirm: 'Enter',
    back: 'Esc',
    fire: 'Space',
    slots: ['1', '2', '3'],
    pause: 'Esc',
    move: 'WASD',
    aim: 'Q E',
    menuMove: 'Arrows',
  },
};

export function promptsFor(family: InputFamily): PromptSet {
  return PROMPTS[family] ?? XBOX;
}

export function familyName(family: PadFamily): string {
  switch (family) {
    case 'playstation':
      return 'PlayStation controller';
    case 'switch':
      return 'Switch Pro controller';
    case 'deck':
      return 'Steam controller';
    case 'xbox':
      return 'Xbox controller';
    default:
      return 'Controller';
  }
}
