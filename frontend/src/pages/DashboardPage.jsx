import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Pie,
  PieChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getDashboardRequest } from '../api/analyticsApi';
import { getActivitiesRequest } from '../api/activitiesApi';
import { getCompaniesRequest } from '../api/companiesApi';
import { askAssistantRequest } from '../api/aiApi';
import { useAuth } from '../context/authContext';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Table,
} from '../components/ui';

const COLORS = {
  primary: '#20CFFF',
  secondary: '#477FA8',
  accent: '#268BFF',
};

const numberFormatter = new Intl.NumberFormat('en-US');
const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const capitalizeStatus = (value) =>
  typeof value === 'string'
    ? value.charAt(0).toUpperCase() + value.slice(1)
    : String(value);

const truncateLabel = (value, length = 18) => {
  const text = String(value || '');
  return text.length > length ? `${text.slice(0, length - 1)}...` : text;
};

const ChartEmpty = ({ title = 'No data available' }) => (
  <div className="flex h-64 items-center justify-center">
    <EmptyState title={title} description="There is no matching data for this view." />
  </div>
);

const DashboardPage = () => {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [recentActivities, setRecentActivities] = useState([]);
  const [companyNames, setCompanyNames] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [assistantQuestion, setAssistantQuestion] = useState('');
  const [assistantResult, setAssistantResult] = useState(null);
  const [assistantError, setAssistantError] = useState('');
  const [assistantLoading, setAssistantLoading] = useState(false);

  const askAssistant = async (question = assistantQuestion) => {
    setAssistantError('');
    setAssistantLoading(true);
    try {
      setAssistantResult(await askAssistantRequest(question));
    } catch (err) {
      setAssistantError(err.message || 'Unable to answer that question.');
    } finally {
      setAssistantLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      getDashboardRequest(),
      getActivitiesRequest({ limit: 6, page: 1 }),
      getCompaniesRequest({ limit: 100 }),
    ])
      .then(([data, activityResult, companyResult]) => {
        if (!active) return;
        setDashboard(data);
        setRecentActivities(activityResult.activities || []);
        setCompanyNames(Object.fromEntries(
          (companyResult.data || []).map((company) => [company.id, company.name])
        ));
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadNonce]);

  if (loading) {
    return <LoadingState label="Loading dashboard..." />;
  }

  if (error) {
    return (
      <ErrorState
        title="Unable to load dashboard"
        message={error}
        onRetry={() => {
          setLoading(true);
          setReloadNonce((prev) => prev + 1);
        }}
      />
    );
  }

  const metrics = dashboard?.metrics || {};
  const charts = dashboard?.charts || {};

  const statusData = Array.isArray(charts.leadsByStatus)
    ? charts.leadsByStatus.map((item) => ({
        status: item.status,
        label: capitalizeStatus(item.status),
        count: item.count,
      }))
    : [];

  const openLeadStatuses = ['new', 'contacted', 'qualified', 'proposal', 'negotiation'];
  const openLeadCount = statusData
    .filter((item) => openLeadStatuses.includes(item.status))
    .reduce((sum, item) => sum + Number(item.count || 0), 0);

  const metricCards = [
    ['totalCompanies', 'Total companies', numberFormatter.format(metrics.totalCompanies)],
    ['highIntentAccounts', 'High-intent accounts', numberFormatter.format(metrics.highIntentAccounts)],
    ['activeLeads', 'Active leads', numberFormatter.format(openLeadCount)],
    ['revenuePipeline', 'Revenue pipeline', currencyFormatter.format(metrics.revenuePipeline)],
    ['conversionRate', 'Conversion rate', `${Number(metrics.conversionRate).toFixed(1)}%`],
    ['activeCampaigns', 'Active campaigns', numberFormatter.format(metrics.activeCampaigns)],
  ].filter(([key]) => {
    if (key === 'activeLeads') return Object.prototype.hasOwnProperty.call(charts, 'leadsByStatus');
    return Object.prototype.hasOwnProperty.call(metrics, key);
  });

  const industryData = Array.isArray(charts.companiesByIndustry)
    ? charts.companiesByIndustry.map((item) => ({
        industry: item.industry,
        label: truncateLabel(item.industry),
        count: item.count,
      }))
    : [];

  const monthlyData = Array.isArray(charts.monthlyLeadGeneration)
    ? charts.monthlyLeadGeneration.map((item) => ({
        month: item.month,
        count: item.count,
      }))
    : [];

  const salesRepData = Array.isArray(charts.salesRepPerformance)
    ? charts.salesRepPerformance
        .filter((item) => Number(item.totalLeads) > 0)
        .sort((left, right) => right.totalLeads - left.totalLeads)
        .slice(0, 8)
    : [];

  const highIntentCompanies = Array.isArray(charts.highIntentCompanies)
    ? charts.highIntentCompanies
    : [];

  const hasCampaignPerformance = Object.prototype.hasOwnProperty.call(
    charts,
    'campaignPerformance'
  );
  const campaignPerformanceData = Array.isArray(charts.campaignPerformance)
    ? charts.campaignPerformance.map((item) => ({
        ...item,
        label: truncateLabel(item.name),
      }))
    : [];

  const highIntentColumns = [
    {
      key: 'name',
      header: 'Company',
      render: (company) => (
        <Link to={`/companies/${company.id}`} className="font-medium text-cyan-300 hover:text-cyan-200">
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
      key: 'intentScore',
      header: 'Intent',
      align: 'right',
      render: (company) => {
        const classification =
          company.intentScore >= 70
            ? ['High', 'emerald']
            : company.intentScore >= 40
              ? ['Medium', 'amber']
              : ['Low', 'neutral'];
        return (
          <div className="flex min-w-28 items-center justify-end gap-2">
            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-700">
              <div
                className="h-full rounded-full bg-cyan-400"
                style={{ width: `${Math.min(100, company.intentScore)}%` }}
              />
            </div>
            <Badge variant={classification[1]}>{classification[0]}</Badge>
            <span className="w-8 text-right tabular-nums text-slate-200">
              {numberFormatter.format(company.intentScore)}
            </span>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      {user?.role !== 'marketing_manager' ? (
        <Card title="Sales assistant" subtitle="Ask about your in-scope companies, activity and follow-ups.">
          <form onSubmit={(event) => { event.preventDefault(); askAssistant(); }} className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input aria-label="Ask the sales assistant" className="min-w-0 flex-1 rounded-lg border border-[#78aaff]/20 bg-[#09101d] px-3 py-2 text-sm text-slate-100" placeholder="Which companies should I contact today?" value={assistantQuestion} onChange={(event) => setAssistantQuestion(event.target.value)} />
              <button className="rounded-md bg-cyan-400 px-4 py-2 text-sm font-medium text-slate-950 disabled:opacity-50" type="submit" disabled={assistantLoading || !assistantQuestion.trim()}>{assistantLoading ? 'Thinking…' : 'Ask'}</button>
            </div>
            <div className="flex flex-wrap gap-2">
              {['Which companies should I contact today?', 'Show accounts with recent activity', 'Which follow-ups are overdue?'].map((prompt) => <button key={prompt} type="button" className="rounded-full border border-[rgba(120,170,255,.18)] px-3 py-1 text-xs text-slate-300 hover:border-cyan-300/40" onClick={() => { setAssistantQuestion(prompt); askAssistant(prompt); }}>{prompt}</button>)}
            </div>
          </form>
          {assistantError ? <p role="alert" className="mt-3 text-sm text-rose-300">{assistantError}</p> : null}
          {assistantResult ? <div className="mt-4 space-y-3 rounded-lg border border-[rgba(120,170,255,.14)] p-3">
            <div className="flex items-start gap-2"><Badge variant={assistantResult.source === 'llm' ? 'blue' : 'neutral'}>{assistantResult.source === 'llm' ? 'AI' : 'Rule-based'}</Badge><p className="text-sm text-slate-200">{assistantResult.answer}</p></div>
            {assistantResult.companies?.length ? <div className="flex flex-wrap gap-2">{assistantResult.companies.map((company) => <Link key={company.id} className="text-sm text-cyan-300 hover:underline" to={`/companies/${company.id}`}>{company.name}</Link>)}</div> : <p className="text-sm text-slate-400">No companies were referenced.</p>}
            {!assistantResult.aiConfigured ? <p className="text-xs text-slate-500">No AI key is configured; this answer uses the rule-based fallback.</p> : null}
          </div> : null}
        </Card>
      ) : null}
      <div>
        <p className="text-xs font-medium uppercase tracking-[.18em] text-cyan-300/70">Revenue intelligence</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100">
          Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, {String(user?.name || 'there').split(' ')[0]}
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Your accounts, pipeline, and intent signals at a glance.
        </p>
      </div>

      {metricCards.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {metricCards.map(([key, label, value]) => (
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
      ) : null}

      <Card title="Recent activity" subtitle="Newest events">
        {recentActivities.length === 0 ? (
          <EmptyState title="No recent activity" description="Tracked events will appear here." />
        ) : (
          <div className="divide-y divide-[rgba(120,170,255,.08)]">
            {recentActivities.slice(0, 6).map((activity) => (
              <div key={activity.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <span className="h-2 w-2 shrink-0 rounded-full bg-cyan-400 shadow-[0_0_12px_rgba(32,207,255,.5)]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-slate-200">{capitalizeStatus(activity.eventType?.replaceAll('_', ' ') || 'Activity')}</p>
                  <p className="text-xs text-slate-500">{companyNames[activity.companyId] || 'Company'}</p>
                </div>
                <p className="whitespace-nowrap text-xs tabular-nums text-slate-500">
                  {activity.occurredAt ? new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(
                    Math.round((new Date(activity.occurredAt).getTime() - Date.now()) / 3600000),
                    'hour'
                  ) : '—'}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        {Object.prototype.hasOwnProperty.call(charts, 'leadsByStatus') ? (
          <Card title="Leads by status" subtitle="Current lead pipeline">
            {statusData.length === 0 ? (
              <ChartEmpty title="No leads" />
            ) : (
              <div className="grid h-64 grid-cols-[minmax(180px,1fr)_auto] items-center gap-3">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="count"
                      nameKey="label"
                      innerRadius={58}
                      outerRadius={86}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      {statusData.map((item, index) => (
                        <Cell
                          key={item.status}
                          fill={['#20CFFF','#268BFF','#477FA8','#10B981','#F59E0B','#94A3B8','#EF4444'][index % 7]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [numberFormatter.format(value), name]}
                      contentStyle={{ borderRadius: 6, borderColor: 'rgba(120,170,255,.18)', background: '#101B2B', color: '#F1F5FA', fontSize: 12 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                  {statusData.map((item, index) => (
                    <div key={item.status} className="flex min-w-32 items-center justify-between gap-3 text-xs">
                      <span className="flex items-center gap-2 text-slate-400">
                        <span className="h-2 w-2 rounded-full" style={{ background: ['#20CFFF','#268BFF','#477FA8','#10B981','#F59E0B','#94A3B8','#EF4444'][index % 7] }} />
                        {item.label}
                      </span>
                      <span className="tabular-nums text-slate-200">{numberFormatter.format(item.count)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        ) : null}

        <Card title="Companies by industry" subtitle="Top industries">
          {industryData.length === 0 ? (
            <ChartEmpty title="No industry data" />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={industryData}
                  layout="vertical"
                  margin={{ top: 8, right: 8, bottom: 8, left: 8 }}
                >
                  <CartesianGrid stroke="#e2e8f0" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tickFormatter={(value) => numberFormatter.format(value)}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={120}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [numberFormatter.format(value), 'Companies']}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.industry || 'Industry'
                    }
                    contentStyle={{ borderRadius: 6, borderColor: '#e2e8f0', fontSize: 12 }}
                  />
                  <Bar
                    dataKey="count"
                    name="Companies"
                    fill={COLORS.secondary}
                    radius={[0, 3, 3, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {Object.prototype.hasOwnProperty.call(charts, 'monthlyLeadGeneration') ? (
          <Card title="Monthly lead generation" subtitle="Last six calendar months">
            {monthlyData.length === 0 ? (
              <ChartEmpty title="No monthly lead data" />
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlyData} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
                    <defs>
                      <linearGradient id="leadArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#20CFFF" stopOpacity={0.32} />
                        <stop offset="100%" stopColor="#268BFF" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(120,170,255,.10)" vertical={false} />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: '#91A2B7', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tickFormatter={(value) => numberFormatter.format(value)}
                      tick={{ fill: '#91A2B7', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => [numberFormatter.format(value), 'Leads']}
                      contentStyle={{ borderRadius: 6, borderColor: 'rgba(120,170,255,.18)', background: '#101B2B', color: '#F1F5FA', fontSize: 12 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="count"
                      name="Leads"
                      stroke={COLORS.primary}
                      fill="url(#leadArea)"
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        ) : null}

        {Object.prototype.hasOwnProperty.call(charts, 'salesRepPerformance') ? (
          <Card title="Sales representative performance" subtitle="Top reps with leads">
            {salesRepData.length === 0 ? (
              <ChartEmpty title="No sales representative data" />
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={salesRepData}
                    margin={{ top: 8, right: 8, bottom: 8, left: 0 }}
                  >
                    <CartesianGrid stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      interval={0}
                    />
                    <YAxis
                      allowDecimals={false}
                      tickFormatter={(value) => numberFormatter.format(value)}
                      tick={{ fill: '#64748b', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => numberFormatter.format(value)}
                      contentStyle={{ borderRadius: 6, borderColor: '#e2e8f0', fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="totalLeads"
                      name="Total"
                      fill={COLORS.primary}
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="convertedLeads"
                      name="Converted"
                      fill={COLORS.accent}
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        ) : null}
      </div>

      <div className={`grid gap-4 ${hasCampaignPerformance ? 'xl:grid-cols-2' : ''}`}>
        <Card
          title="High-intent companies"
          subtitle={`${highIntentCompanies.length} ${highIntentCompanies.length === 1 ? 'company' : 'companies'}`}
        >
          {highIntentCompanies.length === 0 ? (
            <EmptyState
              title="No high-intent companies"
              description="Companies with an intent score of 70 or higher will appear here."
            />
          ) : (
            <Table
              columns={highIntentColumns}
              rows={highIntentCompanies}
              rowKey="id"
            />
          )}
        </Card>

        {hasCampaignPerformance ? (
          <Card title="Campaign performance" subtitle="Recent non-archived campaigns">
            {campaignPerformanceData.length === 0 ? (
              <ChartEmpty title="No campaign performance data" />
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={campaignPerformanceData}
                    margin={{ top: 8, right: 8, bottom: 8, left: 0 }}
                  >
                    <CartesianGrid stroke="rgba(120,170,255,.10)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#91A2B7', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      interval={0}
                    />
                    <YAxis
                      allowDecimals={false}
                      tickFormatter={(value) => numberFormatter.format(value)}
                      tick={{ fill: '#91A2B7', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => numberFormatter.format(value)}
                      labelFormatter={(_, payload) =>
                        payload?.[0]?.payload?.name || 'Campaign'
                      }
                      contentStyle={{ borderRadius: 6, borderColor: 'rgba(120,170,255,.18)', background: '#101B2B', color: '#F1F5FA', fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="targetedCompanies"
                      name="Targeted"
                      fill={COLORS.secondary}
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="enquiries"
                      name="Enquiries"
                      fill={COLORS.primary}
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="convertedLeads"
                      name="Converted"
                      fill={COLORS.accent}
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        ) : null}
      </div>
    </div>
  );
};

export default DashboardPage;
