import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { storageService } from '../utils/storage';
import { socketService } from '../services/socket';
import { userAPI } from '../services/api';
import Notification from '../components/Notification';

interface NotificationData {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

interface NotificationContextType {
  showNotification: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  notifications: NotificationData[];
  enableOnlineNotifications: boolean;
  setEnableOnlineNotifications: (enabled: boolean) => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [notifications, setNotifications] = useState<NotificationData[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [enableOnlineNotifications, setEnableOnlineNotifications] = useState<boolean>(
    localStorage.getItem('enableOnlineNotifications') !== 'false' // Activé par défaut
  );
  const socketRef = useRef<Socket | null>(null);
  const isConnectingRef = useRef(false);

  // Sauvegarder la préférence dans localStorage
  useEffect(() => {
    localStorage.setItem('enableOnlineNotifications', String(enableOnlineNotifications));
  }, [enableOnlineNotifications]);

  useEffect(() => {
    const token = storageService.getToken();
    if (!token) return;

    // Si on a déjà un socket connecté ou en cours de connexion, ne rien faire
    if (socketRef.current?.connected || isConnectingRef.current) {
      return;
    }

    isConnectingRef.current = true;

    // Use empty string for relative URL (via NGINX)
    const newSocket = io(`${import.meta.env.VITE_API_URL || ''}/notifications`, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
      autoConnect: true,
    });

    newSocket.on('connect', () => {
      isConnectingRef.current = false;
    });

    newSocket.on('connect_error', () => {
      isConnectingRef.current = false;
    });

    newSocket.on('disconnect', () => {
      isConnectingRef.current = false;
    });

    newSocket.on('friendRequest', (data: { requesterName: string }) => {
      showNotification(`${data.requesterName} vous a envoyé une demande d'ami`, 'info');
      window.dispatchEvent(new CustomEvent('friendRequestReceived'));
    });

    socketRef.current = newSocket;
    setSocket(newSocket);

    // Cleanup - utiliser un timeout pour éviter la déconnexion immédiate en mode dev
    return () => {
      const disconnectTimeout = setTimeout(() => {
        if (socketRef.current?.connected) {
          socketRef.current.disconnect();
        }
      }, 100);

      return () => {
        clearTimeout(disconnectTimeout);
      };
    };
  }, []);

  // Gérer les notifications de statut en ligne des amis
  useEffect(() => {
    if (!enableOnlineNotifications) return;

    const handleFriendOnline = async (data: { userId: number; timestamp: string }) => {
      try {
        // Récupérer le nom de l'utilisateur
        const response = await userAPI.getUserProfile(data.userId);
        const username = response.data.username || response.data.displayName || 'Un ami';
        showNotification(`${username} est maintenant en ligne`, 'success');
      } catch (err) {
        console.error('Error fetching friend info for notification:', err);
      }
    };

    const handleFriendOffline = async (data: { userId: number; timestamp: string }) => {
      try {
        // Récupérer le nom de l'utilisateur
        const response = await userAPI.getUserProfile(data.userId);
        const username = response.data.username || response.data.displayName || 'Un ami';
        showNotification(`${username} s'est déconnecté`, 'info');
      } catch (err) {
        console.error('Error fetching friend info for notification:', err);
      }
    };

    // S'abonner aux événements
    socketService.onFriendOnline(handleFriendOnline);
    socketService.onFriendOffline(handleFriendOffline);

    return () => {
      socketService.offOnlineStatusEvents();
    };
  }, [enableOnlineNotifications]);

  const showNotification = useCallback((message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    const id = Math.random().toString(36).substr(2, 9);
    setNotifications(prev => [...prev, { id, message, type }]);
  }, []);

  const removeNotification = useCallback((id: string) => {
    setNotifications(prev => prev.filter(notif => notif.id !== id));
  }, []);

  return (
    <NotificationContext.Provider value={{
      showNotification,
      notifications,
      enableOnlineNotifications,
      setEnableOnlineNotifications
    }}>
      {children}
      <div className="notifications-container">
        {notifications.map((notif, index) => (
          <div key={notif.id} style={{ marginBottom: index > 0 ? '10px' : '0' }}>
            <Notification
              message={notif.message}
              type={notif.type}
              onClose={() => removeNotification(notif.id)}
            />
          </div>
        ))}
      </div>
    </NotificationContext.Provider>
  );
};

export const useNotification = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotification must be used within NotificationProvider');
  }
  return context;
};
