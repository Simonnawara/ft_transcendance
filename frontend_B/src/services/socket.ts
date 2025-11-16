import { io, Socket } from 'socket.io-client';
import { API_CONFIG } from '../config';

class SocketService {
  private gameSocket: Socket | null = null;
  private isConnecting: boolean = false;
  private registeredUserId: number | null = null;

  // Connexion au namespace /game pour les lobbys
  connectToGame(): Socket | null {
    // Si déjà connecté ou en cours de connexion, retourner la socket existante
    if (this.gameSocket?.connected) {
      return this.gameSocket;
    }

    if (this.isConnecting) {
      return this.gameSocket;
    }

    const token = localStorage.getItem('access_token');
    if (!token) {
      return null;
    }

    if (!this.gameSocket) {
      this.isConnecting = true;

      this.gameSocket = io(`${API_CONFIG.BASE_URL}/game`, {
        auth: { token },
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        timeout: 10000
      });

      this.gameSocket.on('connect', () => {
        this.isConnecting = false;
      });

      this.gameSocket.on('disconnect', () => {
        this.isConnecting = false;
      });

      this.gameSocket.on('error', () => {
        this.isConnecting = false;
      });

      this.gameSocket.on('connect_error', () => {
        this.isConnecting = false;
      });
    }

    return this.gameSocket;
  }

  joinLobby(lobbyId: string, userId: number, username: string) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.emit('joinLobby', {
      lobbyId,
      userId,
      username
    });
  }

  leaveLobby(lobbyId: string, userId: number, username: string) {
    if (this.gameSocket) {
      this.gameSocket.emit('leaveLobby', {
        lobbyId,
        userId,
        username
      });
    }
  }

  // Écouter les événements de lobby
  onLobbyComplete(callback: (data: { lobbyId: string; gameUrl: string; message: string }) => void) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.on('lobbyComplete', callback);
  }

  onLobbyPlayerConnected(callback: (data: { userId: number; username: string; message: string }) => void) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.on('lobbyPlayerConnected', callback);
  }

  onLobbyPlayerDisconnected(callback: (data: { userId: number; username: string; message: string }) => void) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.on('lobbyPlayerDisconnected', callback);
  }

  // Nettoyer les event listeners
  offLobbyEvents() {
    if (this.gameSocket) {
      this.gameSocket.off('lobbyComplete');
      this.gameSocket.off('lobbyPlayerConnected'); 
      this.gameSocket.off('lobbyPlayerDisconnected');
    }
  }

  joinTournament(tournamentId: number, userId: number, username: string) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.emit('joinTournament', {
      tournamentId,
      userId,
      username
    });
  }

  leaveTournament(tournamentId: number, userId: number, username: string) {
    if (this.gameSocket) {
      this.gameSocket.emit('leaveTournament', {
        tournamentId,
        userId,
        username
      });
    }
  }

  // Écouter les événements de tournoi
  onTournamentStarted(callback: (data: {
    tournamentId: number;
    message: string;
    matches: any[]
  }) => void) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.on('tournamentStarted', callback);
  }

  onTournamentMatchAssigned(callback: (data: {
    tournamentId: number;
    matchId: number;
    opponentId: number;
    opponentUsername: string;
    gameUrl: string;
    round: number;
    message: string;
  }) => void) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.on('tournamentMatchAssigned', callback);
  }

  onTournamentMatchEnded(callback: (data: {
    winner: string;
    finalScore: any;
    tournamentId: number;
    matchId: number;
    redirectUrl: string;
    message: string;
  }) => void) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.on('tournamentMatchEnded', callback);
  }

  onTournamentMatchResult(callback: (data: {
    matchId: number;
    winner: string;
    finalScore: any;
    player1: string;
    player2: string;
  }) => void) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.on('tournamentMatchResult', callback);
  }

  // Écouter la fin d'une partie classique
  onGameEnded(callback: (data: {
    winner: string;
    finalScore: any;
    endedByForfeit?: boolean;
  }) => void) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.on('gameEnded', callback);
  }

  // Nettoyer les event listeners de jeu
  offGameEvents() {
    if (this.gameSocket) {
      this.gameSocket.off('gameEnded');
    }
  }

  // Nettoyer les event listeners de tournoi
  offTournamentEvents() {
    if (this.gameSocket) {
      this.gameSocket.off('tournamentStarted');
      this.gameSocket.off('tournamentMatchAssigned');
      this.gameSocket.off('tournamentMatchEnded');
      this.gameSocket.off('tournamentMatchResult');
      this.gameSocket.off('tournamentCompleted');
    }
  }

  // === CHALLENGE EVENTS ===

  // Enregistrer l'utilisateur pour recevoir les notifications
  registerUser(userId: number) {
    // Éviter les enregistrements multiples
    if (this.registeredUserId === userId) return;

    const socket = this.connectToGame();
    if (!socket) return;

    socket.emit('registerUser', { userId });
    this.registeredUserId = userId;
  }

  // === ONLINE STATUS EVENTS ===

  // Émettre que l'utilisateur est en ligne
  setUserOnline(userId: number) {
    const socket = this.connectToGame();
    if (!socket || !socket.connected) return;
    socket.emit('userOnline', { userId });
  }

  // Émettre que l'utilisateur est hors ligne
  setUserOffline(userId: number) {
    const socket = this.connectToGame();
    if (!socket || !socket.connected) return;
    socket.emit('userOffline', { userId });
  }

  // Écouter quand un ami se connecte
  onFriendOnline(callback: (data: { userId: number; timestamp: string }) => void) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.on('friendOnline', callback);
  }

  // Écouter quand un ami se déconnecte
  onFriendOffline(callback: (data: { userId: number; timestamp: string }) => void) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.on('friendOffline', callback);
  }

  // Nettoyer les event listeners de statut en ligne
  offOnlineStatusEvents() {
    if (this.gameSocket) {
      this.gameSocket.off('friendOnline');
      this.gameSocket.off('friendOffline');
    }
  }

  // Écouter quand un défi est accepté
  onChallengeAccepted(callback: (data: {
    gameId: string;
    gameUrl: string;
    opponentUsername: string;
    message: string;
  }) => void) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.on('challengeAccepted', callback);
  }

  // Nettoyer les event listeners de challenge
  offChallengeEvents() {
    if (this.gameSocket) {
      this.gameSocket.off('challengeAccepted');
    }
  }

  // Écouter quand un tournoi se termine
  onTournamentCompleted(callback: (data: {
    tournamentId: number;
    tournamentName: string;
    champion: {
      id: number;
      username: string;
      avatar?: string;
    };
    celebration: boolean;
  }) => void) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.on('tournamentCompleted', callback);
  }

  // Rejoindre la room d'un tournoi pour recevoir les notifications
  joinTournamentRoom(tournamentId: number) {
    const socket = this.connectToGame();
    if (!socket) return;
    socket.emit('joinTournament', { tournamentId });
  }

  // Quitter la room d'un tournoi
  leaveTournamentRoom(tournamentId: number) {
    if (this.gameSocket) {
      this.gameSocket.emit('leaveTournament', { tournamentId });
    }
  }

  // Nettoyer les event listeners de tournoi
  offTournamentEvents() {
    if (this.gameSocket) {
      this.gameSocket.off('tournamentCompleted');
    }
  }

  // Déconnexion
  disconnect() {
    if (this.gameSocket) {
      this.gameSocket.disconnect();
      this.gameSocket = null;
    }
    this.registeredUserId = null;
  }
}

export const socketService = new SocketService();
export default socketService;