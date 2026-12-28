// Ignore settings that arrive after checkout has unmounted.
export function loadCheckoutSettings(api, setSettings) {
  let active = true;
  api.get('/settings/public').then((res) => {
    if (active && res.data?.data) setSettings(res.data.data);
  }).catch((err) => {
    console.warn('Could not load public store settings:', err.message);
  });
  return () => { active = false; };
}
