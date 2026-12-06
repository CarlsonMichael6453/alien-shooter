import { backTarget, initialFocus, nextFocus, type FocusDir, type FocusRect } from './menuFocus';

/**
 * Menu focus on the web. Every menu in the game is made of react-native-web
 * Pressables, which render as role="button" elements, so one controller handles
 * all of them (main menu, ship select, campaign map, pause, game over, settings,
 * store sheets) without each screen wiring its own focus. A new screen with
 * buttons works with no extra code.
 */

const FOCUSABLE = '[role="button"],button,input,textarea,[data-pad-focusable]';
const FOCUS_ATTR = 'data-pad-focus';

const FOCUS_CSS = `
[${FOCUS_ATTR}="1"]{outline:3px solid #7EF0FF!important;outline-offset:3px!important;box-shadow:0 0 0 7px rgba(126,240,255,.22),0 0 24px rgba(126,240,255,.6)!important;}
[${FOCUS_ATTR}="big"]{outline:none!important;}
`;

export function ensureFocusStyle(): void {
  if (typeof document === 'undefined' || document.getElementById('alien-pad-focus-style')) return;
  const style = document.createElement('style');
  style.id = 'alien-pad-focus-style';
  style.textContent = FOCUS_CSS;
  document.head.appendChild(style);
}

export interface Candidate {
  el: HTMLElement;
  rect: FocusRect;
  label: string;
  selected: boolean;
  /** The scrolling list this button sits in, if any. */
  scroller: HTMLElement | null;
  /** Scrolled completely out of view inside that list. */
  clipped: boolean;
}

function scrollParent(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;
  while (node && node !== document.body) {
    const overflow = getComputedStyle(node).overflowY;
    if ((overflow === 'auto' || overflow === 'scroll') && node.scrollHeight > node.clientHeight + 1) return node;
    node = node.parentElement;
  }
  return null;
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

/**
 * True when the element can be reached right now: on screen, not under another
 * layer (a pause card over the HUD, a store sheet over ship select). Buttons
 * scrolled out of a list still count, judged by the list they sit in.
 */
function inspect(el: HTMLElement): { ok: boolean; scroller: HTMLElement | null; clipped: boolean } {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return { ok: false, scroller: null, clipped: false };
  let target: HTMLElement = el;
  let x = rect.left + rect.width / 2;
  let y = rect.top + rect.height / 2;
  const scroller = scrollParent(el);
  let clipped = false;
  if (scroller) {
    const box = scroller.getBoundingClientRect();
    clipped = rect.bottom <= box.top || rect.top >= box.bottom;
    if (clipped) {
      target = scroller;
      x = clamp(x, box.left + 2, box.right - 2);
      y = clamp(y, box.top + 2, box.bottom - 2);
    } else {
      y = clamp(y, Math.max(rect.top, box.top) + 1, Math.min(rect.bottom, box.bottom) - 1);
    }
  }
  const hit = document.elementFromPoint(x, y);
  return { ok: !!hit && target.contains(hit), scroller, clipped };
}

function labelOf(el: HTMLElement): string {
  return (el.getAttribute('aria-label') || el.textContent || '').trim();
}

export function collectCandidates(): Candidate[] {
  const out: Candidate[] = [];
  for (const node of document.querySelectorAll(FOCUSABLE)) {
    if (!(node instanceof HTMLElement)) continue;
    if (node.getAttribute('aria-disabled') === 'true' || (node as HTMLButtonElement).disabled) continue;
    if (node.closest('[aria-hidden="true"],[data-alien-touch-debug],[data-pad-skip]')) continue;
    if (node.hasAttribute('data-alien-slot') || node.hasAttribute('data-alien-fire')) continue;
    const seen = inspect(node);
    if (!seen.ok) continue;
    const rect = node.getBoundingClientRect();
    out.push({
      el: node,
      rect: { x: rect.left, y: rect.top, w: rect.width, h: rect.height },
      label: labelOf(node),
      selected: node.getAttribute('aria-selected') === 'true' || node.getAttribute('aria-pressed') === 'true',
      scroller: seen.scroller,
      clipped: seen.clipped,
    });
  }
  return out;
}

function isTextField(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || (el as HTMLElement).isContentEditable === true;
}

export function typingInField(): boolean {
  return isTextField(document.activeElement);
}

/** Keep a focused button inside its scrolling list without scrolling any page-level container. */
function scrollIntoList(el: HTMLElement): void {
  const scroller = scrollParent(el);
  if (!scroller) return;
  const box = scroller.getBoundingClientRect();
  const rect = el.getBoundingClientRect();
  const pad = 12;
  if (rect.top < box.top + pad) scroller.scrollTop -= box.top + pad - rect.top;
  else if (rect.bottom > box.bottom - pad) scroller.scrollTop += rect.bottom - (box.bottom - pad);
}

export class MenuNav {
  private current: HTMLElement | null = null;

  /** Whether a highlight is on screen. Hidden while the player uses touch or the mouse. */
  visible(): boolean {
    return this.current != null && this.current.isConnected;
  }

  focusedLabel(): string {
    return this.current ? labelOf(this.current) : '';
  }

  private mark(el: HTMLElement | null): void {
    if (this.current && this.current !== el) this.current.removeAttribute(FOCUS_ATTR);
    this.current = el;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const big = box.width > window.innerWidth * 0.7 && box.height > window.innerHeight * 0.6;
    el.setAttribute(FOCUS_ATTR, big ? 'big' : '1');
    scrollIntoList(el);
  }

  /** False until the player moves or activates, so a late-painting selected item can still take the default. */
  private settled = false;

  clear(): void {
    this.settled = false;
    this.mark(null);
  }

  /** Make sure a valid button is highlighted, picking the menu's default when nothing is. */
  ensure(): Candidate[] {
    ensureFocusStyle();
    const list = collectCandidates();
    if (list.length === 0) {
      this.mark(null);
      return list;
    }
    const preferred = initialFocus(list.map((item) => item.selected));
    const missing = !this.current || !list.some((item) => item.el === this.current);
    // Until the player moves, prefer a newly appeared selected item (the current ship on the Ships screen).
    const takeSelected = !this.settled && preferred >= 0 && list[preferred].selected && list[preferred].el !== this.current;
    if (missing || takeSelected) {
      this.mark(list[preferred].el);
    } else if (this.current && this.current.getAttribute(FOCUS_ATTR) == null) {
      this.mark(this.current);
    }
    return list;
  }

  /** Reveal the highlight on its default button without moving it. Returns true if it was already showing. */
  reveal(): boolean {
    const was = this.visible();
    this.ensure();
    return was;
  }

  move(dir: FocusDir): void {
    this.settled = true;
    const had = this.visible();
    const list = this.ensure();
    if (!had || list.length === 0) return;
    const here = list.find((item) => item.el === this.current);
    if (!here) return;
    let target: Candidate | null = null;
    // Inside a scrolling list, step through the list first, scrolled-out buttons included.
    if (here.scroller) {
      const group = list.filter((item) => item.scroller === here.scroller);
      const at = group.indexOf(here);
      const to = nextFocus(group.map((item) => item.rect), at, dir, false);
      if (to >= 0 && to !== at) target = group[to];
    }
    // Everything else is judged by what is actually on screen. A button hidden in a list is only
    // reachable by stepping through that list, so it never competes with the buttons around it.
    if (!target) {
      const outer = list.filter((item) => !item.clipped || item === here);
      const at = outer.indexOf(here);
      const to = nextFocus(outer.map((item) => item.rect), at, dir, true);
      if (to >= 0 && to !== at) target = outer[to];
      // Stepping into a list from outside lands on its near end, so no entry is skipped.
      if (target && target.scroller && target.scroller !== here.scroller && (dir === 'down' || dir === 'up')) {
        const group = list.filter((item) => item.scroller === target!.scroller);
        const ordered = [...group].sort((a, b) => a.rect.y - b.rect.y);
        target = dir === 'down' ? ordered[0] : ordered[ordered.length - 1];
      }
    }
    if (target) {
      if (isTextField(document.activeElement)) (document.activeElement as HTMLElement).blur();
      this.mark(target.el);
    }
  }

  /** Press the highlighted button. Returns false when the screen has nothing to press. */
  activate(): boolean {
    this.settled = true;
    const list = this.ensure();
    if (list.length === 0 || !this.current) return false;
    const el = this.current;
    if (isTextField(el)) {
      el.focus();
      return true;
    }
    el.click();
    return true;
  }

  /** Press the screen's Close, Back or Resume button. Returns false when there is none. */
  back(): boolean {
    if (typingInField()) {
      (document.activeElement as HTMLElement).blur();
      return true;
    }
    const list = collectCandidates();
    const index = backTarget(list.map((item) => item.label));
    if (index < 0) return false;
    list[index].el.click();
    return true;
  }
}
