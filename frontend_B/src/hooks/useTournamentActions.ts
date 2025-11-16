import { useState, useCallback } from 'react';
import { tournamentAPI } from '../services/api';
import { Tournament } from '../types';

interface TournamentActionState {
  isJoining: boolean;
  isLeaving: boolean;
  isStarting: boolean;
  isDeleting: boolean;
  showCountdown: boolean;
  countdownMessage: string;
}

interface UseTournamentActionsReturn {
  state: TournamentActionState;
  joinTournament: (tournamentId: number) => Promise<Tournament | null>;
  leaveTournament: (tournamentId: number) => Promise<Tournament | null>;
  startTournament: (tournamentId: number) => Promise<Tournament | null>;
  deleteTournament: (tournamentId: number) => Promise<boolean>;
}

export function useTournamentActions(): UseTournamentActionsReturn {
  const [state, setState] = useState<TournamentActionState>({
    isJoining: false,
    isLeaving: false,
    isStarting: false,
    isDeleting: false,
    showCountdown: false,
    countdownMessage: 'Démarrage du tournoi'
  });

  const joinTournament = useCallback(async (tournamentId: number): Promise<Tournament | null> => {
    setState(prev => ({
      ...prev,
      isJoining: true
    }));

    try {
      const response = await tournamentAPI.joinTournament(tournamentId);
      const updatedTournamentResponse = await tournamentAPI.getTournament(tournamentId);
      const updatedTournament = updatedTournamentResponse.data;

      setState(prev => ({
        ...prev,
        isJoining: false
      }));

      return updatedTournament;
    } catch (error: any) {
      const errorMessage = error.response?.data?.message || 'Erreur lors de l\'inscription';

      setState(prev => ({
        ...prev,
        isJoining: false
      }));

      return null;
    }
  }, []);

  const leaveTournament = useCallback(async (tournamentId: number): Promise<Tournament | null> => {
    setState(prev => ({
      ...prev,
      isLeaving: true
    }));

    try {
      const response = await tournamentAPI.leaveTournament(tournamentId);
      const updatedTournamentResponse = await tournamentAPI.getTournament(tournamentId);
      const updatedTournament = updatedTournamentResponse.data;

      setState(prev => ({
        ...prev,
        isLeaving: false
      }));

      return updatedTournament;
    } catch (error: any) {
      const errorMessage = error.response?.data?.message || 'Erreur lors de la sortie du tournoi';

      setState(prev => ({
        ...prev,
        isLeaving: false
      }));

      return null;
    }
  }, []);

  const startTournament = useCallback(async (tournamentId: number): Promise<Tournament | null> => {
    setState(prev => ({
      ...prev,
      isStarting: true
    }));

    try {
      const response = await tournamentAPI.startTournament(tournamentId);
      const updatedTournamentResponse = await tournamentAPI.getTournament(tournamentId);
      const updatedTournament = updatedTournamentResponse.data;

      setState(prev => ({
        ...prev,
        isStarting: false
      }));

      return updatedTournament;
    } catch (error: any) {
      const errorMessage = error.response?.data?.message || 'Erreur au démarrage du tournoi';

      setState(prev => ({
        ...prev,
        isStarting: false
      }));

      return null;
    }
  }, []);

  const deleteTournament = useCallback(async (tournamentId: number): Promise<boolean> => {
    setState(prev => ({
      ...prev,
      isDeleting: true
    }));

    try {
      await tournamentAPI.deleteTournament(tournamentId);

      setState(prev => ({
        ...prev,
        isDeleting: false
      }));

      return true;
    } catch (error: any) {
      const errorMessage = error.response?.data?.message || 'Erreur lors de la suppression du tournoi';

      setState(prev => ({
        ...prev,
        isDeleting: false
      }));

      return false;
    }
  }, []);

  return {
    state,
    joinTournament,
    leaveTournament,
    startTournament,
    deleteTournament
  };
}
