import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkCards, extraHash, items, input, output, compare, summaryOf } from './compare.mjs';
import { planHash } from './plan.mjs';

const [folder, cutnote, pack] = process.argv.slice(2);
const { openLocal, id, commit, revision, pinned, predict } = await import(
  pathToFileURL(join(cutnote, 'local.mjs'))
);
const index = await checkCards(pack);
const { app, settings, deviceName } = await openLocal();
const record = {
  planHash,
  extraHash,
  pin: index.pin,
  settings: {
    model: id,
    spark: commit,
    revision,
    modelSha256: pinned,
    settings,
    deviceName,
    node: process.version,
    os: process.platform,
    arch: process.arch,
  },
  rows: [],
};
try {
  for (const row of items) {
    const log = { number: row[0], calls: [] };
    for (const flip of [false, true]) {
      const { pair, messages } = input(row, index.entries, flip);
      const result = await predict(app, messages, output);
      log.calls.push({ receipts: pair.map((c) => c.receipt), ...result });
    }
    record.rows.push(log);
    compare(row, log, index, id);
    console.log('Done', row[0]);
  }
  await writeFile(join(folder, 'paired.json'), JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
  console.table(summaryOf(record, index).scores);
} finally {
  await app.close();
}
