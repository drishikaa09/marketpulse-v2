import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getDashboardRequest } from '../api/analyticsApi';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Table,
} from '../components/ui';

const COLORS = {
  primary: '#4f46e5',
  secondary: '#64748b',
  accent: '#10b981',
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
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    getDashboardRequest()
      .then((data) => {
        if (!active) return;
        setDashboard(data);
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

  const metricCards = [
    ['totalCompanies', 'Total companies', numberFormatter.format(metrics.totalCompanies)],
    ['totalContacts', 'Total contacts', numberFormatter.format(metrics.totalContacts)],
    ['totalLeads', 'Total leads', numberFormatter.format(metrics.totalLeads)],
    ['highIntentAccounts', 'High-intent accounts', numberFormatter.format(metrics.highIntentAccounts)],
    ['activeCampaigns', 'Active campaigns', numberFormatter.format(metrics.activeCampaigns)],
    ['convertedLeads', 'Converted leads', numberFormatter.format(metrics.convertedLeads)],
    ['conversionRate', 'Conversion rate', `${Number(metrics.conversionRate).toFixed(1)}%`],
    ['revenuePipeline', 'Revenue pipeline', currencyFormatter.format(metrics.revenuePipeline)],
  ].filter(([key]) => Object.prototype.hasOwnProperty.call(metrics, key));

  const statusData = Array.isArray(charts.leadsByStatus)
    ? charts.leadsByStatus.map((item) => ({
        status: item.status,
        label: capitalizeStatus(item.status),
        count: item.count,
      }))
    : [];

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

  const highIntentColumns = [
    { key: 'name', header: 'Company' },
    {
      key: 'industry',
      header: 'Industry',
      render: (company) => company.industry || '—',
    },
    {
      key: 'intentScore',
      header: 'Intent',
      align: 'right',
      render: (company) => (
        <Badge variant="emerald" className="ml-auto">
          {numberFormatter.format(company.intentScore)}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">
          Current account, pipeline, and intent overview.
        </p>
      </div>

      {metricCards.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {metricCards.map(([key, label, value]) => (
            <Card key={key} className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {label}
              </p>
              <p className="mt-2 text-xl font-semibold tabular-nums text-slate-900">
                {value}
              </p>
            </Card>
          ))}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        {Object.prototype.hasOwnProperty.call(charts, 'leadsByStatus') ? (
          <Card title="Leads by status" subtitle="Current lead pipeline">
            {statusData.length === 0 ? (
              <ChartEmpty title="No leads" />
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusData} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
                    <CartesianGrid stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#64748b', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tickFormatter={(value) => numberFormatter.format(value)}
                      tick={{ fill: '#64748b', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => [numberFormatter.format(value), 'Leads']}
                      contentStyle={{ borderRadius: 6, borderColor: '#e2e8f0', fontSize: 12 }}
                    />
                    <Bar
                      dataKey="count"
                      name="Leads"
                      fill={COLORS.primary}
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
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
                  <LineChart data={monthlyData} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
                    <CartesianGrid stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: '#64748b', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tickFormatter={(value) => numberFormatter.format(value)}
                      tick={{ fill: '#64748b', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => [numberFormatter.format(value), 'Leads']}
                      contentStyle={{ borderRadius: 6, borderColor: '#e2e8f0', fontSize: 12 }}
                    />
                    <Line
                      type="linear"
                      dataKey="count"
                      name="Leads"
                      stroke={COLORS.primary}
                      strokeWidth={2}
                      dot={{ r: 3, fill: COLORS.primary }}
                      activeDot={{ r: 4 }}
                      isAnimationActive={false}
                    />
                  </LineChart>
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

      <div className="grid gap-4 xl:grid-cols-2">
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

        <Card title="Campaign performance" subtitle="Campaign analytics">
          <EmptyState
            title="Campaigns are not enabled yet"
            description="Campaign performance will appear when campaigns are available."
          />
        </Card>
      </div>
    </div>
  );
};

export default DashboardPage;
