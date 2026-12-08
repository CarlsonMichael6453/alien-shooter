import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

/** Every .tsx file under src: the files that put text on the screen. */
function screenFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) screenFiles(path, out);
    else if (name.endsWith('.tsx')) out.push(path);
  }
  return out;
}

/**
 * Text typed between two tags is shown exactly as typed. A "\n" there is not a line break:
 * the game-over card read GAME\nOVER, backslash and all, for weeks. A line break (or any
 * other escape) belongs in braces: {'GAME\nOVER'}.
 */
const ESCAPE_IN_TAG_TEXT = />([^<>{}]*\\[ntrux0'"][^<>{}]*)<\/[A-Za-z.]+>/;

describe('text on screen', () => {
  const files = screenFiles('src');

  it('finds the screen files', () => {
    assert.ok(files.length >= 10, `${files.length} .tsx files`);
    assert.ok(files.some((file) => file.endsWith('Hud.tsx')));
  });

  it('never types an escape sequence straight into a tag', () => {
    for (const file of files) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          const found = ESCAPE_IN_TAG_TEXT.exec(line);
          assert.equal(found, null, `${file}:${index + 1} shows ${JSON.stringify(found?.[1])} as typed. Put it in braces.`);
        });
    }
  });

  it('catches the mistake it is here for', () => {
    assert.ok(ESCAPE_IN_TAG_TEXT.test('<Text style={styles.title}>GAME\\nOVER</Text>'));
    assert.ok(!ESCAPE_IN_TAG_TEXT.test("<Text style={styles.title}>{'GAME\\nOVER'}</Text>"));
    assert.ok(!ESCAPE_IN_TAG_TEXT.test('<Text style={styles.title}>GAME OVER</Text>'));
  });

  it('spells the game-over card in two lines', () => {
    const hud = readFileSync('src/ui/Hud.tsx', 'utf8');
    assert.ok(hud.includes("{'GAME\\nOVER'}"));
  });
});
