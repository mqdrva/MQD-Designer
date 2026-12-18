import { readFile } from 'node:fs/promises';
import { homeShareHTML } from '../config/home-share.mjs';

const landingPath = new URL('../custom-apparel.html', import.meta.url);
let landing;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.statusCode = 405;
    return res.end();
  }

  try {
    const template = await (landing ??= readFile(landingPath, 'utf8'));
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.statusCode = 200;
    return res.end(req.method === 'HEAD' ? undefined : homeShareHTML(template));
  } catch (error) {
    landing = undefined;
    console.error('Could not serve homepage share metadata', error);
    res.statusCode = 307;
    res.setHeader('Location', '/custom-apparel.html');
    return res.end();
  }
}
