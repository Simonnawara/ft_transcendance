// frontend_B/src/pages/Game/Game.tsx
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { gameAPI, tournamentAPI, api, userAPI } from '../../services/api';
import { useUser } from '../../contexts/UserContext';
import PongGame from '../../components/PongGame/PongGame';
import SnakeGameMultiplayer from '../../components/SnakeGameMultiplayer/SnakeGameMultiplayer';
import ThemeSelector from '../../components/ThemeSelector/ThemeSelector';
import SnakeThemeSelector from '../../components/SnakeThemeSelector/SnakeThemeSelector';
import { ThemeId, SnakeThemeId } from '../../types/gameThemes';
import { DEFAULT_THEME, THEME_STORAGE_KEY } from '../../config/themes';
import { DEFAULT_SNAKE_THEME, SNAKE_THEME_STORAGE_KEY } from '../../config/snakeThemes';
import { SnakeCustomSettings, DEFAULT_SETTINGS, STORAGE_KEY } from '../../components/SnakeCustomizer/SnakeCustomizer';
import './Game.css';

interface GameData {
  id: string;
  players: Array<{
    id: string;
    username: string;
    avatar: string;
  }>;
  score: {
    player1: number;
    player2: number;
  };
  status: 'waiting' | 'playing' | 'finished';
  spectatorCount: number;
}

const Game: React.FC = () => {
  const { gameId, lobbyId } = useParams<{ gameId?: string; lobbyId?: string }>();
  const navigate = useNavigate();
  const { user, loadStats, loadProfile } = useUser();
  
  // Détecter le mode spectateur depuis les paramètres d'URL
  const searchParams = new URLSearchParams(window.location.search);
  const isSpectator = searchParams.get('spectator') === 'true';
  const [gameData, setGameData] = useState<GameData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chatMessage, setChatMessage] = useState('');
  const [messages, setMessages] = useState<any[]>([]);
  const [gameEnded, setGameEnded] = useState(false);
  const [gameResult, setGameResult] = useState<{ winner: string; finalScore: any; playerNames?: any; endedByForfeit?: boolean } | null>(null);
  const [playerNames, setPlayerNames] = useState<{ player1: string; player2: string }>({ player1: 'Joueur 1', player2: 'Joueur 2' });
  const [rematchRequest, setRematchRequest] = useState<{ fromPlayer: string; fromName: string } | null>(null);
  const [waitingForRematch, setWaitingForRematch] = useState(false);
  const [currentSocketId, setCurrentSocketId] = useState<string | null>(null);
  const [friendRequestSent, setFriendRequestSent] = useState<Set<string>>(new Set());
  const [currentTheme, setCurrentTheme] = useState<ThemeId>(() => {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    return (savedTheme as ThemeId) || DEFAULT_THEME;
  });
  const [snakeTheme, setSnakeTheme] = useState<SnakeThemeId>(() => {
    const savedTheme = localStorage.getItem(SNAKE_THEME_STORAGE_KEY);
    return (savedTheme as SnakeThemeId) || DEFAULT_SNAKE_THEME;
  });
  const [customSettings] = useState<SnakeCustomSettings>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
  });
  const [gameType, setGameType] = useState<'pong' | 'snake'>('pong');

  // Détecter si c'est un match de tournoi
  const isTournamentMatch = (gameId || lobbyId)?.startsWith('tournament_') || (gameId || lobbyId)?.includes('game_tournament_') || false;
  
  // Détecter si c'est une partie de défi entre amis (gameId numérique sans préfixe)
  const isChallengeMatch = gameId && !isNaN(Number(gameId)) && !gameId.includes('_');

  // Fonction pour générer une couleur basée sur le nom d'utilisateur
  const getUserColor = (username: string): string => {
    const colors = [
      '#FF6B6B', // Rouge
      '#4ECDC4', // Turquoise
      '#45B7D1', // Bleu
      '#96CEB4', // Vert
      '#FFEAA7', // Jaune
      '#DDA0DD', // Violet clair
      '#98D8C8', // Menthe
      '#F7DC6F', // Or
      '#BB8FCE', // Lavande
      '#85C1E9', // Bleu clair
      '#F8C471', // Orange
      '#82E0AA', // Vert clair
    ];

    // Générer un hash simple du nom d'utilisateur
    let hash = 0;
    for (let i = 0; i < username.length; i++) {
      hash = username.charCodeAt(i) + ((hash << 5) - hash);
    }

    // Utiliser le hash pour sélectionner une couleur
    const colorIndex = Math.abs(hash) % colors.length;
    return colors[colorIndex];
  };

  useEffect(() => {
    const initializeGame = async () => {
      if (!gameId) {
        setError('ID de partie manquant');
        setIsLoading(false);
        return;
      }

      // Si c'est un match de tournoi, charger les données du match
      if (gameId.startsWith('tournament_')) {
        try {
          // Extraire tournamentId et matchId depuis le gameId
          // Format: tournament_{tournamentId}_match_{matchId}_{timestamp}
          const parts = gameId.split('_');
          const tournamentId = parseInt(parts[1]);
          const matchId = parseInt(parts[3]);

          // Charger le tournoi pour obtenir les infos du match
          const tournamentResponse = await tournamentAPI.getTournament(tournamentId);
          const tournament = tournamentResponse.data;
          const match = tournament.matches?.find((m: any) => m.id === matchId);

          if (match) {
            setGameData({
              id: gameId,
              players: [
                match.player1 ? {
                  id: match.player1.id.toString(),
                  username: match.player1.username || match.player1.displayName,
                  avatar: ''
                } : { id: '', username: 'En attente', avatar: '' },
                match.player2 ? {
                  id: match.player2.id.toString(),
                  username: match.player2.username || match.player2.displayName,
                  avatar: ''
                } : { id: '', username: 'En attente', avatar: '' }
              ],
              score: { player1: match.score1 || 0, player2: match.score2 || 0 },
              status: match.status === 'active' ? 'playing' : 'waiting',
              spectatorCount: 0
            });

            setPlayerNames({
              player1: match.player1?.username || match.player1?.displayName || 'Joueur 1',
              player2: match.player2?.username || match.player2?.displayName || 'Joueur 2'
            });
          }
        } catch (err) {
          console.error('[GAME] Error loading tournament match:', err);
        }
      } else if (gameId.startsWith('quick_')) {
        // C'est une partie rapide - charger depuis l'API matches
        try {
          const response = await api.get(`/matches/by-gameid/${gameId}`);
          const match = response.data;

          // Set game type from match data
          if (match.gameType) {
            setGameType(match.gameType);
          }

          setGameData({
            id: gameId,
            players: [
              match.player1 ? {
                id: match.player1.id.toString(),
                username: match.player1.username || match.player1.displayName,
                avatar: match.player1.avatar || ''
              } : { id: '', username: 'En attente', avatar: '' },
              match.player2 ? {
                id: match.player2.id.toString(),
                username: match.player2.username || match.player2.displayName,
                avatar: match.player2.avatar || ''
              } : { id: '', username: 'En attente d\'un adversaire...', avatar: '' }
            ],
            score: { player1: match.player1Score || 0, player2: match.player2Score || 0 },
            status: match.player2 ? 'waiting' : 'waiting', // Will be updated by websocket
            spectatorCount: 0
          });

          setPlayerNames({
            player1: match.player1?.username || match.player1?.displayName || 'Joueur 1',
            player2: match.player2?.username || match.player2?.displayName || 'En attente...'
          });
        } catch (err) {
          console.error('[GAME] Error loading quick match:', err);
          // Fallback to default data
          setGameData({
            id: gameId,
            players: [],
            score: { player1: 0, player2: 0 },
            status: 'waiting',
            spectatorCount: 0
          });
        }
      } else if (!isNaN(Number(gameId))) {
        // C'est un match de défi (challenge) - gameId numérique
        try {
          console.log(`[GAME] Challenge match detected: ${gameId}`);
          const response = await api.get(`/matches/${gameId}`);
          const match = response.data;

          // Set game type from match data
          if (match.gameType) {
            setGameType(match.gameType);
          }

          setGameData({
            id: gameId,
            players: [
              match.player1 ? {
                id: match.player1.id.toString(),
                username: match.player1.username || match.player1.displayName,
                avatar: match.player1.avatar || ''
              } : { id: '', username: 'En attente', avatar: '' },
              match.player2 ? {
                id: match.player2.id.toString(),
                username: match.player2.username || match.player2.displayName,
                avatar: match.player2.avatar || ''
              } : { id: '', username: 'En attente d\'un adversaire...', avatar: '' }
            ],
            score: { player1: match.player1Score || 0, player2: match.player2Score || 0 },
            status: match.player1 && match.player2 ? 'waiting' : 'waiting',
            spectatorCount: 0
          });

          setPlayerNames({
            player1: match.player1?.username || match.player1?.displayName || 'Joueur 1',
            player2: match.player2?.username || match.player2?.displayName || 'Joueur 2'
          });

          console.log(`[GAME] Challenge match loaded: ${match.player1?.username} vs ${match.player2?.username}`);
          console.log(`[GAME] gameData status:`, match.player1 && match.player2 ? 'waiting' : 'waiting');
          console.log(`[GAME] Both players present:`, !!match.player1 && !!match.player2);
        } catch (err) {
          console.error('[GAME] Error loading challenge match:', err);
          // Fallback to default data
          setGameData({
            id: gameId,
            players: [],
            score: { player1: 0, player2: 0 },
            status: 'waiting',
            spectatorCount: 0
          });
        }
      } else {
        // Initialiser la partie avec des données par défaut
        // Le WebSocket se chargera de mettre à jour les vraies données
        setGameData({
          id: gameId,
          players: [],
          score: { player1: 0, player2: 0 },
          status: 'waiting',
          spectatorCount: 0
        });
      }

      setIsLoading(false);
    };

    initializeGame();
  }, [gameId]);

  const handleSendMessage = () => {
    if (!chatMessage.trim()) return;

    // Envoyer via WebSocket
    if ((window as any).sendChatMessage) {
      (window as any).sendChatMessage(chatMessage);
    }
    setChatMessage('');
  };

  const handleChatMessage = (messageData: { username: string; message: string; timestamp: string; senderId: string }) => {
    const isSystemMessage = messageData.senderId === 'system' || messageData.username === 'Système';
    setMessages(prev => [...prev, {
      username: messageData.username,
      message: messageData.message,
      timestamp: new Date(messageData.timestamp),
      senderId: messageData.senderId,
      isOwnMessage: messageData.senderId === currentSocketId,
      isSystem: isSystemMessage
    }]);
  };

  const handleSocketId = (socketId: string) => {
    setCurrentSocketId(socketId);
  };

  const handleGameEnd = (
    winnerOrResult: 'player1' | 'player2' | any,
    finalScore?: any,
    receivedPlayerNames?: any,
    endedByForfeit?: boolean
  ) => {
    setGameEnded(true);
    
    let gameEndData;
    
    // Check if this is called from SnakeGameMultiplayer (single object parameter)
    if (typeof winnerOrResult === 'object' && winnerOrResult.winner !== undefined) {
      const result = winnerOrResult;
      gameEndData = {
        winner: result.winner === 'player1' ? playerNames.player1 : result.winner === 'player2' ? playerNames.player2 : 'draw',
        finalScore: { 
          player1: result.player1Score || 0, 
          player2: result.player2Score || 0 
        },
        playerNames: playerNames,
        endedByForfeit: false
      };
    } else {
      // Called from PongGame (old signature with multiple parameters)
      gameEndData = {
        winner: winnerOrResult === 'player1' ? (receivedPlayerNames?.player1 || 'Joueur 1') : (receivedPlayerNames?.player2 || 'Joueur 2'),
        finalScore,
        playerNames: receivedPlayerNames,
        endedByForfeit
      };
      if (receivedPlayerNames) {
        setPlayerNames(receivedPlayerNames);
      }
    }
    
    setGameResult(gameEndData);

    // Rafraîchir les statistiques du joueur après la partie
    loadStats().catch(() => {});
  };

  const handleQuitGame = () => {
    if (confirm('Êtes-vous sûr de vouloir quitter la partie ?')) {
      navigate('/');
    }
  };

  // Fonctions pour le menu de fin de partie
  const handleNewGame = () => {
    navigate('/matchmaking');
  };

  const handleRematch = () => {
    setWaitingForRematch(true);
    // Appel de la fonction depuis le composant PongGame
    if ((window as any).sendRematchRequest) {
      (window as any).sendRematchRequest();
    }
  };

  const handleAcceptRematch = () => {
    setRematchRequest(null);
    // Appel de la fonction depuis le composant PongGame
    if ((window as any).sendAcceptRematch) {
      (window as any).sendAcceptRematch();
    }
  };

  const handleDeclineRematch = () => {
    setRematchRequest(null);
    setWaitingForRematch(false);
    // Appel de la fonction depuis le composant PongGame
    if ((window as any).sendDeclineRematch) {
      (window as any).sendDeclineRematch();
    }
  };

  const handleRematchRequested = (data: { fromPlayer: string; fromName: string }) => {
    setRematchRequest(data);
  };

  const handleRematchStarted = () => {
    setGameEnded(false);
    setGameResult(null);
    setRematchRequest(null);
    setWaitingForRematch(false);
  };

  const handleRematchDeclined = () => {
    setRematchRequest(null);
    setWaitingForRematch(false);
  };

  const handleAddFriend = async (playerUsername: string) => {
    try {
      // Trouver l'ID du joueur par son username ou displayName
      const response = await userAPI.searchUsers(playerUsername);
      const players = response.data;
      // Chercher par username OU par displayName
      const player = players.find((p: any) =>
        p.username === playerUsername || p.displayName === playerUsername
      );

      if (!player) {
        alert('Joueur introuvable');
        return;
      }

      // Envoyer la demande d'ami
      await userAPI.sendFriendRequest(player.id);
      setFriendRequestSent(prev => new Set(prev).add(playerUsername));
      alert(`Demande d'ami envoyée à ${player.displayName || player.username} !`);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Erreur lors de l\'envoi de la demande d\'ami');
    }
  };

  // Handler pour les matches de tournoi
  const handleTournamentMatchEnd = async (data: {
    winner: string;
    winnerName: string;
    finalScore: any;
    tournamentId: number;
    matchId: number;
    redirectUrl: string;
    message: string;
    player1Id: number;
    player2Id: number;
    player1Name: string;
    player2Name: string;
  }) => {
    const player1Score = data.finalScore.player1 || 0;
    const player2Score = data.finalScore.player2 || 0;

    // Utiliser directement le nom du gagnant fourni par le backend
    const winnerName = data.winnerName || 'Inconnu';

    // Afficher simplement le message de fin avec les vrais noms
    // Le backend a déjà géré automatiquement l'avancement du tournoi via checkTournamentProgression
    alert(`Match terminé !\nGagnant: ${winnerName}\nScore: ${player1Score} - ${player2Score}`);

    // Recharger le profil pour mettre à jour les stats (tournamentsWon, etc.)
    try {
      await loadProfile();
    } catch (error) {
      console.error('[GAME] Error reloading profile:', error);
    }

    // Rediriger vers le tournoi après un délai
    setTimeout(() => {
      navigate(data.redirectUrl || `/tournaments/${data.tournamentId}`);
    }, 2000);
  };

  const handleQuitToHome = () => {
    navigate('/');
  };

  const handlePlayerNamesUpdate = (updatedPlayerNames: any) => {
    setPlayerNames(updatedPlayerNames);
  };

  const handleThemeChange = (theme: ThemeId) => {
    setCurrentTheme(theme);
  };

  const handleSnakeThemeChange = (theme: SnakeThemeId) => {
    setSnakeTheme(theme);
    localStorage.setItem(SNAKE_THEME_STORAGE_KEY, theme);
  };

  if (isLoading) {
    return (
      <div className="game-loading">
        <div className="loading-icon">⏳</div>
        <p>Chargement de la partie...</p>
      </div>
    );
  }

  if (error || !gameData || !gameData.score || !playerNames) {
    return (
      <div className="game-error">
        <div className="error-icon">⚠️</div>
        <p className="error-message">{error || 'Partie introuvable'}</p>
        <p style={{ fontSize: '0.8rem', color: '#666' }}>
          Debug: gameData={!!gameData}, score={!!gameData?.score}, playerNames={!!playerNames}
        </p>
      </div>
    );
  }

  return (
    <div className="game-page">
      <div className="game-container">
        <div className="game-layout">
          
          <div className="game-main">
            <div className="game-header-compact">
              <button className="btn-icon btn-quit" onClick={handleQuitGame} title="Quitter la partie">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                  <polyline points="16 17 21 12 16 7"></polyline>
                  <line x1="21" y1="12" x2="9" y2="12"></line>
                </svg>
              </button>
            </div>

            {isSpectator && (
              <div className="spectator-badge">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                  <circle cx="12" cy="12" r="3"></circle>
                </svg>
                <span>Spectateur</span>
              </div>
            )}

            {gameType === 'pong' ? (
              <ThemeSelector
                currentTheme={currentTheme}
                onThemeChange={handleThemeChange}
              />
            ) : (
              <SnakeThemeSelector
                currentTheme={snakeTheme}
                onThemeChange={handleSnakeThemeChange}
              />
            )}

            <div id="game-canvas-container" className="game-canvas">
              {(lobbyId || gameId) ? (
                gameType === 'snake' ? (
                  <SnakeGameMultiplayer
                    gameId={lobbyId || gameId || ''}
                    isSpectator={isSpectator}
                    theme={snakeTheme}
                    customSettings={customSettings}
                    onGameEnd={handleGameEnd}
                    onChatMessage={handleChatMessage}
                    onSocketId={handleSocketId}
                  />
                ) : (
                  <PongGame
                    gameId={lobbyId || gameId || ''}
                    isSpectator={isSpectator}
                    theme={currentTheme}
                    onThemeChange={handleThemeChange}
                    onGameEnd={handleGameEnd}
                    onTournamentMatchEnd={handleTournamentMatchEnd}
                    onPlayerNamesUpdate={handlePlayerNamesUpdate}
                    onRematchRequest={handleRematch}
                    onRematchRequested={handleRematchRequested}
                    onRematchStarted={handleRematchStarted}
                    onRematchDeclined={handleRematchDeclined}
                    onAcceptRematch={handleAcceptRematch}
                    onDeclineRematch={handleDeclineRematch}
                    waitingForRematch={waitingForRematch}
                    onChatMessage={handleChatMessage}
                    onSocketId={handleSocketId}
                  />
                )
              ) : (
                <div className="game-placeholder">
                  <div className="game-placeholder-icon">🎮</div>
                  <div className="game-placeholder-title">Aucun ID de partie fourni</div>
                  <div className="game-placeholder-subtitle">
                    Retournez à l'accueil pour créer une partie
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="game-sidebar">
            <div className="card game-players">
              <h3 className="sidebar-title">👥 Joueurs</h3>
              <div className="player-item">
                <span className="player-username">{playerNames.player1}</span>
                {playerNames.player1 !== 'Joueur 1' && playerNames.player1 !== 'En attente...' && (
                  <button
                    className="btn-add-friend"
                    onClick={() => handleAddFriend(playerNames.player1)}
                    disabled={friendRequestSent.has(playerNames.player1)}
                    title="Ajouter en ami"
                  >
                    {friendRequestSent.has(playerNames.player1) ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <polyline points="20 6 9 17 4 12"></polyline>
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                      </svg>
                    )}
                  </button>
                )}
              </div>
              <div className="player-item">
                <span className="player-username">{playerNames.player2}</span>
                {playerNames.player2 !== 'Joueur 2' && playerNames.player2 !== 'En attente...' && (
                  <button
                    className="btn-add-friend"
                    onClick={() => handleAddFriend(playerNames.player2)}
                    disabled={friendRequestSent.has(playerNames.player2)}
                    title="Ajouter en ami"
                  >
                    {friendRequestSent.has(playerNames.player2) ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <polyline points="20 6 9 17 4 12"></polyline>
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                      </svg>
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="card game-spectators">
              <h3 className="sidebar-title">
                👀 Spectateurs ({gameData.spectatorCount})
              </h3>
            </div>

            <div className="card game-chat">
              <h3 className="sidebar-title">💬 Chat</h3>
              
              <div className="chat-messages">
                {messages.length === 0 ? (
                  <div className="chat-empty">
                    Aucun message
                  </div>
                ) : (
                  messages.map((msg, index) => {
                    const userColor = msg.isOwnMessage ? '#9932CC' : getUserColor(msg.username);
                    const messageStyle = msg.isOwnMessage
                      ? { borderLeftColor: userColor }
                      : { borderLeftColor: userColor, backgroundColor: `${userColor}15` };

                    return (
                      <div
                        key={index}
                        className={`chat-message ${msg.isSystem ? 'system-message' : ''} ${msg.isOwnMessage ? 'own-message' : 'other-message'}`}
                        style={messageStyle}
                      >
                        <strong
                          className="chat-username"
                          style={{ color: userColor }}
                        >
                          {msg.isOwnMessage ? 'Moi' : msg.username}:
                        </strong>{' '}
                        <span className="chat-text">{msg.message}</span>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="chat-input">
                <input
                  type="text"
                  className="input"
                  placeholder="Message..."
                  value={chatMessage}
                  onChange={(e) => setChatMessage(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                />
                <button 
                  className="btn btn-primary chat-send"
                  onClick={handleSendMessage}
                >
                  📤
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Message pour les spectateurs de tournoi */}
        {gameEnded && gameResult && isSpectator && isTournamentMatch && (
          <div className="game-end-overlay">
            <div className="game-end-menu spectator-message">
              <div className="game-end-header">
                <h2 className="game-end-title">
                  Match de Tournoi Terminé
                </h2>
                <div className="game-end-winner">
                  Gagnant : <span className="winner-name">{gameResult.winner === 'player1' ? playerNames.player1 : playerNames.player2}</span>
                </div>
                <div className="game-end-score">
                  Score final : {gameResult.finalScore.player1} - {gameResult.finalScore.player2}
                </div>
              </div>
              <div className="game-end-actions">
                <button
                  className="btn btn-primary btn-large game-end-btn"
                  onClick={() => navigate('/tournaments')}
                >
                  Retour aux Tournois
                </button>
                <button
                  className="btn btn-secondary btn-large game-end-btn"
                  onClick={() => navigate('/')}
                >
                  Accueil
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Menu de fin de partie (pas pour les spectateurs de tournoi) */}
        {gameEnded && gameResult && !isSpectator && (
          <div className="game-end-overlay">
            <div className="game-end-menu">
              <div className="game-end-header">
                <h2 className="game-end-title">
                  {gameResult.winner === 'draw' 
                    ? 'Match nul !'
                    : `${gameResult.winner} a gagné!`
                  }
                </h2>
                <div className="game-end-score">
                  Score final: {gameResult.finalScore.player1} - {gameResult.finalScore.player2}
                </div>
              </div>

              <div className="game-end-actions">
                <button
                  className="btn btn-primary btn-large game-end-btn"
                  onClick={handleNewGame}
                >
                  Nouvelle partie
                </button>
                {/* Rematch functionality disabled */}
                <button
                  className="btn btn-danger btn-large game-end-btn"
                  onClick={handleQuitToHome}
                >
                  Quitter
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default Game;