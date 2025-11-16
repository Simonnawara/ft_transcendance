// frontend_B/src/components/TournamentBrackets/TournamentBrackets.tsx

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { tournamentAPI } from '../../services/api';
import { useUser } from '../../contexts/UserContext';
import './TournamentBrackets.css';

interface Player {
  id?: number;
  username: string;
  displayName?: string;
  avatar?: string;
}

interface Match {
  id: number;
  player1: Player;
  player2: Player;
  player1Score: number;
  player2Score: number;
  status: string;
  bracketPosition: number;
  gameId?: string;
}

interface BracketData {
  tournamentId: number;
  tournamentName: string;
  status: string;
  type: string;
  totalRounds: number;
  brackets: Record<number, Match[]>;
  maxParticipants?: number;
}

interface TournamentBracketsProps {
  tournamentId: number;
  isCreator?: boolean;
  onMatchUpdate?: () => void;
  tournament?: any; // Tournament data with matches
}

const TournamentBrackets: React.FC<TournamentBracketsProps> = ({
  tournamentId,
  isCreator = false,
  onMatchUpdate,
  tournament
}) => {
  const { user } = useUser();
  const navigate = useNavigate();
  const [bracketData, setBracketData] = useState<BracketData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);

  useEffect(() => {
    const fetchBrackets = async () => {
      try {
        setIsLoading(true);
        setError(null);

        // If tournament data is provided, use it directly
        if (tournament && tournament.matches) {
          // Transform tournament matches to bracket format
          const brackets: Record<number, Match[]> = {};

          // Group matches by round (we'll calculate rounds based on match count)
          tournament.matches.forEach((match: any, index: number) => {
            const matchData: Match = {
              id: match.id,
              player1: match.player1 ? {
                id: match.player1.id,
                username: match.player1.username,
                displayName: match.player1.displayName,
                avatar: match.player1.avatar
              } : {
                username: 'TBD'
              },
              player2: match.player2 ? {
                id: match.player2.id,
                username: match.player2.username,
                displayName: match.player2.displayName,
                avatar: match.player2.avatar
              } : {
                username: 'TBD'
              },
              player1Score: match.score1 || 0,
              player2Score: match.score2 || 0,
              status: match.status || 'pending',
              bracketPosition: index,
              gameId: match.gameId
            };

            const round = match.round || 1;
            if (!brackets[round]) {
              brackets[round] = [];
            }
            brackets[round].push(matchData);
          });

          const totalRounds = Math.max(...Object.keys(brackets).map(Number), 1);

          setBracketData({
            tournamentId: tournament.id,
            tournamentName: tournament.name,
            status: tournament.status,
            type: tournament.type || 'single_elimination',
            totalRounds,
            brackets,
            maxParticipants: tournament.maxParticipants
          });
        } else if (tournament && !tournament.matches) {
          // Tournament loaded but no matches yet
          setError('Aucun match disponible pour ce tournoi');
        } else {
          // Tournament not provided - just show loading state
          // Don't call API to avoid 404 errors
        }
      } catch (err: any) {
        setError(err.response?.data?.message || 'Erreur lors du chargement des brackets');
        console.error('Error fetching brackets:', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchBrackets();
  }, [tournamentId, tournament]);

  const isAwaitingPlayers = (match: Match) => {
    return !match.player1 || !match.player2 || match.player1.username === 'TBD' || match.player2.username === 'TBD';
  };

  const getMatchStatusIcon = (match: Match) => {
    if (isAwaitingPlayers(match)) {
      return '🔲';
    }
    
    switch (match.status) {
      case 'pending':
        return '⏳';
      case 'active':
        return '🎮';
      case 'finished':
        return '✅';
      case 'cancelled':
        return '❌';
      case 'awaiting_players':
        return '🔲';
      default:
        return '❓';
    }
  };

  const getWinner = (match: Match): Player | null => {
    if (match.status !== 'finished') return null;
    return match.player1Score > match.player2Score ? match.player1 : match.player2;
  };

  const getRoundName = (round: number, totalRounds: number, maxParticipants?: number) => {
    // Calculer le nombre de rounds théoriques basé sur le nombre de participants
    const theoreticalRounds = maxParticipants ? Math.ceil(Math.log2(maxParticipants)) : totalRounds;
    
    // Utiliser le max entre les rounds actuels et théoriques
    const effectiveTotal = Math.max(totalRounds, theoreticalRounds);
    
    if (round === effectiveTotal) return 'Finale';
    if (round === effectiveTotal - 1) return 'Demi-finale';
    if (round === effectiveTotal - 2) return 'Quart de finale';
    return `Round ${round}`;
  };

  const handleMatchSelect = (match: Match) => {
    setSelectedMatch(match);
  };

  const handleScoreUpdate = async (matchId: number, winnerId: number, player1Score: number, player2Score: number) => {
    try {
      await tournamentAPI.advanceWinner(tournamentId, matchId, {
        winnerId,
        player1Score,
        player2Score
      });

      // Recharger les brackets
      const response = await tournamentAPI.getBrackets(tournamentId);
      setBracketData(response.data);

      setSelectedMatch(null);
      onMatchUpdate?.();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Erreur lors de la mise à jour du match');
    }
  };

  const handleStartMatch = async (match: Match) => {
    try {
      // Démarrer le match
      const response = await tournamentAPI.startTournamentMatch(tournamentId, match.id);

      // Construire l'URL du jeu à partir du gameId
      const { gameId } = response.data;
      if (gameId) {
        const gameUrl = `/game/${gameId}`;
        navigate(gameUrl);
      } else {
        throw new Error('ID du jeu non reçu');
      }
    } catch (err: any) {
      console.error('[MATCH START] Error:', err);
      console.error('[MATCH START] Error response:', err.response?.data);
      alert(err.response?.data?.error || err.response?.data?.message || 'Erreur lors du démarrage du match');
    }
  };

  const canUserPlayMatch = (match: Match): boolean => {
    if (!user) return false;
    return match.player1.id === user.id || match.player2.id === user.id;
  };

  if (isLoading) {
    return (
      <div className="brackets-loading">
        <div className="loading-icon">⏳</div>
        <p>Chargement des brackets...</p>
      </div>
    );
  }

  if (error || !bracketData) {
    return (
      <div className="brackets-error">
        <div className="error-icon">⚠️</div>
        <p className="error-message">{error || 'Aucun bracket disponible'}</p>
        <p style={{ color: '#666', fontSize: '0.9rem', marginTop: '0.5rem' }}>
          Debug: tournamentId={tournamentId}, error={error}, hasData={!!bracketData}
        </p>
      </div>
    );
  }

  // Vérifier si les brackets sont vides
  if (bracketData && Object.keys(bracketData.brackets).length === 0) {
    return (
      <div className="brackets-empty">
        <div className="empty-icon">⚠️</div>
        <h3>Aucun match généré pour ce tournoi</h3>
        <p>Le tournoi est démarré mais les brackets n'ont pas été créés correctement.</p>
        <p style={{ color: '#666', fontSize: '0.9rem' }}>
          Status: {bracketData.status}, Rounds: {bracketData.totalRounds}
        </p>
        {isCreator && (
          <div style={{ marginTop: '1rem' }}>
            <button
              className="btn btn-primary"
              onClick={async () => {
                console.log('[FRONTEND] Regénérer brackets clicked, tournamentId=', tournamentId);
                try {
                  console.log('[FRONTEND] Calling regenerateBrackets API...');
                  const response = await tournamentAPI.regenerateBrackets(tournamentId);
                  console.log('[FRONTEND] API response:', response);

                  // Wait a bit to ensure backend has processed the request
                  console.log('[FRONTEND] Waiting 1 second before refetch...');
                  await new Promise(resolve => setTimeout(resolve, 1000));

                  // Refetch bracket data by calling parent's onMatchUpdate callback
                  console.log('[FRONTEND] Calling onMatchUpdate to refetch tournament data...');
                  if (onMatchUpdate) {
                    onMatchUpdate();
                  } else {
                    console.error('[FRONTEND] No onMatchUpdate callback provided - cannot refresh bracket data');
                    // SPA: Do not reload the page, just log the error
                    // window.location.reload();
                  }
                  console.log('[FRONTEND] Bracket data refetch triggered!');

                } catch (err: any) {
                  console.error('[FRONTEND] Error:', err);
                  alert(`Erreur: ${err.response?.data?.message || err.message}`);
                }
              }}
              style={{
                background: 'var(--primary)',
                color: 'white',
                border: 'none',
                padding: '0.75rem 1.5rem',
                borderRadius: '8px',
                cursor: 'pointer',
                fontSize: '1rem'
              }}
            >
              🚀 Regénérer les brackets
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="tournament-brackets">
      <div className="brackets-header">
        <h2 className="brackets-title">
          🏆 Brackets - {bracketData.tournamentName}
        </h2>
        <div className="brackets-info">
          <span className="rounds-count">{bracketData.totalRounds} rounds</span>
          <span className="tournament-type">{bracketData.type}</span>
        </div>
      </div>

      <div className="brackets-container">
        {Object.entries(bracketData.brackets)
          .sort(([a], [b]) => parseInt(a) - parseInt(b))
          .map(([roundNum, matches]) => (
            <div key={roundNum} className="bracket-round">
              <div className="round-header">
                <h3 className="round-title">
                  {getRoundName(parseInt(roundNum), bracketData.totalRounds, bracketData.maxParticipants)}
                </h3>
                <span className="round-matches-count">
                  {matches.length} match{matches.length > 1 ? 'es' : ''}
                </span>
              </div>

              <div className="round-matches">
                {matches
                  .sort((a, b) => (a.bracketPosition || 0) - (b.bracketPosition || 0))
                  .map((match) => {
                    const winner = getWinner(match);
                    return (
                      <div
                        key={match.id}
                        className={`match-card ${match.status} ${selectedMatch?.id === match.id ? 'selected' : ''}`}
                        onClick={() => handleMatchSelect(match)}
                      >
                        <div className="match-header">
                          <span className="match-status">
                            {getMatchStatusIcon(match)}
                          </span>
                          <span className="match-id">#{match.id}</span>
                        </div>

                        <div className="match-players">
                          <div className={`player ${winner === match.player1 ? 'winner' : ''}`}>
                            <span className="player-avatar">{match.player1.avatar || '👤'}</span>
                            <span className="player-name">{match.player1.displayName || match.player1.username}</span>
                            <span className="player-score">{match.player1Score}</span>
                          </div>

                          <div className="match-vs">VS</div>

                          <div className={`player ${winner === match.player2 ? 'winner' : ''}`}>
                            <span className="player-avatar">{match.player2.avatar || '👤'}</span>
                            <span className="player-name">{match.player2.displayName || match.player2.username}</span>
                            <span className="player-score">{match.player2Score}</span>
                          </div>
                        </div>

                        {winner && (
                          <div className="match-winner">
                            🏆 {winner.displayName || winner.username}
                          </div>
                        )}

                        {/* Actions selon le statut du match et le rôle de l'utilisateur */}
                        {(match.status === 'pending' || match.status === 'active') && !isAwaitingPlayers(match) && (
                          <div className="match-actions">
                            {/* Bouton Jouer pour les participants */}
                            {canUserPlayMatch(match) && (
                              <button 
                                className="btn btn-sm btn-success"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleStartMatch(match);
                                }}
                              >
                                {match.status === 'active' ? '🎮 Rejoindre' : '🎮 Jouer'}
                              </button>
                            )}
                            
                            {/* Bouton Gérer pour le créateur */}
                            {isCreator && (
                              <button className="btn btn-sm btn-primary">
                                ⚙️ Gérer
                              </button>
                            )}
                          </div>
                        )}

                        {match.status === 'active' && (
                          <div className="match-actions">
                            <span className="match-status-text">🎮 Match en cours...</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          ))}
      </div>

      {/* Modal de gestion de match pour les créateurs */}
      {selectedMatch && isCreator && selectedMatch.status === 'pending' && (
        <MatchManagementModal
          match={selectedMatch}
          onClose={() => setSelectedMatch(null)}
          onUpdate={handleScoreUpdate}
        />
      )}
    </div>
  );
};

// Composant modal pour la gestion des matchs
interface MatchManagementModalProps {
  match: Match;
  onClose: () => void;
  onUpdate: (matchId: number, winnerId: number, player1Score: number, player2Score: number) => void;
}

const MatchManagementModal: React.FC<MatchManagementModalProps> = ({
  match,
  onClose,
  onUpdate
}) => {
  const [player1Score, setPlayer1Score] = useState(0);
  const [player2Score, setPlayer2Score] = useState(0);
  const [winner, setWinner] = useState<string>('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!winner) {
      alert('Veuillez sélectionner un gagnant');
      return;
    }

    if (player1Score < 0 || player2Score < 0) {
      alert('Les scores ne peuvent pas être négatifs');
      return;
    }

    // Déterminer l'ID du gagnant
    const player1Name = match.player1.displayName || match.player1.username;
    const player2Name = match.player2.displayName || match.player2.username;
    const winnerId = winner === player1Name ? match.player1.id : match.player2.id;

    if (!winnerId) {
      alert('Erreur: ID du gagnant introuvable');
      return;
    }
    
    onUpdate(match.id, winnerId, player1Score, player2Score);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>🎮 Gérer le match #{match.id}</h3>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          <div className="match-info">
            <div className="players">
              <span>{match.player1.displayName || match.player1.username}</span>
              <span>VS</span>
              <span>{match.player2.displayName || match.player2.username}</span>
            </div>
          </div>

          <div className="score-inputs">
            <div className="score-group">
              <label>{match.player1.displayName || match.player1.username}</label>
              <input
                type="number"
                min="0"
                value={player1Score}
                onChange={(e) => setPlayer1Score(parseInt(e.target.value) || 0)}
                className="score-input"
              />
            </div>

            <div className="score-group">
              <label>{match.player2.displayName || match.player2.username}</label>
              <input
                type="number"
                min="0"
                value={player2Score}
                onChange={(e) => setPlayer2Score(parseInt(e.target.value) || 0)}
                className="score-input"
              />
            </div>
          </div>

          <div className="winner-selection">
            <label>Gagnant :</label>
            <select
              value={winner}
              onChange={(e) => setWinner(e.target.value)}
              className="winner-select"
              required
            >
              <option value="">Sélectionner le gagnant</option>
              <option value={match.player1.displayName || match.player1.username}>{match.player1.displayName || match.player1.username}</option>
              <option value={match.player2.displayName || match.player2.username}>{match.player2.displayName || match.player2.username}</option>
            </select>
          </div>

          <div className="modal-actions">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Annuler
            </button>
            <button type="submit" className="btn btn-primary">
              ✅ Valider le résultat
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default TournamentBrackets;