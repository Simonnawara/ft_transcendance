import React from 'react';
import { GAME_THEMES, THEME_STORAGE_KEY } from '../../config/themes';
import { ThemeId } from '../../types/gameThemes';
import './ThemeSelector.css';

interface ThemeSelectorProps {
  currentTheme: ThemeId;
  onThemeChange: (themeId: ThemeId) => void;
}

const ThemeSelector: React.FC<ThemeSelectorProps> = ({ currentTheme, onThemeChange }) => {
  const handleThemeSelect = (themeId: ThemeId) => {
    onThemeChange(themeId);
    localStorage.setItem(THEME_STORAGE_KEY, themeId);
  };

  return (
    <div className="theme-selector">
      <h3 className="theme-selector-title">Thème du jeu</h3>
      <div className="theme-options">
        {(Object.keys(GAME_THEMES) as ThemeId[]).map((themeId) => {
          const theme = GAME_THEMES[themeId];
          const isActive = currentTheme === themeId;

          return (
            <button
              key={themeId}
              className={`theme-option ${isActive ? 'active' : ''}`}
              onClick={() => handleThemeSelect(themeId)}
              style={{
                background: `linear-gradient(135deg, ${theme.colors.backgroundStart}, ${theme.colors.backgroundEnd})`,
              }}
            >
              <div className="theme-preview">
                <div
                  className="theme-preview-paddle"
                  style={{
                    background: `linear-gradient(to bottom, ${theme.colors.paddleGradientStart}, ${theme.colors.paddleGradientEnd})`,
                  }}
                />
                <div
                  className="theme-preview-ball"
                  style={{
                    background: `radial-gradient(circle at 30% 30%, ${theme.colors.ballGradientStart}, ${theme.colors.ballGradientEnd})`,
                  }}
                />
              </div>
              <div className="theme-info">
                <h4 className="theme-name">{theme.name}</h4>
                <p className="theme-description">{theme.description}</p>
              </div>
              {isActive && (
                <div className="theme-active-indicator">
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

export default ThemeSelector;
