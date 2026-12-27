import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';
import { Button, Card, Input, Toggle } from '@/components/ui';
import PasswordInput from '@/features/auth/components/PasswordInput';
import { api, getErrorMessage, getFieldErrors } from '@/lib/api';
import { selectCurrentUser, setCredentials, setUser } from '@/features/auth/authSlice';
import SocialAuthButtons from '@/features/auth/components/SocialAuthButtons';

export default function ProfilePage() {
  const dispatch = useDispatch();
  const user = useSelector(selectCurrentUser);

  const [profile, setProfile] = useState({ name: user.name, phone: user.phone || '' });
  const [marketing, setMarketing] = useState(Boolean(user.marketingOptIn));
  const [profileErrors, setProfileErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [changing, setChanging] = useState(false);

  const saveProfile = async (e) => {
    e.preventDefault();
    setProfileErrors({});
    setSaving(true);
    try {
      const { data } = await api.patch('/account/profile', { name: profile.name, phone: profile.phone || undefined, marketingOptIn: marketing });
      dispatch(setUser(data.data.user));
      toast.success('Profile updated');
    } catch (err) {
      const f = getFieldErrors(err);
      Object.keys(f).length ? setProfileErrors(f) : toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPwErrors({});
    setChanging(true);
    try {
      const { data } = await api.post('/auth/change-password', pw);
      dispatch(setCredentials({ accessToken: data.data.accessToken, user: data.data.user }));
      setPw({ currentPassword: '', newPassword: '' });
      toast.success('Password updated. Other devices were signed out');
    } catch (err) {
      const f = getFieldErrors(err);
      setPwErrors(Object.keys(f).length ? f : { currentPassword: getErrorMessage(err) });
    } finally {
      setChanging(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card as="section" aria-labelledby="prof-h">
        <h2 id="prof-h" className="font-serif text-xl font-bold text-forest">Profile</h2>
        <form onSubmit={saveProfile} className="mt-4 space-y-4" noValidate>
          <Input label="Full name" value={profile.name} onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} error={profileErrors.name} required />
          <Input label="Email" value={user.email} disabled hint="Contact support to change your email" />
          <Input label="Phone" type="tel" value={profile.phone} onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))} error={profileErrors.phone} />
          <Toggle label="Marketing emails" description="New arrivals, offers and reminders. Order updates are always sent." checked={marketing} onChange={setMarketing} />
          <Button type="submit" loading={saving}>Save changes</Button>
        </form>
      </Card>

      {/* Existing customers must authenticate before connecting a provider with the same email. */}
      {user.role === 'customer' && <Card as="section" aria-labelledby="providers-h">
        <h2 id="providers-h" className="font-serif text-xl font-bold text-forest">Connected sign-in</h2>
        <p className="mt-2 text-sm text-ink-muted">Connect a provider that uses the same email as your store account.</p>
        <div className="mt-4">
          <SocialAuthButtons
            linking
            connectedProviders={user.connectedProviders || []}
            onError={(message) => { if (message) toast.error(message); }}
            onSuccess={(data) => {
              if (data?.user) dispatch(setUser(data.user));
              toast.success('Sign-in provider connected');
            }}
          />
        </div>
      </Card>}

      <Card as="section" aria-labelledby="pw-h">
        <h2 id="pw-h" className="font-serif text-xl font-bold text-forest">Change password</h2>
        <form onSubmit={changePassword} className="mt-4 space-y-4" noValidate>
          <PasswordInput label="Current password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))} error={pwErrors.currentPassword} required />
          <PasswordInput label="New password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))} error={pwErrors.newPassword} required />
          <Button type="submit" variant="outline" loading={changing}>Update password</Button>
        </form>
      </Card>
    </div>
  );
}
