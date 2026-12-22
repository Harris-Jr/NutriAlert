// Expo detects npm workspaces automatically; this file only exists to make that explicit.
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
