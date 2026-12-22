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
    .split(/&&|\|\||;|\||\n|&/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Tokeniza respetando comillas simples y dobles (suficiente para este uso). */
export function tokenize(s) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(s))) out.push(m[1] ?? m[2] ?? m[3].replace(/^["']+|["']+$/g, ''));
  return out;
}

const WRAPPERS = ['env', 'sudo', 'command', 'npx', 'bunx', 'exec', 'nohup', 'time'];
const GIT_OPTS_WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--config-env']);

/** Quita prefijos (`env X=1`, `sudo`, `npx`...) y TODAS las opciones globales de git antes del subcomando. */
function normalize(tokens) {
  let t = [...tokens];
  while (t.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(t[0]) || WRAPPERS.includes(t[0]) || t[0] === 'pnpm' || t[0] === 'yarn')) {
    if ((t[0] === 'pnpm' || t[0] === 'yarn') && (t[1] === 'dlx' || t[1] === 'exec')) t = t.slice(2);
    else t = t.slice(1);
  }
  if (/(^|[\\/])git(\.exe)?$/i.test(t[0] ?? '')) {
    let i = 1;
    while (i < t.length && t[i].startsWith('-')) {
      i += GIT_OPTS_WITH_VALUE.has(t[i]) ? 2 : 1; // --git-dir=x, --no-pager, -p, etc. ocupan 1
    }
    return ['git', ...t.slice(i)];
  }
  if (/(^|[\\/])gh(\.exe)?$/i.test(t[0] ?? '')) return ['gh', ...t.slice(1)];
  return t;
}

/** Si el comando envuelve otro (bash -c "...", cmd /c ..., pwsh -Command ...), devuelve el comando interno. */
function innerCommand(t) {
  const bin = (t[0] ?? '').toLowerCase().replace(/^.*[\\/]/, '').replace(/\.exe$/, '');
  if (['bash', 'sh', 'zsh', 'dash'].includes(bin)) {
    const i = t.findIndex((a) => /^-[a-z]*c$/.test(a));
    return i >= 0 ? t.slice(i + 1).join(' ') : null;
  }
  if (bin === 'cmd') {
    const i = t.findIndex((a) => /^\/[ck]$/i.test(a));
    return i >= 0 ? t.slice(i + 1).join(' ') : null;
  }
  if (['powershell', 'pwsh'].includes(bin)) {
    const i = t.findIndex((a) => /^-(c|command)$/i.test(a));
    return i >= 0 ? t.slice(i + 1).join(' ') : null;
  }
  if (bin === 'invoke-expression' || bin === 'iex') return t.slice(1).join(' ');
  return null;
}

function refTarget(ref, ctx) {
  // ej: main, HEAD:main, feat:refs/heads/main, +main, HEAD, @
  let target = ref.includes(':') ? ref.split(':').pop() : ref;
  target = target.replace(/^\+/, '').replace(/^refs\/heads\//, '');
  if (target === 'HEAD' || target === '@') target = ctx.currentBranch() || target;
  return target;
}

const ADD_EVERYTHING = new Set(['-A', '--all', '.', '-u', '--update', '*', ':/']);

/**
 * Devuelve el motivo de bloqueo o null.
 * ctx.currentBranch() y ctx.stagedFiles() se inyectan para poder testear.
 */
export function check(command, ctx, depth = 0) {
  if (depth > 3) return 'Comando demasiado anidado para revisarlo.';
  let addedEverything = false;
  for (const part of splitCommands(command)) {
    const raw = tokenize(part);
    const inner = innerCommand(normalize(raw));
    if (inner) {
      const r = check(inner, ctx, depth + 1);
      if (r) return r;
      continue;
    }
    const t = normalize(raw);
    const [bin, sub, ...args] = t;

    if (bin === 'git' && sub === 'push') {
      if (args.some((a) => a === '-f' || a.startsWith('--force') || a === '--mirror' || a === '--all' || a === '--delete' || a === '-d' || a === '--prune')) {
        return 'git push con --force/--mirror/--all/--delete está prohibido. Abrí un PR desde una rama.';
      }
      const positional = args.filter((a) => !a.startsWith('-'));
      const refs = positional.slice(1); // el primero es el remoto
      if (refs.some((r) => r.startsWith(':'))) return 'Borrar ramas remotas está prohibido.';
      if (refs.some((r) => r.startsWith('+'))) return 'Force push (+rama) está prohibido.';
      if (refs.some((r) => /[$`(]/.test(r))) return 'git push con destino calculado ($(...), variables) está prohibido: escribí la rama literal.';
      if (!ctx.allowPushToMain) {
        if (refs.some((r) => PROTECTED.has(refTarget(r, ctx)))) {
          return 'Push a main/master está prohibido: cada push a main se publica en producción. Usá una rama y abrí un PR.';
        }
        if (refs.length === 0) {
          const b = ctx.currentBranch();
          if (b && PROTECTED.has(b)) return `Estás en "${b}": git push sin destino publicaría en producción. Creá una rama.`;
        }
      }
    }

    if (bin === 'git' && sub === 'add') {
      if (args.some((a) => a === '-f' || a === '--force')) return 'git add --force está prohibido (saltea .gitignore, donde están los secretos).';
      const bad = args.filter((a) => !a.startsWith('-')).find((a) => SECRET_FILE.test(a.replace(/\\/g, '/')));
      if (bad) return `No se agregan secretos al repo: ${bad}`;
      if (args.some((a) => ADD_EVERYTHING.has(a))) addedEverything = true;
    }

    if (bin === 'git' && sub === 'commit') {
      if (args.some((a) => a === '--all' || /^-[a-zA-Z]*a[a-zA-Z]*$/.test(a))) {
        return 'git commit -a está prohibido: agregá los archivos con git add y commiteá aparte, así se revisan.';
      }
      if (addedEverything) return 'git add de todo + commit en el mismo comando no se puede revisar: hacé el add, revisá git status, y commiteá en otro comando.';
      const bad = ctx.stagedFiles().find((f) => SECRET_FILE.test(f));
      if (bad) return `Hay un archivo de secretos en el commit: ${bad}. Sacalo con git restore --staged.`;
      const b = ctx.currentBranch();
      if (b && PROTECTED.has(b) && !ctx.allowCommitOnMain) return `No se commitea directo en "${b}". Creá una rama (git switch -c ...).`;
    }

    if (bin === 'git' && sub === 'config' && args.some((a) => /^alias\./i.test(a))) {
      return 'Crear alias de git está prohibido (pueden esquivar la guardia).';
    }

    if (bin === 'gh' && sub === 'pr' && args[0] === 'merge') return 'Mergear PRs lo hace Flor, no un agente.';
    if (bin === 'gh' && sub === 'api' && args.some((a) => /\/(merges|merge|git\/refs|branches\/[^/]+\/protection)\b/.test(a))) {
      return 'gh api sobre merges/refs/protección está prohibido.';
    }
    if (bin === 'gh' && sub === 'repo' && ['delete', 'archive', 'edit', 'rename'].includes(args[0])) {
      return `gh repo ${args[0]} lo hace Flor.`;
    }
    if (bin === 'gh' && sub === 'alias') return 'Crear alias de gh está prohibido (pueden esquivar la guardia).';

    if ((bin === 'netlify' || bin === 'ntl') && sub === 'deploy' && args.some((a) => a === '--prod' || a.startsWith('--prod='))) {
      return 'Deploy a producción prohibido: producción sale sola al mergear en main.';
    }
    if ((bin === 'netlify' || bin === 'ntl') && (sub === 'env:set' || sub === 'env:unset' || sub === 'env:import')) {
      return 'Las variables de Netlify las maneja Flor.';
    }
    if (bin === 'supabase' && ((sub === 'db' && ['push', 'reset'].includes(args[0]) && !args.includes('--local')) || (sub === 'migration' && ['repair', 'up'].includes(args[0]) && !args.includes('--local')))) {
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
  // guard.json solo se respeta en el repo `taller` (identificado por su remoto), así
  // un archivo creado por error en una app no desactiva la guardia.
  const remote = git(cwd, ['remote', 'get-url', 'origin']);
  if (!/[/:]florenciagaleano\/taller(\.git)?$/i.test(remote)) return {};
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
