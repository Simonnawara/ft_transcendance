// frontend_B/src/pages/PlayVsAI/PlayVsAI.tsx
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { gameAPI } from '../../services/api';
import { useUser } from '../../contexts/UserContext';
import './PlayVsAI.css';

type AIDifficulty = 'easy' | 'expert';

interface DifficultyInfo {
  id: AIDifficulty;
  name: string;
  description: string;
  icon: string;
  color: string;
}

const DIFFICULTIES: DifficultyInfo[] = [
  {
    id: 'easy',
    name: 'Facile',
    description: 'Parfait pour débuter. L\'IA est lente et fait beaucoup d\'erreurs.',
    icon: '😊',
    color: '#4CAF50',
  },
  {
    id: 'expert',
    name: 'Impossible',
    description: 'Extrêmement difficile ! L\'IA est quasi-parfaite. Bonne chance !',
    icon: '💀',
    color: '#9C27B0',
  },
];

const PlayVsAI: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useUser();
  const [selectedDifficulty, setSelectedDifficulty] = useState<AIDifficulty>('easy');
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleStartGame = async () => {
    if (!user) {
      setError('Vous devez être connecté pour jouer');
      return;
    }

    setIsCreating(true);
    setError(null);

    try {
      const response = await gameAPI.createAIMatch(selectedDifficulty);
      const { gameId } = response.data;

      console.log(`AI match created: ${gameId} - difficulty: ${selectedDifficulty}`);

      // Rediriger vers la page de jeu
      navigate(`/game/${gameId}`);
    } catch (err: any) {
      console.error('Error creating AI match:', err);
      setError(err.response?.data?.message || 'Erreur lors de la création de la partie');
      setIsCreating(false);
    }
  };

  const selectedDifficultyInfo = DIFFICULTIES.find(d => d.id === selectedDifficulty);

  return (
    <div className="play-vs-ai-container">
      <div className="play-vs-ai-content">
        <div className="play-vs-ai-header">
          <button className="btn-back" onClick={() => navigate('/')}>
            ← Retour
          </button>
          <h1 className="play-vs-ai-title">
            🤖 Jouer contre l'IA
          </h1>
          <p className="play-vs-ai-subtitle">
            Entraînez-vous contre l'ordinateur et perfectionnez vos compétences
          </p>
        </div>

        <div className="difficulty-section">
          <h2 className="section-title">Choisissez votre niveau de difficulté</h2>

          <div className="difficulty-grid">
            {DIFFICULTIES.map((diff) => (
              <button
                key={diff.id}
                className={`difficulty-card ${selectedDifficulty === diff.id ? 'selected' : ''}`}
                onClick={() => setSelectedDifficulty(diff.id)}
                style={{
                  borderColor: selectedDifficulty === diff.id ? diff.color : 'transparent',
                }}
              >
                <div className="difficulty-icon" style={{ fontSize: '3rem' }}>
                  {diff.icon}
                </div>
                <div className="difficulty-name" style={{ color: diff.color }}>
                  {diff.name}
                </div>
                <div className="difficulty-description">
                  {diff.description}
                </div>
              </button>
            ))}
          </div>

          {selectedDifficultyInfo && (
            <div className="selected-difficulty-info">
              <div className="info-badge" style={{ borderColor: selectedDifficultyInfo.color }}>
                <span className="info-icon">{selectedDifficultyInfo.icon}</span>
                <span className="info-text">
                  Niveau sélectionné : <strong>{selectedDifficultyInfo.name}</strong>
                </span>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="error-message">
            ⚠️ {error}
          </div>
        )}

        <div className="play-vs-ai-actions">
          <button
            className="btn-start-game"
            onClick={handleStartGame}
            disabled={isCreating}
            style={{
              backgroundColor: selectedDifficultyInfo?.color,
            }}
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
            <h3>💡 Conseils</h3>
            <ul>
              <li>Commencez par le niveau <strong>Facile</strong> pour vous familiariser avec le jeu</li>
              <li>L'IA prédit vos mouvements, essayez d'être imprévisible !</li>
              <li>Le premier à 5 points gagne la partie</li>
              <li>Utilisez les touches <kbd>↑</kbd> et <kbd>↓</kbd> pour contrôler votre raquette</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlayVsAI;
