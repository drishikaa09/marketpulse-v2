import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { getCompaniesRequest } from '../api/companiesApi';
import { getContactsRequest } from '../api/contactsApi';
import {
  addLeadNoteRequest,
  createLeadRequest,
  getLeadsRequest,
  updateLeadRequest,
  updateLeadStatusRequest,
} from '../api/leadsApi';
import { getUsersRequest } from '../api/usersApi';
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
import { LEAD_STATUSES } from '../utils/leadStatuses';

const STATUS_VARIANTS = {
  new: 'blue',
  contacted: 'amber',
  qualified: 'indigo',
  proposal: 'blue',
  negotiation: 'amber',
  converted: 'emerald',
  lost: 'rose',
};

const INITIAL_CREATE = {
  companyId: '',
  contactId: '',
  status: 'new',
  value: '',
  followUpDate: '',
  assignedTo: '',
};

const LeadsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const notificationLeadId = searchParams.get('leadId') || '';
  const canCreate = ['admin', 'sales_manager', 'sales_representative'].includes(user?.role);
  const canAssign = user?.role === 'admin' || user?.role === 'sales_manager';

  const [leads, setLeads] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [salesUsers, setSalesUsers] = useState([]);
  const [knownUsers, setKnownUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [showCreate, setShowCreate] = useState(false);
  const [createValues, setCreateValues] = useState(INITIAL_CREATE);
  const [createErrors, setCreateErrors] = useState({});
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingLeadId, setEditingLeadId] = useState('');
  const [editValues, setEditValues] = useState({
    contactId: '',
    status: 'new',
    value: '',
    followUpDate: '',
  });
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [statusError, setStatusError] = useState('');
  const [noteLeadId, setNoteLeadId] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteError, setNoteError] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSuccess, setNoteSuccess] = useState('');
  const [notesPanelLeadId, setNotesPanelLeadId] = useState('');
  const noteFormRef = useRef(null);
  const noteTextareaRef = useRef(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [leadRows, companyResult, contactRows] = await Promise.all([
          getLeadsRequest(),
          getCompaniesRequest({ limit: 100 }),
          getContactsRequest(),
        ]);
        if (!active) return;
        setLeads(Array.isArray(leadRows) ? leadRows : []);
        setCompanies(Array.isArray(companyResult.data) ? companyResult.data : []);
        setContacts(Array.isArray(contactRows) ? contactRows : []);

        if (user?.role === 'admin') {
          try {
            const users = await getUsersRequest({ limit: 100 });
            if (active) {
              setSalesUsers(users.filter((item) => item.role === 'sales_representative'));
              setKnownUsers(users);
            }
          } catch (err) {
            if (active) setStatusError(err.message || 'Unable to load assigned representatives.');
          }
        }
        setError('');
      } catch (err) {
        if (!active) return;
        setError(err.message || 'Failed to load leads.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [reloadNonce, user?.role]);

  const companyNameById = Object.fromEntries(companies.map((item) => [item.id, item.name]));
  const repNameById = Object.fromEntries(salesUsers.map((item) => [item.id, item.name]));
  const authorNameById = Object.fromEntries([
    ...knownUsers.map((item) => [item.id, item.name]),
    ...(user?.id ? [[user.id, user.name]].filter((item) => item[1]) : []),
  ]);
  const noteLead = leads.find((lead) => lead.id === noteLeadId);
  const notificationLead = leads.find((lead) => lead.id === notificationLeadId);
  const contactNameById = Object.fromEntries(
    contacts.map((item) => [item.id, `${item.firstName} ${item.lastName}`])
  );

  const createContacts = contacts.filter(
    (contact) => contact.companyId === createValues.companyId
  );

  const handleCreateChange = (field) => (event) => {
    setCreateValues((prev) => ({
      ...prev,
      [field]: event.target.value,
      ...(field === 'companyId' ? { contactId: '' } : {}),
    }));
  };

  const validateCreate = () => {
    const errors = {};
    if (!createValues.companyId) errors.companyId = 'Company is required.';
    if (createValues.value !== '' && (!Number.isFinite(Number(createValues.value)) || Number(createValues.value) < 0)) {
      errors.value = 'Lead value must be a non-negative number.';
    }
    if (!LEAD_STATUSES.some((item) => item.value === createValues.status)) {
      errors.status = 'Select a valid lead status.';
    }
    setCreateErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    setCreateError('');
    if (!validateCreate()) return;

    const payload = { companyId: createValues.companyId, status: createValues.status };
    if (createValues.contactId) payload.contactId = createValues.contactId;
    if (createValues.value !== '') payload.value = Number(createValues.value);
    if (createValues.followUpDate) {
      payload.followUpDate = new Date(createValues.followUpDate).toISOString();
    }
    if (canAssign && createValues.assignedTo) {
      payload.assignedTo = createValues.assignedTo;
    }

    setCreating(true);
    try {
      await createLeadRequest(payload);
      setCreateValues(INITIAL_CREATE);
      setCreateErrors({});
      setShowCreate(false);
      setLoading(true);
      setReloadNonce((prev) => prev + 1);
    } catch (err) {
      setCreateError(err.message || 'Unable to create lead.');
    } finally {
      setCreating(false);
    }
  };

  const canManageLead = (lead) =>
    user?.role === 'admin' ||
    user?.role === 'sales_manager' ||
    (user?.role === 'sales_representative' && lead.assignedTo === user.id);

  const startEdit = (lead) => {
    setEditingLeadId(lead.id);
    setEditError('');
    setEditValues({
      contactId: lead.contactId || '',
      status: lead.status,
      value: lead.value ?? '',
      followUpDate: lead.followUpDate
        ? new Date(lead.followUpDate).toISOString().slice(0, 16)
        : '',
    });
  };

  const handleEdit = async (event) => {
    event.preventDefault();
    setEditError('');
    const payload = {};
    if (editValues.contactId) payload.contactId = editValues.contactId;
    else payload.contactId = null;
    if (editValues.status) payload.status = editValues.status;
    if (editValues.value !== '') payload.value = Number(editValues.value);
    if (editValues.followUpDate) {
      payload.followUpDate = new Date(editValues.followUpDate).toISOString();
    } else {
      payload.followUpDate = null;
    }

    setSavingEdit(true);
    try {
      await updateLeadRequest(editingLeadId, payload);
      setEditingLeadId('');
      setLoading(true);
      setReloadNonce((prev) => prev + 1);
    } catch (err) {
      setEditError(err.message || 'Unable to update lead.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleStatusChange = async (leadId, status) => {
    setStatusError('');
    try {
      await updateLeadStatusRequest(leadId, status);
      setReloadNonce((prev) => prev + 1);
    } catch (err) {
      setStatusError(err.message || 'Unable to update lead status.');
    }
  };

  useEffect(() => {
    if (!noteLeadId) return;
    const frame = window.requestAnimationFrame(() => {
      noteFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      noteTextareaRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [noteLeadId]);

  useEffect(() => {
    if (!noteSuccess) return;
    const timeout = window.setTimeout(() => setNoteSuccess(''), 4000);
    return () => window.clearTimeout(timeout);
  }, [noteSuccess]);

  const handleNote = async (event) => {
    event.preventDefault();
    setNoteError('');
    setSavingNote(true);
    try {
      await addLeadNoteRequest(noteLeadId, noteText);
      setNoteText('');
      setNoteLeadId('');
      setNoteSuccess('Note added');
      setReloadNonce((prev) => prev + 1);
    } catch (err) {
      setNoteError(err.message || 'Unable to add note.');
    } finally {
      setSavingNote(false);
    }
  };

  const formatNoteDate = (value) => {
    if (!value) return 'Date unavailable';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Date unavailable';
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  };

  const columns = [
    {
      key: 'companyId',
      header: 'Company',
      render: (lead) => companyNameById[lead.companyId] || '—',
    },
    {
      key: 'contactId',
      header: 'Contact',
      render: (lead) => contactNameById[lead.contactId] || '—',
    },
    {
      key: 'status',
      header: 'Status',
      render: (lead) =>
        canManageLead(lead) ? (
          <select
            value={lead.status}
            onChange={(event) => handleStatusChange(lead.id, event.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            aria-label={`Status for lead ${lead.id}`}
          >
            {LEAD_STATUSES.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </select>
        ) : (
          <Badge variant={STATUS_VARIANTS[lead.status] || 'neutral'}>
            {lead.status}
          </Badge>
        ),
    },
    {
      key: 'value',
      header: 'Value',
      align: 'right',
      render: (lead) =>
        lead.value === undefined || lead.value === null
          ? '—'
          : new Intl.NumberFormat('en-US', {
              style: 'currency',
              currency: 'USD',
              maximumFractionDigits: 0,
            }).format(lead.value),
    },
    {
      key: 'followUpDate',
      header: 'Follow-up',
      render: (lead) => {
        if (!lead.followUpDate) return '—';
        const date = new Date(lead.followUpDate);
        if (Number.isNaN(date.getTime())) return '—';
        return new Intl.DateTimeFormat(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(date);
      },
    },
    {
      key: 'assignedTo',
      header: 'Assigned Rep',
      render: (lead) => repNameById[lead.assignedTo] || '—',
    },
  ];

  if (!canCreate && user?.role === 'marketing_manager') {
    return (
      <ErrorState
        title="Leads unavailable"
        message="Marketing managers do not have access to the Leads workspace."
      />
    );
  }

  return (
    <div className="space-y-5">
      {notificationLead ? (
        <Card title="Lead from notification">
          <p className="text-sm text-slate-400">
            {companyNameById[notificationLead.companyId] || 'Company'} · {notificationLead.status}
          </p>
          <Link
            to={`/companies/${notificationLead.companyId}`}
            className="mt-2 inline-block text-sm text-cyan-200 hover:text-cyan-100"
          >
            Open related company
          </Link>
        </Card>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Leads</h1>
          <p className="mt-1 text-sm text-slate-600">
            Sales opportunities, status, value, and follow-up notes.
          </p>
        </div>
        {canCreate ? (
          <Button
            variant={showCreate ? 'secondary' : 'primary'}
            onClick={() => {
              setShowCreate((prev) => !prev);
              setCreateError('');
            }}
          >
            {showCreate ? 'Close form' : 'Add lead'}
          </Button>
        ) : null}
      </div>

      {statusError ? (
        <ErrorState title="Lead status error" message={statusError} />
      ) : null}

      {showCreate ? (
        <Card title="Create lead" subtitle="Company and contact must belong together.">
          <form onSubmit={handleCreate} noValidate className="space-y-4">
            {createError ? (
              <ErrorState title="Could not create lead" message={createError} />
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Select
                label="Company"
                placeholder="Select a company"
                options={companies.map((company) => ({ value: company.id, label: company.name }))}
                value={createValues.companyId}
                onChange={handleCreateChange('companyId')}
                error={createErrors.companyId}
                required
              />
              <Select
                label="Contact"
                placeholder="Optional contact"
                options={createContacts.map((contact) => ({
                  value: contact.id,
                  label: `${contact.firstName} ${contact.lastName}`,
                }))}
                value={createValues.contactId}
                onChange={handleCreateChange('contactId')}
              />
              <Select
                label="Status"
                options={LEAD_STATUSES}
                value={createValues.status}
                onChange={handleCreateChange('status')}
                error={createErrors.status}
              />
              <Input
                label="Lead value"
                type="number"
                min="0"
                step="any"
                value={createValues.value}
                onChange={handleCreateChange('value')}
                error={createErrors.value}
              />
              <Input
                label="Follow-up date"
                type="datetime-local"
                value={createValues.followUpDate}
                onChange={handleCreateChange('followUpDate')}
              />
              {canAssign ? (
                user?.role === 'admin' ? (
                  <Select
                    label="Assigned representative"
                    placeholder="Optional representative"
                    options={salesUsers.map((rep) => ({ value: rep.id, label: rep.name }))}
                    value={createValues.assignedTo}
                    onChange={handleCreateChange('assignedTo')}
                  />
                ) : (
                  <Input
                    label="Assigned representative ID"
                    placeholder="Optional 24-character user ID"
                    value={createValues.assignedTo}
                    onChange={handleCreateChange('assignedTo')}
                  />
                )
              ) : null}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" loading={creating}>Save lead</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card
        title="Lead pipeline"
        subtitle={`${leads.length} ${leads.length === 1 ? 'lead' : 'leads'} found`}
      >
        {loading ? (
          <LoadingState label="Loading leads..." />
        ) : error ? (
          <ErrorState
            title="Unable to load leads"
            message={error}
            onRetry={() => {
              setLoading(true);
              setReloadNonce((prev) => prev + 1);
            }}
          />
        ) : leads.length === 0 ? (
          <EmptyState
            title="No leads yet"
            description="Create the first lead for an assigned company."
            action={
              canCreate ? (
                <Button size="sm" onClick={() => setShowCreate(true)}>Add lead</Button>
              ) : null
            }
          />
        ) : (
          <Table
            columns={[
              ...columns,
              {
                key: 'actions',
                header: 'Actions',
                render: (lead) => {
                  const noteCount = Array.isArray(lead.notes) ? lead.notes.length : 0;
                  return (
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setNotesPanelLeadId((current) => current === lead.id ? '' : lead.id)
                        }
                      >
                        Notes ({noteCount})
                      </Button>
                      {canManageLead(lead) ? (
                        <>
                      <Button size="sm" variant="secondary" onClick={() => startEdit(lead)}>
                        Edit
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => {
                        setNoteLeadId(lead.id);
                        setNoteText('');
                        setNoteError('');
                        setNoteSuccess('');
                      }}>
                        Add note
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          navigate(`/tasks?companyId=${lead.companyId}&leadId=${lead.id}`)
                        }
                      >
                        Add task
                      </Button>
                        </>
                      ) : null}
                    </div>
                  );
                },
              },
            ]}
            rows={leads}
            rowKey="id"
          />
        )}
      </Card>

      {noteSuccess ? (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
        >
          {noteSuccess}
        </div>
      ) : null}

      {notesPanelLeadId ? (() => {
        const selectedLead = leads.find((lead) => lead.id === notesPanelLeadId);
        if (!selectedLead) return null;
        const notes = Array.isArray(selectedLead.notes)
          ? [...selectedLead.notes].sort(
              (left, right) =>
                new Date(right.createdAt || 0).getTime() -
                new Date(left.createdAt || 0).getTime()
            )
          : [];
        return (
          <Card
            title={`Notes — ${companyNameById[selectedLead.companyId] || 'Company'}`}
            subtitle={`${notes.length} ${notes.length === 1 ? 'note' : 'notes'}`}
            actions={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setNotesPanelLeadId('')}
              >
                Close
              </Button>
            }
          >
            {notes.length === 0 ? (
              <EmptyState
                title="No notes yet"
                description="Add the first note to this lead."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {notes.map((note) => (
                  <div key={note.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="whitespace-pre-wrap text-sm text-slate-800">{note.text}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {authorNameById[note.author] || note.author || 'Author unavailable'}
                      {' · '}
                      {formatNoteDate(note.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        );
      })() : null}

      {editingLeadId ? (
        <Card title="Update lead" subtitle="Company, owner, and creator are not changed here.">
          {editError ? <ErrorState title="Could not update lead" message={editError} /> : null}
          <form onSubmit={handleEdit} noValidate className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Select
                label="Contact"
                placeholder="No contact"
                options={contacts
                  .filter((contact) => {
                    const lead = leads.find((item) => item.id === editingLeadId);
                    return lead && contact.companyId === lead.companyId;
                  })
                  .map((contact) => ({
                    value: contact.id,
                    label: `${contact.firstName} ${contact.lastName}`,
                  }))}
                value={editValues.contactId}
                onChange={(event) =>
                  setEditValues((prev) => ({ ...prev, contactId: event.target.value }))
                }
              />
              <Select
                label="Status"
                options={LEAD_STATUSES}
                value={editValues.status}
                onChange={(event) =>
                  setEditValues((prev) => ({ ...prev, status: event.target.value }))
                }
              />
              <Input
                label="Lead value"
                type="number"
                min="0"
                step="any"
                value={editValues.value}
                onChange={(event) =>
                  setEditValues((prev) => ({ ...prev, value: event.target.value }))
                }
              />
              <Input
                label="Follow-up date"
                type="datetime-local"
                value={editValues.followUpDate}
                onChange={(event) =>
                  setEditValues((prev) => ({ ...prev, followUpDate: event.target.value }))
                }
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingLeadId('')}>Cancel</Button>
              <Button type="submit" loading={savingEdit}>Save changes</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {noteLeadId ? (
        <div ref={noteFormRef}>
          <Card
            title={`Add lead note — ${noteLead ? companyNameById[noteLead.companyId] || 'Company' : 'Company'}`}
            subtitle="The note is attributed to your account."
          >
            {noteError ? <ErrorState title="Could not add note" message={noteError} /> : null}
            <form onSubmit={handleNote} className="space-y-3">
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                Note
                <textarea
                  ref={noteTextareaRef}
                  required
                  maxLength={2000}
                  value={noteText}
                  onChange={(event) => setNoteText(event.target.value)}
                  className="min-h-24 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                />
              </label>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setNoteLeadId('')}>Cancel</Button>
                <Button type="submit" loading={savingNote}>Add note</Button>
              </div>
            </form>
          </Card>
        </div>
      ) : null}
    </div>
  );
};

export default LeadsPage;
