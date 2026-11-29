import { useId, useRef, useState } from 'react';
import { skills } from '@shared/data.js';
import { usePrefersReducedMotion } from '@shared/hooks/usePrefersReducedMotion.js';
import { Starburst } from './Decorations.jsx';

/**
 * Explicit symbol overrides for skills whose default derivation collides
 * with another tile or produces a non-intuitive abbreviation. Keep small
 * and named so reviewers can audit each override at a glance.
 */
const SYMBOL_OVERRIDES = {
  'Identity & Access Management (IAM)': 'Id',
  'Agentic AI Engineering': 'Ai',
  'Security-First AI Tooling': 'Sf',
  // Default derivation gives "Sd", colliding with Spec-Driven Development.
  'Serverless Data Pipelines at Scale': 'Sv',
  // Default derivation gives "Ss", colliding with Security Standards Authorship.
  'Secure SDLC & Supply Chain': 'Sc',
};

/**
 * Build a 1-2 letter "atomic symbol" abbreviation for a skill name.
 *
 * Strategy: prefer an explicit override, then the first letters of an
 * acronym in parens (like "(IAM)"), then a leading all-caps acronym,
 * then initials of the first two significant words.  Length is clamped
 * to two letters so the tile reads like an element symbol on a periodic
 * table.
 */
function symbolFor(name) {
  if (SYMBOL_OVERRIDES[name]) return SYMBOL_OVERRIDES[name];
  const parenAcronymMatch = name.match(/\(([A-Z]{2,5})\)/);
  if (parenAcronymMatch) {
    const a = parenAcronymMatch[1];
    return a.length <= 2
      ? a[0] + (a[1] ? a[1].toLowerCase() : '')
      : a[0] + a[1].toLowerCase();
  }

  const leadingAcronym = name.match(/^([A-Z]{2,5})\b/);
  if (leadingAcronym) {
    const a = leadingAcronym[1];
    return a[0] + (a[1] ? a[1].toLowerCase() : '');
  }

  const words = name
    .replace(/[()&]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !['and', 'of', 'the', 'for', '&'].includes(w.toLowerCase()));
  if (words.length === 0) return name.slice(0, 2);
  if (words.length === 1) {
    const w = words[0];
    return w[0] + (w[1] ? w[1].toLowerCase() : '');
  }
  return words[0][0] + words[1][0].toLowerCase();
}

/**
 * Height of the fixed nav, read from the same custom property the nav itself uses so
 * the two cannot drift. Falls back to 0 when the property is missing or unparseable,
 * which degrades to the old viewport-top behaviour rather than throwing.
 */
function navOffset() {
  if (typeof window === 'undefined' || !document.documentElement) return 0;
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--nav-height');
  const px = parseFloat(raw);
  return Number.isFinite(px) ? px : 0;
}

/** Category-driven palette token — coral, gold, turquoise, pink, violet. */
function categoryToken(idx) {
  const tokens = ['coral', 'gold', 'turquoise', 'pink', 'violet'];
  return tokens[idx % tokens.length];
}

/**
 * Skills — "Periodic Table of Capabilities" within the Atomic Control Room.
 *
 * Each skill is a chemical-element-style tile: a sequential atomic number
 * (decorative — see L4 in tasks/lessons.md, NOT a proficiency claim), a
 * two-letter symbol derived from the skill name, and a category color band.
 * Click an element to expand a dossier panel.  No fabricated levels.
 *
 * Requirements: R3.
 */
export function Skills() {
  const [activeKey, setActiveKey] = useState(null);
  const detailId = useId();
  const detailRef = useRef(null);
  const reduced = usePrefersReducedMotion();

  let runningNumber = 0;
  const groups = skills.map((g, gi) => ({
    ...g,
    token: categoryToken(gi),
    items: g.items.map((item) => {
      runningNumber += 1;
      return {
        label: item.name,
        detail: item.detail,
        symbol: symbolFor(item.name),
        number: runningNumber,
        key: `${gi}-${item.name}`,
        category: g.category,
      };
    }),
  }));

  const handleSelect = (key) => {
    const next = activeKey === key ? null : key;
    setActiveKey(next);

    // R6.5 — the dossier renders after all five category groups, so it can sit far
    // below the tile just tapped and the panel appears to do nothing: ~2,400px away
    // at 390px wide, and still below the fold on a 1440x900 desktop. Rather than
    // guess a breakpoint, ask whether the panel is actually visible. `nearest` then
    // scrolls the minimum needed, so a panel already on screen does not jump.
    //
    // This sits OUTSIDE the setState updater on purpose: React may invoke an updater
    // more than once (StrictMode, concurrent rendering), and an updater that scrolls
    // the page is not pure. Reading `activeKey` from the current render is correct
    // here because a click handler always sees the state its render was built from.
    if (!next || typeof window === 'undefined') return;
    window.requestAnimationFrame(() => {
      const el = detailRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      // The nav is position:fixed, so the top `--nav-height` pixels of the viewport are
      // covered. Testing `r.top >= 0` called a panel "visible" while its category label
      // and heading sat behind the bar, and refused to scroll. Measured: panel top 20,
      // heading at y=66, nav 0..68. `.periodic__detail` carries a matching
      // scroll-margin-top so the scroll itself clears the bar too.
      const visible = r.top >= navOffset() && r.bottom <= window.innerHeight;
      if (visible) return;
      // 'instant' rather than 'auto': per CSSOM-View, 'auto' defers to the computed
      // scroll-behavior, and globals.css sets `html { scroll-behavior: smooth }`. So
      // 'auto' would NOT be instant here — the reduced-motion guarantee would rest
      // entirely on a media query in another file (P95).
      el.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'nearest' });
    });
  };

  const activeElement = (() => {
    for (const g of groups) {
      const found = g.items.find((it) => it.key === activeKey);
      if (found) return { ...found, group: g };
    }
    return null;
  })();

  return (
    <section id="skills" className="skills" aria-labelledby="skills-heading">
      <header className="section-head">
        <span className="coord">Sector 03 · Instrumentation</span>
        <h2 id="skills-heading" className="section-head__title">
          <Starburst size={32} color="var(--gold)" centerColor="var(--coral)" className="section-head__title-burst" />
          Capability Console
        </h2>
        <p className="section-head__sub">
          Periodic table of capabilities. Click any element to read its dossier.
        </p>
      </header>

      <div className="periodic">
        <ul className="periodic__legend" aria-label="Category legend">
          {groups.map((g) => (
            <li
              className={`periodic__legend-item periodic__legend-item--${g.token}`}
              key={g.category}
            >
              <span className="periodic__legend-swatch" aria-hidden="true" />
              {g.category}
            </li>
          ))}
        </ul>

        <div className="periodic__grid" role="list">
          {groups.map((g) => (
            <div
              key={g.category}
              className={`periodic__group periodic__group--${g.token}`}
              role="group"
              aria-label={g.category}
            >
              {g.items.map((it) => {
                const isActive = activeKey === it.key;
                return (
                  <button
                    key={it.key}
                    type="button"
                    className={`element element--${g.token}${isActive ? ' element--active' : ''}`}
                    onClick={() => handleSelect(it.key)}
                    aria-expanded={isActive}
                    aria-controls={detailId}
                    aria-label={`${it.label}, ${g.category}`}
                  >
                    <span className="element__number">{it.number}</span>
                    <span className="element__symbol">{it.symbol}</span>
                    <span className="element__name">{it.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div
          id={detailId}
          ref={detailRef}
          className={`periodic__detail${activeElement ? ' periodic__detail--open' : ''}`}
          role="region"
          aria-live="polite"
          aria-label="Selected capability dossier"
        >
          {activeElement ? (
            <div className={`dossier dossier--${activeElement.group.token}`}>
              <div className="dossier__chip">
                <span className="dossier__chip-num">{activeElement.number}</span>
                <span className="dossier__chip-sym">{activeElement.symbol}</span>
              </div>
              <div className="dossier__body">
                <span className="dossier__category">{activeElement.group.category}</span>
                <h3 className="dossier__name">{activeElement.label}</h3>
                <p className="dossier__copy">
                  {activeElement.detail
                    ? activeElement.detail
                    : `Cataloged in the ${activeElement.group.category.toLowerCase()} register. Click another element to view its dossier, or click this one again to close the panel.`}
                </p>
              </div>
            </div>
          ) : (
            <p className="periodic__detail-prompt">
              <Starburst size={18} color="var(--gold)" /> Pick an element above to view its dossier.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
