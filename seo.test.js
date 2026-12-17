const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const app = require('./index');

test('production and preview SEO', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise(resolve => server.once('listening', resolve));
  function get(path, host = 'radiantlighting.pk') {
    return new Promise((resolve, reject) => {
      http.get({hostname: '127.0.0.1', port: server.address().port, path, headers: {host}}, res => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', chunk => body += chunk);
        res.on('end', () => resolve({body, status: res.statusCode, ...res.headers}));
      }).on('error', reject);
    });
  }
  const origin = 'https://radiantlighting.pk';
  const xml = (await get('/sitemap.xml')).body;
  assert.equal(xml, fs.readFileSync('public/sitemap.xml', 'utf8'));
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.ok(urls.includes(origin + '/') && urls.includes(origin + '/products/'));
  assert.equal(new Set(urls).size, urls.length);
  function checkTag(body) {
    assert.ok(body.includes('<head>\n<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-ML6PVDJZ">'));
    assert.equal(body.split('googletagmanager.com/').length, 2);
  }
  for (const url of urls) {
    assert.equal(new URL(url).origin, origin);
    const page = await get(new URL(url).pathname);
    checkTag(page.body);
    assert.equal(page.status, 200, url);
    assert.equal(page['x-robots-tag'], undefined, url);
    assert.ok(page.body.includes('rel="canonical" href="' + url + '"'), url);
    assert.doesNotMatch(page.body, /__SITE_ORIGIN__|<meta[^>]*noindex/i);
    for (const block of page.body.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      JSON.parse(block[1]);
    }
  }
  assert.ok((await get('/robots.txt')).body.includes('Sitemap: ' + origin + '/sitemap.xml'));
  assert.doesNotMatch((await get('/robots.txt', 'preview.hostingersite.com')).body, /Sitemap/);
  for (const path of ['/', '/products/']) {
    const preview = await get(path, 'preview.hostingersite.com');
    assert.equal(preview['x-robots-tag'], 'noindex');
    assert.doesNotMatch(preview.body, /googletagmanager|contact-events/);
  }
  for (const path of ['/search/?q=axe', '/products/?sort=name']) {
    checkTag((await get(path)).body);
    assert.equal((await get(path))['x-robots-tag'], 'noindex');
  }
  const www = await get('/products/?a=1', 'www.radiantlighting.pk');
  assert.equal(www.status, 301);
  assert.equal(www.location, origin + '/products/?a=1');
});
