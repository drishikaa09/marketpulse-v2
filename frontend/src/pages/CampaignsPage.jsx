import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  archiveCampaignRequest,
  createCampaignRequest,
  getCampaignsRequest,
  updateCampaignRequest,
} from '../api/campaignsApi';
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
import { useToast } from '../components/toastContext';
import { useAuth } from '../context/authContext';
import { canManageCampaigns } from '../utils/roles';

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
];

const SIZE_OPTIONS = [
  { value: 'small', label: 'Small (1-50)' },
  { value: 'medium', label: 'Medium (51-250)' },
  { value: 'large', label: 'Large (251+)' },
];

const STATUS_BADGE_VARIANT = {
  draft: 'neutral',
  active: 'emerald',
  completed: 'blue',
};

const INITIAL_FORM = {
  name: '',
  description: '',
  targetIndustry: '',
  targetLocation: '',
  targetSizes: [],
  minIntentScore: '0',
  startDate: '',
  endDate: '',
  status: 'draft',
  goalConvertedLeads: '',
};

const formatDateShort = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
};

const toDateInputValue = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

const CampaignsPage = () => {
  const { user } = useAuth();
  const toast = useToast();
  const canManage = canManageCampaigns(user?.role);

  const [campaigns, setCampaigns] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [formMode, setFormMode] = useState(''); // '' | 'create' | 'edit'
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [formValues, setFormValues] = useState(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiveError, setArchiveError] = useState('');
  const [archiving, setArchiving] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setAppliedSearch((prev) => (prev === searchInput ? prev : searchInput));
      setPage(1);
    }, 400);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  const fetchCampaigns = useCallback(
    () =>
      getCampaignsRequest({
        page,
        limit: 10,
        status: statusFilter,
        search: appliedSearch.trim(),
      }),
    [appliedSearch, page, statusFilter]
  );

  useEffect(() => {
    let active = true;
    fetchCampaigns()
      .then((result) => {
        if (!active) return;
        setCampaigns(Array.isArray(result.campaigns) ? result.campaigns : []);
        setPagination({
          page: result.pagination?.page ?? page,
          limit: result.pagination?.limit ?? 10,
          total: result.pagination?.total ?? 0,
          totalPages: result.pagination?.totalPages ?? 0,
        });
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load campaigns.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchCampaigns, page, reloadNonce]);

  const refresh = () => {
    setLoading(true);
    setError('');
    setReloadNonce((prev) => prev + 1);
  };

  const canModifyCampaign = (campaign) =>
    user?.role === 'admin' ||
    (user?.role === 'marketing_manager' && String(campaign.createdBy) === String(user?.id));

  const openCreateForm = () => {
    setFormMode('create');
    setEditingCampaign(null);
    setFormValues(INITIAL_FORM);
    setFormErrors({});
    setSubmitError('');
  };

  const openEditForm = (campaign) => {
    setFormMode('edit');
    setEditingCampaign(campaign);
    setFormValues({
      name: campaign.name || '',
      description: campaign.description || '',
      targetIndustry: campaign.targetIndustry || '',
      targetLocation: campaign.targetLocation || '',
      targetSizes: Array.isArray(campaign.targetSizes) ? campaign.targetSizes : [],
      minIntentScore:
        campaign.minIntentScore !== undefined && campaign.minIntentScore !== null
          ? String(campaign.minIntentScore)
          : '0',
      startDate: toDateInputValue(campaign.startDate),
      endDate: toDateInputValue(campaign.endDate),
      status: campaign.status || 'draft',
      goalConvertedLeads:
        campaign.goalConvertedLeads !== undefined && campaign.goalConvertedLeads !== null
          ? String(campaign.goalConvertedLeads)
          : '',
    });
    setFormErrors({});
    setSubmitError('');
  };

  const closeForm = () => {
    setFormMode('');
    setEditingCampaign(null);
    setFormValues(INITIAL_FORM);
    setFormErrors({});
    setSubmitError('');
  };

  const handleSizeToggle = (size) => {
    setFormValues((prev) => {
      const exists = prev.targetSizes.includes(size);
      return {
        ...prev,
        targetSizes: exists
          ? prev.targetSizes.filter((item) => item !== size)
          : [...prev.targetSizes, size],
      };
    });
  };

  const validateForm = () => {
    const errors = {};
    const trimmedName = formValues.name.trim();
    if (!trimmedName) {
      errors.name = 'Campaign name is required.';
    } else if (trimmedName.length > 200) {
      errors.name = 'Campaign name cannot exceed 200 characters.';
    }

    if (formValues.description.trim().length > 2000) {
      errors.description = 'Description cannot exceed 2000 characters.';
    }

    const scoreNum =
      formValues.minIntentScore === '' ? 0 : Number(formValues.minIntentScore);
    if (!Number.isFinite(scoreNum) || scoreNum < 0 || scoreNum > 100) {
      errors.minIntentScore = 'Minimum intent score must be between 0 and 100.';
    }

    if (formValues.goalConvertedLeads !== '') {
      const goalNum = Number(formValues.goalConvertedLeads);
      if (!Number.isInteger(goalNum) || goalNum < 0) {
        errors.goalConvertedLeads = 'Goal converted leads must be a whole number >= 0.';
      }
    }

    if (formValues.startDate && formValues.endDate && formValues.endDate < formValues.startDate) {
      errors.endDate = 'End date cannot be before start date.';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleFormSubmit = async (event) => {
    event.preventDefault();
    setSubmitError('');
    if (!validateForm()) return;

    const isEdit = formMode === 'edit' && editingCampaign;
    const payload = {
      name: formValues.name.trim(),
      status: formValues.status,
      minIntentScore:
        formValues.minIntentScore === '' ? 0 : Number(formValues.minIntentScore),
    };

    if (isEdit) {
      payload.description = formValues.description.trim();
      payload.targetIndustry = formValues.targetIndustry.trim();
      payload.targetLocation = formValues.targetLocation.trim();
      payload.targetSizes = formValues.targetSizes;
      payload.startDate = formValues.startDate || null;
      payload.endDate = formValues.endDate || null;
    } else {
      if (formValues.description.trim()) payload.description = formValues.description.trim();
      if (formValues.targetIndustry.trim()) {
        payload.targetIndustry = formValues.targetIndustry.trim();
      }
      if (formValues.targetLocation.trim()) {
        payload.targetLocation = formValues.targetLocation.trim();
      }
      if (formValues.targetSizes.length > 0) {
        payload.targetSizes = formValues.targetSizes;
      }
      if (formValues.startDate) payload.startDate = formValues.startDate;
      if (formValues.endDate) payload.endDate = formValues.endDate;
    }

    if (formValues.goalConvertedLeads !== '') {
      payload.goalConvertedLeads = Number(formValues.goalConvertedLeads);
    }

    setSubmitting(true);
    try {
      if (isEdit) {
        await updateCampaignRequest(editingCampaign.id, payload);
        toast.success('Campaign updated');
      } else {
        await createCampaignRequest(payload);
        toast.success('Campaign created');
      }
      closeForm();
      if (!isEdit && page !== 1) {
        setLoading(true);
        setPage(1);
      } else {
        refresh();
      }
    } catch (err) {
      setSubmitError(err.message || 'Unable to save campaign.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchiveConfirm = async () => {
    if (!archiveTarget) return;
    setArchiveError('');
    setArchiving(true);
    try {
      await archiveCampaignRequest(archiveTarget.id);
      toast.success(`Archived "${archiveTarget.name}"`);
      setArchiveTarget(null);
      refresh();
    } catch (err) {
      setArchiveError(err.message || 'Unable to archive campaign.');
    } finally {
      setArchiving(false);
    }
  };

  const hasTargetedCount = campaigns.some(
    (item) => item.targetedCompanies !== undefined || item.totalTargetedCompanies !== undefined
  );

  const columns = [
    {
      key: 'name',
      header: 'Campaign',
      render: (campaign) => (
        <Link
          to={`/campaigns/${campaign.id}`}
          className="font-medium text-cyan-300 hover:text-cyan-200 hover:underline"
        >
          {campaign.name}
        </Link>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (campaign) => (
        <Badge variant={STATUS_BADGE_VARIANT[campaign.status] || 'neutral'}>
          {campaign.status}
        </Badge>
      ),
    },
    {
      key: 'targetIndustry',
      header: 'Industry',
      render: (campaign) => campaign.targetIndustry || '—',
    },
    {
      key: 'targetLocation',
      header: 'Location',
      render: (campaign) => campaign.targetLocation || '—',
    },
    {
      key: 'minIntentScore',
      header: 'Min intent',
      align: 'right',
      render: (campaign) => (
        <span className="tabular-nums">
          {campaign.minIntentScore !== undefined && campaign.minIntentScore !== null
            ? campaign.minIntentScore
            : 0}
        </span>
      ),
    },
    {
      key: 'dates',
      header: 'Dates',
      render: (campaign) => {
        const start = formatDateShort(campaign.startDate);
        const end = formatDateShort(campaign.endDate);
        if (!start && !end) return '—';
        if (start && end) return `${start} – ${end}`;
        return start ? `From ${start}` : `Until ${end}`;
      },
    },
    ...(hasTargetedCount
      ? [
          {
            key: 'targetedCompanies',
            header: 'Targeted companies',
            align: 'right',
            render: (campaign) =>
              campaign.targetedCompanies ?? campaign.totalTargetedCompanies ?? '—',
          },
        ]
      : []),
    ...(canManage
      ? [
          {
            key: 'actions',
            header: 'Actions',
            render: (campaign) =>
              canModifyCampaign(campaign) ? (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openEditForm(campaign)}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setArchiveTarget(campaign);
                      setArchiveError('');
                    }}
                  >
                    Archive
                  </Button>
                </div>
              ) : (
                <span className="text-xs text-slate-500">Read-only</span>
              ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-100">Campaigns</h1>
          <p className="mt-1 text-sm text-slate-400">
            Target high-intent accounts, manage audiences, and track campaign conversion metrics.
          </p>
        </div>
        {canManage ? (
          <Button
            variant={formMode === 'create' ? 'secondary' : 'primary'}
            onClick={() => (formMode === 'create' ? closeForm() : openCreateForm())}
          >
            {formMode === 'create' ? 'Close form' : 'New campaign'}
          </Button>
        ) : null}
      </div>

      {canManage && formMode ? (
        <Card
          title={formMode === 'edit' ? `Edit campaign — ${editingCampaign?.name}` : 'New campaign'}
          subtitle="Define target criteria to match prospect companies."
        >
          <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
            {submitError ? (
              <ErrorState title="Could not save campaign" message={submitError} />
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Campaign name"
                placeholder="e.g. Q1 Jewellery ERP Outreach"
                value={formValues.name}
                onChange={(event) =>
                  setFormValues((prev) => ({ ...prev, name: event.target.value }))
                }
                error={formErrors.name}
                required
              />
              <Input
                label="Target industry"
                placeholder="e.g. Jewellery"
                value={formValues.targetIndustry}
                onChange={(event) =>
                  setFormValues((prev) => ({ ...prev, targetIndustry: event.target.value }))
                }
              />
              <Input
                label="Target location"
                placeholder="e.g. Mumbai"
                value={formValues.targetLocation}
                onChange={(event) =>
                  setFormValues((prev) => ({ ...prev, targetLocation: event.target.value }))
                }
              />
              <Select
                label="Status"
                options={STATUS_OPTIONS}
                value={formValues.status}
                onChange={(event) =>
                  setFormValues((prev) => ({ ...prev, status: event.target.value }))
                }
              />
              <Input
                label="Minimum intent score"
                type="number"
                min="0"
                max="100"
                value={formValues.minIntentScore}
                onChange={(event) =>
                  setFormValues((prev) => ({ ...prev, minIntentScore: event.target.value }))
                }
                error={formErrors.minIntentScore}
              />
              <Input
                label="Start date"
                type="date"
                value={formValues.startDate}
                onChange={(event) =>
                  setFormValues((prev) => ({ ...prev, startDate: event.target.value }))
                }
              />
              <Input
                label="End date"
                type="date"
                value={formValues.endDate}
                onChange={(event) =>
                  setFormValues((prev) => ({ ...prev, endDate: event.target.value }))
                }
                error={formErrors.endDate}
              />
              <Input
                label="Goal converted leads"
                type="number"
                min="0"
                step="1"
                placeholder="Optional"
                value={formValues.goalConvertedLeads}
                onChange={(event) =>
                  setFormValues((prev) => ({
                    ...prev,
                    goalConvertedLeads: event.target.value,
                  }))
                }
                error={formErrors.goalConvertedLeads}
              />
            </div>

            <div>
              <span className="text-sm font-medium text-slate-200">Target company sizes</span>
              <div className="mt-2 flex flex-wrap gap-4">
                {SIZE_OPTIONS.map((size) => (
                  <label
                    key={size.value}
                    className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-300"
                  >
                    <input
                      type="checkbox"
                      checked={formValues.targetSizes.includes(size.value)}
                      onChange={() => handleSizeToggle(size.value)}
                      className="h-4 w-4 rounded border-[#78aaff]/30 bg-[#09101d] text-cyan-400 focus:ring-cyan-400/30"
                    />
                    <span>{size.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="campaign-description" className="text-sm font-medium text-slate-200">
                Description
              </label>
              <textarea
                id="campaign-description"
                rows={3}
                maxLength={2000}
                placeholder="Optional campaign notes and messaging focus..."
                value={formValues.description}
                onChange={(event) =>
                  setFormValues((prev) => ({ ...prev, description: event.target.value }))
                }
                className="w-full rounded-lg border border-[#78aaff]/20 bg-[#09101d] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
              />
              {formErrors.description ? (
                <p className="text-xs text-rose-600">{formErrors.description}</p>
              ) : null}
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={closeForm}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting}>
                {formMode === 'edit' ? 'Save changes' : 'Create campaign'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {archiveTarget ? (
        <Card
          title="Archive campaign"
          subtitle={`Archive "${archiveTarget.name}"? Archived campaigns are hidden from the active list.`}
        >
          {archiveError ? (
            <div className="mb-3">
              <ErrorState title="Could not archive campaign" message={archiveError} />
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setArchiveTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={archiving} onClick={handleArchiveConfirm}>
              Confirm archive
            </Button>
          </div>
        </Card>
      ) : null}

      <Card title="Search & filter">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="Search campaigns"
            placeholder="Search by campaign name..."
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <Select
            label="Status"
            placeholder="All statuses"
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
          />
          <div className="flex items-end">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearchInput('');
                setAppliedSearch('');
                setStatusFilter('');
                setPage(1);
              }}
            >
              Reset filters
            </Button>
          </div>
        </div>
      </Card>

      <Card
        title="Campaign directory"
        subtitle={`${pagination.total} ${pagination.total === 1 ? 'campaign' : 'campaigns'} found`}
      >
        {loading ? (
          <LoadingState label="Loading campaigns..." />
        ) : error ? (
          <ErrorState
            title="Unable to load campaigns"
            message={error}
            onRetry={refresh}
          />
        ) : campaigns.length === 0 ? (
          <EmptyState
            title="No campaigns found"
            description="Adjust your search or create a new campaign to target accounts."
            action={
              canManage ? (
                <Button size="sm" onClick={openCreateForm}>
                  New campaign
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="space-y-4">
            <Table columns={columns} rows={campaigns} rowKey="id" />

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(120,170,255,.10)] pt-4 text-sm text-slate-400">
              <span>
                Page {pagination.page} of {Math.max(pagination.totalPages, 1)}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => {
                    setLoading(true);
                    setPage((prev) => Math.max(1, prev - 1));
                  }}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={
                    pagination.totalPages === 0 ||
                    pagination.page >= pagination.totalPages
                  }
                  onClick={() => {
                    setLoading(true);
                    setPage((prev) => prev + 1);
                  }}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

export default CampaignsPage;
