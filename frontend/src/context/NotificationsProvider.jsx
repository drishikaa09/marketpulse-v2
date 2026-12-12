import { useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import {
  getUnreadNotificationCountRequest,
  markAllNotificationsReadRequest,
  markNotificationReadRequest,
} from '../api/notificationsApi';
import { useToast } from '../components/toastContext';
import { useAuth } from './authContext';
import { NotificationContext } from './notificationContext';

const SOCKET_URL =
  import.meta.env.VITE_API_BASE_URL &&
  !import.meta.env.VITE_API_BASE_URL.startsWith('/')
    ? import.meta.env.VITE_API_BASE_URL.replace(/\/api\/?$/, '')
    : undefined;

export const NotificationsProvider = ({ children }) => {
  const { token } = useAuth();
  const toast = useToast();
  const [unreadCount, setUnreadCount] = useState(0);
  const [connected, setConnected] = useState(false);

  const refreshUnreadCount = useCallback(async () => {
    const count = await getUnreadNotificationCountRequest();
    setUnreadCount(count);
    return count;
  }, []);

  const markRead = useCallback(async (notificationId) => {
    const notification = await markNotificationReadRequest(notificationId);
    if (notification.isRead) {
      await refreshUnreadCount();
    }
    return notification;
  }, [refreshUnreadCount]);

  const markAllRead = useCallback(async () => {
    const modifiedCount = await markAllNotificationsReadRequest();
    setUnreadCount(0);
    return modifiedCount;
  }, []);

  useEffect(() => {
    if (!token) {
      return undefined;
    }

    let active = true;
    getUnreadNotificationCountRequest()
      .then((count) => {
        if (active) setUnreadCount(count);
      })
      .catch((error) => {
        if (active) toast.error(error.message);
      });

    const socket = io(SOCKET_URL, {
      path: '/socket.io',
      auth: { token },
    });
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));
    socket.on('notification:new', (notification) => {
      setUnreadCount((count) => count + 1);
      toast.success(`${notification.title}: ${notification.message}`);
    });

    return () => {
      active = false;
      socket.disconnect();
      setConnected(false);
    };
  }, [token, toast]);

  useEffect(() => {
    if (!token || connected) return undefined;
    const timer = window.setInterval(() => {
      refreshUnreadCount().catch((error) => {
        console.error('Failed to refresh notification count:', error);
      });
    }, 60 * 1000);
    return () => window.clearInterval(timer);
  }, [token, connected, refreshUnreadCount]);

  const value = useMemo(
    () => ({
      unreadCount,
      refreshUnreadCount,
      markRead,
      markAllRead,
    }),
    [unreadCount, refreshUnreadCount, markRead, markAllRead]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};
