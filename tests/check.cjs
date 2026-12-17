const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const windows = process.platform === 'win32';
const root = path.resolve(__dirname, '..');
const cerune = process.env.CERUNE || 'cerune';
const run = (exe, args, cwd = root, env = process.env) =>
  execFileSync(exe, args, { cwd, env, encoding: 'utf8', timeout: 30000 });
const routes = [['run'], ['run-mir'], ['run-mir', '--ssa'], ['run-vm']];

test('project entry, revision comparison and borrowed byte searches', () => {
  run(cerune, ['project', 'check', '--manifest', 'Cerune.toml', '--allow-read', '.']);
  for (const [route, ...flags] of routes) {
    const revisions = run(cerune, [route, 'tests/revision.ceru', ...flags]);
    assert.equal(revisions, 'true\ntrue\nfalse\nfalse\nfalse\ntrue\nfalse\nfalse\ntrue\nfalse\nfalse\n');
    const output = run(cerune, [route, 'tests/search.ceru', ...flags, '--array-heap-limit', '0']);
    assert.equal(output, '0\n-1\n0\n1\n0\n2\n3\n-1\n-1\n-1\n5\ntrue\nfalse\ntrue\ntrue\ntrue\nfalse\nfalse\nfalse\n');
  }
});

test('read a Git record within the input allocation limit on every route', () => {
  // The 53 input bytes occupy eight-byte slots in the array returned by to_bytes
  // and its source. A second copy of the long branch during parsing exceeds this limit.
  for (const [route, ...flags] of routes) {
    const actual = run(cerune, [route, 'tests/status_bytes.ceru', ...flags, '--array-heap-limit', '848']);
    assert.equal(actual, [
      'incomplete git status', 'duplicate branch', 'feature/日本語のブランチ', '1',
      'incomplete git status', 'invalid branch encoding', 'feature/日本語のブランチ', '',
    ].join('\n'));
  }
});

function repositories(t, names) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'repolarium-'));
  t.after(() => fs.rmSync(base, { recursive: true }));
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
  config.targets = names.map(name => {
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
  return { base, git, config };
}

test('Git matches on all routes, including a failed query and a detached HEAD', t => {
  const names = ['outside', 'dirty', 'clean', 'detached', 'staged'];
  const { base, git, config } = repositories(t, names);
  const [, { directory: dirty }, , { directory: detached }, { directory: staged }] = config.targets;
  git(detached, 'checkout', '-q', '--detach');
  git(staged, 'checkout', '-qb', 'work/日本語');
  fs.writeFileSync(path.join(staged, 'tracked'), 'index');
  git(staged, 'add', 'tracked');
  fs.writeFileSync(path.join(staged, 'tracked'), 'index and work tree differ');
  fs.mkdirSync(path.join(staged, 'folder'));
  for (const file of ['a', 'b']) fs.writeFileSync(path.join(staged, 'folder', file), file);
  fs.writeFileSync(path.join(dirty, 'tracked'), 'modified');
  fs.writeFileSync(path.join(dirty, '日本語 file'), 'new');
  if (!windows) fs.writeFileSync(path.join(dirty, 'a\n? b'), 'newline');
  const count = git(dirty, 'status', '--porcelain=v1', '-z').split('\0').length - 1;
  assert.equal(count, windows ? 2 : 3);
  // Include every file in the isolated work trees, including HEAD, refs and the index.
  const snapshot = () => config.targets.map(({ directory }) =>
    fs.readdirSync(directory, { recursive: true }).sort()
      .filter(file => fs.statSync(path.join(directory, file)).isFile())
      .map(file => [file, fs.readFileSync(path.join(directory, file))]));
  const before = snapshot();
  const file = path.join(base, 'config.json');
  fs.writeFileSync(file, JSON.stringify(config));
  const expected = '{repository: "dirty", branch: "main", changes: ' + count + '}\n'
    + '{repository: "clean", branch: "main", changes: 0}\n'
    + '{repository: "detached", branch: "(detached)", changes: 0}\n'
    + '{repository: "staged", branch: "work/日本語", changes: 2}\n';
  const adapter = process.env.REPOLARIUM_ADAPTER;
  if (process.env.GITHUB_ACTIONS) assert.ok(adapter, 'CI requires the libgit2 adapter');
  const bindings = path.join(base, 'functions.json');
  if (adapter) {
    assert.ok(path.isAbsolute(adapter));
    fs.writeFileSync(bindings, JSON.stringify({ schema: 'cerune-ffi-v1',
      functions: config.targets.map(({ name, directory }) => ({
        name, context: directory, library: adapter, symbol: 'repolarium_status', abi: 'cerune-buffer-v1',
      })),
    }));
  }
  for (const [route, ...flags] of routes) {
    const output = run(cerune, [route, 'src/main.ceru', ...flags, '--process-config', file, '--', ...names]);
    assert.equal(output, 'outside\nCode{value: 128}\n' + expected);
    assert.deepEqual(snapshot(), before);
    if (adapter) {
      const viaLibrary = run(cerune, [route, 'src/libgit2.ceru', ...flags, '--ffi-config', bindings,
        '--', 'unregistered', ...names]);
      assert.equal(viaLibrary, 'unregistered\nUnregistered{}\n0\n'
        + 'outside\nCallFailed{}\n1\n' + expected);
      assert.deepEqual(snapshot(), before);
    }
  }
});

// The TLS peer and all its credentials are confined to the test directory.
function makePeer(base, serve) {
  const file = name => path.join(base, name);
  const env = { ...process.env, OPENSSL_CONF: file('local.cnf') };
  fs.writeFileSync(env.OPENSSL_CONF, '[req]\ndistinguished_name=dn\n[dn]\n');
  const issue = (...args) => run('openssl', args, base, env);
  const pair = ['-new', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes'];
  issue('req', ...pair, '-x509', '-days', '1', '-subj', '/CN=Fixture',
    '-addext', 'basicConstraints=critical,CA:TRUE', '-keyout', 'ca.key', '-out', 'ca.pem');
  issue('req', ...pair, '-subj', '/CN=localhost', '-keyout', 'peer.key', '-out', 'peer.csr');
  fs.writeFileSync(file('ext'), 'basicConstraints=critical,CA:FALSE\nsubjectAltName=DNS:localhost\nextendedKeyUsage=serverAuth\n');
  issue('x509', '-req', '-in', 'peer.csr', '-CA', 'ca.pem', '-CAkey', 'ca.key',
    '-set_serial', '2', '-days', '1', '-extfile', 'ext', '-out', 'peer.pem');
  const server = require('node:https').createServer({
    key: fs.readFileSync(file('peer.key')), cert: fs.readFileSync(file('peer.pem')),
  }, serve);
  return { server, ca: fs.readFileSync(file('ca.pem'), 'utf8') };
}

test('only a complete 200 with the matching commit can confirm HEAD', async t => {
  const { base, config, git } = repositories(t, ['repo', 'outside']);
  const plan = run(cerune, ['project', 'plan', 'ci', '--manifest', 'CI.toml']);
  const names = plan.trim().split(/\r?\n/).filter(x => x.startsWith('tcp-') || x.startsWith('process-'));
  assert.deepEqual(names.sort(), ['process-target\trepo', 'tcp-target\tpassing']);
  const sha = require('node:crypto').createHash('sha256')
    .update(fs.readFileSync(path.join(root, 'Cerune.permissions.toml'))).digest('hex');
  assert.ok(plan.includes('permissions-sha256\t' + sha));
  const head = git(config.targets[0].directory, 'rev-parse', '--verify', 'HEAD^{commit}');
  const launch = require('node:util').promisify(require('node:child_process').execFile);
  const gitFile = path.join(base, 'git.json');
  const network = path.join(base, 'connection.json');
  const log = path.join(base, 'trace.jsonl');
  const writeGit = target => fs.writeFileSync(gitFile, JSON.stringify({
    ...config, targets: [{ ...target, name: 'repo' }],
  }));
  let requests = 0;
  let status = 200;
  let body = head;
  const { server, ca } = makePeer(base, (req, res) => {
    requests++;
    assert.equal(req.method, 'GET');
    assert.equal(req.url, '/private-test-route');
    assert.equal(req.headers.cookie, undefined);
    res.writeHead(status, { 'Content-Length': Buffer.byteLength(body),
      'Set-Cookie': 'id=private-test-cookie', 'Connection': 'close' });
    res.end(body);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const net = JSON.parse(fs.readFileSync(path.join(root, 'ci.example.json')));
    Object.assign(net.https[0], { server_name: 'localhost', ca_pem: ca,
      path: '/private-test-route', address: '127.0.0.1:' + server.address().port });
    fs.writeFileSync(network, JSON.stringify(net));
    async function check(expected, ...options) {
      const { stdout, stderr } = await launch(cerune, ['project', 'run', 'ci',
        '--manifest', 'CI.toml', '--allow-read', '.', '--permissions-sha256', sha,
        '--process-config', gitFile, '--tcp-config', network, ...options],
      { cwd: root, encoding: 'utf8', timeout: 30000 });
      assert.equal(stdout, expected);
      assert.equal(stderr, '');
    }
    writeGit(config.targets[0]);
    await assert.rejects(launch(cerune, ['project', 'run', 'ci', '--manifest', 'CI.toml',
      '--allow-read', '.', '--permissions-sha256', '0'.repeat(64),
      '--process-config', gitFile, '--tcp-config', network], { cwd: root, timeout: 30000 }),
    err => err.code !== 0 && /permissions/.test(err.stderr));
    writeGit(config.targets[1]);
    await check('No valid HEAD\n');
    assert.equal(requests, 0);
    writeGit(config.targets[0]);
    await check('HEAD matches the passing commit\n');
    body = 'private-test-body'.padEnd(head.length - 1, '0') + '\n';
    await check('HEAD unconfirmed\n', '--trace', log, '--trace-tcp');
    // Compare first/last-digit mismatches with a same-length unrelated reply.
    // Avoid printing trace contents if the comparison fails.
    const reference = fs.readFileSync(log);
    for (const i of [0, head.length - 2]) {
      const changed = head[i] === '0' ? '1' : '0';
      body = head.slice(0, i) + changed + head.slice(i + 1);
      const mismatch = path.join(base, 'mismatch-' + i + '.jsonl');
      await check('HEAD unconfirmed\n', '--trace', mismatch, '--trace-tcp');
      assert.ok(reference.equals(fs.readFileSync(mismatch)), 'trace varies with the mismatching digit');
    }
    status = 403;
    body = head;
    await check('CI HTTP status\n403\n');
    status = 200;
    body = 'x'.repeat(66);
    await check('CI unavailable\nByteLimit{}\n');
    assert.equal(requests, 6);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
  const trace = fs.readFileSync(log, 'utf8');
  assert.ok(!trace.includes('private-test') && !trace.includes(head.trim()) &&
    !trace.includes('CERTIFICATE') && !trace.includes('localhost'));
  const rows = trace.trim().split('\n').map(line => JSON.parse(line));
  assert.equal(rows.at(-1).event, 'end');
  assert.equal(rows.at(-1).status, 'complete');
  const events = rows.filter(e => e.event === 'tcp');
  assert.equal(events.length, 1);
  assert.equal(events[0].http_code, 200);
  assert.equal(events[0].transferred, head.length);
});
