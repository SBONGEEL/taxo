module.exports = function (api) {
  // عنوانُ الخادم يأتي من بيئة البناء — فلا يُحفظ ناتجٌ بقيمةِ بناءٍ سابق
  api.cache(false);
  return {
    presets: ['babel-preset-expo'],
    plugins: [require('../../tools/babel-import-meta-env.js')],
  };
};
