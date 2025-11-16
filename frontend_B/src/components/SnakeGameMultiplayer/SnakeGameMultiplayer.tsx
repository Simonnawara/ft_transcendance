import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { io, Socket } from 'socket.io-client';
import { useUser } from '../../contexts/UserContext';
import { SnakeCustomSettings, DEFAULT_SETTINGS, STORAGE_KEY } from '../SnakeCustomizer/SnakeCustomizer';
import { SNAKE_THEMES, DEFAULT_SNAKE_THEME, SNAKE_THEME_STORAGE_KEY } from '../../config/snakeThemes';
import { SnakeThemeId } from '../../types/gameThemes';
import './SnakeGameMultiplayer.css';

interface SnakePosition {
  x: number;
  y: number;
}

interface PlayerState {
  snake: {
    body: SnakePosition[];
    direction: 'up' | 'down' | 'left' | 'right';
    nextDirection: 'up' | 'down' | 'left' | 'right';
  };
  score: number;
  name: string;
  ready: boolean;
  alive: boolean;
}

interface MultiplayerSnakeGameState {
  players: {
    player1: PlayerState;
    player2: PlayerState;
  };
  food: SnakePosition[];
  status: 'waiting' | 'playing' | 'finished' | 'paused' | 'countdown';
  grid: {
    width: number;
    height: number;
  };
  speed: number;
  winner?: 'player1' | 'player2' | null;
  gameType?: string;
  countdown?: number;
}

interface SnakeGameMultiplayerProps {
  gameId: string;
  isSpectator?: boolean;
  theme?: SnakeThemeId;
  customSettings?: SnakeCustomSettings;
  onGameEnd?: (result: { winner: string; player1Score: number; player2Score: number; duration: number }) => void;
  onChatMessage?: (messageData: { username: string; message: string; timestamp: string; senderId: string }) => void;
  onSocketId?: (socketId: string) => void;
}

const SnakeGameMultiplayer: React.FC<SnakeGameMultiplayerProps> = ({
  gameId,
  isSpectator = false,
  theme: externalTheme,
  customSettings: externalCustomSettings,
  onGameEnd,
  onChatMessage,
  onSocketId
}) => {
  const { user } = useUser();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const userRef = useRef(user);
  const onGameEndRef = useRef(onGameEnd);
  const onChatMessageRef = useRef(onChatMessage);
  const onSocketIdRef = useRef(onSocketId);

  // Update refs when props change
  useEffect(() => {
    userRef.current = user;
    onGameEndRef.current = onGameEnd;
    onChatMessageRef.current = onChatMessage;
    onSocketIdRef.current = onSocketId;
  }, [user, onGameEnd, onChatMessage, onSocketId]);

  const [gameState, setGameState] = useState<MultiplayerSnakeGameState | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [myRole, setMyRole] = useState<'player1' | 'player2' | 'spectator' | null>(null);
  const [gameResult, setGameResult] = useState<{ winner: string; player1Score: number; player2Score: number } | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);

  // Theme support
  const currentTheme = useMemo(() => {
    if (externalTheme) {
      console.log('[SnakeMultiplayer] Using external theme:', externalTheme);
      return externalTheme;
    }
    const savedTheme = localStorage.getItem(SNAKE_THEME_STORAGE_KEY);
    console.log('[SnakeMultiplayer] Loading theme from localStorage:', savedTheme);
    return (savedTheme as SnakeThemeId) || DEFAULT_SNAKE_THEME;
  }, [externalTheme]);

  const theme = useMemo(() => {
    console.log('[SnakeMultiplayer] Current theme:', currentTheme, 'Colors:', SNAKE_THEMES[currentTheme].colors);
    return SNAKE_THEMES[currentTheme];
  }, [currentTheme]);

  // Custom settings (color and speed)
  const customSettings = useMemo(() => {
    if (externalCustomSettings) {
      return externalCustomSettings;
    }
    const saved = localStorage.getItem(STORAGE_KEY);
    const settings = saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
    console.log('[SnakeMultiplayer] Custom settings:', settings);
    return settings;
  }, [externalCustomSettings]);

  // Canvas constants
  const CELL_SIZE = 20;
  const CANVAS_WIDTH = 500;
  const CANVAS_HEIGHT = 500;

  // Handle keyboard input
  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (!socketRef.current || !myRole || myRole === 'spectator') return;
    if (!gameState || gameState.status !== 'playing') return;

    const key = event.key.toLowerCase();
    let direction: 'up' | 'down' | 'left' | 'right' | null = null;

    if (key === 'arrowup' || key === 'w') {
      direction = 'up';
    } else if (key === 'arrowdown' || key === 's') {
      direction = 'down';
    } else if (key === 'arrowleft' || key === 'a') {
      direction = 'left';
    } else if (key === 'arrowright' || key === 'd') {
      direction = 'right';
    }

    if (direction) {
      event.preventDefault();
      socketRef.current.emit('changeSnakeDirectionMultiplayer', { gameId, direction });
    }
  }, [gameId, myRole, gameState]);

  // Setup WebSocket connection
  useEffect(() => {
    const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || window.location.origin;
    const socket = io(`${BACKEND_URL}/game`, {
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

    socket.on('connect', () => {
      console.log('[SNAKE MP] Connected to game server:', socket.id);
      setConnectionStatus('connected');
      
      // Notify parent of socket ID
      if (onSocketIdRef.current) {
        onSocketIdRef.current(socket.id);
      }

      socket.emit('joinGame', {
        gameId,
        isSpectator,
        playerName: userRef.current?.username || 'Player',
        userId: userRef.current?.id,
      });
    });

    socket.on('gameJoined', (data: { role: string; gameState: MultiplayerSnakeGameState }) => {
      console.log('[SNAKE MP] Game joined:', data);
      setGameState(data.gameState);
      setMyRole(data.role as any);
    });

    socket.on('playerJoined', (data: { role: string; username: string }) => {
      console.log('[SNAKE MP] Player joined:', data);
    });

    socket.on('playerReady', (data: { role: string; username: string }) => {
      console.log('[SNAKE MP] Player ready:', data);
    });

    socket.on('gameCountdown', (data: { countdown: number }) => {
      console.log('[SNAKE MP] Countdown:', data.countdown);
      setCountdown(data.countdown);
    });

    socket.on('gameStarted', (state: MultiplayerSnakeGameState) => {
      console.log('[SNAKE MP] Game started:', state);
      setGameState(state);
      setCountdown(null);
    });

    socket.on('gameStateUpdate', (state: MultiplayerSnakeGameState) => {
      setGameState(state);
    });

    socket.on('gameEnded', (data: { winner: 'player1' | 'player2' | null; player1Score: number; player2Score: number; duration: number }) => {
      console.log('[SNAKE MP] Game ended:', data);
      setGameResult({
        winner: data.winner || 'draw',
        player1Score: data.player1Score,
        player2Score: data.player2Score,
      });

      if (onGameEndRef.current) {
        onGameEndRef.current({
          winner: data.winner || 'draw',
          player1Score: data.player1Score,
          player2Score: data.player2Score,
          duration: data.duration,
        });
      }
    });

    socket.on('error', (data: { message: string }) => {
      console.error('[SNAKE MP] Error:', data.message);
      setConnectionStatus('error');
    });

    socket.on('chatMessage', (messageData: { username: string; message: string; timestamp: string; senderId: string }) => {
      if (onChatMessageRef.current) {
        onChatMessageRef.current(messageData);
      }
    });

    socket.on('disconnect', () => {
      console.log('[SNAKE MP] Disconnected from game server');
    });

    return () => {
      socket.disconnect();
    };
  }, [gameId, isSpectator]); // Removed user and onGameEnd to prevent reconnections

  // Expose sendChatMessage to window for Game.tsx
  useEffect(() => {
    (window as any).sendChatMessage = (message: string) => {
      if (socketRef.current && userRef.current) {
        socketRef.current.emit('sendChatMessage', {
          message,
          username: userRef.current.displayName || userRef.current.username,
          userId: userRef.current.id,
        });
      }
    };

    return () => {
      delete (window as any).sendChatMessage;
    };
  }, []);

  // Setup keyboard listeners
  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown]);

  // Render game canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !gameState) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Use theme colors for background and grid (gradient or solid color)
    if (theme.colors.backgroundStart && theme.colors.backgroundEnd) {
      // Use gradient if available
      const gradient = ctx.createLinearGradient(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      gradient.addColorStop(0, theme.colors.backgroundStart);
      gradient.addColorStop(1, theme.colors.backgroundEnd);
      ctx.fillStyle = gradient;
    } else {
      // Fallback to solid color
      ctx.fillStyle = theme.colors.background;
    }
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.strokeStyle = theme.colors.grid;
    ctx.lineWidth = 1;
    for (let x = 0; x <= CANVAS_WIDTH; x += CELL_SIZE) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CANVAS_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= CANVAS_HEIGHT; y += CELL_SIZE) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_WIDTH, y);
      ctx.stroke();
    }

    // Player 1 colors - use custom color if player1 is current user AND custom color is set, otherwise use theme
    const player1Color = (myRole === 'player1' && customSettings.snakeColor) 
      ? customSettings.snakeColor 
      : theme.colors.snakeHead;
    const player1BodyColor = (myRole === 'player1' && customSettings.snakeColor) 
      ? customSettings.snakeColor 
      : theme.colors.snakeBody;

    // Player 2 colors - different default colors for player 2
    const player2Color = (myRole === 'player2' && customSettings.snakeColor) 
      ? customSettings.snakeColor 
      : '#4a9eff';  // Keep distinct color for player 2
    const player2BodyColor = (myRole === 'player2' && customSettings.snakeColor) 
      ? customSettings.snakeColor 
      : '#2e7ddb';

    // Draw Player 1 snake
    if (gameState.players.player1.alive) {
      gameState.players.player1.snake.body.forEach((segment, index) => {
        const isHead = index === 0;
        ctx.fillStyle = isHead ? player1Color : player1BodyColor;
        
        // Apply glow effect if theme has it enabled
        if (theme.effects.snakeGlow && theme.effects.shadowBlur) {
          ctx.shadowBlur = theme.effects.shadowBlur;
          ctx.shadowColor = isHead ? player1Color : player1BodyColor;
        }
        
        ctx.fillRect(segment.x * CELL_SIZE + 1, segment.y * CELL_SIZE + 1, CELL_SIZE - 2, CELL_SIZE - 2);
        
        // Reset shadow
        ctx.shadowBlur = 0;
      });
    } else {
      gameState.players.player1.snake.body.forEach((segment) => {
        ctx.fillStyle = '#555';
        ctx.fillRect(segment.x * CELL_SIZE + 1, segment.y * CELL_SIZE + 1, CELL_SIZE - 2, CELL_SIZE - 2);
      });
    }

    // Draw Player 2 snake
    if (gameState.players.player2.alive) {
      gameState.players.player2.snake.body.forEach((segment, index) => {
        const isHead = index === 0;
        ctx.fillStyle = isHead ? player2Color : player2BodyColor;
        
        // Apply glow effect if theme has it enabled
        if (theme.effects.snakeGlow && theme.effects.shadowBlur) {
          ctx.shadowBlur = theme.effects.shadowBlur;
          ctx.shadowColor = isHead ? player2Color : player2BodyColor;
        }
        
        ctx.fillRect(segment.x * CELL_SIZE + 1, segment.y * CELL_SIZE + 1, CELL_SIZE - 2, CELL_SIZE - 2);
        
        // Reset shadow
        ctx.shadowBlur = 0;
      });
    } else {
      gameState.players.player2.snake.body.forEach((segment) => {
        ctx.fillStyle = '#555';
        ctx.fillRect(segment.x * CELL_SIZE + 1, segment.y * CELL_SIZE + 1, CELL_SIZE - 2, CELL_SIZE - 2);
      });
    }

    // Draw food
    gameState.food.forEach((foodItem) => {
      ctx.fillStyle = theme.colors.food;
      
      // Apply glow effect to food if theme has it enabled
      if (theme.effects.foodGlow && theme.colors.foodGlow && theme.effects.shadowBlur) {
        ctx.shadowBlur = theme.effects.shadowBlur;
        ctx.shadowColor = theme.colors.foodGlow;
      }
      
      ctx.beginPath();
      ctx.arc(foodItem.x * CELL_SIZE + CELL_SIZE / 2, foodItem.y * CELL_SIZE + CELL_SIZE / 2, CELL_SIZE / 2 - 2, 0, 2 * Math.PI);
      ctx.fill();
      
      // Reset shadow
      ctx.shadowBlur = 0;
    });
  }, [gameState, myRole, customSettings, theme]);

  const handleReady = () => {
    if (socketRef.current && myRole !== 'spectator') {
      socketRef.current.emit('readySnake', { gameId });
    }
  };

  if (connectionStatus === 'error') {
    return (
      <div className="snake-mp-container">
        <div className="error-message">Une erreur s'est produite lors de la connexion au jeu.</div>
      </div>
    );
  }

  if (connectionStatus === 'connecting') {
    return (
      <div className="snake-mp-container">
        <div className="loading-message">Connexion au serveur...</div>
      </div>
    );
  }

  return (
    <div className="snake-mp-container">
      <div className="snake-mp-header">
        <div className="player-info player1-info">
          <div className="player-name" style={{ color: '#38ef7d' }}>
            {gameState?.players.player1.name || 'Player 1'}
            {myRole === 'player1' && ' (Vous)'}
          </div>
          <div className="player-score">Score: {gameState?.players.player1.score || 0}</div>
          {gameState?.status === 'waiting' && !gameState.players.player1.ready && <div className="waiting-badge">⏳ En attente...</div>}
          {gameState?.status === 'waiting' && gameState.players.player1.ready && <div className="ready-badge">✓ Prêt</div>}
          {gameState?.status === 'playing' && !gameState.players.player1.alive && <div className="dead-badge">☠️ Éliminé</div>}
        </div>

        <div className="vs-badge">VS</div>

        <div className="player-info player2-info">
          <div className="player-name" style={{ color: '#4a9eff' }}>
            {gameState?.players.player2.name || 'Player 2'}
            {myRole === 'player2' && ' (Vous)'}
          </div>
          <div className="player-score">Score: {gameState?.players.player2.score || 0}</div>
          {gameState?.status === 'waiting' && !gameState.players.player2.ready && <div className="waiting-badge">⏳ En attente...</div>}
          {gameState?.status === 'waiting' && gameState.players.player2.ready && <div className="ready-badge">✓ Prêt</div>}
          {gameState?.status === 'playing' && !gameState.players.player2.alive && <div className="dead-badge">☠️ Éliminé</div>}
        </div>
      </div>

      <div className="snake-mp-canvas-wrapper">
        <canvas ref={canvasRef} width={CANVAS_WIDTH} height={CANVAS_HEIGHT} className="snake-mp-canvas" />

        {gameState?.status === 'waiting' && myRole !== 'spectator' && (
          <div className="game-overlay">
            <div className="waiting-info">
              <h2>En attente des joueurs</h2>
              <p>Appuyez sur "Prêt" quand vous êtes prêt à jouer</p>
              <button className="ready-button" onClick={handleReady}>🎮 Je suis prêt !</button>
            </div>
          </div>
        )}

        {gameState?.status === 'waiting' && myRole === 'spectator' && (
          <div className="game-overlay">
            <div className="spectator-waiting">
              <h2>En attente du début de la partie</h2>
              <p>Les joueurs se préparent...</p>
            </div>
          </div>
        )}

        {countdown !== null && (
          <div className="game-overlay">
            <div className="countdown-display">
              <div className="countdown-number">{countdown}</div>
              <div className="countdown-text">Préparez-vous !</div>
            </div>
          </div>
        )}

        {gameResult && (
          <div className="game-overlay">
            <div className="game-over-message">
              <h2>Partie terminée !</h2>
              {gameResult.winner === 'draw' ? (
                <p className="winner-text">Match nul !</p>
              ) : (
                <p className="winner-text">
                  Gagnant: {gameResult.winner === 'player1' ? gameState?.players.player1.name : gameState?.players.player2.name}
                </p>
              )}
              <div className="final-scores">
                <div><span style={{ color: '#38ef7d' }}>{gameState?.players.player1.name}</span>: {gameResult.player1Score}</div>
                <div><span style={{ color: '#4a9eff' }}>{gameState?.players.player2.name}</span>: {gameResult.player2Score}</div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="snake-mp-footer">
        <div className="controls-guide">
          <h3>Contrôles</h3>
          <div className="control-row">
            <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd>
            <span>ou</span>
            <kbd>W</kbd> <kbd>S</kbd> <kbd>A</kbd> <kbd>D</kbd>
            <span>= Diriger</span>
          </div>
        </div>
        <div className="game-rules">
          <h3>🏆 Règles</h3>
          <p>Premier à 50 points gagne ! (5 pommes × 10 points)</p>
          <p>Évitez les murs et les serpents !</p>
        </div>
      </div>
    </div>
  );
};

export default SnakeGameMultiplayer;
