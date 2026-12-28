import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audienceQueryParams } from '../src/features/marketing/queryParams.js';

test('campaign audience segment is serialized as an API query parameter', () => {
  assert.deepEqual(audienceQueryParams('all'), { segment: 'all' });
});
