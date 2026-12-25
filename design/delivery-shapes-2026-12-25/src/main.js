function mountMain(root) {
  var M = [/*MOUNTS*/];
  var names = ['رئيسيّة الزبون', 'رئيسيّة الزبون، ليلاً', 'صفحة المتجر', 'السلّة', 'التتبّع', 'طلبات المتجر', 'عرض الطلب للكابتن', 'لوحة الكاشير'];
  var stage = root.querySelector('.stage'), tabs = [].slice.call(root.querySelectorAll('.tabs button')), lab = root.querySelector('.lab');
  var s = 0, n = 0, done = {};
  function show() {
    [].forEach.call(root.querySelectorAll('.pg'), function (p) { p.classList.toggle('on', p.dataset.i === s + '-' + n); });
    tabs.forEach(function (t, i) { t.classList.toggle('on', i === s); });
    var p = root.querySelector('.pg.on'), v = p.firstElementChild, W = stage.clientWidth;
    if (n > 1) { var w = n === 7 ? 1280 : 390, h = n === 7 ? 800 : 844, z = W / w; p.style.width = w + 'px'; p.style.transform = 'scale(' + z + ')'; p.style.height = h + 'px'; p.style.marginBottom = (h * z - h) + 'px'; p.style.marginTop = n === 7 ? Math.max(0, (stage.clientHeight - h * z) / 2) + 'px' : 0; }
    lab.innerHTML = names[n] + '<small>' + (n < 2 ? 'اسحب والمس، الشاشة تعمل' : 'شاشة ' + n + ' من 7') + '</small>';
    stage.scrollTop = 0;
    var key = s + '-' + n; if (n < 2 && !done[key]) { done[key] = 1; M[s](v); } else window.dispatchEvent(new Event('resize'));
  }
  tabs.forEach(function (t, i) { t.addEventListener('click', function () { s = i; show(); }); });
  root.querySelector('.nx').addEventListener('click', function () { n = (n + 1) % 8; show(); });
  root.querySelector('.pv').addEventListener('click', function () { n = (n + 7) % 8; show(); });
  window.addEventListener('resize', function () { clearTimeout(show.t); show.t = setTimeout(function () { if (n > 1 && root.lastW !== stage.clientWidth) { root.lastW = stage.clientWidth; show(); } }, 80); });
  show();
}
