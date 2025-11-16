import { useState, useEffect } from 'react';
import { tournamentAPI } from '../services/api';
import { Tournament, TournamentQueryDto, CreateTournamentDto } from '../types';

export function useTournaments(initialQuery: TournamentQueryDto = {}) {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState<number>(0);
  const [query, setQuery] = useState<TournamentQueryDto>(initialQuery);

  const loadTournaments = async (newQuery?: TournamentQueryDto) => {
    try {
      setLoading(true);
      setError(null);

      const queryToUse = newQuery || query;
      const response = await tournamentAPI.getTournaments(queryToUse);

      setTournaments(response.data.tournaments);
      setTotal(response.data.total);
    } catch (err: any) {
      const message = err.response?.data?.message || 'Erreur de chargement des tournois';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const updateQuery = (newQuery: Partial<TournamentQueryDto>) => {
    const updatedQuery = { ...query, ...newQuery };
    setQuery(updatedQuery);
    loadTournaments(updatedQuery);
  };

  const filterByStatus = (status: string) => {
    updateQuery({ status: status as any });
  };

  const filterByType = (type: string) => {
    updateQuery({ type: type as any });
  };

  const togglePublicOnly = () => {
    updateQuery({ isPublic: !query.isPublic });
  };

  const createTournament = async (data: CreateTournamentDto): Promise<Tournament | null> => {
    try {
      setLoading(true);
      const response = await tournamentAPI.createTournament(data);
      const newTournament = response.data;

      setTournaments(prev => [newTournament, ...prev]);
      setTotal(prev => prev + 1);
      return newTournament;
    } catch (err: any) {
      const message = err.response?.data?.message || 'Erreur de création de tournoi';
      setError(message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  const joinTournament = async (tournamentId: number): Promise<boolean> => {
    try {
      await tournamentAPI.joinTournament(tournamentId);
      await loadTournaments();
      return true;
    } catch (err: any) {
      return false;
    }
  };

  const leaveTournament = async (tournamentId: number): Promise<boolean> => {
    try {
      await tournamentAPI.leaveTournament(tournamentId);
      await loadTournaments();
      return true;
    } catch (err: any) {
      return false;
    }
  };

  useEffect(() => {
    loadTournaments();
  }, []);

  return {
    tournaments,
    total,
    loading,
    error,
    query,
    loadTournaments,
    updateQuery,
    filterByStatus,
    filterByType,
    togglePublicOnly,
    createTournament,
    joinTournament,
    leaveTournament,
    refetch: () => loadTournaments(),
    clearError: () => setError(null),
  };
}
