// سطرُ «طريق الهدية» بنصوصه — الرسمُ في `ui/GiftRoad` والأرقامُ من `useGiftRoad`.

import { GiftRoad, useUi } from '@taxo/ui';

import { type GiftView, giftNumber } from './useGiftRoad';

export function GiftRoadRow({ gift, onPress }: { gift: GiftView; onPress: () => void }) {
  const ui = useUi();
  const { stage, progress, short, item } = gift.road;
  const title =
    stage === 'none'
      ? ui.pick('اختر هديتك', 'Choisissez votre cadeau')
      : stage === 'way'
        ? ui.pick('في الطريق إلى هديتك', 'En route vers votre cadeau')
        : stage === 'near'
          ? ui.pick('اقتربت من هديتك', 'Vous y êtes presque')
          : stage === 'done'
            ? ui.pick('وصلت إلى هديتك', 'Votre cadeau est là')
            : item?.state === 'sold_out'
              ? ui.pick('نفدت هذه الهدية', 'Cadeau épuisé')
              : ui.pick('هديتك غير متاحة الآن', 'Cadeau indisponible');
  const cta = stage === 'none' ? ui.pick('اختر', 'Choisir') : stage === 'done' ? ui.pick('استبدلها الآن', 'L’obtenir') : stage === 'out' ? ui.pick('اختر غيرها', 'En choisir un autre') : null;
  const points = ui.pick('نقطة', 'points');
  return (
    <GiftRoad
      stage={stage}
      progress={progress}
      title={title}
      cta={cta}
      left={stage === 'way' || stage === 'near' ? { before: ui.pick('بقي', 'Reste'), number: giftNumber(short), after: points } : null}
      gained={gift.gained > 0 ? `+${giftNumber(gift.gained)}` : null}
      label={`${title}${item ? `، ${item.name}` : ''}${short > 0 && item ? `، ${ui.pick('بقي', 'Reste')} ${giftNumber(short)} ${points}` : ''}`}
      onPress={onPress}
      testID="home-gift-road"
    />
  );
}
