import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { searchCompaniesWithAiRequest } from '../api/aiApi';
import { createCompanyRequest, getCompaniesRequest } from '../api/companiesApi';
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
import { canCreateCompany } from '../utils/roles';

const STATUS_OPTIONS = [
  { value: 'prospect', label: 'Prospect' },
  { value: 'customer', label: 'Customer' },
  { value: 'inactive', label: 'Inactive' },
];

const SIZE_OPTIONS = [
  { value: 'small', label: 'Small (1-50)' },
  { value: 'medium', label: 'Medium (51-250)' },
  { value: 'large', label: 'Large (251+)' },
];

const SORT_OPTIONS = [
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'createdAt:asc', label: 'Oldest first' },
  { value: 'intentScore:desc', label: 'Intent score (high to low)' },
  { value: 'intentScore:asc', label: 'Intent score (low to high)' },
  { value: 'name:asc', label: 'Name (A-Z)' },
  { value: 'name:desc', label: 'Name (Z-A)' },
  { value: 'annualRevenue:desc', label: 'Annual revenue (high to low)' },
  { value: 'annualRevenue:asc', label: 'Annual revenue (low to high)' },
];

const STATUS_BADGE_VARIANT = {
  prospect: 'blue',
  customer: 'emerald',
  inactive: 'neutral',
};

const INITIAL_FILTERS = {
  search: '',
  industry: '',
  location: '',
  size: '',
  status: '',
  sort: 'createdAt:desc',
  minIntentScore: '',
};

const INITIAL_FORM = {
  name: '',
  website: '',
  industry: '',
  location: '',
  employeeCount: '',
  annualRevenue: '',
  status: 'prospect',
  assignedTo: '',
};

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

const formatCurrency = (value) => {
  if (value === undefined || value === null) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
};

const CompaniesPage = () => {
  const { user } = useAuth();
  const allowCreate = canCreateCompany(user?.role);

  const [companies, setCompanies] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [draftFilters, setDraftFilters] = useState(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formValues, setFormValues] = useState(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  const [reloadNonce, setReloadNonce] = useState(0);
  const [naturalQuery, setNaturalQuery] = useState('');
  const [naturalError, setNaturalError] = useState('');
  const [naturalLoading, setNaturalLoading] = useState(false);
  const [aiFilters, setAiFilters] = useState({});

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setAppliedFilters((prev) =>
        prev.search === draftFilters.search
          ? prev
          : { ...prev, search: draftFilters.search }
      );
      setPage(1);
    }, 400);
    return () => window.clearTimeout(timeout);
  }, [draftFilters.search]);

  const buildQueryParams = useCallback(() => {
    const [sortBy, order] = appliedFilters.sort.split(':');
    return {
      page,
      limit: 10,
      search: appliedFilters.search.trim(),
      industry: appliedFilters.industry.trim(),
      location: appliedFilters.location.trim(),
      size: appliedFilters.size,
      status: appliedFilters.status,
      sortBy,
      order,
      minIntentScore: appliedFilters.minIntentScore,
    };
  }, [appliedFilters, page]);

  useEffect(() => {
    let active = true;

    getCompaniesRequest(buildQueryParams())
      .then((result) => {
        if (!active) return;
        setCompanies(Array.isArray(result.data) ? result.data : []);
        setPagination({
          page: result.page ?? page,
          limit: result.limit ?? 10,
          total: result.total ?? 0,
          totalPages: result.totalPages ?? 0,
        });
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load companies.');
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [buildQueryParams, page, reloadNonce]);

  const refreshCompanies = () => {
    setLoading(true);
    setError('');
    setReloadNonce((prev) => prev + 1);
  };

  const handleApplyFilters = (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setPage(1);
    setAppliedFilters({ ...draftFilters });
    setAiFilters({});
  };

  const handleResetFilters = () => {
    setLoading(true);
    setError('');
    setDraftFilters(INITIAL_FILTERS);
    setAppliedFilters(INITIAL_FILTERS);
    setPage(1);
    setAiFilters({});
  };

  const handleNaturalSearch = async (event) => {
    event.preventDefault();
    setNaturalError('');
    setNaturalLoading(true);
    try {
      const result = await searchCompaniesWithAiRequest(naturalQuery);
      const filters = result.filters || {};
      const next = {
        ...INITIAL_FILTERS,
        industry: filters.industry || '',
        location: filters.location || '',
        size: filters.size || '',
        status: filters.status || '',
        minIntentScore: filters.minIntentScore === undefined ? '' : String(filters.minIntentScore),
        sort: filters.sort ? `${filters.sort === 'revenue' ? 'annualRevenue' : filters.sort}:desc` : INITIAL_FILTERS.sort,
      };
      setCompanies(Array.isArray(result.data) ? result.data : []);
      setPagination({ page: result.page || 1, limit: result.limit || 10, total: result.total || 0, totalPages: result.totalPages || 0 });
      setAiFilters(filters);
      setDraftFilters(next);
      setAppliedFilters(next);
      setPage(1);
    } catch (err) {
      setNaturalError(err.message || 'Unable to search companies.');
    } finally {
      setNaturalLoading(false);
    }
  };

  const removeAiFilter = (field) => {
    const next = { ...aiFilters };
    delete next[field];
    setAiFilters(next);
    const nextFilters = { ...appliedFilters };
    if (field === 'sort') nextFilters.sort = INITIAL_FILTERS.sort;
    else nextFilters[field] = '';
    setAppliedFilters(nextFilters);
    setDraftFilters(nextFilters);
    setLoading(true);
    setPage(1);
  };

  const handleFormChange = (field) => (event) => {
    setFormValues((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const validateCreateForm = () => {
    const errors = {};
    const trimmedName = formValues.name.trim();
    if (!trimmedName) {
      errors.name = 'Company name is required.';
    } else if (trimmedName.length > 200) {
      errors.name = 'Company name cannot exceed 200 characters.';
    }

    const trimmedWebsite = formValues.website.trim();
    if (trimmedWebsite && /\s/.test(trimmedWebsite)) {
      errors.website = 'Website cannot contain spaces.';
    }

    if (formValues.employeeCount !== '') {
      const parsedCount = Number(formValues.employeeCount);
      if (!Number.isInteger(parsedCount) || parsedCount < 0) {
        errors.employeeCount = 'Employee count must be a whole number >= 0.';
      }
    }

    if (formValues.annualRevenue !== '') {
      const parsedRevenue = Number(formValues.annualRevenue);
      if (!Number.isFinite(parsedRevenue) || parsedRevenue < 0) {
        errors.annualRevenue = 'Annual revenue must be a number >= 0.';
      }
    }

    const trimmedAssignee = formValues.assignedTo.trim();
    if (trimmedAssignee && !OBJECT_ID_PATTERN.test(trimmedAssignee)) {
      errors.assignedTo = 'Assigned representative must be a valid 24-character user ID.';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreateSubmit = async (event) => {
    event.preventDefault();
    setCreateError('');
    if (!validateCreateForm()) {
      return;
    }

    const payload = {
      name: formValues.name.trim(),
      status: formValues.status,
    };
    if (formValues.website.trim()) payload.website = formValues.website.trim();
    if (formValues.industry.trim()) payload.industry = formValues.industry.trim();
    if (formValues.location.trim()) payload.location = formValues.location.trim();
    if (formValues.employeeCount !== '') {
      payload.employeeCount = Number(formValues.employeeCount);
    }
    if (formValues.annualRevenue !== '') {
      payload.annualRevenue = Number(formValues.annualRevenue);
    }
    if (formValues.assignedTo.trim()) {
      payload.assignedTo = formValues.assignedTo.trim();
    }

    setCreating(true);
    try {
      await createCompanyRequest(payload);
      setFormValues(INITIAL_FORM);
      setFormErrors({});
      setShowCreateForm(false);
      if (page === 1) {
        refreshCompanies();
      } else {
        setLoading(true);
        setPage(1);
      }
    } catch (err) {
      setCreateError(err.message || 'Unable to create company.');
    } finally {
      setCreating(false);
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'Company',
      render: (company) => (
        <Link
          to={`/companies/${company.id}`}
          className="font-medium text-indigo-700 hover:text-indigo-800 hover:underline"
        >
          {company.name}
        </Link>
      ),
    },
    {
      key: 'website',
      header: 'Website',
      render: (company) =>
        company.website ? (
          <span className="text-slate-600">{company.website}</span>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    { key: 'industry', header: 'Industry' },
    { key: 'location', header: 'Location' },
    {
      key: 'employeeCount',
      header: 'Employees',
      align: 'right',
      render: (company) => (
        <div className="flex items-center justify-end gap-2 tabular-nums">
          <span>
            {company.employeeCount !== undefined && company.employeeCount !== null
              ? company.employeeCount.toLocaleString()
              : '—'}
          </span>
          {company.size ? <Badge variant="neutral">{company.size}</Badge> : null}
        </div>
      ),
    },
    {
      key: 'annualRevenue',
      header: 'Annual Revenue',
      align: 'right',
      render: (company) => formatCurrency(company.annualRevenue),
    },
    {
      key: 'status',
      header: 'Status',
      render: (company) => (
        <Badge variant={STATUS_BADGE_VARIANT[company.status] || 'neutral'}>
          {company.status}
        </Badge>
      ),
    },
    {
      key: 'intentScore',
      header: 'Intent Score',
      align: 'right',
      render: (company) => {
        const score = company.intentScore;
        if (score === undefined || score === null) {
          return <span className="text-slate-400">—</span>;
        }
        const variant = score >= 70 ? 'emerald' : score >= 40 ? 'amber' : 'neutral';
        return (
          <Badge variant={variant} className="ml-auto">
            {score}
          </Badge>
        );
      },
    },
    {
      key: 'assignedTo',
      header: 'Assigned Representative',
      render: (company) => {
        const assignedName =
          typeof company.assignedTo === 'object' && company.assignedTo?.name
            ? company.assignedTo.name
            : null;
        return <span className="text-slate-400">{assignedName || '—'}</span>;
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Companies
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track prospect accounts, firmographics, and backend-calculated intent scores.
          </p>
        </div>

        {allowCreate ? (
          <Button
            variant={showCreateForm ? 'secondary' : 'primary'}
            onClick={() => {
              setShowCreateForm((prev) => !prev);
              setCreateError('');
            }}
          >
            {showCreateForm ? 'Close form' : 'Add company'}
          </Button>
        ) : null}
      </div>

      {allowCreate && showCreateForm ? (
        <Card
          title="Create company"
          subtitle="Company size is derived automatically from employee count on the backend."
        >
          <form onSubmit={handleCreateSubmit} noValidate className="space-y-4">
            {createError ? (
              <ErrorState title="Could not create company" message={createError} />
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Company name"
                placeholder="e.g. Kalyan Jewellers"
                value={formValues.name}
                onChange={handleFormChange('name')}
                error={formErrors.name}
                required
              />
              <Input
                label="Website"
                placeholder="https://example.com"
                value={formValues.website}
                onChange={handleFormChange('website')}
                error={formErrors.website}
              />
              <Input
                label="Industry"
                placeholder="Jewellery"
                value={formValues.industry}
                onChange={handleFormChange('industry')}
              />
              <Input
                label="Location"
                placeholder="Mumbai"
                value={formValues.location}
                onChange={handleFormChange('location')}
              />
              <Input
                label="Employee count"
                type="number"
                min="0"
                step="1"
                placeholder="120"
                value={formValues.employeeCount}
                onChange={handleFormChange('employeeCount')}
                error={formErrors.employeeCount}
              />
              <Input
                label="Annual revenue"
                type="number"
                min="0"
                step="any"
                placeholder="5000000"
                value={formValues.annualRevenue}
                onChange={handleFormChange('annualRevenue')}
                error={formErrors.annualRevenue}
              />
              <Select
                label="Status"
                options={STATUS_OPTIONS}
                value={formValues.status}
                onChange={handleFormChange('status')}
              />
              <Input
                label="Assigned rep ID"
                placeholder="Optional user ObjectId"
                value={formValues.assignedTo}
                onChange={handleFormChange('assignedTo')}
                error={formErrors.assignedTo}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setShowCreateForm(false);
                  setFormErrors({});
                  setCreateError('');
                }}
              >
                Cancel
              </Button>
              <Button type="submit" loading={creating}>
                Save company
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card title="Plain-language company search" subtitle="Describe the companies you want to find.">
        <form onSubmit={handleNaturalSearch} className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input label="Search companies in plain language" className="flex-1" placeholder="Show jewellery companies in Mumbai with high intent" value={naturalQuery} onChange={(event) => setNaturalQuery(event.target.value)} />
            <div className="sm:self-end"><Button type="submit" loading={naturalLoading}>Search with AI</Button></div>
          </div>
          {naturalError ? <ErrorState title="Search failed" message={naturalError} /> : null}
          {Object.entries(aiFilters).length ? <div className="flex flex-wrap gap-2" aria-label="Interpreted search filters">
            {Object.entries(aiFilters).map(([field, value]) => <button key={field} type="button" onClick={() => removeAiFilter(field)} className="rounded-full border border-cyan-300/20 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-100">{field}: {value} ×</button>)}
          </div> : null}
        </form>
      </Card>

      <Card title="Search & filters">
        <form onSubmit={handleApplyFilters} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <Input
              label="Search name"
              placeholder="Search company..."
              value={draftFilters.search}
              onChange={(event) =>
                setDraftFilters((prev) => ({ ...prev, search: event.target.value }))
              }
            />
            <Input
              label="Industry"
              placeholder="Exact industry"
              value={draftFilters.industry}
              onChange={(event) =>
                setDraftFilters((prev) => ({ ...prev, industry: event.target.value }))
              }
            />
            <Input
              label="Location"
              placeholder="Exact location"
              value={draftFilters.location}
              onChange={(event) =>
                setDraftFilters((prev) => ({ ...prev, location: event.target.value }))
              }
            />
            <Select
              label="Size"
              placeholder="All sizes"
              options={SIZE_OPTIONS}
              value={draftFilters.size}
              onChange={(event) =>
                setDraftFilters((prev) => ({ ...prev, size: event.target.value }))
              }
            />
            <Select
              label="Status"
              placeholder="All statuses"
              options={STATUS_OPTIONS}
              value={draftFilters.status}
              onChange={(event) =>
                setDraftFilters((prev) => ({ ...prev, status: event.target.value }))
              }
            />
            <Select
              label="Sort"
              options={SORT_OPTIONS}
              value={draftFilters.sort}
              onChange={(event) =>
                setDraftFilters((prev) => ({ ...prev, sort: event.target.value }))
              }
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={handleResetFilters}>
              Reset
            </Button>
            <Button type="submit" size="sm">
              Apply filters
            </Button>
          </div>
        </form>
      </Card>

      <Card
        title="Company directory"
        subtitle={`${pagination.total} ${pagination.total === 1 ? 'company' : 'companies'} found`}
      >
        {loading ? (
          <LoadingState label="Loading companies..." />
        ) : error ? (
          <ErrorState
            title="Unable to load companies"
            message={error}
            onRetry={refreshCompanies}
          />
        ) : companies.length === 0 ? (
          <EmptyState
            title="No companies match your criteria"
            description="Adjust your search filters or add a company if your role allows it."
            action={
              allowCreate ? (
                <Button size="sm" onClick={() => setShowCreateForm(true)}>
                  Add company
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="space-y-4">
            <Table columns={columns} rows={companies} rowKey="id" />

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm text-slate-600">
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

export default CompaniesPage;
