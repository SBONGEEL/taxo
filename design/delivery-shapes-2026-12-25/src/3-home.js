function mount(root) {
  var D = [
    ['مشاوي الديرة', 'مشاوٍ وشاورما ومقبّلات', '25 د', '4.7 ★', '1.2 كم', '0.750', 1100, 1560],
    ['مخبز السنابل', 'خبزٌ ومناقيشُ من الفرن', '18 د', '4.9 ★', '0.8 كم', '0.500', 760, 1300],
    ['مقهى الرصيف', 'قهوةٌ وعصائرُ طازجة', '20 د', '4.6 ★', '1.0 كم', '0.500', 1480, 1210],
    ['حلويات العيلة', 'كنافةٌ وبقلاوة', '30 د', '4.8 ★', '1.9 كم', '1.000', 790, 930],
    ['متجر TAXO', 'فطورٌ وألبانٌ وحاجاتُ البيت', '22 د', '4.7 ★', '1.4 كم', '0.750', 1195, 1030],
    ['خضار البلد', 'خضارٌ وفواكهُ اليوم', '19 د', '4.5 ★', '0.9 كم', '0.500', 975, 1180]];
  var K = ['s', 'i', 't', 'r', 'd', 'f'], TH = 54 * Math.PI / 180, P = 1000;
  var q = function (s) { return root.querySelector(s); }, all = function (s) { return [].slice.call(root.querySelectorAll(s)); };
  var bld = all('.bld'), dk = all('.dk'), sw = all('.sw'), plane = q('.plane'), halo = q('.halo'), bank = all('.bank img'), pl = all('.plates img');
  var cam = { x: 1100, y: 1560 }, to = { x: 1100, y: 1560 }, cur = 0, zoom = 1, zt = 1, drag = null, raf = 0, px, py, k;
  function size() { var W = root.clientWidth, H = root.clientHeight; k = Math.min(W / 390, H / 844); px = W / 2 - 30 * k; py = H * 0.545; var w = q('.world'); w.style.left = px + 'px'; w.style.top = py + 'px'; q('.dock').style.transformOrigin = '100% 0'; q('.dock').style.transform = 'scale(' + Math.min(1, (H - 330) / 514).toFixed(3) + ')'; draw(); }
  function draw() {
    plane.style.transform = 'scale(' + (k * zoom).toFixed(3) + ') rotateX(54deg) translate(' + (1100 - cam.x).toFixed(1) + 'px,' + (1500 - cam.y).toFixed(1) + 'px)';
    bld.forEach(function (e, i) {
      var x = D[i][6] - cam.x, y = D[i][7] - cam.y, z = y * Math.sin(TH) * k * zoom, s = P / (P - z), m = k * zoom * s, on = i === cur;
      if (z > 520) { e.style.visibility = 'hidden'; return; } e.style.visibility = '';
      e.style.transform = 'translate(' + (px + x * m).toFixed(1) + 'px,' + (py + y * Math.cos(TH) * m).toFixed(1) + 'px) scale(' + (m * (on ? 1.06 : 0.86)).toFixed(3) + ')';
      e.style.zIndex = String(Math.round(D[i][7])); e.style.opacity = y < -760 ? 0 : 1;
      e.classList.toggle('on', on);
    });
  }
  function fill() {
    dk.forEach(function (e, i) { e.classList.toggle('on', i === cur); }); halo.style.left = D[cur][6] + 'px'; halo.style.top = D[cur][7] + 'px';
    sw.forEach(function (e) { e.classList.add('out'); }); clearTimeout(fill.t);
    fill.t = setTimeout(function () { K.forEach(function (key, j) { q('[data-k="' + key + '"]').textContent = D[cur][j]; }); pl.forEach(function (e, j) { e.src = bank[cur * 3 + j].src; }); sw.forEach(function (e) { e.classList.remove('out'); }); }, 180);
  }
  function loop() {
    raf = 0; if (!drag) { cam.x += (to.x - cam.x) * 0.11; cam.y += (to.y - cam.y) * 0.11; } zoom += (zt - zoom) * 0.12; draw();
    if (drag || Math.abs(to.x - cam.x) + Math.abs(to.y - cam.y) > 0.4 || Math.abs(zt - zoom) > 0.002) raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }
  function pick(i) { to = { x: D[i][6], y: D[i][7] }; if (i !== cur) { cur = i; fill(); } kick(); }
  root.style.touchAction = 'none';
  root.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, m: 0, t: e.target }; });
  window.addEventListener('pointermove', function (e) { if (!drag || drag.t.closest('.gls')) return; var dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 7) drag.m = 1; cam.x = drag.cx - dx * 1.15 / k; cam.y = drag.cy - dy * 1.7 / k; kick(); });
  function up() {
    if (!drag) return; var d = drag; drag = null;
    if (d.m) { var b = 0, bd = 1e9; D.forEach(function (s, i) { var v = Math.hypot(s[6] - cam.x, s[7] - cam.y); if (v < bd) { bd = v; b = i; } }); pick(b); return; }
    var e = d.t.closest('.bld'), s = d.t.closest('.dk');
    if (e) pick(bld.indexOf(e)); else if (s) pick(dk.indexOf(s));
    else if (d.t.closest('.go')) { zt = 1.75; kick(); setTimeout(function () { zt = 1; kick(); }, 1300); }
  }
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); window.addEventListener('resize', size);
  size(); setTimeout(size, 400);
  if (root.classList.contains('live')) { cam = { x: 1100, y: 1000 }; zoom = 0.7; kick(); }
}
