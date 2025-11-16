import React, { useRef, useEffect, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useUser } from '../../contexts/UserContext';
import { GAME_THEMES, DEFAULT_THEME, THEME_STORAGE_KEY } from '../../config/themes';
import { ThemeId } from '../../types/gameThemes';
import './PongGame.css';

interface GameState {
  ball: {
    x: number;
    y: number;
    velocityX: number;
    velocityY: number;
  };
  paddles: {
    player1: { y: number };
    player2: { y: number };
  };
  score: {
    player1: number;
    player2: number;
  };
  players: {
    player1: { name: string; id?: string };
    player2: { name: string; id?: string };
  };
  gameStatus: 'waiting' | 'playing' | 'paused' | 'finished';
}

interface PongGameProps {
  gameId: string;
  isSpectator?: boolean;
  theme?: ThemeId;
  onThemeChange?: (theme: ThemeId) => void;
  onGameEnd?: (winner: 'player1' | 'player2', finalScore: any, playerNames: any, endedByForfeit?: boolean) => void;
  onTournamentMatchEnd?: (data: {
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
  }) => void;
  onPlayerNamesUpdate?: (playerNames: any) => void;
  onRematchRequest?: () => void;
  onRematchRequested?: (data: { fromPlayer: string; fromName: string }) => void;
  onRematchStarted?: () => void;
  onRematchDeclined?: () => void;
  onAcceptRematch?: () => void;
  onDeclineRematch?: () => void;
  waitingForRematch?: boolean;
  onChatMessage?: (messageData: { username: string; message: string; timestamp: string; senderId: string }) => void;
  onSocketId?: (socketId: string) => void;
}

const PongGame: React.FC<PongGameProps> = ({
  gameId,
  isSpectator = false,
  theme: externalTheme,
  onThemeChange,
  onGameEnd,
  onTournamentMatchEnd,
  onPlayerNamesUpdate,
  onRematchRequest,
  onRematchRequested,
  onRematchStarted,
  onRematchDeclined,
  onAcceptRematch,
  onDeclineRematch,
  waitingForRematch,
  onChatMessage,
  onSocketId
}) => {
  const { user } = useUser();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const animationRef = useRef<number>();
  const gameStateRef = useRef<GameState>(); // Ref pour accéder au gameState actuel dans les callbacks

  const [gameState, setGameState] = useState<GameState>({
    ball: { x: 400, y: 200, velocityX: 16, velocityY: 12 },
    paddles: { player1: { y: 160 }, player2: { y: 160 } }, // Centre - paddleHeight/2
    score: { player1: 0, player2: 0 },
    players: { player1: { name: 'En attente...' }, player2: { name: 'En attente...' } },
    gameStatus: 'waiting'
  });

  const [playerRole, setPlayerRole] = useState<'player1' | 'player2' | 'spectator'>('spectator');
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [players, setPlayers] = useState<any>({});
  const [spectatorCount, setSpectatorCount] = useState(0);

  // Utiliser le thème externe s'il est fourni, sinon utiliser le localStorage
  const currentTheme = externalTheme || (() => {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    return (savedTheme as ThemeId) || DEFAULT_THEME;
  })();

  // Constantes du jeu - Ajustées pour plus de difficulté
  const CANVAS_WIDTH = 800;
  const CANVAS_HEIGHT = 400;
  const PADDLE_WIDTH = 16;
  const PADDLE_HEIGHT = 80; // RÉDUIT pour plus de challenge (était 120)
  const BALL_SIZE = 16;

  // Gestion des touches
  const keysPressed = useRef<Set<string>>(new Set());

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (playerRole === 'spectator') return;

    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown'].includes(key)) {
      event.preventDefault();
      keysPressed.current.add(key);
    }
  }, [playerRole]);

  const handleKeyUp = useCallback((event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    keysPressed.current.delete(key);
  }, []);

  // Throttling pour éviter de spammer le serveur
  const lastMoveTime = useRef(0);
  const MOVE_THROTTLE = 16; // Limiter à 60 messages par seconde maximum pour plus de réactivité

  // Envoyer les mouvements au serveur (avec throttling)
  const sendPaddleMovement = useCallback(() => {
    if (!socketRef.current || playerRole === 'spectator') return;

    const now = Date.now();
    if (now - lastMoveTime.current < MOVE_THROTTLE) return; // Throttle

    const keys = keysPressed.current;
    let shouldSend = false;
    let direction = '';

    if (playerRole === 'player1' || playerRole === 'player2') {
      if (keys.has('arrowup')) {
        direction = 'up';
        shouldSend = true;
      } else if (keys.has('arrowdown')) {
        direction = 'down';
        shouldSend = true;
      }
    }

    if (shouldSend) {
      socketRef.current.emit('movePaddle', { direction });
      lastMoveTime.current = now;
    }
  }, [playerRole]);

  // Dessiner le jeu avec style moderne et épuré
  const drawGame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const currentState = gameStateRef.current;

    // Obtenir le thème actuel
    const theme = GAME_THEMES[currentTheme];

    // Fond dégradé moderne et élégant
    const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    gradient.addColorStop(0, theme.colors.backgroundStart);
    gradient.addColorStop(1, theme.colors.backgroundEnd);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Ligne centrale minimaliste et élégante
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = theme.colors.centerLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(CANVAS_WIDTH / 2, 0);
    ctx.lineTo(CANVAS_WIDTH / 2, CANVAS_HEIGHT);
    ctx.stroke();
    ctx.setLineDash([]);

    // Dessiner les paddles avec style moderne et épuré
    const paddleGradient1 = ctx.createLinearGradient(0, 0, 0, PADDLE_HEIGHT);
    paddleGradient1.addColorStop(0, theme.colors.paddleGradientStart);
    paddleGradient1.addColorStop(1, theme.colors.paddleGradientEnd);

    // Paddle joueur 1 (gauche) - Coins arrondis
    ctx.fillStyle = paddleGradient1;
    ctx.shadowColor = theme.colors.paddleGlow;
    ctx.shadowBlur = theme.effects.paddleShadowBlur;
    const paddle1Y = gameState?.paddles?.player1?.y ?? 200;
    roundRect(ctx, 8, paddle1Y, PADDLE_WIDTH, PADDLE_HEIGHT, theme.effects.paddleCornerRadius);
    ctx.fill();
    ctx.shadowBlur = 0;

    const paddleGradient2 = ctx.createLinearGradient(0, 0, 0, PADDLE_HEIGHT);
    paddleGradient2.addColorStop(0, theme.colors.paddleGradientStart);
    paddleGradient2.addColorStop(1, theme.colors.paddleGradientEnd);

    // Paddle joueur 2 (droite) - Coins arrondis
    ctx.fillStyle = paddleGradient2;
    ctx.shadowColor = theme.colors.paddleGlow;
    ctx.shadowBlur = theme.effects.paddleShadowBlur;
    const paddle2Y = gameState?.paddles?.player2?.y ?? 200;
    roundRect(ctx, CANVAS_WIDTH - PADDLE_WIDTH - 8, paddle2Y, PADDLE_WIDTH, PADDLE_HEIGHT, theme.effects.paddleCornerRadius);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Dessiner la balle avec effet de glow moderne
    const ballX = gameState?.ball?.x ?? 400;
    const ballY = gameState?.ball?.y ?? 300;
    const ballGradient = ctx.createRadialGradient(
      ballX + BALL_SIZE/2,
      ballY + BALL_SIZE/2,
      0,
      ballX + BALL_SIZE/2,
      ballY + BALL_SIZE/2,
      BALL_SIZE
    );
    ballGradient.addColorStop(0, theme.colors.ballGradientStart);
    ballGradient.addColorStop(1, theme.colors.ballGradientEnd);

    ctx.fillStyle = ballGradient;
    ctx.shadowColor = theme.colors.ballGlow;
    ctx.shadowBlur = theme.effects.ballShadowBlur;
    ctx.beginPath();
    ctx.arc(ballX + BALL_SIZE/2, ballY + BALL_SIZE/2, BALL_SIZE/2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Dessiner les scores avec typographie moderne
    ctx.fillStyle = theme.colors.scoreText;
    ctx.font = 'bold 72px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 10;

    // Score joueur 1
    ctx.fillText(
      (gameState?.score?.player1 ?? 0).toString(),
      CANVAS_WIDTH / 4,
      90
    );

    // Score joueur 2
    ctx.fillText(
      (gameState?.score?.player2 ?? 0).toString(),
      (3 * CANVAS_WIDTH) / 4,
      90
    );

    // Afficher les noms des joueurs avec style épuré
    ctx.fillStyle = theme.colors.playerText;
    ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowBlur = 5;

    // Nom joueur 1 (gauche)
    ctx.fillText(
      gameState?.players?.player1?.name || 'PLAYER 1',
      CANVAS_WIDTH / 4,
      130
    );

    // Nom joueur 2 (droite)
    ctx.fillText(
      gameState?.players?.player2?.name || 'PLAYER 2',
      (3 * CANVAS_WIDTH) / 4,
      130
    );

    ctx.shadowBlur = 0;

    // Afficher le statut du jeu avec style moderne
    if (!gameState || gameState.gameStatus === 'waiting') {
      ctx.fillStyle = theme.colors.overlayBackground;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      ctx.fillStyle = theme.colors.statusText;
      ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = theme.colors.paddleGlow;
      ctx.shadowBlur = 20;
      ctx.fillText('En attente des joueurs...', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
      ctx.shadowBlur = 0;
    } else if (gameState && gameState.gameStatus === 'paused') {
      ctx.fillStyle = theme.colors.overlayBackground;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      ctx.fillStyle = theme.colors.statusText;
      ctx.font = '600 32px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = theme.colors.ballGlow;
      ctx.shadowBlur = 20;
      ctx.fillText('PAUSE', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
      ctx.shadowBlur = 0;
    } else if (gameState && gameState.gameStatus === 'finished') {
      ctx.fillStyle = theme.colors.overlayBackground;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      const winner = (gameState.score?.player1 || 0) > (gameState.score?.player2 || 0) ? 'PLAYER 1' : 'PLAYER 2';
      ctx.fillStyle = theme.colors.statusText;
      ctx.font = '700 40px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = theme.colors.paddleGlow;
      ctx.shadowBlur = 25;
      ctx.fillText(`${winner} GAGNE!`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 20);
      ctx.fillStyle = theme.colors.playerText;
      ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.fillText('Partie terminée', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 20);
    }

    // Montrer les contrôles pour les joueurs avec style épuré
    if (playerRole !== 'spectator' && gameState && gameState.gameStatus === 'playing') {
      ctx.fillStyle = theme.colors.playerText;
      ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      if (playerRole === 'player1') {
        ctx.fillText('↑↓ Déplacer', 12, CANVAS_HEIGHT - 12);
      } else {
        ctx.textAlign = 'right';
        ctx.fillText('↑↓ Déplacer', CANVAS_WIDTH - 12, CANVAS_HEIGHT - 12);
      }
    }

    // Fonction helper pour dessiner des rectangles arrondis
    function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + width - radius, y);
      ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
      ctx.lineTo(x + width, y + height - radius);
      ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
      ctx.lineTo(x + radius, y + height);
      ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
    }
  }, [gameState, playerRole, currentTheme]);

  // Animation loop (optimisé pour correspondre au serveur à 30 FPS)
  const lastRenderTime = useRef(0);
  const RENDER_INTERVAL = 1000 / 30; // 30 FPS pour correspondre au serveur

  const animate = useCallback(() => {
    const now = Date.now();

    // Envoyer les mouvements plus fréquemment pour la réactivité
    sendPaddleMovement();

    // Mais limiter le rendu à 30 FPS pour correspondre au serveur
    if (now - lastRenderTime.current >= RENDER_INTERVAL) {
      drawGame();
      lastRenderTime.current = now;
    }

    animationRef.current = requestAnimationFrame(animate);
  }, [drawGame, sendPaddleMovement]);

  useEffect(() => {
    // Éviter les connexions multiples
    if (socketRef.current) {
      return;
    }

    // Créer la connexion WebSocket
    // Utiliser l'URL du backend depuis les variables d'environnement
    // Si vide, socket.io utilisera l'URL relative (via proxy NGINX)
    const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || window.location.origin;
    const socket = io(BACKEND_URL + '/game', {
      transports: ['websocket', 'polling'],
      secure: true,
      rejectUnauthorized: false,
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000
    });

    socketRef.current = socket;
    setConnectionStatus('connecting');

    socket.on('connect', () => {
      console.log(`[PONG] Socket connected for game ${gameId}, userId=${user?.id}`);
      setConnectionStatus('connected');
      // Envoyer l'ID du socket au parent
      onSocketId?.(socket.id);
      // Utiliser le nom de l'utilisateur connecté ou un nom par défaut
      const playerName = isSpectator ? undefined : (user?.displayName || user?.username || `Joueur ${Math.floor(Math.random() * 1000)}`);

      // Rejoindre le jeu
      console.log(`[PONG] Emitting joinGame with userId=${user?.id}, isSpectator=${isSpectator}, playerName=${playerName}`);
      socket.emit('joinGame', { gameId, isSpectator, playerName, userId: user?.id });
    });

    socket.on('gameJoined', (data: { role: string; gameState: GameState }) => {
      setPlayerRole(data.role as 'player1' | 'player2' | 'spectator');
      setGameState(data.gameState);
      gameStateRef.current = data.gameState; // Mettre à jour la ref

      // Mettre à jour les noms des joueurs si disponibles
      if (data.gameState?.players?.player1?.name || data.gameState?.players?.player2?.name) {
        const playerNames = {
          player1: data.gameState.players?.player1?.name || 'Joueur 1',
          player2: data.gameState.players?.player2?.name || 'Joueur 2'
        };
        onPlayerNamesUpdate?.(playerNames);
      }
    });

    socket.on('playersUpdate', (data: { players: any; spectatorCount: number }) => {
      // Mettre à jour le gameState avec les nouveaux joueurs
      if (data.players && gameStateRef.current) {
        const player1Data = data.players.find((p: any) => p.role === 'player1');
        const player2Data = data.players.find((p: any) => p.role === 'player2');

        const updatedGameState = {
          ...gameStateRef.current,
          players: {
            player1: player1Data
              ? { name: player1Data.username, ready: false }
              : gameStateRef.current.players?.player1,
            player2: player2Data
              ? { name: player2Data.username, ready: false }
              : gameStateRef.current.players?.player2,
          }
        };

        setGameState(updatedGameState);
        gameStateRef.current = updatedGameState;
      }
    });

    socket.on('gameStateUpdate', (newGameState: GameState) => {
      setGameState(newGameState); // Mettre à jour le state React
      gameStateRef.current = newGameState; // Mettre à jour la ref

      // Mettre à jour les noms des joueurs si disponibles
      if (newGameState.players?.player1?.name || newGameState.players?.player2?.name) {
        const playerNames = {
          player1: newGameState.players?.player1?.name || 'Joueur 1',
          player2: newGameState.players?.player2?.name || 'Joueur 2'
        };
        onPlayerNamesUpdate?.(playerNames);
      }
    });

    socket.on('gameStarted', (data: any) => {
      if (data?.gameState) {
        setGameState(data.gameState);
        gameStateRef.current = data.gameState;
      } else if (data) {
        // Si data est directement le gameState
        setGameState(data);
        gameStateRef.current = data;
      }
    });

    socket.on('gameResumed', (gameState: GameState) => {
      setGameState(gameState);
      gameStateRef.current = gameState;
    });

    socket.on('gameEnded', (data: { winner: string; finalScore: any; endedByForfeit?: boolean }) => {
      const currentState = gameStateRef.current;
      const playerNames = {
        player1: currentState?.players?.player1?.name || 'Joueur 1',
        player2: currentState?.players?.player2?.name || 'Joueur 2'
      };
      onGameEnd?.(data.winner as 'player1' | 'player2', data.finalScore, playerNames, data.endedByForfeit);
    });

    // Événement spécifique pour les matches de tournoi
    socket.on('tournamentMatchEnded', (data: {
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
      onTournamentMatchEnd?.(data);
    });

    socket.on('playersUpdate', (data: { players: any; spectatorCount: number }) => {
      setPlayers(data.players);
      setSpectatorCount(data.spectatorCount);
    });

    socket.on('rematchRequested', (data: { fromPlayer: string; fromName: string }) => {
      onRematchRequested?.(data);
    });

    socket.on('rematchStarted', (gameState: GameState) => {
      setGameState(gameState);
      gameStateRef.current = gameState;
      onRematchStarted?.();
    });

    socket.on('rematchDeclined', () => {
      onRematchDeclined?.();
    });

    socket.on('chatMessage', (messageData: { username: string; message: string; timestamp: string; senderId: string }) => {
      onChatMessage?.(messageData);
    });

    // Déconnexion d'un joueur
    socket.on('playerDisconnected', (data: { disconnectedPlayer: string; playerName: string; message: string }) => {
    });

    // Reconnexion d'un joueur
    socket.on('playerReconnected', (data: { player: string; playerName: string; message: string }) => {
    });

    // Abandon d'un joueur
    socket.on('playerAbandoned', (data: { abandonedPlayer: string; playerName: string; winner: string; message: string }) => {
    });

    socket.on('connect_error', (error) => {
      setConnectionStatus('error');
    });

    return () => {
      // Déconnexion immédiate
      if (socketRef.current?.connected) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, isSpectator]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleKeyDown, handleKeyUp]);

  // useEffect séparé pour l'animation
  useEffect(() => {
    if (connectionStatus === 'connected') {
      animationRef.current = requestAnimationFrame(animate);
    }

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [connectionStatus, animate]);

  // Exposer les fonctions de rematch et chat globalement
  useEffect(() => {
    (window as any).sendRematchRequest = () => {
      if (socketRef.current) {
        socketRef.current.emit('requestRematch');
        onRematchRequest?.();
      }
    };

    (window as any).sendAcceptRematch = () => {
      if (socketRef.current) {
        socketRef.current.emit('acceptRematch');
        onAcceptRematch?.();
      }
    };

    (window as any).sendDeclineRematch = () => {
      if (socketRef.current) {
        socketRef.current.emit('declineRematch');
        onDeclineRematch?.();
      }
    };

    (window as any).sendChatMessage = (message: string) => {
      if (socketRef.current && user) {
        socketRef.current.emit('sendChatMessage', {
          message,
          username: user.displayName || user.username,
          userId: user.id,
        });
      }
    };

    return () => {
      // Nettoyer lors du démontage
      delete (window as any).sendRematchRequest;
      delete (window as any).sendAcceptRematch;
      delete (window as any).sendDeclineRematch;
      delete (window as any).sendChatMessage;
    };
  }, [user, onRematchRequest, onAcceptRematch, onDeclineRematch]);

  if (connectionStatus === 'connecting') {
    return (
      <div className="pong-loading">
        <div className="loading-spinner"></div>
        <p>Connexion au jeu...</p>
      </div>
    );
  }

  if (connectionStatus === 'error') {
    return (
      <div className="pong-error">
        <p>Erreur de connexion au serveur de jeu</p>
        <button onClick={() => window.location.reload()}>Réessayer</button>
      </div>
    );
  }

  return (
    <div className="pong-game">
      <div className="pong-info">
        <div className="player-info">
          <span className={`player-indicator ${playerRole === 'player1' ? 'active' : ''}`}>
            {gameState?.players?.player1?.name || 'En attente...'} {players.player1 ? '🟢' : '🔴'}
          </span>
          <span className="game-status">
            {gameState?.gameStatus === 'waiting' && 'En attente'}
            {gameState?.gameStatus === 'playing' && 'En cours'}
            {gameState?.gameStatus === 'paused' && 'En pause'}
            {gameState?.gameStatus === 'finished' && 'Terminé'}
          </span>
          <span className={`player-indicator ${playerRole === 'player2' ? 'active' : ''}`}>
            {gameState?.players?.player2?.name || 'En attente...'} {players.player2 ? '🟢' : '🔴'}
          </span>
        </div>
        <div className="spectator-info">
          👀 {spectatorCount} spectateur{spectatorCount > 1 ? 's' : ''}
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        className="pong-canvas"
        tabIndex={0}
      />

      {playerRole !== 'spectator' && (
        <div className="game-controls">
          <p>Vous êtes le <strong>{playerRole === 'player1' ? 'Joueur 1 (gauche)' : 'Joueur 2 (droite)'}</strong></p>
          <p>Utilisez <kbd>↑</kbd>/<kbd>↓</kbd> pour bouger votre paddle</p>
        </div>
      )}
    </div>
  );
};

export default PongGame;