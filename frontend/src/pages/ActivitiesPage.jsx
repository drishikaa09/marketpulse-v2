import { useEffect, useState } from 'react';
import { getActivitiesRequest } from '../api/activitiesApi';
import { getCompaniesRequest } from '../api/companiesApi';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Select,
  Table,
} from '../components/ui';

const EVENT_TYPES = [
  { value: '', label: 'All events' },
  { value: 'homepage_visit', label: 'Homepage visit' },
  { value: 'product_page_visit', label: 'Product page visit' },
  { value: 'pricing_page_visit', label: 'Pricing page visit' },
  { value: 'brochure_download', label: 'Brochure download' },
  { value: 'contact_form_submission', label: 'Contact form submission' },
  { value: 'repeated_visit', label: 'Repeated visit' },
];

const formatEventType = (value) =>
  String(value || '')
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
};

const ActivitiesPage = () => {
  const [activities, setActivities] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [eventType, setEventType] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      getActivitiesRequest({
        page,
        limit: 10,
        ...(eventType ? { eventType } : {}),
      }),
      getCompaniesRequest({ limit: 100 }),
    ])
      .then(([activityResult, companyResult]) => {
        if (!active) return;
        setActivities(Array.isArray(activityResult.activities) ? activityResult.activities : []);
        setPagination({
          page: activityResult.pagination?.page || page,
          pages: activityResult.pagination?.pages || 1,
          total: activityResult.pagination?.total || 0,
        });
        setCompanies(Array.isArray(companyResult.data) ? companyResult.data : []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load activities.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, eventType, reloadNonce]);

  const companyNameById = Object.fromEntries(
    companies.map((company) => [company.id, company.name])
  );

  const columns = [
    {
      key: 'eventType',
      header: 'Event',
      render: (activity) => (
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_10px_rgba(32,207,255,.45)]" />
          <span className="font-medium text-slate-200">{formatEventType(activity.eventType)}</span>
        </div>
      ),
    },
    {
      key: 'companyId',
      header: 'Company',
      render: (activity) => companyNameById[activity.companyId] || 'Company',
    },
    { key: 'page', header: 'Page', render: (activity) => activity.page || '—' },
    {
      key: 'occurredAt',
      header: 'Timestamp',
      render: (activity) => formatDate(activity.occurredAt),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-[.18em] text-cyan-300/70">Events</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100">Activities</h1>
        <p className="mt-1 text-sm text-slate-400">
          Server-side intent events, newest first.
        </p>
      </div>

      <Card title="Filters">
        <div className="max-w-xs">
          <Select
            label="Event type"
            options={EVENT_TYPES}
            value={eventType}
            onChange={(event) => {
              setLoading(true);
              setEventType(event.target.value);
              setPage(1);
            }}
          />
        </div>
      </Card>

      <Card title="Activity timeline" subtitle={`${pagination.total} events`}>
        {loading ? (
          <LoadingState label="Loading activities..." />
        ) : error ? (
          <ErrorState
            title="Unable to load activities"
            message={error}
            onRetry={() => {
              setLoading(true);
              setReloadNonce((prev) => prev + 1);
            }}
          />
        ) : activities.length === 0 ? (
          <EmptyState title="No activity found" description="No events match the selected filter." />
        ) : (
          <div className="space-y-3">
            <Table columns={columns} rows={activities} rowKey="id" />
            <div className="flex items-center justify-between text-sm text-slate-400">
              <span>Page {pagination.page} of {pagination.pages}</span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((prev) => prev - 1)}>Previous</Button>
                <Button variant="secondary" size="sm" disabled={page >= pagination.pages} onClick={() => setPage((prev) => prev + 1)}>Next</Button>
              </div>
            </div>
          </div>
        )}
      </Card>

      <Card title="How intent scoring works" subtitle="From the backend score data">
        <p className="text-sm leading-6 text-slate-400">
          Intent scores are calculated by the backend from stored activity points and shown in each company&apos;s intent breakdown.
          The activity timeline does not accept client-assigned scores.
        </p>
      </Card>
    </div>
  );
};

export default ActivitiesPage;
