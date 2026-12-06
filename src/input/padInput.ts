import { padFamily, readPad, type GamepadLike, type PadFamily, type PadReading } from './padMap';

export type PadContext = 'play' | 'menu' | 'pause';
export type NavDir = 'up' | 'down' | 'left' | 'right';

/** What the ship should do this frame. Fed to Controls.setPad. */
export interface PadFrame {
  moveX: number;
  moveY: number;
  aimActive: boolean;
  aimX: number;
  aimY: number;
  fire: boolean;
}

export const EMPTY_PAD_FRAME: PadFrame = { moveX: 0, moveY: 0, aimActive: false, aimX: 0, aimY: 0, fire: false };

export interface PadEvents {
  /** Menu steps, with auto-repeat while the direction is held. */
  nav: NavDir[];
  confirm: boolean;
  back: boolean;
  /** Start pressed during play. */
  pause: boolean;
  /** Power-up slot indices pressed this frame. */
  slots: number[];
  /** Fire pressed this frame (rising edge, play only). */
  firePressed: boolean;
  /** A pad appeared or vanished since the last poll. */
  connected: { family: PadFamily; id: string } | null;
  disconnected: { family: PadFamily; id: string } | null;
  /** True when any pad had input this frame. */
  activity: boolean;
}

export interface PollOptions {
  /** A story line is on screen: the south button skips it instead of firing, like Space on a keyboard. */
  commsOpen?: boolean;
}

/** Hold a menu direction this long (ms) before it repeats, then repeat at the shorter interval. */
export const NAV_REPEAT_DELAY_MS = 400;
export const NAV_REPEAT_RATE_MS = 110;

type Control = 'south' | 'east' | 'start' | 'fire' | 'slot0' | 'slot1' | 'slot2';

function sameDir(a: PadReading['dir'], b: PadReading['dir']): boolean {
  return a === b;
}

/**
 * Turns raw pad snapshots into frame input and edge events.
 *
 * It keeps three pieces of memory: which buttons were down last poll (for edges),
 * the menu-direction repeat timer, and a latch. When the context changes (play to
 * menu, menu to play) every button still held is latched until it is released, so
 * the press that closed a menu does not also fire a shot and a trigger held at
 * death does not instantly pick "Restart".
 */
export class PadInput {
  private prev = new Set<Control>();
  private latched = new Set<Control>();
  private context: PadContext = 'menu';
  private known = new Map<number, { family: PadFamily; id: string }>();
  private navDir: PadReading['dir'] = '';
  private navNext = 0;
  /** A direction already held when the menu appeared does not step until it is released. */
  private navLatched = false;
  /** South skipped a story line and is still held: it must not start firing when the line goes away. */
  private southSkipped = false;
  private lastFamily: PadFamily = 'xbox';
  private lastActiveIndex = -1;

  family(): PadFamily {
    return this.lastFamily;
  }

  connectedCount(): number {
    return this.known.size;
  }

  /** Forget held buttons and the repeat timer. Call when the page loses focus. */
  reset(): void {
    this.southSkipped = false;
    this.prev.clear();
    this.latched.clear();
    this.navDir = '';
  }

  poll(
    pads: ReadonlyArray<GamepadLike | null | undefined>,
    now: number,
    context: PadContext,
    options: PollOptions = {},
  ): { frame: PadFrame; events: PadEvents } {
    const events: PadEvents = {
      nav: [],
      confirm: false,
      back: false,
      pause: false,
      slots: [],
      firePressed: false,
      connected: null,
      disconnected: null,
      activity: false,
    };

    const live = pads.filter((pad): pad is GamepadLike => !!pad && pad.connected);
    const seen = new Set<number>();
    for (const pad of live) {
      seen.add(pad.index);
      if (!this.known.has(pad.index)) {
        const info = { family: padFamily(pad.id), id: pad.id };
        this.known.set(pad.index, info);
        events.connected = info;
        this.lastFamily = info.family;
      }
    }
    for (const [index, info] of [...this.known]) {
      if (seen.has(index)) continue;
      this.known.delete(index);
      events.disconnected = info;
      if (this.lastActiveIndex === index) this.lastActiveIndex = -1;
    }
    if (this.known.size === 0) {
      this.prev.clear();
      this.latched.clear();
      this.navDir = '';
      this.navLatched = false;
      this.context = context;
      return { frame: EMPTY_PAD_FRAME, events };
    }

    // Merge every connected pad: buttons OR together and the stick pushed hardest wins.
    const merged = mergeReadings(live.map((pad) => ({ pad, reading: readPad(pad) })));
    if (merged.activePad) {
      this.lastActiveIndex = merged.activePad.index;
      this.lastFamily = padFamily(merged.activePad.id);
    }
    const reading = merged.reading;
    events.activity = reading.active;

    if (context !== this.context) {
      this.context = context;
      this.latched = new Set(this.held(reading, options));
      this.navDir = reading.dir;
      this.navLatched = reading.dir !== '';
    }

    if (!reading.south) this.southSkipped = false;
    const down = this.held(reading, options);
    const edge = (control: Control): boolean => {
      if (!down.includes(control)) return false;
      if (this.latched.has(control)) return false;
      return !this.prev.has(control);
    };
    // Anything that has been released stops being latched.
    for (const control of [...this.latched]) if (!down.includes(control)) this.latched.delete(control);

    if (context === 'play') {
      if (edge('start')) events.pause = true;
      if (edge('fire')) events.firePressed = true;
      for (let slot = 0; slot < 3; slot += 1) {
        if (edge(`slot${slot}` as Control)) events.slots.push(slot);
      }
      if (options.commsOpen && edge('south')) {
        events.confirm = true;
        this.southSkipped = true;
      }
    } else {
      if (edge('south')) events.confirm = true;
      if (edge('east')) events.back = true;
      if (context === 'pause' && edge('start')) events.back = true;
      this.stepNav(reading.dir, now, events);
    }

    this.prev = new Set(down);
    const firing = context === 'play' && down.includes('fire') && !this.latched.has('fire');
    const frame: PadFrame =
      context === 'play'
        ? {
            moveX: reading.moveX,
            moveY: reading.moveY,
            aimActive: reading.aimActive,
            aimX: reading.aimX,
            aimY: reading.aimY,
            fire: firing,
          }
        : EMPTY_PAD_FRAME;
    return { frame, events };
  }

  private held(reading: PadReading, options: PollOptions): Control[] {
    const list: Control[] = [];
    if (reading.south) list.push('south');
    if (reading.east) list.push('east');
    if (reading.start) list.push('start');
    // South fires in play unless a story line is waiting to be skipped. The triggers always fire.
    if (reading.fireTrigger || (reading.south && !options.commsOpen && !this.southSkipped)) list.push('fire');
    reading.slots.forEach((on, index) => {
      if (on) list.push(`slot${index}` as Control);
    });
    return list;
  }

  private stepNav(dir: PadReading['dir'], now: number, events: PadEvents): void {
    if (dir === '') {
      this.navDir = '';
      this.navLatched = false;
      return;
    }
    if (this.navLatched) {
      if (sameDir(dir, this.navDir)) return;
      this.navLatched = false;
    }
    if (!sameDir(dir, this.navDir)) {
      this.navDir = dir;
      this.navNext = now + NAV_REPEAT_DELAY_MS;
      events.nav.push(dir);
      return;
    }
    if (now >= this.navNext) {
      this.navNext = now + NAV_REPEAT_RATE_MS;
      events.nav.push(dir);
    }
  }
}

function mergeReadings(entries: Array<{ pad: GamepadLike; reading: PadReading }>): { reading: PadReading; activePad: GamepadLike | null } {
  let activePad: GamepadLike | null = null;
  const base: PadReading = {
    moveX: 0,
    moveY: 0,
    aimX: 0,
    aimY: 0,
    aimActive: false,
    fireTrigger: false,
    south: false,
    east: false,
    slots: [false, false, false],
    start: false,
    dir: '',
    active: false,
  };
  for (const { pad, reading } of entries) {
    if (reading.active) activePad = pad;
    if (Math.hypot(reading.moveX, reading.moveY) > Math.hypot(base.moveX, base.moveY)) {
      base.moveX = reading.moveX;
      base.moveY = reading.moveY;
    }
    if (Math.hypot(reading.aimX, reading.aimY) > Math.hypot(base.aimX, base.aimY)) {
      base.aimX = reading.aimX;
      base.aimY = reading.aimY;
    }
    base.aimActive = base.aimActive || reading.aimActive;
    base.fireTrigger = base.fireTrigger || reading.fireTrigger;
    base.south = base.south || reading.south;
    base.east = base.east || reading.east;
    base.start = base.start || reading.start;
    base.slots = [base.slots[0] || reading.slots[0], base.slots[1] || reading.slots[1], base.slots[2] || reading.slots[2]];
    if (base.dir === '') base.dir = reading.dir;
    base.active = base.active || reading.active;
  }
  return { reading: base, activePad };
}
