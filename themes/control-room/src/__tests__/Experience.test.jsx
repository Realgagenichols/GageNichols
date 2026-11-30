/**
 * R3 — Experience timeline.
 *
 * SHALL: timeline shows company, role, dates, and headline metrics.
 */

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { experience } from '@shared/data.js';
import { Experience } from '../components/Experience.jsx';

/** First declared font-size inside the rule for `selector`, in px (rem at a 16px root). */
function declaredSize(css, selector, { within } = {}) {
  let scope = css.replace(/\/\*[\s\S]*?\*\//g, '');
  if (within) {
    const at = scope.indexOf(within);
    expect(at, `media query ${within} not found`).toBeGreaterThan(-1);
    scope = scope.slice(at, scope.indexOf('\n}', at));
  }
  const re = new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`);
  const block = re.exec(scope);
  expect(block, `${selector} rule not found${within ? ` in ${within}` : ''}`).toBeTruthy();
  const fs = /font-size\s*:\s*([\d.]+)(rem|px)/.exec(block[1]);
  expect(fs, `${selector} declares no font-size`).toBeTruthy();
  return fs[2] === 'rem' ? parseFloat(fs[1]) * 16 : parseFloat(fs[1]);
}

describe('Experience (R3)', () => {
  it('renders every role with company, role title, and date range', () => {
    render(<Experience />);

    for (const role of experience) {
      // Company name and role appear
      expect(screen.getAllByText(new RegExp(role.company)).length).toBeGreaterThan(0);
      expect(screen.getByText(role.role)).toBeInTheDocument();
    }
  });

  it('renders headline metrics for the current role', () => {
    render(<Experience />);
    const current = experience[0];
    for (const metric of current.metrics) {
      expect(screen.getAllByText(metric.value).length).toBeGreaterThan(0);
    }
  });

  // The role title is the card headline and the employer is the supporting line.
  // Swapped 2026-11-30 at the owner's direction; before that the employer was the big
  // one. Both halves are guarded: the reading order here, the type scale below.
  it('puts the role title before the employer in reading order', () => {
    const { container } = render(<Experience />);
    const blocks = [...container.querySelectorAll('.role__title-block')];
    expect(blocks.length).toBe(experience.length);
    for (const block of blocks) {
      const kids = [...block.children];
      const title = block.querySelector('.role__role');
      const company = block.querySelector('.role__company');
      expect(title, 'title is rendered').toBeTruthy();
      expect(company, 'employer is rendered').toBeTruthy();
      expect(kids.indexOf(title), 'title comes first').toBeLessThan(kids.indexOf(company));
    }
  });

  it('sets the role title larger than the employer at every width', () => {
    // jsdom has no layout, so compare the DECLARED sizes. Browser-measured values were
    // 23.2 vs 15.68px on desktop and 19.2 vs 15.68px on a phone.
    const css = readFileSync(resolve(process.cwd(), 'src/styles/globals.css'), 'utf8');

    const titleBase = declaredSize(css, '.role__role');
    const companyBase = declaredSize(css, '.role__company');
    expect(titleBase, 'desktop: title larger than employer').toBeGreaterThan(companyBase);

    // The phone step shrinks the headline for long titles; it must not cross under.
    const titlePhone = declaredSize(css, '.role__role', { within: '@media (max-width: 767.98px)' });
    expect(titlePhone, 'phone: title still larger than employer').toBeGreaterThan(companyBase);
    expect(titlePhone, 'phone: headline stays above the 12px floor (R6.2)').toBeGreaterThanOrEqual(12);
  });

  it('renders the leadership and delivery bullets verbatim from shared data', () => {
    render(<Experience />);
    for (const role of experience) {
      for (const bullet of role.leadership) {
        expect(screen.getByText(bullet)).toBeInTheDocument();
      }
      for (const bullet of role.delivery) {
        expect(screen.getByText(bullet)).toBeInTheDocument();
      }
    }
  });
});
