import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Serve the same static landing page with new share tags only on the public root.
// Designer deep links keep the original page and its original previews.
const image = 'https://mymerchnow.app/assets/mymerchnow-christmas-m-2026.png';
const alt = 'Red Morales M with a Santa hat, holly and Christmas lights';
const tags = [
  `<meta property="og:image" content="${image}">`,
  '<meta property="og:image:type" content="image/png">',
  '<meta property="og:image:width" content="1200">',
  '<meta property="og:image:height" content="630">',
  `<meta property="og:image:alt" content="${alt}">`,
  `<meta name="twitter:image" content="${image}">`,
  `<meta name="twitter:image:alt" content="${alt}">`
].join('\n');

export function homeShareHTML(html) {
  const original = '<meta property="og:image" content="https://mymerchnow.app/assets/brand-logo.png">';
  if (!html.includes(original) || html.includes('name="twitter:image"')) {
    throw new Error('Review the updated homepage image tags before building the seasonal preview.');
  }
  return html.replace(original, tags);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const landing = readFileSync(new URL('../custom-apparel.html', import.meta.url), 'utf8');
  writeFileSync(new URL('../home-share.html', import.meta.url), homeShareHTML(landing));
}
