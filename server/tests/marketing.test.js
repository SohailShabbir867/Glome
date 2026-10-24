import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, stopApp, api, makeUser, loginAs, User } from './helpers.js';
import { Subscriber } from '../src/models/Subscriber.model.js';
import { Campaign } from '../src/models/Campaign.model.js';
import { EmailLog } from '../src/models/EmailLog.model.js';
import { Cart } from '../src/models/Cart.model.js';
import { runJob } from '../src/jobs/automations.js';
import { parseUnsubscribeToken, userUnsubscribeToken } from '../src/services/email/email.service.js';

before(startApp);
after(stopApp);

test('campaign audience skips opted-out customers and de-duplicates subscribers', async () => {
  const admin = await loginAs(await makeUser('admin'));
  const optedIn = await makeUser('customer', { marketingOptIn: true });
  await makeUser('customer', { marketingOptIn: false });
  const blocked = await makeUser('customer', { status: 'blocked' });
  void blocked;
  // A customer who is also on the newsletter list must be counted once.
  await Subscriber.create({ email: optedIn.email });
  await Subscriber.create({ email: 'only.subscriber@test.com' });
  const gone = await Subscriber.create({ email: 'gone@test.com', status: 'unsubscribed' });
  void gone;
  // Opted out in their account, still on the list: must NOT receive anything.
  const optedOut = await makeUser('customer', { marketingOptIn: false });
  await Subscriber.create({ email: optedOut.email });

  const res = await api('/staff/marketing/campaigns/audience?segment=all', { token: admin });
  assert.equal(res.data.count, 2, 'one opted-in customer + one subscriber');
});

test('sending a campaign delivers to the audience and records the outcome', async () => {
  const admin = await loginAs(await makeUser('admin'));
  await Subscriber.create({ email: 'reader1@test.com' });
  await Subscriber.create({ email: 'reader2@test.com' });
  await Campaign.deleteMany({});

  const created = await api('/staff/marketing/campaigns', {
    token: admin,
    method: 'POST',
    body: { name: 'Test blast', subject: 'Hello there', body: 'A message long enough to be valid.', segment: 'subscribers' },
  });
  assert.equal(created.status, 201);

  const sent = await api(`/staff/marketing/campaigns/${created.data._id}/send`, { token: admin, method: 'POST' });
  assert.equal(sent.status, 202);

  for (let i = 0; i < 30; i += 1) {
    const c = await Campaign.findById(created.data._id);
    if (c.status === 'sent') break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const done = await Campaign.findById(created.data._id);
  assert.equal(done.status, 'sent');
  assert.equal(done.stats.sent, done.stats.recipients);
  assert.ok((await EmailLog.countDocuments({ campaign: done._id })) >= 2);

  const twice = await api(`/staff/marketing/campaigns/${created.data._id}/send`, { token: admin, method: 'POST' });
  assert.equal(twice.status, 409, 'a sent campaign cannot be sent again');
  const edit = await api(`/staff/marketing/campaigns/${created.data._id}`, { token: admin, method: 'PUT', body: { subject: 'Changed' } });
  assert.equal(edit.status, 400);
});

test('unsubscribe links are signed and actually stop marketing email', async () => {
  const user = await makeUser('customer', { marketingOptIn: true });
  assert.equal(parseUnsubscribeToken(`u.${user._id}.forged`), null);

  const token = userUnsubscribeToken(user._id);
  const res = await api(`/newsletter/unsubscribe/${token}`, { method: 'POST' });
  assert.equal(res.status, 200);
  assert.equal((await User.findById(user._id)).marketingOptIn, false);

  const bad = await api('/newsletter/unsubscribe/u.123.abc', { method: 'POST' });
  assert.equal(bad.status, 400);
});

test('abandoned cart automation sends once and respects marketing opt-out', async () => {
  const shopper = await makeUser('customer', { marketingOptIn: true });
  const private_ = await makeUser('customer', { marketingOptIn: false });
  const { makeProduct } = await import('./helpers.js');
  const product = await makeProduct();
  const old = new Date(Date.now() - 6 * 3600000);

  for (const u of [shopper, private_]) {
    await Cart.collection.insertOne({
      user: u._id,
      items: [{ product: product._id, variantId: product.variants[0]._id, quantity: 1 }],
      createdAt: old,
      updatedAt: old,
    });
  }

  const first = await runJob('abandonedCart');
  assert.equal(first.status, 'ok');
  assert.equal(first.processed, 1, 'only the opted-in shopper is emailed');
  assert.equal(await EmailLog.countDocuments({ type: 'abandoned_cart', user: shopper._id }), 1);
  assert.equal(await EmailLog.countDocuments({ type: 'abandoned_cart', user: private_._id }), 0);

  const second = await runJob('abandonedCart');
  assert.equal(second.processed, 0, 'no second reminder for the same bag');
});

test('turning an automation off in settings stops it', async () => {
  const admin = await loginAs(await makeUser('admin'));
  const res = await api('/staff/settings', { token: admin, method: 'PUT', body: { automation: { winBack: false } } });
  assert.equal(res.status, 200);
  const run = await runJob('winBack');
  assert.equal(run.status, 'skipped');
});

test('POST /track validates input, enforces limits, and stores event with TTL index', async () => {
  const { Event } = await import('../src/models/Event.model.js');

  const validRes = await api('/track', {
    method: 'POST',
    body: {
      type: 'product_view',
      sessionId: 'session-xyz-12345678',
    },
  });
  assert.equal(validRes.status, 204);

  const badRes = await api('/track', {
    method: 'POST',
    body: {
      type: 'unknown_type',
      sessionId: 'session-xyz',
    },
  });
  assert.equal(badRes.status, 400);

  const indexes = Event.schema.indexes();
  const ttlIndex = indexes.find(
    ([fields, options]) => fields.createdAt === 1 && options?.expireAfterSeconds === 30 * 24 * 60 * 60,
  );
  assert.ok(ttlIndex, 'Event schema must define 30-day TTL index on createdAt');
});

