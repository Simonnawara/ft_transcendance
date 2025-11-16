// frontend_B/src/pages/Home/Home.tsx
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useUser } from '../../contexts/UserContext';
import './Home.css';

const Home: React.FC = () => {
  const { isLoggedIn } = useUser();
  const navigate = useNavigate();

  return (
    <div className="home-page">
      <div className="home-hero">
        {/* Animation Pong en arrière-plan */}
        <div className="pong-animation">
          <div className="pong-ball"></div>
          <div className="pong-paddle pong-paddle-left"></div>
          <div className="pong-paddle pong-paddle-right"></div>
          <div className="pong-net"></div>
        </div>

        <div className="container home-hero-content">
          <h1 className="home-hero-title">🏓 Transcendence</h1>
          <p className="home-hero-subtitle">
            Le meilleur jeu de Pong en ligne
          </p>
          <div className="home-hero-actions">
            <Link to="/play-vs-ai" className="btn btn-primary btn-large">
              🤖 Jouer contre l'IA
            </Link>
            <Link to="/local-game" className="btn btn-primary btn-large">
              🎮 Jeu local (même ordi)
            </Link>
            <Link to="/tournaments" className="btn btn-secondary btn-large">
              🏆 Voir les tournois
            </Link>
          </div>

        </div>
      </div>

      <div className="container">
        <div className="home-features">
          <h2 className="home-section-title">✨ Fonctionnalités</h2>
          <div className="grid grid-3">
            <div className="card home-feature-card">
              <div className="home-feature-icon">🎯</div>
              <h3>Matchmaking</h3>
              <p className="home-feature-description">
                Système automatique d'appariement pour trouver rapidement un adversaire
              </p>
            </div>

            <div className="card home-feature-card">
              <div className="home-feature-icon">🎮</div>
              <h3>Jeu en temps réel</h3>
              <p className="home-feature-description">
                Affrontez vos amis dans des parties de Pong multijoueur en temps réel
              </p>
            </div>

            <div className="card home-feature-card">
              <div className="home-feature-icon">🏆</div>
              <h3>Tournois</h3>
              <p className="home-feature-description">
                Créez et participez à des tournois avec système de brackets
              </p>
            </div>

            <div className="card home-feature-card">
              <div className="home-feature-icon">📊</div>
              <h3>Classement</h3>
              <p className="home-feature-description">
                Suivez vos stats et grimpez dans le classement mondial
              </p>
            </div>

            <div className="card home-feature-card">
              <div className="home-feature-icon">🔐</div>
              <h3>OAuth & 2FA</h3>
              <p className="home-feature-description">
                Connexion sécurisée avec 42, Google, GitHub et authentification 2FA
              </p>
            </div>

            <div className="card home-feature-card">
              <div className="home-feature-icon">👥</div>
              <h3>Social</h3>
              <p className="home-feature-description">
                Ajoutez des amis, chattez et suivez leurs performances
              </p>
            </div>
          </div>
        </div>

      </div>

      <div className="home-cta">
        <div className="container">
          <h2 className="home-cta-title">Prêt à jouer ? 🎮</h2>
          <p className="home-cta-subtitle">
            Rejoignez des milliers de joueurs et montrez vos compétences
          </p>
          <div className="home-cta-actions">
            <Link to={isLoggedIn ? "/matchmaking" : "/login"} className="btn btn-primary btn-large">
              🚀 {isLoggedIn ? "Jouer maintenant" : "S'inscrire gratuitement"}
            </Link>
            <Link to="/leaderboard" className="btn btn-secondary btn-large">
              📊 Voir le classement
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Home;