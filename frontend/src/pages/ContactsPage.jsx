import { useEffect, useState } from 'react';
import { getCompaniesRequest } from '../api/companiesApi';
import { createContactRequest, getContactsRequest } from '../api/contactsApi';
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

  useEffect(() => {
    let active = true;
    Promise.all([
      getContactsRequest(),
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
  }, [reloadNonce]);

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

  const columns = [
    {
      key: 'name',
      header: 'Contact',
      render: (contact) => (
        <div>
          <div className="font-medium text-slate-900">
            {contact.firstName} {contact.lastName}
          </div>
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
