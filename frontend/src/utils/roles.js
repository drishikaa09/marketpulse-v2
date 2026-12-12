export const ROLES = Object.freeze([
  'admin',
  'sales_manager',
  'sales_representative',
  'marketing_manager',
]);

const ROLE_LABELS = Object.freeze({
  admin: 'Admin',
  sales_manager: 'Sales Manager',
  sales_representative: 'Sales Representative',
  marketing_manager: 'Marketing Manager',
});

export const formatRoleLabel = (role) => ROLE_LABELS[role] || role || 'Unknown';

export const canAccessCompanies = (role) => ROLES.includes(role);

export const canCreateCompany = (role) =>
  role === 'admin' || role === 'sales_manager';

export const canAccessContacts = (role) => ROLES.includes(role);

export const canAccessLeads = (role) =>
  role === 'admin' || role === 'sales_manager' || role === 'sales_representative';

export const canAccessCampaigns = (role) =>
  role === 'admin' || role === 'marketing_manager' || role === 'sales_manager';

export const canManageCampaigns = (role) =>
  role === 'admin' || role === 'marketing_manager';

export const canAccessTasks = (role) =>
  role === 'admin' || role === 'sales_manager' || role === 'sales_representative';

export const canAssignTasks = (role) =>
  role === 'admin' || role === 'sales_manager';
