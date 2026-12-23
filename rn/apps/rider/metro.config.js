// الإعدادُ الافتراضيّ لـExpo + شيءٌ واحد: مخزنُ التحويل يتبع قيمَ البناء المخبوزة (`rn/tools/metro-env-cache.js`).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.cacheVersion = require('../../tools/metro-env-cache.js')();

module.exports = config;
