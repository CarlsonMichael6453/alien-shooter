export interface Painter {
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(radians: number): void;
  scale(x: number, y: number): void;
  fillRect(x: number, y: number, w: number, h: number, color: string): void;
  fillCircle(x: number, y: number, r: number, color: string): void;
  strokeCircle(x: number, y: number, r: number, color: string, width: number): void;
  fillEllipse(x: number, y: number, rx: number, ry: number, color: string): void;
  fillPolygon(points: ReadonlyArray<readonly [number, number]>, color: string): void;
  strokePolygon(points: ReadonlyArray<readonly [number, number]>, color: string, width: number): void;
  fillRoundRect(x: number, y: number, w: number, h: number, radius: number, color: string): void;
  fillVerticalGradient(x: number, y: number, w: number, h: number, colors: readonly string[]): void;
  /**
   * Draws a loaded boss sprite (see src/render/bossSprites). Returns false
   * when the image is not ready yet, so the caller can fall back to shapes.
   * `src` is an optional crop as fractions of the image: [x, y, w, h].
   */
  drawImage?(key: string, x: number, y: number, w: number, h: number, alpha?: number, src?: readonly [number, number, number, number]): boolean;
}
