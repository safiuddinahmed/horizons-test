const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Add support for .glb and .gltf files
config.resolver.assetExts.push('glb', 'gltf', 'bin');

module.exports = config;
