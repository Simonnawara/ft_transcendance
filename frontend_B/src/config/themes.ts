import { GameTheme, ThemeId } from '../types/gameThemes';

export const GAME_THEMES: Record<ThemeId, GameTheme> = {
  classic: {
    id: 'classic',
    name: 'Classique',
    description: 'Le thème original avec des couleurs sombres et modernes',
    colors: {
      backgroundStart: '#0f172a',
      backgroundEnd: '#1e293b',
      paddleGradientStart: '#3b82f6',
      paddleGradientEnd: '#ec4899',
      paddleGlow: '#3b82f6',
      ballGradientStart: '#22d3ee',
      ballGradientEnd: '#06b6d4',
      ballGlow: '#22d3ee',
      centerLine: '#334155',
      scoreText: '#e2e8f0',
      playerText: '#94a3b8',
      statusText: '#e2e8f0',
      overlayBackground: 'rgba(15, 23, 42, 0.95)',
    },
    effects: {
      paddleShadowBlur: 20,
      ballShadowBlur: 20,
      paddleCornerRadius: 8,
    },
  },

  desert: {
    id: 'desert',
    name: 'Désert',
    description: 'Un thème chaud inspiré des dunes du désert',
    colors: {
      backgroundStart: '#451a03',
      backgroundEnd: '#78350f',
      paddleGradientStart: '#f59e0b',
      paddleGradientEnd: '#dc2626',
      paddleGlow: '#fbbf24',
      ballGradientStart: '#fef3c7',
      ballGradientEnd: '#fcd34d',
      ballGlow: '#fef3c7',
      centerLine: '#92400e',
      scoreText: '#fef3c7',
      playerText: '#fde68a',
      statusText: '#fef3c7',
      overlayBackground: 'rgba(69, 26, 3, 0.95)',
    },
    effects: {
      paddleShadowBlur: 25,
      ballShadowBlur: 30,
      paddleCornerRadius: 12,
    },
  },

  ocean: {
    id: 'ocean',
    name: 'Océan',
    description: 'Un thème apaisant aux couleurs de la mer',
    colors: {
      backgroundStart: '#0c4a6e',
      backgroundEnd: '#164e63',
      paddleGradientStart: '#06b6d4',
      paddleGradientEnd: '#0891b2',
      paddleGlow: '#22d3ee',
      ballGradientStart: '#a5f3fc',
      ballGradientEnd: '#67e8f9',
      ballGlow: '#a5f3fc',
      centerLine: '#155e75',
      scoreText: '#e0f2fe',
      playerText: '#bae6fd',
      statusText: '#e0f2fe',
      overlayBackground: 'rgba(12, 74, 110, 0.95)',
    },
    effects: {
      paddleShadowBlur: 22,
      ballShadowBlur: 25,
      paddleCornerRadius: 6,
    },
  },
};

export const DEFAULT_THEME: ThemeId = 'classic';

export const THEME_STORAGE_KEY = 'pong_game_theme';
