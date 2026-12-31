// Widerruf-Endpoint gegen ein nachgestelltes Resend: `fetch` ist ersetzt, es geht keine echte Mail
// raus. Jeder andere Aufruf als der an Resend lässt den Test scheitern.
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/widerruf.js';

const GALLERY = 'galerie@example.com';
const CUSTOMER = 'kunde@example.com';
const env = { RESEND_API_KEY: 'test', MAIL_TO: GALLERY };

let sent; // alle Aufrufe an Resend in Reihenfolge
let accepted; // Mails, die Resend wirklich verschickt, je Idempotency-Key nur eine
let cache;
let logs;

const ok = () => Response.json({ id: 'mail-id' });
const fail = () => new Response(`kaputt für ${CUSTOMER}`, { status: 500 });

// `answers` legt je Empfänger fest, wie die Aufrufe nacheinander ausgehen:
// 'ok', 'fail' (abgelehnt) oder 'lost' (angenommen, aber die Antwort kommt nicht an).
function mockResend(answers) {
  const queue = structuredClone(answers);
  mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(String(url), 'https://api.resend.com/emails');
    const msg = JSON.parse(init.body);
    const to = msg.to[0];
    const key = new Headers(init.headers).get('idempotency-key');
    sent.push({ to, key, body: init.body });
    const answer = queue[to]?.shift();
    assert.ok(answer, `unerwartete Mail an ${to}`);
    if (answer === 'fail') return fail();
    if (!key || !accepted.some((m) => m.key === key)) accepted.push({ to, key });
    if (answer === 'lost') throw new TypeError('Verbindung abgebrochen');
    return ok();
  });
}

function submit() {
  const request = new Request('https://haushoppe.de/api/widerruf', {
    method: 'POST',
    headers: { origin: 'https://haushoppe.de', 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.1' },
    body: JSON.stringify({ name: 'Max Mustermann', orderId: '1YN80048', email: CUSTOMER, reason: 'Testgrund', lang: 'de' }),
  });
  return onRequestPost({ request, env });
}

const recipients = () => sent.map((m) => m.to);

beforeEach(() => {
  sent = [];
  accepted = [];
  logs = [];
  cache = new Map();
  globalThis.caches = {
    default: {
      match: async (req) => cache.get(req.url),
      put: async (req, res) => void cache.set(req.url, res),
    },
  };
  mock.method(console, 'log', (...args) => logs.push(args.join(' ')));
});

afterEach(() => {
  mock.restoreAll();
  delete globalThis.caches;
});

function assertLog(customer, merchant) {
  assert.equal(logs.length, 1);
  const entry = JSON.parse(logs[0].replace(/^widerruf /, ''));
  assert.deepEqual(Object.keys(entry).sort(), ['customer', 'iso', 'merchant']);
  assert.equal(entry.customer, customer);
  assert.equal(entry.merchant, merchant);
}

test('beide Mails klappen: zuerst die Galerie, dann der Kunde', async () => {
  mockResend({ [GALLERY]: ['ok'], [CUSTOMER]: ['ok'] });
  const res = await submit();
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ok, true);
  assert.deepEqual(recipients(), [GALLERY, CUSTOMER]);
  assert.equal(cache.size, 1);
  assertLog(true, true);
});

test('Galerie-Mail scheitert zweimal: keine Kundenmail, 502', async () => {
  mockResend({ [GALLERY]: ['fail', 'fail'] });
  const res = await submit();
  assert.equal(res.status, 502);
  assert.deepEqual(await res.json(), { error: 'mail_failed' });
  assert.deepEqual(recipients(), [GALLERY, GALLERY]);
  assert.equal(cache.size, 0, 'der Kunde darf es sofort erneut versuchen');
  assertLog(false, false);
});

test('Galerie-Mail scheitert einmal: zweiter Versuch mit gleichem Schlüssel und Inhalt, dann der Kunde', async () => {
  mockResend({ [GALLERY]: ['fail', 'ok'], [CUSTOMER]: ['ok'] });
  const res = await submit();
  assert.equal(res.status, 200);
  assert.deepEqual(recipients(), [GALLERY, GALLERY, CUSTOMER]);
  assert.ok(sent[0].key);
  assert.equal(sent[0].key, sent[1].key);
  assert.equal(sent[0].body, sent[1].body);
  assertLog(true, true);
});

test('Antwort auf die Galerie-Mail geht verloren: der zweite Versuch löst keine zweite Mail aus', async () => {
  mockResend({ [GALLERY]: ['lost', 'ok'], [CUSTOMER]: ['ok'] });
  const res = await submit();
  assert.equal(res.status, 200);
  assert.deepEqual(accepted.map((m) => m.to), [GALLERY, CUSTOMER]);
});

test('Kundenmail scheitert: die Galerie hat den Widerruf, 502', async () => {
  mockResend({ [GALLERY]: ['ok'], [CUSTOMER]: ['fail'] });
  const res = await submit();
  assert.equal(res.status, 502);
  assert.deepEqual(accepted.map((m) => m.to), [GALLERY]);
  assert.equal(cache.size, 0);
  assertLog(false, true);
});

test('jeder Widerruf bekommt einen eigenen Schlüssel ohne Kundendaten', async () => {
  mockResend({ [GALLERY]: ['ok', 'ok'], [CUSTOMER]: ['ok', 'ok'] });
  await submit();
  cache.clear();
  await submit();
  const keys = sent.filter((m) => m.to === GALLERY).map((m) => m.key);
  assert.notEqual(keys[0], keys[1]);
  for (const key of keys) {
    assert.match(key, /^widerruf-galerie\/[0-9a-f-]{36}$/);
  }
});
