# A practical glossary handoff

## 1. Compare the two sources

The briefing is for one fictional film. In the sentence 暗房的红灯映在斑马线上, **暗房** supports the darkroom lamp, while **斑马线** suggests a traffic signal. Each search has a receipt. Neither receipt tells us which object the camera shows.

![A clash of literal signals leaves the first occurrence open](ambiguous.png)

For each term the desk keeps both candidates and their exact source, object, query and receipt IDs. Follow the links to the original files.

| Occurrence | Reading | Query · source | Receipt bundle | CLI output |
| --- | --- | --- | --- | --- |
| 小满 | Grain Buds | [calendar](../source/solar-term/SKILL.md) | [season](../evidence/receipts/season.json) | [verify](../evidence/verify/season.txt) · [cite](../evidence/cite/season.txt) |
| 小满 | Xiaoman | [shopkeeper](../source/given-name/SKILL.md) | [name](../evidence/receipts/name.json) | [verify](../evidence/verify/name.txt) · [cite](../evidence/cite/name.txt) |
| 红灯 | safelight | [safelight](../source/darkroom-lamp/SKILL.md) | [lamp](../evidence/receipts/lamp.json) | [verify](../evidence/verify/lamp.txt) · [cite](../evidence/cite/lamp.txt) |
| 红灯 | red light | [crosswalk](../source/traffic-signal/SKILL.md) | [street](../evidence/receipts/street.json) | [verify](../evidence/verify/street.txt) · [cite](../evidence/cite/street.txt) |
| 旧相机 | rangefinder | [rangefinder](../source/visitor-camera/SKILL.md) | [camera](../evidence/receipts/camera.json) | [verify](../evidence/verify/camera.txt) · [cite](../evidence/cite/camera.txt) |
| 旧相机 | old camera | [heirloom](../source/wall-camera/SKILL.md) | [wall](../evidence/receipts/wall.json) | [verify](../evidence/verify/wall.txt) · [cite](../evidence/cite/wall.txt) |
| 南街 | Nanjie | [storefront](../source/studio-brand/SKILL.md) | [studio](../evidence/receipts/studio.json) | [verify](../evidence/verify/studio.txt) · [cite](../evidence/cite/studio.txt) |
| 南街 | South Street | [itinerary](../source/road-name/SKILL.md) | [road](../evidence/receipts/road.json) | [verify](../evidence/verify/road.txt) · [cite](../evidence/cite/road.txt) |

**In context** highlights the occurrence in the full passage. **Card & receipt** shows the exact text used by the matching code and the saved commands' results. The pair uses distinct English lookup tokens so that a search identifies one card before the two readings are compared.

![Recorded CLI output beside a source card](receipt.png)

## 2. Save a defensible decision

The desk splits on Chinese and ASCII commas, colons, semicolons, question and exclamation marks, Chinese full stops and line breaks. The list in [model.mjs](../desk/model.mjs) is literal. There is no language model. It looks for the cues encoded in each retrieved passage. No cue, cues on both sides, repetition, a question or selected uncertainty markers leave the choice open. A lone cue can still mislead. For example, a calendar behind the counter could refer to a date even in a scene about the shopkeeper. Check the picture.

**Choose** records a reading for one occurrence. Changing a suggestion or choosing on a hold requires a reason. **Ask editor** flags the question with no selected receipt. **Clear choice** returns to pending while keeping the note. Neither a suggestion nor a save changes the source text.

The [browser export](../desk/example.json) marks the date as Grain Buds, the woman as Xiaoman and the light outside as an open question. The cues and decisions are illustrative, AI-assisted editorial choices.

![Two selected readings and a question for the editor](ask.png)

## 3. Recheck a handoff

To start from your own UTF-8 passage, use **Change text** in the desk or run these commands from the project root after installation. Choose a new output filename.

```sh
node desk/proof.mjs review desk/passage.txt draft.json
node desk/proof.mjs check draft.json
```

The CLI replays the pack and reads your passage locally. **Open review** accepts the resulting JSON. Download a revision and run the check again on that file. The browser recomputes positions and alternatives from the embedded archive. The CLI additionally verifies the bundles, rebuilds the image and reissues the eight searches. It compares stable identities with the archive, keeping the stored receipt references so a second reviewer can inspect the same artifacts.

Text positions use UTF-16 code units with a zero-based inclusive start and exclusive end. The passage stored in the JSON is authoritative for these offsets. Browsers can normalize line endings pasted into a text area. The CLI consumes an optional UTF-8 BOM. The desk supports up to 12,000 units, 250 occurrences, 600 units per matched clause and 400 per note. Limits keep a handoff small. Only open scripts you can share with the intended reviewer.

The handoff contains no signature. An editor can change a note or make a different valid choice. Verification checks structural consistency and retrieval integrity. It cannot establish endorsement by another editor, prove an interpretation or detect a wholesale replacement with another consistent passage.

## 4. Prepare a different edition

In a new working directory, copy the source tree without `evidence/`, the generated page or the demo JSON. Only use material you have permission to distribute. Use a new set of paired cards based on [the example](../source/given-name/SKILL.md). Keep UTF-8 LF, paragraph separators and the four field names. `Signals` holds literal cues separated by a vertical bar. Use distinct non-overlapping terms and two readings per term.

List each card in [queries.json](../queries.json) with a unique ID, folder and lowercase lookup. Keep queries unambiguous across the entire pack. The small edition supports up to eight cards. The MCP envelope, including source and locator, must fit 1,600 UTF-8 bytes. The index builder rejects unexpected files at the source root, repeated lookup tokens and incomplete text retrieval.

Run `npm run record` in the new copy, then `npm run replay` and `npm run desk`. Capture refuses to replace an existing archive. Adapt the sample passages, text labels and story-specific tests before sharing a different edition. Copy the new pin to your release notes. The original edition's handoffs will fail against the new pin.

For the underlying workflow, see Knolo's [pack and mount guide](https://github.com/HiveForensics-AI/knolo-core/blob/staging/docs/guides/pack-share-mount.md), [portable receipts](https://github.com/HiveForensics-AI/knolo-core/blob/staging/docs/guides/receipt-bundle.md) and [verified answers](https://github.com/HiveForensics-AI/knolo-core/blob/staging/docs/guides/verified-answer.md).

