import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCustomerDigest, type CrmInput } from './customerDigest.ts';
import type { Customer } from './customers.ts';
import { buildOwnerDigest } from './ownerDigest.ts';
import type { SyncEvent } from './sync.ts';
import type { OrderLine } from './types.ts';

// The whole customer list for the owner's ChatGPT (owner, 2026-12-02): names, mobiles, spend, favourites.

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 2, 8, 0);
const actor = { id: 'n', name: 'Nimal', role: 'cashier' as const };
const KASUN = 'cus-00000000000000a1';
const NIMALI = 'cus-00000000000000b2';
const RUWAN = 'cus-00000000000000c3';
const GONE = 'cus-00000000000000d4';

const pizza: OrderLine = { id: 'l1', itemId: 'devilled-chicken', qty: 1, size: 'L', adds: [], outs: [], sent: true, unit: 290000 };
const burger: OrderLine = { id: 'l2', itemId: 'chicken-burger', qty: 2, adds: [], outs: [], sent: true, unit: 95000 };

let seq = 0;
let n = 1000;
const sale = (at: number, total: number, customerId: string, lines = [pizza]) => {
  const num = ++n;
  return [
    { id: `e${++seq}`, shopId: 's', at: at - 60_000, actor, orderNumber: num, type: 'order.sent', ticketId: `t${seq}`, lines, addOn: false },
    { id: `e${++seq}`, shopId: 's', at, actor, orderNumber: num, type: 'order.paid', total, tender: 'cash', tendered: total, customerId },
  ];
};
const customer = (id: string, phone: string, name: string | null, extra: Partial<Customer> = {}): Customer =>
  ({ id, phone, name, source: 'pos', optedOut: false, createdAt: NOW - 100 * DAY, ...extra });

// Nimali came every 4 days, then stopped 20 days ago: a quiet regular. GONE bought, then was erased from the list.
const events = [
  ...sale(NOW - 2 * DAY, 290000, KASUN),
  ...sale(NOW - 5 * DAY, 190000, KASUN, [burger]),
  ...sale(NOW - 9 * DAY, 290000, KASUN),
  ...[36, 32, 28, 24, 20].flatMap((d) => sale(NOW - d * DAY, 290000, NIMALI)),
  ...sale(NOW - 3 * DAY, 100000, GONE),
  ...[50, 46, 42, 38, 34, 30, 26, 22, 18].flatMap((d) => sale(NOW - d * DAY, 100000, GONE)),
  { id: 'c1', shopId: 's', at: NOW - DAY, actor, orderNumber: 0, type: 'crm.campaign_sent', audience: 'vip', kind: 'campaign', title: 'Hi', body: 'Come back', customers: 2, reachable: 1, delivered: 1, failed: 0 },
] as unknown as SyncEvent[];

const input: CrmInput = {
  customers: [
    customer(KASUN, '+94771234567', 'Kasun Perera'),
    customer(NIMALI, '+94719876543', 'Nimali Silva', { optedOut: true }),
    customer(RUWAN, '+94765550123', null, { source: 'import' }),
  ],
  withApp: [KASUN],
  results: { c1: { reached: 1, cameIn: 1, spent: 290000, compared: 0, comparedCameIn: 0, final: false } },
};

test('every customer on the list, most spent first, with name, mobile, spend and favourites', () => {
  const d = buildCustomerDigest(input, events, NOW);
  assert.deepEqual(d.customers.map((c) => c.phone), ['+94719876543', '+94771234567', '+94765550123']);
  const kasun = d.customers[1];
  assert.equal(kasun.name, 'Kasun Perera');
  assert.equal(kasun.orders, 3);
  assert.equal(kasun.spentCents, 770000);
  assert.equal(kasun.lastVisitAt, NOW - 2 * DAY);
  assert.equal(kasun.hasApp, true);
  assert.deepEqual(kasun.favourites.map((f) => f.qty), [2, 2], 'pizza twice, two burgers once');
  assert.equal(d.customers[0].optedOut, true);
  const ruwan = d.customers[2];
  assert.deepEqual([ruwan.orders, ruwan.spentCents, ruwan.lastVisitAt, ruwan.segment, ruwan.source], [0, 0, null, 'inactive', 'import']);
  assert.equal(d.total, 3);
  assert.equal(d.withApp, 1);
  assert.equal(d.optedOut, 1);
  assert.equal(d.leftOut, 0);
});

test('quiet regulars are named; someone erased from the list stays out of everything', () => {
  const d = buildCustomerDigest(input, events, NOW);
  assert.deepEqual(d.quietRegulars.map((q) => [q.name, q.phone, q.awayDays]), [['Nimali Silva', '+94719876543', 20]]);
  assert.ok(!JSON.stringify(d).includes(GONE));
});

test('campaigns carry their result; a capped list says how many were left out', () => {
  const d = buildCustomerDigest(input, events, NOW, 2);
  assert.equal(d.campaigns[0].title, 'Hi');
  assert.equal(d.campaigns[0].result?.cameIn, 1);
  assert.equal(d.customers.length, 2);
  assert.equal(d.leftOut, 1);
  assert.equal(d.total, 3, 'the summary still counts everyone');
});

test('the owner digest has customers only when the shop gives the list', () => {
  assert.equal(buildOwnerDigest(events, NOW).customers, null);
  assert.equal(buildOwnerDigest(events, NOW, input).customers?.total, 3);
});
