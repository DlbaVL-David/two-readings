# Replay the literary terminology pack

Use Node.js 20 or newer and npm from this directory. Only the dependency install needs registry access on a cold cache.

```sh
npm ci --ignore-scripts
npm test
npm run replay
```

The lockfile pins Box 0.1.2, MCP 0.2.4, CLI 6.2.11, Core 6.2.4 and Tools 0.2.2. No account, model, network service or global Knolo install is needed for replay.

## What to expect

Eight lookups each return one full card. The [image](evidence/skills.v5) contains eight chunks and 11,801 bytes. Its [pin](evidence/pin.json) is

```text
sha256     dffefe230ab02379f453be5f92f6ee2def9c17935f7c7c86ee1c9b15b25aac3a
stateRoot  sha256-6b5d95659da92a5b55e61f433a10ddb4c7438e9f93dfa0adb1f710779d2499d5
```

For 小满, compare the [calendar entry](source/solar-term/SKILL.md) and [shopkeeper entry](source/given-name/SKILL.md). The [index](evidence/index.json) links each source and its SHA-256 to a receipt, full MCP excerpt and raw CLI outputs. For example, inspect the calendar [bundle](evidence/receipts/season.json), [verification](evidence/verify/season.txt) and [citation](evidence/cite/season.txt).

## What runs

1. An offline reviewer checks the archived image and each bundle using `knolo verify`, `knolo receipt verify` and `knolo receipt cite`. It compares the CLI output byte for byte with the archive. The original audit directory and mount config are absent.
2. A fresh publisher runs `knolo-box build` and `knolo-box export` with only the eight listed `SKILL.md` files in scope. A separate reader mounts the copy by digest with `knolo mount add`. Each child has an isolated home and temporary directory.
3. The local MCP server runs over stdio. The client checks the four read-only tool annotations, calls `knolo_status` and `knolo_verify`, then uses `knolo_search` and `knolo_get` for each [query](queries.json). The limit covers all eight cards so a second match fails the check.
4. The reader runs `knolo receipt export`, verifies and cites every new bundle, then checks image bytes, object IDs, plan roots, result roots and full text against the archive. New receipt IDs, timestamps and durations can differ.

The tests also exercise a duplicate lookup, a later editorial revision and mismatched receipt, verification and citation files. Replay leaves the archive untouched. To capture a new edition, use `npm run record` in a separate copy without an `evidence/` directory. It checks a second build before saving.

The editor chooses the sense. The lookup retrieves its source card. A receipt checks the recorded query and its result. It cannot establish the correct reading of a passage or the quality of a translation.
