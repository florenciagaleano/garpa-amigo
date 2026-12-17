#!/usr/bin/env node
// Guardia de Claude Code (hook PreToolUse sobre Bash).
// Bloquea lo que puede romper producción o filtrar secretos:
//   - push a main/master, force push, borrar ramas remotas, --mirror/--all
//   - push sin destino estando parado en main/master
//   - mergear PRs (gh pr merge) y escribir refs/merges vía gh api
//   - deploys/migraciones a producción (netlify deploy --prod, supabase db push)
//   - agregar o commitear archivos de secretos (.env, keystores, claves)
// Sale con código 2 para bloquear (Claude Code muestra el motivo al agente).
// Fuente canónica: repo `taller`. Copiar sin cambios a cada app (ver /sync-guardia).

import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const PROTECTED = new Set(['main', 'master']);
const SECRET_FILE = /(^|\/)(\.env(\.(?!example$)[^/]*)?|[^/]*\.(jks|keystore|p12|pem|key)|key\.properties|google-services\.json|service-account[^/]*\.json)$/i;

/** Parte un comando compuesto en comandos simples. */
export function splitCommands(cmd) {
  return cmd
    .split(/&&|\|\||;|\||\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Tokeniza respetando comillas simples y dobles (suficiente para este uso). */
export function tokenize(s) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(s))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

/** Quita prefijos como `env X=1`, `sudo`, `npx`, y opciones globales de git (-C, -c). */
function normalize(tokens) {
  let t = [...tokens];
  while (t.length && (/^[A-Z_][A-Z0-9_]*=/.test(t[0]) || ['env', 'sudo', 'command', 'npx', 'pnpm', 'yarn', 'bunx'].includes(t[0]))) {
    if (t[0] === 'pnpm' || t[0] === 'yarn') { if (t[1] === 'dlx' || t[1] === 'exec') t = t.slice(2); else t = t.slice(1); continue; }
    t = t.slice(1);
  }
  if (t[0] === 'git' || /(^|[\\/])git(\.exe)?$/.test(t[0] ?? '')) {
    const rest = [];
    let i = 1;
    while (i < t.length && (t[i] === '-C' || t[i] === '-c' || t[i].startsWith('--git-dir') || t[i].startsWith('--work-tree'))) {
      i += t[i].includes('=') ? 1 : 2;
    }
    rest.push('git', ...t.slice(i));
    return rest;
  }
  return t;
}

function refTargetsProtected(ref) {
  // ej: main, HEAD:main, feat:refs/heads/main, +main
  const target = ref.includes(':') ? ref.split(':').pop() : ref;
  const name = target.replace(/^\+/, '').replace(/^refs\/heads\//, '');
  return PROTECTED.has(name);
}

/**
 * Devuelve el motivo de bloqueo o null.
 * ctx.currentBranch() y ctx.stagedFiles() se inyectan para poder testear.
 */
export function check(command, ctx) {
  for (const part of splitCommands(command)) {
    const t = normalize(tokenize(part));
    const [bin, sub, ...args] = t;

    if (bin === 'git' && sub === 'push') {
      if (args.some((a) => a === '-f' || a.startsWith('--force') || a === '--mirror' || a === '--all' || a === '--delete' || a === '-d')) {
        return 'git push con --force/--mirror/--all/--delete está prohibido. Abrí un PR desde una rama.';
      }
      const positional = args.filter((a) => !a.startsWith('-'));
      const refs = positional.slice(1); // el primero es el remoto
      if (refs.some((r) => r.startsWith(':'))) return 'Borrar ramas remotas está prohibido.';
      if (refs.some(refTargetsProtected) && !ctx.allowPushToMain) return 'Push a main/master está prohibido: cada push a main se publica en producción. Usá una rama y abrí un PR.';
      if (refs.length === 0) {
        const b = ctx.currentBranch();
        if (b && PROTECTED.has(b) && !ctx.allowPushToMain) return `Estás en "${b}": git push sin destino publicaría en producción. Creá una rama.`;
      }
    }

    if (bin === 'git' && sub === 'add' && args.some((a) => a === '-f' || a === '--force')) {
      return 'git add --force está prohibido (saltea .gitignore, donde están los secretos).';
    }
    if (bin === 'git' && sub === 'add') {
      const bad = args.filter((a) => !a.startsWith('-')).find((a) => SECRET_FILE.test(a.replace(/\\/g, '/')));
      if (bad) return `No se agregan secretos al repo: ${bad}`;
    }
    if (bin === 'git' && sub === 'commit') {
      const bad = ctx.stagedFiles().find((f) => SECRET_FILE.test(f));
      if (bad) return `Hay un archivo de secretos en el commit: ${bad}. Sacalo con git restore --staged.`;
      const b = ctx.currentBranch();
      if (b && PROTECTED.has(b) && !ctx.allowCommitOnMain) return `No se commitea directo en "${b}". Creá una rama (git switch -c ...).`;
    }

    if (bin === 'gh' && sub === 'pr' && args[0] === 'merge') return 'Mergear PRs lo hace Flor, no un agente.';
    if (bin === 'gh' && sub === 'api' && args.some((a) => /\/(merges|merge|git\/refs)\b/.test(a))) {
      return 'gh api sobre merges/refs está prohibido.';
    }
    if (bin === 'gh' && sub === 'repo' && ['delete', 'archive', 'edit'].includes(args[0])) {
      return `gh repo ${args[0]} lo hace Flor.`;
    }

    if ((bin === 'netlify' || bin === 'ntl') && sub === 'deploy' && args.includes('--prod')) {
      return 'Deploy a producción prohibido: producción sale sola al mergear en main.';
    }
    if (bin === 'supabase' && ((sub === 'db' && ['push', 'reset'].includes(args[0]) && !args.includes('--local')) || (sub === 'migration' && args[0] === 'repair'))) {
      return 'Migraciones contra Supabase remoto las aplica Flor. Usá la base local (supabase start).';
    }
  }
  return null;
}

function git(cwd, args) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

function readGuardConfig(cwd) {
  const root = git(cwd, ['rev-parse', '--show-toplevel']) || cwd;
  const file = join(root, '.claude', 'guard.json');
  try {
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  } catch {
    return {};
  }
}

export function realContext(cwd) {
  return {
    currentBranch: () => git(cwd, ['symbolic-ref', '--short', '-q', 'HEAD']),
    stagedFiles: () => git(cwd, ['diff', '--cached', '--name-only']).split('\n').filter(Boolean),
    // Un repo que NO publica nada (solo `taller`) puede permitir commit/push en main
    // con .claude/guard.json → { "allowCommitOnMain": true, "allowPushToMain": true }.
    // Nunca en un repo de app: ahí push a main = producción.
    allowCommitOnMain: readGuardConfig(cwd).allowCommitOnMain === true,
    allowPushToMain: readGuardConfig(cwd).allowPushToMain === true,
  };
}

// Se ejecuta como hook solo si se llama directo (los tests lo importan).
const isMain = process.argv[1] !== undefined && pathToFileURL(resolve(process.argv[1])).href.toLowerCase() === import.meta.url.toLowerCase();
if (isMain) {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  } catch {
    process.exit(0);
  }
  const command = input?.tool_input?.command;
  if (typeof command !== 'string') process.exit(0);
  const reason = check(command, realContext(input.cwd || process.cwd()));
  if (reason) {
    process.stderr.write(`Bloqueado por la guardia: ${reason}\n`);
    process.exit(2);
  }
  process.exit(0);
}
