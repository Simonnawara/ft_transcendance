import { SnakeTheme, SnakeThemeId } from '../types/gameThemes';

export const SNAKE_THEMES: Record<SnakeThemeId, SnakeTheme> = {
  classic: {
    id: 'classic',
    name: 'Classique',
    description: 'Le thème original avec un serpent vert lumineux',
    colors: {
      background: '#1a1a1a',
      backgroundStart: '#0f172a',
      backgroundEnd: '#1e293b',
      grid: '#2a2a2a',
      snakeHead: '#38ef7d',
      snakeBody: '#11998e',
      snakeEyes: '#ffffff',
      food: '#F44336',
      scoreText: '#ffffff',
      statusText: '#ffffff',
      overlayBackground: 'rgba(26, 26, 26, 0.95)',
    },
    effects: {
      snakeGlow: false,
      foodGlow: false,
    },
  },

  neon: {
    id: 'neon',
    name: 'Néon',
    description: 'Un thème cyberpunk avec des couleurs néon éclatantes',
    colors: {
      background: '#0a0015',
      backgroundStart: '#0a0015',
      backgroundEnd: '#1a0030',
      grid: '#1a0030',
      snakeHead: '#ff00ff',
      snakeBody: '#00ffff',
      snakeBodyGradientStart: '#ff00ff',
      snakeBodyGradientEnd: '#00ffff',
      snakeEyes: '#ffff00',
      food: '#ff0080',
      foodGlow: '#ff0080',
      scoreText: '#00ffff',
      statusText: '#ff00ff',
      overlayBackground: 'rgba(10, 0, 21, 0.95)',
    },
    effects: {
      snakeGlow: true,
      foodGlow: true,
      shadowBlur: 20,
    },
  },

  retro: {
    id: 'retro',
    name: 'Rétro',
    description: 'Un retour aux années 80 avec des couleurs vives',
    colors: {
      background: '#2d1b69',
      backgroundStart: '#2d1b69',
      backgroundEnd: '#4a1b89',
      grid: '#3d2b79',
      snakeHead: '#ffde59',
      snakeBody: '#ff6b35',
      snakeEyes: '#000000',
      food: '#00d9ff',
      scoreText: '#ffde59',
      statusText: '#ffde59',
      overlayBackground: 'rgba(45, 27, 105, 0.95)',
    },
    effects: {
      snakeGlow: false,
      foodGlow: false,
    },
  },

  forest: {
    id: 'forest',
    name: 'Forêt',
    description: 'Des tons naturels inspirés de la forêt tropicale',
    colors: {
      background: '#1a3a1a',
      backgroundStart: '#1a3a1a',
      backgroundEnd: '#2a5a2a',
      grid: '#2a4a2a',
      snakeHead: '#7cb342',
      snakeBody: '#558b2f',
      snakeEyes: '#ffeb3b',
      food: '#ff5722',
      foodGlow: '#ff5722',
      scoreText: '#c5e1a5',
      statusText: '#c5e1a5',
      overlayBackground: 'rgba(26, 58, 26, 0.95)',
    },
    effects: {
      snakeGlow: false,
      foodGlow: true,
      shadowBlur: 15,
    },
  },
};

export const DEFAULT_SNAKE_THEME: SnakeThemeId = 'classic';

export const SNAKE_THEME_STORAGE_KEY = 'snake_game_theme';
