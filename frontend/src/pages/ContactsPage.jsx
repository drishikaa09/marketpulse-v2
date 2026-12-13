import { useEffect, useState } from 'react';
import { getCompaniesRequest } from '../api/companiesApi';
import {
  createContactRequest,
  deleteContactRequest,
  getContactsRequest,
  updateContactRequest,
} from '../api/contactsApi';
import {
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

const INITIAL_FORM = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  designation: '',
  companyId: '',
};

const ContactsPage = () => {
  const { user } = useAuth();
  const canCreate = user?.role === 'admin' ||
    user?.role === 'sales_manager' ||
    user?.role === 'sales_representative';

  const [contacts, setContacts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [formValues, setFormValues] = useState(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [editingContact, setEditingContact] = useState(null);
  const [editValues, setEditValues] = useState(INITIAL_FORM);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingContactId, setDeletingContactId] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => setAppliedSearch(search.trim()), 400);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    let active = true;
    Promise.all([
      getContactsRequest(appliedSearch ? { search: appliedSearch } : {}),
      getCompaniesRequest({ limit: 100 }),
    ])
      .then(([contactRows, companyResult]) => {
        if (!active) return;
        setContacts(Array.isArray(contactRows) ? contactRows : []);
        setCompanies(Array.isArray(companyResult.data) ? companyResult.data : []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load contacts.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadNonce, appliedSearch]);

  const companyNameById = Object.fromEntries(
    companies.map((company) => [company.id, company.name])
  );

  const handleChange = (field) => (event) => {
    setFormValues((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const validate = () => {
    const errors = {};
    if (!formValues.firstName.trim()) errors.firstName = 'First name is required.';
    if (!formValues.lastName.trim()) errors.lastName = 'Last name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formValues.email.trim())) {
      errors.email = 'A valid email is required.';
    }
    if (!formValues.companyId) errors.companyId = 'Company is required.';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setCreateError('');
    if (!validate()) return;

    const payload = {
      firstName: formValues.firstName.trim(),
      lastName: formValues.lastName.trim(),
      email: formValues.email.trim(),
      companyId: formValues.companyId,
    };
    if (formValues.phone.trim()) payload.phone = formValues.phone.trim();
    if (formValues.designation.trim()) payload.designation = formValues.designation.trim();

    setCreating(true);
    try {
      await createContactRequest(payload);
      setFormValues(INITIAL_FORM);
      setFormErrors({});
      setShowForm(false);
      setLoading(true);
      setReloadNonce((prev) => prev + 1);
    } catch (err) {
      setCreateError(err.message || 'Unable to create contact.');
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (contact) => {
    setEditingContact(contact);
    setEditValues({
      firstName: contact.firstName || '',
      lastName: contact.lastName || '',
      email: contact.email || '',
      phone: contact.phone || '',
      designation: contact.designation || '',
      companyId: contact.companyId || '',
    });
    setEditError('');
  };

  const handleEdit = async (event) => {
    event.preventDefault();
    setEditError('');
    if (!editValues.firstName.trim() || !editValues.lastName.trim()) {
      setEditError('First name and last name are required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editValues.email.trim())) {
      setEditError('A valid email is required.');
      return;
    }
    setSavingEdit(true);
    try {
      await updateContactRequest(editingContact.id, {
        firstName: editValues.firstName.trim(),
        lastName: editValues.lastName.trim(),
        email: editValues.email.trim(),
        phone: editValues.phone.trim(),
        designation: editValues.designation.trim(),
      });
      setEditingContact(null);
      setLoading(true);
      setReloadNonce((prev) => prev + 1);
    } catch (err) {
      setEditError(err.message || 'Unable to update contact.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    setDeleteError('');
    setDeleting(true);
    try {
      await deleteContactRequest(deletingContactId);
      setDeletingContactId('');
      setLoading(true);
      setReloadNonce((prev) => prev + 1);
    } catch (err) {
      setDeleteError(err.message || 'Unable to delete contact.');
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'Contact',
      render: (contact) => (
        <div>
          <div className="font-medium text-slate-900">
            {contact.firstName} {contact.lastName}
          </div>

          <Card title="Search" subtitle="Search by name or email">
            <Input
              label="Search contacts"
              placeholder="Name or email"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </Card>
          <div className="text-xs text-slate-500">{contact.designation || '—'}</div>
        </div>
      ),
    },
    { key: 'email', header: 'Email' },
    { key: 'phone', header: 'Phone' },
    {
      key: 'companyId',
      header: 'Company',
      render: (contact) => companyNameById[contact.companyId] || '—',
    },
    ...(canCreate
      ? [{
          key: 'actions',
          header: 'Actions',
          render: (contact) => (
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => startEdit(contact)}>
                Edit
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDeletingContactId(contact.id);
                  setDeleteError('');
                }}
              >
                Delete
              </Button>
            </div>
          ),
        }]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Contacts</h1>
          <p className="mt-1 text-sm text-slate-600">
            People associated with your accessible companies.
          </p>
        </div>
        {canCreate ? (
          <Button
            variant={showForm ? 'secondary' : 'primary'}
            onClick={() => {
              setShowForm((prev) => !prev);
              setCreateError('');
            }}
          >
            {showForm ? 'Close form' : 'Add contact'}
          </Button>
        ) : null}
      </div>

      {canCreate && showForm ? (
        <Card title="Create contact" subtitle="The contact will belong to the selected company.">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {createError ? (
              <ErrorState title="Could not create contact" message={createError} />
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                label="First name"
                value={formValues.firstName}
                onChange={handleChange('firstName')}
                error={formErrors.firstName}
                required
              />
              <Input
                label="Last name"
                value={formValues.lastName}
                onChange={handleChange('lastName')}
                error={formErrors.lastName}
                required
              />
              <Input
                label="Email"
                type="email"
                value={formValues.email}
                onChange={handleChange('email')}
                error={formErrors.email}
                required
              />
              <Input
                label="Phone"
                value={formValues.phone}
                onChange={handleChange('phone')}
              />
              <Input
                label="Designation"
                value={formValues.designation}
                onChange={handleChange('designation')}
              />
              <Select
                label="Company"
                placeholder="Select a company"
                options={companies.map((company) => ({
                  value: company.id,
                  label: company.name,
                }))}
                value={formValues.companyId}
                onChange={handleChange('companyId')}
                error={formErrors.companyId}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setShowForm(false);
                  setCreateError('');
                }}
              >
                Cancel
              </Button>
              <Button type="submit" loading={creating}>Save contact</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {editingContact ? (
        <Card title="Edit contact" subtitle="Company ownership is not changed here.">
          {editError ? <ErrorState title="Could not update contact" message={editError} /> : null}
          <form onSubmit={handleEdit} noValidate className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                label="First name"
                value={editValues.firstName}
                onChange={(event) =>
                  setEditValues((prev) => ({ ...prev, firstName: event.target.value }))
                }
                required
              />
              <Input
                label="Last name"
                value={editValues.lastName}
                onChange={(event) =>
                  setEditValues((prev) => ({ ...prev, lastName: event.target.value }))
                }
                required
              />
              <Input
                label="Email"
                type="email"
                value={editValues.email}
                onChange={(event) =>
                  setEditValues((prev) => ({ ...prev, email: event.target.value }))
                }
                required
              />
              <Input
                label="Phone"
                value={editValues.phone}
                onChange={(event) =>
                  setEditValues((prev) => ({ ...prev, phone: event.target.value }))
                }
              />
              <Input
                label="Designation"
                value={editValues.designation}
                onChange={(event) =>
                  setEditValues((prev) => ({ ...prev, designation: event.target.value }))
                }
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingContact(null)}>Cancel</Button>
              <Button type="submit" loading={savingEdit}>Save changes</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {deletingContactId ? (
        <Card title="Delete contact" subtitle="This action cannot be undone.">
          {deleteError ? <ErrorState title="Could not delete contact" message={deleteError} /> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeletingContactId('')}>Cancel</Button>
            <Button variant="danger" loading={deleting} onClick={handleDelete}>Delete contact</Button>
          </div>
        </Card>
      ) : null}

      <Card
        title="Contact directory"
        subtitle={`${contacts.length} ${contacts.length === 1 ? 'contact' : 'contacts'} found`}
      >
        {loading ? (
          <LoadingState label="Loading contacts..." />
        ) : error ? (
          <ErrorState
            title="Unable to load contacts"
            message={error}
            onRetry={() => {
              setLoading(true);
              setReloadNonce((prev) => prev + 1);
            }}
          />
        ) : contacts.length === 0 ? (
          <EmptyState
            title="No contacts yet"
            description="Add the first contact for a company."
            action={
              canCreate ? (
                <Button size="sm" onClick={() => setShowForm(true)}>Add contact</Button>
              ) : null
            }
          />
        ) : (
          <Table columns={columns} rows={contacts} rowKey="id" />
        )}
      </Card>
    </div>
  );
};

export default ContactsPage;
