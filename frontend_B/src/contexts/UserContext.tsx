import React, { createContext, useContext, useState, ReactNode, useCallback, useEffect } from 'react';
import { userAPI, authAPI } from '../services/api';
import { User, UpdateUserDto, UserStats, DashboardData } from '../types';
import { normalizeUserData, isValidUserData } from '../utils/userUtils';
import { storageService } from '../utils/storage';
import { socketService } from '../services/socket';

interface UserContextType {
  user: User | null;
  stats: UserStats | null;
  isLoggedIn: boolean;
  loading: boolean;
  error: string | null;

  // Actions authentification
  login: (email: string, password: string) => Promise<boolean>;
  register: (username: string, email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;

  // Actions profil
  updateProfile: (data: UpdateUserDto) => Promise<boolean>;
  loadProfile: () => Promise<void>;
  loadStats: () => Promise<void>;
  loadDashboard: () => Promise<void>;
  setUserFromSession: (raw: any) => void;

  // Actions statut
  setOnlineStatus: (isOnline: boolean) => Promise<void>;

  // Actions avatar
  uploadAvatar: (file: File) => Promise<boolean>;
  removeAvatar: () => Promise<boolean>;
}

const UserContext = createContext<UserContextType | null>(null);

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error('useUser must be used within UserProvider');
  }
  return context;
};

interface UserProviderProps {
  children: ReactNode;
}

export const UserProvider: React.FC<UserProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const setUserFromSession = useCallback(async (raw: any) => {
    const mapped = { id: raw.sub ?? raw.id, username: raw.username, email: raw.email };
    setUser(prev => ({ ...(prev ?? {}), ...(raw as any) } as any));
    setIsLoggedIn(true);
    setError(null);

    // Load complete profile immediately after setting session
    try {
      const response = await userAPI.getMyProfile();
      const userData = response.data;
      if (isValidUserData(userData)) {
        const completeUser = normalizeUserData(userData);
        setUser({ ...(userData as any), ...completeUser } as any);
      }
    } catch (err) {
      // Silently fail - the partial user data is better than nothing
    }
  }, []);

  const firstVisitRef = React.useRef(!sessionStorage.getItem('auth_boot_done'));
  const logout = useCallback(async (): Promise<void> => {
    try { await authAPI.logout(); } catch {}
    try {
      storageService.removeToken();
      setUser(null);
      setStats(null);
      setIsLoggedIn(false);
      setError(null);
    } catch {}
  }, []);
  const loadProfile = useCallback(async (): Promise<void> => {
    try {
      setLoading(true);
      const response = await userAPI.getMyProfile();
      const userData = response.data;

      if (!isValidUserData(userData)) {
        throw new Error('Données utilisateur invalides reçues du serveur');
      }

      const completeUser = normalizeUserData(userData);
      setUser({ ...(userData as any), ...completeUser } as any);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors du chargement du profil');
      await logout();
    } finally {
      setLoading(false);
    }
  }, [logout]);

  const loadStats = useCallback(async (): Promise<void> => {
    try {
      const response = await userAPI.getMyStats();
      setStats(response.data);
    } catch (err) {
      setError('Erreur lors du chargement des statistiques');
    }
  }, []);

  const loadDashboard = useCallback(async (): Promise<void> => {
    try {
      setLoading(true);
      const response = await userAPI.getDashboard();
      const dashboardData: DashboardData = response.data;

      setUser(dashboardData.user);
      setStats(dashboardData.stats);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors du chargement du dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<boolean> => {
    try {
      setLoading(true);
      setError(null);

      const response = await authAPI.login(email, password);
      const { user: userData, access_token } = response.data;

      if (!isValidUserData(userData)) {
        throw new Error('Données utilisateur invalides reçues du serveur');
      }

      const completeUser = normalizeUserData(userData);

      try {
        const res = await authAPI.me();
        if (res.status === 200) await setUserFromSession(res.data);
      } catch {}

      setUser({ ...(userData as any), ...completeUser } as any);
      setIsLoggedIn(true);

      try {
        const statsResponse = await userAPI.getMyStats();
        setStats(statsResponse.data);
      } catch (statsErr) {}

      return true;
    } catch (err: any) {
      const message = err.response?.data?.message || 'Erreur de connexion';
      setError(message);
      return false;
    } finally {
      setLoading(false);
    }
  }, [setUserFromSession]);

  const register = useCallback(async (username: string, email: string, password: string): Promise<boolean> => {
    try {
      setLoading(true);
      setError(null);

      const response = await authAPI.register(username, email, password);
      const { user: userData, access_token } = response.data;

      if (!userData || !access_token || !isValidUserData(userData)) {
        throw new Error('Données utilisateur invalides reçues du serveur');
      }

      const completeUser = normalizeUserData(userData);

      try {
        const res = await authAPI.me();
        if (res.status === 200) await setUserFromSession(res.data);
      } catch {}

      setUser({ ...(userData as any), ...completeUser } as any);
      setIsLoggedIn(true);
      return true;
    } catch (err: any) {
      const message = err.response?.data?.message || err.message || 'Erreur d\'inscription';
      setError(message);
      return false;
    } finally {
      setLoading(false);
    }
  }, [setUserFromSession]);

  const updateProfile = useCallback(async (data: UpdateUserDto): Promise<boolean> => {
    if (!user) return false;

    try {
      setLoading(true);
      const response = await userAPI.updateProfile(user.id, data);
      setUser(response.data);
      return true;
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de la mise à jour du profil');
      return false;
    } finally {
      setLoading(false);
    }
  }, [user]);

  const setOnlineStatus = useCallback(async (isOnline: boolean): Promise<void> => {
    try {
      // Online status route not implemented - skip API call
      setUser(prevUser => {
        if (!prevUser) return null;
        return { ...prevUser, isOnline };
      });
    } catch (err) {}
  }, []);

  const uploadAvatar = useCallback(async (file: File): Promise<boolean> => {
    try {
      setLoading(true);
      const formData = new FormData();
      formData.append('avatar', file);

      const response = await userAPI.uploadAvatar(formData);
      setUser(prevUser => {
        if (!prevUser) return null;
        return { ...prevUser, avatar: response.data.avatar };
      });
      return true;
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors du téléchargement de l\'avatar');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const removeAvatar = useCallback(async (): Promise<boolean> => {
    try {
      await userAPI.removeAvatar();
      setUser(prevUser => {
        if (!prevUser) return null;
        return { ...prevUser, avatar: undefined };
      });
      return true;
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de la suppression de l\'avatar');
      return false;
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    const t = setTimeout(() => { try { controller.abort(); } catch {} }, 2500);

    (async () => {
      try {
        const res = await authAPI.me(controller.signal);
        if (!mounted) return;

        if (res.status === 200 && res.data) {
          await setUserFromSession(res.data);
        }
      } catch (err) {
      } finally {
        clearTimeout(t);
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
      clearTimeout(t);
      try { controller.abort(); } catch {}
    };
  }, [setUserFromSession]);

  // Rafraîchir le profil après des événements importants
  useEffect(() => {
    if (isLoggedIn && user) {
      const handleTournamentCompleted = (data: any) => {
        if (data.champion && data.champion.id === user.id) {
          loadProfile();
        }
      };

      // Rafraîchir après une partie classique terminée
      const handleGameEnded = (data: any) => {
        loadProfile();
      };

      // Rafraîchir après un match de tournoi terminé
      const handleTournamentMatchEnded = (data: any) => {
        loadProfile();
      };

      socketService.onTournamentCompleted(handleTournamentCompleted);
      socketService.onGameEnded(handleGameEnded);
      socketService.onTournamentMatchEnded(handleTournamentMatchEnded);

      return () => {
        socketService.offTournamentEvents();
        socketService.offGameEvents();
      };
    }
  }, [isLoggedIn, user, loadProfile]);

  // Rafraîchissement périodique des statistiques utilisateur (toutes les 30 secondes)
  useEffect(() => {
    if (!isLoggedIn || !user) return;

    const refreshInterval = setInterval(() => {
      loadProfile();
    }, 30000); // 30 secondes

    return () => clearInterval(refreshInterval);
  }, [isLoggedIn, user, loadProfile]);

  // Rafraîchir le profil quand la page redevient visible (après un changement d'onglet)
  useEffect(() => {
    if (!isLoggedIn || !user) return;

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        loadProfile();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isLoggedIn, user, loadProfile]);

  const contextValue: UserContextType = {
    user,
    stats,
    isLoggedIn,
    loading,
    error,
    login,
    register,
    logout,
    updateProfile,
    loadProfile,
    loadStats,
    loadDashboard,
    setOnlineStatus,
    uploadAvatar,
    removeAvatar,
    setUserFromSession,
  };

  return (
    <UserContext.Provider value={contextValue}>
      {children}
    </UserContext.Provider>
  );
};