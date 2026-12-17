const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { products, redirects, sorts } = require('./catalogue.json');

const app = express();
app.disable('x-powered-by');
const root = path.join(__dirname, 'public');
const sortPaths = new Set(sorts);
const documents = new Map();

function loadPages(folder, segments = []) {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory() && !['static', 'media', 'documents'].includes(entry.name)) {
      loadPages(path.join(folder, entry.name), [...segments, entry.name]);
    } else if (entry.name.endsWith('.html')) {
      const key = '/' + (segments.length ? segments.join('/') + '/' : '');
      const order = /^\.sort-(featured|name|new)\.html$/.exec(entry.name);
      if (entry.name === 'index.html' || order) {
        documents.set(order ? key + '?sort=' + order[1] : key,
          fs.readFileSync(path.join(folder, entry.name), 'utf8'));
      }
    }
  }
}
loadPages(root);

const canonical = 'https://radiantlighting.pk';
const productionHost = new URL(canonical).hostname;

app.use((req, res, next) => {
  const host = req.hostname?.toLowerCase();
  if (host === 'www.' + productionHost) {
    return res.redirect(301, canonical + req.originalUrl);
  }
  res.locals.production = host === productionHost;
  if (!res.locals.production || /^\/search(?:\/|$)/i.test(req.path) || Object.hasOwn(req.query, 'sort')) {
    res.set('X-Robots-Tag', 'noindex');
  }
  next();
});

// Shared by catalogue, sorted views and search. Keep preview traffic out of GA4.
const analytics = `<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-ML6PVDJZ"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
</script>
<script defer src="/static/js/contact-events.js"></script>`;

function render(req, res, markup) {
  if (res.locals.production) markup = markup.replace('<head>', '<head>\n' + analytics);
  res.type('html').send(markup.replaceAll('__SITE_ORIGIN__', canonical));
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
}

function query(req) {
  return typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 160) : '';
}
function matching(q) {
  const words = q.toLowerCase().split(/\s+/);
  return products.filter(product => words.every(word => product.text.includes(word)));
}
app.get('/search/suggest/', (req, res) => {
  const q = query(req);
  const results = (q ? matching(q) : products.filter(product => product.new)).slice(0, 9);
  res.json({ results: results.map(({ name, short, url, thumb }) => ({ name, short, url, thumb })) });
});
app.get('/search/', (req, res) => {
  const q = query(req);
  let markup = documents.get('/search/');
  if (q) {
    const results = matching(q);
    const escaped = escapeHtml(q);
    markup = markup.replace('name="q" type="search" value=""', () => 'name="q" type="search" value="' + escaped + '"');
    const count = results.length + (results.length === 1 ? ' result' : ' results');
    const cards = results.map(product => product.card).join('') ||
      '<p class="muted">Nothing found. <a class="tlink" href="/products/">Browse all products</a>.</p>';
    markup = markup.replace('<div class="grid4"></div>', () =>
      '<p class="muted" style="margin:0 0 24px">' + count + ' for “' + escaped + '”</p><div class="grid4">' + cards + '</div>');
  }
  render(req, res, markup);
});

app.post('/contact/', express.urlencoded({ extended: false, limit: '12kb' }), (req, res) => {
  const field = (key, limit) => typeof req.body?.[key] === 'string' ? req.body[key].trim().slice(0, limit) : '';
  const name = field('name', 80);
  const phone = field('phone', 30);
  const email = field('email', 254);
  const message = field('message', 2000);
  if (!name || !phone || !message || field('website', 1)) {
    return res.status(400).type('text').send('Please provide your name, phone number, and message.');
  }
  const text = ['Hello Radiant Lighting,', message, 'Name: ' + name, 'Phone: ' + phone, email && 'Email: ' + email].filter(Boolean).join('\n');
  res.redirect(303, 'https://wa.me/923412856432?text=' + encodeURIComponent(text));
});

// Hostinger can serve public/sitemap.xml directly. Generate the same XML for both paths.
const locations = [...documents.keys()].sort()
  .filter(key => !key.includes('?') && !key.startsWith('/search/') && !Object.hasOwn(redirects, key))
  .filter(key => !/<meta\b[^>]*name=["']robots["'][^>]*noindex/i.test(documents.get(key)))
  .map(key => '  <url><loc>' + escapeHtml(canonical + key) + '</loc></url>');
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...locations, '</urlset>', ''
].join('\n');

app.get('/sitemap.xml', (req, res) => res.type('application/xml').send(sitemap));
app.get('/robots.txt', (req, res) => {
  // Let crawlers fetch search pages so they can see the noindex directive.
  const link = res.locals.production ? 'Sitemap: ' + canonical + '/sitemap.xml\n' : '';
  res.type('text').send('User-agent: *\nAllow: /\n' + link);
});
for (const directory of ['static', 'media', 'documents']) {
  app.use('/' + directory, express.static(path.join(root, directory), { index: false, maxAge: '1d' }));
}
app.use((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.sendStatus(405);
  const key = req.path.endsWith('/') ? req.path : req.path + '/';
  if (Object.hasOwn(redirects, key)) return res.redirect(301, redirects[key]);
  if (!documents.has(key)) return res.sendStatus(404);
  const order = typeof req.query.sort === 'string' && ['featured', 'name', 'new'].includes(req.query.sort) ? req.query.sort : '';
  const sorted = order && sortPaths.has(key) && documents.get(key + '?sort=' + order);
  render(req, res, sorted || documents.get(key));
});

if (require.main === module) {
  if (process.argv.includes('--sitemap')) {
    fs.writeFileSync(path.join(root, 'sitemap.xml'), sitemap);
  } else {
    app.listen(process.env.PORT || 3000, '0.0.0.0');
  }
}
module.exports = app;
