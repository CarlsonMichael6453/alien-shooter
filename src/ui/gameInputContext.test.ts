import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { gameInputContext } from './gameInputContext';

describe('game input context', () => {
  it('treats an open upgrade pick as a menu so the pad can reach the cards', () => {
    const playing = { mode: 'playing', run: { offer: null as string[] | null } };
    assert.equal(gameInputContext('none', null, playing), 'play');
    playing.run.offer = ['wide', 'slot', 'magnet'];
    assert.equal(gameInputContext('none', null, playing), 'menu');
    assert.equal(gameInputContext('pause', null, playing), 'pause');
    assert.equal(gameInputContext('daily', null, { mode: 'ready', run: { offer: null } }), 'menu');
  });
});
