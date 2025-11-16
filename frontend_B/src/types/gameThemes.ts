export interface GameTheme {
  id: string;
  name: string;
  description: string;
  colors: {
    // Background colors
    backgroundStart: string;
    backgroundEnd: string;

    // Paddle colors
    paddleGradientStart: string;
    paddleGradientEnd: string;
    paddleGlow: string;

    // Ball colors
    ballGradientStart: string;
    ballGradientEnd: string;
    ballGlow: string;

    // Center line
    centerLine: string;

    // Text colors
    scoreText: string;
    playerText: string;
    statusText: string;

    // Overlay
    overlayBackground: string;
  };
  effects: {
    paddleShadowBlur: number;
    ballShadowBlur: number;
    paddleCornerRadius: number;
  };
}

export interface SnakeTheme {
  id: string;
  name: string;
  description: string;
  colors: {
    // Background
    background: string;
    backgroundStart?: string;
    backgroundEnd?: string;
    grid: string;

    // Snake
    snakeHead: string;
    snakeBody: string;
    snakeEyes: string;
    snakeBodyGradientStart?: string;
    snakeBodyGradientEnd?: string;

    // Food
    food: string;
    foodGlow?: string;

    // Text colors
    scoreText: string;
    statusText: string;

    // Overlay
    overlayBackground: string;
  };
  effects: {
    snakeGlow?: boolean;
    foodGlow?: boolean;
    shadowBlur?: number;
  };
}

export type ThemeId = 'classic' | 'desert' | 'ocean';
export type SnakeThemeId = 'classic' | 'neon' | 'retro' | 'forest';
