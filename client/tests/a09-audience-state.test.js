import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audienceCountMessage, canSendCampaign } from '../src/features/marketing/audienceState.js';

test('audience query errors never appear as zero recipients and cannot enable sending', () => {
  const errored = { isPending: false, isError: true, data: undefined };
  assert.equal(audienceCountMessage(errored), 'Audience count unavailable');
  assert.equal(canSendCampaign(errored), false);
  assert.equal(canSendCampaign({ isPending: false, isError: true, data: 4 }), false);
  assert.equal(canSendCampaign(undefined), false);
});

test('campaign sending requires a resolved positive audience count', () => {
  const pending = { isPending: true, isError: false, data: 4 };
  assert.equal(audienceCountMessage({ isPending: true, isError: false, data: undefined }), 'Counting…');
  assert.equal(canSendCampaign(pending), false);
  assert.equal(canSendCampaign({ isPending: false, isError: false, data: 0 }), false);
  assert.equal(canSendCampaign({ isPending: false, isError: false, data: 4 }), true);
  assert.equal(canSendCampaign(0), false);
  assert.equal(canSendCampaign(4), true);
});
