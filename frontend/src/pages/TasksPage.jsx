import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getCompaniesRequest } from '../api/companiesApi';
import { getLeadsRequest } from '../api/leadsApi';
import {
  createTaskRequest,
  deleteTaskRequest,
  getTaskRequest,
  getTasksRequest,
  updateTaskRequest,
  updateTaskStatusRequest,
} from '../api/tasksApi';
import { getUsersRequest } from '../api/usersApi';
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
import { canAssignTasks } from '../utils/roles';

const TASK_TABS = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'completed', label: 'Completed' },
];

const STORED_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
];

const STATUS_VARIANTS = {
  pending: 'neutral',
  in_progress: 'blue',
  overdue: 'rose',
  completed: 'emerald',
};

const STATUS_LABELS = {
  pending: 'Pending',
  in_progress: 'In progress',
  overdue: 'Overdue',
  completed: 'Completed',
};

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

const toDateTimeLocal = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
};

const TasksPage = () => {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const isManager = canAssignTasks(user?.role);

  const prefillCompanyId = searchParams.get('companyId') || '';
  const prefillLeadId = searchParams.get('leadId') || '';
  const notificationTaskId = searchParams.get('taskId') || '';
  const shouldOpenPrefill = Boolean(
    prefillCompanyId || prefillLeadId || searchParams.get('new') === '1'
  );

  const [activeTab, setActiveTab] = useState('pending');
  const [assignedToFilter, setAssignedToFilter] = useState('');
  const [page, setPage] = useState(1);

  const [tasks, setTasks] = useState([]);
  const [notificationTask, setNotificationTask] = useState(null);
  const [notificationTaskError, setNotificationTaskError] = useState('');
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  const [companies, setCompanies] = useState([]);
  const [leads, setLeads] = useState([]);
  const [salesUsers, setSalesUsers] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [formMode, setFormMode] = useState(shouldOpenPrefill ? 'create' : '');
  const [editingTask, setEditingTask] = useState(null);
  const [formValues, setFormValues] = useState({
    title: '',
    description: '',
    dueDate: '',
    status: 'pending',
    assignedTo: '',
    companyId: prefillCompanyId,
    leadId: prefillLeadId,
  });
  const [formErrors, setFormErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [updatingTaskId, setUpdatingTaskId] = useState('');

  useEffect(() => {
    if (!notificationTaskId) return undefined;
    let active = true;
    getTaskRequest(notificationTaskId)
      .then((task) => {
        if (active) setNotificationTask(task);
      })
      .catch((requestError) => {
        if (active) setNotificationTaskError(requestError.message);
      });
    return () => {
      active = false;
    };
  }, [notificationTaskId]);

  useEffect(() => {
    let active = true;
    const loadLookups = async () => {
      try {
        const [companyResult, leadRows] = await Promise.all([
          getCompaniesRequest({ limit: 100 }),
          getLeadsRequest(),
        ]);
        if (!active) return;
        setCompanies(Array.isArray(companyResult.data) ? companyResult.data : []);
        setLeads(Array.isArray(leadRows) ? leadRows : []);

        if (user?.role === 'admin') {
          try {
            const users = await getUsersRequest({ limit: 100 });
            if (active) {
              setSalesUsers(
                users.filter(
                  (item) => item.role === 'sales_representative' && item.isActive
                )
              );
            }
          } catch {
            // Non-blocking lookup error
          }
        }
      } catch {
        // Task list still loads independently
      }
    };
    loadLookups();
    return () => {
      active = false;
    };
  }, [user?.role]);

  const fetchTasks = useCallback(() => {
    const validRepFilter =
      isManager && assignedToFilter.trim()
        ? OBJECT_ID_PATTERN.test(assignedToFilter.trim())
          ? assignedToFilter.trim()
          : undefined
        : undefined;

    return getTasksRequest({
      status: activeTab,
      assignedTo: validRepFilter,
      page,
      limit: 10,
    });
  }, [activeTab, assignedToFilter, isManager, page]);

  const filterValidationError =
    isManager &&
    assignedToFilter.trim() &&
    !OBJECT_ID_PATTERN.test(assignedToFilter.trim())
      ? 'Representative filter must be a valid 24-character user ID.'
      : '';

  useEffect(() => {
    if (filterValidationError) {
      return undefined;
    }
    let active = true;

    fetchTasks()
      .then((result) => {
        if (!active) return;
        setTasks(Array.isArray(result.tasks) ? result.tasks : []);
        setPagination(
          result.pagination || { page, limit: 10, total: 0, totalPages: 0 }
        );
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load tasks.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchTasks, filterValidationError, page, reloadNonce]);

  const companyNameById = useMemo(
    () => Object.fromEntries(companies.map((c) => [c.id, c.name])),
    [companies]
  );

  const leadById = useMemo(
    () => Object.fromEntries(leads.map((lead) => [lead.id, lead])),
    [leads]
  );

  const repNameById = useMemo(() => {
    const entries = salesUsers.map((rep) => [rep.id, rep.name]);
    if (user?.id && user?.name) {
      entries.push([user.id, user.name]);
    }
    return Object.fromEntries(entries);
  }, [salesUsers, user]);

  const selectableCompanies = useMemo(() => {
    if (user?.role === 'sales_representative') {
      return companies.filter(
        (company) => String(company.assignedTo) === String(user.id)
      );
    }
    return companies;
  }, [companies, user]);

  const selectableLeads = useMemo(() => {
    if (!formValues.companyId) return leads;
    return leads.filter((lead) => lead.companyId === formValues.companyId);
  }, [formValues.companyId, leads]);

  const refresh = () => {
    setLoading(true);
    setError('');
    setActionError('');
    setReloadNonce((prev) => prev + 1);
  };

  const openCreateForm = () => {
    setFormMode('create');
    setEditingTask(null);
    setFormValues({
      title: '',
      description: '',
      dueDate: '',
      status: 'pending',
      assignedTo: '',
      companyId: '',
      leadId: '',
    });
    setFormErrors({});
    setSubmitError('');
  };

  const openEditForm = (task) => {
    setFormMode('edit');
    setEditingTask(task);
    setFormValues({
      title: task.title || '',
      description: task.description || '',
      dueDate: toDateTimeLocal(task.dueDate),
      status: task.status === 'overdue' ? '' : task.status || 'pending',
      assignedTo: task.assignedTo || '',
      companyId: task.companyId || '',
      leadId: task.leadId || '',
    });
    setFormErrors({});
    setSubmitError('');
  };

  const closeForm = () => {
    setFormMode('');
    setEditingTask(null);
    setFormErrors({});
    setSubmitError('');
    if (searchParams.toString()) {
      setSearchParams({}, { replace: true });
    }
  };

  const validateForm = () => {
    const errors = {};
    const trimmedTitle = formValues.title.trim();
    if (!trimmedTitle) {
      errors.title = 'Task title is required.';
    } else if (trimmedTitle.length > 200) {
      errors.title = 'Task title cannot exceed 200 characters.';
    }

    if (!formValues.dueDate) {
      errors.dueDate = 'Due date is required.';
    } else if (Number.isNaN(new Date(formValues.dueDate).getTime())) {
      errors.dueDate = 'Provide a valid due date.';
    }

    if (isManager) {
      const trimmedRep = formValues.assignedTo.trim();
      if (!trimmedRep) {
        errors.assignedTo = 'Select or enter an active sales representative.';
      } else if (!OBJECT_ID_PATTERN.test(trimmedRep)) {
        errors.assignedTo = 'Assigned representative must be a valid 24-character user ID.';
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitError('');
    if (!validateForm()) return;

    const isEdit = formMode === 'edit' && editingTask;
    const payload = {
      title: formValues.title.trim(),
      dueDate: new Date(formValues.dueDate).toISOString(),
    };

    if (formValues.status) {
      payload.status = formValues.status;
    }

    if (isEdit) {
      payload.description = formValues.description.trim();
      payload.companyId = formValues.companyId || null;
      payload.leadId = formValues.leadId || null;
    } else {
      if (formValues.description.trim()) {
        payload.description = formValues.description.trim();
      }
      if (formValues.companyId) {
        payload.companyId = formValues.companyId;
      }
      if (formValues.leadId) {
        payload.leadId = formValues.leadId;
      }
    }

    if (isManager && formValues.assignedTo.trim()) {
      payload.assignedTo = formValues.assignedTo.trim();
    }

    setSubmitting(true);
    try {
      if (isEdit) {
        await updateTaskRequest(editingTask.id, payload);
        toast.success('Task updated');
      } else {
        await createTaskRequest(payload);
        toast.success('Task created');
      }
      closeForm();
      refresh();
    } catch (err) {
      setSubmitError(err.message || 'Unable to save task.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStatusChange = async (taskId, nextStatus) => {
    if (!nextStatus) return;
    setActionError('');
    setUpdatingTaskId(taskId);
    try {
      await updateTaskStatusRequest(taskId, nextStatus);
      toast.success(
        nextStatus === 'completed' ? 'Task marked complete' : 'Task status updated'
      );
      refresh();
    } catch (err) {
      setActionError(err.message || 'Unable to update task status.');
    } finally {
      setUpdatingTaskId('');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setActionError('');
    setDeleting(true);
    try {
      await deleteTaskRequest(deleteTarget.id);
      toast.success('Task deleted');
      setDeleteTarget(null);
      refresh();
    } catch (err) {
      setActionError(err.message || 'Unable to delete task.');
    } finally {
      setDeleting(false);
    }
  };

  const formatLeadLabel = (lead) => {
    const companyName = companyNameById[lead.companyId] || 'Company';
    return `${companyName} — ${lead.status}`;
  };

  const columns = [
    {
      key: 'title',
      header: 'Task',
      render: (task) => (
        <div className="max-w-xs">
          <p className="font-medium text-slate-100">{task.title}</p>
          {task.description ? (
            <p className="mt-0.5 truncate text-xs text-slate-400">
              {task.description}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'dueDate',
      header: 'Due date',
      render: (task) => {
        const isOverdue = task.status === 'overdue';
        return (
          <span
            className={`whitespace-nowrap tabular-nums ${
              isOverdue ? 'font-semibold text-rose-400' : 'text-slate-300'
            }`}
          >
            {formatDateTime(task.dueDate)}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (task) => (
        <div className="flex items-center gap-2">
          <Badge variant={STATUS_VARIANTS[task.status] || 'neutral'}>
            {STATUS_LABELS[task.status] || task.status}
          </Badge>
          <select
            value={task.status === 'overdue' ? '' : task.status}
            disabled={updatingTaskId === task.id}
            onChange={(event) =>
              handleQuickStatusChange(task.id, event.target.value)
            }
            aria-label={`Change status for ${task.title}`}
            className="rounded-md border border-[#78aaff]/20 bg-[#09101d] px-2 py-1 text-xs text-slate-200 focus:border-cyan-400/70 focus:outline-none"
          >
            {task.status === 'overdue' ? (
              <option value="">Change status...</option>
            ) : null}
            {STORED_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ),
    },
    {
      key: 'related',
      header: 'Related to',
      render: (task) => {
        const linkedLead = task.leadId ? leadById[task.leadId] : null;
        return (
          <div className="flex flex-col gap-0.5 text-xs">
            {task.companyId ? (
              <Link
                to={`/companies/${task.companyId}`}
                className="text-cyan-300 hover:text-cyan-200 hover:underline"
              >
                {companyNameById[task.companyId] || 'View company'}
              </Link>
            ) : null}
            {task.leadId ? (
              <Link
                to="/leads"
                className="text-sky-300 hover:text-sky-200 hover:underline"
              >
                {linkedLead
                  ? `Lead: ${linkedLead.status}`
                  : 'View lead'}
              </Link>
            ) : null}
            {!task.companyId && !task.leadId ? (
              <span className="text-slate-500">—</span>
            ) : null}
          </div>
        );
      },
    },
    ...(isManager
      ? [
          {
            key: 'assignedTo',
            header: 'Assignee',
            render: (task) =>
              repNameById[task.assignedTo] || task.assignedTo || '—',
          },
        ]
      : []),
    {
      key: 'actions',
      header: 'Actions',
      render: (task) => (
        <div className="flex flex-wrap items-center gap-2">
          {task.status !== 'completed' ? (
            <Button
              size="sm"
              variant="secondary"
              loading={updatingTaskId === task.id}
              onClick={() => handleQuickStatusChange(task.id, 'completed')}
            >
              Mark complete
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => openEditForm(task)}
          >
            Edit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setDeleteTarget(task)}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {notificationTaskError ? (
        <ErrorState title="Unable to open the linked task" message={notificationTaskError} />
      ) : notificationTask ? (
        <Card title={`Task: ${notificationTask.title}`}>
          <p className="text-sm text-slate-400">
            Due {formatDateTime(notificationTask.dueDate)} · {STATUS_LABELS[notificationTask.status] || notificationTask.status}
          </p>
          {notificationTask.companyId ? (
            <Link
              to={`/companies/${notificationTask.companyId}`}
              className="mt-2 inline-block text-sm text-cyan-200 hover:text-cyan-100"
            >
              Open related company
            </Link>
          ) : notificationTask.leadId ? (
            <Link
              to={`/leads?leadId=${notificationTask.leadId}`}
              className="mt-2 inline-block text-sm text-cyan-200 hover:text-cyan-100"
            >
              Open related lead
            </Link>
          ) : null}
        </Card>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-100">
            Tasks
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Follow-ups, overdue items, and next actions tied to accounts and leads.
          </p>
        </div>
        <Button
          variant={formMode === 'create' ? 'secondary' : 'primary'}
          onClick={() => (formMode === 'create' ? closeForm() : openCreateForm())}
        >
          {formMode === 'create' ? 'Close form' : 'New task'}
        </Button>
      </div>

      {formMode ? (
        <Card
          title={formMode === 'edit' ? `Edit task — ${editingTask?.title}` : 'New task'}
          subtitle="Assign follow-ups and optionally link them to a company or lead."
        >
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {submitError ? (
              <ErrorState title="Could not save task" message={submitError} />
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                label="Title"
                placeholder="e.g. Call procurement lead"
                value={formValues.title}
                onChange={(event) =>
                  setFormValues((prev) => ({ ...prev, title: event.target.value }))
                }
                error={formErrors.title}
                required
              />
              <Input
                label="Due date"
                type="datetime-local"
                value={formValues.dueDate}
                onChange={(event) =>
                  setFormValues((prev) => ({ ...prev, dueDate: event.target.value }))
                }
                error={formErrors.dueDate}
                required
              />
              <Select
                label="Status"
                options={
                  formMode === 'edit' && editingTask?.status === 'overdue'
                    ? [
                        { value: '', label: 'Keep current (Overdue)' },
                        ...STORED_STATUS_OPTIONS,
                      ]
                    : STORED_STATUS_OPTIONS
                }
                value={formValues.status}
                onChange={(event) =>
                  setFormValues((prev) => ({ ...prev, status: event.target.value }))
                }
              />
              <Select
                label="Company"
                placeholder="Optional company"
                options={selectableCompanies.map((company) => ({
                  value: company.id,
                  label: company.name,
                }))}
                value={formValues.companyId}
                onChange={(event) => {
                  const nextCompanyId = event.target.value;
                  setFormValues((prev) => {
                    const currentLead = leadById[prev.leadId];
                    const keepLead =
                      !nextCompanyId ||
                      (currentLead && currentLead.companyId === nextCompanyId);
                    return {
                      ...prev,
                      companyId: nextCompanyId,
                      leadId: keepLead ? prev.leadId : '',
                    };
                  });
                }}
              />
              <Select
                label="Lead"
                placeholder="Optional lead"
                options={selectableLeads.map((lead) => ({
                  value: lead.id,
                  label: formatLeadLabel(lead),
                }))}
                value={formValues.leadId}
                onChange={(event) =>
                  setFormValues((prev) => ({ ...prev, leadId: event.target.value }))
                }
              />
              {isManager ? (
                user?.role === 'admin' ? (
                  <Select
                    label="Assigned representative"
                    placeholder="Select representative"
                    options={salesUsers.map((rep) => ({
                      value: rep.id,
                      label: rep.name,
                    }))}
                    value={formValues.assignedTo}
                    onChange={(event) =>
                      setFormValues((prev) => ({
                        ...prev,
                        assignedTo: event.target.value,
                      }))
                    }
                    error={formErrors.assignedTo}
                    required
                  />
                ) : (
                  <Input
                    label="Assigned representative ID"
                    placeholder="24-character sales rep user ID"
                    value={formValues.assignedTo}
                    onChange={(event) =>
                      setFormValues((prev) => ({
                        ...prev,
                        assignedTo: event.target.value,
                      }))
                    }
                    error={formErrors.assignedTo}
                    required
                  />
                )
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="task-description" className="text-sm font-medium text-slate-200">
                Description
              </label>
              <textarea
                id="task-description"
                rows={3}
                maxLength={2000}
                placeholder="Optional context or checklist..."
                value={formValues.description}
                onChange={(event) =>
                  setFormValues((prev) => ({
                    ...prev,
                    description: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-[#78aaff]/20 bg-[#09101d] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={closeForm}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting}>
                {formMode === 'edit' ? 'Save changes' : 'Create task'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {deleteTarget ? (
        <Card
          title="Delete task"
          subtitle={`Permanently delete "${deleteTarget.title}"?`}
        >
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={handleDeleteConfirm}>
              Confirm delete
            </Button>
          </div>
        </Card>
      ) : null}

      {actionError ? (
        <ErrorState title="Task action failed" message={actionError} />
      ) : null}

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div
            role="tablist"
            aria-label="Task status tabs"
            className="flex flex-wrap gap-2"
          >
            {TASK_TABS.map((tab) => {
              const selected = activeTab === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setActiveTab(tab.value);
                    setPage(1);
                    setLoading(true);
                  }}
                  className={`rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors ${
                    selected
                      ? 'border-cyan-300/30 bg-cyan-400/15 text-cyan-200'
                      : 'border-[rgba(120,170,255,.14)] bg-[#09101d] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {isManager ? (
            <div className="w-full sm:w-64">
              {user?.role === 'admin' ? (
                <Select
                  label="Filter by representative"
                  placeholder="All representatives"
                  options={salesUsers.map((rep) => ({
                    value: rep.id,
                    label: rep.name,
                  }))}
                  value={assignedToFilter}
                  onChange={(event) => {
                    setAssignedToFilter(event.target.value);
                    setPage(1);
                    setLoading(true);
                  }}
                />
              ) : (
                <Input
                  label="Filter by rep ID"
                  placeholder="Optional 24-char rep ID"
                  value={assignedToFilter}
                  onChange={(event) => {
                    setAssignedToFilter(event.target.value);
                    setPage(1);
                  }}
                />
              )}
            </div>
          ) : null}
        </div>
      </Card>

      <Card
        title={`${STATUS_LABELS[activeTab]} tasks`}
        subtitle={`${pagination.total} ${pagination.total === 1 ? 'task' : 'tasks'} found`}
      >
        {loading && !filterValidationError ? (
          <LoadingState label="Loading tasks..." />
        ) : filterValidationError || error ? (
          <ErrorState
            title="Unable to load tasks"
            message={filterValidationError || error}
            onRetry={refresh}
          />
        ) : tasks.length === 0 ? (
          <EmptyState
            title={`No ${STATUS_LABELS[activeTab].toLowerCase()} tasks`}
            description="Create a task or switch status tabs."
            action={
              <Button size="sm" onClick={openCreateForm}>
                New task
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            <Table columns={columns} rows={tasks} rowKey="id" />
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

export default TasksPage;
