import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { BRAILLE_DOTS } from '@/utils/brailleLookup';
import { useThemeContext } from '@/context/ThemeContext';

// 6-dot positions: left column [d1,d2,d3], right column [d4,d5,d6]
const DOT_POSITIONS = [
  { col: 0, row: 0 }, { col: 0, row: 1 }, { col: 0, row: 2 },
  { col: 1, row: 0 }, { col: 1, row: 1 }, { col: 1, row: 2 },
];

interface Props {
  char: string;
  size?: number;
  animate?: boolean;
  delay?: number;
}

export function BrailleCell({ char, size = 32, animate = true, delay = 0 }: Props) {
  const { colors } = useThemeContext();
  const dots       = BRAILLE_DOTS[char] ?? [0, 0, 0, 0, 0, 0];
  const anims      = useRef(Array.from({ length: 6 }, () => new Animated.Value(0))).current;
  const dotSize    = size * 0.28;
  const gap        = size * 0.13;

  useEffect(() => {
    if (!animate) {
      anims.forEach((a, i) => a.setValue(dots[i]));
      return;
    }
    const seq = anims.map((anim, i) =>
      Animated.sequence([
        Animated.delay(delay + i * 45),
        Animated.spring(anim, {
          toValue: dots[i], useNativeDriver: true,
          tension: 200, friction: 9,
        }),
      ])
    );
    Animated.parallel(seq).start();
  }, [char]);

  return (
    <View style={[styles.cell, { width: size, height: size * 1.4 }]}>
      {DOT_POSITIONS.map((pos, i) => {
        const raised = dots[i] === 1;
        const scale  = anims[i].interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] });
        const opac   = anims[i].interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] });
        return (
          <Animated.View
            key={i}
            style={[
              styles.dot,
              {
                width:           dotSize,
                height:          dotSize,
                borderRadius:    dotSize / 2,
                backgroundColor: raised ? colors.dot : colors.dotEmpty,
                left:  pos.col * (dotSize + gap * 2.2) + gap,
                top:   pos.row * (dotSize + gap) + gap,
                transform: [{ scale: raised ? scale : 1 }],
                opacity:          raised ? opac : 0.4,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

export function BrailleCellStatic({ char, size = 28 }: { char: string; size?: number }) {
  const { colors } = useThemeContext();
  const dots    = BRAILLE_DOTS[char] ?? [0, 0, 0, 0, 0, 0];
  const dotSize = size * 0.28;
  const gap     = size * 0.13;

  return (
    <View style={[styles.cell, { width: size, height: size * 1.4 }]}>
      {DOT_POSITIONS.map((pos, i) => (
        <View
          key={i}
          style={[
            styles.dot,
            {
              width:           dotSize,
              height:          dotSize,
              borderRadius:    dotSize / 2,
              backgroundColor: dots[i] ? colors.dot : colors.dotEmpty,
              left:  pos.col * (dotSize + gap * 2.2) + gap,
              top:   pos.row * (dotSize + gap) + gap,
              opacity: dots[i] ? 1 : 0.35,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { position: 'relative' },
  dot:  { position: 'absolute' },
});
