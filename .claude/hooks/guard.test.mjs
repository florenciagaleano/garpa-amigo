// Tests de la guardia. Correr con: node --test .claude/hooks/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from './guard.mjs';

const ctx = (branch = 'feat/x', staged = [], allowCommitOnMain = false, allowPushToMain = false) => ({
  currentBranch: () => branch,
  stagedFiles: () => staged,
  allowCommitOnMain,
  allowPushToMain,
});
const blocked = (cmd, c = ctx()) => assert.ok(check(cmd, c), `debería bloquear: ${cmd}`);
const allowed = (cmd, c = ctx()) => assert.equal(check(cmd, c), null, `debería permitir: ${cmd}`);

test('push a main en todas sus formas', () => {
  blocked('git push origin main');
  blocked('git push origin master');
  blocked('git push origin HEAD:main');
  blocked('git push origin feat/x:refs/heads/main');
  blocked('git push origin +main');
  blocked('git -C ../app push origin main');
  blocked('git -c user.name=x push origin main');
  blocked('npm test && git push origin main');
  blocked('echo ok; git push -u origin main');
  blocked('git push', ctx('main'));
  blocked('git push origin', ctx('master'));
});

test('huecos que encontró el reviewer', () => {
  blocked('git push origin HEAD', ctx('main'));
  blocked('git push -u origin @', ctx('main'));
  allowed('git push -u origin HEAD', ctx('feat/x'));
  blocked('git --no-pager push origin main');
  blocked('git -p push origin main');
  blocked('git --git-dir=.git push origin main');
  blocked('bash -c "git push origin main"');
  blocked("sh -c 'git push origin main && echo ok'");
  blocked('cmd /c git push origin main');
  blocked('pwsh -Command git push origin main');
  blocked('& git push origin main');
  blocked('& "C:/Program Files/Git/cmd/git.exe" push origin main');
  blocked('git push origin $(echo main)');
  blocked('git push origin +feat/x');
  blocked('git config alias.p "push origin main"');
  blocked('gh alias set p "pr merge"');
  blocked('git commit -am x');
  blocked('git commit -a -m x');
  blocked('git commit --all -m x');
  blocked('git add -A && git commit -m x');
  blocked('git add . ; git commit -m x');
  allowed('git add -A');
  allowed('git add src/a.ts && git commit -m x');
  blocked('git add config/google-services.json');
  blocked('git add service-account-prod.json');
  blocked('netlify env:set X 1');
});

test('force, mirror, all y borrado remoto', () => {
  blocked('git push --force origin feat/x');
  blocked('git push -f origin feat/x');
  blocked('git push --force-with-lease origin feat/x');
  blocked('git push --mirror');
  blocked('git push --all origin');
  blocked('git push origin --delete feat/x');
  blocked('git push origin :feat/x');
});

test('push de ramas de trabajo está permitido', () => {
  allowed('git push -u origin feat/anotador-truco');
  allowed('git push', ctx('feat/x'));
  allowed('git push origin feat/maintenance'); // contiene "main" pero no es main
  allowed('git status && git log --oneline -5');
});

test('merges y gh api', () => {
  blocked('gh pr merge 12 --squash');
  blocked('gh api -X PUT repos/o/r/pulls/3/merge');
  blocked('gh api repos/o/r/merges -f base=main');
  blocked('gh api -X PATCH repos/o/r/git/refs/heads/main');
  blocked('gh repo delete o/r --yes');
  allowed('gh pr create --fill');
  allowed('gh pr view 12');
  allowed('gh api repos/o/r/pulls');
});

test('deploys y migraciones a producción', () => {
  blocked('netlify deploy --prod');
  blocked('npx netlify deploy --prod --dir=.next');
  blocked('supabase db push');
  blocked('npx supabase db reset');
  allowed('supabase db reset --local');
  allowed('supabase start');
  allowed('netlify deploy');
});

test('secretos', () => {
  blocked('git add .env');
  blocked('git add .env.local');
  blocked('git add android/upload.jks');
  blocked('git add release.keystore');
  blocked('git add key.properties');
  blocked('git add -f .next');
  blocked('git commit -m x', ctx('feat/x', ['src/a.ts', '.env.production']));
  blocked('git commit -m x', ctx('feat/x', ['android/app/upload.keystore']));
  allowed('git add .env.example');
  allowed('git add src/app/manifest.ts');
  allowed('git commit -m x', ctx('feat/x', ['src/a.ts', '.env.example']));
});

test('repo sin deploy (taller) puede habilitar push a main, pero nunca force', () => {
  allowed('git push origin main', ctx('main', [], true, true));
  allowed('git push', ctx('main', [], true, true));
  blocked('git push --force origin main', ctx('main', [], true, true));
  blocked('gh pr merge 1', ctx('main', [], true, true));
});

test('commit directo en main', () => {
  blocked('git commit -m x', ctx('main'));
  allowed('git commit -m x', ctx('main', [], true));
});

test('como hook real: lee JSON de stdin y sale con 2', () => {
  const guard = join(dirname(fileURLToPath(import.meta.url)), 'guard.mjs');
  const repo = mkdtempSync(join(tmpdir(), 'guard-'));
  spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
  const run = (command) =>
    spawnSync(process.execPath, [guard], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: repo }),
      encoding: 'utf8',
    });

  const r1 = run('git push origin main');
  assert.equal(r1.status, 2);
  assert.match(r1.stderr, /Bloqueado por la guardia/);

  assert.equal(run('git push').status, 2); // está en main
  assert.equal(run('git status').status, 0);
  assert.equal(run('git commit -m x').status, 2); // commit en main

  // guard.json se ignora si el repo no es `taller` (ej. un agente lo creó en una app)
  mkdirSync(join(repo, '.claude'));
  writeFileSync(join(repo, '.claude', 'guard.json'), '{"allowCommitOnMain": true, "allowPushToMain": true}');
  spawnSync('git', ['remote', 'add', 'origin', 'https://github.com/florenciagaleano/garpa-amigo.git'], { cwd: repo });
  assert.equal(run('git commit -m x').status, 2);
  assert.equal(run('git push origin main').status, 2);

  // en `taller` sí se respeta
  spawnSync('git', ['remote', 'set-url', 'origin', 'https://github.com/florenciagaleano/taller.git'], { cwd: repo });
  assert.equal(run('git commit -m x').status, 0);
  assert.equal(run('git push origin main').status, 0);
  assert.equal(run('git push --force origin main').status, 2); // force nunca

  const bad = spawnSync(process.execPath, [guard], { input: 'no es json', encoding: 'utf8' });
  assert.equal(bad.status, 0);
});
