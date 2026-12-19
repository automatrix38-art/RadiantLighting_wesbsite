// Run from the Windows launcher. Only the staged copy is built and served.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawn } = require('node:child_process');
const readline = require('node:readline/promises');
const { once } = require('node:events');
const assert = require('node:assert/strict');

async function main() {
  if (Number(process.versions.node.split('.')[0]) < 20) throw Error('Install Node.js LTS first.');
  const files = ['index.js', 'catalogue.json', 'package.json', 'package-lock.json', 'seo.test.js', 'public'];
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'radiant-preview-'));
  const run = (command, args) => execFileSync(command, args, {cwd: stage, stdio: 'inherit'});
  const check = process.argv.includes('--check');
  let server;
  let input;
  try {
    for (const file of files) {
      fs.cpSync(path.join(__dirname, file), path.join(stage, file), {
        recursive: true,
        filter(source) {
          if (fs.lstatSync(source).isSymbolicLink()) throw Error('Unexpected link: ' + source);
          return true;
        }
      });
    }
    console.log('Installing locked dependencies and checking the catalogue...');
    run('cmd.exe', ['/d', '/c', 'npm ci --ignore-scripts --no-audit --no-fund && npm run build']);
    const app = require(path.join(stage, 'index.js'));
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port;
    for (const route of ['/', '/products/', '/contact/', '/search/?q=axe']) {
      const page = await fetch(url + route);
      assert.equal(page.status, 200, route);
      assert.equal(page.headers.get('x-robots-tag'), 'noindex');
      assert.doesNotMatch(await page.text(), /googletagmanager\.com/);
    }
    if (!check) {
      console.log('\nPreview: ' + url + '\nCheck the products, photos and navigation. Contact links open real apps.');
      spawn('explorer.exe', [url], {stdio:'ignore'}).on('error', () => console.log('Open the URL above manually.'));
      input = readline.createInterface({input:process.stdin, output:process.stdout});
      const approval = await input.question('Type ZIP to package this preview, or press Enter to discard it: ');
      if (approval.trim().toUpperCase() !== 'ZIP') return;
    }
    const name = 'radiant-hostinger-' + Date.now() + '.zip';
    run('tar.exe', ['-a', '-cf', name, ...files]);
    const archive = path.join(stage, name);
    const entries = execFileSync('tar.exe', ['-tf', archive], {encoding:'utf8'}).split(/\r?\n/);
    for (const file of ['package.json','index.js','public/index.html','public/sitemap.xml']) assert(entries.includes(file), file);
    assert(entries.some(file => file.includes('/.sort-')), 'Missing hidden sort pages');
    if (!check) {
      const target = path.join(__dirname, name);
      fs.copyFileSync(archive, target, fs.constants.COPYFILE_EXCL);
      console.log('Ready to upload to Hostinger:\n' + target);
    } else console.log('Preview and archive smoke checks passed.');
  } finally {
    input?.close();
    server?.close();
    fs.rmSync(stage, {recursive:true, force:true, maxRetries:4});
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
