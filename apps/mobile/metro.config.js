// Metro: the engine files (Stockfish WASM) are shipped as assets for the
// Android app, where they run inside a WebView.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm', 'sfjs');

module.exports = config;
