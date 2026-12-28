import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
  await Subscriber.create({ email: optedIn.email, status: 'subscribed' });
  await Subscriber.create({ email: 'only.subscriber@test.com', status: 'subscribed' });
  const gone = await Subscriber.create({ email: 'gone@test.com', status: 'unsubscribed' });
  void gone;
  // Opted out in their account, still on the list: must NOT receive anything.
  const optedOut = await makeUser('customer', { marketingOptIn: false });
  await Subscriber.create({ email: optedOut.email, status: 'subscribed' });

  const res = await api('/staff/marketing/campaigns/audience?segment=all', { token: admin });
  assert.equal(res.data.count, 2, 'one opted-in customer + one subscriber');
});

test('sending a campaign delivers to the audience and records the outcome', async () => {
  const admin = await loginAs(await makeUser('admin'));
  await Subscriber.create({ email: 'reader1@test.com', status: 'subscribed' });
  await Subscriber.create({ email: 'reader2@test.com', status: 'subscribed' });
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

test('customer can chat with store admin support and view replies in real-time', async () => {
  const customerUser = await makeUser('customer', { name: 'Chat Shopper' });
  const customerToken = await loginAs(customerUser);
  const adminUser = await makeUser('admin', { name: 'Support Admin' });
  const adminToken = await loginAs(adminUser);

  // 1. Initial chat history is empty
  const initialRes = await api('/messages/mine', { token: customerToken });
  assert.equal(initialRes.status, 200);
  assert.equal(initialRes.data.messages.length, 0);

  // 2. Customer sends a chat message
  const sendRes = await api('/messages/chat', {
    token: customerToken,
    method: 'POST',
    body: { message: 'Hello, I have a question about delivery to Lahore.' },
  });
  assert.equal(sendRes.status, 201);
  const messageId = sendRes.data._id;

  // 3. Admin views message in inbox
  const staffMessagesRes = await api('/staff/messages', { token: adminToken });
  assert.equal(staffMessagesRes.status, 200);
  const found = staffMessagesRes.data.find((m) => m._id === messageId);
  assert.ok(found);

  // 4. Admin replies
  const replyRes = await api(`/staff/messages/${messageId}/reply`, {
    token: adminToken,
    method: 'POST',
    body: { body: 'Hi Chat Shopper! Delivery to Lahore usually takes 1-2 business days.' },
  });
  assert.equal(replyRes.status, 200);

  // 5. Customer fetches chat history and sees the staff reply
  const updatedRes = await api('/messages/mine', { token: customerToken });
  assert.equal(updatedRes.status, 200);
  assert.equal(updatedRes.data.messages.length, 1);
  assert.equal(updatedRes.data.messages[0].replies.length, 1);
  assert.equal(
    updatedRes.data.messages[0].replies[0].body,
    'Hi Chat Shopper! Delivery to Lahore usually takes 1-2 business days.',
  );
});

test('resumable campaign resumes sending and skips already sent recipients on restart', async () => {
  await Subscriber.deleteMany({});
  await Subscriber.create({ email: 'resume1@test.com', status: 'subscribed' });
  await Subscriber.create({ email: 'resume2@test.com', status: 'subscribed' });
  await Subscriber.create({ email: 'resume3@test.com', status: 'subscribed' });

  const c = await Campaign.create({
    name: 'Interrupted Campaign',
    subject: 'Interrupted Subject',
    body: 'Test body for restart test.',
    segment: 'subscribers',
    status: 'sending',
    sentEmails: ['resume1@test.com'], // recipient 1 was already emailed before restart
    stats: { recipients: 3, sent: 1, failed: 0 },
  });

  const { resumeSendingCampaigns } = await import('../src/services/campaign.service.js');
  await resumeSendingCampaigns();

  for (let i = 0; i < 30; i += 1) {
    const updated = await Campaign.findById(c._id);
    if (updated.status === 'sent') break;
    await new Promise((r) => setTimeout(r, 100));
  }

  const finished = await Campaign.findById(c._id);
  assert.equal(finished.status, 'sent');
  assert.equal(finished.stats.sent, 3);
  assert.ok(finished.sentEmails.includes('resume1@test.com'));
  assert.ok(finished.sentEmails.includes('resume2@test.com'));
  assert.ok(finished.sentEmails.includes('resume3@test.com'));
});

test('notifications target roles with $in and models define proper TTL indexes', async () => {
  const { Notification } = await import('../src/models/Notification.model.js');
  const { notify } = await import('../src/services/notification.service.js');
  const { ROLES } = await import('../src/constants/roles.js');

  await notify({
    role: ROLES.SUPER_ADMIN,
    type: 'system',
    title: 'Super Admin Alert',
    body: 'Notice for super admin only',
  });

  const note = await Notification.findOne({ title: 'Super Admin Alert' });
  assert.ok(note);
  assert.equal(note.role, ROLES.SUPER_ADMIN);

  // Schema TTL check
  const notifIndexes = Notification.schema.indexes();
  const notifTtl = notifIndexes.find(([f, o]) => f.createdAt === 1 && o?.expireAfterSeconds === 60 * 24 * 60 * 60);
  assert.ok(notifTtl, 'Notification schema must have 60-day TTL');

  const { AutomationRun } = await import('../src/models/AutomationRun.model.js');
  const autoTtl = AutomationRun.schema.indexes().find(([f, o]) => f.createdAt === 1 && o?.expireAfterSeconds === 30 * 24 * 60 * 60);
  assert.ok(autoTtl, 'AutomationRun schema must have 30-day TTL');
});

test('deploy scripts and docker compose enforce secure configuration', async () => {
  const repoRoot = fs.existsSync(path.resolve('deploy.sh')) ? path.resolve('.') : path.resolve('..');
  const deployScript = await fs.promises.readFile(path.resolve(repoRoot, 'deploy.sh'), 'utf8');
  assert.ok(deployScript.includes('JWT_ACCESS_SECRET='), 'deploy.sh must generate JWT secrets');

  const dockerCompose = await fs.promises.readFile(path.resolve(repoRoot, 'docker-compose.yml'), 'utf8');
  assert.ok(
    dockerCompose.includes('127.0.0.1:${SERVER_HOST_PORT:-5007}:5000') || dockerCompose.includes('127.0.0.1:5007:5000'),
    'docker-compose.yml must publish server to 127.0.0.1:5007:5000',
  );

  const dockerComposeDb = await fs.promises.readFile(path.resolve(repoRoot, 'docker-compose.db.yml'), 'utf8');
  assert.ok(
    dockerComposeDb.includes('127.0.0.1:${MONGO_HOST_PORT:-27019}:27017') ||
      dockerComposeDb.includes('127.0.0.1:27019:27017'),
    'docker-compose.db.yml must bind mongo to 127.0.0.1',
  );
  assert.ok(dockerComposeDb.includes('MONGO_INITDB_ROOT_USERNAME'), 'docker-compose.db.yml must configure root auth');

  const dockerDeploy = await fs.promises.readFile(path.resolve(repoRoot, 'deploy-docker.sh'), 'utf8');
  assert.ok(dockerDeploy.includes('MONGO_ROOT_PASSWORD='), 'deploy-docker.sh must generate MONGO_ROOT_PASSWORD');

  // Verify change detection on main
  assert.ok(deployScript.includes('Nothing to deploy'), 'deploy.sh must handle no-op deployments when main has no changes');
  assert.ok(dockerDeploy.includes('Nothing committed to deploy'), 'deploy-docker.sh must handle no-op deployments when main has no changes');

  // Verify backend server deployment happens before frontend build so API is not delayed
  const pm2Idx = deployScript.indexOf('pm2 reload ecosystem.config.cjs');
  const buildIdx = deployScript.indexOf('npm run build -w client');
  assert.ok(pm2Idx !== -1 && buildIdx !== -1 && pm2Idx < buildIdx, 'deploy.sh must deploy backend server before building frontend');

  const dryRunIdx = deployScript.indexOf('if [ "$DRY_RUN" -eq 1 ]; then');
  const nginxInstallIdx = deployScript.indexOf('    install_nginx_config');
  const nginxValidateIdx = deployScript.indexOf('nginx -t');
  const nginxRestoreIdx = deployScript.indexOf('restore_nginx_config', nginxValidateIdx);
  const nginxValidationFailureIdx = deployScript.indexOf('Nginx config validation failed', nginxValidateIdx);
  const nginxReloadIdx = deployScript.indexOf('systemctl reload nginx');
  assert.ok(dryRunIdx !== -1 && nginxInstallIdx > dryRunIdx, 'dry-run must exit before nginx installation runs');
  assert.ok(deployScript.includes('deploy/nginx/$DOMAIN.conf'), 'deploy.sh must install the domain nginx config from the repository');
  assert.ok(nginxValidateIdx !== -1 && nginxReloadIdx > nginxValidateIdx, 'nginx config must be validated before reload');
  assert.ok(
    nginxRestoreIdx > nginxValidateIdx && nginxValidationFailureIdx > nginxRestoreIdx && nginxReloadIdx > nginxValidationFailureIdx,
    'invalid nginx config must restore the prior file and skip reload',
  );
});

test('newsletter subscription requires double opt-in confirmation (SRV-012)', async () => {
  const email = `doubleoptin_${Date.now()}@test.com`;

  // 1. Initial subscribe sets status to pending
  const subRes = await api('/newsletter/subscribe', { method: 'POST', body: { email } });
  assert.equal(subRes.status, 200);
  assert.equal(subRes.data.status, 'pending');

  let sub = await Subscriber.findOne({ email });
  assert.ok(sub);
  assert.equal(sub.status, 'pending');
  assert.ok(sub.confirmToken);

  // 2. Pending subscribers are NOT in the active campaign audience
  const foundBefore = (await Subscriber.find({ status: 'subscribed', email })).length;
  assert.equal(foundBefore, 0);

  // 3. Confirming with invalid token fails
  const badConfirm = await api('/newsletter/confirm/invalid-token-12345', { method: 'POST' });
  assert.equal(badConfirm.status, 400);

  // 4. Confirming with correct token transitions status to subscribed
  const confirmRes = await api(`/newsletter/confirm/${sub.confirmToken}`, { method: 'POST' });
  assert.equal(confirmRes.status, 200);

  sub = await Subscriber.findOne({ email });
  assert.equal(sub.status, 'subscribed');
  assert.ok(sub.confirmedAt);
  assert.ok(!sub.confirmToken);

  // 5. Unsubscribe transitions to unsubscribed
  const unSubRes = await api(`/newsletter/unsubscribe/s.${sub.unsubscribeToken}`, { method: 'POST' });
  assert.equal(unSubRes.status, 200);
  sub = await Subscriber.findOne({ email });
  assert.equal(sub.status, 'unsubscribed');

  // 6. Re-subscribing an unsubscribed email must require fresh confirmation (never straight to subscribed)
  const resubRes = await api('/newsletter/subscribe', { method: 'POST', body: { email } });
  assert.equal(resubRes.status, 200);
  assert.equal(resubRes.data.status, 'pending');

  sub = await Subscriber.findOne({ email });
  assert.equal(sub.status, 'pending');
  assert.ok(sub.confirmToken);
});



