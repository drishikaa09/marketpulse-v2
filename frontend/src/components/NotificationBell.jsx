import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getNotificationsRequest } from '../api/notificationsApi';
import { useToast } from './toastContext';
import { useNotifications } from '../context/notificationContext';
import { getNotificationPath } from '../utils/notificationLinks';

const NotificationBell = () => {
  const { unreadCount, markRead } = useNotifications();
  const toast = useToast();
  const navigate = useNavigate();
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const result = await getNotificationsRequest({ page: 1, limit: 5 });
      setNotifications(result.notifications);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, []);

  const openNotification = async (notification) => {
    if (!notification.isRead) {
      try {
        await markRead(notification.id);
      } catch (error) {
        toast.error(error.message);
      }
    }
    setOpen(false);
    navigate(getNotificationPath(notification));
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen) loadNotifications();
        }}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[rgba(120,170,255,.12)] text-slate-300 hover:bg-white/[0.04] hover:text-cyan-200"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
      >
        <Bell size={17} />
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-cyan-400 px-1 text-[10px] font-bold leading-4 text-slate-950">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-11 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[rgba(120,170,255,.16)] bg-[#101b2b]/[.98] shadow-2xl">
          <div className="flex items-center justify-between border-b border-[rgba(120,170,255,.10)] px-4 py-3">
            <p className="text-sm font-semibold text-slate-100">Notifications</p>
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-cyan-200 hover:text-cyan-100"
            >
              View all
            </Link>
          </div>
          {loading ? (
            <p className="px-4 py-5 text-sm text-slate-400">Loading notifications…</p>
          ) : notifications.length ? (
            <div className="max-h-96 overflow-auto">
              {notifications.map((notification) => (
                <button
                  type="button"
                  key={notification.id}
                  onClick={() => openNotification(notification)}
                  className={`block w-full border-b border-[rgba(120,170,255,.07)] px-4 py-3 text-left hover:bg-cyan-400/[0.05] ${
                    notification.isRead ? '' : 'bg-cyan-400/[0.035]'
                  }`}
                >
                  <span className="block text-sm font-medium text-slate-100">
                    {notification.title}
                  </span>
                  <span className="mt-1 block line-clamp-2 text-xs text-slate-400">
                    {notification.message}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="px-4 py-5 text-sm text-slate-400">You’re all caught up.</p>
          )}
        </div>
      ) : null}
    </div>
  );
};

export default NotificationBell;
