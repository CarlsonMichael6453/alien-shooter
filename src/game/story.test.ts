import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { STORY, STORY_SECTORS, finaleRowName } from './story';

describe('the sector list', () => {
  it('does not name the last stage until it is open', () => {
    assert.equal(finaleRowName(false), '???');
    assert.ok(!finaleRowName(false).includes(STORY.vera), 'her name there would spoil the turn');
    assert.equal(finaleRowName(true), STORY.vera);
  });

  it('names no world after her either', () => {
    for (const sector of STORY_SECTORS) assert.ok(!sector.name.includes(STORY.vera), sector.name);
  });
});
