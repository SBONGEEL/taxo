package ly.tajora.legacy;

/**
 * <b>ضابطُ الخصائص السريعُ نفسُه</b> — React Native تبحث عنه باسم المدير ({@code <المدير>$$PropsSetter})، وما لا ضابطَ له تُضبط خصائصُه بالانعكاس، وهو أبطأ
 * على كلِّ عنصرٍ في كلِّ شاشة. ومديرُنا لا يضيف خاصّيّة، فضابطُ الأصل ضابطُه.
 */
public class SafeViewManager$$PropsSetter extends com.facebook.react.views.view.ReactViewManager$$PropsSetter {}
