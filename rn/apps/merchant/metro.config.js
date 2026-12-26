const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// المخزنُ يتبع قيمَ البناء المخبوزة: المشتركةَ (`VITE_*`) وعنوانَ خادم هذا التطبيق
config.cacheVersion = `${require('../../tools/metro-env-cache.js')()}|${process.env.EXPO_PUBLIC_DELIVERY_API ?? ''}`;

module.exports = config;
