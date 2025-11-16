// frontend_B/src/components/StatusIndicator/StatusIndicator.tsx
import React, { useEffect, useState } from 'react';
import { useUser } from '../../contexts/UserContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useFriendsOnlineStatus } from '../../hooks/useFriendsOnlineStatus';
import { userAPI } from '../../services/api';
import './StatusIndicator.css';

interface StatusIndicatorProps {
  userId?: number;
  username?: string;
  size?: 'small' | 'medium' | 'large';
  showLabel?: boolean;
  showLastSeen?: boolean;
}

const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  userId,
  username,
  size = 'medium',
  showLabel = false,
  showLastSeen = false
}) => {
  const { user } = useUser();
  const { isOnline } = useOnlineStatus();
  const { isFriendOnline, getFriendStatus } = useFriendsOnlineStatus();
  const [userStatus, setUserStatus] = useState<{ isOnline: boolean; lastSeen?: Date } | null>(null);
  const hasFetchedRef = React.useRef(false);

  // Si c'est pour l'utilisateur actuel, utiliser le statut du contexte
  const isCurrentUser = !userId || userId === user?.id;

  // Charger le statut initial de l'utilisateur si ce n'est pas l'utilisateur actuel
  useEffect(() => {
    if (!isCurrentUser && userId && !hasFetchedRef.current) {
      hasFetchedRef.current = true;
      // Récupérer le statut initial depuis l'API
      userAPI.getUserProfile(userId)
        .then(response => {
          setUserStatus({
            isOnline: response.data.isOnline,
            lastSeen: response.data.lastSeen ? new Date(response.data.lastSeen) : undefined
          });
        })
        .catch(err => console.error('Error fetching user status:', err));
    }
  }, [userId, isCurrentUser]);

  // Déterminer le statut à afficher
  let displayStatus: boolean;
  let lastSeen: Date | undefined;

  if (userId) {
    // Toujours utiliser le statut temps réel du hook (même pour l'utilisateur actuel)
    const friendStatus = getFriendStatus(userId);
    if (friendStatus) {
      displayStatus = friendStatus.isOnline;
      lastSeen = friendStatus.lastSeen;
    } else {
      // Fallback: utiliser le statut initial chargé depuis l'API ou le contexte
      if (isCurrentUser) {
        displayStatus = isOnline;
      } else {
        displayStatus = userStatus?.isOnline || false;
        lastSeen = userStatus?.lastSeen;
      }
    }
  } else {
    displayStatus = false;
  }

  const displayName = username || user?.username || 'Utilisateur';

  // Formater le "last seen"
  const formatLastSeen = (date?: Date) => {
    if (!date) return '';

    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'À l\'instant';
    if (minutes < 60) return `Il y a ${minutes} min`;
    if (hours < 24) return `Il y a ${hours}h`;
    if (days < 7) return `Il y a ${days}j`;
    return date.toLocaleDateString();
  };

  return (
    <div className={`status-indicator status-indicator-${size}`}>
      <div className={`status-dot ${displayStatus ? 'online' : 'offline'}`}>
        {displayStatus ? '🟢' : '⚫'}
      </div>
      {showLabel && (
        <span className="status-label">
          {displayStatus ? 'En ligne' : 'Hors ligne'}
        </span>
      )}
      {showLastSeen && !displayStatus && lastSeen && (
        <span className="status-last-seen">
          {formatLastSeen(lastSeen)}
        </span>
      )}
    </div>
  );
};

export default StatusIndicator;