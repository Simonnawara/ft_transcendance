import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { authAPI } from '../../services/api';
import { useUser } from '../../contexts/UserContext';
import './Login.css';

const AuthComplete: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { setUserFromSession } = useUser();

  const [show2FAPrompt, setShow2FAPrompt] = useState(false);
  const [twoFAToken, setTwoFAToken] = useState('');
  const [twoFACode, setTwoFACode] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        // Check if we have a 2FA token in URL params (passed by backend redirect)
        const params = new URLSearchParams(location.search);
        const twofaTokenFromUrl = params.get('twofa_token');

        if (twofaTokenFromUrl) {
          // Backend is requesting 2FA
          setTwoFAToken(twofaTokenFromUrl);
          setShow2FAPrompt(true);
          return;
        }

        // Normal flow - check if user is authenticated
        const res = await authAPI.me();
        if (res.status === 200 && res.data) {
          await setUserFromSession(res.data);
          navigate('/');
        } else {
          navigate('/login');
        }
      } catch (err) {
        navigate('/login');
      }
    })();
  }, [navigate, setUserFromSession, location]);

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
      if (response.data && response.data.access_token) {
        // Recheck user session
        const res = await authAPI.me();
        if (res.status === 200 && res.data) {
          await setUserFromSession(res.data);
        }
        navigate('/');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Code 2FA invalide');
      setTwoFACode('');
    } finally {
      setIsLoading(false);
    }
  };

  if (show2FAPrompt) {
    return (
      <div className="login-page">
        <div className="page-header">
          <div className="container">
            <h1 className="page-title">🔐 Authentification requise</h1>
            <p className="page-subtitle">Vérification en deux étapes</p>
          </div>
        </div>

        <div className="container">
          <div className="login-container">
            <div className="login-box">
              <div className="card">
                <h2 className="login-title">Authentification à deux facteurs</h2>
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
                      onClick={() => navigate('/login')}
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
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <div style={{display:'grid',placeItems:'center',minHeight:'60vh'}}>🔐 Finalisation…</div>;
};

export default AuthComplete;
