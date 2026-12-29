/**
 * Cloudflare Web Analytics (S5): cookieless page-view counts.
 *
 * The token is a public site identifier that ships in the page source, not a secret.
 * The tag is added only by the GitHub Actions deploy build, so the dev server and local
 * builds never count as visits.
 *
 * Inserted as literal HTML because Vite's tag descriptors escape quotes as \" inside
 * attribute values, which a browser does not decode, leaving the token unreadable.
 */
const SNIPPET =
  `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" ` +
  `data-cf-beacon='{"token": "806a1555082b4470a07e6b001adc7c8a"}'></script>`;

export function webAnalytics({ enabled = process.env.GITHUB_ACTIONS === 'true' } = {}) {
  return {
    name: 'cloudflare-web-analytics',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!enabled) return html;
        if (!html.includes('</body>')) throw new Error('web analytics: no </body> to insert before');
        return html.replace('</body>', `  ${SNIPPET}\n  </body>`);
      },
    },
  };
}
