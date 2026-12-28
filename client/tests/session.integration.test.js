import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { Provider } from 'react-redux';

const vite = await createServer({ configFile: 'client/vite.config.js', root: 'client', server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
after(() => vite.close());
const { store } = await vite.ssrLoadModule('/src/app/store.js');
const { api } = await vite.ssrLoadModule('/src/lib/api.js');
const { bootstrapSession, clearCredentials } = await vite.ssrLoadModule('/src/features/auth/authSlice.js');
const SessionStatus = (await vite.ssrLoadModule('/src/features/auth/components/SessionStatus.jsx')).default;
const render = () => renderToString(React.createElement(Provider, { store }, React.createElement(SessionStatus)));

for (const status of [401, 429, 500]) {
  test(`bootstrap ${status} sets session state`, async () => {
    store.dispatch(clearCredentials());
    let calls = 0;
    api.defaults.adapter = async (config) => {
      calls++;
      throw Object.assign(new Error('HTTP failure'), { config, response: { status, data: {} } });
    };
    await store.dispatch(bootstrapSession());
    assert.equal(calls, 1);
    assert.equal(store.getState().auth.isAuthReady, status === 401);
    assert.equal(store.getState().auth.sessionError, status !== 401);
    if (status !== 401) assert.match(render(), /could not verify your session/);
    else assert.equal(store.getState().auth.user, null);
  });
}
test('cookie-backed session restores credentials', async () => {
  store.dispatch(clearCredentials());
  let calls = 0;
  api.defaults.adapter = async (config) => {
    calls++;
    assert.equal(config.withCredentials, true);
    return { config, status: 200, statusText: 'OK', headers: {}, data: { data: { accessToken: 'example', user: { id: 'user1', role: 'customer' } } } };
  };
  await store.dispatch(bootstrapSession());
  assert.equal(calls, 1);
  assert.equal(store.getState().auth.user.id, 'user1');
  assert.equal(store.getState().auth.isAuthReady, true);
  assert.equal(store.getState().auth.sessionError, false);
});


test('temporary failure preserves an existing user and manual retry restores the session', async () => {
  const user = { id: 'user2', role: 'customer' };
  store.dispatch({ type: 'auth/setCredentials', payload: { accessToken: 'old', user } });
  let calls = 0;
  api.defaults.adapter = async (config) => {
    calls++;
    if (calls === 1) throw Object.assign(new Error('busy'), { config, response: { status: 429, data: {} } });
    return { config, status: 200, statusText: 'OK', headers: {}, data: { data: { accessToken: 'new', user } } };
  };
  await store.dispatch(bootstrapSession());
  assert.equal(store.getState().auth.user.id, 'user2');
  assert.equal(store.getState().auth.isAuthReady, false);
  assert.match(render(), /Try again/);
  await store.dispatch(bootstrapSession());
  assert.equal(store.getState().auth.accessToken, 'new');
  assert.equal(store.getState().auth.isAuthReady, true);
  assert.equal(calls, 2);
});
