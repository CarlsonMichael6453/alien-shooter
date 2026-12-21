import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { shipUnlocked, SHIPS } from '../game/ships';
import { PREMIUM_PRODUCTS } from '../game/premium';
import { memoryStore } from './kv';
import { FRESH_PROFILE, loadProfile, parseProfile, playableShipId, recordCampaign, recordRun, saveProfile, selectShip } from './profile';

describe('local high scores and ships', () => {
  it('keeps the top 10 and unlocks a ship from either score or wave', () => {
    let profile = FRESH_PROFILE;
    for (let i = 0; i < 12; i += 1) profile = recordRun(profile, i * 100, i + 1, i);
    assert.equal(profile.scores.length, 10);
    assert.equal(profile.scores[0].score, 1100);
    assert.equal(profile.scores[9].score, 200);
    assert.equal(profile.bestWave, 12);
    const locked = { owned: [] as string[], unlockAll: false };
    assert.equal(shipUnlocked(SHIPS[0], 0, 1, locked, false), true);
    assert.equal(shipUnlocked(SHIPS[1], 0, 3, locked, false), false);
    assert.equal(shipUnlocked(SHIPS[1], 0, 4, locked, false), true);
    assert.equal(shipUnlocked(SHIPS[1], 2500, 1, locked, false), true);
    const picked = selectShip(profile, 'ember');
    assert.equal(picked.shipId, 'ember');
    assert.equal(selectShip(FRESH_PROFILE, 'gold').shipId, 'classic');
    const pink = SHIPS.find((ship) => ship.id === 'superpink')!;
    assert.equal(pink.premium, true);
    assert.equal(shipUnlocked(pink, 999999, 99, locked, false), false);
    assert.equal(selectShip(FRESH_PROFILE, 'megadark').shipId, 'classic');
    assert.equal(selectShip(FRESH_PROFILE, 'megadark', { owned: [], unlockAll: true }).shipId, 'megadark');
  });

  it('rechecks test-build selections on update and preserves earned and owned ships', () => {
    const saved = { ...FRESH_PROFILE, shipId: 'megadark' };
    assert.equal(playableShipId(saved), 'classic');
    assert.equal(playableShipId(saved, { owned: [PREMIUM_PRODUCTS.megadark], unlockAll: false }), 'megadark');
    assert.equal(playableShipId({ ...saved, shipId: 'gold' }), 'classic');
    assert.equal(playableShipId({ ...saved, shipId: 'gold', bestWave: 10 }), 'gold');
  });

  it('round-trips a saved profile and drops a bad ship id', async () => {
    const store = memoryStore();
    await saveProfile(store, recordRun({ ...FRESH_PROFILE, shipId: 'violet' }, 9000, 8, 4));
    const loaded = await loadProfile(store);
    assert.equal(loaded.bestScore, 9000);
    assert.equal(loaded.shipId, 'violet');
    assert.equal(parseProfile('{"shipId":"nope","scores":[{"score":10,"wave":2}]}').shipId, 'classic');
    assert.deepEqual(await loadProfile(memoryStore()), { ...FRESH_PROFILE, scores: [] });
    const legacy = parseProfile('{"scores":[{"score":800,"wave":3,"at":2}],"bestScore":800,"bestWave":3,"shipId":"classic"}');
    assert.equal(legacy.scores[0].score, 800);
    assert.equal(legacy.campaignScores.length, 0);
  });

  it('keeps campaign scores off the endless board', () => {
    const endless = recordRun(FRESH_PROFILE, 4200, 6, 1);
    const both = recordCampaign(endless, 900, 2, 2);
    assert.equal(both.scores.length, 1);
    assert.equal(both.scores[0].score, 4200);
    assert.equal(both.campaignScores.length, 1);
    assert.equal(both.campaignScores[0].wave, 2);
    assert.equal(both.bestScore, 4200);
    const again = recordRun(both, 100, 1, 3);
    assert.equal(again.campaignScores.length, 1);
    assert.equal(again.bestScore, 4200);
  });
});
