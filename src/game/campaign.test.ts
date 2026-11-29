import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createGame } from './logic';
import { shipUnlocked } from './ships';
import { EMPTY_ENTITLEMENTS } from './premium';
import { INTRO_LINES, SOCKET_LINE } from './story';
import {
  CAMPAIGN_SECTORS,
  CAMPAIGN_UNLOCK_SCORE,
  beginBreakout,
  beginCampaign,
  beginFinale,
  campaignCountLabel,
  campaignField,
  campaignProgress,
  campaignUnlocked,
  devCampaignFromLocation,
  devSectorFromLocation,
  menuBestLabel,
  onCampaignBossDown,
  parseCampaign,
  tickCampaign,
} from './campaign';

describe('campaign mode', () => {
  it('stays locked until the best score reaches 5000, and a dev flag opens it', () => {
    assert.equal(campaignUnlocked(4999), false);
    assert.equal(campaignUnlocked(CAMPAIGN_UNLOCK_SCORE), true);
    assert.equal(campaignUnlocked(0, true), true);
    assert.equal(devCampaignFromLocation('?unlockCampaign=1'), true);
    assert.equal(devCampaignFromLocation('?unlockAll=1'), true);
    assert.equal(devCampaignFromLocation(''), false);
    assert.equal(campaignProgress(0), 0);
    assert.equal(campaignProgress(2500), 0.5);
    assert.equal(campaignProgress(9000), 1);
    assert.equal(menuBestLabel(3240), 'Best 3,240');
    assert.equal(campaignCountLabel(3240), '3,240 / 5,000');
    assert.equal(campaignCountLabel(9000), '5,000 / 5,000');
  });

  it('does not unlock the premium ships', () => {
    assert.equal(shipUnlocked({ id: 'superpink', name: 'SuperPink', score: 0, wave: 1, premium: true, productId: 'ship_superpink', wing: '', hull: '', core: '', accent: '' }, 20000, 20, EMPTY_ENTITLEMENTS), false);
  });

  it('names the six story sectors and reads a sector jump', () => {
    assert.equal(CAMPAIGN_SECTORS.length, 6);
    assert.equal(CAMPAIGN_SECTORS.map((sector) => sector.name).join(', '), 'Cinder Reach, Rosefall, Tidehollow, Hollow Drift, Rime Expanse, Umbral Deep');
    assert.equal(INTRO_LINES[0].startsWith('The extra-planetary sectors'), true);
    assert.equal(SOCKET_LINE, 'Five sockets filled. Prisms! Five prisms.');
    assert.equal(devSectorFromLocation('?sector=3'), 2);
    assert.equal(devSectorFromLocation('?sector=finale'), 'finale');
    assert.equal(devSectorFromLocation('?sector=breakout'), 'breakout');
    assert.equal(devSectorFromLocation(''), null);
  });

  it('lets Vera shoot from the wing without counting as the player gun', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 0);
    state.hold = false;
    state.introTimer = 0;
    state.shotsFired = 0;
    tickCampaign(state, 0.4);
    assert.ok(state.bullets.length > 0);
    assert.equal(state.shotsFired, 0);
  });

  it('pushes the ship sideways in Tidehollow', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 2);
    state.hold = false;
    state.shipX = 200;
    state.time = Math.PI / 1.6;
    campaignField(state, 0.5);
    assert.ok(state.shipX > 200);
  });

  it('walks breakout into the sectors, then the betrayal and the finale', () => {
    const state = createGame(390, 700);
    beginBreakout(state);
    assert.equal(state.campaignStage, 'breakout');
    assert.equal(state.vera, false);
    state.campaignStage = 'boss';
    assert.equal(onCampaignBossDown(state), false);
    assert.equal(state.vera, true);
    assert.equal(state.campaignSector, 0);
    state.campaignStage = 'boss';
    state.commsText = '';
    assert.equal(onCampaignBossDown(state), false);
    assert.equal(state.modFire, true);
    assert.equal(state.campaignSector, 1);
    state.campaignSector = 4;
    state.campaignStage = 'boss';
    state.commsText = '';
    state.commsQueue = [];
    onCampaignBossDown(state);
    assert.equal(state.modLaser, true);
    assert.equal(state.commsText, SOCKET_LINE);
    assert.equal(state.campaignSector, 5);
    state.campaignStage = 'boss';
    state.commsText = '';
    state.commsQueue = [];
    assert.equal(onCampaignBossDown(state), false);
    assert.equal(state.campaignStage, 'finale');
    assert.equal(state.modFire, false);
    assert.equal(state.commsQueue.some((line) => line.text.includes('prison ship')), true);
    assert.equal(onCampaignBossDown(state), true);
    assert.equal(state.campaignCleared, true);
    assert.equal(state.mode, 'over');
    beginFinale(state);
    assert.equal(state.campaignStage, 'finale');
    assert.match(state.commsText, /Prism Engine/);
    assert.deepEqual(parseCampaign('{"sector":4,"cleared":true}'), { sector: 4, cleared: true, breakout: true, finale: true });
    assert.equal(parseCampaign('nope').sector, 0);
  });
});
