import { DRAG_FOLLOW } from './constants';
import { LASER_AIM_RADIUS } from './laserAim';

/** Fraction of the stick radius that does not move the ship. */
export const STICK_DEAD_ZONE = 0.09;

/** Extra reach around an ability icon so a finger is not stolen by the fire button or a drag. */
export const SLOT_HIT_SLOP = 12;

/**
 * Analog stick output in [-1, 1]. `t` is the travel from the dead zone to the
 * rim, clamped at the edge. Speed fraction is `t` to the power 1.5.
 */
/** Left mouse is -1 and right or middle mouse is -2. iOS touch identifiers are large negative numbers. */
function isMouseId(id: number): boolean {
  return id === -1 || id === -2;
}

export function stickResponse(dx: number, dy: number, radius: number): { x: number; y: number } {
  if (radius <= 0) return { x: 0, y: 0 };
  const mag = Math.hypot(dx, dy);
  if (mag === 0) return { x: 0, y: 0 };
  const raw = Math.min(1, mag / radius);
  if (raw <= STICK_DEAD_ZONE) return { x: 0, y: 0 };
  const t = (raw - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE);
  const speed = t ** 1.5;
  return { x: (dx / mag) * speed, y: (dy / mag) * speed };
}

export interface ControlFrame {
  moveActive: boolean;
  targetX: number;
  targetY: number;
  firing: boolean;
  keyX: number;
  keyY: number;
  fireDragX: number;
  fireDragY: number;
  stickX: number;
  stickY: number;
  hoverActive: boolean;
  hoverX: number;
  hoverY: number;
  laserAimActive: boolean;
  laserAimX: number;
  laserAimY: number;
}

export interface BombRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One frame of gamepad input. Steering is analog in [-1, 1]; aim is the right stick, already dead-zoned. */
export interface PadControl {
  moveX: number;
  moveY: number;
  fire: boolean;
  aimActive: boolean;
  aimX: number;
  aimY: number;
}

export type PointerRole = 'play' | 'power' | 'chrome';
export type ControlScheme = 'joystick' | 'drag';

interface Track {
  id: number;
  role: 'move' | 'fire' | 'laser';
  x: number;
  y: number;
  originX: number;
  originY: number;
  shipX: number;
  shipY: number;
}

/**
 * Two-finger scheme: the first touch steers, the second touch fires.
 * Roles stay attached to the touch that claimed them. Lifting the move
 * finger does not turn the fire finger into a move finger.
 */
export class Controls {
  moveId: number | null = null;
  fireId: number | null = null;
  laserId: number | null = null;
  mouseFire = false;
  hoverX = 0;
  hoverY = 0;
  hoverActive = false;
  private pointers = new Map<number, Track>();
  private keys = new Set<string>();
  private inventoryRects: BombRect[] = [];
  private chromeRects: BombRect[] = [];
  private stickRect: BombRect | null = null;
  private fireRect: BombRect | null = null;
  private laserRect: BombRect | null = null;
  private scheme: ControlScheme = 'drag';
  private powerRequest: number | null = null;
  private chromeRequest = false;
  private pad: PadControl | null = null;

  setScheme(scheme: ControlScheme): void {
    if (this.scheme === scheme) return;
    this.scheme = scheme;
    this.clearTransient();
  }

  setActionRects(stick: BombRect | null, fire: BombRect | null): void {
    this.stickRect = stick;
    this.fireRect = fire;
  }

  setLaserRect(rect: BombRect | null): void {
    this.laserRect = rect;
  }

  setInventoryRects(rects: BombRect[]): void {
    this.inventoryRects = rects;
  }

  setChromeRects(rects: BombRect[]): void {
    this.chromeRects = rects;
  }

  /** Gamepad input for this frame, or null when no pad is steering. Touch and mouse keep priority while held. */
  setPad(pad: PadControl | null): void {
    this.pad = pad;
  }

  /** A gamepad button asked for power-up slot 0 to 2. Same request a tap on the icon makes. */
  requestPower(slot: number): void {
    if (!Number.isInteger(slot) || slot < 0 || slot > 2) return;
    this.powerRequest = slot;
  }

  consumePower(): number | null {
    const requested = this.powerRequest;
    this.powerRequest = null;
    return requested;
  }

  /**
   * The finger landed on an ability icon. Release a drag claim from that same
   * finger and arm the slot. A finger already on the fire button stays there.
   */
  claimPower(id: number, slot: number): void {
    if (!Number.isInteger(slot) || slot < 0 || slot > 2) return;
    if (this.fireId === id) return;
    this.pointerUp(id);
    this.powerRequest = slot;
  }

  onFireButton(x: number, y: number): boolean {
    return this.inside(this.fireRect, x, y);
  }

  /**
   * This finger is on the fire hit zone. Keep it as the trigger even if an
   * earlier coordinate check called it a drag or a slot.
   */
  claimFire(id: number, x: number, y: number, shipX: number, shipY: number): void {
    // -1 and -2 are the mouse buttons. iOS touch identifiers are large negatives.
    if (isMouseId(id)) return;
    if (this.fireId != null && this.fireId !== id) return;
    if (this.moveId === id) {
      this.pointers.delete(id);
      this.moveId = null;
    }
    if (this.laserId === id) this.laserId = null;
    this.fireId = id;
    const existing = this.pointers.get(id);
    if (existing) {
      existing.role = 'fire';
      existing.x = x;
      existing.y = y;
      return;
    }
    this.pointers.set(id, { id, role: 'fire', x, y, originX: x, originY: y, shipX, shipY });
  }

  /** The aim stick is live only while a laser rect is installed. */
  laserArmed(): boolean {
    return this.laserRect != null;
  }

  /** True when the point is on the aim stick and not on the fire button. */
  onLaserStick(x: number, y: number): boolean {
    return this.laserArmed() && this.inside(this.laserRect, x, y) && !this.onFireButton(x, y);
  }

  /**
   * This finger is on the laser stick. It never takes the fire button, a slot,
   * or any touch while the laser is off.
   */
  claimLaser(id: number, x: number, y: number): void {
    if (isMouseId(id)) return;
    if (!this.laserArmed()) return;
    if (this.fireId === id || this.onFireButton(x, y)) return;
    if (this.hitsInventory(x, y) >= 0) return;
    if (this.laserId != null && this.laserId !== id) return;
    if (this.moveId === id) {
      this.pointers.delete(id);
      this.moveId = null;
    }
    this.laserId = id;
    const existing = this.pointers.get(id);
    if (existing) {
      existing.role = 'laser';
      existing.x = x;
      existing.y = y;
      return;
    }
    this.pointers.set(id, { id, role: 'laser', x, y, originX: x, originY: y, shipX: 0, shipY: 0 });
  }

  consumeChrome(): boolean {
    const requested = this.chromeRequest;
    this.chromeRequest = false;
    return requested;
  }

  hover(x: number, y: number): void {
    this.hoverX = x;
    this.hoverY = y;
    this.hoverActive = true;
  }

  pointerDown(id: number, x: number, y: number, shipX: number, shipY: number): PointerRole {
    // A touchstart for an id we still hold means the earlier touchend never arrived.
    if (this.pointers.has(id)) this.pointerUp(id);
    const slot = this.hitsInventory(x, y);
    if (slot >= 0) {
      this.powerRequest = slot;
      return 'power';
    }
    if (this.hitsChrome(x, y)) {
      this.chromeRequest = true;
      return 'chrome';
    }
    if (!isMouseId(id) && this.fireId == null && this.inside(this.fireRect, x, y)) {
      this.fireId = id;
      this.pointers.set(id, { id, role: 'fire', x, y, originX: x, originY: y, shipX, shipY });
      return 'play';
    }
    if (!isMouseId(id) && this.inside(this.laserRect, x, y)) {
      this.claimLaser(id, x, y);
      return 'play';
    }
    if (this.scheme === 'joystick' && !isMouseId(id)) return this.claimPad(id, x, y, shipX, shipY);
    if (this.moveId == null) {
      this.moveId = id;
      this.pointers.set(id, {
        id,
        role: 'move',
        x,
        y,
        originX: x,
        originY: y,
        shipX,
        shipY,
      });
      return 'play';
    }
    if (this.fireRect == null && this.fireId == null) {
      this.fireId = id;
      this.pointers.set(id, {
        id,
        role: 'fire',
        x,
        y,
        originX: x,
        originY: y,
        shipX,
        shipY,
      });
    }
    return 'play';
  }

  pointerMove(id: number, x: number, y: number): void {
    const track = this.pointers.get(id);
    if (!track) return;
    track.x = x;
    track.y = y;
  }

  /** Drop fingers that are no longer on the screen. Mouse buttons stay until mouseup. */
  syncTouches(live: Iterable<number>): void {
    const down = new Set(live);
    for (const id of [...this.pointers.keys()]) {
      if (isMouseId(id) || down.has(id)) continue;
      this.pointerUp(id);
    }
  }

  pointerUp(id: number): void {
    const track = this.pointers.get(id);
    if (!track) return;
    this.pointers.delete(id);
    if (this.moveId === id) this.moveId = null;
    if (this.fireId === id) this.fireId = null;
    if (this.laserId === id) this.laserId = null;
  }

  /** Left button steers. Right or middle button fires, even if it lands first. */
  mouseDown(button: number, x: number, y: number, shipX: number, shipY: number): PointerRole {
    const slot = this.hitsInventory(x, y);
    if (slot >= 0) {
      this.powerRequest = slot;
      return 'power';
    }
    if (this.hitsChrome(x, y)) {
      this.chromeRequest = true;
      return 'chrome';
    }
    if (button === 0) {
      if (this.onFireButton(x, y)) {
        // A left-mouse hold on the fire button is a trigger hold, not a drag.
        // pointerDown refuses mouse ids for the fire role, so claim it here:
        // fireId -1 makes frame().firing true until mouseUp(0) releases it.
        if (this.fireId != null && this.fireId !== -1) return 'play';
        this.pointerUp(-1);
        this.fireId = -1;
        this.pointers.set(-1, { id: -1, role: 'fire', x, y, originX: x, originY: y, shipX, shipY });
        return 'play';
      }
      if (this.moveId != null && this.moveId !== -1) return 'play';
      this.pointerUp(-1);
      return this.pointerDown(-1, x, y, shipX, shipY);
    }
    if (button === 1 || button === 2) {
      this.mouseFire = true;
      if (this.fireId != null && this.fireId !== -2) return 'play';
      this.pointerUp(-2);
      this.fireId = -2;
      this.pointers.set(-2, {
        id: -2,
        role: 'fire',
        x,
        y,
        originX: x,
        originY: y,
        shipX,
        shipY,
      });
    }
    return 'play';
  }

  mouseMove(x: number, y: number): void {
    this.hover(x, y);
    this.pointerMove(-1, x, y);
    if (this.pointers.has(-2)) this.pointerMove(-2, x, y);
  }

  mouseUp(button: number): void {
    if (button === 0) this.pointerUp(-1);
    if (button === 1 || button === 2) {
      this.mouseFire = false;
      this.pointerUp(-2);
    }
  }

  keyDown(code: string): void {
    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
      this.powerRequest = Number(code.slice(-1)) - 1;
      return;
    }
    this.keys.add(code);
  }

  keyUp(code: string): void {
    this.keys.delete(code);
  }

  clearTransient(): void {
    this.pointers.clear();
    this.keys.clear();
    this.moveId = null;
    this.fireId = null;
    this.laserId = null;
    this.mouseFire = false;
    this.hoverActive = false;
    this.powerRequest = null;
    this.chromeRequest = false;
    this.pad = null;
  }

  /**
   * The field moved or changed size on screen while fingers were down (a window resize, a tablet
   * turned round). Every held point is carried to where the same spot on the glass now falls, so
   * the next move event continues the drag and the ship does not jump.
   */
  remapPointers(map: (x: number, y: number) => { x: number; y: number }): void {
    for (const track of this.pointers.values()) {
      const at = map(track.x, track.y);
      const origin = map(track.originX, track.originY);
      track.x = at.x;
      track.y = at.y;
      track.originX = origin.x;
      track.originY = origin.y;
    }
    if (this.hoverActive) {
      const hover = map(this.hoverX, this.hoverY);
      this.hoverX = hover.x;
      this.hoverY = hover.y;
    }
  }

  /** Keep the ship from jumping after a restart or a resize while a finger is down. */
  reanchor(shipX: number, shipY: number): void {
    if (this.moveId == null) return;
    const track = this.pointers.get(this.moveId);
    if (!track) return;
    track.originX = track.x;
    track.originY = track.y;
    track.shipX = shipX;
    track.shipY = shipY;
  }

  frame(): ControlFrame {
    let moveActive = false;
    let targetX = 0;
    let targetY = 0;
    let stickX = 0;
    let stickY = 0;
    const stickHeld = this.scheme === 'joystick' && this.moveId != null && !isMouseId(this.moveId);
    if (this.moveId != null) {
      const track = this.pointers.get(this.moveId);
      if (track) {
        if (stickHeld) {
          const stick = this.stickVector(track);
          stickX = stick.x;
          stickY = stick.y;
        } else {
          moveActive = true;
          targetX = track.shipX + (track.x - track.originX) * DRAG_FOLLOW;
          targetY = track.shipY + (track.y - track.originY) * DRAG_FOLLOW;
        }
      }
    }

    let keyX = 0;
    let keyY = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) keyX -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) keyX += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) keyY -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) keyY += 1;
    const mag = Math.hypot(keyX, keyY);
    if (mag > 0) {
      keyX /= mag;
      keyY /= mag;
    }

    const keyFire = this.keys.has('Space') || this.keys.has('KeyJ');
    const pad = this.pad;
    // A finger on the stick or dragging the ship wins; otherwise the pad steers.
    if (pad && !moveActive && !stickHeld) {
      stickX = pad.moveX;
      stickY = pad.moveY;
    }
    let fireDragX = 0;
    let fireDragY = 0;
    if (this.fireId != null) {
      const fire = this.pointers.get(this.fireId);
      if (fire) {
        fireDragX = fire.x - fire.originX;
        fireDragY = fire.y - fire.originY;
      }
    }
    return {
      moveActive,
      targetX,
      targetY,
      firing: this.fireId != null || this.mouseFire || keyFire || (pad?.fire ?? false),
      keyX: moveActive || stickHeld ? 0 : keyX,
      keyY: moveActive || stickHeld ? 0 : keyY,
      fireDragX,
      fireDragY,
      stickX,
      stickY,
      hoverActive: this.hoverActive,
      hoverX: this.hoverX,
      hoverY: this.hoverY,
      ...this.laserAim(),
    };
  }

  private laserAim(): { laserAimActive: boolean; laserAimX: number; laserAimY: number } {
    const rect = this.laserRect;
    const track = this.laserId == null ? undefined : this.pointers.get(this.laserId);
    if (!rect || !track) return this.deviceAim();
    return {
      laserAimActive: true,
      laserAimX: track.x - (rect.x + rect.w / 2),
      laserAimY: track.y - (rect.y + rect.h / 2),
    };
  }

  /**
   * Laser aim from the right stick, or Q and E on a keyboard (Q swings left, E right, both is
   * straight up). Expressed as a stick offset so the simulation sees the same thing a thumb makes.
   */
  private deviceAim(): { laserAimActive: boolean; laserAimX: number; laserAimY: number } {
    const pad = this.pad;
    if (pad?.aimActive) {
      return { laserAimActive: true, laserAimX: pad.aimX * LASER_AIM_RADIUS, laserAimY: pad.aimY * LASER_AIM_RADIUS };
    }
    const left = this.keys.has('KeyQ');
    const right = this.keys.has('KeyE');
    if (left || right) {
      const swing = left && right ? 0 : left ? -1 : 1;
      const r = LASER_AIM_RADIUS;
      return { laserAimActive: true, laserAimX: swing * r * 0.75, laserAimY: -r * (swing === 0 ? 1 : 0.65) };
    }
    return { laserAimActive: false, laserAimX: 0, laserAimY: 0 };
  }

  private claimPad(id: number, x: number, y: number, shipX: number, shipY: number): PointerRole {
    if (this.moveId == null && this.inside(this.stickRect, x, y)) {
      this.moveId = id;
      this.pointers.set(id, { id, role: 'move', x, y, originX: x, originY: y, shipX, shipY });
      return 'play';
    }
    if (this.fireId == null && this.inside(this.fireRect, x, y)) {
      this.fireId = id;
      this.pointers.set(id, { id, role: 'fire', x, y, originX: x, originY: y, shipX, shipY });
    }
    return 'play';
  }

  private inside(rect: BombRect | null, x: number, y: number): boolean {
    if (!rect) return false;
    return x >= rect.x && y >= rect.y && x <= rect.x + rect.w && y <= rect.y + rect.h;
  }

  private stickVector(track: Track): { x: number; y: number } {
    const rect = this.stickRect;
    if (!rect) return { x: 0, y: 0 };
    const radius = Math.min(rect.w, rect.h) * 0.42;
    if (radius <= 0) return { x: 0, y: 0 };
    const dx = track.x - (rect.x + rect.w / 2);
    const dy = track.y - (rect.y + rect.h / 2);
    return stickResponse(dx, dy, radius);
  }

  private hitsInventory(x: number, y: number): number {
    if (this.inside(this.fireRect, x, y)) return -1;
    let best = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let index = 0; index < this.inventoryRects.length; index += 1) {
      const rect = this.inventoryRects[index];
      const near =
        x >= rect.x - SLOT_HIT_SLOP &&
        y >= rect.y - SLOT_HIT_SLOP &&
        x <= rect.x + rect.w + SLOT_HIT_SLOP &&
        y <= rect.y + rect.h + SLOT_HIT_SLOP;
      if (!near) continue;
      const dx = x - (rect.x + rect.w / 2);
      const dy = y - (rect.y + rect.h / 2);
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) {
        best = index;
        bestDistance = distance;
      }
    }
    return best;
  }

  private hitsChrome(x: number, y: number): boolean {
    return this.chromeRects.some((rect) => x >= rect.x && y >= rect.y && x <= rect.x + rect.w && y <= rect.y + rect.h);
  }
}
