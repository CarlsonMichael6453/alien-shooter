import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SHIPS } from './ships';
import { paintShipIcon } from '../ui/shipIcon';
import type { Painter } from '../render/painter';

function countingPainter(): Painter & { marks: number } {
  const painter = {
    marks: 0,
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    fillRect() {
      painter.marks += 1;
    },
    fillCircle() {
      painter.marks += 1;
    },
    strokeCircle() {
      painter.marks += 1;
    },
    fillEllipse() {
      painter.marks += 1;
    },
    fillPolygon() {
      painter.marks += 1;
    },
    strokePolygon() {
      painter.marks += 1;
    },
    fillRoundRect() {
      painter.marks += 1;
    },
    fillVerticalGradient() {
      painter.marks += 1;
    },
  };
  return painter;
}

describe('ship icons', () => {
  it('draws every ship, including the premium ones, with the playfield sprite', () => {
    assert.deepEqual(
      SHIPS.map((ship) => ship.id),
      ['classic', 'ember', 'violet', 'gold', 'superpink', 'festive', 'megadark'],
    );
    for (const ship of SHIPS) {
      const painter = countingPainter();
      paintShipIcon(painter, ship.id);
      assert.ok(painter.marks > 4, ship.id);
    }
  });
});
