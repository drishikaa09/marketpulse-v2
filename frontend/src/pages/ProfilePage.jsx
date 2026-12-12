import { useEffect, useState } from 'react';
import {
  changePasswordRequest,
  getProfileRequest,
  updateProfileRequest,
} from '../api/usersApi';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Input,
  LoadingState,
} from '../components/ui';
import { useAuth } from '../context/authContext';
import { formatRoleLabel } from '../utils/roles';
import { useToast } from '../components/toastContext';

const ProfilePage = () => {
  const toast = useToast();
  const { user, token, updateUser } = useAuth();
  const [profile, setProfile] = useState(user);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [name, setName] = useState(user?.name || '');
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  const [passwordValues, setPasswordValues] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    let active = true;
    getProfileRequest()
      .then((data) => {
        if (!active) return;
        setProfile(data);
        setName(data.name || '');
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleProfile = async (event) => {
    event.preventDefault();
    setProfileError('');
    setProfileSuccess('');
    if (!name.trim()) {
      setProfileError('Name is required.');
      return;
    }
    setSaving(true);
    try {
      const updated = await updateProfileRequest({ name: name.trim() });
      setProfile(updated);
      updateUser(updated);
      setProfileSuccess('Profile updated');
      toast.success('Profile updated');
    } catch (err) {
      setProfileError(err.message || 'Unable to update profile.');
      toast.error(err.message || 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handlePassword = async (event) => {
    event.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');
    if (passwordValues.newPassword !== passwordValues.confirmPassword) {
      setPasswordError('New password and confirmation must match.');
      return;
    }
    setSavingPassword(true);
    try {
      await changePasswordRequest({
        currentPassword: passwordValues.currentPassword,
        newPassword: passwordValues.newPassword,
      });
      setPasswordValues({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordSuccess('Password changed');
      toast.success('Password changed');
    } catch (err) {
      setPasswordError(err.message || 'Unable to change password.');
      toast.error(err.message || 'Unable to change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading) return <LoadingState label="Loading profile..." />;
  if (error) return <ErrorState title="Unable to load profile" message={error} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Profile</h1>
        <p className="mt-1 text-sm text-slate-600">Manage your account details and password.</p>
      </div>

      <Card title="Account" subtitle="Your email and role are read-only.">
        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-slate-500">Name</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900">{profile?.name || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Email</dt>
            <dd className="mt-1 text-sm text-slate-900">{profile?.email || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Role</dt>
            <dd className="mt-1"><Badge variant="indigo">{formatRoleLabel(profile?.role)}</Badge></dd>
          </div>
        </dl>
      </Card>

      <Card title="Edit profile">
        {profileError ? <ErrorState title="Could not update profile" message={profileError} /> : null}
        {profileSuccess ? (
          <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {profileSuccess}
          </p>
        ) : null}
        <form onSubmit={handleProfile} className="mt-4 space-y-4">
          <Input label="Name" value={name} onChange={(event) => setName(event.target.value)} required />
          <div className="flex justify-end">
            <Button type="submit" loading={saving}>Save name</Button>
          </div>
        </form>
      </Card>

      <Card title="Change password">
        {passwordError ? <ErrorState title="Could not change password" message={passwordError} /> : null}
        {passwordSuccess ? (
          <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {passwordSuccess}
          </p>
        ) : null}
        <form onSubmit={handlePassword} className="mt-4 grid gap-3 sm:grid-cols-3">
          <Input
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={passwordValues.currentPassword}
            onChange={(event) => setPasswordValues((prev) => ({ ...prev, currentPassword: event.target.value }))}
            required
          />
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            value={passwordValues.newPassword}
            onChange={(event) => setPasswordValues((prev) => ({ ...prev, newPassword: event.target.value }))}
            required
          />
          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={passwordValues.confirmPassword}
            onChange={(event) => setPasswordValues((prev) => ({ ...prev, confirmPassword: event.target.value }))}
            required
          />
          <div className="sm:col-span-3 flex justify-end">
            <Button type="submit" loading={savingPassword}>Change password</Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

export default ProfilePage;
