import React, { createContext, useContext, useState, ReactNode } from 'react';
export interface Tournament {
  id: number;
  name: string;
  description?: string;
  status: 'draft' | 'open' | 'full' | 'in_progress' | 'completed' | 'cancelled';
  type: 'single_elimination';
  maxParticipants: number;
  currentParticipants: number;
  creator: string;
  createdAt: string;
}

export interface CreateTournamentData {
  name: string;
  description?: string;
  type: 'single_elimination';
  maxParticipants: number;
}

interface TournamentContextType {
  tournaments: Tournament[];
  createTournament: (data: CreateTournamentData) => Tournament;
  deleteTournament: (id: number) => void;
  joinTournament: (id: number) => void;
  leaveTournament: (id: number) => void;
}

const TournamentContext = createContext<TournamentContextType | null>(null);

export const useTournaments = () => {
  const context = useContext(TournamentContext);
  if (!context) {
    throw new Error('useTournaments must be used within TournamentProvider');
  }
  return context;
};

interface TournamentProviderProps {
  children: ReactNode;
}

export const TournamentProvider: React.FC<TournamentProviderProps> = ({ children }) => {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [nextId, setNextId] = useState(1);

  const createTournament = (data: CreateTournamentData): Tournament => {
    const newTournament: Tournament = {
      id: nextId,
      name: data.name,
      description: data.description,
      status: 'draft',
      type: data.type,
      maxParticipants: data.maxParticipants,
      currentParticipants: 0,
      creator: 'Jacob',
      createdAt: new Date().toISOString(),
    };

    setTournaments(prev => [...prev, newTournament]);
    setNextId(prev => prev + 1);
    return newTournament;
  };

  const deleteTournament = (id: number) => {
    setTournaments(prev => prev.filter(t => t.id !== id));
  };

  const joinTournament = (id: number) => {
    setTournaments(prev =>
      prev.map(t => {
        if (t.id === id && t.currentParticipants < t.maxParticipants) {
          const updated = {
            ...t,
            currentParticipants: t.currentParticipants + 1
          };
          if (updated.currentParticipants === updated.maxParticipants) {
            updated.status = 'full';
          } else {
            updated.status = 'open';
          }
          return updated;
        }
        return t;
      })
    );
  };

  const leaveTournament = (id: number) => {
    setTournaments(prev =>
      prev.map(t => {
        if (t.id === id && t.currentParticipants > 0) {
          const updated = {
            ...t,
            currentParticipants: t.currentParticipants - 1
          };
          if (updated.currentParticipants === 0) {
            updated.status = 'draft';
          } else if (updated.status === 'full') {
            updated.status = 'open';
          }
          return updated;
        }
        return t;
      })
    );
  };

  const value = {
    tournaments,
    createTournament,
    deleteTournament,
    joinTournament,
    leaveTournament,
  };

  return (
    <TournamentContext.Provider value={value}>
      {children}
    </TournamentContext.Provider>
  );
};