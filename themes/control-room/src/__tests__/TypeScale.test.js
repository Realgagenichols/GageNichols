/**
 * R6.2 — minimum legible type.
 *
 * SCOPE, stated plainly: this reads the DECLARED font-size values in globals.css. It
 * cannot see computed sizes, inheritance, inline styles in components, or SVG font-size
 * attributes, so it is not a substitute for measuring a real browser (that sweep lives in
 * changes/mobile-scaling/proposal.md). What it catches is the regression that actually
 * happened: someone types `font-size: 0.7rem` and nothing complains.
 *
 * Comments are stripped before parsing (P98), custom properties are excluded so
 * `--card-font-size: 8px` is not read as a font-size, and a block's LAST font-size wins
 * the way the cascade resolves it. The parser's own failure modes are pinned by the
 * "parser" describe block below rather than asserted in prose.
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Under the jsdom environment `import.meta.url` is not a file: URL, so resolve from the
// working directory. Vitest must run from themes/control-room anyway (L8).
const CSS_PATH = resolve(process.cwd(), 'src/styles/globals.css');
const ROOT_PX = 16;
const FLOOR_PX = 12;

/**
 * Declared font-sizes, as { selector, raw, px }. `px` is null when the value is not an
 * absolute length this guard can compare (clamp/em/%/var/calc) — those are counted, not
 * silently passed.
 */
export function declaredFontSizes(css) {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  // Innermost blocks only: the body pattern excludes braces, so a nested rule inside an
  // at-rule is matched on its own and the at-rule prelude is never taken as a selector.
  const rule = /([^{}]*)\{([^{}]*)\}/g;
  let m;
  while ((m = rule.exec(stripped))) {
    const selector = m[1].trim().split('\n').pop().trim() || '(unknown)';
    // `(?<![\w-])` keeps `--card-font-size` from matching. `[^;}]+` ends at `;` OR at the
    // closing brace, so a final declaration with no trailing semicolon is still seen.
    const decl = /(?<![\w-])font-size\s*:\s*([^;}]+)/gi;
    let d;
    let last = null;
    while ((d = decl.exec(m[2]))) last = d[1].trim();
    if (last === null) continue;

    let px = null;
    if (/^[\d.]+px$/i.test(last)) px = parseFloat(last);
    else if (/^[\d.]+rem$/i.test(last)) px = parseFloat(last) * ROOT_PX;
    out.push({ selector, raw: last, px });
  }
  return out;
}

describe('Type scale floor (R6.2)', () => {
  it('reads the stylesheet it claims to check', () => {
    expect(existsSync(CSS_PATH), `globals.css not found at ${CSS_PATH} (wrong CWD? see L8)`).toBe(true);
  });

  const css = existsSync(CSS_PATH) ? readFileSync(CSS_PATH, 'utf8') : '';
  const sizes = declaredFontSizes(css);
  const absolute = sizes.filter((s) => s.px !== null);
  const relative = sizes.filter((s) => s.px === null);

  it('extracts a realistic number of declarations (not a degraded list)', () => {
    // Tied to the file rather than a loose floor: if the parser silently stops matching,
    // the assertion below would pass over a short list (P104). Bump these deliberately.
    expect(sizes.length).toBeGreaterThanOrEqual(55);
    expect(absolute.length).toBeGreaterThanOrEqual(40);
  });

  it('declares no absolute font-size below 12px', () => {
    const tooSmall = absolute.filter((s) => s.px < FLOOR_PX);
    expect(
      tooSmall.map((s) => `${s.selector} { font-size: ${s.raw} } = ${s.px}px`),
      'these declarations render below the 12px floor',
    ).toEqual([]);
  });

  it('accounts for every responsive declaration it cannot compare', () => {
    // clamp()/em/%/var() depend on context this guard cannot see. They are NOT a pass;
    // they are a set that a human has checked. If the count moves, look at the new one -
    // `clamp(0.6rem, 2vw, 1rem)` has a sub-floor minimum and would otherwise slip by.
    expect(
      relative.map((s) => s.raw).sort(),
      'a responsive font-size was added or removed; verify its minimum is >= 12px',
    ).toHaveLength(12);
  });
});

// The parser is the instrument. These pin the cases an independent review found it
// getting wrong, so a future "simplification" cannot quietly reopen them.
describe('Type scale parser', () => {
  const px = (css) => declaredFontSizes(css).map((d) => d.px);

  it('sees a final declaration with no trailing semicolon', () => {
    // The one-character hole: `[^;]+;` required a semicolon, so this was invisible.
    expect(px('.a { color: red; font-size: 8px }')).toEqual([8]);
  });

  it('parses minified input', () => {
    expect(px('.a{font-size:8px}.b{font-size:1rem}')).toEqual([8, 16]);
  });

  it('ignores custom properties that merely end in font-size', () => {
    expect(declaredFontSizes(':root { --card-font-size: 8px; }')).toEqual([]);
  });

  it('is case-insensitive', () => {
    expect(px('.a { FONT-SIZE: 8px; }')).toEqual([8]);
  });

  it('takes the last declaration in a block, as the cascade does', () => {
    expect(px('.a { font-size: 1rem; font-size: 8px; }')).toEqual([8]);
  });

  it('attributes a rule nested in an at-rule to the rule, not the prelude', () => {
    const [d] = declaredFontSizes('@media (min-width: 1080px) {\n  .a {\n    font-size: 8px;\n  }\n}');
    expect(d.selector).toBe('.a');
    expect(d.px).toBe(8);
  });

  it('strips comments so a commented-out rule cannot fail the build', () => {
    const parsed = declaredFontSizes('/* .fake { font-size: 4px; } */\n.real { font-size: 1rem; }');
    expect(parsed).toHaveLength(1);
    expect(parsed[0].selector).toBe('.real');
  });

  it('reports non-absolute values as uncomparable rather than as zero', () => {
    for (const raw of ['clamp(0.6rem, 2vw, 1rem)', '0.6em', '120%', 'var(--x)', 'calc(0.5rem)']) {
      const [d] = declaredFontSizes(`.a { font-size: ${raw}; }`);
      expect(d.px, `${raw} should not be treated as a comparable px value`).toBeNull();
    }
  });

  it('converts rem against the documented 16px root', () => {
    expect(px('.x { font-size: 0.75rem; } .y { font-size: 0.7rem; }')).toEqual([12, 0.7 * 16]);
  });

  it('confirms globals.css sets no root font-size, so ROOT_PX stays true', () => {
    const css = existsSync(CSS_PATH) ? readFileSync(CSS_PATH, 'utf8') : '';
    const rootRule = declaredFontSizes(css).find((d) => /^html\b/.test(d.selector));
    expect(rootRule, 'globals.css declares an html font-size; ROOT_PX = 16 may be wrong').toBeUndefined();
  });
});
