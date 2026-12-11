import { Card, EmptyState } from '../components/ui';

const LeadsPage = () => (
  <div className="space-y-6">
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Leads</h1>
      <p className="mt-1 text-sm text-slate-600">
        Sales pipeline opportunities and follow-up tracking.
      </p>
    </div>

    <Card>
      <EmptyState
        title="Leads workspace coming soon"
        description="The Leads interface will be connected to /api/leads in an upcoming frontend segment."
      />
    </Card>
  </div>
);

export default LeadsPage;
