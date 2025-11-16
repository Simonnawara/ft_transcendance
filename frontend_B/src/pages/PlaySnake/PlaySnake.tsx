// frontend_B/src/pages/PlaySnake/PlaySnake.tsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { gameAPI } from '../../services/api';
import { useUser } from '../../contexts/UserContext';
import SnakeThemeSelector from '../../components/SnakeThemeSelector/SnakeThemeSelector';
import SnakeCustomizer from '../../components/SnakeCustomizer/SnakeCustomizer';
import { DEFAULT_SNAKE_THEME, SNAKE_THEME_STORAGE_KEY } from '../../config/snakeThemes';
import { SnakeThemeId } from '../../types/gameThemes';
import { SnakeCustomSettings, DEFAULT_SETTINGS, STORAGE_KEY } from '../../components/SnakeCustomizer/SnakeCustomizer';
import './PlaySnake.css';

const PlaySnake: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useUser();
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<any>(null);
  const [selectedTheme, setSelectedTheme] = useState<SnakeThemeId>(() => {
    const savedTheme = localStorage.getItem(SNAKE_THEME_STORAGE_KEY);
    return (savedTheme as SnakeThemeId) || DEFAULT_SNAKE_THEME;
  });

  const [customSettings, setCustomSettings] = useState<SnakeCustomSettings>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
  });

  const handleThemeChange = (themeId: SnakeThemeId) => {
    setSelectedTheme(themeId);
  };

  const handleSettingsChange = (settings: SnakeCustomSettings) => {
    setCustomSettings(settings);
  };

  useEffect(() => {
    // Load user's Snake stats
    const loadStats = async () => {
      try {
        const response = await gameAPI.getSnakeStats();
        setStats(response.data);
      } catch (err) {
        console.error('Error loading Snake stats:', err);
      }
    };

    if (user) {
      loadStats();
    }
  }, [user]);

  const handleStartGame = async () => {
    if (!user) {
      setError('Vous devez être connecté pour jouer');
      return;
    }

    setIsCreating(true);
    setError(null);

    try {
      const response = await gameAPI.createSnakeMatch();
      const { gameId } = response.data;

      console.log(`Snake match created: ${gameId}`);

      // Redirect to Snake game page
      navigate(`/snake/${gameId}`);
    } catch (err: any) {
      console.error('Error creating Snake match:', err);
      setError(err.response?.data?.message || 'Erreur lors de la création de la partie');
      setIsCreating(false);
    }
  };

  return (
    <div className="play-snake-container">
      <div className="play-snake-content">
        <div className="play-snake-header">
          <button className="btn-back" onClick={() => navigate('/')}>
            ← Retour
          </button>
          <h1 className="play-snake-title">
            🐍 Jouer à Snake
          </h1>
          <p className="play-snake-subtitle">
            Classique intemporel ! Mangez des pommes et grandissez sans vous mordre la queue
          </p>
        </div>

        <div className="stats-section">
          <h2 className="section-title">Vos statistiques</h2>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon">🏆</div>
              <div className="stat-value">{stats?.highScore ?? 0}</div>
              <div className="stat-label">Meilleur score</div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">🎮</div>
              <div className="stat-value">{stats?.gamesPlayed ?? 0}</div>
              <div className="stat-label">Parties jouées</div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">⭐</div>
              <div className="stat-value">{stats?.averageScore ?? 0}</div>
              <div className="stat-label">Score moyen</div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">🎯</div>
              <div className="stat-value">{stats?.totalScore ?? 0}</div>
              <div className="stat-label">Score total</div>
            </div>
          </div>
        </div>

        <SnakeThemeSelector
          currentTheme={selectedTheme}
          onThemeChange={handleThemeChange}
        />

        <SnakeCustomizer
          settings={customSettings}
          onSettingsChange={handleSettingsChange}
        />

        {error && (
          <div className="error-message">
            ⚠️ {error}
          </div>
        )}

        <div className="play-snake-actions">
          <button
            className="btn-start-game"
            onClick={handleStartGame}
            disabled={isCreating}
          >
            {isCreating ? (
              <>
                <span className="spinner"></span>
                Création de la partie...
              </>
            ) : (
              <>
                🎮 Commencer la partie
              </>
            )}
          </button>

          <div className="tips-section">
            <h3>💡 Comment jouer</h3>
            <ul>
              <li>Utilisez les <strong>flèches directionnelles</strong> ou <strong>WASD</strong> pour diriger le serpent</li>
              <li>Mangez les pommes <span style={{ color: '#F44336' }}>🍎</span> pour grandir et gagner des points</li>
              <li>Le serpent accélère au fur et à mesure que vous mangez</li>
              <li>Évitez de percuter les murs ou votre propre queue !</li>
              <li>Chaque pomme vaut <strong>10 points</strong></li>
              <li>Appuyez sur <kbd>Espace</kbd> pour mettre en pause</li>
            </ul>
          </div>

          <div className="game-preview">
            <div className="preview-grid">
              <div className="preview-snake-head">🟢</div>
              <div className="preview-snake-body">🟢</div>
              <div className="preview-snake-body">🟢</div>
              <div className="preview-food">🍎</div>
            </div>
            <p className="preview-text">Prêt à battre votre record ?</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlaySnake;
