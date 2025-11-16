import React, { useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import SnakeGame from '../../components/SnakeGame/SnakeGame';
import { DEFAULT_SNAKE_THEME, SNAKE_THEME_STORAGE_KEY } from '../../config/snakeThemes';
import { SnakeThemeId } from '../../types/gameThemes';
import { SnakeCustomSettings, DEFAULT_SETTINGS, STORAGE_KEY } from '../../components/SnakeCustomizer/SnakeCustomizer';
import './SnakeGamePage.css';

const SnakeGamePage: React.FC = () => {
  const { gameId } = useParams<{ gameId: string }>();
  const navigate = useNavigate();
  const [gameEnded, setGameEnded] = useState(false);
  const [finalScore, setFinalScore] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [selectedTheme, setSelectedTheme] = useState<SnakeThemeId>(() => {
    const savedTheme = localStorage.getItem(SNAKE_THEME_STORAGE_KEY);
    return (savedTheme as SnakeThemeId) || DEFAULT_SNAKE_THEME;
  });

  const [customSettings] = useState<SnakeCustomSettings>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
  });

  const handleThemeChange = useCallback((themeId: SnakeThemeId) => {
    setSelectedTheme(themeId);
  }, []);

  if (!gameId) {
    return (
      <div className="snake-game-page-error">
        <h2>Game ID missing</h2>
        <button onClick={() => navigate('/play-snake')}>Return to Snake Menu</button>
      </div>
    );
  }

  const handleGameEnd = useCallback((score: number, gameDuration: number) => {
    setFinalScore(score);
    setDuration(gameDuration);
    setGameEnded(true);
  }, []);

  const handlePlayAgain = () => {
    navigate('/play-snake');
  };

  const handleBackToMenu = () => {
    navigate('/');
  };

  return (
    <div className="snake-game-page">
      <SnakeGame
        gameId={gameId}
        theme={selectedTheme}
        customSettings={customSettings}
        onThemeChange={handleThemeChange}
        onGameEnd={handleGameEnd}
      />

      {gameEnded && (
        <div className="game-end-actions">
          <h2>Game Over!</h2>
          <div className="final-stats">
            <p>Final Score: <strong>{finalScore}</strong></p>
            <p>Duration: <strong>{duration}s</strong></p>
          </div>
          <div className="action-buttons">
            <button className="btn-play-again" onClick={handlePlayAgain}>
              🎮 Play Again
            </button>
            <button className="btn-back-menu" onClick={handleBackToMenu}>
              🏠 Back to Menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SnakeGamePage;
