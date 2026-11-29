/**
 * R6.5 — the selected capability's dossier is brought into view.
 *
 * SCOPE, stated honestly: jsdom has no layout, so these tests drive the decision through
 * a stubbed `getBoundingClientRect`. The stubbed rect IS the input the component reads,
 * so the visible / not-visible branch is exercised for real. What is NOT real:
 *   - `requestAnimationFrame` is stubbed to run synchronously, which is the inverse of
 *     production ordering (there the rAF fires after React commits). These tests
 *     therefore cannot catch a pre-commit measurement hazard.
 *   - Asserting the arguments handed to `scrollIntoView` restates the implementation.
 *     There is no scroll position in jsdom to observe instead.
 * The real-browser measurements live in `changes/mobile-scaling/proposal.md`.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { skills } from '@shared/data.js';
import { Skills } from '../components/Skills.jsx';

const FIRST = skills[0].items[0].name; // targeted by name, not ordinal (P60)

/** Force the dossier panel's measured rect; everything else keeps jsdom's zeros. */
function stubDossierRect(rect) {
  const orig = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function patched() {
    if (this.classList?.contains('periodic__detail')) {
      return { ...rect, width: 300, left: 0, right: 300 };
    }
    return orig.call(this);
  };
  return () => {
    Element.prototype.getBoundingClientRect = orig;
  };
}

let scrollSpy;
let restoreRect = () => {};

/** Click the first capability tile and assert the click actually did something (P104). */
async function selectFirstTile() {
  const tile = screen.getByRole('button', { name: new RegExp(FIRST, 'i') });
  await userEvent.click(tile);
  // Without this, every "did not scroll" assertion below would also hold if the click
  // silently did nothing at all - a lost onClick, a throw, a null ref.
  expect(tile).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('region', { name: /capability dossier/i })).toHaveTextContent(FIRST);
  return tile;
}

beforeEach(() => {
  scrollSpy = vi.fn();
  Element.prototype.scrollIntoView = scrollSpy;
  vi.stubGlobal('requestAnimationFrame', (cb) => { cb(); return 1; });
  vi.stubGlobal('innerHeight', 844);
  document.documentElement.style.removeProperty('--nav-height');
});

afterEach(() => {
  restoreRect();
  document.documentElement.style.removeProperty('--nav-height');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Capability dossier reachability (R6.5)', () => {
  it('scrolls the dossier into view when it is below the fold', async () => {
    restoreRect = stubDossierRect({ top: 2383, bottom: 2600 });
    render(<Skills />);
    await selectFirstTile();

    expect(scrollSpy).toHaveBeenCalledTimes(1);
    expect(scrollSpy).toHaveBeenCalledWith(expect.objectContaining({ block: 'nearest' }));
  });

  it('does not move a dossier that is already fully visible', async () => {
    restoreRect = stubDossierRect({ top: 100, bottom: 400 });
    render(<Skills />);
    await selectFirstTile();

    expect(scrollSpy).not.toHaveBeenCalled();
  });

  it('scrolls when the panel is only partly below the fold', async () => {
    restoreRect = stubDossierRect({ top: 700, bottom: 900 });
    vi.stubGlobal('innerHeight', 880);
    render(<Skills />);
    await selectFirstTile();

    expect(scrollSpy).toHaveBeenCalledTimes(1);
  });

  // The bug an independent review caught: the nav is position:fixed, so a panel whose
  // top is inside the viewport can still have its heading hidden behind the bar.
  it('scrolls when the panel top is inside the viewport but behind the fixed nav', async () => {
    document.documentElement.style.setProperty('--nav-height', '68px');
    restoreRect = stubDossierRect({ top: 20, bottom: 400 }); // top >= 0, but under the nav
    render(<Skills />);
    await selectFirstTile();

    expect(scrollSpy).toHaveBeenCalledTimes(1);
  });

  it('treats the same panel as visible once it clears the nav', async () => {
    document.documentElement.style.setProperty('--nav-height', '68px');
    restoreRect = stubDossierRect({ top: 80, bottom: 400 }); // clear of a 68px bar
    render(<Skills />);
    await selectFirstTile();

    expect(scrollSpy).not.toHaveBeenCalled();
  });

  it('uses smooth scrolling by default and instant under prefers-reduced-motion', async () => {
    restoreRect = stubDossierRect({ top: 2383, bottom: 2600 });
    const { unmount } = render(<Skills />);
    await selectFirstTile();
    expect(scrollSpy).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'smooth' }));
    unmount();

    scrollSpy.mockClear();
    vi.stubGlobal('matchMedia', (q) => ({
      matches: q.includes('prefers-reduced-motion'),
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    render(<Skills />);
    await selectFirstTile();
    // 'instant', not 'auto': 'auto' defers to `html { scroll-behavior: smooth }` in
    // globals.css, so it would not actually be instant.
    expect(scrollSpy).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'instant' }));
  });

  it('does not scroll when a tile is deselected', async () => {
    restoreRect = stubDossierRect({ top: 2383, bottom: 2600 });
    render(<Skills />);
    const tile = await selectFirstTile();
    expect(scrollSpy).toHaveBeenCalledTimes(1);

    await userEvent.click(tile); // deselect
    expect(tile).toHaveAttribute('aria-expanded', 'false'); // the click did land
    expect(scrollSpy).toHaveBeenCalledTimes(1);
  });
});
