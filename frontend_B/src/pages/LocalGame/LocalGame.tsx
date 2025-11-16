import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PongGameLocal from '../../components/PongGame/PongGameLocal';
import './LocalGame.css';

const LocalGame: React.FC = () => {
  const navigate = useNavigate();
  const [gameStarted, setGameStarted] = useState(false);
  const [player1Name, setPlayer1Name] = useState('');
  const [player2Name, setPlayer2Name] = useState('');
  const [gameEnded, setGameEnded] = useState(false);
  const [winner, setWinner] = useState<'player1' | 'player2' | null>(null);
  const [finalScore, setFinalScore] = useState({ player1: 0, player2: 0 });

  const handleStartGame = (e: React.FormEvent) => {
    e.preventDefault();
    if (player1Name.trim() && player2Name.trim()) {
      setGameStarted(true);
      setGameEnded(false);
    }
  };

  const handleGameEnd = (winnerRole: 'player1' | 'player2', score: any, playerNames: any) => {
    setWinner(winnerRole);
    setFinalScore(score);
    setGameEnded(true);
  };

  const handleNewGame = () => {
    setGameStarted(false);
    setGameEnded(false);
    setWinner(null);
    setFinalScore({ player1: 0, player2: 0 });
  };

  const handleBackHome = () => {
    navigate('/');
  };

  if (!gameStarted) {
    return (
      <div className="local-game-page">
        <div className="local-game-header">
          <Link to="/" className="btn btn-secondary">
            ← Retour
          </Link>
          <h1>🎮 Jeu Local - Même Ordinateur</h1>
        </div>

        <div className="local-game-setup">
          <div className="card">
            <h2>Configuration de la partie</h2>
            <p className="setup-description">
              Jouez à deux sur le même ordinateur ! Un joueur utilise les touches W/Z/S, l'autre utilise les flèches.
            </p>

            <form onSubmit={handleStartGame} className="setup-form">
              <div className="form-group">
                <label htmlFor="player1">
                  <span className="player-icon">🎮</span>
                  Joueur 1 (Gauche - Touches W/Z/S)
                </label>
                <input
                  type="text"
                  id="player1"
                  value={player1Name}
                  onChange={(e) => setPlayer1Name(e.target.value)}
                  placeholder="Entrez le nom du joueur 1"
                  maxLength={20}
                  required
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label htmlFor="player2">
                  <span className="player-icon">🕹️</span>
                  Joueur 2 (Droite - Flèches ↑↓)
                </label>
                <input
                  type="text"
                  id="player2"
                  value={player2Name}
                  onChange={(e) => setPlayer2Name(e.target.value)}
                  placeholder="Entrez le nom du joueur 2"
                  maxLength={20}
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-large"
                disabled={!player1Name.trim() || !player2Name.trim()}
              >
                🚀 Commencer la partie
              </button>
            </form>

            <div className="controls-info">
              <h3>Contrôles :</h3>
              <div className="controls-grid">
                <div className="control-item">
                  <strong>Joueur 1 (Gauche)</strong>
                  <div className="keys">
                    <kbd>W</kbd> ou <kbd>Z</kbd> - Monter
                  </div>
                  <div className="keys">
                    <kbd>S</kbd> - Descendre
                  </div>
                </div>
                <div className="control-item">
                  <strong>Joueur 2 (Droite)</strong>
                  <div className="keys">
                    <kbd>↑</kbd> - Monter
                  </div>
                  <div className="keys">
                    <kbd>↓</kbd> - Descendre
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="local-game-page local-game-playing">
      <div className="local-game-header-compact">
        <button onClick={handleBackHome} className="btn btn-secondary btn-small">
          ← Quitter
        </button>
        <h2>🎮 Jeu Local</h2>
      </div>

      <div className="local-game-container">
        <PongGameLocal
          player1Name={player1Name}
          player2Name={player2Name}
          onGameEnd={handleGameEnd}
        />
      </div>

      {gameEnded && (
        <div className="game-end-modal">
          <div className="game-end-content">
            <h2>🏆 Partie terminée !</h2>
            <div className="game-end-winner">
              {winner === 'player1' ? player1Name : player2Name} a gagné !
            </div>
            <div className="game-end-score">
              <span>{player1Name}: {finalScore.player1}</span>
              <span className="score-separator">-</span>
              <span>{player2Name}: {finalScore.player2}</span>
            </div>
            <div className="game-end-actions">
              <button onClick={handleNewGame} className="btn btn-primary">
                🔄 Nouvelle partie
              </button>
              <button onClick={handleBackHome} className="btn btn-secondary">
                🏠 Retour à l'accueil
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LocalGame;
