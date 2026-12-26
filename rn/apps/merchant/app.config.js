// **«TAXO MERCHANT» — تطبيقُ المتجر والمطعم** (أمرُ المالك ٢٥/١٢). تطبيقٌ واحد: على الهاتف حسابُ صاحب المتجر، وعلى جهاز
// الكاشير العريض شاشةُ الطلبات والطباعة. فالاتّجاهُ يُقرَّر عند الفتح لا هنا (`modules/taxo-cashier`).
const deliveryConfig = require('../../packages/delivery/tools/expo-config');

module.exports = deliveryConfig({ name: 'TAXO Merchant', slug: 'taxo-merchant-rn', id: 'ly.tajora.merchant.rn', orientation: 'default' });
