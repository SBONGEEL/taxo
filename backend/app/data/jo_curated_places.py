"""**أماكنُ الأردن بأسمائها الشعبيّة** (أمرُ المالك ١٩/١٢ «خريطة الأردن» §٢-أ، وبلاغُ راكبةٍ من مرج الحمام).

**ما تضيفه**: أحياءُ عمّان وأطرافُها ودوّاراتُها الكبرى **بالاسم الذي يكتبه الناس وتهجئاته** — «مرج الحمّام»، «Marj Elhamam»، «الدوار
السايع»، «7th circle» — صفوفاً في `map_places` (`source = osm`) تتقدّم نتائجَ البحث حين تطابق (`map_places.fuzzy_search`)، **ولا تُرسم**
على الخريطة (المستوردُ لا يُرسم، §٧١-ح/٤). **ويملكها المالكُ بعدها من «الأماكن» في اللوحة**: يعدّل الاسمَ والأسماءَ البديلة ويخفي.

**المصدرُ**: كلُّ صفٍّ عنصرٌ في OpenStreetMap بمعرّفه (`osm_ref`) وموقعِه منه — مستخرجُ Geofabrik للأردن ١٩/١٢، **ODbL 1.0** (استعمالٌ
تجاريٌّ بشرط الإسناد، والإسنادُ «© OpenStreetMap contributors» ظاهرٌ في التطبيقين أصلاً). **والاسمُ الأوّل والبدائلُ** من OSM
(`name` و`name:en` و`alt_name`) **وتهجئاتٌ شائعةٌ كتبناها** — همزةٌ وتاءٌ مربوطةٌ و«منطقة» ولاتينيّةٌ بأكثر من وجه.

**ولا يُكتب فوق صفٍّ قائم**: الترحيلةُ تُدرج ما ليس أصلُه في القاعدة وحدَه (`ON CONFLICT (osm_ref) DO NOTHING`).
"""

from __future__ import annotations

#: (osm_ref, name_ar, name_en, category, lat, lng, aliases)
JO_CURATED: list[tuple[str, str, str | None, str, float, float, tuple[str, ...]]] = [
    # ── أحياءُ عمّان وأطرافُها — أوّلُها ما في البلاغ
    ("node/4064715581", "مرج الحمام", "Marj Al-Hamam", "neighborhood", 31.90165, 35.85175,
     ("منطقة مرج الحمام", "مرج الحمّام", "مرج حمام", "Marj Al Hamam", "Marj Elhamam", "Marj El Hamam", "Marj Alhamam")),
    ("node/7528884902", "ناعور", "Naour", "neighborhood", 31.87041, 35.82020, ("منطقة ناعور", "Na'ur", "Naur", "Naour")),
    ("node/798906606", "البنيات الجنوبية", "Al Bunayyat", "neighborhood", 31.88333, 35.88333,
     ("البنيات", "البنيات الجنوبي", "Bunayyat", "Al Bnayyat", "Bnayyat")),
    ("node/7529971606", "البنيات الشمالي", "North Bunayyat", "neighborhood", 31.89161, 35.88683, ("البنيات الشمالية",)),
    ("node/798899785", "طبربور", "Tabarbour", "neighborhood", 32.00306, 35.94722, ("Tabarboor", "Tabarbor")),
    ("node/4267496190", "أبو نصير", "Abu Nseir", "neighborhood", 32.05200, 35.88055,
     ("ابو نصير", "منطقة أبو نصير", "Abu Nuseir", "Abu Nsair", "Abu Nusair")),
    ("node/1923515191", "شفا بدران", "Shafa Badran", "neighborhood", 32.04016, 35.90721, ("Shafabadran",)),
    ("node/7529873448", "خلدا", "Khalda", "neighborhood", 31.99006, 35.84485, ("خلدة", "Khilda")),
    ("node/4268898426", "تلاع العلي", "Tla' Al-Ali", "neighborhood", 32.00889, 35.86514, ("تلاع علي", "Tlaa Al Ali", "Tla Al Ali")),
    ("node/7537653776", "الجبيهة", "Al-Jubeiha", "neighborhood", 32.01890, 35.88193, ("الجبيها", "جبيهة", "Jubeiha", "Jubaiha")),
    ("node/799014302", "صويلح", "Sweileh", "neighborhood", 32.02500, 35.83806, ("منطقة صويلح", "سويلح", "Swaileh", "Suwaylih")),
    ("node/7537470429", "ماركا", "Marka", "neighborhood", 31.97772, 35.98015, ("منطقة ماركا",)),
    ("node/802869352", "سحاب", "Sahab", "neighborhood", 31.87867, 36.00431, ("Sahab",)),
    ("node/798906612", "القويسمة", "Al-Quwaysimah", "neighborhood", 31.91667, 35.95000,
     ("منطقة القويسمة", "القويسمه", "Quweismeh", "Qweismeh")),
    ("node/802869174", "اليادودة", "Al-Yadudah", "neighborhood", 31.85000, 35.91667, ("اليادوده", "Yadoudeh")),
    ("node/802863314", "أم السماق", "Um Al-Summaq", "neighborhood", 31.98333, 35.85000, ("ام السماق", "Umm Al Summaq")),
    ("node/2859219638", "دابوق", "Dabouq", "neighborhood", 31.98806, 35.81130, ("Dabuq",)),
    ("node/996191784", "الصويفية", "Sweifieh", "neighborhood", 31.95837, 35.86388, ("الصويفيه", "Swefieh", "Sweifiyeh")),
    ("node/8867005838", "عبدون", "Abdoun", "neighborhood", 31.94883, 35.89266, ("Abdon",)),
    ("node/5628209417", "الشميساني", "Shmeisani", "neighborhood", 31.97348, 35.89688, ("Shmaisani", "Shmesani")),
    ("node/4013679418", "جبل اللويبدة", "Jabal Al-Weibdeh", "neighborhood", 31.95571, 35.92786, ("اللويبدة", "اللويبده", "Weibdeh")),
    ("node/4013679415", "العبدلي", "Abdali", "neighborhood", 31.95932, 35.91875, ("Al Abdali",)),
    ("node/5628210121", "جبل عمان", "Jabal Amman", "neighborhood", 31.95071, 35.92147, ("جبل عمّان",)),
    ("node/5628209418", "البيادر", "Bayader", "neighborhood", 31.94685, 35.83875, ("بيادر وادي السير", "Bayader Wadi Al Seer")),
    ("node/4267499255", "وادي السير", "Wadi Al-Seer", "neighborhood", 31.95459, 35.82992, ("منطقة وادي السير", "Wadi As Sir")),
    ("node/7489174028", "المقابلين", "Al-Muqabalain", "neighborhood", 31.89626, 35.90412, ("منطقة المقابلين", "Moqabalein")),
    ("node/7529892953", "الهاشمي الشمالي", "Hashmi Al-Shamali", "neighborhood", 31.97026, 35.95890, ("الهاشمي",)),
    ("way/1548190878", "أبو علندا", "Abu Alandah", "neighborhood", 31.90316, 35.96467, ("ابو علندا", "Abu Alanda")),
    ("node/802870056", "الرصيفة", "Russeifa", "neighborhood", 32.01750, 36.04346, ("الرصيفه", "Rusaifa")),
    ("node/798869918", "الموقر", "Al-Muwaqqar", "neighborhood", 31.81310, 36.10846, ("Muwaqar",)),
    ("node/799014327", "عين الباشا", "Ain Al-Basha", "neighborhood", 32.06000, 35.83083, ("Ain Basha",)),
    ("node/9092799871", "مخيم البقعة", "Baqa'a Camp", "neighborhood", 32.07313, 35.84304, ("البقعة", "البقعه", "Baqaa")),
    ("node/802856920", "الفحيص", "Fuheis", "neighborhood", 32.00974, 35.76898, ("Fuhays",)),
    ("node/802856701", "ماحص", "Mahis", "neighborhood", 31.98333, 35.76667, ("Mahes",)),
    # ── دوّاراتُ عمّان — بالاسم والرقم وتهجئته
    ("way/151463243", "الدوار الأول", "1st Circle", "landmark", 31.95071, 35.92299, ("الدوار الاول", "دوار الأول", "first circle")),
    ("way/151190242", "الدوار الثاني", "2nd Circle", "landmark", 31.95155, 35.91568,
     ("الدوار التاني", "دوار الثاني", "second circle", "ميدان وصفي التل")),
    ("way/151190285", "الدوار الثالث", "3rd Circle", "landmark", 31.95371, 35.91037, ("دوار الثالث", "third circle")),
    ("way/39607558", "الدوار الرابع", "4th Circle", "landmark", 31.95599, 35.89623, ("دوار الرابع", "fourth circle")),
    ("node/4609269790", "الدوار الخامس", "5th Circle", "landmark", 31.96068, 35.88053, ("دوار الخامس", "fifth circle")),
    ("way/404199205", "الدوار السابع", "7th Circle", "landmark", 31.95938, 35.85761, ("الدوار السايع", "دوار السابع", "seventh circle")),
    ("way/39602938", "الدوار الثامن", "8th Circle", "landmark", 31.95635, 35.84724, ("دوار الثامن", "eighth circle")),
    ("way/151305018", "دوار الداخلية", "Al-Dakhiliyah Circle", "landmark", 31.97320, 35.90942, ("دوار الداخليه", "Interior Circle")),
    ("way/40306760", "دوار المدينة الرياضية", "Sports City Circle", "landmark", 31.98540, 35.89766, ("دوار المدينه الرياضيه",)),
    ("way/40117792", "دوار الواحة", "Al-Waha Circle", "landmark", 31.99109, 35.86829, ("دوار الواحه",)),
    ("way/149966696", "دوار الكيلو", "Al-Kilo Circle", "landmark", 31.97457, 35.86542, ()),
    ("way/149881272", "دوار الشعب", "Al-Sha'ab Circle", "landmark", 31.97343, 35.83890, ()),
    ("way/149867780", "دوار خلدا", "Khalda Circle", "landmark", 31.99470, 35.83035, ("دوار خلدة",)),
    ("way/153915076", "دوار المعارف", "Al-Maarif Circle", "landmark", 31.99007, 35.84490, ("دوّار المعارف",)),
    ("way/98221466", "دوار الكمالية", "Al-Kamaliyah Circle", "landmark", 32.02881, 35.82584, ("دوار الكماليه",)),
    ("way/416547108", "دوار صويلح", "Sweileh Circle", "landmark", 32.02196, 35.84383, ("دوار سويلح",)),
    ("way/150834559", "دوار الأميرة بسمة", "Princess Basmah Circle", "landmark", 32.03738, 35.86499, ("دوار الاميرة بسمة",)),
    ("way/150411286", "دوار عبدون", "Abdoun Circle", "landmark", 31.94886, 35.89253, ("دوّار عبدون",)),
    ("way/302778831", "دوار الشميساني", "Shmeisani Circle", "landmark", 31.96452, 35.90047, ()),
    ("node/3983238893", "دوار الرابية", "Rabieh Circle", "landmark", 31.97412, 35.88413, ("دوار الرابيه",)),
    ("node/4268847714", "دوار المشاغل", "Al-Mashaghel Circle", "landmark", 31.99332, 35.93004, ()),
    ("node/6643944963", "دوار الجمرك", "Al-Jumruk Circle", "landmark", 31.90074, 35.93798, ("Customs Circle",)),
    ("way/958939318", "دوار باريس", "Paris Circle", "landmark", 31.95578, 35.92793, ("ساحة باريس", "Paris Square")),
    ("way/150240259", "دوار القيسية", None, "landmark", 31.93992, 35.90756, ("دوار القيسيه",)),
    ("way/707333003", "دوار الأشرفية", None, "landmark", 31.93835, 35.93320, ("دوار الاشرفيه",)),
    ("way/160288973", "دوار جويعد", "Jwaed Roundabout", "landmark", 31.90385, 35.90173, ()),
    ("way/156738534", "دوار الشوابكة", None, "landmark", 31.90731, 35.84764, ("دوار الشوابكه",)),
    ("way/1071859807", "دوار فراس", "Firas Circle", "landmark", 31.96747, 35.91778, ()),
    ("node/4403016889", "دوار ناعور", "Na'ur Circle", "landmark", 31.87858, 35.83124, ()),
    ("way/1496672625", "دوار الحويان", None, "landmark", 31.90025, 35.93294, ()),
]
