// Run this in the browser console to set Snake theme to Neon

console.log('Setting Snake theme to NEON...');
localStorage.setItem('snake_game_theme', 'neon');
localStorage.setItem('snake_custom_settings', JSON.stringify({snakeColor: '', speed: 'normal'}));

console.log('Theme set!');
console.log('Current theme:', localStorage.getItem('snake_game_theme'));
console.log('Custom settings:', localStorage.getItem('snake_custom_settings'));
console.log('\nReload the page to see changes!');
