// frontend_B/src/pages/Settings/Settings.tsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUser } from '../../contexts/UserContext';
import { userAPI, authAPI } from '../../services/api';
import { API_CONFIG } from '../../config';
import { DEFAULT_AVATARS, getAvatarById, DEFAULT_AVATAR_ID } from '../../utils/avatars';
import './Settings.css';

interface UserSettings {
  username: string;
  displayName: string;
  email: string;
  avatar: string;
}

const Settings: React.FC = () => {
  const navigate = useNavigate();
  const { user, loading: userLoading, updateProfile: contextUpdateProfile, loadProfile } = useUser();
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile');
  const [settings, setSettings] = useState<UserSettings>({
    username: '',
    displayName: '',
    email: '',
    avatar: DEFAULT_AVATAR_ID.toString()
  });
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // 2FA states
  const [twoFAEnabled, setTwoFAEnabled] = useState(false);
  const [showQRCode, setShowQRCode] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [twoFACode, setTwoFACode] = useState('');
  const [isLoading2FA, setIsLoading2FA] = useState(false);

  const isOAuth42 = (user as any)?.provider === '42';

  useEffect(() => {
    if (user) {
      let avatarValue = user.avatar || DEFAULT_AVATAR_ID.toString();

      // Si c'est un ancien chemin /uploads/, utiliser l'avatar par défaut
      if (avatarValue.startsWith('/uploads/')) {
        avatarValue = DEFAULT_AVATAR_ID.toString();
      }

      setSettings({
        username: user.username,
        displayName: user.displayName || '',
        email: user.email,
        avatar: avatarValue,
      });

      // Initialize 2FA state from user data
      setTwoFAEnabled(user.twoFactorEnabled || false);
    }
  }, [user]);

  // --- Effect 2: prevent OAuth 42 users from viewing security tab ---
  useEffect(() => {
    if (isOAuth42 && activeTab === 'security') {
      setActiveTab('profile');
    }
  }, [isOAuth42, activeTab]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setIsSaving(true);
    setMessage(null);

    try {
      // Utiliser la méthode du contexte pour mettre à jour le profil
      const success = await contextUpdateProfile({
        username: settings.username,
        email: settings.email,
        displayName: settings.displayName?.trim() || undefined,
        avatar: settings.avatar // Inclure l'avatar sélectionné
      });

      if (success) {
        setMessage({ type: 'success', text: 'Paramètres sauvegardés !' });
        // Rediriger vers le profil après 1.5 secondes
        setTimeout(() => {
          navigate('/profile');
        }, 1500);
      } else {
        setMessage({ type: 'error', text: 'Erreur lors de la sauvegarde' });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Erreur de sauvegarde' });
    } finally {
      setIsSaving(false);
    }
  };

  // 2FA handlers
  const handleGenerate2FA = async () => {
    setIsLoading2FA(true);
    setMessage(null);
    try {
      const response = await authAPI.generate2FA();
      setQrCodeUrl(response.data.qrCode);
      setShowQRCode(true);
      setMessage({ type: 'success', text: 'QR code généré ! Scannez-le avec votre app d\'authentification.' });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Erreur lors de la génération du 2FA' });
    } finally {
      setIsLoading2FA(false);
    }
  };

  const handleEnable2FA = async () => {
    if (!twoFACode.trim()) {
      setMessage({ type: 'error', text: 'Veuillez entrer le code de vérification' });
      return;
    }

    setIsLoading2FA(true);
    setMessage(null);
    try {
      await authAPI.enable2FA(twoFACode);
      // Update local state immediately
      setTwoFAEnabled(true);
      setShowQRCode(false);
      setTwoFACode('');
      setMessage({ type: 'success', text: '2FA activé avec succès ! Déconnectez-vous pour tester.' });

      // Try to reload profile (will fail if logged out but that's ok)
      try {
        await loadProfile();
      } catch (e) {
        // Ignore errors from loadProfile
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Code invalide' });
    } finally {
      setIsLoading2FA(false);
    }
  };
  const handleDisable2FA = async () => {
    if (!window.confirm('Êtes-vous sûr de vouloir désactiver le 2FA ?')) {
      return;
    }

    setIsLoading2FA(true);
    setMessage(null);
    try {
      await authAPI.disable2FA();
      // Update local state immediately
      setTwoFAEnabled(false);
      setShowQRCode(false);
      setQrCodeUrl('');
      setMessage({ type: 'success', text: '2FA désactivé avec succès' });

      // Try to reload profile
      try {
        await loadProfile();
      } catch (e) {
        // Ignore errors
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Erreur lors de la désactivation' });
    } finally {
      setIsLoading2FA(false);
    }
  };
  if (userLoading || !user) {
    return (
      <div className="settings-loading">
        <div className="loading-icon">⏳</div>
        <p>Chargement des paramètres...</p>
      </div>
    );
  }

  return (
    <div className="settings-page">
      <div className="page-header">
        <div className="container">
          <h1 className="page-title">⚙️ Paramètres</h1>
          <p className="page-subtitle">Gérez votre compte</p>
        </div>
      </div>

      <div className="container">
        {message && (
          <div className={`settings-message settings-message-${message.type}`}>
            {message.text}
          </div>
        )}

        <div className="settings-layout">
            <div className="card settings-nav">
                {(isOAuth42 ? ['profile'] : ['profile', 'security']).map((tab) => (
                <button
                    key={tab}
                    onClick={() => setActiveTab(tab as any)}
                    className={`settings-nav-item ${activeTab === tab ? 'active' : ''}`}
                    >
                    {tab === 'profile' && '👤 Profil'}
                    {tab === 'security' && '🔒 Sécurité'}
                </button>
                    ))}
            </div>


          <form onSubmit={handleSave} className="settings-content">

            {activeTab === 'profile' && (
              <div className="card">
                <h2 className="settings-section-title">👤 Profil</h2>

                <div className="form-group">
                  <label className="form-label">Choisissez votre avatar</label>
                  <p className="form-hint">Sélectionnez un avatar parmi les options disponibles</p>
                  <div className="avatar-grid">
                    {DEFAULT_AVATARS.map(avatar => {
                      const isSelected = settings.avatar === avatar.id.toString();
                      return (
                        <button
                          key={avatar.id}
                          type="button"
                          onClick={() => setSettings(prev => ({ ...prev, avatar: avatar.id.toString() }))}
                          className={`avatar-option ${isSelected ? 'active' : ''}`}
                          style={{
                            backgroundColor: isSelected ? avatar.color : 'transparent',
                            border: isSelected ? `3px solid ${avatar.color}` : '2px solid #e0e0e0'
                          }}
                          title={avatar.name}
                        >
                          <span style={{ fontSize: '2rem' }}>{avatar.emoji}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Nom d'utilisateur</label>
                  <input
                    className="input"
                    value={settings.username}
                    onChange={(e) => setSettings(prev => ({ ...prev, username: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Nom d'affichage</label>
                  <input
                    className="input"
                    value={settings.displayName}
                    onChange={(e) => setSettings(prev => ({ ...prev, displayName: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input
                    className="input"
                    type="email"
                    value={settings.email}
                    onChange={(e) => setSettings(prev => ({ ...prev, email: e.target.value }))}
                  />
                </div>
              </div>
            )}

            {activeTab === 'security' && (
              <div className="card">
                <h2 className="settings-section-title">🔒 Sécurité</h2>

                <div className={`settings-2fa-box ${twoFAEnabled ? 'enabled' : 'disabled'}`}>
                  <div className="settings-2fa-header">
                    <div className="settings-2fa-icon">{twoFAEnabled ? '✅' : '🔐'}</div>
                    <div>
                      <h3 className="settings-2fa-title">
                        Authentification à deux facteurs (2FA)
                      </h3>
                      <p className="settings-2fa-description">
                        {twoFAEnabled
                          ? 'Votre compte est protégé par 2FA'
                          : 'Ajoutez une couche de sécurité supplémentaire'}
                      </p>
                    </div>
                  </div>

                  {!twoFAEnabled && !showQRCode && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleGenerate2FA}
                      disabled={isLoading2FA}
                    >
                      {isLoading2FA ? '⏳ Génération...' : '🔐 Activer le 2FA'}
                    </button>
                  )}

                  {showQRCode && !twoFAEnabled && (
                    <div className="settings-2fa-setup">
                      <div className="settings-2fa-qr">
                        <img src={qrCodeUrl} alt="QR Code 2FA" />
                      </div>
                      <p className="settings-2fa-qr-text">
                        Scannez ce QR code avec votre application d'authentification
                        (Google Authenticator, Authy, etc.)
                      </p>
                      <div className="form-group">
                        <label className="form-label">Code de vérification</label>
                        <input
                          type="text"
                          className="input input-2fa"
                          placeholder="Entrez le code à 6 chiffres"
                          value={twoFACode}
                          onChange={(e) => setTwoFACode(e.target.value)}
                          maxLength={6}
                        />
                      </div>
                      <div className="login-2fa-actions">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => {
                            setShowQRCode(false);
                            setQrCodeUrl('');
                            setTwoFACode('');
                          }}
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={handleEnable2FA}
                          disabled={isLoading2FA || twoFACode.length !== 6}
                        >
                          {isLoading2FA ? '⏳ Vérification...' : '✅ Activer'}
                        </button>
                      </div>
                    </div>
                  )}

                  {twoFAEnabled && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={handleDisable2FA}
                      disabled={isLoading2FA}
                    >
                      {isLoading2FA ? '⏳ Désactivation...' : '🔓 Désactiver le 2FA'}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="settings-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/profile')}
              >
                🔄 Annuler
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isSaving}
              >
                {isSaving ? '⏳ Sauvegarde...' : '💾 Sauvegarder'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Settings;