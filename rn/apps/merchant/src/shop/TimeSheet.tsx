// **اختيارُ وقت** — كلَّ نصف ساعة، والمختارُ ظاهرٌ حين تُفتح الورقة.
import { useEffect, useRef } from 'react';
import { FlatList, StyleSheet } from 'react-native';
import { Sheet } from '@taxo/ui';

import { Choice } from '@taxo/delivery/kit/fields';

import { HALVES, hourText } from './hours';

const TALL = 58;

export function TimeSheet({ title, value, onPick, onClose }: { title: string | null; value: string; onPick: (time: string) => void; onClose: () => void }) {
  const list = useRef<FlatList<string>>(null);
  const at = Math.max(0, HALVES.indexOf(value));
  const open = title !== null;
  useEffect(() => {
    if (!open) return;
    const wait = setTimeout(() => list.current?.scrollToIndex({ index: at, viewPosition: 0.4, animated: false }), 60);
    return () => clearTimeout(wait);
  }, [at, open]);
  return (
    <Sheet open={open} onClose={onClose} title={title ?? undefined} testID="time-sheet">
      <FlatList
        ref={list}
        data={HALVES}
        keyExtractor={(time) => time}
        style={styles.list}
        initialNumToRender={48}
        getItemLayout={(_, index) => ({ length: TALL, offset: TALL * index, index })}
        renderItem={({ item }) => (
          <Choice
            title={hourText(item)}
            on={item === value}
            onPress={() => {
              onPick(item);
              onClose();
            }}
          />
        )}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({ list: { height: TALL * 6 } });
