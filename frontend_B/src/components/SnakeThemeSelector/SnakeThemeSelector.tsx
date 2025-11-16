import React from 'react';
import { SNAKE_THEMES, SNAKE_THEME_STORAGE_KEY } from '../../config/snakeThemes';
import { SnakeThemeId } from '../../types/gameThemes';
import './SnakeThemeSelector.css';

interface SnakeThemeSelectorProps {
  currentTheme: SnakeThemeId;
  onThemeChange: (themeId: SnakeThemeId) => void;
}

const SnakeThemeSelector: React.FC<SnakeThemeSelectorProps> = ({ currentTheme, onThemeChange }) => {
  const handleThemeSelect = (themeId: SnakeThemeId) => {
    onThemeChange(themeId);
    localStorage.setItem(SNAKE_THEME_STORAGE_KEY, themeId);
  };

  return (
    <div className="snake-theme-selector">
      <h3 className="snake-theme-selector-title">Thème du jeu</h3>
      <div className="snake-theme-options">
        {(Object.keys(SNAKE_THEMES) as SnakeThemeId[]).map((themeId) => {
          const theme = SNAKE_THEMES[themeId];
          const isActive = currentTheme === themeId;

          return (
            <button
              key={themeId}
              className={`snake-theme-option ${isActive ? 'active' : ''}`}
              onClick={() => handleThemeSelect(themeId)}
              style={{
                background: theme.colors.backgroundStart && theme.colors.backgroundEnd
                  ? `linear-gradient(135deg, ${theme.colors.backgroundStart}, ${theme.colors.backgroundEnd})`
                  : theme.colors.background,
                borderColor: theme.colors.grid,
              }}
            >
              <div className="snake-theme-preview">
                {/* Snake head preview */}
                <div
                  className="snake-theme-preview-head"
                  style={{
                    background: theme.colors.snakeHead,
                    boxShadow: theme.effects.snakeGlow && theme.effects.shadowBlur
                      ? `0 0 ${theme.effects.shadowBlur}px ${theme.colors.snakeHead}`
                      : 'none',
                  }}
                >
                  <div
                    className="snake-eye"
                    style={{ background: theme.colors.snakeEyes }}
                  />
                  <div
                    className="snake-eye"
                    style={{ background: theme.colors.snakeEyes }}
                  />
                </div>
                {/* Snake body segments */}
                <div
                  className="snake-theme-preview-body"
                  style={{
                    background: theme.colors.snakeBodyGradientStart && theme.colors.snakeBodyGradientEnd
                      ? `linear-gradient(135deg, ${theme.colors.snakeBodyGradientStart}, ${theme.colors.snakeBodyGradientEnd})`
                      : theme.colors.snakeBody,
                  }}
                />
                <div
                  className="snake-theme-preview-body"
                  style={{
                    background: theme.colors.snakeBodyGradientStart && theme.colors.snakeBodyGradientEnd
                      ? `linear-gradient(135deg, ${theme.colors.snakeBodyGradientStart}, ${theme.colors.snakeBodyGradientEnd})`
                      : theme.colors.snakeBody,
                  }}
                />
                {/* Food preview */}
                <div
                  className="snake-theme-preview-food"
                  style={{
                    background: theme.colors.food,
                    boxShadow: theme.effects.foodGlow && theme.colors.foodGlow && theme.effects.shadowBlur
                      ? `0 0 ${theme.effects.shadowBlur}px ${theme.colors.foodGlow}`
                      : 'none',
                  }}
                />
              </div>
              <div className="snake-theme-info">
                <h4 className="snake-theme-name">{theme.name}</h4>
                <p className="snake-theme-description">{theme.description}</p>
              </div>
              {isActive && (
                <div className="snake-theme-active-indicator">
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 20 20"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 111.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      fill="currentColor"
                    />
                  </svg>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default SnakeThemeSelector;
