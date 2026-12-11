import { Card, EmptyState } from '../components/ui';

const ContactsPage = () => (
  <div className="space-y-6">
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Contacts</h1>
      <p className="mt-1 text-sm text-slate-600">
        Company contacts directory and interaction stakeholders.
      </p>
    </div>

    <Card>
      <EmptyState
        title="Contacts workspace coming soon"
        description="The Contacts interface will be connected to /api/contacts in an upcoming frontend segment."
      />
    </Card>
  </div>
);

export default ContactsPage;
