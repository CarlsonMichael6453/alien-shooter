import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { backTarget, initialFocus, nextFocus, type FocusRect } from './menuFocus';

const column = (n: number, y0 = 100, step = 50): FocusRect[] => Array.from({ length: n }, (_, i) => ({ x: 100, y: y0 + i * step, w: 300, h: 40 }));

describe('menu focus', () => {
  it('moves down and up a column', () => {
    const rects = column(4);
    assert.equal(nextFocus(rects, 0, 'down'), 1);
    assert.equal(nextFocus(rects, 1, 'down'), 2);
    assert.equal(nextFocus(rects, 2, 'up'), 1);
  });

  it('wraps from the last button to the first and back', () => {
    const rects = column(3);
    assert.equal(nextFocus(rects, 2, 'down'), 0);
    assert.equal(nextFocus(rects, 0, 'up'), 2);
  });

  it('does not wrap when asked not to', () => {
    const rects = column(3);
    assert.equal(nextFocus(rects, 2, 'down', false), 2);
    assert.equal(nextFocus(rects, 0, 'up', false), 0);
  });

  it('does not wrap left or right', () => {
    const rects = column(3);
    assert.equal(nextFocus(rects, 1, 'left'), 1);
    assert.equal(nextFocus(rects, 1, 'right'), 1);
  });

  it('moves along a row of buttons, like the footer links', () => {
    const rects: FocusRect[] = [
      { x: 100, y: 100, w: 300, h: 40 },
      { x: 100, y: 200, w: 140, h: 30 },
      { x: 260, y: 200, w: 140, h: 30 },
    ];
    assert.equal(nextFocus(rects, 1, 'right'), 2);
    assert.equal(nextFocus(rects, 2, 'left'), 1);
    assert.equal(nextFocus(rects, 0, 'down'), 1);
    assert.equal(nextFocus(rects, 2, 'up'), 0);
  });

  it('stays in its column rather than jumping to a nearer button far to the side', () => {
    const rects: FocusRect[] = [
      { x: 100, y: 100, w: 100, h: 40 },
      { x: 100, y: 300, w: 100, h: 40 },
      { x: 600, y: 160, w: 100, h: 40 },
    ];
    assert.equal(nextFocus(rects, 0, 'down'), 1);
  });

  it('picks the better-aligned button in a grid', () => {
    const rects: FocusRect[] = [
      { x: 0, y: 0, w: 100, h: 40 },
      { x: 120, y: 0, w: 100, h: 40 },
      { x: 0, y: 60, w: 100, h: 40 },
      { x: 120, y: 60, w: 100, h: 40 },
    ];
    assert.equal(nextFocus(rects, 1, 'down'), 3);
    assert.equal(nextFocus(rects, 2, 'right'), 3);
    assert.equal(nextFocus(rects, 3, 'up'), 1);
    assert.equal(nextFocus(rects, 3, 'left'), 2);
  });

  it('handles a single button, an empty menu and a stale index', () => {
    assert.equal(nextFocus([], 0, 'down'), -1);
    assert.equal(nextFocus(column(1), 0, 'down'), 0);
    assert.equal(nextFocus(column(3), 9, 'down'), 0);
    assert.equal(nextFocus(column(3), -1, 'down'), 0);
  });

  it('ignores buttons level with the current one when moving up or down', () => {
    const rects: FocusRect[] = [
      { x: 0, y: 100, w: 100, h: 40 },
      { x: 200, y: 100, w: 100, h: 40 },
    ];
    // Nothing is below, so down wraps to the other button rather than treating it as "below".
    assert.equal(nextFocus(rects, 0, 'down'), 1);
  });
});

describe('initial focus', () => {
  it('starts on the selected item, else the first', () => {
    assert.equal(initialFocus([false, true, false]), 1);
    assert.equal(initialFocus([false, false]), 0);
    assert.equal(initialFocus([]), -1);
  });
});

describe('back target', () => {
  it('finds Close, Back, Resume and Done', () => {
    assert.equal(backTarget(['Endless', 'Ships', 'CLOSE']), 2);
    assert.equal(backTarget(['Resume', 'Settings', 'Quit to menu']), 0);
    assert.equal(backTarget(['Smaller', 'Larger', 'Done']), 2);
    assert.equal(backTarget(['Continue', 'Back']), 1);
  });

  it('dismisses a sheet before the screen under it', () => {
    assert.equal(backTarget(['All three $3.99', 'Classic', 'CLOSE', 'Buy $3.99', 'Close']), 4);
  });

  it('does not treat Restore purchases as a back action', () => {
    assert.equal(backTarget(['Classic', 'Restore purchases', 'CLOSE']), 2);
    assert.equal(backTarget(['Restore purchases', 'Buy $1.99']), -1);
  });

  it('returns -1 when there is nothing to go back to', () => {
    assert.equal(backTarget(['Restart', 'Main menu']), -1);
    assert.equal(backTarget([]), -1);
  });
});
