// الدفعةُ ٣: Taxo Man — وضعُ التوصيل داخل تطبيق الكابتن، من عائلته: رأسُ «أضواء المدينة»، والشريطُ الأسود، والبطاقةُ السوداء بعد القبول.
// فكرةُ X هنا: الأسودُ ما تدفعه للمتجر، والأبيضُ ما تأخذه من الزبون. في العرض ينفد الشريطان مع الوقت، وعند التسليم يلتقيان.
// كلُّ رقمٍ يُحسب من الطلب نفسِه: ما يأخذه − ما يدفعه = ربحُه + حصّةُ TAXO، ولا يُكتب مجموعٌ بيد.
var CM = (function () {
  var K = MX.K, ic = TM.ic, img = TM.img, xm = TM.xm, money = TM.money, m2 = TM.m2, item = TM.item, L = TM.L, n = K.n, hd = K.hd, bigx = K.bigx, hero = K.hero, pill = K.pill, cta = K.cta, row = K.row, sec = K.sec, state = K.state, hib = K.hib, sb = K.sb, seg = K.seg;
  var more = {
    nav: 'M20 4L4 11l7 2 2 7z', bell: 'M6 17V11a6 6 0 0 1 12 0v6l1.500 2h-15zM10 21h4', moon: 'M20 14A8.500 8.500 0 1 1 10 4a7 7 0 0 0 10 10z', chart: 'M4 20V10M10 20V4M16 20v-8M21 20H3', level: 'M12 3l2.500 5 5.500.8-4 3.900 1 5.500-5-2.600-5 2.600 1-5.500-4-3.900 5.500-.8z', trips: 'M5 16h14v-4l-2-5H7l-2 5zM5 16v3M19 16v3M8 13h.01M16 13h.01', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20a7.500 7.500 0 0 1 15 0',
    del: 'M9 6h11v12H9l-6-6zM12 10l4 4M16 10l-4 4', box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', gift: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C8 7 7 3 9.500 3S12 7 12 7s0-4 2.500-4S16 7 12 7z', garage: 'M4 20V9l8-5 8 5v11M8 20v-7h8v7M8 16h8', x: 'M6 6l12 12M18 6L6 18', hist: 'M12 21a9 9 0 1 0-9-9M3 6v6h6M12 7v5l3 2', people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 19a6.500 6.500 0 0 1 13 0M16 4.500a3.500 3.500 0 0 1 0 6.500M18 13.500a6 6 0 0 1 3.500 5.500'
  };
  for (var k in more) L[k] = more[k];

  /* ——— الطلبات: الأوّلُ هو #4821 نفسُه عند الزبون وعند المتجر ——— */
  function P(p) { return p.split('-').map(Number); }
  function o(no, pay, who, ls, x) { var r = { no: no, pay: pay, who: who, ls: ls.map(function (l) { var it = item(P(l[0])); return { it: it, q: l[1] || 1, x: l[2] || '', v: (it[1] + (l[3] || 0)) * (l[1] || 1) }; }) }; r.sub = r.ls.reduce(function (s, l) { return s + l.v; }, 0); r.q = r.ls.reduce(function (s, l) { return s + l.q; }, 0); for (var k in x || {}) r[k] = x[k]; r.owed = r.owed || 0; r.give = pay === 'cash' ? r.sub : 0; r.take = pay === 'cash' ? r.sub + r.fee : 0; r.win = r.fee - r.owed; return r; }
  var ADR = 'شارع الكلية العلمية الإسلامية', ADR2 = 'بناية 14، طابق 3، شقة 7';
  var A = o('#4821', 'cash', 'سلمى', [['0-0-0', 1, 'كبير، جبنة', 1], ['0-1-0'], ['0-2-0']], { st: 'مطعم الديوان', sa: 'جبل عمّان، شارع الرينبو', note: 'الصوص على جنب', fee: 1, at: '8:58', km: '0.8', far: '2.1', a1: ADR, a2: ADR2, code: '7305' });
  var B = o('#4824', 'wallet', 'نادين', [['0-1-0'], ['0-2-0']], { st: 'مطعم الديوان', sa: 'جبل عمّان، شارع الرينبو', fee: 0.75, at: '9:00', km: '0', far: '2.6', a1: 'شارع خرفان', a2: 'بناية 6، طابق 1', code: '2946' });
  var DAY = [o('#4814', 'wallet', 'عمر', [['3-0-1']], { st: 'حلويات الياسمين', fee: 1.25, t: '8:20' }), o('#4811', 'cash', 'هبة', [['3-0-0', 2]], { st: 'حلويات الياسمين', fee: 1, t: '7:55' }), o('#4807', 'wallet', 'يزن', [['2-0-0']], { st: 'بقالة الحيّ', fee: 0.5, t: '7:31' }), o('#4803', 'cash', 'دانا', [['0-0-0'], ['0-0-1']], { st: 'مطعم الديوان', fee: 1, t: '7:02' }), o('#4798', 'cash', 'مها', [['1-0-0', 2]], { st: 'مخبز الصباح للمعجنات والمناقيش الطازجة', fee: 0.75, t: '6:40' })];
  var CASH = 20, CAPN = 50, WAL = 6.2, DEBT = [['مطعم الديوان', 'نقص أثبته المشرف في طلب ' + n('#4779'), 2.5, 'shop'], ['TAXO', 'مستحق من طلبات سابقة', 1, 'shield']];
  var OWE = DEBT.reduce(function (s, d) { return s + d[2]; }, 0);
  function net(l) { return l.reduce(function (s, d) { return s + d.win; }, 0); }
  function day(S) { return (S.dn || []).concat(DAY); }
  function cur(S) { return S.o || A; }
  function left(S) { return S.cash - S.hold.reduce(function (s, a) { return s + a.give; }, 0); }
  function many(q) { return q === 0 ? 'لا طلبات' : q === 1 ? 'طلب واحد' : q === 2 ? 'طلبان' : q + ' طلبات'; }
  function dish(a, c) { var it = a.ls[0].it; return it[2] ? img(it[2], c || 'pt') : '<span class="nf ' + (c || 'pt') + '">' + img('i-bag3') + '</span>'; }
  function big(v) { return '<span class="amt"><b class="n">' + m2(v) + '</b><small>د.أ</small></span>'; }
  function mlogo() { return TM.logo().replace('MARKET', 'MAN').replace('class="logo"', 'class="logo mnl"'); }

  /* ——— رأسُ «أضواء المدينة» كما في رئيسيّة الكابتن: المدينةُ والأعمدةُ تمرّ حين يستقبل، وتسكن حين يتوقّف ——— */
  function city() {
    var bl = [[0, 22, 30], [26, 16, 44], [46, 26, 24], [76, 14, 52], [94, 24, 34], [122, 18, 22], [144, 20, 46], [168, 26, 28], [198, 14, 38], [216, 20, 20]], sky = '', w = '', la = '', k, i, r, X, x;
    for (k = -1; k < 3; k++) bl.forEach(function (b) { X = k * 240 + b[0]; sky += 'M' + X + ' 144v' + -b[2] + 'h' + b[1] + 'v' + b[2] + 'z'; if (b[2] > 30) for (r = 0; r < Math.floor((b[2] - 10) / 9); r++) w += '<rect x="' + (X + 3 + ((r * 5) % (b[1] - 7))) + '" y="' + (150 - b[2] + r * 9) + '" width="2.6" height="3.4" rx=".6"/>'; });
    for (i = -1; i < 6; i++) { x = i * 130 + 20; la += '<path d="M' + x + ' 144V114q0 -5 5 -5h6"/><circle class="gl" cx="' + (x + 11) + '" cy="110" r="7"/><circle class="bu" cx="' + (x + 11) + '" cy="110" r="2.300"/>'; }
    return '<svg class="cty" viewBox="0 0 390 184" preserveAspectRatio="none" aria-hidden="true"><g class="mc"><path class="sk" d="' + sky + '"/><g class="wn">' + w + '</g></g><g class="ml0">' + la + '</g></svg><svg class="rd" viewBox="0 0 390 184" preserveAspectRatio="none" aria-hidden="true"><path class="r15" d="M0 151H390"/><path class="r2l" d="M8 152H382"/></svg><img class="hcar" src="' + (img('sedan-side').match(/src="([^"]*)"/) || [])[1] + '" alt="">';
  }
  function chead(lb, amt, ch, S) { var on = !S.off; return '<header class="hd ch0' + (on ? '' : ' stop') + '"><div class="hbg">' + city() + '</div>' + sb() + '<div class="top">' + mlogo() + '<button class="onl' + (on ? ' on' : '') + '" data-x="online"><i></i>' + (on ? 'متّصل' : 'غير متّصل') + '</button><span class="f1"></span><button class="hib" data-x="theme" aria-label="نهاري أو ليلي">' + ic('moon', 20) + '</button><button class="hib usr" data-x="acc" aria-label="حسابي">م</button></div><div class="cr2"><div class="clb">' + lb + (ch ? '<span class="cch">' + ch + '</span>' : '') + '</div>' + big(amt) + '</div></header>'; }
  var BARS = [['earn', 'chart', 'الأرباح'], ['hist', 'trips', 'رحلاتي'], ['wait', 'home', 'الرئيسية'], ['lvl', 'level', 'المستوى'], ['acc', 'user', 'حسابي']];
  function tabs(on) { return '<nav class="bar"><div class="bs"><i></i><svg viewBox="0 0 120 63" width="120" height="63"><path d="M0 0C12 0 17 3 21 11 28 26 41 33 60 33S92 26 99 11C103 3 108 0 120 0V63H0Z"/></svg><i></i></div><div class="bt">' + BARS.map(function (b) { return b[0] === 'wait' ? '<button class="' + (on === 'wait' ? 'on' : 'hm') + '" data-x="wait"><span class="orb">' + ic('home', 24) + '</span>' + b[2] + '</button>' : '<button class="' + (on === b[0] ? 'sel' : '') + '" data-x="' + b[0] + '">' + ic(b[1], 23) + b[2] + '</button>'; }).join('') + '</div></nav>'; }
  function strip(on) { return '<div class="wb tbw">' + seg([ic('people', 19) + 'ركاب', ic('bag', 19) + 'توصيل'], on, on ? ['toride', 'none'] : ['none', 'start']) + '</div>'; }
  function tile(i, t, v, go, c) { return '<button class="tl ' + (c || '') + '" data-x="' + go + '"><span class="ri">' + ic(i, 20) + '</span><small>' + t + '</small><b class="n">' + v + '</b></button>'; }
  function call(w) { return '<button class="ad" data-x="call" aria-label="اتصل ب' + (w || 'المتجر') + '">' + ic('phone', 20) + '</button>'; }
  function slide(t, go, amt) { return '<div class="ctaw"><div class="sld" data-s="' + go + '"><b class="f1">' + t + '</b>' + (amt ? '<span class="mo ca">' + amt + '</span>' : '') + '<span class="slv">' + ic('chev', 18) + ic('chev', 18) + '</span><button class="knb" data-x="slh" aria-label="اسحب: ' + t + '">' + ic('arrow', 24) + '</button></div></div>'; }
  function swap(a) { return a.pay === 'cash' ? '<div class="wb pl0 swp"><span class="sv0"><small>تدفع للمتجر</small><b class="n">' + m2(a.give) + '</b></span><span class="sar">' + ic('arrow', 20) + '</span><span class="sv0"><small>تأخذ من الزبون</small><b class="n">' + m2(a.take) + '</b></span></div>' : '<div class="wb pl0 px1 swp"><span class="pd">' + ic('wallet', 22) + '</span><span class="f1 pn"><b>مدفوع من المحفظة</b><small>لا تدفع ولا تأخذ نقداً</small></span></div>'; }
  function way(m, h) {
    var d = m === 'store' ? 'M352 498L272 496L208 481A15 15 0 0 1 187 455L47 383' : 'M47 383L187 455A15 15 0 0 0 208 481L272 496L352 498', done = m === 'store' ? 33 : 52, c = m === 'store' ? 'left:240px;top:488px;transform:rotate(283deg)' : '';
    return '<div class="mp" style="height:' + h + 'px"><div class="mpi">' + img('map-light-home', 'ml') + img('map-dark-home', 'md') + '<svg viewBox="0 0 430 932" class="rte"><path class="r0" d="' + d + '"/><path class="r9" pathLength="100" style="stroke-dasharray:' + done + ' 200" d="' + d + '"/></svg><span class="mk ms' + (m === 'store' ? ' tg' : '') + '">' + ic('shop', 17) + '</span>' + (m === 'store' ? '' : '<span class="mk mh">' + xm(17) + '</span>') + '<span class="mcar" style="' + c + '">' + img('car-top') + '</span></div></div>';
  }
  // المهمّة: خريطةٌ كاملة، وشريطٌ أعلى فيه الملاحة، وبطاقةٌ سوداء فيها من تذهب إليه وكم وزرٌّ واحد
  function mission(m, a, face, t, s, who, mny, btn, go, S) {
    return '<div class="fullm">' + way(m, 640) + '<div class="flt nvs"><div class="wb pl0"><span class="pd">' + ic(m === 'store' ? 'shop' : 'place', 22) + '</span><span class="f1 pn"><b>' + n(m === 'store' ? a.km : a.far) + ' كم</b><small>' + (m === 'store' ? 'يجهز ' + n(a.at) : 'طلب ' + n(a.no)) + '</small></span><button class="pb o" data-x="navg">' + ic('nav', 18) + 'الملاحة</button></div>' + hib(m === 'store' ? 'x' : 'help', m === 'store' ? 'leave' : 'fail', m === 'store' ? 'اترك الطلب' : 'تعذّر التسليم') + '</div></div>' +
      '<div class="sheet ink">' + (S.hold.length > 1 ? '<button class="twb" data-x="two">' + ic('box', 18) + 'معك طلبان' + ic('chev', 16) + '</button>' : '') + '<div class="iw">' + face + '<span class="f1 rt0"><b>' + t + '</b><small>' + s + '</small></span>' + call(who) + '</div><div class="im">' + mny + '</div><button class="cta o" data-x="' + go + '"><b class="f1">' + btn + '</b><span class="go">' + ic('check', 24) + '</span></button></div>';
  }
  function kpad() { return '<div class="kpp" dir="ltr">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, 'x'].map(function (d) { return d === '' ? '<span></span>' : d === 'x' ? '<button data-x="del" aria-label="امسح">' + ic('del', 26) + '</button>' : '<button class="n" data-x="key">' + d + '</button>'; }).join('') + '</div>'; }

  var Z = {};
  /* ——— الدخول ——— */
  function serv(S, soon) { return hd('خدماتي', { back: 'cap', act: '' }) + '<div class="sc tp svs"><button class="tm0' + (soon ? ' sn0' : '') + '" data-x="' + (soon ? 'soont' : 'intro') + '"><span class="tmx">' + bigx(100, 100, '<span class="nf pt shp">' + img('i-bag3') + '</span>') + '</span><span class="f1 rt0"><b class="en">Taxo Man</b><small>وصّل طلبات المتاجر بين رحلاتك</small></span>' + (soon ? '<span class="tag">قريباً</span>' : '<span class="go">' + ic('arrow', 20) + '</span>') + '</button><div class="g2x">' + [['card', 'الاشتراك'], ['chart', 'الأرباح'], ['wallet', 'المحفظة'], ['trips', 'المركبة والوثائق'], ['level', 'مهامّي'], ['cash', 'المستحقّات'], ['garage', 'المتجر والكراج'], ['help', 'الدعم']].map(function (a) { return '<button class="svt" data-x="othr"><span class="ri">' + ic(a[0], 20) + '</span><b>' + a[1] + '</b></button>'; }).join('') + '</div></div>'; }
  Z.serv = function (S) { return serv(S); };
  Z.soon = function (S) { return serv(S, 1); };
  function intro(S, b) { // b: ما يمنع الدخول الآن، بزرٍّ واحدٍ يحلّه
    var B1 = { debt: ['cash', 'عليك ' + money(OWE), 'سدّدها لتبدأ', 'سدّد الآن', 'debt'], sub: ['card', 'اشتراكك منتهٍ', 'يشمل الرحلات والتوصيل معاً', 'جدّد الاشتراك', 'subt'], ride: ['people', 'معك رحلة جارية', 'أكملها، ثم ابدأ التوصيل', 'عد إلى الرحلة', 'toride'] }[b];
    return '<div class="dim">' + serv(S) + '</div><div class="ask0"><div class="sheet isk"><div class="ihd"><div class="ix">' + bigx(100, 100, '<span class="nf pt shp">' + img('i-bag3') + '</span>', 'meet') + '</div><span class="rt0"><h2 class="en">Taxo Man</h2><small>وضع التوصيل</small></span><span class="f1"></span><button class="hib sk0" data-x="serv" aria-label="إغلاق">' + ic('x', 20) + '</button></div>' + (B1 ? '<div class="blk">' + '<span class="ri nw">' + ic(B1[0], 20) + '</span><span class="f1 rt0"><b>' + B1[1] + '</b><small>' + B1[2] + '</small></span></div>' : '') + '<div class="gp">' + row('card', 'اشتراكك نفسه', 'يشمل الرحلات والتوصيل') + row('people', 'وضع واحد في كل مرة', 'لا تصلك رحلات أثناء التوصيل') + row('cash', 'تدفع للمتجر وتأخذ من الزبون', 'أنت تحدد كم معك نقداً') + '</div>' + (B1 ? '<button class="cta" data-x="' + B1[4] + '"><b class="f1">' + B1[3] + '</b><span class="go">' + ic('arrow', 22) + '</span></button>' : '<button class="cta" data-x="start"><b class="f1">ابدأ التوصيل</b><span class="go">' + ic('arrow', 22) + '</span></button>') + '</div></div>';
  }
  Z.intro = function (S) { return intro(S); };
  Z.bdebt = function (S) { return intro(S, 'debt'); };
  Z.bsub = function (S) { return intro(S, 'sub'); };
  Z.bride = function (S) { return intro(S, 'ride'); };

  /* ——— الاستقبال ——— */
  Z.wait = function (S) {
    var d = day(S), c = S.cash;
    return chead('صافي التوصيل اليوم', net(d), many(d.length), S) + strip(1) + '<div class="sc tp"><div class="mpc"><div class="mp"><div class="mpi">' + img('map-light-home', 'ml') + img('map-dark-home', 'md') + '</div>' + (S.off ? '' : '<span class="rdr"><i></i><i></i></span>') + '<span class="mcar ct">' + img('car-top') + '</span></div><div class="mpt">' + (S.off ? '<b>أنت متوقف</b><button class="pb o" data-x="online">استقبل الطلبات</button>' : '<b>بانتظار أقرب طلب</b><span class="lvd"><i></i><i></i><i></i></span>') + '</div></div>' +
      (c ? '' : '<div class="blk">' + '<span class="ri nw">' + ic('wallet', 20) + '</span><span class="f1 rt0"><b>تصلك طلبات المحفظة فقط</b><small>قلت إنه لا نقد معك</small></span></div>') +
      '<div class="tls">' + tile('cash', 'معك للدفع', m2(c), 'cash') + tile('hist', 'طلبات اليوم', d.length, 'hist') + '</div></div>' + tabs('wait');
  };
  Z.off = function (S) { S.off = 1; return Z.wait(S); };
  Z.zero = function (S) { S.cash = 0; return Z.wait(S); };
  Z.cash = function (S) { return '<div class="dim">' + Z.wait(S) + '</div><div class="ask0"><div class="sheet isk"><div class="ihd"><span class="rt0"><h2>كم معك نقداً؟</h2><small>لا يصلك طلب ثمنه أكبر</small></span><span class="f1"></span><button class="hib sk0" data-x="wait" aria-label="إغلاق">' + ic('x', 20) + '</button></div><div class="stp lst0 csh"><button data-x="cm" aria-label="أقل">' + ic('minus', 22) + '</button><span class="lsv"><b class="n">' + m2(S.cash) + '</b><small>د.أ</small></span><button data-x="cp" aria-label="أكثر">' + ic('plus', 22) + '</button></div><div class="op csc" data-one="1">' + [0, 10, 20, 30, 50].map(function (v) { return '<button class="' + (v === S.cash ? 'on' : '') + '" data-x="cset" data-v="' + v + '"><b' + (v ? ' class="n">' + v : '>لا نقد') + '</b></button>'; }).join('') + '</div><div class="hint">' + ic('shield', 18) + 'أقصى حد ' + money(CAPN) + '</div><button class="cta" data-x="csave"><b class="f1">احفظ</b><span class="go">' + ic('check', 22) + '</span></button></div></div>'; };
  Z.net = function (S) { var a = A; return hd('طلب ' + n(a.no), { nob: 1 }) + '<div class="sc cn1">' + state(ic('x', 40), 'انقطع الإنترنت', 'أكمل طريقك، وبيانات الطلب محفوظة هنا.', 'أعد المحاولة', 'retry', 'cut') + '<div class="cd cap0"><span class="av">' + a.who[0] + '</span><span class="f1 rt0"><b>' + a.who + '</b><small>' + a.a1 + '<br>' + a.a2 + '</small></span>' + call('الزبون') + '</div><div class="cd tt"><div class="al nb"><span>تأخذ من ' + a.who + '</span>' + money(a.take) + '</div></div></div>'; };

  /* ——— العرض: ينفد الشريطان مع الوقت، ويُقرأ بلمحة ——— */
  function offer(S, a, chip) {
    return '<div class="ofr"><div class="hbg"></div>' + sb() + '<div class="hero oh"><div class="htx"><span class="heta"><i></i>' + chip + '</span><span class="olb">ربحك</span>' + big(a.win) + '</div>' + bigx(100, 100, '<span class="pt cntd"><b class="n">7</b></span>', 'drn') + '</div></div>' + swap(a) + '<div class="sc ofs"><div class="cd leg"><div class="lg"><span class="mk0">' + ic('shop', 19) + '</span><span class="f1 rt0"><b>' + a.st + '</b><small>' + a.sa + '</small></span><span class="kmx">' + (+a.km ? n(a.km) + '<small>كم</small>' : '<small>أنت عنده</small>') + '</span></div><div class="lg"><span class="mk0 o">' + xm(18) + '</span><span class="f1 rt0"><b>إلى الزبون</b><small>' + a.q + ' أصناف، يجهز ' + n(a.at) + '</small></span><span class="kmx">' + n(a.far) + '<small>كم</small></span></div></div></div>' +
      '<div class="ctaw ofb"><div class="tw"><button class="cno" data-x="no">ارفض</button><button class="cta o" data-x="yes"><b class="f1">اقبل</b><span class="go">' + ic('check', 26) + '</span></button></div>' + (a.pay === 'cash' ? '<button class="lnk" data-x="nocash">لا نقد كافياً معي</button>' : '') + '</div>';
  }
  Z.offer = function (S) { S.of = A; return offer(S, A, 'طلب نقدي'); };
  Z.offerw = function (S) { S.of = B; return offer(S, o('#4823', 'wallet', 'رنا', [['1-0-0', 2], ['1-1-0']], { st: 'مخبز الصباح للمعجنات والمناقيش الطازجة', sa: 'الدوار الثالث', fee: 0.75, at: '8:55', km: '1.2', far: '1.9' }), 'مدفوع'); };
  Z.offer2 = function (S) { S.of = B; return offer(S, B, 'على طريقك'); };

  /* ——— المتجر ——— */
  function sface(a) { return '<span class="pim">' + (a.st === 'مطعم الديوان' ? img('d-shawarma') : '<span class="nf">' + img('i-shop') + '</span>') + '</span>'; }
  Z.go = function (S) { var a = cur(S); return mission('store', a, sface(a), a.st, a.sa, 'المتجر', a.give ? '<span>تدفع للمتجر</span>' + big(a.give) : '<span>لا تدفع شيئاً</span><b>مدفوع</b>', 'وصلت إلى المتجر', 'store', S); };
  function pickup(S, ready) {
    var a = cur(S);
    return hd('', { back: 'go', act: '<button class="fst" data-x="leave">اترك الطلب</button>', hero: hero('<span class="n hno">' + a.no + '</span>', ready ? 'جاهز' : 'يجهز ' + n(a.at), bigx(ready ? 100 : 72, 0, dish(a), ready ? '' : 'pul1'), 'قل الرقم للمتجر') }) + pill(sface(a) + '<span class="f1 pn"><b>' + a.st + '</b><small>' + many2(a.q) + '</small></span><button class="pb" data-x="call">' + ic('phone', 18) + 'اتصل</button>') +
      '<div class="sc tp"><div class="cd lns kls">' + a.ls.map(function (l) { return '<button data-x="tick" class="ln"><span class="kq n">' + l.q + '</span><span class="f1 rt0"><b>' + l.it[0] + '</b>' + (l.x ? '<small class="kx">' + l.x + '</small>' : '') + '</span><span class="ck">' + ic('check', 15) + '</span></button>'; }).join('') + (a.note ? '<div class="knt">' + ic('note', 19) + '<b>' + a.note + '</b></div>' : '') + '</div></div>' +
      (ready ? slide(a.give ? 'دفعت واستلمت' : 'استلمت الطلب', 'drive', a.give ? n(m2(a.give)) + ' د.أ' : '') : '<div class="ctaw"><div class="wtg">' + ic('clock', 20) + '<b class="f1">ينتظر أن ينهيه المتجر</b>' + n('4:10') + '</div></div>');
  }
  function many2(q) { return q === 1 ? 'صنف واحد' : q === 2 ? 'صنفان' : q + ' أصناف'; }
  Z.store = function (S) { return pickup(S, 1); };
  Z.nready = function (S) { return pickup(S, 0); };
  Z.leave = function (S) { var a = cur(S); return '<div class="dim">' + Z.go(S) + '</div><div class="ask0"><div class="sheet isk ctr0">' + K.apart(img('i-bag3'), 'cut') + '<h2>تترك طلب ' + n(a.no) + '؟</h2><p>يذهب فوراً إلى كابتن آخر، ولا تدفع شيئاً.</p><button class="cta" data-x="back"><b class="f1">أكمل الطلب</b><span class="go">' + ic('arrow', 22) + '</span></button><button class="cta gh" data-x="left">اترك الطلب</button></div></div>'; };

  /* ——— الزبون ——— */
  Z.drive = function (S) { var a = cur(S); return mission('home', a, '<span class="av">' + a.who[0] + '</span>', a.who, a.a1 + '<br>' + a.a2, 'الزبون', a.take ? '<span>تأخذ من الزبون</span>' + big(a.take) : '<span>لا تأخذ شيئاً</span><b>مدفوع</b>', 'وصلت إلى الزبون', 'door', S); };
  function door(S, bad) {
    var a = cur(S);
    return hd(a.who, { back: 'drive', act: '<button class="fst" data-x="fail">تعذّر التسليم</button>', hero: hero(a.take ? 'خذ' : 'مدفوع', '', bigx(100, 74, dish(a), 'pul2'), a.take ? big(a.take) + '<span class="chg">من ' + a.who + '</span>' : 'سلّم الطلب فقط') }) + pill('<span class="cdl">' + (bad ? '<b>رمز خاطئ</b><small>' + (bad === 1 ? 'بقيت محاولتان' : 'بقيت محاولة') + '</small>' : '<b>رمز التسليم</b><small>من ' + a.who + '</small>') + '</span><div class="otp o4 n' + (bad ? ' bad0' : '') + '" dir="ltr"><b class="c"></b><b></b><b></b><b></b></div>', 'cdp') +
      '<div class="dbx">' + (a.take ? '<div class="chr" data-one="1"><small>كم أخذت؟</small><button class="on" data-x="pay" data-v="' + a.take + '">المبلغ</button>' + [10, 20, 50].filter(function (v) { return v > a.take; }).map(function (v) { return '<button class="n" data-x="pay" data-v="' + v + '">' + v + '</button>'; }).join('') + '</div>' : '') + kpad() + '</div>';
  }
  Z.door = function (S) { return door(S, S.bad || 0); };
  Z.wrong = function (S) { S.bad = 1; return door(S, 1); };
  Z.lock = function (S) { var a = cur(S); return hd(a.who, { back: 'drive', act: '<button class="fst" data-x="fail">تعذّر التسليم</button>' }) + '<div class="sc cn1">' + state(ic('phone', 40), 'التأكيد من هاتف ' + a.who, 'يفتح الزبون طلبه ويضغط «استلمت طلبي».', '', '') + '<div class="cd cap0"><span class="av">' + a.who[0] + '</span><span class="f1 rt0"><b>' + a.who + '</b><small>ثلاث محاولات خاطئة للرمز</small></span>' + call('الزبون') + '</div>' + (a.take ? '<div class="cd tt"><div class="al nb"><span>تأخذ من ' + a.who + '</span>' + money(a.take) + '</div></div>' : '') + '<div class="hint cen">' + ic('clock', 18) + 'ننتظر التأكيد' + '</div></div>'; };
  function sums4(a) { return '<div class="cd tt">' + (a.take ? '<div><span>أخذت من ' + a.who + '</span>' + money(a.take) + '</div><div><span>دفعت للمتجر</span>' + money(a.give) + '</div>' : '<div><span>أجرة التوصيل</span>' + money(a.fee) + '</div>') + '<div><span>حصة TAXO</span>' + money(a.owed) + '</div><div class="al"><span>ربحك</span>' + money(a.win) + '</div></div>'; }
  Z.done = function (S) { var a = S.last || A, d = S.last ? day(S) : [A].concat(DAY); return hd('طلب ' + n(a.no), { nob: 1, hero: hero('سُلّم', '', bigx(100, 100, dish(a), 'meet'), '<span class="dwn">' + big(a.win) + '</span><span class="chg">ربحك</span>') }) + pill('<span class="pd">' + ic('chart', 22) + '</span><span class="f1 pn"><b>صافي اليوم</b><small>' + many(d.length) + '</small></span><span class="mo bigm">' + n(m2(net(d))) + ' د.أ</span>', 'px1') + '<div class="sc tp">' + sums4(a) + (a.pay === 'wallet' ? '<div class="hint">' + ic('wallet', 18) + 'وصل ربحك إلى محفظتك' + '</div>' : '') + '</div>' + cta(S.hold.length ? 'إلى الطلب الثاني' : 'الطلب التالي', S.hold.length ? 'nexto' : 'wait'); };
  var WHY = ['لا يردّ', 'لا أحد في العنوان', 'رفض الاستلام', 'ليس معه الثمن', 'العنوان خاطئ', 'تعذّر الوصول', 'سبب آخر'];
  Z.fail = function (S) { var a = cur(S), ok = S.why != null && S.ph; return hd('تعذّر التسليم', { back: 'back' }) + '<div class="sc tp">' + sec('ما السبب؟') + '<div class="op wr" data-one="1">' + WHY.map(function (w, i) { return '<button class="' + (S.why === i ? 'on' : '') + '" data-x="why" data-v="' + i + '"><b>' + w + '</b></button>'; }).join('') + '</div>' + (S.why === 6 ? '<label class="fd one"><input type="text" placeholder="اكتب السبب" aria-label="السبب"></label>' : '') + sec('صورة المكان') + '<button class="shot' + (S.ph ? ' ok' : '') + '" data-x="snap">' + (S.ph ? img('map-light-home', 'phs') + '<span class="oks">' + ic('check', 22) + '</span><b>التُقطت 9:20</b>' : '<span class="ri nw">' + ic('cam', 22) + '</span><b>التقط صورة</b><small>تحميك عند المراجعة</small>') + '</button><div class="hint">' + ic('shield', 18) + 'لا يُخصم منك شيء الآن' + '</div></div>' + cta('أرسل إلى المشرف', 'send', '', ok ? '' : 'off'); };
  Z.review = function (S) { var a = S.rv || A; return hd('طلب ' + n(a.no), { back: 'wait' }) + '<div class="sc cn1">' + state(ic('shield', 40), 'البلاغ عند المشرف', 'أبقِ الطلب معك حتى يقرّر، وتابع عملك.', '', '') + '<div class="cd tt"><div><span>السبب</span><b>' + WHY[S.why == null ? 0 : S.why] + '</b></div>' + (a.give ? '<div><span>دفعت للمتجر</span>' + money(a.give) + '</div>' : '') + '<div class="al"><span>القرار قبل</span>' + n('9:50') + '</div></div></div>' + cta('أكمل العمل', 'wait'); };
  Z.two = function (S) { var l = S.hold.length > 1 ? S.hold : [A, B]; return hd('معك طلبان', { back: 'back' }) + '<div class="sc tp">' + l.map(function (a, i) { return '<button class="cd lv oc ' + (i ? 'way' : 'new') + '" data-x="pickd" data-v="' + a.no + '"><span class="lvx">' + bigx(100, i ? 20 : 55, dish(a)) + '</span><span class="f1 rt0"><b>' + a.who + '</b><small>' + n(a.no) + '، ' + n(a.far) + ' كم</small><span class="tm"><i></i>' + (a.take ? 'تأخذ ' + n(m2(a.take)) : 'مدفوع') + '</span></span><span class="go">' + ic('arrow', 20) + '</span></button>'; }).join('') + '<div class="hint cen">' + ic('place', 18) + 'الأقرب إلى طريقك أولاً' + '</div></div>'; };

  /* ——— المال ——— */
  function hrow(a) { return '<button class="ln" data-x="old" data-v="' + a.no + '"><span class="ri">' + ic(a.pay === 'cash' ? 'cash' : 'wallet', 20) + '</span><span class="f1 rt0"><b>' + a.st + '</b><small>' + n(a.no) + '، ' + n(a.t || '9:14') + '</small></span><span class="am up n">+' + m2(a.win) + '</span><span class="cv">' + ic('chev', 18) + '</span></button>'; }
  Z.hist = function (S) { var d = day(S), c = net(d.filter(function (a) { return a.pay === 'cash'; })); return chead('صافي التوصيل اليوم', net(d), many(d.length), S) + '<div class="wb tbw">' + seg([ic('people', 19) + 'رحلات', ic('bag', 19) + 'توصيل'], 1, ['toride', 'none']) + '</div><div class="sc tp"><div class="cd sum0"><span><b class="n">' + m2(c) + '</b><small>نقداً معك</small></span><span><b class="n">' + m2(net(d) - c) + '</b><small>في محفظتك</small></span></div><div class="cd lns">' + d.map(hrow).join('') + '</div></div>' + tabs('hist'); };
  Z.old = function (S) { var a = S.old || DAY[1]; return hd('طلب ' + n(a.no), { back: 'hist', hero: hero('سُلّم', '', bigx(100, 100, dish(a)), 'اليوم ' + n(a.t || '9:14')) }) + pill(sface(a) + '<span class="f1 pn"><b>' + a.st + '</b><small>' + many2(a.q) + '، ' + (a.pay === 'cash' ? 'نقداً' : 'محفظة') + '</small></span>', 'px1') + '<div class="sc tp">' + sums4(a) + row('help', 'مشكلة في هذا الطلب', 'يصل إلى الدعم مع رقمه', '', 'hlp') + '</div>'; };
  Z.debt = function (S) { return hd('مستحقات التوصيل', { back: 'back', hero: '<div class="bal"><small>عليك</small><div><b class="n">' + m2(OWE) + '</b><span>د.أ</span></div></div>' }) + pill('<span class="pd">' + ic('wallet', 22) + '</span><span class="f1 pn"><b>محفظتك</b><small>تكفي للسداد كله</small></span><span class="mo bigm">' + n(m2(WAL)) + ' د.أ</span>', 'px1') + '<div class="sc tp"><div class="cd lns">' + DEBT.map(function (d) { return '<div class="ln"><span class="ri">' + ic(d[3], 20) + '</span><span class="f1 rt0"><b>' + d[0] + '</b><small>' + d[1] + '</small></span>' + money(d[2]) + '</div>'; }).join('') + '</div>' + row('cash', 'سدّد بحوالة', 'من صفحة المستحقّات', '', 'wire') + '</div>' + cta('سدّد من محفظتي', 'paid', n(m2(OWE)) + ' د.أ'); };
  Z.paid = function (S) { return hd('مستحقات التوصيل', { nob: 1 }) + '<div class="sc cn0">' + state(ic('check', 44), 'لا دين عليك', 'سُدّد ' + n(m2(OWE)) + '، وبقي في محفظتك ' + n(m2(WAL - OWE)) + ' د.أ', '', '', 'tog') + '</div>' + cta('ابدأ التوصيل', 'start'); };

  var TOAST = { navg: 'تُفتح خريطة الملاحة إلى المكان', call: 'يُفتح الاتصال', othr: 'كما هي في تطبيق الكابتن اليوم', acc: 'حسابك كما هو في تطبيق الكابتن', lvl: 'مستواك كما هو في تطبيق الكابتن', earn: 'أرباح الرحلات والتوصيل معاً', cap: 'رئيسية الكابتن', subt: 'تُفتح صفحة الاشتراك', soont: 'Taxo Man قريباً', wire: 'تُفتح صفحة المستحقّات', hlp: 'محادثة الدعم', slh: 'اسحب إلى اليسار لتؤكّد', retry: 'ما زال الإنترنت مقطوعاً' };
  function mount(r, start) {
    if (r.__x) return; r.__x = 1; var px = r.querySelector('.px'), hist = [], now = null, tm = [], iv = 0, S = r.__S = { cash: CASH, hold: [], dn: [], live: r.classList.contains('flow') };
    function toast(t) { var e = r.querySelector('.toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e.__t); e.__t = setTimeout(function () { e.classList.remove('on'); }, 1900); }
    function later(f, ms) { tm.push(setTimeout(f, ms)); }
    function go(id, back) {
      tm.forEach(clearTimeout); tm = []; clearInterval(iv); if (!back && now && now !== id) hist.push(now);
      now = id; S.nc = null; px.innerHTML = Z[id](S); px.className = 'scr px s-' + id; px.classList.remove('sl'); void px.offsetWidth; px.classList.add('sl');
      if (/^offer/.test(id)) { var c = px.querySelector('.cntd b'), s = 7; iv = setInterval(function () { s--; if (s < 1) { if (S.live) { clearInterval(iv); toast('ذهب العرض إلى كابتن آخر'); hist = []; go(S.hold.length ? 'store' : 'wait', 1); return; } s = 7; } c.textContent = s; }, 1000); }
      if (S.live && id === 'wait' && !S.off && !S.hold.length && !S.dn.length) later(function () { go('offer', 1); }, 4200);
      if (S.live && id === 'store' && !S.b2 && cur(S) === A) later(function w() { if (dr) { later(w, 1500); return; } S.b2 = 1; go('offer2', 1); }, 7000);
      if (S.live && id === 'lock') later(function () { toast(cur(S).who + ': وصل تأكيد الاستلام'); deliver(); }, 5200);
    }
    function deliver() { var a = cur(S); S.hold = S.hold.filter(function (b) { return b !== a; }); S.dn.unshift(a); S.last = a; S.bad = 0; hist = []; now = null; go('done'); }
    function pay(b) { var a = cur(S), v = +b.dataset.v, e = px.querySelector('.chg'); [].forEach.call(b.parentNode.querySelectorAll('button'), function (c) { c.classList.toggle('on', c === b); }); e.innerHTML = v > a.take ? 'أعِد ' + n(m2(v - a.take)) : 'من ' + a.who; }
    function cset(v) { S.nc = Math.max(0, Math.min(CAPN, v)); px.querySelector('.csh .lsv b').textContent = m2(S.nc); [].forEach.call(px.querySelectorAll('.csc button'), function (c) { c.classList.toggle('on', +c.dataset.v === S.nc); }); }
    function act(a, b) {
      if (a === 'back') { var p = hist.pop(); go(p || 'wait', 1); }
      else if (a === 'none') return;
      else if (a === 'theme') { var d = r.classList.contains('dark'); r.classList.toggle('dark', !d); r.classList.toggle('light', d); }
      else if (a === 'online') { S.off = S.off ? 0 : 1; toast(S.off ? 'توقفت، ولا تصلك طلبات' : 'عدت إلى الاستقبال'); go(now === 'off' ? 'wait' : now, 1); }
      else if (a === 'toride') { if (S.hold.length) toast('سلّم ما معك أولاً'); else { hist = []; toast('عدت إلى وضع الركاب'); go('serv', 1); } }
      else if (a === 'start') { hist = []; S.off = 0; toast('أنت الآن Taxo Man'); go('wait', 1); }
      else if (a === 'cm' || a === 'cp') cset((S.nc == null ? S.cash : S.nc) + (a === 'cp' ? 5 : -5));
      else if (a === 'cset') cset(+b.dataset.v);
      else if (a === 'csave') { S.cash = S.nc == null ? S.cash : S.nc; S.nc = null; toast('حُفظ'); hist = []; go('wait', 1); }
      else if (a === 'no') { hist = []; toast('رُفض العرض'); go(S.hold.length ? 'store' : 'wait', 1); }
      else if (a === 'nocash') { hist = []; toast('لا يُحسب عليك رفضاً'); go('cash', 1); }
      else if (a === 'yes') { S.hold.push(S.of); hist = []; now = null; if (S.hold.length > 1) { toast('أضيف إلى طريقك'); go('store', 1); } else { S.o = S.of; toast('الطلب لك'); go('go'); } }
      else if (a === 'left') { S.hold = S.hold.filter(function (x) { return x !== cur(S); }); S.o = S.hold[0] || null; hist = []; toast('ذهب الطلب إلى كابتن آخر'); go(S.o ? 'store' : 'wait', 1); }
      else if (a === 'tick') b.classList.toggle('on');
      else if (a === 'drive' && now === 'store') { var c0 = cur(S), nx = S.hold.filter(function (x) { return x !== c0 && !x.up; })[0]; c0.up = 1; toast(c0.give ? 'دفعت ' + m2(c0.give) + ' واستلمت' : 'استلمت الطلب'); if (nx) { S.o = nx; go('store', 1); } else { S.o = S.hold[0] || c0; hist = []; go('drive', 1); } }
      else if (a === 'pickd') { S.o = [A, B].filter(function (x) { return x.no === b.dataset.v; })[0]; go('drive'); }
      else if (a === 'nexto') { S.o = S.hold[0]; hist = []; go('drive', 1); }
      else if (a === 'pay') pay(b);
      else if (a === 'key') { var q = px.querySelectorAll('.otp b'), i = 0; while (i < 4 && q[i].textContent) i++; if (i > 3) return; q[i].textContent = b.textContent; q[i].classList.remove('c'); if (q[i + 1]) q[i + 1].classList.add('c'); else later(function () { var t = [].map.call(q, function (e) { return e.textContent; }).join(''); if (t === cur(S).code) deliver(); else { S.bad = (S.bad || 0) + 1; go(S.bad > 2 ? 'lock' : 'door', 1); } }, 320); }
      else if (a === 'del') { var u = px.querySelectorAll('.otp b'), j = 3; while (j >= 0 && !u[j].textContent) j--; if (j >= 0) { u[j].textContent = ''; [].forEach.call(u, function (c, z) { c.classList.toggle('c', z === j); }); } }
      else if (a === 'why') { S.why = +b.dataset.v; go('fail', 1); }
      else if (a === 'snap') { S.ph = S.ph ? 0 : 1; go('fail', 1); }
      else if (a === 'send') { if (S.why == null || !S.ph) { toast(S.why == null ? 'اختر السبب أولاً' : 'صوّر المكان أولاً، الصورة تحميك'); return; } var c1 = cur(S); S.rv = c1; S.hold = S.hold.filter(function (x) { return x !== c1; }); S.o = S.hold[0] || null; hist = []; go('review', 1); S.ph = 0; }
      else if (a === 'old') { S.old = day(S).concat([A]).filter(function (x) { return x.no === b.dataset.v; })[0]; go('old'); }
      else if (TOAST[a]) toast(TOAST[a]);
      else if (Z[a]) { if (a === 'wait' && S.hold.length && now !== 'cash') { S.o = S.hold[0]; go('drive', 1); } else go(a, a === 'wait'); }
    }
    r.__go = go; r.__act = act;
    r.addEventListener('click', function (ev) { var b = ev.target.closest('[data-x]'); if (b && r.contains(b)) act(b.dataset.x, b); });
    // السحبُ إلى اليسار يؤكّد الدفعَ والاستلام، ولا تكفي لمسةٌ عابرة
    var dr = null;
    r.addEventListener('pointerdown', function (ev) { var k0 = ev.target.closest('.knb'); if (!k0) return; var b = k0.parentNode; dr = { k: k0, b: b, x: ev.clientX, m: b.offsetWidth - k0.offsetWidth - 12, d: 0 }; k0.style.transition = 'none'; ev.preventDefault(); });
    window.addEventListener('pointermove', function (ev) { if (!dr) return; var z = dr.b.getBoundingClientRect().width / dr.b.offsetWidth; dr.d = Math.max(0, Math.min(dr.m, (dr.x - ev.clientX) / z)); dr.k.style.transform = 'translateX(' + -dr.d + 'px)'; dr.b.style.setProperty('--p', dr.d / dr.m); });
    ['pointerup', 'pointercancel'].forEach(function (e) { window.addEventListener(e, function () { if (!dr) return; var d = dr; dr = null; d.k.style.transition = ''; if (d.d > d.m * .7) act(d.b.dataset.s, d.b); else { d.k.style.transform = ''; d.b.style.setProperty('--p', 0); } }); });
    if (/^(go|store|nready|leave|drive|door|wrong|lock|fail)$/.test(start)) { S.hold = [A]; S.o = A; } if (start === 'two' || start === 'offer2') S.hold = start === 'two' ? [A, B] : [A]; if (start === 'fail') S.why = 0; if (start === 'lock') S.bad = 3;
    r.classList.add('now'); go(start); setTimeout(function () { r.classList.remove('now'); }, 60);
  }
  function html() { return '<section class="scr px"></section><div class="toast"></div>'; }
  return { html: html, mount: mount, Z: Z, sums: { all: [A, B].concat(DAY).map(function (a) { return [a.no, a.take - a.give, a.pay === 'cash' ? a.win + a.owed : 0]; }), a: A.sub, take: A.take, day: net(DAY), owe: OWE } };
})();
