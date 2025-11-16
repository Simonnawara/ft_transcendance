// frontend_B/src/pages/Login/Login.tsx - CORRIGÉ AVEC CONTEXTE UTILISATEUR
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUser } from '../../contexts/UserContext';
import { authAPI } from '../../services/api';
import './Login.css';

const Login: React.FC = () => {
  const navigate = useNavigate();
  const { user, login: contextLogin, register: contextRegister, isLoggedIn, loading: userLoading, error: userError, logout, setUserFromSession } = useUser();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isRegisterMode, setIsRegisterMode] = useState(false);

  // 2FA states
  const [show2FAPrompt, setShow2FAPrompt] = useState(false);
  const [twoFAToken, setTwoFAToken] = useState('');
  const [twoFACode, setTwoFACode] = useState('');

  // Rediriger si déjà connecté (avec délai pour permettre de voir la page)
useEffect(() => {
  if (!userLoading && isLoggedIn && user) {
    const timer = setTimeout(() => navigate('/'), 2000);
    return () => clearTimeout(timer);
  }
}, [userLoading, isLoggedIn, user, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      // Call API directly to check for 2FA
      const response = await authAPI.login(email, password);

      // Check if 2FA is required
      if (response.data.status === '2FA_REQUIRED') {
        setTwoFAToken(response.data.twofa_token);
        setShow2FAPrompt(true);
        setIsLoading(false);
        return;
      }

      // Normal login - already logged in from authAPI.login above
      // Just load the user session
      const meResponse = await authAPI.me();
      if (meResponse.status === 200 && meResponse.data) {
        await setUserFromSession(meResponse.data);
        navigate('/');
      } else {
        setError('Erreur lors du chargement de la session');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Email ou mot de passe incorrect');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const success = await contextRegister(username, email, password);

      if (success) {
        navigate('/');
      } else {
        const errorMsg = userError || 'Erreur d\'inscription';
        setError(errorMsg);
      }
    } catch (err: any) {
      console.error('Exception dans handleRegister:', err);
      setError('Erreur d\'inscription: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };


  const handleOAuth42 = () => {
    // Use empty string for relative URL (via NGINX) - HTTPS only
    const API_BASE = import.meta.env.VITE_API_URL || '';
    const returnTo = `${window.location.origin}/auth/complete`;
    const url = `${API_BASE}/auth/42?return_to=${encodeURIComponent(returnTo)}`;
    window.location.assign(url);
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFACode.trim() || twoFACode.length !== 6) {
      setError('Veuillez entrer un code à 6 chiffres');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const response = await authAPI.verify2FALogin(twoFAToken, twoFACode);
      if (response.data && response.data.success) {
        // Cookie is set by backend, now load user session
        const meResponse = await authAPI.me();
        if (meResponse.status === 200 && meResponse.data) {
          await setUserFromSession(meResponse.data);
          navigate('/');
        }
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Code 2FA invalide');
      setTwoFACode('');
    } finally {
      setIsLoading(false);
    }
  };

  // Si déjà connecté, afficher un message différent
  if (isLoggedIn && user) {
    return (
      <div className="login-page">
        <div className="page-header">
          <div className="container">
            <h1 className="page-title">✅ Déjà connecté</h1>
            <p className="page-subtitle">Vous êtes déjà connecté en tant que {user.username}</p>
          </div>
        </div>

        <div className="container">
          <div className="login-container">
            <div className="card">
              <div className="already-logged-message">
                <div className="success-icon">👋</div>
                <h2>Bonjour {user.displayName || user.username} !</h2>
                <p>Vous êtes déjà connecté à votre compte.</p>
                <p>Vous serez redirigé vers l'accueil dans quelques secondes...</p>

                <div className="form-actions">
                  <button
                    onClick={() => navigate('/')}
                    className="btn btn-primary"
                  >
                    🏠 Aller à l'accueil
                  </button>
                  <button
                    onClick={() => logout()}
                    className="btn btn-secondary"
                  >
                    🚪 Se déconnecter
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="login-page">
      <div className="page-header">
        <div className="container">
          <h1 className="page-title">🔐 Connexion</h1>
          <p className="page-subtitle">Connectez-vous à Transcendence</p>
        </div>
      </div>

      <div className="container">
        <div className="login-container">
          <div className="login-box">

              <div className="card">
                {/* 2FA Prompt */}
                {show2FAPrompt ? (
                  <>
                    <h2 className="login-title">🔐 Authentification à deux facteurs</h2>
                    <p className="login-2fa-subtitle">
                      Entrez le code à 6 chiffres de votre application d'authentification
                    </p>

                    {error && (
                      <div className="login-error">
                        {error}
                      </div>
                    )}

                    <form onSubmit={handleVerify2FA} className="login-form">
                      <div className="form-group">
                        <label htmlFor="2fa-code" className="form-label">Code de vérification</label>
                        <input
                          id="2fa-code"
                          type="text"
                          className="input input-2fa"
                          value={twoFACode}
                          onChange={(e) => setTwoFACode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          maxLength={6}
                          autoFocus
                          required
                        />
                      </div>

                      <div className="login-2fa-actions">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => {
                            setShow2FAPrompt(false);
                            setTwoFAToken('');
                            setTwoFACode('');
                            setError('');
                          }}
                        >
                          Annuler
                        </button>
                        <button
                          type="submit"
                          className="btn btn-primary"
                          disabled={isLoading || twoFACode.length !== 6}
                        >
                          {isLoading ? '⏳ Vérification...' : '✅ Vérifier'}
                        </button>
                      </div>
                    </form>
                  </>
                ) : (
                  <>
                    <h2 className="login-title">
                      {isRegisterMode ? 'S\'inscrire' : 'Se connecter'}
                    </h2>

                    {(error || userError) && (
                      <div className="login-error">
                        {error || userError}
                      </div>
                    )}

                    <div className="login-oauth">
                      <button
                        type="button"
                        onClick={handleOAuth42}
                        disabled={isLoading}
                        className="oauth-button oauth-42"
                      >
                        <span className="oauth-icon">🚀</span>
                        Se connecter avec 42
                      </button>
                    </div>

                    <div className="login-divider">
                      <span>ou</span>
                    </div>

                    <form onSubmit={isRegisterMode ? handleRegister : handleLogin} className="login-form">
                  {isRegisterMode && (
                    <div className="form-group">
                      <label htmlFor="username" className="form-label">Nom d'utilisateur</label>
                      <input
                        id="username"
                        type="text"
                        className="input"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        required
                        placeholder="votre_nom"
                      />
                    </div>
                  )}

                  <div className="form-group">
                    <label htmlFor="email" className="form-label">Email</label>
                    <input
                      id="email"
                      type="email"
                      className="input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      placeholder="votre@email.com"
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="password" className="form-label">Mot de passe</label>
                    <input
                      id="password"
                      type="password"
                      className="input"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      placeholder="••••••••"
                    />
                  </div>

                  <button
                    type="submit"
                    className="btn btn-primary btn-full"
                    disabled={isLoading || userLoading}
                  >
                    {isLoading || userLoading
                      ? '⏳ Chargement...'
                      : isRegisterMode
                        ? '📝 S\'inscrire'
                        : '🔐 Se connecter'
                    }
                  </button>
                </form>

                    <div className="login-footer">
                      <button
                        type="button"
                        className="login-link"
                        onClick={() => {
                          setIsRegisterMode(!isRegisterMode);
                          setError('');
                          setEmail('');
                          setPassword('');
                          setUsername('');
                        }}
                      >
                        {isRegisterMode
                          ? 'Déjà un compte ? Se connecter'
                          : 'Pas de compte ? S\'inscrire'
                        }
                      </button>
                    </div>
                  </>
                )}
              </div>

          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;