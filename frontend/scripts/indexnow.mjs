/* Tell IndexNow (Bing, Yandex, Seznam, Naver; shared between them) that the
   site's pages changed. Run after a production deploy, from frontend/:

     node scripts/indexnow.mjs              # every URL in the live sitemap
     node scripts/indexnow.mjs /pricing /guides/form-crs-website
     node scripts/indexnow.mjs --dry-run    # print what would be sent

   The key is the file public/<key>.txt (served at /<key>.txt). The script
   checks that the live key file answers with the key before it pings, so a
   ping before the deploy is live fails instead of being rejected later.
   No account is needed. Google does not use IndexNow; it reads sitemap.xml. */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ORIGIN = 'https://plumbcompliance.com';
const here = dirname(fileURLToPath(import.meta.url));
const pub = resolve(here, '..', 'public');

const keyFile = readdirSync(pub).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) throw new Error('indexnow: no public/<32 hex>.txt key file');
const key = readFileSync(join(pub, keyFile), 'utf8').trim();
if (`${key}.txt` !== keyFile) throw new Error(`indexnow: ${keyFile} does not contain its own name`);

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const paths = args.filter((a) => !a.startsWith('--'));

let urls;
if (paths.length) {
  urls = paths.map((p) => (p.startsWith('http') ? p : ORIGIN + (p.startsWith('/') ? p : '/' + p)));
} else {
  const res = await fetch(`${ORIGIN}/sitemap.xml`);
  if (!res.ok) throw new Error(`indexnow: sitemap.xml answered ${res.status}`);
  urls = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
}
urls = [...new Set(urls)].filter((u) => u.startsWith(ORIGIN + '/'));
if (!urls.length) throw new Error('indexnow: no URLs to send');

const body = { host: new URL(ORIGIN).host, key, keyLocation: `${ORIGIN}/${keyFile}`, urlList: urls };
if (dry) {
  console.log(JSON.stringify(body, null, 2));
  process.exit(0);
}

const live = await fetch(body.keyLocation);
const liveKey = live.ok ? (await live.text()).trim() : '';
if (liveKey !== key) {
  console.error(`indexnow: ${body.keyLocation} answered ${live.status} without the key; deploy first`);
  process.exit(1);
}

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(body),
});
// 200 = accepted, 202 = accepted, key validation pending. Anything else is an error.
const text = await res.text().catch(() => '');
console.log(`indexnow: ${res.status} for ${urls.length} URLs${text ? ' ' + text.slice(0, 200) : ''}`);
process.exit(res.status === 200 || res.status === 202 ? 0 : 1);
