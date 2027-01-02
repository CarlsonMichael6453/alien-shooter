import { createContext } from 'react';

/**
 * The field a tablet or a monitor plays on, in game points: as wide as the 480-point strip those
 * screens always had, and 9 by 16, about the height of a tall phone. It is drawn at whatever size
 * fills the screen, so the game, the HUD and the menus grow with it and the run is the same on
 * every such screen.
 */
export const STAGE_WIDTH = 480;
export const STAGE_HEIGHT = 854;

/** A phone held upright is never wider than this. It keeps its whole screen as the field. */
export const PHONE_MAX_WIDTH = 480;

export interface Stage {
  /** The field in game points. The simulation, the HUD and the menus are all laid out in these. */
  width: number;
  height: number;
  /** Screen points for each game point. 1 on a phone. */
  scale: number;
}

/** Where the drawn field sits in the window, in screen points. */
export interface StageView {
  left: number;
  top: number;
  scale: number;
}

/** The field before there was a stage: the window, at most 480 points wide, drawn point for point. */
function windowField(windowWidth: number, windowHeight: number): Stage {
  const width =
    windowWidth > windowHeight
      ? Math.min(windowWidth, windowHeight * (9 / 16), PHONE_MAX_WIDTH)
      : Math.min(windowWidth, PHONE_MAX_WIDTH);
  return { width, height: windowHeight, scale: 1 };
}

/**
 * The field for a window.
 *
 * An upright phone keeps the field it always had: its own screen, point for point. So does any
 * window too small to show the stage at full size, such as a phone on its side or a short
 * browser window; shrinking the field there would shrink the text with it.
 *
 * A larger window used to show a strip 480 points wide at phone size, as tall as the window. It
 * now shows that strip enlarged until it touches the window's edge:
 * - a window 9 by 16 or wider (a tablet, a monitor) gets the one fixed stage, with bars at its sides;
 * - a taller, narrower window (a tablet in split view) gets a field 480 wide and as tall as the
 *   window allows, filling it the way a phone's does.
 *
 * Nothing jumps between these cases: at each boundary the two rules give the same field.
 */
export function stageFor(windowWidth: number, windowHeight: number): Stage {
  if (!(windowWidth > 0) || !(windowHeight > 0)) return { width: 0, height: 0, scale: 1 };
  const upright = windowWidth <= windowHeight;
  if (upright && windowWidth <= PHONE_MAX_WIDTH) return { width: windowWidth, height: windowHeight, scale: 1 };
  const byWidth = windowWidth / STAGE_WIDTH;
  const byHeight = windowHeight / STAGE_HEIGHT;
  const fit = Math.min(byWidth, byHeight);
  if (fit < 1) return windowField(windowWidth, windowHeight);
  if (byWidth <= byHeight) return { width: STAGE_WIDTH, height: windowHeight / byWidth, scale: byWidth };
  return { width: STAGE_WIDTH, height: STAGE_HEIGHT, scale: byHeight };
}

/** The drawn field is centered in the window. */
export function stageView(windowWidth: number, windowHeight: number, stage: Stage): StageView {
  return {
    left: Math.max(0, (windowWidth - stage.width * stage.scale) / 2),
    top: Math.max(0, (windowHeight - stage.height * stage.scale) / 2),
    scale: stage.scale > 0 ? stage.scale : 1,
  };
}

/** A point in the window, in screen points, as a point on the field, in game points. */
export function toStagePoint(view: StageView, pageX: number, pageY: number): { x: number; y: number } {
  return { x: (pageX - view.left) / view.scale, y: (pageY - view.top) / view.scale };
}

/**
 * A safe-area inset measured from the window's edge, as a margin inside the field. The part of
 * the inset that falls on the bar beside the field costs the field nothing. Never under `floor`.
 */
export function stageInset(insetPoints: number, barPoints: number, scale: number, floor: number): number {
  const inside = Math.max(0, insetPoints - barPoints) / (scale > 0 ? scale : 1);
  return Math.max(floor, inside);
}

/**
 * Pixels the web canvas keeps for each game point: the screen's own density (2 at most, as before)
 * times the stage's scale, so a scaled-up field is drawn sharp instead of stretched. Capped so a
 * large, dense monitor does not ask for a canvas several times the size a phone draws.
 */
export const MAX_CANVAS_RATIO = 3;
export function canvasRatio(devicePixelRatio: number, scale: number): number {
  const density = Math.min(devicePixelRatio > 0 ? devicePixelRatio : 1, 2);
  const size = scale > 0 ? scale : 1;
  if (size <= 1) return density * size;
  return Math.min(density * size, Math.max(density, MAX_CANVAS_RATIO));
}

/** Outside the game screen (a test, a story preview) nothing is scaled. */
export const StageContext = createContext<Stage | null>(null);
