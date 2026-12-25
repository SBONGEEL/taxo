function mount(root) {
  var D = [
    ['مشاوي الديرة', 'مشاوي مشكّلة على الفحم', '6.500', '25 د', '4.7 ★', '1.2 كم'],
    ['مخبز السنابل', 'كرواسون بالزبدة، قطعتان', '1.500', '18 د', '4.9 ★', '0.8 كم'],
    ['مقهى الرصيف', 'كابتشينو بحليبٍ طازج', '1.750', '20 د', '4.6 ★', '1.0 كم'],
    ['حلويات العيلة', 'كنافة ناعمة، صدرٌ صغير', '4.000', '30 د', '4.8 ★', '1.9 كم'],
    ['متجر TAXO', 'سلّةُ الفطور للعائلة', '5.250', '22 د', '4.7 ★', '1.4 كم'],
    ['خضار البلد', 'سلّةُ فواكه الموسم', '3.800', '19 د', '4.5 ★', '0.9 كم']];
  var K = ['s', 'i', 'p', 't', 'r', 'd'], N = D.length;
  var q = function (s) { return root.querySelector(s); }, all = function (s) { return [].slice.call(root.querySelectorAll(s)); };
  var dish = all('.dish'), sec = all('.sec'), hd = all('.hd'), pos = 0, target = 0, cur = 0, drag = null, vel = 0, raf = 0, W, H, k;
  function rel(i) { var d = (i - pos) % N; if (d < -N / 2) d += N; if (d >= N / 2) d -= N; return d; }
  function size() {
    W = root.clientWidth; H = root.clientHeight; k = Math.min(W / 390, H / 844);
    var cx = W / 2, cy = H + 40 * k;
    [['.table', 2 * (cy - 232 * k)], ['.sun', 600 * k], ['.hub', 304 * k]].forEach(function (a) { var e = q(a[0]); e.style.left = cx + 'px'; e.style.top = cy + 'px'; e.style.width = e.style.height = a[1] + 'px'; });
    q('.hd').style.top = (k < 0.85 ? 70 : 88) + 'px'; q('h1').style.fontSize = (k < 0.85 ? 34 : 42) + 'px';
    q('.meta').style.top = (H - 306 * k) + 'px';
    dish.forEach(function (e) { e.style.width = e.style.height = 288 * k + 'px'; e.style.margin = -144 * k + 'px 0 0 ' + -144 * k + 'px'; });
    draw();
  }
  function draw() {
    var cx = W / 2, cy = H + 40 * k, R1 = cy - 378 * k, R2 = 236 * k;
    dish.forEach(function (e, i) {
      var d = rel(i), a = -d * 0.46, s = Math.max(0.42, 1 - Math.abs(d) * 0.42);
      e.style.transform = 'translate(' + (cx + Math.sin(a) * R1).toFixed(1) + 'px,' + (cy - Math.cos(a) * R1).toFixed(1) + 'px) scale(' + s.toFixed(3) + ') rotate(' + (a * 150).toFixed(1) + 'deg)';
      e.style.opacity = Math.abs(d) > 2.2 ? 0 : 1; e.style.zIndex = String(9 - Math.round(Math.abs(d)));
    });
    sec.forEach(function (e, i) {
      var d = rel(i), a = -d * 0.41;
      e.style.transform = 'translate(' + (cx + Math.sin(a) * R2).toFixed(1) + 'px,' + (cy - Math.cos(a) * R2).toFixed(1) + 'px) rotate(' + (a * 34).toFixed(1) + 'deg) scale(' + k.toFixed(2) + ')';
      e.style.opacity = Math.abs(d) > 2.4 ? 0 : 1;
      e.classList.toggle('on', Math.abs(d) < 0.5);
    });
    var n = ((Math.round(pos) % N) + N) % N;
    if (n !== cur) {
      cur = n; hd.forEach(function (e) { e.classList.add('out'); });
      clearTimeout(draw.t); draw.t = setTimeout(function () { K.forEach(function (key, j) { q('[data-k="' + key + '"]').textContent = D[cur][j]; }); hd.forEach(function (e) { e.classList.remove('out'); }); }, 170);
    }
  }
  function loop() { raf = 0; if (!drag) { pos += (target - pos) * 0.13; if (Math.abs(target - pos) < 0.002) { pos = target; draw(); return; } } draw(); raf = requestAnimationFrame(loop); }
  function go(t) { target = t; if (!raf) raf = requestAnimationFrame(loop); }
  root.style.touchAction = 'none';
  root.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, p: pos, m: 0, t: e.target }; vel = 0; });
  window.addEventListener('pointermove', function (e) { if (!drag) return; var dx = e.clientX - drag.x; if (Math.abs(dx) > 5) drag.m = 1; var np = drag.p + dx / (W * 0.52); vel = np - pos; pos = np; if (!raf) raf = requestAnimationFrame(loop); });
  function up() {
    if (!drag) return; var d = drag; drag = null;
    if (d.m) { go(Math.round(pos + vel * 5)); return; }
    var s = d.t.closest && d.t.closest('.sec'), ds = d.t.closest && d.t.closest('.dish');
    var i = s ? sec.indexOf(s) : ds ? dish.indexOf(ds) : -1;
    if (i >= 0) go(Math.round(pos + rel(i)));
    if (d.t.closest && d.t.closest('.hub')) {
      var em = q('.ico em'), g = dish[cur].cloneNode(true); root.appendChild(g); g.style.zIndex = 30; g.style.transition = 'transform .75s cubic-bezier(.5,-.1,.4,1),opacity .75s';
      requestAnimationFrame(function () { requestAnimationFrame(function () { g.style.transform = 'translate(' + 44 * k + 'px,' + 44 * k + 'px) scale(.08) rotate(200deg)'; g.style.opacity = .5; }); });
      setTimeout(function () { g.remove(); em.textContent = String(+em.textContent + 1); }, 760);
    }
  }
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  window.addEventListener('resize', size);
  size(); setTimeout(size, 400);
  // دورانٌ ترحيبيٌّ قصيرٌ يُري أنّ المائدة تدور
  if (root.classList.contains('live')) { pos = -1.4; setTimeout(function () { go(0); }, 500); }
}
