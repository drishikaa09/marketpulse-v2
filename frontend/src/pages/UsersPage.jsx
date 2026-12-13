import { useEffect, useState } from 'react';
import {
  createUserRequest,
  deactivateUserRequest,
  getUsersPageRequest,
  updateUserRequest,
} from '../api/usersApi';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  Table,
} from '../components/ui';
import { useAuth } from '../context/authContext';
import { formatRoleLabel } from '../utils/roles';

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin' },
  { value: 'sales_manager', label: 'Sales Manager' },
  { value: 'sales_representative', label: 'Sales Representative' },
  { value: 'marketing_manager', label: 'Marketing Manager' },
];

const INITIAL_CREATE = {
  name: '',
  email: '',
  password: '',
  role: 'sales_representative',
};

const UsersPage = () => {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [showCreate, setShowCreate] = useState(false);
  const [createValues, setCreateValues] = useState(INITIAL_CREATE);
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [editValues, setEditValues] = useState({ name: '', email: '', role: '', isActive: true });
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deactivateUserId, setDeactivateUserId] = useState('');
  const [deactivateError, setDeactivateError] = useState('');
  const [deactivating, setDeactivating] = useState(false);

  useEffect(() => {
    let active = true;
    getUsersPageRequest({ page, limit: 20 })
      .then((data) => {
        if (!active) return;
        setUsers(Array.isArray(data.users) ? data.users : []);
        setPagination({
          page: data.pagination?.page || page,
          pages: data.pagination?.pages || 1,
          total: data.pagination?.total || data.users?.length || 0,
        });
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load users.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, reloadNonce]);

  const handleCreate = async (event) => {
    event.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      await createUserRequest({
        name: createValues.name.trim(),
        email: createValues.email.trim(),
        password: createValues.password,
        role: createValues.role,
      });
      setCreateValues(INITIAL_CREATE);
      setShowCreate(false);
      setLoading(true);
      setReloadNonce((prev) => prev + 1);
    } catch (err) {
      setCreateError(err.message || 'Unable to create user.');
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (target) => {
    setEditingUser(target);
    setEditValues({
      name: target.name,
      email: target.email,
      role: target.role,
      isActive: target.isActive,
    });
    setEditError('');
  };

  const handleEdit = async (event) => {
    event.preventDefault();
    setEditError('');
    setSavingEdit(true);
    try {
      await updateUserRequest(editingUser.id, {
        name: editValues.name.trim(),
        email: editValues.email.trim(),
        role: editValues.role,
        isActive: editValues.isActive,
      });
      setEditingUser(null);
      setLoading(true);
      setReloadNonce((prev) => prev + 1);
    } catch (err) {
      setEditError(err.message || 'Unable to update user.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeactivate = async () => {
    setDeactivateError('');
    setDeactivating(true);
    try {
      await deactivateUserRequest(deactivateUserId);
      setDeactivateUserId('');
      setLoading(true);
      setReloadNonce((prev) => prev + 1);
    } catch (err) {
      setDeactivateError(err.message || 'Unable to deactivate user.');
    } finally {
      setDeactivating(false);
    }
  };

  const columns = [
    { key: 'name', header: 'Name', render: (target) => <span className="font-medium text-slate-900">{target.name}</span> },
    { key: 'email', header: 'Email' },
    {
      key: 'role',
      header: 'Role',
      render: (target) => <Badge variant="indigo">{formatRoleLabel(target.role)}</Badge>,
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (target) => (
        <Badge variant={target.isActive ? 'emerald' : 'neutral'}>
          {target.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (target) => (
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => startEdit(target)}>Edit</Button>
          {target.id !== currentUser?.id && target.isActive ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setDeactivateUserId(target.id);
                setDeactivateError('');
              }}
            >
              Deactivate
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Users</h1>
          <p className="mt-1 text-sm text-slate-600">Manage application users and roles.</p>
        </div>
        <Button variant={showCreate ? 'secondary' : 'primary'} onClick={() => setShowCreate((prev) => !prev)}>
          {showCreate ? 'Close form' : 'Add user'}
        </Button>
      </div>

      {showCreate ? (
        <Card title="Create user">
          {createError ? <ErrorState title="Could not create user" message={createError} /> : null}
          <form onSubmit={handleCreate} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input label="Name" value={createValues.name} onChange={(event) => setCreateValues((prev) => ({ ...prev, name: event.target.value }))} required />
            <Input label="Email" type="email" value={createValues.email} onChange={(event) => setCreateValues((prev) => ({ ...prev, email: event.target.value }))} required />
            <Input label="Password" type="password" autoComplete="new-password" value={createValues.password} onChange={(event) => setCreateValues((prev) => ({ ...prev, password: event.target.value }))} required />
            <Select label="Role" options={ROLE_OPTIONS} value={createValues.role} onChange={(event) => setCreateValues((prev) => ({ ...prev, role: event.target.value }))} />
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" loading={creating}>Create user</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {editingUser ? (
        <Card title="Edit user" subtitle="Only user name, email, role and active status can be changed.">
          {editError ? <ErrorState title="Could not update user" message={editError} /> : null}
          <form onSubmit={handleEdit} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input label="Name" value={editValues.name} onChange={(event) => setEditValues((prev) => ({ ...prev, name: event.target.value }))} required />
            <Input label="Email" type="email" value={editValues.email} onChange={(event) => setEditValues((prev) => ({ ...prev, email: event.target.value }))} required />
            <Select label="Role" options={ROLE_OPTIONS} value={editValues.role} onChange={(event) => setEditValues((prev) => ({ ...prev, role: event.target.value }))} />
            <Select
              label="Status"
              options={[{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }]}
              value={String(editValues.isActive)}
              onChange={(event) => setEditValues((prev) => ({ ...prev, isActive: event.target.value === 'true' }))}
            />
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingUser(null)}>Cancel</Button>
              <Button type="submit" loading={savingEdit}>Save changes</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {deactivateUserId ? (
        <Card title="Deactivate user" subtitle="This account will no longer be able to sign in.">
          {deactivateError ? <ErrorState title="Could not deactivate user" message={deactivateError} /> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeactivateUserId('')}>Cancel</Button>
            <Button variant="danger" loading={deactivating} onClick={handleDeactivate}>Deactivate user</Button>
          </div>
        </Card>
      ) : null}

      <Card title="User directory" subtitle={`${pagination.total} users`}>
        {loading ? (
          <LoadingState label="Loading users..." />
        ) : error ? (
          <ErrorState title="Unable to load users" message={error} onRetry={() => setReloadNonce((prev) => prev + 1)} />
        ) : users.length === 0 ? (
          <EmptyState title="No users found" description="Create the first application user." />
        ) : (
          <div className="space-y-3">
            <Table columns={columns} rows={users} rowKey="id" />
            <div className="flex items-center justify-between text-sm text-slate-600">
              <span>Page {pagination.page} of {pagination.pages}</span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((prev) => prev - 1)}>Previous</Button>
                <Button variant="secondary" size="sm" disabled={page >= pagination.pages} onClick={() => setPage((prev) => prev + 1)}>Next</Button>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

export default UsersPage;
