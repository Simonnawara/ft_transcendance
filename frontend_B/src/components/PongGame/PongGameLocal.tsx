import React, { useRef, useEffect, useState, useCallback } from 'react';
import { GAME_THEMES, DEFAULT_THEME, THEME_STORAGE_KEY } from '../../config/themes';
import { ThemeId } from '../../types/gameThemes';
import './PongGame.css';

interface PongGameLocalProps {
  player1Name: string;
  player2Name: string;
  theme?: ThemeId;
  onGameEnd?: (winner: 'player1' | 'player2', finalScore: any, playerNames: any) => void;
}

const PongGameLocal: React.FC<PongGameLocalProps> = ({
  player1Name,
  player2Name,
  theme: externalTheme,
  onGameEnd,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>();
  const scoredRef = useRef(false); // Flag pour éviter de compter plusieurs fois
  const gameEndedRef = useRef(false); // Flag pour éviter d'appeler onGameEnd plusieurs fois

  // Game state
  const [ball, setBall] = useState({ x: 400, y: 200, velocityX: 8, velocityY: 8 });
  const [paddle1Y, setPaddle1Y] = useState(140);
  const [paddle2Y, setPaddle2Y] = useState(140);
  const [score, setScore] = useState({ player1: 0, player2: 0 });
  const [gameStatus, setGameStatus] = useState<'countdown' | 'playing' | 'finished'>('countdown');
  const [countdown, setCountdown] = useState(3);

  // Utiliser le thème externe s'il est fourni, sinon utiliser le localStorage
  const currentTheme = externalTheme || (() => {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    return (savedTheme as ThemeId) || DEFAULT_THEME;
  })();

  // Constantes du jeu
  const CANVAS_WIDTH = 800;
  const CANVAS_HEIGHT = 400;
  const PADDLE_WIDTH = 16;
  const PADDLE_HEIGHT = 120;
  const BALL_SIZE = 16;
  const PADDLE_SPEED = 8;
  const MAX_SCORE = 5;

  // Gestion des touches - Player 1 (WASD/ZQSD) et Player 2 (Flèches)
  const keysPressed = useRef<Set<string>>(new Set());

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    if (['w', 'z', 's', 'arrowup', 'arrowdown'].includes(key)) {
      event.preventDefault();
      keysPressed.current.add(key);
    }
  }, []);

  const handleKeyUp = useCallback((event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    keysPressed.current.delete(key);
  }, []);

  // Mettre à jour les positions des paddles
  const updatePaddles = useCallback(() => {
    const keys = keysPressed.current;

    // Player 1 (gauche) - W/Z pour monter, S pour descendre
    setPaddle1Y((prev) => {
      let newY = prev;
      if (keys.has('w') || keys.has('z')) {
        newY = Math.max(0, prev - PADDLE_SPEED);
      } else if (keys.has('s')) {
        newY = Math.min(CANVAS_HEIGHT - PADDLE_HEIGHT, prev + PADDLE_SPEED);
      }
      return newY;
    });

    // Player 2 (droite) - Flèches haut/bas
    setPaddle2Y((prev) => {
      let newY = prev;
      if (keys.has('arrowup')) {
        newY = Math.max(0, prev - PADDLE_SPEED);
      } else if (keys.has('arrowdown')) {
        newY = Math.min(CANVAS_HEIGHT - PADDLE_HEIGHT, prev + PADDLE_SPEED);
      }
      return newY;
    });
  }, []);

  // Mettre à jour la balle
  const updateBall = useCallback(() => {
    if (gameStatus !== 'playing') return;

    setBall((prev) => {
      let newX = prev.x + prev.velocityX;
      let newY = prev.y + prev.velocityY;
      let newVelocityX = prev.velocityX;
      let newVelocityY = prev.velocityY;

      // Collision avec les murs haut/bas
      if (newY <= 0 || newY >= CANVAS_HEIGHT - BALL_SIZE) {
        newVelocityY = -newVelocityY;
        newY = newY <= 0 ? 0 : CANVAS_HEIGHT - BALL_SIZE;
      }

      // Collision avec paddle gauche (player1)
      if (
        newX <= 8 + PADDLE_WIDTH &&
        newY + BALL_SIZE >= paddle1Y &&
        newY <= paddle1Y + PADDLE_HEIGHT &&
        newVelocityX < 0
      ) {
        newVelocityX = -newVelocityX * 1.05; // Augmenter légèrement la vitesse
        const hitPos = (newY + BALL_SIZE / 2 - paddle1Y - PADDLE_HEIGHT / 2) / (PADDLE_HEIGHT / 2);
        newVelocityY = hitPos * 8;
        newX = 8 + PADDLE_WIDTH;
      }

      // Collision avec paddle droite (player2)
      if (
        newX + BALL_SIZE >= CANVAS_WIDTH - 8 - PADDLE_WIDTH &&
        newY + BALL_SIZE >= paddle2Y &&
        newY <= paddle2Y + PADDLE_HEIGHT &&
        newVelocityX > 0
      ) {
        newVelocityX = -newVelocityX * 1.05;
        const hitPos = (newY + BALL_SIZE / 2 - paddle2Y - PADDLE_HEIGHT / 2) / (PADDLE_HEIGHT / 2);
        newVelocityY = hitPos * 8;
        newX = CANVAS_WIDTH - 8 - PADDLE_WIDTH - BALL_SIZE;
      }

      // But marqué
      if (newX < 0 && !scoredRef.current) {
        // Player 2 marque
        scoredRef.current = true;
        setScore((prevScore) => {
          const newScore = { ...prevScore, player2: prevScore.player2 + 1 };
          if (newScore.player2 >= MAX_SCORE) {
            setGameStatus('finished');
          }
          return newScore;
        });
        // Réinitialiser après 1 seconde
        setTimeout(() => { scoredRef.current = false; }, 1000);
        return { x: 400, y: 200, velocityX: -8, velocityY: 8 };
      } else if (newX > CANVAS_WIDTH && !scoredRef.current) {
        // Player 1 marque
        scoredRef.current = true;
        setScore((prevScore) => {
          const newScore = { ...prevScore, player1: prevScore.player1 + 1 };
          if (newScore.player1 >= MAX_SCORE) {
            setGameStatus('finished');
          }
          return newScore;
        });
        // Réinitialiser après 1 seconde
        setTimeout(() => { scoredRef.current = false; }, 1000);
        return { x: 400, y: 200, velocityX: 8, velocityY: -8 };
      }

      return { x: newX, y: newY, velocityX: newVelocityX, velocityY: newVelocityY };
    });
  }, [gameStatus, paddle1Y, paddle2Y]);

  // Dessiner le jeu
  const drawGame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const theme = GAME_THEMES[currentTheme];

    // Fond dégradé
    const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    gradient.addColorStop(0, theme.colors.backgroundStart);
    gradient.addColorStop(1, theme.colors.backgroundEnd);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Ligne centrale
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = theme.colors.centerLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(CANVAS_WIDTH / 2, 0);
    ctx.lineTo(CANVAS_WIDTH / 2, CANVAS_HEIGHT);
    ctx.stroke();
    ctx.setLineDash([]);

    // Paddle gauche (player1)
    const paddleGradient1 = ctx.createLinearGradient(0, 0, 0, PADDLE_HEIGHT);
    paddleGradient1.addColorStop(0, theme.colors.paddleGradientStart);
    paddleGradient1.addColorStop(1, theme.colors.paddleGradientEnd);
    ctx.fillStyle = paddleGradient1;
    ctx.shadowColor = theme.colors.paddleGlow;
    ctx.shadowBlur = theme.effects.paddleShadowBlur;
    roundRect(ctx, 8, paddle1Y, PADDLE_WIDTH, PADDLE_HEIGHT, theme.effects.paddleCornerRadius);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Paddle droite (player2)
    const paddleGradient2 = ctx.createLinearGradient(0, 0, 0, PADDLE_HEIGHT);
    paddleGradient2.addColorStop(0, theme.colors.paddleGradientStart);
    paddleGradient2.addColorStop(1, theme.colors.paddleGradientEnd);
    ctx.fillStyle = paddleGradient2;
    ctx.shadowColor = theme.colors.paddleGlow;
    ctx.shadowBlur = theme.effects.paddleShadowBlur;
    roundRect(ctx, CANVAS_WIDTH - PADDLE_WIDTH - 8, paddle2Y, PADDLE_WIDTH, PADDLE_HEIGHT, theme.effects.paddleCornerRadius);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Balle
    const ballGradient = ctx.createRadialGradient(
      ball.x + BALL_SIZE / 2,
      ball.y + BALL_SIZE / 2,
      0,
      ball.x + BALL_SIZE / 2,
      ball.y + BALL_SIZE / 2,
      BALL_SIZE
    );
    ballGradient.addColorStop(0, theme.colors.ballGradientStart);
    ballGradient.addColorStop(1, theme.colors.ballGradientEnd);
    ctx.fillStyle = ballGradient;
    ctx.shadowColor = theme.colors.ballGlow;
    ctx.shadowBlur = theme.effects.ballShadowBlur;
    ctx.beginPath();
    ctx.arc(ball.x + BALL_SIZE / 2, ball.y + BALL_SIZE / 2, BALL_SIZE / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Scores
    ctx.fillStyle = theme.colors.scoreText;
    ctx.font = 'bold 72px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 10;
    ctx.fillText(score.player1.toString(), CANVAS_WIDTH / 4, 90);
    ctx.fillText(score.player2.toString(), (3 * CANVAS_WIDTH) / 4, 90);

    // Noms des joueurs
    ctx.fillStyle = theme.colors.playerText;
    ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowBlur = 5;
    ctx.fillText(player1Name, CANVAS_WIDTH / 4, 130);
    ctx.fillText(player2Name, (3 * CANVAS_WIDTH) / 4, 130);
    ctx.shadowBlur = 0;

    // Compte à rebours
    if (gameStatus === 'countdown' && countdown > 0) {
      ctx.fillStyle = theme.colors.overlayBackground;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      ctx.fillStyle = theme.colors.statusText;
      ctx.font = '700 120px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = theme.colors.paddleGlow;
      ctx.shadowBlur = 30;
      ctx.fillText(countdown.toString(), CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 40);
      ctx.shadowBlur = 0;
    }

    // Partie terminée
    if (gameStatus === 'finished') {
      ctx.fillStyle = theme.colors.overlayBackground;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      const winner = score.player1 >= MAX_SCORE ? player1Name : player2Name;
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
      ctx.fillText(`Score final: ${score.player1} - ${score.player2}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 20);
    }

    // Contrôles
    if (gameStatus === 'playing') {
      ctx.fillStyle = theme.colors.playerText;
      ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('W/Z/S - Déplacer', 12, CANVAS_HEIGHT - 12);
      ctx.textAlign = 'right';
      ctx.fillText('↑↓ - Déplacer', CANVAS_WIDTH - 12, CANVAS_HEIGHT - 12);
    }

    // Fonction helper pour rectangles arrondis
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
  }, [ball, paddle1Y, paddle2Y, score, gameStatus, countdown, player1Name, player2Name, currentTheme]);

  // Gestion du compte à rebours
  useEffect(() => {
    if (countdown > 0 && gameStatus === 'countdown') {
      const timer = setTimeout(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
      return () => clearTimeout(timer);
    } else if (countdown === 0 && gameStatus === 'countdown') {
      setGameStatus('playing');
    }
  }, [countdown, gameStatus]);

  // Event listeners pour le clavier
  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleKeyDown, handleKeyUp]);

  // Démarrer le game loop une seule fois
  useEffect(() => {
    const animate = () => {
      updatePaddles();
      updateBall();
      drawGame();
      animationRef.current = requestAnimationFrame(animate);
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [updatePaddles, updateBall, drawGame]);

  // Appeler onGameEnd quand le jeu est terminé
  useEffect(() => {
    if (gameStatus === 'finished' && onGameEnd && !gameEndedRef.current) {
      gameEndedRef.current = true;
      const winner = score.player1 >= MAX_SCORE ? 'player1' : 'player2';
      onGameEnd(winner, score, { player1: player1Name, player2: player2Name });
    }
  }, [gameStatus, score, onGameEnd, player1Name, player2Name]);

  return (
    <div className="pong-game">
      <div className="pong-info">
        <div className="player-info">
          <span className="player-indicator active">
            {player1Name} 🟢
          </span>
          <span className="game-status">
            {gameStatus === 'countdown' && 'Préparation'}
            {gameStatus === 'playing' && 'En cours'}
            {gameStatus === 'finished' && 'Terminé'}
          </span>
          <span className="player-indicator active">
            {player2Name} 🟢
          </span>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        className="pong-canvas"
        tabIndex={0}
      />

      <div className="game-controls">
        <div>
          <p><strong>{player1Name}</strong> (gauche)</p>
          <p>Utilisez <kbd>W</kbd> ou <kbd>Z</kbd> / <kbd>S</kbd></p>
        </div>
        <div>
          <p><strong>{player2Name}</strong> (droite)</p>
          <p>Utilisez <kbd>↑</kbd> / <kbd>↓</kbd></p>
        </div>
      </div>
    </div>
  );
};

export default PongGameLocal;
