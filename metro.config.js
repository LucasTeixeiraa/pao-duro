const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// O expo-sqlite na web é o SQLite compilado para WebAssembly
config.resolver.assetExts.push('wasm');

module.exports = config;
