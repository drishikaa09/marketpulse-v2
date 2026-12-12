import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  addCampaignCompaniesRequest,
  archiveCampaignRequest,
  getCampaignAnalyticsRequest,
  getCampaignCompaniesRequest,
  getCampaignMatchesRequest,
  getCampaignRequest,
  removeCampaignCompanyRequest,
} from '../api/campaignsApi';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Table,
} from '../components/ui';
import { useToast } from '../components/toastContext';
import { useAuth } from '../context/authContext';

const STATUS_BADGE_VARIANT = {
  draft: 'neutral',
  active: 'emerald',
  completed: 'blue',
};

const numberFormatter = new Intl.NumberFormat('en-US');

const formatDateShort = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
};

const CampaignDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const [campaign, setCampaign] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [matches, setMatches] = useState([]);
  const [matchesPagination, setMatchesPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [matchesPage, setMatchesPage] = useState(1);

  const [targeted, setTargeted] = useState([]);
  const [targetedPagination, setTargetedPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [targetedPage, setTargetedPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [addingSelected, setAddingSelected] = useState(false);
  const [addingAll, setAddingAll] = useState(false);
  const [removingId, setRemovingId] = useState('');
  const [showArchive, setShowArchive] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const loadAll = useCallback(async () => {
    const [campaignRow, analyticsData, matchesData, targetedData] = await Promise.all([
      getCampaignRequest(id),
      getCampaignAnalyticsRequest(id),
      getCampaignMatchesRequest(id, { page: matchesPage, limit: 10 }),
      getCampaignCompaniesRequest(id, { page: targetedPage, limit: 10 }),
    ]);

    return { campaignRow, analyticsData, matchesData, targetedData };
  }, [id, matchesPage, targetedPage]);

  useEffect(() => {
    let active = true;
    loadAll()
      .then(({ campaignRow, analyticsData, matchesData, targetedData }) => {
        if (!active) return;
        setCampaign(campaignRow);
        setAnalytics(analyticsData);
        setMatches(Array.isArray(matchesData.matches) ? matchesData.matches : []);
        setMatchesPagination(
          matchesData.pagination || { page: matchesPage, limit: 10, total: 0, totalPages: 0 }
        );
        setTargeted(Array.isArray(targetedData.companies) ? targetedData.companies : []);
        setTargetedPagination(
          targetedData.pagination || { page: targetedPage, limit: 10, total: 0, totalPages: 0 }
        );
        setSelectedIds((prev) =>
          prev.filter((companyId) =>
            (matchesData.matches || []).some(
              (match) => match.id === companyId && !match.alreadyAdded
            )
          )
        );
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load campaign details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadAll, matchesPage, targetedPage, reloadNonce]);

  const refresh = () => {
    setActionError('');
    setReloadNonce((prev) => prev + 1);
  };

  const canModify =
    campaign &&
    (user?.role === 'admin' ||
      (user?.role === 'marketing_manager' &&
        String(campaign.createdBy) === String(user?.id)));

  const canModifyCompanies =
    canModify && !campaign?.isArchived && campaign?.status !== 'completed';

  const selectableMatches = matches.filter((match) => !match.alreadyAdded);
  const allVisibleSelected =
    selectableMatches.length > 0 &&
    selectableMatches.every((match) => selectedIds.includes(match.id));

  const toggleSelectOne = (companyId) => {
    setSelectedIds((prev) =>
      prev.includes(companyId)
        ? prev.filter((item) => item !== companyId)
        : [...prev, companyId]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(selectableMatches.map((item) => item.id));
      setSelectedIds((prev) => prev.filter((item) => !visibleIds.has(item)));
    } else {
      const merged = new Set([
        ...selectedIds,
        ...selectableMatches.map((item) => item.id),
      ]);
      setSelectedIds([...merged]);
    }
  };

  const handleAddSelected = async () => {
    if (selectedIds.length === 0) return;
    setActionError('');
    setAddingSelected(true);
    try {
      const result = await addCampaignCompaniesRequest(id, { companyIds: selectedIds });
      setSelectedIds([]);
      toast.success(`Added ${result.added} ${result.added === 1 ? 'company' : 'companies'}`);
      refresh();
    } catch (err) {
      setActionError(err.message || 'Unable to add selected companies.');
    } finally {
      setAddingSelected(false);
    }
  };

  const handleAddAllMatches = async () => {
    setActionError('');
    setAddingAll(true);
    try {
      const result = await addCampaignCompaniesRequest(id, { addAllMatches: true });
      setSelectedIds([]);
      toast.success(
        `Added ${result.added} ${result.added === 1 ? 'company' : 'companies'} (${result.skipped} skipped)`
      );
      refresh();
    } catch (err) {
      setActionError(err.message || 'Unable to add all matching companies.');
    } finally {
      setAddingAll(false);
    }
  };

  const handleRemoveCompany = async (companyId) => {
    setActionError('');
    setRemovingId(companyId);
    try {
      await removeCampaignCompanyRequest(id, companyId);
      toast.success('Company removed from campaign');
      refresh();
    } catch (err) {
      setActionError(err.message || 'Unable to remove company.');
    } finally {
      setRemovingId('');
    }
  };

  const handleArchive = async () => {
    setActionError('');
    setArchiving(true);
    try {
      await archiveCampaignRequest(id);
      toast.success('Campaign archived');
      navigate('/campaigns', { replace: true });
    } catch (err) {
      setActionError(err.message || 'Unable to archive campaign.');
    } finally {
      setArchiving(false);
    }
  };

  if (loading) {
    return <LoadingState label="Loading campaign..." />;
  }

  if (error) {
    return (
      <ErrorState
        title="Unable to load campaign"
        message={error}
        onRetry={() => {
          setLoading(true);
          setReloadNonce((prev) => prev + 1);
        }}
      />
    );
  }

  if (!campaign) return null;

  const analyticsCards = [
    [
      'totalTargetedCompanies',
      'Targeted companies',
      numberFormatter.format(analytics?.totalTargetedCompanies ?? 0),
    ],
    [
      'totalContactsTargeted',
      'Contacts targeted',
      numberFormatter.format(analytics?.totalContactsTargeted ?? 0),
    ],
    [
      'enquiries',
      'Enquiries',
      numberFormatter.format(analytics?.enquiries ?? 0),
    ],
    [
      'convertedLeads',
      'Converted leads',
      campaign.goalConvertedLeads !== undefined && campaign.goalConvertedLeads !== null
        ? `${numberFormatter.format(analytics?.convertedLeads ?? 0)} / ${numberFormatter.format(campaign.goalConvertedLeads)}`
        : numberFormatter.format(analytics?.convertedLeads ?? 0),
    ],
    [
      'conversionRate',
      'Conversion rate',
      `${Number(analytics?.conversionRate ?? 0).toFixed(2).replace(/\.00$/, '')}%`,
    ],
  ];

  const intentBadge = (score) => {
    const value = score ?? 0;
    const variant = value >= 70 ? 'emerald' : value >= 40 ? 'amber' : 'neutral';
    return <Badge variant={variant}>{value}</Badge>;
  };

  const matchColumns = [
    ...(canModifyCompanies
      ? [
          {
            key: 'select',
            header: (
              <input
                type="checkbox"
                checked={allVisibleSelected}
                disabled={selectableMatches.length === 0}
                onChange={toggleSelectAllVisible}
                aria-label="Select all available matches on this page"
                className="h-4 w-4 rounded border-[#78aaff]/30 bg-[#09101d] text-cyan-400 focus:ring-cyan-400/30"
              />
            ),
            render: (company) => (
              <input
                type="checkbox"
                checked={selectedIds.includes(company.id)}
                disabled={company.alreadyAdded}
                onChange={() => toggleSelectOne(company.id)}
                aria-label={`Select ${company.name}`}
                className="h-4 w-4 rounded border-[#78aaff]/30 bg-[#09101d] text-cyan-400 focus:ring-cyan-400/30 disabled:opacity-40"
              />
            ),
          },
        ]
      : []),
    {
      key: 'name',
      header: 'Company',
      render: (company) => (
        <Link
          to={`/companies/${company.id}`}
          className="font-medium text-cyan-300 hover:text-cyan-200 hover:underline"
        >
          {company.name}
        </Link>
      ),
    },
    {
      key: 'industry',
      header: 'Industry',
      render: (company) => company.industry || '—',
    },
    {
      key: 'location',
      header: 'Location',
      render: (company) => company.location || '—',
    },
    {
      key: 'size',
      header: 'Size',
      render: (company) =>
        company.size ? <Badge variant="neutral">{company.size}</Badge> : '—',
    },
    {
      key: 'intentScore',
      header: 'Intent',
      align: 'right',
      render: (company) => intentBadge(company.intentScore),
    },
    {
      key: 'alreadyAdded',
      header: 'Targeting',
      render: (company) =>
        company.alreadyAdded ? (
          <Badge variant="emerald">Added</Badge>
        ) : (
          <Badge variant="neutral">Not added</Badge>
        ),
    },
  ];

  const targetedColumns = [
    {
      key: 'name',
      header: 'Company',
      render: (company) => (
        <Link
          to={`/companies/${company.id}`}
          className="font-medium text-cyan-300 hover:text-cyan-200 hover:underline"
        >
          {company.name}
        </Link>
      ),
    },
    {
      key: 'industry',
      header: 'Industry',
      render: (company) => company.industry || '—',
    },
    {
      key: 'location',
      header: 'Location',
      render: (company) => company.location || '—',
    },
    {
      key: 'size',
      header: 'Size',
      render: (company) =>
        company.size ? <Badge variant="neutral">{company.size}</Badge> : '—',
    },
    {
      key: 'intentScore',
      header: 'Intent',
      align: 'right',
      render: (company) => intentBadge(company.intentScore),
    },
    ...(canModify
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right',
            render: (company) => (
              <Button
                size="sm"
                variant="ghost"
                loading={removingId === company.id}
                onClick={() => handleRemoveCompany(company.id)}
              >
                Remove
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/campaigns" className="text-sm text-cyan-300 hover:text-cyan-200 hover:underline">
            Back to campaigns
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-100">
              {campaign.name}
            </h1>
            <Badge variant={STATUS_BADGE_VARIANT[campaign.status] || 'neutral'}>
              {campaign.status}
            </Badge>
            {campaign.isArchived ? <Badge variant="rose">Archived</Badge> : null}
          </div>
          {campaign.description ? (
            <p className="mt-1 max-w-3xl text-sm text-slate-400">{campaign.description}</p>
          ) : null}
        </div>
        {canModify && !campaign.isArchived ? (
          <Button variant="danger" size="sm" onClick={() => setShowArchive((prev) => !prev)}>
            Archive campaign
          </Button>
        ) : null}
      </div>

      {showArchive ? (
        <Card
          title="Archive campaign"
          subtitle="Archiving hides this campaign from the active campaign list."
        >
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowArchive(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={archiving} onClick={handleArchive}>
              Confirm archive
            </Button>
          </div>
        </Card>
      ) : null}

      <Card>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-5">
          <div>
            <dt className="text-xs text-slate-500">Target industry</dt>
            <dd className="mt-1 text-sm text-slate-200">{campaign.targetIndustry || 'Any'}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Target location</dt>
            <dd className="mt-1 text-sm text-slate-200">{campaign.targetLocation || 'Any'}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Target sizes</dt>
            <dd className="mt-1 flex flex-wrap gap-1">
              {Array.isArray(campaign.targetSizes) && campaign.targetSizes.length > 0 ? (
                campaign.targetSizes.map((size) => (
                  <Badge key={size} variant="neutral">
                    {size}
                  </Badge>
                ))
              ) : (
                <span className="text-sm text-slate-200">Any</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Minimum intent</dt>
            <dd className="mt-1 text-sm tabular-nums text-slate-200">
              {campaign.minIntentScore ?? 0}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Schedule</dt>
            <dd className="mt-1 text-sm text-slate-200">
              {formatDateShort(campaign.startDate)} – {formatDateShort(campaign.endDate)}
            </dd>
          </div>
        </dl>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {analyticsCards.map(([key, label, value]) => (
          <Card key={key} className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
              {label}
            </p>
            <p className="mt-2 text-xl font-semibold tabular-nums text-slate-100">
              {value}
            </p>
          </Card>
        ))}
      </div>

      {actionError ? (
        <ErrorState title="Campaign action failed" message={actionError} />
      ) : null}

      <Card
        title="Matching companies"
        subtitle={`${matchesPagination.total} matching ${matchesPagination.total === 1 ? 'company' : 'companies'}`}
        actions={
          canModifyCompanies ? (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={selectedIds.length === 0 || addingAll}
                loading={addingSelected}
                onClick={handleAddSelected}
              >
                Add selected ({selectedIds.length})
              </Button>
              <Button
                size="sm"
                disabled={matchesPagination.total === 0 || addingSelected}
                loading={addingAll}
                onClick={handleAddAllMatches}
              >
                Add all matches
              </Button>
            </div>
          ) : null
        }
      >
        {canModify && !canModifyCompanies ? (
          <p className="mb-3 text-xs text-amber-300">
            Completed or archived campaigns cannot accept new companies.
          </p>
        ) : null}

        {matches.length === 0 ? (
          <EmptyState
            title="No matching companies"
            description="No active companies match this campaign's target criteria."
          />
        ) : (
          <div className="space-y-4">
            <Table columns={matchColumns} rows={matches} rowKey="id" />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(120,170,255,.10)] pt-4 text-sm text-slate-400">
              <span>
                Page {matchesPagination.page} of {Math.max(matchesPagination.totalPages, 1)}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={matchesPagination.page <= 1}
                  onClick={() => setMatchesPage((prev) => Math.max(1, prev - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={
                    matchesPagination.totalPages === 0 ||
                    matchesPagination.page >= matchesPagination.totalPages
                  }
                  onClick={() => setMatchesPage((prev) => prev + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </Card>

      <Card
        title="Targeted companies"
        subtitle={`${targetedPagination.total} targeted ${targetedPagination.total === 1 ? 'company' : 'companies'}`}
      >
        {targeted.length === 0 ? (
          <EmptyState
            title="No targeted companies yet"
            description="Select matching companies above to add them to this campaign."
          />
        ) : (
          <div className="space-y-4">
            <Table columns={targetedColumns} rows={targeted} rowKey="id" />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(120,170,255,.10)] pt-4 text-sm text-slate-400">
              <span>
                Page {targetedPagination.page} of {Math.max(targetedPagination.totalPages, 1)}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={targetedPagination.page <= 1}
                  onClick={() => setTargetedPage((prev) => Math.max(1, prev - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={
                    targetedPagination.totalPages === 0 ||
                    targetedPagination.page >= targetedPagination.totalPages
                  }
                  onClick={() => setTargetedPage((prev) => prev + 1)}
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

export default CampaignDetailsPage;
