import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const read = path => JSON.parse(readFileSync(path, 'utf8'));
export const save = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2));
export const reference = '1b62b059045e3466c1852680b70a100b36673218';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const paths = ['src', 'scripts', 'tests', 'examples', 'index.html', 'public', 'vite.config.js', 'package.json', 'package-lock.json'];

// Work inside the ignored tree so both snapshots resolve the installed packages.
// Never switch Git branches, run lifecycle scripts or modify the review build.
export async function snapshots(name, run) {
  const out = resolve('artifacts/audit', name);
  mkdirSync(out, { recursive: true });
  const dir = mkdtempSync(join(out, 'trees-'));
  const info = { reference, node: process.version, head: git('rev-parse', 'HEAD') };
  const report = join(out, 'summary.json');
  save(report, { ...info, passed: false });
  try {
    assert.equal(git('rev-parse', 'v3.6.0^{commit}'), reference);
    function snapshot(label, commit) {
      const root = join(dir, label);
      mkdirSync(root);
      if (commit) {
        const archive = root + '.tar';
        git('archive', '--format=tar', '--output=' + archive, commit, ...paths);
        execFileSync('tar', ['-xf', archive, '-C', root]);
      } else {
        for (const p of paths) cpSync(p, join(root, p), { recursive: true });
      }
      const lock = read(join(root, 'package-lock.json')).packages;
      for (const dep of ['manifold-3d', 'three', 'vite']) {
        const key = 'node_modules/' + dep;
        assert.equal(lock[key].integrity, installed[key].integrity, dep);
        assert.equal(lock[key].version, read(key + '/package.json').version, dep);
      }
      return root;
    }
    const installed = read('package-lock.json').packages;
    const baseline = snapshot('baseline', reference);
    const candidate = snapshot('candidate');
    const data = await run({ baseline, candidate, out, snapshot, ...info });
    save(report, { ...info, ...data, passed: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
