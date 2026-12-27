import { strict as assert } from 'node:assert';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { PIN, SAFE_SETTINGS, commandFor, main, parseArgs, paths, quoteWindowsArg, writeSafeSettings } from '../scripts/economizer.mjs';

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
    if (argv[0] === 'python') {
      const hooks = join(argv.at(-1), 'tokeneconomizer', 'hooks');
      mkdirSync(hooks, { recursive: true });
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
  assert.deepEqual(Object.keys(manifest.hooks), ['SessionStart', 'SessionEnd']);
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
