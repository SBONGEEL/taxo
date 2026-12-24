// **نوعُ `import.meta.env`** — المنقولُ كُتب لـVite ويقرأ منه. القيمُ تُخبز عند الحزم (`rn/tools/babel-import-meta-env.js`)،
// **والغائبُ `undefined`** — فلا يُكتب هنا نوعٌ يعد بوجود قيمة.

interface ImportMetaEnv {
  readonly [key: string]: string | undefined;
  /** **وضعُ البناء** — يضعه Vite دائماً (`production` أو `development`)، والمحوِّلُ يضعه كذلك؛ يقرؤه `lib/crash-reports` */
  readonly MODE: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
