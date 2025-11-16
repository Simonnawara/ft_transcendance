import { useEffect, useRef } from 'react';
import { tournamentAPI } from '../services/api';
import { useTabSync } from './useTabSync';

interface TournamentStatus {
  id: number;
  status: string;
  lastChecked: number;
}

export const useTournamentWatcher = () => {
  const { notifyTournamentStarted, notifyForceRefresh } = useTabSync();
  const tournamentStatusCache = useRef<Map<number, TournamentStatus>>(new Map());
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const checkTournamentUpdates = async () => {
    try {
      const response = await tournamentAPI.getTournaments();
      const tournaments = response.data.tournaments || response.data;

      if (!Array.isArray(tournaments)) {
        return;
      }

      for (const tournament of tournaments) {
        const cached = tournamentStatusCache.current.get(tournament.id);

        if (cached) {
          if (
            (cached.status === 'full' || cached.status === 'open') &&
            tournament.status === 'in_progress'
          ) {
            notifyTournamentStarted(tournament.id);
            notifyForceRefresh(`Tournoi ${tournament.id} démarré`);
          }
        }

        tournamentStatusCache.current.set(tournament.id, {
          id: tournament.id,
          status: tournament.status,
          lastChecked: Date.now()
        });
      }
    } catch (error) {
      // Silently fail - polling will retry
    }
  };

  useEffect(() => {
    checkTournamentUpdates();
    // Augmenter l'intervalle de 5s à 30s pour éviter le rate limiting
    intervalRef.current = setInterval(checkTournamentUpdates, 30000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [notifyTournamentStarted, notifyForceRefresh]);

  return {
    forceCheck: checkTournamentUpdates,
  };
};

export const useSpecificTournamentWatcher = (tournamentId: number) => {
  const { notifyTournamentStarted } = useTabSync();
  const lastStatusRef = useRef<string | null>(null);

  const checkTournamentStatus = async () => {
    try {
      const response = await tournamentAPI.getTournament(tournamentId);
      const tournament = response.data;

      if (
        lastStatusRef.current &&
        (lastStatusRef.current === 'FULL' || lastStatusRef.current === 'OPEN') &&
        tournament.status === 'IN_PROGRESS'
      ) {
        notifyTournamentStarted(tournamentId);
      }

      lastStatusRef.current = tournament.status;
    } catch (error) {
    }
  };

  useEffect(() => {
    // Augmenter l'intervalle de 3s à 15s pour éviter le rate limiting
    const interval = setInterval(checkTournamentStatus, 15000);

    return () => clearInterval(interval);
  }, [tournamentId, notifyTournamentStarted]);

  return {
    checkStatus: checkTournamentStatus,
  };
};