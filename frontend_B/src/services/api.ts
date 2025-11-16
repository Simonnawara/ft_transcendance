import axios, { AxiosInstance } from 'axios';
import { API_CONFIG } from '../config';
import { storageService } from '../utils/storage';

const API_BASE_URL = API_CONFIG.BASE_URL;

const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

const apiBare: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 3000,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = storageService.getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

apiClient.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    // Don't redirect on 401 if it's a login/register attempt or 2FA verification
    const isAuthEndpoint = error.config?.url?.includes('/auth/login') ||
                          error.config?.url?.includes('/auth/register') ||
                          error.config?.url?.includes('/auth/2fa/verify-login');

    if (error.response?.status === 401 && !isAuthEndpoint) {
      storageService.removeToken();
      // Use navigate instead of window.location to preserve SPA behavior
      // Note: This will still cause issues - better to handle in UserContext
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
export const authAPI = {
  login: (email: string, password: string) =>
    apiClient.post('/auth/login', { email, password }),

  register: (username: string, email: string, password: string) =>
    apiClient.post('/auth/register', { username, email, password }),

  loginWith42: (returnTo?: string) => {
    const frontReturn = returnTo ?? `${window.location.origin}/auth/complete`;
    const url = `${API_BASE_URL}/auth/42?return_to=${encodeURIComponent(frontReturn)}`;
    window.location.assign(url);
  },

  me: async (signal?: AbortSignal) => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/me`, {
        method: 'GET',
        credentials: 'include',
        signal,
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (res.status === 200) {
        const data = await res.json();
        return { status: 200, data };
      }

      // 401 ou autre erreur - retourner sans log
      return { status: res.status, data: null };
    } catch (error: any) {
      // AbortError ou network error - retourner silencieusement
      if (error.name === 'AbortError') {
        return { status: 0, data: null };
      }
      return { status: 0, data: null };
    }
  },

  logout: () => apiClient.post('/auth/logout'),

  // 2FA endpoints
  generate2FA: () => apiClient.post('/auth/2fa/generate'),
  enable2FA: (token: string) => apiClient.post('/auth/2fa/enable', { token }),
  disable2FA: () => apiClient.post('/auth/2fa/disable'),
  verify2FALogin: (twofa_token: string, code: string) =>
    apiClient.post('/auth/2fa/verify-login', { twofa_token, code }),
};
export const userAPI = {
  getMyProfile: () =>
    apiClient.get('/users/me'),

  getUserProfile: (id: number) =>
    apiClient.get(`/users/${id}`),

  getAllUsers: () =>
    apiClient.get('/users'),

  updateProfile: (id: number, data: any) =>
    apiClient.put(`/users/${id}`, data),

  deleteAccount: (id: number) =>
    apiClient.delete(`/users/${id}`),

  sendFriendRequest: (addresseeId: number) =>
    apiClient.post('/users/friends/request', { addresseeId }),

  respondToFriendRequest: (requestId: number, accept: boolean) =>
    apiClient.patch(`/users/friends/requests/${requestId}`, { accept }),

  getMyFriends: () =>
    apiClient.get('/users/me/friends'),

  getUserFriends: (id: number) =>
    apiClient.get(`/users/${id}/friends`),

  getPendingFriendRequests: () =>
    apiClient.get('/users/me/friends/requests'),

  getOnlineFriends: () =>
    apiClient.get('/users/me/friends/online'),

  removeFriend: (friendId: number) =>
    apiClient.delete(`/users/friends/${friendId}`),

  blockUser: (userId: number) =>
    apiClient.post(`/users/friends/${userId}/block`),

  unblockUser: (userId: number) =>
    apiClient.delete(`/users/friends/${userId}/block`),

  getBlockedUsers: () =>
    apiClient.get('/users/me/blocked'),

  uploadAvatar: (file: FormData) =>
    apiClient.post('/users/me/avatar', file, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  removeAvatar: () =>
    apiClient.delete('/users/me/avatar'),

  updateDisplayName: (displayName: string) =>
    apiClient.patch('/users/me/display-name', { displayName }),

  getMyStats: () =>
    apiClient.get(`/users/me/stats?t=${Date.now()}`),

  getUserStats: (id: number) =>
    apiClient.get(`/users/${id}/stats?t=${Date.now()}`),

  refreshUserStats: (id: number) =>
    apiClient.post(`/users/${id}/stats/refresh`),

  getMyMatches: (params?: any) =>
    apiClient.get('/users/me/matches', { params }),

  getUserMatches: (id: number, params?: any) =>
    apiClient.get(`/users/${id}/matches`, { params }),

  updateOnlineStatus: (isOnline: boolean) =>
    apiClient.patch('/users/me/status', { isOnline }),

  setOnline: () =>
    apiClient.post('/users/me/status/online'),

  setOffline: () =>
    apiClient.post('/users/me/status/offline'),

  searchUsers: (query: string) =>
    apiClient.get('/users/search', { params: { q: query } }),

  getDashboard: () =>
    apiClient.get('/users/me/dashboard'),
};
export const tournamentAPI = {
  getTournaments: (params?: any) =>
    apiClient.get('/tournaments', { params }),

  getTournament: (id: number) =>
    apiClient.get(`/tournaments/${id}`),

  createTournament: (data: any) =>
    apiClient.post('/tournaments', data),

  updateTournament: (id: number, data: any) =>
    apiClient.patch(`/tournaments/${id}`, data),

  deleteTournament: (id: number) =>
    apiClient.delete(`/tournaments/${id}`),

  joinTournament: async (id: number, data?: any) => {
    try {
      const response = await apiClient.post(`/tournaments/${id}/join`, data || {});
      return response;
    } catch (error: any) {
      throw error;
    }
  },

  leaveTournament: (id: number) =>
    apiClient.delete(`/tournaments/${id}/leave`),

  getParticipants: (id: number) =>
    apiClient.get(`/tournaments/${id}/participants`),

  startTournament: (id: number) =>
    apiClient.post(`/tournaments/${id}/start`),

  generateBrackets: (id: number) =>
    apiClient.post(`/tournaments/${id}/generate-brackets`),

  regenerateBrackets: (id: number) =>
    apiClient.post(`/tournaments/${id}/regenerate-brackets`),

  getBrackets: (id: number) =>
    apiClient.get(`/tournaments/${id}/brackets`),

  getMatches: (id: number) =>
    apiClient.get(`/tournaments/${id}/matches`),

  advanceWinner: (tournamentId: number, matchId: number, data: any) =>
    apiClient.post(`/tournaments/${tournamentId}/advance-winner/${matchId}`, data),

  getTournamentStats: (id: number) =>
    apiClient.get(`/tournaments/${id}/stats`),

  getLeaderboard: (id: number) =>
    apiClient.get(`/tournaments/${id}/leaderboard`),

  startTournamentMatch: (tournamentId: number, matchId: number) =>
    apiClient.post(`/tournaments/${tournamentId}/matches/${matchId}/start`),

  getMyTournaments: (params?: any) =>
    apiClient.get('/tournaments/my-tournaments', { params }),

  joinAsSpectator: (tournamentId: number) =>
    apiClient.post(`/tournaments/${tournamentId}/spectate`),

  leaveAsSpectator: (tournamentId: number) =>
    apiClient.delete(`/tournaments/${tournamentId}/spectate`),

  getSpectators: (tournamentId: number) =>
    apiClient.get(`/tournaments/${tournamentId}/spectators`),
};
export const gameAPI = {
  createMatch: (data: any) =>
    apiClient.post('/games/matches', data),

  getMatches: (status?: string) =>
    apiClient.get('/games/matches', { params: status ? { status } : {} }),

  getMatch: (id: number) =>
    apiClient.get(`/games/matches/${id}`),

  finishMatch: (id: number, data: any) =>
    apiClient.patch(`/games/matches/${id}/finish`, data),

  createQuickMatch: () =>
    apiClient.post('/public-games/quick-match'),

  getGame: (gameId: string) =>
    apiClient.get(`/games/matches/${gameId}`),

  getWaitingRoomsCount: () =>
    apiClient.get('/games/waiting-rooms/count'),

  createLobby: (gameType?: 'pong' | 'snake') =>
    apiClient.post('/games/lobbys', { gameType }),

  getAllLobbys: () =>
    apiClient.get('/games/lobbys'),

  joinLobby: (lobbyId: string) =>
    apiClient.post(`/games/lobbys/${lobbyId}/join`),

  createAIMatch: (difficulty: string) =>
    apiClient.post('/games/ai-match', { difficulty }),

  // Snake game endpoints
  createSnakeMatch: () =>
    apiClient.post('/games/snake-match'),

  getSnakeStats: () =>
    apiClient.get('/games/snake-stats'),

  finishSnakeMatch: (gameId: string, score: number, duration: number) =>
    apiClient.post(`/games/snake/${gameId}/finish`, { score, duration }),
};

export const healthAPI = {
  check: () =>
    apiClient.get('/health'),
};
export default apiClient;
export const api = apiClient;