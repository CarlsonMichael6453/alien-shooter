import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pickApiKey } from './config';
import { createSdk } from './sdk';

describe('revenuecat api keys', () => {
  it('picks the key for the platform and never on web', () => {
    const keys = { ios: 'appl_x', android: 'goog_y' };
    assert.equal(pickApiKey('ios', keys), 'appl_x');
    assert.equal(pickApiKey('android', keys), 'goog_y');
    assert.equal(pickApiKey('web', keys), null);
    assert.equal(pickApiKey('web', { test: 'test_z' }), null);
  });

  it('treats a missing or blank key as no key and lets the test key stand in', () => {
    assert.equal(pickApiKey('ios', {}), null);
    assert.equal(pickApiKey('ios', { ios: '   ', android: 'goog_y' }), null);
    assert.equal(pickApiKey('android', { android: '' }), null);
    assert.equal(pickApiKey('ios', { test: 'test_z' }), 'test_z');
    assert.equal(pickApiKey('ios', { ios: 'appl_x', test: 'test_z' }), 'appl_x');
  });

  it('has no native store on the default (web) adapter', () => {
    assert.equal(createSdk(), null);
  });
});
