// `npm run check`
// Black-box checks that call the RUNNING server (npm run server) over HTTP.
// Because the requests hit your live server, any console.log you add while
// debugging shows up in the server terminal, grouped under "--- check: <name> ---".

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

const c = {
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
};

const PASSWORDS = { alice: 'password1', bob: 'password2', carol: 'password3' };
const SEEDED = { alice: [1, 2], bob: [3] }; // seeded todo ids per user

class ServerDown extends Error {}

let currentCheck = '';

async function api(method, path, { token, body, rawBody, headers = {} } = {}) {
  const h = { 'x-check-name': currentCheck, ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  let payload;
  if (rawBody !== undefined) {
    h['content-type'] = 'application/json';
    payload = rawBody;
  } else if (body !== undefined) {
    h['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(BASE_URL + path, {
      method,
      headers: h,
      body: payload,
      signal: AbortSignal.timeout(3000),
    });
  } catch (err) {
    throw new ServerDown(
      err.name === 'TimeoutError'
        ? 'request timed out after 3s (handler never responded)'
        : 'no response from server (crashed or not running? look at the server terminal)'
    );
  }
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = undefined;
  }
  return { status: res.status, body: json, text };
}

async function login(username, password = PASSWORDS[username]) {
  const res = await api('POST', '/auth/login', { body: { username, password } });
  if (res.status !== 200 || !res.body || typeof res.body.token !== 'string') {
    throw new Error(`could not log in as ${username}: login returned ${res.status} ${res.text.slice(0, 80)}`);
  }
  return res.body.token;
}

function expectStatus(res, expected, what = '') {
  if (res.status !== expected) {
    const msg = res.body && res.body.error ? ` (server said: "${res.body.error}")` : '';
    throw new Error(`${what ? what + ': ' : ''}expected status ${expected}, got ${res.status}${msg}`);
  }
}

function expect(cond, message) {
  if (!cond) throw new Error(message);
}

async function createTodo(token, title = 'check todo') {
  const res = await api('POST', '/todos', { token, body: { title } });
  expectStatus(res, 201, 'setup (create todo)');
  return res.body;
}

// ---------------------------------------------------------------------------
// Checks: [route label, description, async fn]
// ---------------------------------------------------------------------------
const checks = [
  // ----- auth -----
  ['POST /auth/login', 'valid credentials return a token', async () => {
    const res = await api('POST', '/auth/login', { body: { username: 'alice', password: 'password1' } });
    expectStatus(res, 200);
    expect(res.body && typeof res.body.token === 'string', 'response has no string "token"');
    expect(res.body.user && res.body.user.username === 'alice', 'response.user.username should be "alice"');
    expect(!/passwordHash|\$2[aby]\$/.test(res.text), 'response leaks the password hash');
  }],
  ['POST /auth/login', 'wrong password is rejected', async () => {
    expectStatus(await api('POST', '/auth/login', { body: { username: 'alice', password: 'nope-nope' } }), 401);
  }],
  ['POST /auth/login', "another user's password is rejected", async () => {
    expectStatus(await api('POST', '/auth/login', { body: { username: 'alice', password: 'password2' } }), 401);
  }],
  ['POST /auth/login', 'unknown user is rejected', async () => {
    expectStatus(await api('POST', '/auth/login', { body: { username: 'mallory', password: 'password1' } }), 401);
  }],
  ['POST /auth/login', 'missing fields -> 400', async () => {
    expectStatus(await api('POST', '/auth/login', { body: { username: 'alice' } }), 400);
  }],
  ['POST /auth/login', 'non-string password -> 400', async () => {
    expectStatus(await api('POST', '/auth/login', { body: { username: 'alice', password: 12345 } }), 400);
  }],
  ['GET /auth/me', 'valid token returns the logged in user', async () => {
    const token = await login('bob');
    const res = await api('GET', '/auth/me', { token });
    expectStatus(res, 200);
    expect(res.body && res.body.username === 'bob', `expected username "bob", got ${JSON.stringify(res.body)}`);
  }],
  ['GET /auth/me', 'token is still valid a moment after login', async () => {
    const token = await login('alice');
    await new Promise((r) => setTimeout(r, 1200));
    expectStatus(await api('GET', '/auth/me', { token }), 200, 'token rejected 1.2s after login');
  }],
  ['GET /auth/me', 'no token -> 401', async () => {
    expectStatus(await api('GET', '/auth/me'), 401);
  }],
  ['GET /auth/me', 'garbage token -> 401', async () => {
    expectStatus(await api('GET', '/auth/me', { token: 'not.a.token' }), 401);
  }],
  ['GET /auth/me', 'wrong auth scheme -> 401', async () => {
    const token = await login('alice');
    const res = await api('GET', '/auth/me', { headers: { authorization: `Basic ${token}` } });
    expectStatus(res, 401);
  }],

  // ----- todos: auth required -----
  ['GET /todos', 'no token -> 401', async () => {
    expectStatus(await api('GET', '/todos'), 401);
  }],
  ['POST /todos', 'no token -> 401', async () => {
    expectStatus(await api('POST', '/todos', { body: { title: 'x' } }), 401);
  }],

  // ----- todos: list -----
  ['GET /todos', "only returns the logged in user's todos", async () => {
    const token = await login('alice');
    const res = await api('GET', '/todos', { token });
    expectStatus(res, 200);
    expect(Array.isArray(res.body), 'body should be an array');
    const foreign = res.body.filter((t) => t.userId !== 1).map((t) => t.id);
    expect(foreign.length === 0, `list contains todos owned by other users (ids: ${foreign.join(', ')})`);
    const ids = res.body.map((t) => t.id);
    expect(SEEDED.alice.every((id) => ids.includes(id)), `alice's seeded todos ${SEEDED.alice} missing, got [${ids}]`);
  }],
  ['GET /todos', 'user with no todos gets an empty array', async () => {
    const token = await login('carol');
    const res = await api('GET', '/todos', { token });
    expectStatus(res, 200);
    expect(Array.isArray(res.body) && res.body.length === 0, `expected [], got ${JSON.stringify(res.body)}`);
  }],

  // ----- todos: create -----
  ['POST /todos', 'creates a todo owned by the caller', async () => {
    const token = await login('alice');
    const res = await api('POST', '/todos', { token, body: { title: 'Walk the dog' } });
    expectStatus(res, 201);
    expect(res.body.title === 'Walk the dog', `title mismatch: ${JSON.stringify(res.body)}`);
    expect(res.body.completed === false, 'completed should default to false');
    expect(res.body.userId === 1, `userId should be 1 (alice), got ${res.body.userId}`);
  }],
  ['POST /todos', 'client cannot spoof userId', async () => {
    const token = await login('alice');
    const res = await api('POST', '/todos', { token, body: { title: 'sneaky', userId: 2 } });
    expectStatus(res, 201);
    expect(res.body.userId === 1, `userId should come from the token (1), got ${res.body.userId}`);
  }],
  ['POST /todos', 'title is trimmed', async () => {
    const token = await login('alice');
    const res = await api('POST', '/todos', { token, body: { title: '   padded   ' } });
    expectStatus(res, 201);
    expect(res.body.title === 'padded', `expected "padded", got ${JSON.stringify(res.body.title)}`);
  }],
  ['POST /todos', 'empty title -> 400', async () => {
    expectStatus(await api('POST', '/todos', { token: await login('alice'), body: { title: '' } }), 400);
  }],
  ['POST /todos', 'whitespace-only title -> 400', async () => {
    expectStatus(await api('POST', '/todos', { token: await login('alice'), body: { title: '    ' } }), 400);
  }],
  ['POST /todos', 'non-string title -> 400', async () => {
    expectStatus(await api('POST', '/todos', { token: await login('alice'), body: { title: 123 } }), 400);
  }],
  ['POST /todos', 'title over 100 chars -> 400', async () => {
    expectStatus(await api('POST', '/todos', { token: await login('alice'), body: { title: 'x'.repeat(101) } }), 400);
  }],
  ['POST /todos', 'non-boolean completed -> 400', async () => {
    const body = { title: 'ok', completed: 'yes' };
    expectStatus(await api('POST', '/todos', { token: await login('alice'), body }), 400);
  }],
  ['POST /todos', 'malformed JSON -> 400', async () => {
    const res = await api('POST', '/todos', { token: await login('alice'), rawBody: '{"title": ' });
    expectStatus(res, 400);
  }],

  // ----- todos: read one -----
  ['GET /todos/:id', 'owner can read their todo', async () => {
    const token = await login('alice');
    const res = await api('GET', '/todos/1', { token });
    expectStatus(res, 200);
    expect(res.body.id === 1 && res.body.title === 'Buy milk', `unexpected todo: ${JSON.stringify(res.body)}`);
  }],
  ['GET /todos/:id', 'unknown id -> 404', async () => {
    expectStatus(await api('GET', '/todos/99999', { token: await login('alice') }), 404);
  }],
  ['GET /todos/:id', "someone else's todo -> 403", async () => {
    expectStatus(await api('GET', '/todos/3', { token: await login('alice') }), 403); // todo 3 is bob's
  }],

  // ----- todos: update -----
  ['PUT /todos/:id', 'owner can update (partial) and it persists', async () => {
    const token = await login('alice');
    const todo = await createTodo(token, 'to update');
    const res = await api('PUT', `/todos/${todo.id}`, { token, body: { completed: true } });
    expectStatus(res, 200);
    expect(res.body.completed === true && res.body.title === 'to update', `bad update result: ${JSON.stringify(res.body)}`);
    const again = await api('GET', `/todos/${todo.id}`, { token });
    expect(again.body && again.body.completed === true, 'update was not persisted');
  }],
  ['PUT /todos/:id', "cannot update someone else's todo (403, data unchanged)", async () => {
    const aliceToken = await login('alice');
    const todo = await createTodo(aliceToken, 'alice private');
    const res = await api('PUT', `/todos/${todo.id}`, { token: await login('bob'), body: { title: 'hacked by bob' } });
    const after = await api('GET', `/todos/${todo.id}`, { token: aliceToken });
    expectStatus(after, 200, "re-reading alice's todo as alice");
    expect(after.body.title === 'alice private', `bob changed alice's todo to "${after.body.title}"`);
    expectStatus(res, 403);
  }],
  ['PUT /todos/:id', 'invalid body -> 400', async () => {
    const token = await login('alice');
    const todo = await createTodo(token, 'to validate');
    expectStatus(await api('PUT', `/todos/${todo.id}`, { token, body: { title: '' } }), 400);
  }],
  ['PUT /todos/:id', 'unknown id -> 404', async () => {
    expectStatus(await api('PUT', '/todos/99999', { token: await login('alice'), body: { completed: true } }), 404);
  }],
  ['PUT /todos/:id', 'no token -> 401', async () => {
    expectStatus(await api('PUT', '/todos/1', { body: { completed: true } }), 401);
  }],

  // ----- todos: delete -----
  ['DELETE /todos/:id', 'owner can delete (204) and it is gone', async () => {
    const token = await login('alice');
    const todo = await createTodo(token, 'to delete');
    expectStatus(await api('DELETE', `/todos/${todo.id}`, { token }), 204);
    expectStatus(await api('GET', `/todos/${todo.id}`, { token }), 404, 'todo still exists after delete');
  }],
  ['DELETE /todos/:id', "cannot delete someone else's todo (403, still exists)", async () => {
    const aliceToken = await login('alice');
    const todo = await createTodo(aliceToken, 'alice keeps this');
    const res = await api('DELETE', `/todos/${todo.id}`, { token: await login('bob') });
    expectStatus(res, 403);
    expectStatus(await api('GET', `/todos/${todo.id}`, { token: aliceToken }), 200, "todo was deleted by another user");
  }],
  ['DELETE /todos/:id', 'unknown id -> 404', async () => {
    expectStatus(await api('DELETE', '/todos/99999', { token: await login('alice') }), 404);
  }],
];

// ---------------------------------------------------------------------------
async function main() {
  console.log(c.bold(`\nChecking ${BASE_URL}\n`));

  try {
    await fetch(BASE_URL + '/', { signal: AbortSignal.timeout(2000) });
  } catch {
    console.log(c.red(`The server did not start (or has crashed): nothing is listening at ${BASE_URL}.`));
    console.log(`Start it in another terminal with ${c.bold('npm run server')} and read that terminal for the error.\n`);
    process.exit(2);
  }

  const failures = [];
  let passed = 0;
  let notRun = 0;

  for (let i = 0; i < checks.length; i++) {
    const [route, name, fn] = checks[i];
    currentCheck = `${route} - ${name}`;
    try {
      await fn();
      passed++;
      console.log(`${c.green('  PASS')}  ${route.padEnd(18)} ${name}`);
    } catch (err) {
      failures.push({ route, name, reason: err.message });
      console.log(`${c.red('  FAIL')}  ${route.padEnd(18)} ${name}`);
      console.log(c.dim(`          -> ${err.message}`));
      if (err instanceof ServerDown) {
        notRun = checks.length - i - 1;
        console.log(c.yellow(`\n  Server stopped responding - skipping the remaining ${notRun} checks.`));
        console.log(c.yellow('  Check the server terminal for the crash, fix it, then re-run.'));
        break;
      }
    }
  }

  const total = checks.length;
  console.log('\n' + '-'.repeat(60));
  console.log(
    `${c.bold('Result:')} ${c.green(passed + ' passed')}, ${failures.length ? c.red(failures.length + ' failed') : '0 failed'}` +
      (notRun ? `, ${c.yellow(notRun + ' not run')}` : '') +
      ` (${total} total)`
  );

  if (failures.length) {
    console.log(c.bold('\nFailed routes:'));
    const byRoute = {};
    for (const f of failures) (byRoute[f.route] = byRoute[f.route] || []).push(f);
    for (const [route, list] of Object.entries(byRoute)) {
      console.log(c.red(`\n  ${route}`));
      for (const f of list) console.log(`    - ${f.name}\n        why: ${f.reason}`);
    }
    console.log('');
    process.exit(1);
  }

  console.log(c.green('\nAll checks passed.\n'));
}

main();
