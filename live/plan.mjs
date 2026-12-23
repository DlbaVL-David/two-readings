import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
export const hash = (x) => createHash('sha256').update(x).digest('hex');
const plain = readFileSync(new URL('protocol.json', import.meta.url));
export const plan = JSON.parse(plain);
export const planHash = hash(plain);
export const searchName = 'mcp__knolo__knolo_search';
export function choices([n, target]) {
  const pair = plan.choices[target].slice();
  return [1, 2, 6, 7, 8, 11, 12, 15].includes(Number(n)) ? pair.reverse() : pair;
}
export function task(row, query) {
  const [, term, line] = row;
  if (query) {
    return {
      systemPrompt:
        'You are a glossary reader. Use only ' +
        searchName +
        ' exactly once. Copy the supplied JSON without changes. Respond with the value of the English field in the hit. Never add explanations or punctuation.',
      text: [
        'Term: ' + term,
        'Scene: ' + line,
        'Call ' + searchName + ' with ' + JSON.stringify({ query }) + '.',
        'Copy only the value after English: from the returned card.',
      ].join('\n'),
    };
  }
  return {
    systemPrompt:
      'You edit English subtitles. Your only tool is ' +
      searchName +
      '. Choose the best reading of the marked Chinese word in its scene. If the scene does not decide between its two readings, return HOLD with no tool call. Otherwise call the tool once, copying exactly the JSON for the chosen reading. Answer with only the value of English: in the returned card. No explanation, other tools, or commands.',
    text: [
      'Word: ' + term,
      'Scene: ' + line,
      ...choices(row).map(
        ([query, meaning]) =>
          'For ' + meaning + ' call ' + searchName + ' with ' + JSON.stringify({ query }) + '.',
      ),
      'If ambiguous, return HOLD.',
    ].join('\n'),
  };
}
export function route(row, entries) {
  const matches = choices(row).filter(([k]) => {
    const entry = entries.find((x) => x.query === k);
    return fields(entry).signals.some((s) => row[2].includes(s));
  });
  return matches.length === 1 ? matches[0][0] : null;
}
export function allowed(row, name, args) {
  return (
    name === searchName &&
    !!args &&
    typeof args === 'object' &&
    !Array.isArray(args) &&
    choices(row).some(([k]) => k === args.query) &&
    (!Object.hasOwn(args, 'limit') || args.limit === 1) &&
    (!Object.hasOwn(args, 'imageIds') || JSON.stringify(args.imageIds) === '["terms"]') &&
    Object.keys(args).every((k) => ['query', 'imageIds', 'limit'].includes(k))
  );
}
export function fields(entry) {
  const extract = (key) => {
    const all = entry.excerpt.split('\n').filter((x) => x.startsWith(key + ': '));
    if (all.length !== 1) throw Error('Bad card field: ' + key);
    return all[0].slice(key.length + 2);
  };
  return {
    source: extract('Source'),
    english: extract('English'),
    signals: extract('Signals').split('|'),
  };
}
