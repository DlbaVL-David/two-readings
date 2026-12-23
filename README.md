# Two Readings · 南街译注

**What does 小满 mean here?** A translator sees a date in 小满那天 and a person in 小满从柜台后探出头. Both glossary cards have valid Knolo receipts. Only the surrounding scene explains which one to use.

[Download the offline desk](https://github.com/DlbaVL-David/two-readings/raw/refs/heads/main/TwoReadings.html) · [Inspect the eight lookups](evidence/index.json) · [Replay from source](REPLAY.md) · [Adapt the brief](docs/EDITOR.md)

![A translator compares Grain Buds and Xiaoman for the first occurrence](docs/desk.png)

## Try one decision

Save `TwoReadings.html` and open it in a browser. Select **01** and **04** to see the seasonal and personal readings. Open **Card & receipt** on either side to see the source and recorded CLI output. Then use **Change text → Ambiguous scenes → Read passage**. Both cards have supporting words in the first clause. The desk withholds its suggestion. You can flag the occurrence or give a reason for a choice.

The bilingual desk reads the archived excerpts. It never calls a server or rewrites the script. Save the JSON to continue or send a reading copy as plain text. The [sample handoff](desk/example.json) records two different choices and an unresolved question. Both alternatives stay in the evidence even on a hold.

**[Who covers the night shift?](live/README.md)** A separate local-model experiment shows a wrong translation with a valid receipt. Compare 32 fictional cues, including the cases where the simpler rule works better. [Download the offline report](https://github.com/DlbaVL-David/two-readings/raw/refs/heads/main/live/FieldTest.html).

## Verify locally

Use Node 20+ and npm. The installation needs registry access on a cold cache. All remaining steps run locally without weights, credentials or a database.

```sh
npm ci --ignore-scripts
npm test
npm run check:desk
npm run replay
npm run desk
node desk/proof.mjs check desk/example.json
```

The [image](evidence/skills.v5) is 11,801 bytes, with eight chunks. [Pin](evidence/pin.json) for the first cut of the fictional film *Rain on South Street*:

```text
sha256     dffefe230ab02379f453be5f92f6ee2def9c17935f7c7c86ee1c9b15b25aac3a
stateRoot  sha256-6b5d95659da92a5b55e61f433a10ddb4c7438e9f93dfa0adb1f710779d2499d5
```

Compare [calendar](source/solar-term/SKILL.md) ([verify](evidence/verify/season.txt), [cite](evidence/cite/season.txt)) with [shopkeeper](source/given-name/SKILL.md) ([verify](evidence/verify/name.txt), [cite](evidence/cite/name.txt)). In the [full table](docs/EDITOR.md) every entry links to its portable bundle.

`npm run replay` verifies the archived files, rebuilds and exports the pack with Knolo Box, mounts it over stdio, checks all eight queries and compares full MCP text, roots and image bytes. Each live search issues a fresh receipt. The browser shows the archived IDs. A receipt covers retrieval. Matching, editorial choices, authorship and truth are outside that check.

## Scope and license

The story, bilingual cards and prompts are fictional. This is a film-specific brief with four pairs of readings. Literal cues can miss irony, negation and context across punctuation. A reviewer should check every occurrence. The JSON includes the full passage and notes. Keep private scripts out of public packs.

Original project by [DlbaVL-David](https://github.com/DlbaVL-David), who commissioned and authorized this work. OpenAI Codex and its subagents created the sample, implementation, tests, browser walkthrough, artwork and documentation. The setting and original illustration also appear in our separate [CutNote](https://github.com/DlbaVL-David/cutnote-studio) project. Here the subject is English terminology. No customer material is included. [Apache-2.0](LICENSE). External packages retain their own licenses.

中文使用时点右上角“中文”。先核对节气和人名，再切换到“歧义场景”。拿不准的词可以留给编辑，保存的 JSON 可以重新打开。请留意原文和备注的分享范围。

