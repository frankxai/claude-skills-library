import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { HOOK_LIMIT_MS, PIN, SAFE_SETTINGS, commandFor, main, overLimit, parseArgs, paths, quoteWindowsArg, resolvePython, timeHook, writeSafeSettings } from '../scripts/economizer.mjs';

function sandbox(t) {
  const home = mkdtempSync(join(tmpdir(), 'economizer-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const repo = join(home, 'repo');
  mkdirSync(join(repo, '.git'), { recursive: true });
  return { home, repo };
}

// Stands in for git and claude: records each call and answers the two questions the checkout check asks.
function fakeExec(calls, { head = PIN, dirty = '', source, home } = {}) {
  return (argv) => {
    calls.push({ argv, settingsWritten: home ? existsSync(paths({}, home).config) : false });
    if (argv[1] === 'clone') mkdirSync(join(source, '.git'), { recursive: true });
    if (argv.includes('-c')) return PYTHON;
    if (argv.some((a) => a.endsWith('build_plugin.py'))) {
      const hooks = join(argv.at(-1), 'tokeneconomizer', 'hooks');
      mkdirSync(hooks, { recursive: true });
      mkdirSync(join(hooks, '..', 'scripts'), { recursive: true });
      const events = ['SessionStart', 'UserPromptSubmit', 'PostToolUse', 'Stop', 'SessionEnd'];
      const commands = join(argv.at(-1), 'tokeneconomizer', 'slash-commands');
      mkdirSync(commands, { recursive: true });
      writeFileSync(join(commands, 'status.md'), '---\ndescription: x\n---\nbody\n');
      writeFileSync(join(hooks, 'hooks.json'), JSON.stringify({ hooks: Object.fromEntries(events.map((e) => [e, []])) }));
    }
    if (argv.includes('rev-parse')) return head;
    if (argv.includes('status')) return dirty;
    return '';
  };
}

const quiet = () => {};
const PYTHON = process.platform === 'win32' ? 'C:\\Python\\python.exe' : '/usr/bin/python3';

test('install needs exactly one target', () => {
  assert.equal(parseArgs(['install']), null);
  assert.equal(parseArgs(['install', '--everywhere', '--repo', '.']), null);
  assert.equal(parseArgs(['install', '--everywhere']).everywhere, true);
});

test('a dry run writes nothing and runs nothing', (t) => {
  const { home, repo } = sandbox(t);
  const calls = [];
  assert.equal(main(['install', '--repo', repo], { env: {}, home, exec: fakeExec(calls), log: quiet }), 0);
  assert.equal(calls.length, 0);
  assert.equal(existsSync(paths({}, home).config), false);
});

test('install writes the safe settings before the plugin is enabled, in one repository only', (t) => {
  const { home, repo } = sandbox(t);
  const calls = [];
  const exec = fakeExec(calls, { source: paths({}, home).source, home });
  assert.equal(main(['install', '--repo', repo, '--apply'], { env: {}, home, exec, log: quiet }), 0);
  const plugin = calls.find((c) => c.argv[0] === 'claude');
  assert.equal(plugin.settingsWritten, true);
  assert.equal(plugin.argv[plugin.argv.indexOf('--scope') + 1], 'local');
  assert.deepEqual(JSON.parse(readFileSync(paths({}, home).config, 'utf8')), SAFE_SETTINGS);
  const bundle = paths({}, home).bundle;
  assert.equal(plugin.argv[plugin.argv.indexOf('--marketplace') + 1], bundle);
  const manifest = JSON.parse(readFileSync(join(bundle, 'tokeneconomizer', 'hooks', 'hooks.json'), 'utf8'));
  // No SessionEnd: Claude Code would cancel it after 1.5 s. Learning must not hold up the session either.
  assert.deepEqual(Object.keys(manifest.hooks), ['SessionStart']);
  const [inject, learn] = manifest.hooks.SessionStart.map((group) => group.hooks[0]);
  assert.equal(inject.async, undefined);
  assert.equal(learn.async, true);
  for (const hook of [inject, learn]) {
    assert.equal(hook.command, PYTHON);
    for (const [key, value] of Object.entries(SAFE_SETTINGS)) assert.ok(hook.args.includes(`${key}=${value}`));
  }
  assert.ok(existsSync(join(bundle, 'tokeneconomizer', 'scripts', 'economizer_hook.py')));
  assert.match(readFileSync(join(bundle, 'tokeneconomizer', 'slash-commands', 'status.md'), 'utf8'), /^---\ndisable-model-invocation: true\n/);
});

test('a checkout at another commit stops the install before anything changes', (t) => {
  const { home, repo } = sandbox(t);
  const calls = [];
  const exec = fakeExec(calls, { source: paths({}, home).source, home, head: 'f'.repeat(40) });
  assert.throws(() => main(['install', '--repo', repo, '--apply'], { env: {}, home, exec, log: quiet }), /not the reviewed/);
  assert.equal(calls.some((c) => c.argv[0] === 'claude'), false);
  assert.equal(existsSync(paths({}, home).config), false);
});

test('an environment variable that would override the settings refuses the install', (t) => {
  const { home, repo } = sandbox(t);
  const calls = [];
  assert.equal(main(['install', '--repo', repo, '--apply'], { env: { TE_LOOPGUARD: 'nudge' }, home, exec: fakeExec(calls), log: quiet }), 2);
  assert.equal(calls.length, 0);
});

test('existing settings are kept and backed up', (t) => {
  const { home } = sandbox(t);
  const file = paths({}, home).config;
  mkdirSync(join(home, '.tokeneconomizer'), { recursive: true });
  writeFileSync(file, JSON.stringify({ toolprune: 'auto', toolprune_evidence: 20 }));
  assert.equal(writeSafeSettings(file, 1), true);
  const now = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(now.toolprune, 'propose');
  assert.equal(now.toolprune_evidence, 20);
  assert.equal(readdirSync(join(home, '.tokeneconomizer')).includes('config.json.1.bak'), true);
  assert.equal(writeSafeSettings(file, 2), false);
});

test('an unreadable settings file is left alone', (t) => {
  const { home } = sandbox(t);
  const file = paths({}, home).config;
  mkdirSync(join(home, '.tokeneconomizer'), { recursive: true });
  writeFileSync(file, '{ broken');
  assert.throws(() => writeSafeSettings(file));
  assert.equal(readFileSync(file, 'utf8'), '{ broken');
});

test('the Microsoft Store Python and an old Python are refused', () => {
  const answers = { python: 'C:\\Users\\x\\AppData\\Local\\Microsoft\\WindowsApps\\python.exe', python3: '' };
  assert.throws(() => resolvePython(([name]) => answers[name]), /no Python 3.10/);
});

// Grok loads Claude Code plugins too. The hook must stop before it imports the plugin, which is absent here.
test('the hook does nothing when Grok starts it', (t) => {
  const python = ['python3', 'python'].find((name) => spawnSync(name, ['-c', '']).status === 0);
  if (!python) return t.skip('no Python');
  const script = fileURLToPath(new URL('../scripts/economizer_hook.py', import.meta.url));
  const res = spawnSync(python, ['-I', script, 'inject'], { env: { ...process.env, GROK_SESSION_ID: 'x' }, input: '{}', encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stdout.trim(), '{}');
});

// A linked checkout used to print nothing and exit 0, which reads as a pass.
test('the command runs when started through a linked folder', (t) => {
  const link = join(mkdtempSync(join(tmpdir(), 'economizer-link-')), 'pack');
  symlinkSync(fileURLToPath(new URL('..', import.meta.url)), link, 'junction');
  t.after(() => rmSync(join(link, '..'), { recursive: true, force: true }));
  const res = spawnSync(process.execPath, [join(link, 'scripts', 'economizer.mjs'), 'no-such-command'], { encoding: 'utf8' });
  assert.notEqual(res.status, 0);
  assert.notEqual(res.stderr + res.stdout, '');
});

test('Windows arguments are quoted only when they need it', () => {
  assert.equal(quoteWindowsArg('plugin'), 'plugin');
  assert.equal(quoteWindowsArg(''), '""');
  assert.equal(quoteWindowsArg('C:\\My Repo'), '"C:\\My Repo"');
  assert.equal(quoteWindowsArg('a&b'), '"a&b"');
  assert.equal(quoteWindowsArg('say "hi"'), '"say ""hi"""');
});

test('npm .cmd shims on Windows run through cmd.exe with every argument quoted', () => {
  const call = commandFor(
    'C:\\Users\\John Doe\\npm\\claude.cmd',
    ['plugin', 'marketplace', 'add', 'C:\\Users\\John Doe\\.claude\\neutron\\vendor\\te-bundle', '--repo', 'C:\\My Repo'],
    { platform: 'win32', comspec: 'C:\\Windows\\System32\\cmd.exe' },
  );
  assert.equal(call.file, 'C:\\Windows\\System32\\cmd.exe');
  assert.equal(call.options.shell, false);
  assert.equal(call.options.windowsVerbatimArguments, true);
  assert.deepEqual(call.args.slice(0, 3), ['/d', '/s', '/c']);
  assert.equal(
    call.args[3],
    '""C:\\Users\\John Doe\\npm\\claude.cmd" plugin marketplace add "C:\\Users\\John Doe\\.claude\\neutron\\vendor\\te-bundle" --repo "C:\\My Repo""',
  );
});

test('native executables and other platforms spawn directly', () => {
  const args = ['--version'];
  assert.deepEqual(commandFor('C:\\Program Files\\claude.exe', args, { platform: 'win32' }), {
    file: 'C:\\Program Files\\claude.exe',
    args,
    options: { shell: false },
  });
  assert.deepEqual(commandFor('/usr/local/bin/claude', args, { platform: 'linux' }), {
    file: '/usr/local/bin/claude',
    args,
    options: { shell: false },
  });
});

test('a hook over its time limit fails the check', () => {
  assert.equal(overLimit([100, 200, 300]), false);
  assert.equal(overLimit([100, HOOK_LIMIT_MS]), false);
  assert.equal(overLimit([100, HOOK_LIMIT_MS + 1]), true);
  assert.equal(overLimit([100, 100], 50), true);
});

test('a stalled hook is killed at the time limit instead of hanging status', (t) => {
  const bundle = mkdtempSync(join(tmpdir(), 'economizer-bundle-'));
  t.after(() => rmSync(bundle, { recursive: true, force: true }));
  const hooks = join(bundle, 'tokeneconomizer', 'hooks');
  mkdirSync(hooks, { recursive: true });
  const stalled = join(hooks, 'stalled.mjs');
  writeFileSync(stalled, 'setTimeout(() => {}, 60000);\n');
  writeFileSync(join(hooks, 'hooks.json'), JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ command: process.execPath, args: [stalled] }] }] } }));
  const start = performance.now();
  assert.throws(() => timeHook(bundle, 150), /did not finish within 150 ms/);
  assert.ok(performance.now() - start < 5000, 'status must not wait for the stalled hook');
});
