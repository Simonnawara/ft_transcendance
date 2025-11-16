import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { TournamentProvider } from './contexts/TournamentContext';
import { UserProvider } from './contexts/UserContext';
import { NotificationProvider } from './contexts/NotificationContext';
import Navigation from './components/Navigation';
import ErrorBoundary from './components/ErrorBoundary';
import ProtectedRoute from './components/ProtectedRoute';
import TabSyncManager from './components/TabSyncManager';
import ChallengeNotificationManager from './components/ChallengeNotificationManager';
import Home from './pages/Home/Home';
import Tournaments from './pages/Tournaments/Tournaments';
import CreateTournament from './pages/CreatTournament/CreateTournament';
import TournamentDetail from './pages/TournamentDetail/TournamentDetail';
import TournamentBracketsPage from './pages/TournamentBrackets/TournamentBrackets';
import ManageTournament from './pages/ManageTournament/ManageTournament';
import Profile from './pages/Profile/Profile';
import Leaderboard from './pages/Leaderboard/Leaderboard';
import Game from './pages/Game/Game';
import GamesList from './pages/GamesList/GamesList';
import Matchmaking from './pages/Matchmaking/Matchmaking';
import Login from './pages/Login/Login';
import Settings from './pages/Settings/Settings';
import History from './pages/History/History';
import Friends from './pages/Friends/Friends';
import Challenges from './pages/Challenges/Challenges';
import Chat from './pages/Chat/Chat';
import AuthComplete from './pages/Login/AuthComplete';
import LocalGame from './pages/LocalGame/LocalGame';
import PlayVsAI from './pages/PlayVsAI/PlayVsAI';
import PlaySnake from './pages/PlaySnake/PlaySnake';
import SnakeGamePage from './pages/SnakeGamePage/SnakeGamePage';


import './App.css';

function App() {
  return (
    <ErrorBoundary>
      <UserProvider>
        <NotificationProvider>
          <TournamentProvider>
            <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <div className="app">
                <TabSyncManager />
                <ChallengeNotificationManager />
                <Navigation />
                <main className="main-content">
                <Routes>
                <Route
                    path="/"
                    element={
                        <ProtectedRoute>
                            <Home />
                        </ProtectedRoute>
                    }
                />
                <Route path="/login" element={<Login />} />

                <Route path="/tournaments" element={<ProtectedRoute><Tournaments /></ProtectedRoute>} />
                <Route path="/tournaments/:id" element={<ProtectedRoute><TournamentDetail /></ProtectedRoute>} />
                <Route path="/tournaments/:id/brackets" element={<ProtectedRoute><TournamentBracketsPage /></ProtectedRoute>} />
                <Route path="/tournaments/:id/manage" element={<ProtectedRoute><ManageTournament /></ProtectedRoute>} />
                <Route path="/create-tournament" element={<ProtectedRoute><CreateTournament /></ProtectedRoute>} />

                <Route path="/matchmaking" element={<ProtectedRoute><GamesList /></ProtectedRoute>} />
                <Route path="/matchmaking/:gameId" element={<ProtectedRoute><Matchmaking /></ProtectedRoute>} />
                <Route path="/game/:gameId" element={<Game />} />
                <Route path="/local-game" element={<LocalGame />} />
                <Route path="/play-vs-ai" element={<ProtectedRoute><PlayVsAI /></ProtectedRoute>} />
                <Route path="/play-snake" element={<ProtectedRoute><PlaySnake /></ProtectedRoute>} />
                <Route path="/snake/:gameId" element={<ProtectedRoute><SnakeGamePage /></ProtectedRoute>} />

                <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                <Route path="/profile/:id" element={<Profile />} />
                <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
                <Route path="/history" element={<ProtectedRoute><History /></ProtectedRoute>} />

                <Route path="/friends" element={<ProtectedRoute><Friends /></ProtectedRoute>} />
                <Route path="/challenges" element={<ProtectedRoute><Challenges /></ProtectedRoute>} />
                <Route path="/chat/:userId?" element={<ProtectedRoute><Chat /></ProtectedRoute>} />

                <Route path="/leaderboard" element={<ProtectedRoute><Leaderboard /></ProtectedRoute>} />

                <Route path="/auth/complete" element={<AuthComplete />} />
              </Routes>
            </main>
          </div>
        </Router>
      </TournamentProvider>
        </NotificationProvider>
      </UserProvider>
    </ErrorBoundary>
  );
}

export default App;