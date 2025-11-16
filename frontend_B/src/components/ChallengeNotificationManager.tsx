import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUser } from '../contexts/UserContext';
import { socketService } from '../services/socket';

const ChallengeNotificationManager = () => {
  const navigate = useNavigate();
  const { user } = useUser();

  useEffect(() => {
    if (!user) return;

    // Utiliser le socketService existant au lieu de créer une nouvelle connexion
    const handleChallengeAccepted = (data: {
      gameId: string;
      gameUrl: string;
      opponentUsername: string;
      message: string
    }) => {
      navigate(`/game/${data.gameId}`);
    };

    // Enregistrer l'utilisateur pour recevoir les notifications
    socketService.registerUser(user.id);

    // Écouter l'événement challengeAccepted
    socketService.onChallengeAccepted(handleChallengeAccepted);

    return () => {
      // Nettoyer les event listeners
      socketService.offChallengeEvents();
    };
  }, [user, navigate]);

  return null; // Ce composant ne rend rien
};

export default ChallengeNotificationManager;
