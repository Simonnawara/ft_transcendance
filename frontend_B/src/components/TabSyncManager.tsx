// frontend_B/src/components/TabSyncManager.tsx
import React, { useEffect } from 'react';
import { useTournamentAutoRefresh, useStatsSync } from '../hooks/useTabSync';
import { useTournamentWatcher } from '../hooks/useTournamentWatcher';
import { useUser } from '../contexts/UserContext';

const TabSyncManager: React.FC = () => {
  const { user } = useUser();

  // DÉSACTIVÉ: Cette fonction causait des refreshs automatiques de page qui cassaient tout
  // useTournamentAutoRefresh();

  // Active la synchronisation des stats
  useStatsSync(user?.id);

  // DÉSACTIVÉ: Cette fonction déclenchait notifyForceRefresh() qui causait des refreshs
  // useTournamentWatcher();

  // Component mounted silently
  useEffect(() => {
    // Auto-refresh and tournament watcher disabled
  }, []);

  // Demander la permission pour les notifications
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  return null; // Ce composant est invisible, il gère juste la logique
};

export default TabSyncManager;