import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { messageSeconds, parseMessageSettings, typewriterMs } from './messageSettings';

describe('message timing', () => {
  it('starts on medium and does not hold lines', () => {
    const settings = parseMessageSettings(null);
    assert.equal(settings.speed, 'medium');
    assert.equal(settings.keep, false);
    assert.equal(parseMessageSettings('nope').speed, 'medium');
  });

  it('keeps a saved speed and the skip lock', () => {
    const settings = parseMessageSettings('{"speed":"slow","keep":true}');
    assert.equal(settings.speed, 'slow');
    assert.equal(settings.keep, true);
    assert.equal(parseMessageSettings('{"speed":"sideways"}').speed, 'medium');
  });

  it('honors instant reading and reduced effects without changing old settings', () => {
    assert.equal(typewriterMs('instant'), 0);
    assert.ok(typewriterMs('slow') > typewriterMs('medium'));
    assert.ok(typewriterMs('fast') < typewriterMs('medium'));
    assert.deepEqual(parseMessageSettings('{"speed":"instant","reducedEffects":true}'), {speed:'instant', keep:false, reducedEffects:true});
    assert.equal(parseMessageSettings('{"speed":"slow"}').reducedEffects, false);
  });

  it('holds a longer line, and the slow step, for longer', () => {
    const short = messageSeconds('Stay with me.', 'medium');
    const long = messageSeconds('I was the Azhurel prism engineer. My first test burned out a colony moon. I left with the plans.', 'medium');
    assert.ok(long > short);
    assert.ok(messageSeconds('Stay with me.', 'slow') > messageSeconds('Stay with me.', 'fast'));
    assert.ok(messageSeconds('x', 'fast') >= 1);
    assert.ok(messageSeconds('x'.repeat(400), 'slow') <= 14);
  });
});
