import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve, join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
const cwd = dirname(fileURLToPath(import.meta.url));
const [dest, cs, ks, ps, ss, gguf, flag] = process.argv.slice(2);
if (flag && (flag !== '--route' || ks === '--paired'))
  throw Error('Use --route only with a Knolo checkout');
if (!gguf)
  throw Error(
    'Usage: node run.mjs <new output> <CutNote root> <Knolo root or --paired> <Two Readings root> <SparkACEHarness root> <existing model file>',
  );
const inputs = [dest, cs, ks, ps, ss, gguf].map((x) => resolve(x));
mkdirSync(inputs[0]);
const root = mkdtempSync(join(dirname(inputs[0]), '.spark-private-'));
const env = {
  PI_OFFLINE: '1',
  PI_SKIP_VERSION_CHECK: '1',
  PI_TELEMETRY: '0',
  SPARK_HOME: inputs[4],
  SPARK_MODEL: inputs[5],
  SPARK_STATE: join(root, 'model-state'),
};
for (const k of [
  'PATH',
  'SystemRoot',
  'WINDIR',
  'ComSpec',
  'PATHEXT',
  'ProgramFiles',
  'ProgramData',
  'PROCESSOR_ARCHITECTURE',
])
  if (process.env[k]) env[k] = process.env[k];
for (const k of [
  'HOME',
  'USERPROFILE',
  'APPDATA',
  'LOCALAPPDATA',
  'XDG_CONFIG_HOME',
  'XDG_DATA_HOME',
  'XDG_CACHE_HOME',
  'TMP',
  'TEMP',
  'TMPDIR',
  'SPARKACEHARNESS_HOME',
  'PI_CODING_AGENT_DIR',
])
  env[k] = root;
const paired = ks === '--paired';
const script = paired ? 'paired.mjs' : 'measure.mjs';
const args = paired
  ? [inputs[0], inputs[1], inputs[3]]
  : [inputs[0], inputs[1], inputs[2], join(inputs[3], 'evidence')];
if (flag) args.push(flag);
try {
  const res = spawnSync(process.execPath, [resolve(cwd, script), ...args], {
    env,
    cwd: root,
    stdio: 'inherit',
    windowsHide: true,
    timeout: 3000000,
  });
  if (res.error) throw res.error;
  process.exitCode = res.status ?? 1;
} finally {
  if (dirname(root) === dirname(inputs[0]) && /^\.spark-private-[a-z0-9]{6}$/i.test(basename(root))) {
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }
}
