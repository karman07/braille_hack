const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Allow bundling .onnx binary assets
config.resolver.assetExts.push('onnx');

module.exports = config;
