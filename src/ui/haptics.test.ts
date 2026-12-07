import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pulseHaptic } from './haptics';

describe('vibrate switch', () => {
  it('calls vibrate on navigator itself, which browsers require', () => {
    const calls: number[] = [];
    const nav = {
      vibrate(this: unknown, pattern: number) {
        if (this !== nav) throw new TypeError('Illegal invocation');
        calls.push(pattern);
        return true;
      },
    };
    pulseHaptic(true, nav);
    assert.deepEqual(calls, [18]);
  });

  it('stays still when the switch is off or the browser has no vibration', () => {
    const calls: number[] = [];
    pulseHaptic(false, { vibrate: (pattern: number) => calls.push(pattern) > 0 });
    pulseHaptic(true, {});
    pulseHaptic(true, undefined);
    assert.deepEqual(calls, []);
  });
});
