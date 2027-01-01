// **ما يشترك فيه التطبيقان** — لا شاشةَ هنا.
// المرحلة 0: الهويّةُ وبيانُ البناء. والمنقولُ كما هو في `ported/` يُستورد بمساره `@/…` من كلِّ تطبيق،
// وما يأخذه من المتصفّح في `src/web-env.ts` (يستورده `index.ts` لكلِّ تطبيقٍ أوّلاً، لا من هنا). التفصيل: docs/rn/PLAN.md §٨.

export * from './brand';
export * from './build';
export * from './clipboard';
export * from './files';
export { GO_EVENT, noteScreen } from './crash';
export * from './direction';
export * from './display-choice';
export * from './foundation';
export * from './gift-goal';
export * from './glyphs';
export * from './legacy-migration';
export * from './links';
export * from './map-tokens';
export * from './retry';
export * from './root';
export * from './secure-refresh';
export * from './secure-screen';
export * from './shell-plugins';
export * from './store-page';
export * from './tap-haptics';
export * from './trial';
export * from './update-hold';
export { onRing } from './ring-proof';
export { BAD_BOOTS, liveUpdateId, nextBoot, useKeepApp, useLiveUpdate } from './live-update';
export * from './estimate-money';
export * from './women-theme';
export {
  type Colors,
  type TextVariant,
  type Theme,
  colors,
  elevation,
  fonts,
  motion,
  radius,
  space,
  themeOf,
  touch,
  type as typeScale,
  womenColors,
} from './tokens';
export { perfMark } from './perf-mark';
