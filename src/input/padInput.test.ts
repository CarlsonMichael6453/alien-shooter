import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NAV_REPEAT_DELAY_MS, NAV_REPEAT_RATE_MS, PadInput } from './padInput';
import { BTN, type GamepadLike } from './padMap';

class MockPad {
  axes = [0, 0, 0, 0];
  down = new Set<number>();
  constructor(
    public index = 0,
    public id = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
  ) {}
  hold(...buttons: number[]): this {
    for (const button of buttons) this.down.add(button);
    return this;
  }
  release(...buttons: number[]): this {
    for (const button of buttons) this.down.delete(button);
    return this;
  }
  snapshot(): GamepadLike {
    return {
      id: this.id,
      index: this.index,
      connected: true,
      mapping: 'standard',
      axes: [...this.axes],
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: this.down.has(i), value: this.down.has(i) ? 1 : 0 })),
    };
  }
}

describe('PadInput connection', () => {
  it('reports a pad appearing and vanishing', () => {
    const input = new PadInput();
    const pad = new MockPad();
    assert.equal(input.poll([], 0, 'menu').events.connected, null);
    const joined = input.poll([pad.snapshot()], 16, 'menu').events;
    assert.equal(joined.connected?.family, 'xbox');
    assert.equal(input.connectedCount(), 1);
    assert.equal(input.poll([pad.snapshot()], 32, 'menu').events.connected, null);
    const left = input.poll([null, null], 48, 'menu').events;
    assert.equal(left.disconnected?.family, 'xbox');
    assert.equal(input.connectedCount(), 0);
  });

  it('ignores a pad that reports connected = false', () => {
    const input = new PadInput();
    const pad = { ...new MockPad().snapshot(), connected: false };
    const out = input.poll([pad], 0, 'menu');
    assert.equal(out.events.connected, null);
    assert.equal(input.connectedCount(), 0);
  });

  it('returns an idle frame with no pads', () => {
    const out = new PadInput().poll([], 0, 'play');
    assert.equal(out.frame.fire, false);
    assert.equal(out.frame.moveX, 0);
  });

  it('detects the family of a PlayStation pad', () => {
    const input = new PadInput();
    const pad = new MockPad(0, 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)');
    input.poll([pad.snapshot()], 0, 'menu');
    assert.equal(input.family(), 'playstation');
  });

  it('handles two pads and a hot swap', () => {
    const input = new PadInput();
    const a = new MockPad(0);
    const b = new MockPad(1, 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)');
    input.poll([a.snapshot()], 0, 'play');
    const both = input.poll([a.snapshot(), b.snapshot()], 16, 'play').events;
    assert.equal(both.connected?.family, 'switch');
    assert.equal(input.connectedCount(), 2);
    const gone = input.poll([null, b.snapshot()], 32, 'play').events;
    assert.equal(gone.disconnected?.family, 'xbox');
    assert.equal(input.connectedCount(), 1);
  });
});

describe('PadInput during play', () => {
  function playing() {
    const input = new PadInput();
    const pad = new MockPad();
    input.poll([pad.snapshot()], 0, 'play');
    return { input, pad };
  }

  it('passes steering and aim through', () => {
    const { input, pad } = playing();
    pad.axes = [1, 0, 0.9, 0];
    const { frame } = input.poll([pad.snapshot()], 16, 'play');
    assert.ok(Math.abs(frame.moveX - 1) < 1e-9);
    assert.equal(frame.aimActive, true);
  });

  it('holds fire while the trigger is held and reports one press edge', () => {
    const { input, pad } = playing();
    pad.hold(BTN.rt);
    const first = input.poll([pad.snapshot()], 16, 'play');
    assert.equal(first.frame.fire, true);
    assert.equal(first.events.firePressed, true);
    const second = input.poll([pad.snapshot()], 32, 'play');
    assert.equal(second.frame.fire, true);
    assert.equal(second.events.firePressed, false);
    pad.release(BTN.rt);
    assert.equal(input.poll([pad.snapshot()], 48, 'play').frame.fire, false);
  });

  it('fires on A, RB and RT, and nothing else', () => {
    for (const button of [BTN.south, BTN.rb, BTN.rt]) {
      const { input, pad } = playing();
      pad.hold(button);
      assert.equal(input.poll([pad.snapshot()], 16, 'play').frame.fire, true, `button ${button}`);
    }
    for (const button of [BTN.west, BTN.north, BTN.east, BTN.lb, BTN.lt, BTN.select]) {
      const { input, pad } = playing();
      pad.hold(button);
      assert.equal(input.poll([pad.snapshot()], 16, 'play').frame.fire, false, `button ${button}`);
    }
  });

  it('reports slot presses once each', () => {
    const { input, pad } = playing();
    pad.hold(BTN.west);
    assert.deepEqual(input.poll([pad.snapshot()], 16, 'play').events.slots, [0]);
    assert.deepEqual(input.poll([pad.snapshot()], 32, 'play').events.slots, []);
    pad.release(BTN.west).hold(BTN.north, BTN.east);
    assert.deepEqual(input.poll([pad.snapshot()], 48, 'play').events.slots, [1, 2]);
  });

  it('reports Start as pause once per press', () => {
    const { input, pad } = playing();
    pad.hold(BTN.start);
    assert.equal(input.poll([pad.snapshot()], 16, 'play').events.pause, true);
    assert.equal(input.poll([pad.snapshot()], 32, 'play').events.pause, false);
  });

  it('lets A skip a story line instead of firing while one is on screen', () => {
    const { input, pad } = playing();
    pad.hold(BTN.south);
    const out = input.poll([pad.snapshot()], 16, 'play', { commsOpen: true });
    assert.equal(out.events.confirm, true);
    assert.equal(out.frame.fire, false);
    assert.equal(input.poll([pad.snapshot()], 32, 'play', { commsOpen: true }).events.confirm, false);
  });

  it('does not start firing when the line it skipped goes away with A still held', () => {
    const { input, pad } = playing();
    pad.hold(BTN.south);
    input.poll([pad.snapshot()], 16, 'play', { commsOpen: true });
    const after = input.poll([pad.snapshot()], 32, 'play', { commsOpen: false });
    assert.equal(after.frame.fire, false);
    assert.equal(after.events.firePressed, false);
    pad.release(BTN.south);
    input.poll([pad.snapshot()], 48, 'play');
    pad.hold(BTN.south);
    assert.equal(input.poll([pad.snapshot()], 64, 'play').frame.fire, true);
  });

  it('still fires with the trigger while a story line is on screen', () => {
    const { input, pad } = playing();
    pad.hold(BTN.rt);
    assert.equal(input.poll([pad.snapshot()], 16, 'play', { commsOpen: true }).frame.fire, true);
  });

  it('sends nothing to the ship while a menu is up', () => {
    const input = new PadInput();
    const pad = new MockPad();
    input.poll([pad.snapshot()], 0, 'menu');
    pad.axes = [1, 0, 0, 0];
    pad.hold(BTN.rt);
    const { frame, events } = input.poll([pad.snapshot()], 16, 'menu');
    assert.equal(frame.moveX, 0);
    assert.equal(frame.fire, false);
    assert.equal(events.firePressed, false);
  });
});

describe('PadInput latch', () => {
  it('does not fire when a menu is closed with a button that is still down', () => {
    const input = new PadInput();
    const pad = new MockPad();
    input.poll([pad.snapshot()], 0, 'menu');
    pad.hold(BTN.south);
    assert.equal(input.poll([pad.snapshot()], 16, 'menu').events.confirm, true);
    // The menu closes on that press and play begins with A still held.
    const play = input.poll([pad.snapshot()], 32, 'play');
    assert.equal(play.frame.fire, false);
    assert.equal(play.events.firePressed, false);
    pad.release(BTN.south);
    input.poll([pad.snapshot()], 48, 'play');
    pad.hold(BTN.south);
    assert.equal(input.poll([pad.snapshot()], 64, 'play').frame.fire, true);
  });

  it('does not restart when the trigger was held through the death screen', () => {
    const input = new PadInput();
    const pad = new MockPad();
    input.poll([pad.snapshot()], 0, 'play');
    pad.hold(BTN.south, BTN.rt);
    input.poll([pad.snapshot()], 16, 'play');
    const over = input.poll([pad.snapshot()], 32, 'menu');
    assert.equal(over.events.confirm, false);
    assert.equal(input.poll([pad.snapshot()], 48, 'menu').events.confirm, false);
    pad.release(BTN.south, BTN.rt);
    input.poll([pad.snapshot()], 64, 'menu');
    pad.hold(BTN.south);
    assert.equal(input.poll([pad.snapshot()], 80, 'menu').events.confirm, true);
  });

  it('treats buttons already held when a pad connects as latched', () => {
    const input = new PadInput();
    const pad = new MockPad().hold(BTN.south);
    const out = input.poll([pad.snapshot()], 0, 'play');
    assert.equal(out.frame.fire, false);
  });
});

describe('PadInput menu navigation', () => {
  function menu() {
    const input = new PadInput();
    const pad = new MockPad();
    input.poll([pad.snapshot()], 0, 'menu');
    return { input, pad };
  }

  it('steps once per d-pad press', () => {
    const { input, pad } = menu();
    pad.hold(BTN.down);
    assert.deepEqual(input.poll([pad.snapshot()], 16, 'menu').events.nav, ['down']);
    assert.deepEqual(input.poll([pad.snapshot()], 32, 'menu').events.nav, []);
    pad.release(BTN.down);
    input.poll([pad.snapshot()], 48, 'menu');
    pad.hold(BTN.up);
    assert.deepEqual(input.poll([pad.snapshot()], 64, 'menu').events.nav, ['up']);
  });

  it('repeats after the delay and then at the repeat rate while held', () => {
    const { input, pad } = menu();
    pad.hold(BTN.down);
    let steps = input.poll([pad.snapshot()], 1000, 'menu').events.nav.length;
    steps += input.poll([pad.snapshot()], 1000 + NAV_REPEAT_DELAY_MS - 20, 'menu').events.nav.length;
    assert.equal(steps, 1);
    const t = 1000 + NAV_REPEAT_DELAY_MS;
    assert.equal(input.poll([pad.snapshot()], t, 'menu').events.nav.length, 1);
    assert.equal(input.poll([pad.snapshot()], t + NAV_REPEAT_RATE_MS - 10, 'menu').events.nav.length, 0);
    assert.equal(input.poll([pad.snapshot()], t + NAV_REPEAT_RATE_MS, 'menu').events.nav.length, 1);
  });

  it('navigates with the left stick and re-arms after it returns to center', () => {
    const { input, pad } = menu();
    pad.axes = [0, 0.9, 0, 0];
    assert.deepEqual(input.poll([pad.snapshot()], 16, 'menu').events.nav, ['down']);
    pad.axes = [0, 0, 0, 0];
    input.poll([pad.snapshot()], 32, 'menu');
    pad.axes = [0.9, 0, 0, 0];
    assert.deepEqual(input.poll([pad.snapshot()], 48, 'menu').events.nav, ['right']);
  });

  it('changing direction steps right away', () => {
    const { input, pad } = menu();
    pad.hold(BTN.down);
    input.poll([pad.snapshot()], 16, 'menu');
    pad.release(BTN.down).hold(BTN.left);
    assert.deepEqual(input.poll([pad.snapshot()], 32, 'menu').events.nav, ['left']);
  });

  it('does not step for a direction that was already held when the menu opened', () => {
    const input = new PadInput();
    const pad = new MockPad();
    input.poll([pad.snapshot()], 0, 'play');
    pad.hold(BTN.down);
    input.poll([pad.snapshot()], 16, 'play');
    assert.deepEqual(input.poll([pad.snapshot()], 32, 'menu').events.nav, []);
    assert.deepEqual(input.poll([pad.snapshot()], 2000, 'menu').events.nav, []);
    pad.release(BTN.down);
    input.poll([pad.snapshot()], 2016, 'menu');
    pad.hold(BTN.down);
    assert.deepEqual(input.poll([pad.snapshot()], 2032, 'menu').events.nav, ['down']);
  });

  it('A confirms and B goes back, once per press', () => {
    const { input, pad } = menu();
    pad.hold(BTN.south);
    assert.equal(input.poll([pad.snapshot()], 16, 'menu').events.confirm, true);
    assert.equal(input.poll([pad.snapshot()], 32, 'menu').events.confirm, false);
    pad.release(BTN.south).hold(BTN.east);
    const back = input.poll([pad.snapshot()], 48, 'menu').events;
    assert.equal(back.back, true);
    assert.equal(back.confirm, false);
  });

  it('Start goes back only from the pause menu', () => {
    const { input, pad } = menu();
    pad.hold(BTN.start);
    assert.equal(input.poll([pad.snapshot()], 16, 'menu').events.back, false);
    const other = new PadInput();
    const second = new MockPad();
    other.poll([second.snapshot()], 0, 'pause');
    second.hold(BTN.start);
    assert.equal(other.poll([second.snapshot()], 16, 'pause').events.back, true);
  });

  it('does not report play events in a menu', () => {
    const { input, pad } = menu();
    pad.hold(BTN.west);
    const { events } = input.poll([pad.snapshot()], 16, 'menu');
    assert.deepEqual(events.slots, []);
    assert.equal(events.pause, false);
  });
});

describe('PadInput activity', () => {
  it('flags activity only when something is pressed', () => {
    const input = new PadInput();
    const pad = new MockPad();
    assert.equal(input.poll([pad.snapshot()], 0, 'menu').events.activity, false);
    pad.hold(BTN.lb);
    assert.equal(input.poll([pad.snapshot()], 16, 'menu').events.activity, true);
  });

  it('reset forgets held buttons', () => {
    const input = new PadInput();
    const pad = new MockPad();
    input.poll([pad.snapshot()], 0, 'play');
    pad.hold(BTN.rt);
    input.poll([pad.snapshot()], 16, 'play');
    input.reset();
    // After a blur the held trigger registers as a fresh press.
    assert.equal(input.poll([pad.snapshot()], 32, 'play').events.firePressed, true);
  });
});
