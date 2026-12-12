import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getActivitiesRequest } from '../api/activitiesApi';
import { getCompanySummaryRequest } from '../api/aiApi';
import {
  archiveCompanyRequest,
  getCompanyIntentRequest,
  getCompanyRequest,
  updateCompanyRequest,
} from '../api/companiesApi';
import { getContactsRequest } from '../api/contactsApi';
import { getLeadsRequest } from '../api/leadsApi';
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
import { canAccessTasks } from '../utils/roles';

const STATUS_OPTIONS = [
  { value: 'prospect', label: 'Prospect' },
  { value: 'customer', label: 'Customer' },
  { value: 'inactive', label: 'Inactive' },
];

const formatCurrency = (value) => {
  if (value === undefined || value === null) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
};

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
};

const classificationLabel = (classification, score) => {
  if (classification) {
    return `${classification.charAt(0).toUpperCase()}${classification.slice(1)} Intent`;
  }
  if (score >= 70) return 'High Intent';
  if (score >= 40) return 'Medium Intent';
  return 'Low Intent';
};

const CompanyDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const canEdit = user?.role === 'admin' || user?.role === 'sales_manager';
  const canArchive = user?.role === 'admin';
  const canCreateTask = canAccessTasks(user?.role);

  const [company, setCompany] = useState(null);
  const [intent, setIntent] = useState(null);
  const [activities, setActivities] = useState([]);
  const [activityPage, setActivityPage] = useState(1);
  const [activityPages, setActivityPages] = useState(1);
  const [contacts, setContacts] = useState([]);
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [showEdit, setShowEdit] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [editValues, setEditValues] = useState(null);
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const [archiving, setArchiving] = useState(false);
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      getCompanyRequest(id),
      getCompanyIntentRequest(id),
      getActivitiesRequest({ companyId: id, page: 1, limit: 10 }),
      getContactsRequest({ companyId: id }),
      getLeadsRequest({ companyId: id }),
    ])
      .then(([companyRow, intentRow, activityResult, contactRows, leadRows]) => {
        if (!active) return;
        if (
          user?.role === 'sales_representative' &&
          (!companyRow.assignedTo || String(companyRow.assignedTo) !== String(user.id))
        ) {
          throw new Error('Company is not assigned to this sales representative');
        }
        setCompany(companyRow);
        setIntent(intentRow);
        setActivities(activityResult.activities || []);
        setActivityPage(activityResult.pagination?.page || 1);
        setActivityPages(activityResult.pagination?.pages || 1);
        setContacts(Array.isArray(contactRows) ? contactRows : []);
        setLeads(Array.isArray(leadRows) ? leadRows : []);
        setEditValues({
          name: companyRow.name || '',
          website: companyRow.website || '',
          industry: companyRow.industry || '',
          location: companyRow.location || '',
          employeeCount: companyRow.employeeCount ?? '',
          annualRevenue: companyRow.annualRevenue ?? '',
          status: companyRow.status || 'prospect',
          assignedTo: typeof companyRow.assignedTo === 'string' ? companyRow.assignedTo : '',
        });
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load company.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, reloadNonce, user?.id, user?.role]);

  const loadMoreActivities = async () => {
    if (activityPage >= activityPages) return;
    try {
      const nextPage = activityPage + 1;
      const result = await getActivitiesRequest({
        companyId: id,
        page: nextPage,
        limit: 10,
      });
      setActivities((prev) => [...prev, ...(result.activities || [])]);
      setActivityPage(result.pagination?.page || nextPage);
      setActivityPages(result.pagination?.pages || activityPages);
    } catch (err) {
      setError(err.message || 'Failed to load more activities.');
    }
  };

  const handleEdit = async (event) => {
    event.preventDefault();
    setEditError('');
    if (!editValues.name.trim()) {
      setEditError('Company name is required.');
      return;
    }
    const payload = {
      name: editValues.name.trim(),
      website: editValues.website.trim(),
      industry: editValues.industry.trim(),
      location: editValues.location.trim(),
      status: editValues.status,
    };
    if (editValues.employeeCount !== '') payload.employeeCount = Number(editValues.employeeCount);
    if (editValues.annualRevenue !== '') payload.annualRevenue = Number(editValues.annualRevenue);
    if (editValues.assignedTo) payload.assignedTo = editValues.assignedTo;

    setSaving(true);
    try {
      await updateCompanyRequest(id, payload);
      setShowEdit(false);
      setReloadNonce((prev) => prev + 1);
    } catch (err) {
      setEditError(err.message || 'Unable to update company.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    setArchiveError('');
    setArchiving(true);
    try {
      await archiveCompanyRequest(id);
      navigate('/companies', { replace: true });
    } catch (err) {
      setArchiveError(err.message || 'Unable to archive company.');
    } finally {
      setArchiving(false);
    }
  };

  const handleGenerateSummary = async () => {
    setSummaryLoading(true);
    setSummaryError('');
    try {
      setSummary(await getCompanySummaryRequest(id));
    } catch (err) {
      setSummaryError(err.message || 'Unable to generate company summary.');
    } finally {
      setSummaryLoading(false);
    }
  };

  if (loading) return <LoadingState label="Loading company..." />;
  if (error) {
    return (
      <ErrorState
        title="Unable to load company"
        message={error}
        onRetry={() => {
          setLoading(true);
          setReloadNonce((prev) => prev + 1);
        }}
      />
    );
  }
  if (!company) return null;

  const score = company.intentScore ?? intent?.intentScore ?? 0;
  const intentVariant = score >= 70 ? 'emerald' : score >= 40 ? 'amber' : 'neutral';
  const canOpenDemo = user?.role === 'admin' || user?.role === 'sales_manager' ||
    (user?.role === 'sales_representative' && String(company.assignedTo) === String(user.id));
  const demoBaseUrl = import.meta.env.VITE_DEMO_SITE_URL || 'http://localhost:5000/demo';

  const breakdownColumns = [
    { key: 'eventType', header: 'Event' },
    { key: 'count', header: 'Count', align: 'right' },
    { key: 'points', header: 'Points', align: 'right' },
  ];
  const activityColumns = [
    { key: 'eventType', header: 'Event' },
    { key: 'page', header: 'Page', render: (activity) => activity.page || '—' },
    {
      key: 'occurredAt',
      header: 'Timestamp',
      render: (activity) => formatDate(activity.occurredAt),
    },
  ];
  const contactColumns = [
    {
      key: 'name',
      header: 'Contact',
      render: (contact) => `${contact.firstName} ${contact.lastName}`,
    },
    { key: 'email', header: 'Email' },
  ];
  const leadColumns = [
    { key: 'status', header: 'Status', render: (lead) => <Badge variant="neutral">{lead.status}</Badge> },
    {
      key: 'value',
      header: 'Value',
      align: 'right',
      render: (lead) => formatCurrency(lead.value),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/companies" className="text-sm text-indigo-700 hover:underline">
            Back to companies
          </Link>
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">
            {company.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {company.industry || 'Industry not set'} · {company.location || 'Location not set'}
          </p>
        </div>
        {canEdit || canArchive || canCreateTask || canOpenDemo ? (
          <div className="flex flex-wrap gap-2">
            {canCreateTask ? (
              <Button
                variant="secondary"
                onClick={() => navigate(`/tasks?companyId=${company.id}`)}
              >
                Add task
              </Button>
            ) : null}
            {canOpenDemo ? (
              <Button variant="secondary" onClick={() => window.open(`${demoBaseUrl.replace(/\/$/, '')}/?companyId=${encodeURIComponent(company.id)}`, '_blank', 'noopener,noreferrer')}>
                Open demo site as this company
              </Button>
            ) : null}
            {canEdit ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setShowEdit((prev) => !prev);
                  setEditError('');
                }}
              >
                {showEdit ? 'Close edit' : 'Edit'}
              </Button>
            ) : null}
            {canArchive ? (
              <Button variant="danger" onClick={() => setShowArchive(true)}>
                Archive
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <Card>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500">Website</dt>
            <dd className="mt-1 text-sm text-slate-900">{company.website || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Employees</dt>
            <dd className="mt-1 text-sm tabular-nums text-slate-900">
              {company.employeeCount?.toLocaleString?.() || '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Size</dt>
            <dd className="mt-1"><Badge variant="neutral">{company.size || '—'}</Badge></dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Annual revenue</dt>
            <dd className="mt-1 text-sm tabular-nums text-slate-900">
              {formatCurrency(company.annualRevenue)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Status</dt>
            <dd className="mt-1"><Badge variant="neutral">{company.status || '—'}</Badge></dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Intent score</dt>
            <dd className="mt-1 flex items-center gap-2">
              <Badge variant={intentVariant}>{score}</Badge>
              <span className="text-sm text-slate-700">
                {classificationLabel(intent?.classification, score)}
              </span>
            </dd>
          </div>
        </dl>
      </Card>

      <Card title="AI company summary" subtitle="Summary based on this company’s recorded activity, intent, contacts and leads.">
        <div className="space-y-3">
          {summaryError ? <ErrorState title="Could not generate summary" message={summaryError} /> : null}
          {summary ? (
            <div className="flex items-start gap-3 rounded-lg border border-[rgba(120,170,255,.14)] p-3">
              <Badge variant={summary.source === 'llm' ? 'blue' : 'neutral'}>{summary.source === 'llm' ? 'AI' : 'Rule-based'}</Badge>
              <p className="text-sm text-slate-200">{summary.summary}</p>
            </div>
          ) : <p className="text-sm text-slate-400">Generate a concise summary from the company’s current MarketPulse records.</p>}
          {summary && !summary.aiConfigured ? <p className="text-xs text-slate-500">No AI key is configured; this summary uses the rule-based fallback.</p> : null}
          <Button onClick={handleGenerateSummary} loading={summaryLoading}>Generate AI summary</Button>
        </div>
      </Card>

      {showEdit && editValues ? (
        <Card title="Edit company">
          {editError ? <ErrorState title="Could not update company" message={editError} /> : null}
          <form onSubmit={handleEdit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Input label="Name" value={editValues.name} onChange={(event) => setEditValues((prev) => ({ ...prev, name: event.target.value }))} required />
              <Input label="Website" value={editValues.website} onChange={(event) => setEditValues((prev) => ({ ...prev, website: event.target.value }))} />
              <Input label="Industry" value={editValues.industry} onChange={(event) => setEditValues((prev) => ({ ...prev, industry: event.target.value }))} />
              <Input label="Location" value={editValues.location} onChange={(event) => setEditValues((prev) => ({ ...prev, location: event.target.value }))} />
              <Input label="Employees" type="number" min="0" value={editValues.employeeCount} onChange={(event) => setEditValues((prev) => ({ ...prev, employeeCount: event.target.value }))} />
              <Input label="Annual revenue" type="number" min="0" value={editValues.annualRevenue} onChange={(event) => setEditValues((prev) => ({ ...prev, annualRevenue: event.target.value }))} />
              <Select label="Status" options={STATUS_OPTIONS} value={editValues.status} onChange={(event) => setEditValues((prev) => ({ ...prev, status: event.target.value }))} />
              <Input label="Assigned rep ID" value={editValues.assignedTo} onChange={(event) => setEditValues((prev) => ({ ...prev, assignedTo: event.target.value }))} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowEdit(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>Save changes</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {showArchive ? (
        <Card title="Archive company" subtitle="This removes the company from the active company list.">
          {archiveError ? <ErrorState title="Could not archive company" message={archiveError} /> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowArchive(false)}>Cancel</Button>
            <Button variant="danger" loading={archiving} onClick={handleArchive}>Archive company</Button>
          </div>
        </Card>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Score breakdown" subtitle="Backend-calculated activity points">
          {intent?.breakdown?.length ? (
            <Table columns={breakdownColumns} rows={intent.breakdown} rowKey="eventType" />
          ) : (
            <EmptyState title="No activity score data" description="No scored activities were found for this company." />
          )}
        </Card>
        <Card title="Recent activity" subtitle="Newest first">
          {activities.length === 0 ? (
            <EmptyState title="No activity yet" description="Tracked activity for this company will appear here." />
          ) : (
            <div className="space-y-3">
              <Table columns={activityColumns} rows={activities} rowKey="id" />
              {activityPage < activityPages ? (
                <div className="flex justify-end">
                  <Button variant="secondary" size="sm" onClick={loadMoreActivities}>Load more</Button>
                </div>
              ) : null}
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Contacts" subtitle={`${contacts.length} found`}>
          {contacts.length === 0 ? (
            <EmptyState title="No contacts" description="No contacts are associated with this company." />
          ) : <Table columns={contactColumns} rows={contacts} rowKey="id" />}
        </Card>
        <Card title="Leads" subtitle={`${leads.length} found`}>
          {leads.length === 0 ? (
            <EmptyState title="No leads" description="No leads are associated with this company." />
          ) : <Table columns={leadColumns} rows={leads} rowKey="id" />}
        </Card>
      </div>
    </div>
  );
};

export default CompanyDetailsPage;
