// ملفُّ خطٍّ يُستورد أصلاً — Metro يعيد رقمَ الأصل
declare module '*.ttf' {
  const asset: number;
  export default asset;
}
