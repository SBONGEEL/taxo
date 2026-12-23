// **محوِّلٌ واحدٌ فوق الافتراضيّ**: `import.meta.env.*` قيمةً مخبوزة، ليُنقل ما كُتب لـVite كما هو (`rn/tools/babel-import-meta-env.js`).
module.exports = function (api) {
  // القيمُ تأتي من بيئة البناء — فلا يُحفظ ناتجٌ بقيمةِ بناءٍ سابق
  api.cache(false);
  return {
    presets: ['babel-preset-expo'],
    plugins: [require('../../tools/babel-import-meta-env.js')],
  };
};
