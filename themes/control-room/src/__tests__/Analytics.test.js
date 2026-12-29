/**
 * S5: cookieless analytics, present only in the deploy build.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { webAnalytics } from '../../analytics.js';

const page = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

// Parse the result the way a browser does: a wrongly escaped attribute looks fine as text.
const beacons = (enabled) => {
  const html = webAnalytics({ enabled }).transformIndexHtml.handler(page);
  return new DOMParser()
    .parseFromString(html, 'text/html')
    .querySelectorAll('script[src*="cloudflareinsights"]');
};

describe('Web analytics (S5)', () => {
  it('adds exactly one Cloudflare beacon with a readable token to the deploy build', () => {
    const found = beacons(true);
    expect(found).toHaveLength(1);
    expect(found[0].src).toBe('https://static.cloudflareinsights.com/beacon.min.js');
    expect(found[0].type).toBe('module');
    expect(JSON.parse(found[0].dataset.cfBeacon).token).toMatch(/^[0-9a-f]{32}$/);
  });

  it('stays out of local builds and the dev server', () => {
    expect(beacons(false)).toHaveLength(0);
    expect(webAnalytics({ enabled: true }).apply).toBe('build');
  });
});
