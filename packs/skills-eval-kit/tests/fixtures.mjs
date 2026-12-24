// Test fixtures, written to a fresh temp directory at test time.
//
// They live in code, not as committed SKILL.md folders, because the repo's own
// gates walk every tracked SKILL.md and Markdown link: a committed bad fixture
// would fail skill-mirrors, check_links and the secret scanners on purpose.
// Each case is { folderName: { relativePath: content } }.

const GOOD_DESC = 'Review a Postgres migration for locking, data loss and rollback risk before it ships. Use when the user shares a SQL migration file or asks whether a schema change is safe to deploy.';

export const good = (name = 'migration-review', desc = GOOD_DESC, extra = {}) => ({
  [name]: {
    'SKILL.md': `---\nname: ${name}\ndescription: ${desc}\n---\n\n# ${name}\n\nRead [the checklist](references/checklist.md) first.\n`,
    'references/checklist.md': '# Checklist\n\n- Lock level\n- Backfill strategy\n',
    ...extra,
  },
});

const body = (n) => Array.from({ length: n }, (_, i) => `Line ${i + 1} of guidance.`).join('\n');
const fm = (name, desc, more = '') => `---\nname: ${name}\ndescription: ${desc}\n${more}---\n`;

// A token assembled at runtime so no credential-shaped string is committed.
export const FAKE_AWS = ['AK', 'IA', 'Q7RT', 'M2VN', 'X4LP', 'K9DZ'].join('');
// AWS's documented placeholder key, also assembled so no key-shaped literal is committed.
const DOC_AWS = ['AK', 'IA', 'IOSFODNN7', 'EXAMPLE'].join('');

export const cases = {
  // frontmatter
  FM001: { 'no-frontmatter': { 'SKILL.md': '# Just a heading\n\nNo YAML block here.\n' } },
  FM002: { 'no-name': { 'SKILL.md': fm('', GOOD_DESC).replace('name: \n', '') + '\nBody.\n' } },
  FM003: { 'Bad_Name': { 'SKILL.md': fm('Bad_Name', GOOD_DESC) + '\nBody.\n' } },
  FM004: { 'folder-a': { 'SKILL.md': fm('folder-b', GOOD_DESC) + '\nBody.\n' } },
  FM005: { 'no-desc': { 'SKILL.md': '---\nname: no-desc\n---\n\nBody.\n' } },
  FM006: { 'long-desc': { 'SKILL.md': fm('long-desc', 'Use when reviewing migrations. ' + 'word '.repeat(220)) + '\nBody.\n' } },
  FM007: { 'odd-key': { 'SKILL.md': fm('odd-key', GOOD_DESC, 'author: someone\n') + '\nBody.\n' } },
  FM008: { 'claude-helper': { 'SKILL.md': fm('claude-helper', GOOD_DESC) + '\nBody.\n' } },
  FM009: { 'lower-case': { 'skill.md': fm('lower-case', GOOD_DESC) + '\nBody.\n' } },
  FM010: { 'yaml-colon': { 'SKILL.md': fm('yaml-colon', 'Review migrations. Use when: the user shares a SQL migration file and asks if it is safe to deploy today.') + '\nBody.\n' } },
  // triggers
  TRG001: { 'short-desc': { 'SKILL.md': fm('short-desc', 'Use when reviewing SQL.') + '\nBody.\n' } },
  TRG002: { 'no-cue': { 'SKILL.md': fm('no-cue', 'Postgres migration review covering locking, data loss, rollback plans, backfills and index builds for production databases.') + '\nBody.\n' } },
  TRG003: { 'vague': { 'SKILL.md': fm('vague', 'A helpful skill that helps with various database stuff and more. Use when the user is working on a database project of some kind.') + '\nBody.\n' } },
  TRG004: { 'too-broad': { 'SKILL.md': fm('too-broad', 'Engineering best practices for writing better software. Always use this skill for every task the user gives you, in all cases, without exception.') + '\nBody.\n' } },
  TRG005: {
    'pg-migrations': { 'SKILL.md': fm('pg-migrations', 'Review Postgres schema migration files for table locking, data loss, rollback safety and index creation. Use when the user shares a migration.') + '\nBody.\n' },
    'pg-migration-check': { 'SKILL.md': fm('pg-migration-check', 'Check Postgres schema migration files for table locking, data loss, rollback safety and index creation. Use when the user shares a migration.') + '\nBody.\n' },
  },
  TRG006: { 'first-person': { 'SKILL.md': fm('first-person', 'I can help you review Postgres migrations for locking and rollback risk. Use when the user shares a SQL migration file before deploy.') + '\nBody.\n' } },
  TRG007: {
    'team-a': { 'dup-name': { 'SKILL.md': fm('dup-name', GOOD_DESC) + '\nBody.\n' } },
    'team-b': { 'dup-name': { 'SKILL.md': fm('dup-name', 'Draft release notes from merged pull requests grouped by area. Use when the user asks for a changelog or release summary for a tag.') + '\nBody.\n' } },
  },
  // size
  SIZE001: { 'long-body': { 'SKILL.md': fm('long-body', GOOD_DESC) + body(520) + '\n', 'references/more.md': '# More\n' } },
  SIZE002: { 'many-tokens': { 'SKILL.md': fm('many-tokens', GOOD_DESC) + ('Dense guidance paragraph with many words in it. '.repeat(20) + '\n').repeat(25), 'references/x.md': '# X\n' } },
  SIZE003: { 'no-support': { 'SKILL.md': fm('no-support', GOOD_DESC) + body(320) + '\n' } },
  SIZE004: { 'long-ref': { 'SKILL.md': fm('long-ref', GOOD_DESC) + '\nSee [ref](references/big.md).\n', 'references/big.md': '# Big\n\n' + body(130) + '\n' } },
  // secrets
  SEC001: { 'leaky': { 'SKILL.md': fm('leaky', GOOD_DESC) + '\nBody.\n', 'scripts/deploy.sh': `#!/bin/sh\nexport AWS_ACCESS_KEY_ID=${FAKE_AWS}\n` } },
  // references
  REF001: { 'broken-link': { 'SKILL.md': fm('broken-link', GOOD_DESC) + '\nRead [the guide](references/missing.md).\n' } },
  REF002: { 'missing-script': { 'SKILL.md': fm('missing-script', GOOD_DESC) + '\nRun `scripts/check.py` against the file.\n' } },
  REF003: { 'escapes': { 'SKILL.md': fm('escapes', GOOD_DESC) + '\nSee [shared](../shared.md).\n' }, 'shared.md': '# Shared\n' },
  STR001: { 'open-fence': { 'SKILL.md': fm('open-fence', GOOD_DESC) + '\n```sql\nSELECT 1;\n', 'references/a.md': '# A\n' } },
};

// Near-miss good examples: each looks like a trigger for a check but must not fire.
export const nearMisses = {
  // A placeholder key is documentation, not a secret.
  SEC001: { 'docs-key': { 'SKILL.md': fm('docs-key', GOOD_DESC) + `\nSet \`AWS_ACCESS_KEY_ID=${DOC_AWS}\` in your shell.\n`, 'references/a.md': '# A\n' } },
  // Links and paths inside fenced code are examples.
  REF001: { 'fenced-link': { 'SKILL.md': fm('fenced-link', GOOD_DESC) + '\n```md\n[x](does/not/exist.md)\n```\n', 'references/a.md': '# A\n' } },
  REF002: { 'fenced-path': { 'SKILL.md': fm('fenced-path', GOOD_DESC) + '\n```sh\npython scripts/user_project_tool.py\n```\n', 'references/a.md': '# A\n' } },
  // Quoted value with a colon is valid YAML.
  FM010: { 'quoted-colon': { 'SKILL.md': fm('quoted-colon', '"Review migrations. Use when: the user shares a SQL migration file and asks if it is safe to deploy."') + '\nBody.\n', 'references/a.md': '# A\n' } },
  // "When Claude needs to" is a trigger cue.
  TRG002: { 'claude-cue': { 'SKILL.md': fm('claude-cue', 'Postgres migration review covering locking, data loss and rollback plans. When Claude needs to judge whether a schema change is safe, load this.') + '\nBody.\n', 'references/a.md': '# A\n' } },
  // A long reference file that opens with a contents list.
  SIZE004: { 'toc-ref': { 'SKILL.md': fm('toc-ref', GOOD_DESC) + '\nSee [ref](references/big.md).\n', 'references/big.md': '# Big\n\n## Contents\n\n- [Part](#part)\n\n## Part\n\n' + body(130) + '\n' } },
  // Block-scalar description parses.
  FM005: { 'block-desc': { 'SKILL.md': `---\nname: block-desc\ndescription: >\n  ${GOOD_DESC}\n---\n\nBody.\n`, 'references/a.md': '# A\n' } },
};
