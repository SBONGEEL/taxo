/* **يُحمَّل قبل كلِّ شيءٍ ومكتوبٌ بلغةٍ يفهمها أقدمُ متصفّح**: ما يفشل بعده يُقال للتطبيق بدل شاشةٍ لا تتحرّك، وما ينقص المتصفّحَ القديم يُكمَّل */
(function () {
  var said = false, ready = false, after = 0;
  function tell(m) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(m)); }
  function fail(why) { if (said) return; said = true; tell({ type: 'failed', reason: why }); }
  window.taxoGuard = { ready: function () { ready = true; }, fail: fail };
  window.onerror = function (message) {
    var text = String(message || '');
    /* خطأٌ عابرٌ واللعبةُ تدور لا يُغلقها؛ وخطأٌ مع كلِّ إطارٍ يعني أنها تجمّدت */
    if (ready && ++after < 5) return;
    fail(/webgl/i.test(text) ? 'webgl' : /syntax|unexpected/i.test(text) ? 'syntax' : ready ? 'loop' : 'script');
  };
  document.addEventListener('webglcontextlost', function () { if (!document.hidden) fail('lost'); }, true);
  /* `roundRect` في كروم ٩٩ (٢٠٢٢) — وقبلَه كانت الخريطةُ والسيّاراتُ عليها توقف اللعبةَ كلَّها */
  var P = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (P && !P.roundRect) P.roundRect = function (x, y, w, h, r) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    r = Math.min(typeof r === 'number' ? r : (r && r[0]) || 0, w / 2, h / 2);
    this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
  };
})();
