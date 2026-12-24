// **`import.meta.env.<اسم>` قيمةً مخبوزةً عند الحزم** — ليُنقل ما كُتب لـVite كما هو (docs/rn/PLAN.md §٨).
//
// Hermes لا يعرف `import.meta`، ومحوِّلُ Expo يرفضه في الأصليّ. هذا المحوِّلُ يسبقه: يستبدل العبارةَ كلَّها بنصٍّ من بيئة البناء
// (`process.env.<اسم>` لحظةَ الحزم). **وغيابُ المتغيّر يصير `undefined`** لا نصّاً فارغاً ولا قيمةً افتراضيّة — فحارسُ الملفّ المنقول نفسُه
// («بُنيت هذه الحزمةُ بلا عنوانِ خلفية») هو الذي يقف، كما في التطبيق الحاليّ.
//
// **وحدُّه مُعلَن**: `import.meta.env.X` بالاسم الصريح وحدَه. قراءةٌ بمفتاحٍ محسوب (`import.meta.env[k]`) أو `import.meta.env` كاملاً توقف البناءَ باسمها.

module.exports = function taxoImportMetaEnv({ types: t }) {
  const isImportMeta = (node) =>
    t.isMetaProperty(node) && node.meta.name === 'import' && node.property.name === 'meta';

  return {
    name: 'taxo-import-meta-env',
    visitor: {
      MemberExpression(path) {
        const { node } = path;
        // import.meta.env
        if (isImportMeta(node.object) && !node.computed && t.isIdentifier(node.property, { name: 'env' })) {
          const parent = path.parentPath;
          const named =
            parent.isMemberExpression({ object: node }) && !parent.node.computed && t.isIdentifier(parent.node.property);
          if (!named) {
            throw path.buildCodeFrameError(
              '`import.meta.env` يُقرأ بالاسم الصريح وحدَه (import.meta.env.VITE_X) — لا بمفتاحٍ محسوب ولا كاملاً.',
            );
          }
          const name = parent.node.property.name;
          // **`MODE` يضعه Vite نفسُه دائماً** (لا متغيّرَ بيئة) — فيُحسب هنا كما يحسبه: بناءُ الإصدار `production` وما عداه `development`
          const value =
            name === 'MODE'
              ? (process.env.MODE ?? (process.env.NODE_ENV === 'production' ? 'production' : 'development'))
              : process.env[name];
          parent.replaceWith(value === undefined ? t.identifier('undefined') : t.stringLiteral(value));
        }
      },
    },
  };
};
