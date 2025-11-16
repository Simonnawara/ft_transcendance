// frontend_B/src/hooks/useOnlineStatus.ts - Hook pour gérer le statut en ligne dynamique
import { useEffect } from 'react';
import { useUser } from '../contexts/UserContext';
import { socketService } from '../services/socket';

export function useOnlineStatus() {
  const { user, setOnlineStatus } = useUser();

  // Marquer comme en ligne au montage du composant et émettre via WebSocket
  useEffect(() => {
    if (user && user.isOnline !== true) {
      setOnlineStatus(true);
      // Émettre l'événement via WebSocket
      socketService.setUserOnline(user.id);
    }

    return () => {
      // Marquer comme hors ligne lors du démontage
      if (user) {
        socketService.setUserOffline(user.id);
      }
    };
  }, [user?.id, setOnlineStatus]); // Include setOnlineStatus but check user.isOnline to prevent loops

  // Gérer les événements de visibilité de la page
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (user) {
        const isOnline = !document.hidden;
        // Only update if status changed
        if (user.isOnline !== isOnline) {
          setOnlineStatus(isOnline);
          // Émettre via WebSocket
          if (isOnline) {
            socketService.setUserOnline(user.id);
          } else {
            socketService.setUserOffline(user.id);
          }
        }
      }
    };

    // Gérer la fermeture de la page/onglet
    const handleBeforeUnload = () => {
      if (user) {
        // Utiliser sendBeacon pour une requête asynchrone même si la page se ferme
        navigator.sendBeacon(
          `${import.meta.env.VITE_API_URL}/users/me/status/offline`,
          JSON.stringify({}),
        );
        socketService.setUserOffline(user.id);
      }
    };

    // Gérer la perte de focus de la fenêtre
    const handleBlur = () => {
      if (user) {
        setTimeout(() => {
          if (document.hidden && user.isOnline !== false) {
            setOnlineStatus(false);
            socketService.setUserOffline(user.id);
          }
        }, 5000); // Attendre 5 secondes avant de marquer comme hors ligne
      }
    };

    const handleFocus = () => {
      if (user && user.isOnline !== true) {
        setOnlineStatus(true);
        socketService.setUserOnline(user.id);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, [user?.id, user?.isOnline, setOnlineStatus]); // Include user.isOnline to check for changes

  // Heartbeat pour maintenir le statut en ligne
  useEffect(() => {
    if (!user) return;

    const heartbeat = setInterval(() => {
      if (!document.hidden && user && user.isOnline !== true) {
        setOnlineStatus(true);
        socketService.setUserOnline(user.id);
      }
    }, 30000); // Heartbeat toutes les 30 secondes

    return () => clearInterval(heartbeat);
  }, [user?.id, user?.isOnline, setOnlineStatus]); // Include dependencies to prevent stale closures

  return {
    isOnline: user?.isOnline || false,
    setOnline: () => {
      setOnlineStatus(true);
      if (user) socketService.setUserOnline(user.id);
    },
    setOffline: () => {
      setOnlineStatus(false);
      if (user) socketService.setUserOffline(user.id);
    }
  };
}