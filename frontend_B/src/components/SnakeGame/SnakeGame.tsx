import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { io, Socket } from 'socket.io-client';
import { useUser } from '../../contexts/UserContext';
import { SNAKE_THEMES, DEFAULT_SNAKE_THEME, SNAKE_THEME_STORAGE_KEY } from '../../config/snakeThemes';
import { SnakeThemeId } from '../../types/gameThemes';
import { SnakeCustomSettings, DEFAULT_SETTINGS, STORAGE_KEY } from '../SnakeCustomizer/SnakeCustomizer';
import './SnakeGame.css';

interface SnakePosition {
  x: number;
  y: number;
}

interface SnakeGameState {
  snake: {
    body: SnakePosition[];
    direction: 'up' | 'down' | 'left' | 'right';
  };
  food: SnakePosition;
  score: number;
  status: 'waiting' | 'playing' | 'finished' | 'paused';
  grid: {
    width: number;
    height: number;
  };
  speed: number;
}

interface SnakeGameProps {
  gameId: string;
  theme?: SnakeThemeId;
  customSettings?: SnakeCustomSettings;
  onThemeChange?: (theme: SnakeThemeId) => void;
  onGameEnd?: (finalScore: number, duration: number) => void;
}

const SnakeGame: React.FC<SnakeGameProps> = ({ gameId, theme: externalTheme, customSettings: externalCustomSettings, onThemeChange, onGameEnd }) => {
  const { user } = useUser();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const animationRef = useRef<number>();
  const onGameEndRef = useRef(onGameEnd);
  const userRef = useRef(user);

  const [gameState, setGameState] = useState<SnakeGameState | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [gameStarted, setGameStarted] = useState(false);
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  // Keep the refs up to date
  useEffect(() => {
    onGameEndRef.current = onGameEnd;
  }, [onGameEnd]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // Use external theme or get from localStorage
  // Memoized to ensure proper React dependency tracking
  const currentTheme = useMemo(() => {
    if (externalTheme) {
      console.log('[SnakeGame] Using external theme:', externalTheme);
      return externalTheme;
    }
    const savedTheme = localStorage.getItem(SNAKE_THEME_STORAGE_KEY);
    console.log('[SnakeGame] Loading theme from localStorage:', savedTheme);
    return (savedTheme as SnakeThemeId) || DEFAULT_SNAKE_THEME;
  }, [externalTheme]);

  const theme = useMemo(() => {
    console.log('[SnakeGame] Current theme:', currentTheme, 'Colors:', SNAKE_THEMES[currentTheme].colors);
    return SNAKE_THEMES[currentTheme];
  }, [currentTheme]);

  // Custom settings (color and speed)
  const customSettings = useMemo(() => {
    if (externalCustomSettings) {
      return externalCustomSettings;
    }
    const saved = localStorage.getItem(STORAGE_KEY);
    const settings = saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
    console.log('[SnakeGame] Custom settings:', settings);
    return settings;
  }, [externalCustomSettings]);

  // Canvas constants
  const CELL_SIZE = 20;
  const CANVAS_WIDTH = 500;
  const CANVAS_HEIGHT = 500;

  // Handle keyboard input
  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (!socketRef.current || !gameStarted) return;

    const key = event.key.toLowerCase();

    // Pause/Resume with Space
    if (key === ' ' || key === 'escape') {
      event.preventDefault();
      setIsPaused(prev => !prev);
      socketRef.current?.emit('pauseSnakeGame', { gameId });
      return;
    }

    // Direction controls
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
      socketRef.current.emit('changeSnakeDirection', { gameId, direction });
    }
  }, [gameId, gameStarted]);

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
      console.log('[SNAKE] Connected to game server:', socket.id);
      setConnectionStatus('connected');

      // Join the Snake game
      socket.emit('joinGame', {
        gameId,
        isSpectator: false,
        playerName: userRef.current?.username || 'Player',
        userId: userRef.current?.id,
      });
    });

    socket.on('gameJoined', (data: { role: string; gameState: SnakeGameState }) => {
      console.log('[SNAKE] Game joined:', data);
      setGameState(data.gameState);
    });

    socket.on('gameStarted', (state: SnakeGameState) => {
      console.log('[SNAKE] Game started:', state);
      setGameState(state);
      setGameStarted(true);
    });

    socket.on('gameStateUpdate', (state: SnakeGameState) => {
      setGameState(state);
    });

    socket.on('gameEnded', (data: { finalScore: number; duration: number }) => {
      console.log('[SNAKE] Game ended:', data);
      setFinalScore(data.finalScore);
      setGameStarted(false);

      if (onGameEndRef.current) {
        onGameEndRef.current(data.finalScore, data.duration);
      }
    });

    socket.on('gamePaused', () => {
      setIsPaused(true);
    });

    socket.on('gameResumed', () => {
      setIsPaused(false);
    });

    socket.on('error', (data: { message: string }) => {
      console.error('[SNAKE] Error:', data.message);
      setConnectionStatus('error');
    });

    socket.on('disconnect', () => {
      console.log('[SNAKE] Disconnected from game server');
    });

    return () => {
      socket.disconnect();
    };
  }, [gameId]);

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

    // Clear canvas with theme background (gradient or solid color)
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

    // Draw grid with theme color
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

    // Draw snake
    gameState.snake.body.forEach((segment, index) => {
      const isHead = index === 0;

      // Determine colors: custom settings override theme
      let headColor = theme.colors.snakeHead;
      let bodyColor = theme.colors.snakeBody;
      
      if (customSettings.snakeColor) {
        headColor = customSettings.snakeColor;
        bodyColor = customSettings.snakeColor;
      }

      // Apply gradient for body if no custom color and gradient is available
      if (!isHead && !customSettings.snakeColor && theme.colors.snakeBodyGradientStart && theme.colors.snakeBodyGradientEnd) {
        const gradient = ctx.createLinearGradient(
          segment.x * CELL_SIZE,
          segment.y * CELL_SIZE,
          (segment.x + 1) * CELL_SIZE,
          (segment.y + 1) * CELL_SIZE
        );
        gradient.addColorStop(0, theme.colors.snakeBodyGradientStart);
        gradient.addColorStop(1, theme.colors.snakeBodyGradientEnd);
        ctx.fillStyle = gradient;
      } else {
        ctx.fillStyle = isHead ? headColor : bodyColor;
      }

      // Apply glow effect if enabled
      if (theme.effects.snakeGlow && theme.effects.shadowBlur) {
        ctx.shadowBlur = theme.effects.shadowBlur;
        ctx.shadowColor = isHead ? headColor : bodyColor;
      }

      ctx.fillRect(
        segment.x * CELL_SIZE + 1,
        segment.y * CELL_SIZE + 1,
        CELL_SIZE - 2,
        CELL_SIZE - 2
      );

      // Reset shadow
      ctx.shadowBlur = 0;

      // Draw eyes on head
      if (isHead) {
        ctx.fillStyle = theme.colors.snakeEyes;
        const eyeSize = 3;
        const eyeOffset = 5;

        // Determine eye position based on direction
        if (gameState.snake.direction === 'right') {
          ctx.fillRect(segment.x * CELL_SIZE + CELL_SIZE - eyeOffset - eyeSize, segment.y * CELL_SIZE + eyeOffset, eyeSize, eyeSize);
          ctx.fillRect(segment.x * CELL_SIZE + CELL_SIZE - eyeOffset - eyeSize, segment.y * CELL_SIZE + CELL_SIZE - eyeOffset - eyeSize, eyeSize, eyeSize);
        } else if (gameState.snake.direction === 'left') {
          ctx.fillRect(segment.x * CELL_SIZE + eyeOffset, segment.y * CELL_SIZE + eyeOffset, eyeSize, eyeSize);
          ctx.fillRect(segment.x * CELL_SIZE + eyeOffset, segment.y * CELL_SIZE + CELL_SIZE - eyeOffset - eyeSize, eyeSize, eyeSize);
        } else if (gameState.snake.direction === 'up') {
          ctx.fillRect(segment.x * CELL_SIZE + eyeOffset, segment.y * CELL_SIZE + eyeOffset, eyeSize, eyeSize);
          ctx.fillRect(segment.x * CELL_SIZE + CELL_SIZE - eyeOffset - eyeSize, segment.y * CELL_SIZE + eyeOffset, eyeSize, eyeSize);
        } else if (gameState.snake.direction === 'down') {
          ctx.fillRect(segment.x * CELL_SIZE + eyeOffset, segment.y * CELL_SIZE + CELL_SIZE - eyeOffset - eyeSize, eyeSize, eyeSize);
          ctx.fillRect(segment.x * CELL_SIZE + CELL_SIZE - eyeOffset - eyeSize, segment.y * CELL_SIZE + CELL_SIZE - eyeOffset - eyeSize, eyeSize, eyeSize);
        }
      }
    });

    // Draw food with theme color
    ctx.fillStyle = theme.colors.food;

    // Apply glow effect to food if enabled
    if (theme.effects.foodGlow && theme.colors.foodGlow && theme.effects.shadowBlur) {
      ctx.shadowBlur = theme.effects.shadowBlur;
      ctx.shadowColor = theme.colors.foodGlow;
    }

    ctx.beginPath();
    ctx.arc(
      gameState.food.x * CELL_SIZE + CELL_SIZE / 2,
      gameState.food.y * CELL_SIZE + CELL_SIZE / 2,
      CELL_SIZE / 2 - 2,
      0,
      2 * Math.PI
    );
    ctx.fill();

    // Reset shadow
    ctx.shadowBlur = 0;

  }, [gameState, theme, customSettings]);

  const handleStartGame = () => {
    if (socketRef.current) {
      socketRef.current.emit('startSnakeGame', { gameId });
    }
  };

  if (connectionStatus === 'error') {
    return (
      <div className="snake-game-container">
        <div className="error-message">
          Une erreur s'est produite lors de la connexion au jeu.
        </div>
      </div>
    );
  }

  return (
    <div className="snake-game-container">
      <div className="snake-game-header">
        <div className="score-display">
          <span className="score-label">Score:</span>
          <span className="score-value">{gameState?.score || 0}</span>
        </div>
        {isPaused && gameStarted && (
          <div className="pause-indicator">⏸ PAUSE</div>
        )}
        {finalScore !== null && (
          <div className="final-score-display">
            <span className="final-score-label">Score Final:</span>
            <span className="final-score-value">{finalScore}</span>
          </div>
        )}
      </div>

      <div className="snake-game-canvas-wrapper">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className="snake-game-canvas"
        />

        {!gameStarted && finalScore === null && connectionStatus === 'connected' && (
          <div className="game-overlay">
            <button className="start-button" onClick={handleStartGame}>
              🎮 Commencer la partie
            </button>
            <div className="controls-hint">
              <p>Utilisez les flèches ou WASD pour diriger le serpent</p>
              <p>Appuyez sur Espace pour mettre en pause</p>
            </div>
          </div>
        )}

        {finalScore !== null && (
          <div className="game-overlay">
            <div className="game-over-message">
              <h2>Game Over!</h2>
              <p className="final-score-text">Score: {finalScore}</p>
            </div>
          </div>
        )}

        {connectionStatus === 'connecting' && (
          <div className="game-overlay">
            <div className="loading-message">
              Connexion au serveur...
            </div>
          </div>
        )}
      </div>

      <div className="snake-game-footer">
        <div className="controls-guide">
          <h3>Contrôles</h3>
          <div className="control-row">
            <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd>
            <span>ou</span>
            <kbd>W</kbd> <kbd>S</kbd> <kbd>A</kbd> <kbd>D</kbd>
            <span>= Diriger</span>
          </div>
          <div className="control-row">
            <kbd>Espace</kbd> <span>= Pause</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SnakeGame;
