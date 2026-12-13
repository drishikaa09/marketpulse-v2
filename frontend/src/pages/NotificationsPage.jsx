import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getNotificationsRequest } from '../api/notificationsApi';
import { Button, Card, EmptyState, ErrorState, LoadingState } from '../components/ui';
import { useToast } from '../components/toastContext';
import { useNotifications } from '../context/notificationContext';
import { getNotificationPath } from '../utils/notificationLinks';

const NotificationsPage = () => {
  const toast = useToast();
  const { markRead, markAllRead, refreshUnreadCount } = useNotifications();
  const [notifications, setNotifications] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  const fetchNotifications = useCallback(() => {
    getNotificationsRequest({
      page: pagination.page,
      limit: pagination.limit,
      unread: unreadOnly ? 'true' : undefined,
    })
      .then((result) => {
        setNotifications(result.notifications);
        setPagination(result.pagination);
        setError('');
      })
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [pagination.page, pagination.limit, unreadOnly]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications, reload]);

  const handleRead = async (id) => {
    try {
      setLoading(true);
      await markRead(id);
      setReload((value) => value + 1);
    } catch (requestError) {
      toast.error(requestError.message);
    }
  };

  const handleReadAll = async () => {
    try {
      setLoading(true);
      await markAllRead();
      await refreshUnreadCount();
      setReload((value) => value + 1);
    } catch (requestError) {
      toast.error(requestError.message);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[.18em] text-cyan-300 uppercase">
            Inbox
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-100">Notifications</h1>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(event) => {
                setLoading(true);
                setUnreadOnly(event.target.checked);
                setPagination((current) => ({ ...current, page: 1 }));
              }}
              className="accent-cyan-400"
            />
            Unread only
          </label>
          <Button variant="secondary" size="sm" onClick={handleReadAll}>
            Mark all read
          </Button>
        </div>
      </div>

      <Card>
        {loading ? (
          <LoadingState label="Loading notifications…" />
        ) : error ? (
          <ErrorState
            message={error}
            onRetry={() => setReload((value) => value + 1)}
          />
        ) : notifications.length ? (
          <div className="divide-y divide-[rgba(120,170,255,.10)]">
            {notifications.map((notification) => (
              <article
                key={notification.id}
                className={`flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between ${
                  notification.isRead ? '' : 'border-l-2 border-cyan-300 pl-3'
                }`}
              >
                <Link
                  to={getNotificationPath(notification)}
                  onClick={() => {
                    if (!notification.isRead) handleRead(notification.id);
                  }}
                  className="min-w-0 flex-1"
                >
                  <h2 className="text-sm font-semibold text-slate-100">
                    {notification.title}
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">{notification.message}</p>
                  <time className="mt-2 block text-xs text-slate-500">
                    {new Date(notification.createdAt).toLocaleString()}
                  </time>
                </Link>
                {!notification.isRead ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleRead(notification.id)}
                  >
                    Mark read
                  </Button>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No notifications"
            description={unreadOnly ? 'There are no unread notifications.' : 'You’re all caught up.'}
          />
        )}
      </Card>

      <div className="flex items-center justify-between text-sm text-slate-400">
        <span>
          Page {pagination.page} of {Math.max(pagination.totalPages, 1)}
        </span>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={pagination.page <= 1 || loading}
            onClick={() => {
              setLoading(true);
              setPagination((current) => ({ ...current, page: current.page - 1 }));
            }}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={pagination.page >= pagination.totalPages || loading}
            onClick={() => {
              setLoading(true);
              setPagination((current) => ({ ...current, page: current.page + 1 }));
            }}
          >
            Next
          </Button>
        </div>
      </div>
    </section>
  );
};

export default NotificationsPage;
