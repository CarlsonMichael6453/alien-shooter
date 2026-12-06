import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CREDIT_FAST, CREDIT_LEGAL, CREDIT_LOGO, CREDIT_STUDIO, CREDIT_THANKS, CREDIT_TITLE, SPECIAL_THANKS, creditOpacity, creditsPlan } from './credits';
import { CREDITS_SECONDS } from '../audio/creditsTheme';
import { ENDING_LINES, ENDING_CLOSE_LINE } from './story';

describe('credits', () => {
  it('uses exactly the approved text, with the ending lines first', () => {
    assert.equal(CREDIT_TITLE, 'AZHUREL');
    assert.equal(CREDIT_STUDIO, 'A KoiFlame Studios Production');
    assert.deepEqual([...CREDIT_THANKS], ['Thank you for playing.', 'We hope you enjoyed the journey.']);
    assert.equal(CREDIT_LOGO, 'KoiFlame');
    assert.equal(CREDIT_LEGAL, '© 2026 KoiFlame Studios LLC. All rights reserved.');
    assert.equal(ENDING_CLOSE_LINE, 'The hidden paths between worlds are safe once more.');
    assert.equal(ENDING_LINES[2], ENDING_CLOSE_LINE);
    const texts = creditsPlan().items.map((item) => item.text);
    assert.deepEqual(texts, [
      'The Prism Engine goes quiet.',
      'The sector map lights back up, one world at a time.',
      ENDING_CLOSE_LINE,
      'AZHUREL',
      'A KoiFlame Studios Production',
      'Thank you for playing.',
      'We hope you enjoyed the journey.',
      'KoiFlame',
      '© 2026 KoiFlame Studios LLC. All rights reserved.',
    ]);
  });

  it('has no personal names or role sections, and does not use the old Veil Routes line', () => {
    const all = creditsPlan(['x']).items.map((item) => item.text).join(' ');
    assert.doesNotMatch(all, /Michael|Carlson|Created by|Game Design|Art Direction|Music & Sound/);
    assert.doesNotMatch(all, /just roads again/);
  });

  it('hides Special Thanks while the list is empty, and shows it when names are added', () => {
    assert.deepEqual([...SPECIAL_THANKS], []);
    assert.ok(!creditsPlan().items.some((item) => item.kind === 'header' || item.kind === 'name'));
    assert.ok(!creditsPlan(['', '  ']).items.some((item) => item.kind === 'header'));
    const withNames = creditsPlan(['Ada', 'Grace']);
    assert.deepEqual(withNames.items.filter((item) => item.kind === 'name').map((item) => item.text), ['Ada', 'Grace']);
    assert.ok(withNames.items.some((item) => item.text === 'Special Thanks'));
    assert.ok(withNames.end > creditsPlan().end);
  });

  it('fades the ending lines in one by one, then the title, and the thank-you lingers into KoiFlame', () => {
    const plan = creditsPlan();
    const by = (id: string) => plan.items.find((item) => item.id === id)!;
    assert.ok(plan.end > 60 && plan.end <= CREDITS_SECONDS);
    assert.ok(by('opening-0').show < by('opening-1').show);
    assert.ok(by('opening-1').show < by('opening-2').show);
    assert.ok(by('opening-2').hide <= by('title').show);
    assert.ok(by('title').show > by('opening-2').show);
    assert.ok(by('thanks-0').hide - by('thanks-0').show >= 16, 'lingers');
    assert.ok(by('logo').show > by('thanks-1').hide, 'logo after the thanks');
    assert.ok(by('legal').show > by('logo').show);
    assert.ok(by('legal').show + 2.5 <= plan.end);
    assert.ok(CREDIT_FAST > 1);
  });

  it('fades in and out', () => {
    const item = { show: 10, hide: 20 };
    assert.equal(creditOpacity(item, 9), 0);
    assert.equal(creditOpacity(item, 12.5), 1);
    assert.ok(creditOpacity(item, 11) > 0 && creditOpacity(item, 11) < 1);
    assert.equal(creditOpacity(item, 23), 0);
    assert.equal(creditOpacity({ show: 5, hide: Infinity }, 1000), 1);
  });
});
