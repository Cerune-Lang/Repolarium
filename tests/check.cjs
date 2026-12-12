const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const cerune = process.env.CERUNE || 'cerune';
const run = (exe, args, cwd = root, env = process.env) =>
  execFileSync(exe, args, { cwd, env, encoding: 'utf8', timeout: 30000 });
const routes = [['run'], ['run-mir'], ['run-mir', '--ssa'], ['run-vm']];

test('project entry and borrowed byte searches', () => {
  run(cerune, ['project', 'check', '--manifest', 'Cerune.toml', '--allow-read', '.']);
  for (const [route, ...flags] of routes) {
    const output = run(cerune, [route, 'tests/search.ceru', ...flags, '--array-heap-limit', '0']);
    assert.equal(output, '0\n-1\n0\n1\n0\n2\n3\n-1\n-1\n-1\n5\ntrue\nfalse\ntrue\ntrue\ntrue\nfalse\nfalse\nfalse\n');
  }
});

test('Git matches on all routes, including a failed query and a detached HEAD', t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'repolarium-'));
  t.after(() => fs.rmSync(base, { recursive: true }));
  const windows = process.platform === 'win32';
  const exe = windows ? run('where.exe', ['git.exe']).split(/\r?\n/)[0]
    : process.env.PATH.split(':').map(dir => path.resolve(dir, 'git')).find(p => fs.existsSync(p));
  const env = { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(base, 'no-config'),
    GIT_CEILING_DIRECTORIES: base };
  if (windows) env.SystemRoot = process.env.SystemRoot;
  const git = (cwd, ...args) => run(exe, ['--no-optional-locks', ...args], cwd, env);
  const config = JSON.parse(fs.readFileSync(path.join(root, 'git.windows.example.json')));
  if (!windows) {
    config.platform = 'linux';
    config.linux_supervisor = process.env.CERUNE_TEST_PROCESS_SUPERVISOR;
    assert.ok(config.linux_supervisor, 'Set CERUNE_TEST_PROCESS_SUPERVISOR to the Linux supervisor');
  }
  config.targets = ['outside', 'dirty', 'clean'].map(name => {
    const directory = path.join(base, name);
    fs.mkdirSync(directory);
    if (name !== 'outside') {
      git(directory, 'init', '-q', '--template=');
      git(directory, 'symbolic-ref', 'HEAD', 'refs/heads/main');
      fs.writeFileSync(path.join(directory, 'tracked'), 'original');
      git(directory, 'add', 'tracked');
      git(directory, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'base');
    }
    return { name, executable: exe, directory, environment: Object.entries(env) };
  });
  const [, { directory: dirty }, { directory: clean }] = config.targets;
  git(clean, 'checkout', '-q', '--detach');
  fs.writeFileSync(path.join(dirty, 'tracked'), 'modified');
  fs.writeFileSync(path.join(dirty, '日本語 file'), 'new');
  if (!windows) fs.writeFileSync(path.join(dirty, 'a\n? b'), 'newline');
  const count = git(dirty, 'status', '--porcelain=v1', '-z').split('\0').length - 1;
  assert.equal(count, windows ? 2 : 3);
  const snapshot = () => [dirty, clean].flatMap(dir =>
    ['.git/HEAD', '.git/index', 'tracked'].map(file => fs.readFileSync(path.join(dir, file))));
  const before = snapshot();
  const file = path.join(base, 'config.json');
  fs.writeFileSync(file, JSON.stringify(config));
  for (const [route, ...flags] of routes) {
    const output = run(cerune, [route, 'src/main.ceru', ...flags, '--process-config', file,
      '--', 'outside', 'dirty', 'clean']);
    assert.equal(output, 'outside\nCode{value: 128}\n{repository: "dirty", branch: "main", changes: '
      + count + '}\n{repository: "clean", branch: "(detached)", changes: 0}\n');
    assert.deepEqual(snapshot(), before);
  }
});
