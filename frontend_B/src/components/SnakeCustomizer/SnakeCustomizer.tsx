import React, { useState, useEffect } from 'react';
import './SnakeCustomizer.css';

export interface SnakeCustomSettings {
  snakeColor: string;
  speed: 'slow' | 'normal' | 'fast';
}

const STORAGE_KEY = 'snake_custom_settings';

const DEFAULT_SETTINGS: SnakeCustomSettings = {
  snakeColor: '',  // Empty = use theme colors
  speed: 'normal',
};

const PRESET_COLORS = [
  { name: 'Vert classique', color: '#38ef7d' },
  { name: 'Bleu', color: '#4FC3F7' },
  { name: 'Rouge', color: '#FF5252' },
  { name: 'Violet', color: '#BA68C8' },
  { name: 'Orange', color: '#FF9800' },
  { name: 'Rose', color: '#FF4081' },
  { name: 'Jaune', color: '#FFEB3B' },
  { name: 'Cyan', color: '#00BCD4' },
];

const SPEED_OPTIONS = [
  { value: 'slow' as const, label: 'Lent', description: '🐌 Pour débuter', multiplier: 0.7 },
  { value: 'normal' as const, label: 'Normal', description: '🎯 Équilibré', multiplier: 1.0 },
  { value: 'fast' as const, label: 'Rapide', description: '⚡ Challenge', multiplier: 1.5 },
];

interface SnakeCustomizerProps {
  settings: SnakeCustomSettings;
  onSettingsChange: (settings: SnakeCustomSettings) => void;
}

const SnakeCustomizer: React.FC<SnakeCustomizerProps> = ({ settings, onSettingsChange }) => {
  const [customColor, setCustomColor] = useState(settings.snakeColor);

  useEffect(() => {
    setCustomColor(settings.snakeColor);
  }, [settings.snakeColor]);

  const handleColorSelect = (color: string) => {
    const newSettings = { ...settings, snakeColor: color };
    onSettingsChange(newSettings);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newSettings));
  };

  const handleCustomColorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const color = e.target.value;
    setCustomColor(color);
    handleColorSelect(color);
  };

  const handleSpeedChange = (speed: 'slow' | 'normal' | 'fast') => {
    const newSettings = { ...settings, speed };
    onSettingsChange(newSettings);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newSettings));
  };

  return (
    <div className="snake-customizer">
      <div className="customizer-section">
        <h3 className="section-title">🎨 Couleur du serpent</h3>
        <div className="color-note">
          <p>Personnalisez la couleur de votre serpent ou utilisez les couleurs du thème sélectionné.</p>
        </div>
        <div className="color-reset-container">
          <button
            className={`color-reset-button ${!settings.snakeColor ? 'active' : ''}`}
            onClick={() => handleColorSelect('')}
          >
            {!settings.snakeColor && <span className="check-mark">✓</span>}
            <span>Utiliser les couleurs du thème</span>
          </button>
        </div>
        <div className="color-presets">
          {PRESET_COLORS.map(({ name, color }) => (
            <button
              key={color}
              className={`color-preset ${settings.snakeColor === color ? 'active' : ''}`}
              style={{ backgroundColor: color }}
              onClick={() => handleColorSelect(color)}
              title={name}
            >
              {settings.snakeColor === color && <span className="check-mark">✓</span>}
            </button>
          ))}
        </div>
        <div className="custom-color-picker">
          <label htmlFor="custom-color">Couleur personnalisée:</label>
          <input
            id="custom-color"
            type="color"
            value={customColor || '#38ef7d'}
            onChange={handleCustomColorChange}
            className="color-input"
          />
          <span className="color-value">{customColor || 'Aucune'}</span>
        </div>
      </div>

      <div className="customizer-section">
        <h3 className="section-title">⚡ Vitesse du jeu</h3>
        <div className="speed-options">
          {SPEED_OPTIONS.map(({ value, label, description }) => (
            <button
              key={value}
              className={`speed-option ${settings.speed === value ? 'active' : ''}`}
              onClick={() => handleSpeedChange(value)}
            >
              <div className="speed-label">{label}</div>
              <div className="speed-description">{description}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="preview-section">
        <h3 className="section-title">Aperçu</h3>
        <div className="snake-preview" style={{ background: '#1a1a1a' }}>
          <div
            className="preview-snake-segment head"
            style={{ backgroundColor: settings.snakeColor || '#38ef7d' }}
          >
            <div className="eye" />
            <div className="eye" />
          </div>
          <div
            className="preview-snake-segment"
            style={{ backgroundColor: settings.snakeColor || '#11998e', opacity: 0.8 }}
          />
          <div
            className="preview-snake-segment"
            style={{ backgroundColor: settings.snakeColor || '#11998e', opacity: 0.6 }}
          />
        </div>
      </div>
    </div>
  );
};

export { DEFAULT_SETTINGS, STORAGE_KEY, SPEED_OPTIONS };
export default SnakeCustomizer;
