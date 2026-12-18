import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pickApiKey } from './config';
import { createSdk } from './sdk';

describe('revenuecat api keys', () => {
  it('requires explicit activation and a matching store key', () => {
    const keys = { ios: 'appl_x', android: 'goog_y', test: 'test_z' };
    assert.equal(pickApiKey('ios', keys), null);
    assert.equal(pickApiKey('ios', keys, 'live'), 'appl_x');
    assert.equal(pickApiKey('android', keys, 'live'), 'goog_y');
    assert.equal(pickApiKey('web', keys, 'live'), null);
    assert.equal(pickApiKey('ios', { ios: 'goog_y' }, 'live'), null);
    assert.equal(pickApiKey('android', { android: 'test_x' }, 'live'), null);
    assert.equal(pickApiKey('ios', { ios: '   ', test: 'test_x' }, 'live'), null);
    assert.equal(pickApiKey('android', { test: 'test_z' }, 'live'), null);
    assert.equal(pickApiKey('ios', keys, 'test'), null);
    assert.equal(pickApiKey('ios', keys, 'test', true), 'test_z');
    assert.equal(pickApiKey('web', keys, 'test', true), null);
  });

  it('has no native store on the default (web) adapter', () => {
    assert.equal(createSdk(), null);
  });
});
