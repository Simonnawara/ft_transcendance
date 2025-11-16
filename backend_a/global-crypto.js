/**
 * Global crypto polyfill for Node.js environments
 * Required for libraries that expect the Web Crypto API (like speakeasy, passport)
 */
// Ensure crypto is available globally for web crypto API consumers
if (typeof global.crypto === 'undefined') {
    const nodeCrypto = require('crypto');
    global.crypto = nodeCrypto.webcrypto;
}
//# sourceMappingURL=global-crypto.js.map