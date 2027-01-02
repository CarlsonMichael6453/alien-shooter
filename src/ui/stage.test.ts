import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAX_CANVAS_RATIO, PHONE_MAX_WIDTH, STAGE_HEIGHT, STAGE_WIDTH, canvasRatio, stageFor, stageInset, stageView, toStagePoint } from './stage';

const close = (actual: number, expected: number, message?: string) => assert.ok(Math.abs(actual - expected) < 1e-6, message ?? `${actual} is not ${expected}`);

describe('the stage a screen plays on', () => {
  it('leaves an upright phone its whole screen, point for point', () => {
    for (const [width, height] of [[320, 568], [375, 667], [390, 664], [390, 844], [412, 915], [430, 932], [480, 1000]]) {
      assert.deepEqual(stageFor(width, height), { width, height, scale: 1 }, `${width}x${height}`);
    }
  });

  it('gives an upright tablet the fixed field, drawn as large as the screen allows', () => {
    const ipad = stageFor(820, 1180);
    assert.equal(ipad.width, STAGE_WIDTH);
    assert.equal(ipad.height, STAGE_HEIGHT);
    close(ipad.scale, 1180 / 854);
    // The old rule drew a strip 480 points wide here. The field now covers 663 of the 820.
    close(ipad.width * ipad.scale, 480 * (1180 / 854));
    assert.ok(ipad.width * ipad.scale > 663 && ipad.width * ipad.scale < 664);
    close(ipad.height * ipad.scale, 1180);
    close(stageFor(768, 1024).scale, 1024 / 854);
    close(stageFor(1024, 1366).scale, 1366 / 854);
  });

  it('gives a monitor the same fixed field, scaled to the window height', () => {
    const hd = stageFor(1920, 1080);
    assert.deepEqual({ width: hd.width, height: hd.height }, { width: STAGE_WIDTH, height: STAGE_HEIGHT });
    close(hd.scale, 1080 / 854);
    const wide = stageFor(2560, 1300);
    assert.deepEqual({ width: wide.width, height: wide.height }, { width: STAGE_WIDTH, height: STAGE_HEIGHT });
    close(wide.scale, 1300 / 854);
  });

  it('never shrinks the field: a phone on its side or a short window keeps the old rule', () => {
    const sideways = stageFor(844, 390);
    assert.equal(sideways.scale, 1);
    close(sideways.width, 390 * (9 / 16));
    assert.equal(sideways.height, 390);
    assert.deepEqual(stageFor(1280, 720), { width: 405, height: 720, scale: 1 });
    assert.deepEqual(stageFor(1366, 768), { width: 432, height: 768, scale: 1 });
    // A tablet on its side is shorter than the stage: the same strip it had before.
    close(stageFor(1180, 820).width, 820 * (9 / 16));
    assert.equal(stageFor(1180, 820).scale, 1);
    // An upright window wider than a phone but too short for the stage: the 480 strip, as before.
    assert.deepEqual(stageFor(500, 700), { width: PHONE_MAX_WIDTH, height: 700, scale: 1 });
  });

  it('fills a tall, narrow window the way a phone is filled, at a scale', () => {
    // A tablet in split view. Before: a 480 strip with side bars. Now the same strip, a little larger, edge to edge.
    const split = stageFor(507, 1180);
    assert.equal(split.width, 480);
    close(split.scale, 507 / 480);
    close(split.width * split.scale, 507);
    close(split.height * split.scale, 1180);
    assert.ok(split.height > STAGE_HEIGHT);
  });

  it('does not jump at the edge of a phone: one point wider is the same field, barely larger', () => {
    assert.deepEqual(stageFor(480, 1040), { width: 480, height: 1040, scale: 1 });
    const wider = stageFor(481, 1040);
    assert.equal(wider.width, 480);
    close(wider.scale, 481 / 480);
    assert.ok(Math.abs(wider.height - 1040) < 3, `height ${wider.height}`);
    close(wider.height * wider.scale, 1040);
  });

  it('does not jump where the window becomes tall enough for the stage', () => {
    // Upright and wider than a phone.
    assert.deepEqual(stageFor(600, 853), { width: 480, height: 853, scale: 1 });
    assert.deepEqual(stageFor(600, 854), { width: 480, height: 854, scale: 1 });
    const above = stageFor(600, 860);
    assert.deepEqual({ width: above.width, height: above.height }, { width: 480, height: 854 });
    close(above.scale, 860 / 854);
    // On its side.
    const under = stageFor(1600, 853);
    assert.equal(under.scale, 1);
    assert.ok(Math.abs(under.width - 480) < 0.5 && under.height === 853);
    assert.deepEqual(stageFor(1600, 854), { width: 480, height: 854, scale: 1 });
  });

  it('does not jump between a window that is filled and one that gets side bars', () => {
    // 480 by 854 is the shape where the two meet.
    const narrow = stageFor(599, 1068);
    const wide = stageFor(601, 1068);
    assert.equal(narrow.width, 480);
    assert.equal(wide.width, 480);
    assert.ok(Math.abs(narrow.height - wide.height) < 3, `${narrow.height} against ${wide.height}`);
    assert.ok(Math.abs(narrow.scale - wide.scale) < 0.005, `${narrow.scale} against ${wide.scale}`);
  });

  it('always fits the window, never scales down, and fills it along at least one side', () => {
    for (const [width, height] of [[820, 1180], [768, 1024], [1024, 1366], [1366, 1024], [1920, 1080], [1440, 900], [600, 1200], [507, 1180], [3840, 2160], [481, 855]]) {
      const stage = stageFor(width, height);
      const drawnWidth = stage.width * stage.scale;
      const drawnHeight = stage.height * stage.scale;
      assert.ok(stage.scale >= 1, `${width}x${height} is scaled down`);
      assert.ok(drawnWidth <= width + 1e-6 && drawnHeight <= height + 1e-6, `${width}x${height} overflows`);
      assert.ok(Math.abs(drawnWidth - width) < 1e-6 || Math.abs(drawnHeight - height) < 1e-6, `${width}x${height} leaves room on both sides`);
      assert.equal(stage.width, STAGE_WIDTH, `${width}x${height}`);
      assert.ok(stage.height >= STAGE_HEIGHT - 1e-6, `${width}x${height} is shorter than the stage`);
    }
  });

  it('has no field before the window has a size', () => {
    assert.deepEqual(stageFor(0, 0), { width: 0, height: 0, scale: 1 });
    assert.deepEqual(stageFor(Number.NaN, 800), { width: 0, height: 0, scale: 1 });
  });
});

describe('where the drawn field sits', () => {
  it('is centered, and a point on it maps back to game points', () => {
    const stage = stageFor(820, 1180);
    const view = stageView(820, 1180, stage);
    const drawn = STAGE_WIDTH * (1180 / 854);
    close(view.left, (820 - drawn) / 2);
    close(view.top, 0);
    const corner = toStagePoint(view, view.left, view.top);
    close(corner.x, 0);
    close(corner.y, 0);
    const middle = toStagePoint(view, 410, 590);
    close(middle.x, STAGE_WIDTH / 2);
    close(middle.y, STAGE_HEIGHT / 2);
    const far = toStagePoint(view, view.left + drawn, 1180);
    close(far.x, STAGE_WIDTH);
    close(far.y, STAGE_HEIGHT);
  });

  it('changes nothing on a phone', () => {
    const stage = stageFor(390, 844);
    const view = stageView(390, 844, stage);
    assert.deepEqual(view, { left: 0, top: 0, scale: 1 });
    assert.deepEqual(toStagePoint(view, 123, 456), { x: 123, y: 456 });
  });

  it('takes the side margin off for a centered, unscaled field', () => {
    const stage = stageFor(1280, 720);
    const view = stageView(1280, 720, stage);
    assert.deepEqual(view, { left: (1280 - 405) / 2, top: 0, scale: 1 });
    assert.deepEqual(toStagePoint(view, view.left + 10, 20), { x: 10, y: 20 });
  });

  it('has no bars at all when a tall window is filled', () => {
    const stage = stageFor(600, 1200);
    const view = stageView(600, 1200, stage);
    close(view.left, 0);
    close(view.top, 0);
    close(view.scale, 600 / 480);
  });
});

describe('safe-area margins inside the field', () => {
  it('keeps a phone notch margin as it was, and never goes under the floor', () => {
    assert.equal(stageInset(47, 0, 1, 14), 47);
    assert.equal(stageInset(0, 0, 1, 14), 14);
  });

  it('shrinks with the scale, and a bar beside the field absorbs it', () => {
    close(stageInset(24, 0, 1.5, 14), 16);
    assert.equal(stageInset(24, 30, 1.5, 14), 14);
    close(stageInset(60, 30, 1.5, 14), 20);
  });
});

describe('canvas pixels for each game point', () => {
  it('is the screen density capped at 2 on a phone, as before', () => {
    assert.equal(canvasRatio(1, 1), 1);
    assert.equal(canvasRatio(2, 1), 2);
    assert.equal(canvasRatio(3, 1), 2);
    assert.equal(canvasRatio(0, 1), 1);
  });

  it('grows with the stage so a scaled field is sharp, up to a cap', () => {
    close(canvasRatio(1, 1.40625), 1.40625);
    close(canvasRatio(2, 1.2), 2.4);
    close(canvasRatio(2, 1180 / 854), 2 * (1180 / 854));
    assert.equal(canvasRatio(2, 1366 / 854), MAX_CANVAS_RATIO);
    assert.equal(canvasRatio(2, 2.5), MAX_CANVAS_RATIO);
  });
});
