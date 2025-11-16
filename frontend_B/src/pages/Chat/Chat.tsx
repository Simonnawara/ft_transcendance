import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import { api, userAPI, gameAPI } from '../../services/api';
import { useUser } from '../../contexts/UserContext';
import { socketService } from '../../services/socket';
import './Chat.css';

interface User {
  id: number;
  username: string;
  displayName?: string;
  avatar?: string;
  isOnline: boolean;
}

interface Message {
  id: number;
  content: string;
  senderId: number;
  sender?: User;
  sentAt: string;
}

interface Conversation {
  user: User;
  lastMessage: {
    content: string;
    sentAt: string;
    senderId: number;
  };
  unreadCount: number;
}

const Chat: React.FC = () => {
  const { userId: urlUserId } = useParams<{ userId: string }>();
  const { user } = useUser();
  const navigate = useNavigate();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<User | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const isConnectingRef = useRef(false);
  const hasLoadedConversationRef = useRef(false);

  // Initialize WebSocket connection
  useEffect(() => {
    if (!user) {
      return;
    }

    // Si on a déjà un socket connecté pour un AUTRE utilisateur, le déconnecter
    if (socketRef.current?.connected) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    // Si on est déjà en train de se connecter, attendre
    if (isConnectingRef.current) {
      return;
    }

    isConnectingRef.current = true;

    // Connect to chat WebSocket - use window.location.origin for relative URL (via NGINX)
    const socketUrl = `${window.location.origin}/chat`;

    const newSocket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      secure: true,
      rejectUnauthorized: false,
      withCredentials: true,
      autoConnect: true,
    });

    newSocket.on('connect', () => {
      isConnectingRef.current = false;
      newSocket.emit('authenticate', { userId: user.id });
    });

    newSocket.on('connect_error', (error) => {
      console.error('[CHAT] WebSocket connection error:', error);
      isConnectingRef.current = false;
    });

    newSocket.on('disconnect', () => {
      isConnectingRef.current = false;
    });

    newSocket.on('newPrivateMessage', (message: Message) => {
      setMessages((prev) => {
        // Only add if not already in the list (avoid duplicates)
        if (prev.find(m => m.id === message.id)) {
          return prev;
        }
        return [...prev, message];
      });

      // Update the last message in conversations without reloading everything
      setConversations((prevConvs) => {
        const updatedConvs = prevConvs.map((conv) => {
          if (conv.user.id === message.senderId) {
            return {
              ...conv,
              lastMessage: {
                content: message.content,
                sentAt: message.sentAt,
                senderId: message.senderId,
              },
              unreadCount: selectedConversation?.id === message.senderId ? 0 : conv.unreadCount + 1,
            };
          }
          return conv;
        });
        return updatedConvs;
      });

      setTimeout(scrollToBottom, 50);
    });

    // Listen for confirmation when WE send a message (sender confirmation)
    newSocket.on('messageSent', (data: { id: number; content: string; recipientId: number; sentAt: string }) => {
      // ALWAYS add the message we just sent, regardless of current selectedConversation
      setMessages((prev) => {
        // Only add if not already in the list (avoid duplicates)
        if (prev.find(m => m.id === data.id)) {
          return prev;
        }
        const newMessage: Message = {
          id: data.id,
          content: data.content,
          senderId: user!.id,
          sender: user!,
          sentAt: data.sentAt,
        };

        return [...prev, newMessage];
      });

      // Scroll to bottom after adding message
      setTimeout(scrollToBottom, 50);

      // Update conversations list
      setConversations((prevConvs) => {
        const updatedConvs = prevConvs.map((conv) => {
          if (conv.user.id === data.recipientId) {
            return {
              ...conv,
              lastMessage: {
                content: data.content,
                sentAt: data.sentAt,
                senderId: user!.id,
              },
            };
          }
          return conv;
        });
        return updatedConvs;
      });
    });

    newSocket.on('userTyping', ({ userId, isTyping: typing }: { userId: number; isTyping: boolean }) => {
      if (selectedConversation && userId === selectedConversation.id) {
        setIsTyping(typing);
      }
    });

    newSocket.on('messagesRead', ({ userId }: { userId: number }) => {
      if (selectedConversation && userId === selectedConversation.id) {
        setMessages((prev) =>
          prev.map((msg) => ({ ...msg, isRead: true }))
        );
      }
    });

    // Listen for user online/offline status changes
    newSocket.on('userStatusChanged', ({ userId, isOnline }: { userId: number; isOnline: boolean }) => {
      // Update conversations list with new online status
      setConversations((prevConvs) => {
        return prevConvs.map((conv) => {
          if (conv.user.id === userId) {
            return {
              ...conv,
              user: {
                ...conv.user,
                isOnline: isOnline,
              },
            };
          }
          return conv;
        });
      });

      // Update selected conversation if it's the user who changed status
      if (selectedConversation?.id === userId) {
        setSelectedConversation((prev) => {
          if (prev) {
            return {
              ...prev,
              isOnline: isOnline,
            };
          }
          return prev;
        });
      }
    });

    // Note: conversations are reloaded in newPrivateMessage handler

    socketRef.current = newSocket;
    setSocket(newSocket);

    // Cleanup function - NE PAS déconnecter le socket car il sera réutilisé
    // Le socket reste connecté même si le composant se démonte/remonte (Strict Mode)
    // Il sera déconnecté uniquement quand l'utilisateur quitte vraiment la page
    return () => {
      // Ne rien faire ici - le socket reste connecté
    };
  }, [user?.id]);

  const loadConversations = useCallback(async () => {
    try {
      const response = await api.get('/chat/conversations');
      setConversations(response.data);
    } catch (error) {
      console.error('Error loading conversations:', error);
    }
  }, []);

  const selectConversation = useCallback(async (user: User) => {
    // Prevent reload if selecting the same conversation
    if (selectedConversation?.id === user.id) {
      return;
    }

    setSelectedConversation(user);

    try {
      const response = await api.get(`/chat/conversations/${user.id}`);
      setMessages(response.data);

      // Mark as read via WebSocket
      if (socketRef.current && socketRef.current.connected) {
        socketRef.current.emit('markAsRead', { otherUserId: user.id });
      }
    } catch (error) {
      console.error('[CHAT] Error loading messages:', error);
    }
  }, [selectedConversation?.id]);

  // Load conversations
  useEffect(() => {
    if (!user) return;
    loadConversations();
  }, [user?.id, loadConversations]);

  // Listen for challenge accepted
  useEffect(() => {
    socketService.onChallengeAccepted((data) => {
      alert(data.message);
      // Redirect to game
      navigate(`/game/${data.gameId}`);
    });

    return () => {
      socketService.offChallengeEvents();
    };
  }, [navigate]);

  // If URL has userId, select that conversation or create a new one
  useEffect(() => {
    if (!urlUserId || !user || !socketRef.current || hasLoadedConversationRef.current) return;
    
    const userId = parseInt(urlUserId);
    
    // Check if we already have this conversation selected
    if (selectedConversation?.id === userId) {
      hasLoadedConversationRef.current = true;
      return;
    }

    // Check if conversation already exists
    const conv = conversations.find((c) => c.user.id === userId);
    if (conv) {
      selectConversation(conv.user);
      hasLoadedConversationRef.current = true;
    } else {
      // Create a new conversation by fetching the user info
      api.get(`/users/${userId}`).then((response) => {
        const fetchedUser = response.data;
        selectConversation({
          id: fetchedUser.id,
          username: fetchedUser.username,
          displayName: fetchedUser.displayName,
          avatar: fetchedUser.avatar,
          isOnline: fetchedUser.isOnline,
        });
        hasLoadedConversationRef.current = true;
      }).catch((error) => {
        console.error('Error fetching user:', error);
      });
    }
  }, [urlUserId, user?.id, socket, conversations, selectConversation]);

  // Scroll to bottom when messages change
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = () => {
      if (openMenuId !== null) {
        setOpenMenuId(null);
      }
    };

    document.addEventListener('click', handleClickOutside);
    return () => {
      document.removeEventListener('click', handleClickOutside);
    };
  }, [openMenuId]);

  const sendMessage = useCallback(async () => {
    if (!messageInput.trim() || !selectedConversation || !user) {
      return;
    }

    if (!socketRef.current || !socketRef.current.connected) {
      return;
    }

    const messageContent = messageInput.trim();
    setMessageInput(''); // Clear input immediately

    // Send via socket
    socketRef.current.emit('sendPrivateMessage', {
      recipientId: selectedConversation.id,
      content: messageContent,
    });

    // Don't reload conversations here - the socket will update it when the message is confirmed
  }, [messageInput, selectedConversation, user]);

  const handleTyping = () => {
    if (!socketRef.current || !socketRef.current.connected || !selectedConversation) return;

    socketRef.current.emit('typing', { recipientId: selectedConversation.id, isTyping: true });

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      if (socketRef.current && socketRef.current.connected) {
        socketRef.current.emit('typing', { recipientId: selectedConversation.id, isTyping: false });
      }
    }, 1000);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleChallengeToMatch = async (friend: User) => {
    try {
      // Send challenge via API (same as Friends page)
      const response = await api.post('/challenges', { challengedId: friend.id });
      const gameId = response.data?.gameId;

      if (gameId) {
        alert('Défi envoyé ! En attente de la réponse de votre adversaire...');
        // Redirect to game in waiting mode
        navigate(`/game/${gameId}`);
      } else {
        alert('Défi envoyé !');
      }
    } catch (error: any) {
      console.error('Error sending challenge:', error);
      const errorMessage = error.response?.data?.message || error.response?.data?.error || 'Impossible de créer le défi';
      
      // Custom message for common errors
      if (errorMessage.includes('already exists')) {
        alert('Un défi est déjà en cours avec cet utilisateur. Consultez vos défis en attente dans la page Amis.');
      } else {
        alert(errorMessage);
      }
    }
  };

  const handleViewProfile = (friend: User) => {
    navigate(`/profile/${friend.id}`);
  };

  const toggleMenu = (friendId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setOpenMenuId(openMenuId === friendId ? null : friendId);
  };

  return (
    <div className="chat-page">
      <div className="chat-sidebar">
        <h2>Messages</h2>
        <div className="conversations-list">
          {conversations.length > 0 ? (
            conversations.map((conv) => (
              <div
                key={conv.user.id}
                className={`conversation-item ${selectedConversation?.id === conv.user.id ? 'active' : ''}`}
              >
                <div className="conversation-info" onClick={() => selectConversation(conv.user)}>
                  <div className="conversation-header">
                    <h3>{conv.user.displayName || conv.user.username}</h3>
                    <span className={`status-indicator ${conv.user.isOnline ? 'online' : 'offline'}`}></span>
                  </div>
                  <p className="last-message">
                    {conv.lastMessage.senderId === user?.id ? 'You: ' : ''}
                    {conv.lastMessage.content.substring(0, 30)}
                    {conv.lastMessage.content.length > 30 ? '...' : ''}
                  </p>
                </div>
                <div className="conversation-actions">
                  {conv.unreadCount > 0 && (
                    <span className="unread-badge">{conv.unreadCount}</span>
                  )}
                  <div className="conversation-menu">
                    <button
                      className="menu-toggle"
                      onClick={(e) => toggleMenu(conv.user.id, e)}
                    >
                      <svg viewBox="0 0 24 24" fill="currentColor">
                        <circle cx="12" cy="5" r="2"/>
                        <circle cx="12" cy="12" r="2"/>
                        <circle cx="12" cy="19" r="2"/>
                      </svg>
                    </button>
                    {openMenuId === conv.user.id && (
                      <div className="menu-dropdown">
                        <button
                          className="menu-item"
                          onClick={() => {
                            handleChallengeToMatch(conv.user);
                            setOpenMenuId(null);
                          }}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                          </svg>
                          Défier
                        </button>
                        <button
                          className="menu-item"
                          onClick={() => {
                            handleViewProfile(conv.user);
                            setOpenMenuId(null);
                          }}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                          </svg>
                          Voir le profil
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          ) : (
            <p className="empty-conversations">No conversations yet</p>
          )}
        </div>
      </div>

      <div className="chat-main">
        {selectedConversation ? (
          <>
            <div className="chat-header">
              <h2>{selectedConversation.displayName || selectedConversation.username}</h2>
            </div>

            <div className="messages-container">
              {messages.map((message, index) => (
                <div
                  key={message.id || index}
                  className={`message ${message.senderId === user?.id ? 'sent' : 'received'}`}
                >
                  <div className="message-content">{message.content}</div>
                  <div className="message-time">
                    {new Date(message.sentAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              ))}
              {isTyping && (
                <div className="typing-indicator">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="message-input-container">
              <textarea
                className="message-input"
                value={messageInput}
                onChange={(e) => {
                  setMessageInput(e.target.value);
                  handleTyping();
                }}
                onKeyDown={handleKeyPress}
                placeholder="Type a message..."
                rows={1}
              />
              <button className="send-button" onClick={sendMessage} disabled={!messageInput.trim()}>
                Send
              </button>
            </div>
          </>
        ) : (
          <div className="no-conversation-selected">
            <p>Select a conversation to start messaging</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Chat;
