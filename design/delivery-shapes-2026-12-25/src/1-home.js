function mount(root) {
  var S = [
    ['25 د', '1.2 كم', '4.7 ★', 'من 212 زبوناً', '0.750', 'ادخل مشاوي الديرة'],
    ['18 د', '0.8 كم', '4.9 ★', 'من 340 زبوناً', '0.500', 'ادخل مخبز السنابل'],
    ['20 د', '1.0 كم', '4.6 ★', 'من 128 زبوناً', '0.500', 'ادخل مقهى الرصيف'],
    ['30 د', '1.9 كم', '4.8 ★', 'من 410 زبائن', '1.000', 'ادخل حلويات العيلة'],
    ['22 د', '1.4 كم', '4.7 ★', 'من 96 زبوناً', '0.750', 'ادخل متجر TAXO الغذائي'],
    ['19 د', '0.9 كم', '4.5 ★', 'من 174 زبوناً', '0.500', 'ادخل خضار البلد']];
  var K = ['t', 'd', 'r', 'rc', 'f', 'go'];
  var street = root.querySelector('.street'), fcs = [].slice.call(root.querySelectorAll('.fc')), signs = [].slice.call(root.querySelectorAll('.sg'));
  var car = root.querySelector('.car'), rd = root.querySelector('.rd'), cur = -1, last = 0, tilt = 0, raf = 0;
  function frame() {
    raf = 0;
    var r = street.getBoundingClientRect(), mid = r.left + r.width / 2, best = 0, bd = 1e9;
    var pos = fcs.map(function (f) { return f.offsetLeft + f.offsetWidth / 2 - street.scrollLeft; });
    fcs.forEach(function (f, i) {
      var p = (pos[i] - street.clientWidth / 2) / f.offsetWidth;
      if (Math.abs(p) < bd) { bd = Math.abs(p); best = i; }
      var q = Math.max(-1.4, Math.min(1.4, p));
      f.style.transform = 'rotateY(' + (-q * 15).toFixed(2) + 'deg) translateX(' + (-q * 5).toFixed(1) + 'px)';
      f.style.zIndex = String(10 - Math.round(Math.abs(p) * 2));
    });
    var v = street.scrollLeft - last; last = street.scrollLeft;
    rd.style.setProperty('--lx', (-street.scrollLeft * 1.25).toFixed(0) + 'px');
    tilt = Math.max(-46, Math.min(46, v * 2.4));
    car.style.transform = 'translateX(' + tilt.toFixed(1) + 'px) scaleX(' + (v > 1.5 ? -1 : 1) + ')';
    if (best !== cur) {
      cur = best;
      K.forEach(function (k, j) { var e = root.querySelector('[data-k="' + k + '"]'); if (e) e.textContent = S[best][j]; });
      signs.forEach(function (s, i) { s.classList.toggle('on', i === best); });
      var sc = root.querySelector('.signs'), on = signs[best];
      if (on) sc.scrollTo({ left: on.offsetLeft - sc.clientWidth / 2 + on.offsetWidth / 2, behavior: 'smooth' });
    }
    clearTimeout(frame.t); frame.t = setTimeout(function () { car.style.transform = 'none'; }, 160);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  street.addEventListener('scroll', kick, { passive: true });
  signs.forEach(function (s, i) { s.addEventListener('click', function () { var f = fcs[i]; street.scrollTo({ left: f.offsetLeft + f.offsetWidth / 2 - street.clientWidth / 2, behavior: 'smooth' }); }); });
  // سحبٌ بالفأرة على الحاسوب
  var dn = null;
  street.addEventListener('mousedown', function (e) { dn = [e.clientX, street.scrollLeft]; street.style.scrollSnapType = 'none'; });
  window.addEventListener('mousemove', function (e) { if (dn) street.scrollLeft = dn[1] - (e.clientX - dn[0]); });
  window.addEventListener('mouseup', function () { if (dn) { dn = null; street.style.scrollSnapType = ''; } });
  // «ادخل»: الواجهةُ تكبر حتى تدخلها ثمّ تعود
  var go = root.querySelector('.go');
  go.addEventListener('click', function () {
    var f = fcs[cur]; f.style.transition = 'transform .7s cubic-bezier(.3,.7,.2,1), filter .7s'; f.style.transform = 'translateZ(260px) translateY(-20px)'; f.style.zIndex = '20'; f.style.filter = 'brightness(1.12)';
    setTimeout(function () { f.style.transform = 'none'; f.style.filter = ''; setTimeout(function () { f.style.transition = ''; kick(); }, 700); }, 1000);
  });
  window.addEventListener('resize', kick);
  frame(); setTimeout(frame, 300); setTimeout(frame, 1200);
}
