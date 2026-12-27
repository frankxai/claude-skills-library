#!/usr/bin/env node
// economizer.mjs: install microsoft/TokenEconomizer (MIT) at a reviewed commit, with safe settings.
//   node economizer.mjs install --repo <dir> [--apply]     pilot: enable it in one repository
//   node economizer.mjs install --everywhere [--apply]     enable it for every repository
//   node economizer.mjs uninstall --repo <dir> | --everywhere [--apply]
//   node economizer.mjs status                             settings, source, and a timed run of the hook
// Dry run unless --apply. Claude Code only. Learned data in ~/.tokeneconomizer is never deleted.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findOnPath } from './neutron.mjs';

export const UPSTREAM = 'https://github.com/microsoft/TokenEconomizer.git';
export const PIN = '7cdeb264383e9600445b1d86a6d5a4304a540ead';
const PLUGIN = 'tokeneconomizer@tokeneconomizer';
const HOOK_SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'economizer_hook.py');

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
  const next = `${file}.${process.pid}.tmp`;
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
  const cmd = isAbsolute(name) ? name : findOnPath(name);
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

// Upstream runs a hook on every prompt and tool call, for a loop guard that is off here, and learns from a session in
// a process detached at SessionEnd. Claude Code gives a plugin's SessionEnd hook 1.5 seconds and a longer `timeout`
// in the plugin does not raise that. So this bundle has SessionStart hooks only: one adds the facts already learned,
// one learns from earlier sessions in the background. `args` makes Claude Code start Python itself, with no shell.
export function hookManifest(python) {
  const settings = Object.entries(SAFE_SETTINGS).map(([key, value]) => `${key}=${value}`);
  const hook = (mode, extra) => ({
    type: 'command',
    command: python,
    args: ['-I', '-X', 'utf8', '${CLAUDE_PLUGIN_ROOT}/scripts/economizer_hook.py', mode, ...settings],
    ...extra,
  });
  return {
    hooks: {
      SessionStart: [
        { hooks: [hook('inject', { timeout: 15 })] },
        { matcher: 'startup', hooks: [hook('learn', { async: true })] },
      ],
    },
  };
}

// The full path goes into the hook, so a session never depends on PATH. The Microsoft Store alias starts a Windows
// service on every run (upstream issue 144), so it is refused.
export function resolvePython(exec = run) {
  for (const name of ['python', 'python3']) {
    let found = '';
    try {
      found = exec([name, '-I', '-c', 'import sys; print(sys.executable if sys.version_info >= (3, 10) else "")']);
    } catch {
      continue;
    }
    if (isAbsolute(found) && !/WindowsApps/i.test(found)) return found;
  }
  throw new Error('no Python 3.10 or later on PATH (the Microsoft Store version does not count)');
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
  const python = resolvePython(exec);
  // -B: no bytecode in the checkout, which has to stay clean for checkSource.
  exec([python, '-I', '-B', join(source, 'scripts', 'build_plugin.py'), '--out', bundle]);
  const plugin = join(bundle, 'tokeneconomizer');
  writeFileSync(join(plugin, 'hooks', 'hooks.json'), `${JSON.stringify(hookManifest(python), null, 2)}\n`);
  copyFileSync(HOOK_SCRIPT, join(plugin, 'scripts', 'economizer_hook.py'));
  userOnlyCommands(join(plugin, 'slash-commands'));
  // Compiled ahead, so the first session does not pay for it.
  exec([python, '-I', '-m', 'compileall', '-q', join(plugin, 'lib')]);
}

// The per-session budget status checks the start hook against, in milliseconds.
export const HOOK_LIMIT_MS = 15000;

// Whether any measured run is over budget. A separate decision so it is testable without real sleeps.
export function overLimit(times, limit = HOOK_LIMIT_MS) {
  return times.some((ms) => ms > limit);
}

// Runs the bundle's start hook three times in an empty folder with throwaway state, exactly as hooks.json has it.
export function timeHook(bundle, limit = HOOK_LIMIT_MS) {
  const plugin = join(bundle, 'tokeneconomizer');
  const { command, args } = JSON.parse(readFileSync(join(plugin, 'hooks', 'hooks.json'), 'utf8')).hooks.SessionStart[0].hooks[0];
  const scratch = mkdtempSync(join(tmpdir(), 'economizer-'));
  try {
    const input = JSON.stringify({ session_id: 'neutron-status', hook_event_name: 'SessionStart', source: 'startup', cwd: scratch });
    const env = { ...process.env, TOKENECONOMIZER_HOME: join(scratch, 'state') };
    const times = [1, 2, 3].map(() => {
      const start = performance.now();
      const res = spawnSync(command, args.map((a) => a.replace('${CLAUDE_PLUGIN_ROOT}', plugin)), { cwd: scratch, env, input, encoding: 'utf8', timeout: limit });
      // A stalled hook must not hang status: spawnSync kills it at the limit and reports ETIMEDOUT.
      if (res.error?.code === 'ETIMEDOUT') throw new Error(`hook did not finish within ${limit} ms`);
      if (res.error || res.status !== 0) throw new Error(`hook failed: ${res.error?.message ?? res.stderr.trim()}`);
      return Math.round(performance.now() - start);
    });
    if (!existsSync(join(scratch, 'state', 'repos'))) throw new Error('hook ran but recorded no session');
    return times;
  } finally {
    rmSync(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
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
    let hookOk = true;
    if (existsSync(where.bundle)) {
      try {
        const times = timeHook(where.bundle);
        const slow = overLimit(times);
        log(`hook:     ${times.join(', ')} ms per session start (limit ${HOOK_LIMIT_MS})${slow ? ' - over limit' : ''}`);
        if (slow) hookOk = false;
      } catch (error) {
        hookOk = false;
        log(`hook:     ${error.message}`);
      }
    }
    return off.length || overrides.length || !hookOk ? 1 : 0;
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
      log(`would build a copy with only SessionStart hooks in ${where.bundle}`);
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
  } else {
    log(`removed. Learned data stays in ${where.state}.`);
  }
  return 0;
}

// Node resolves links in import.meta.url but not in argv, so a linked path has to be resolved before comparing.
if (existsSync(process.argv[1] ?? '') && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
