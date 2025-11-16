// frontend_B/src/hooks/useFriendsOnlineStatus.ts - Hook pour suivre le statut en ligne des amis
import { useEffect, useState, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useUser } from '../contexts/UserContext';

interface FriendStatus {
  userId: number;
  isOnline: boolean;
  lastSeen?: Date;
}

export function useFriendsOnlineStatus() {
  const { user } = useUser();
  const [friendsStatus, setFriendsStatus] = useState<Map<number, FriendStatus>>(new Map());
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!user) {
      return;
    }

    // Connecter au namespace /chat pour recevoir les mises à jour de statut
    const socket = io('https://localhost:8443/chat', {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      secure: true,
      rejectUnauthorized: false,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      // S'authentifier
      socket.emit('authenticate', { userId: user.id });
    });

    // Écouter les changements de statut de TOUS les utilisateurs
    socket.on('userStatusChanged', ({ userId, isOnline }: { userId: number; isOnline: boolean }) => {
      setFriendsStatus(prev => {
        const updated = new Map(prev);
        updated.set(userId, {
          userId: userId,
          isOnline: isOnline,
          lastSeen: new Date()
        });
        return updated;
      });
    });

    // Nettoyage - garder le socket connecté pour réutilisation
    return () => {
      // Ne pas déconnecter le socket ici
    };
  }, [user?.id]);

  const getFriendStatus = (userId: number): FriendStatus | undefined => {
    return friendsStatus.get(userId);
  };

  const isFriendOnline = (userId: number): boolean => {
    const status = friendsStatus.get(userId);
    return status?.isOnline || false;
  };

  return {
    friendsStatus,
    getFriendStatus,
    isFriendOnline
  };
}
