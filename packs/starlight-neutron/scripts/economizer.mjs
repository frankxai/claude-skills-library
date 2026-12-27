#!/usr/bin/env node
// economizer.mjs: install microsoft/TokenEconomizer (MIT) at a reviewed commit, with safe settings.
//   node economizer.mjs install --repo <dir> [--apply]     pilot: enable it in one repository
//   node economizer.mjs install --everywhere [--apply]     enable it for every repository
//   node economizer.mjs uninstall --repo <dir> | --everywhere [--apply]
//   node economizer.mjs status
// Dry run unless --apply. Claude Code only. Learned data in ~/.tokeneconomizer is never deleted.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findOnPath } from './neutron.mjs';

export const UPSTREAM = 'https://github.com/microsoft/TokenEconomizer.git';
export const PIN = '7cdeb264383e9600445b1d86a6d5a4304a540ead';
const PLUGIN = 'tokeneconomizer@tokeneconomizer';

// Upstream defaults turn the loop guard and tool pruning on. See README "Repository memory".
export const SAFE_SETTINGS = {
  loopguard: 'off', // upstream issue 437: successful MCP calls counted as failures, judge retried without limit
  toolprune: 'propose', // "auto" writes deny rules into the repository's agent settings
  microskills: 'envfacts', // learns from repeated failures only, no model calls
  feedback: 'off',
};

export function paths(env = process.env, home = homedir()) {
  const state = resolve(env.TOKENECONOMIZER_HOME || join(home, '.tokeneconomizer'));
  const vendor = join(home, '.claude', 'neutron', 'vendor');
  return { state, config: join(state, 'config.json'), source: join(vendor, 'TokenEconomizer'), bundle: join(vendor, 'te-bundle') };
}

// A settings file that exists but cannot be parsed must stop the run: rewriting it would drop what it held.
export function readSettings(file) {
  if (!existsSync(file)) return {};
  const value = JSON.parse(readFileSync(file, 'utf8'));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${file} is not a JSON object`);
  return value;
}

export function drift(config) {
  return Object.entries(SAFE_SETTINGS)
    .filter(([key, want]) => config[key] !== want)
    .map(([key, want]) => ({ key, want, have: config[key] ?? '(upstream default)' }));
}

export function writeSafeSettings(file, stamp = Date.now()) {
  const current = readSettings(file);
  if (drift(current).length === 0) return false;
  mkdirSync(dirname(file), { recursive: true });
  if (existsSync(file)) copyFileSync(file, `${file}.${stamp}.bak`);
  const next = `${file}.tmp`;
  writeFileSync(next, `${JSON.stringify({ ...current, ...SAFE_SETTINGS }, null, 2)}\n`);
  renameSync(next, file);
  return true;
}

// Environment variables outrank the config file upstream, so a stray one silently undoes the safe settings.
export function envOverrides(env = process.env) {
  const names = ['TE_LOOPGUARD', 'TE_SPIRAL', 'TE_TOOLPRUNE', 'TE_UNTOOL', 'TE_MICROSKILLS', 'TE_INJECT', 'TE_FEEDBACK'];
  return names.filter((name) => env[name]);
}

// npm and uv install .cmd/.bat shims on Windows, which spawnSync cannot run directly. Each argument is
// quoted for cmd.exe (the way probeShim in neutron.mjs handles --version), so paths keep their spaces.
export function quoteWindowsArg(value) {
  const text = String(value);
  return text === '' || /[\s"&|<>^()]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function commandFor(cmd, args, { platform = process.platform, comspec = process.env.ComSpec || 'cmd.exe' } = {}) {
  if (platform !== 'win32' || !/\.(cmd|bat)$/i.test(cmd)) return { file: cmd, args, options: { shell: false } };
  const line = [cmd, ...args].map(quoteWindowsArg).join(' ');
  return {
    file: comspec,
    args: ['/d', '/s', '/c', `"${line}"`],
    options: { shell: false, windowsVerbatimArguments: true },
  };
}

export function run(argv, cwd) {
  const [name, ...args] = argv;
  const cmd = findOnPath(name);
  if (!cmd) throw new Error(`${name} is not on PATH`);
  const call = commandFor(cmd, args);
  const res = spawnSync(call.file, call.args, { cwd, encoding: 'utf8', ...call.options });
  if (res.error) throw new Error(`${name}: ${res.error.code || res.error.message}`);
  if (res.status !== 0) throw new Error(`${argv.join(' ')} exited ${res.status}: ${(res.stderr || res.stdout).trim()}`);
  return res.stdout.trim();
}

// The checkout must be exactly the reviewed commit: Claude Code runs the plugin from this folder.
export function ensureSource(dir, exec = run) {
  if (!existsSync(join(dir, '.git'))) {
    mkdirSync(dirname(dir), { recursive: true });
    exec(['git', 'clone', '--no-checkout', UPSTREAM, dir]);
    exec(['git', '-C', dir, 'checkout', '--detach', PIN]);
  }
  checkSource(dir, exec);
}

export function checkSource(dir, exec = run) {
  const head = exec(['git', '-C', dir, 'rev-parse', 'HEAD']);
  if (head !== PIN) throw new Error(`${dir} is at ${head}, not the reviewed ${PIN}`);
  if (exec(['git', '-C', dir, 'status', '--porcelain'])) throw new Error(`${dir} has local changes`);
}

// Upstream runs a Python hook on every prompt and tool call, about 160 ms each in our review run, for a
// loop guard that is off here. Repository facts only need the two session hooks.
export const KEPT_HOOKS = ['SessionStart', 'SessionEnd'];

export function trimHooks(file) {
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  const missing = KEPT_HOOKS.filter((event) => !manifest.hooks?.[event]);
  if (missing.length) throw new Error(`${file} has no ${missing.join(', ')} hook`);
  manifest.hooks = Object.fromEntries(KEPT_HOOKS.map((event) => [event, manifest.hooks[event]]));
  writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
}

// Each command's description is otherwise loaded into every session, about 250 tokens: more than the facts
// the plugin may inject. They stay available when the person types them.
export function userOnlyCommands(dir) {
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.md'))) {
    const file = join(dir, name);
    const text = readFileSync(file, 'utf8');
    if (!/^---\r?\n/.test(text)) throw new Error(`${file} has no frontmatter`);
    if (!/^disable-model-invocation:/m.test(text)) writeFileSync(file, text.replace(/^---\r?\n/, '---\ndisable-model-invocation: true\n'));
  }
}

// A self-contained copy: nothing that later happens to the checkout changes the code that runs.
export function buildBundle({ source, bundle }, exec = run) {
  exec(['python', '-I', join(source, 'scripts', 'build_plugin.py'), '--out', bundle]);
  trimHooks(join(bundle, 'tokeneconomizer', 'hooks', 'hooks.json'));
  userOnlyCommands(join(bundle, 'tokeneconomizer', 'slash-commands'));
}

export function parseArgs(argv) {
  const [command, ...rest] = argv;
  const options = { command, apply: false, everywhere: false, repo: null };
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === '--apply') options.apply = true;
    else if (rest[i] === '--everywhere') options.everywhere = true;
    else if (rest[i] === '--repo' && rest[i + 1]) options.repo = resolve(rest[(i += 1)]);
    else return null;
  }
  if (!['install', 'uninstall', 'status'].includes(command)) return null;
  // Exactly one target, so a forgotten --repo can never mean "everywhere".
  if (command !== 'status' && Boolean(options.repo) === options.everywhere) return null;
  return options;
}

export function pluginSteps({ command, everywhere }, source) {
  const scope = everywhere ? 'user' : 'local';
  if (command === 'uninstall') {
    const steps = [['claude', 'plugin', 'uninstall', PLUGIN, '--scope', scope]];
    // The marketplace entry is shared by every repository, so only a full removal drops it.
    if (everywhere) steps.push(['claude', 'plugin', 'marketplace', 'remove', 'tokeneconomizer']);
    return steps;
  }
  // With --marketplace the CLI takes the bare plugin name and registers the marketplace itself.
  return [['claude', 'plugin', 'install', 'tokeneconomizer', '--scope', scope, '--marketplace', source]];
}

export function main(argv, { env = process.env, home = homedir(), exec = run, log = console.log } = {}) {
  const options = parseArgs(argv);
  if (!options) {
    log('usage: economizer.mjs install|uninstall (--repo <dir> | --everywhere) [--apply] | status');
    return 2;
  }
  const where = paths(env, home);
  const overrides = envOverrides(env);

  if (options.command === 'status') {
    let source = 'not downloaded';
    if (existsSync(join(where.source, '.git'))) {
      try {
        checkSource(where.source, exec);
        source = `reviewed commit ${PIN.slice(0, 7)}`;
      } catch (error) {
        source = error.message;
      }
    }
    const off = drift(readSettings(where.config));
    log(`source:   ${source}`);
    log(`settings: ${off.length ? off.map((d) => `${d.key}=${d.have} (safe: ${d.want})`).join(', ') : 'safe'}`);
    if (overrides.length) log(`warning:  ${overrides.join(', ')} set in the environment overrides the settings file`);
    return off.length || overrides.length ? 1 : 0;
  }

  if (options.repo && !existsSync(join(options.repo, '.git'))) {
    log(`not a git repository: ${options.repo}`);
    return 2;
  }
  if (options.command === 'install' && overrides.length) {
    log(`refused: unset ${overrides.join(', ')} first, it overrides the safe settings`);
    return 2;
  }
  const steps = pluginSteps(options, where.bundle);
  if (!options.apply) {
    if (options.command === 'install') {
      log(`would download ${UPSTREAM} at ${PIN.slice(0, 7)} to ${where.source}`);
      log(`would build a copy with only the ${KEPT_HOOKS.join(' and ')} hooks in ${where.bundle}`);
      log(`would set ${JSON.stringify(SAFE_SETTINGS)} in ${where.config}`);
    }
    for (const step of steps) log(`would run ${step.join(' ')}${options.repo ? ` (in ${options.repo})` : ''}`);
    log('dry run, nothing written. Re-run with --apply.');
    return 0;
  }
  if (options.command === 'install') {
    ensureSource(where.source, exec);
    buildBundle(where, exec);
    // Settings first: the plugin must never run a session on upstream defaults.
    writeSafeSettings(where.config);
  }
  for (const step of steps) exec(step, options.repo ?? home);
  if (options.command === 'install') {
    log('installed. Start a new session, then run /tokeneconomizer:status.');
    log('note: Grok Build also loads Claude Code plugins, so it may run this one too.');
  } else {
    log(`removed. Learned data stays in ${where.state}.`);
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
