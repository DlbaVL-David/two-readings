import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { isolated, loadCards, verifyStored } from '../replay.mjs';
import { terminology } from './model.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');
const index = await isolated(work => verifyStored(work, join(root, 'evidence'), loadCards()));
terminology(index);
const archived = index.entries.map(row => ({
  id: row.id,
  verify: read('evidence/' + row.verification),
  cite: read('evidence/' + row.citation),
}));
// Keep exact archived CLI output strings. Treat every card as data.
const data = JSON.stringify({index, archived}).replace(/</g, '\\u003c');
const code = read('desk/model.mjs').replace(/^export /gm, '') + '\n' + read('desk/app.js');
if (/<\/script/iu.test(code)) throw Error('Inline script must be escaped');
const assets = {
  STYLE: read('desk/style.css'),
  ART: 'data:image/svg+xml;base64,' + Buffer.from(read('desk/studio.svg')).toString('base64'),
  DATA: data,
  CODE: code,
};
const page = read('desk/page.html').replace(/@@([A-Z]+)@@/g, (_, k) => {
  if (!Object.hasOwn(assets, k)) throw Error('Unknown page token ' + k);
  return assets[k];
});
writeFileSync(join(root, 'TwoReadings.html'), page);
console.log('Wrote TwoReadings.html from', archived.length, 'verified archive entries.');

