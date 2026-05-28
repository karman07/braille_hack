import React, { useEffect, useRef } from 'react';
import { Animated, Dimensions, StyleSheet, Text, View } from 'react-native';
import { useThemeContext } from '@/context/ThemeContext';

const { width: SCREEN_W } = Dimensions.get('window');
const FRAME_SIZE = SCREEN_W * 0.78;
const CORNER     = 28;
const BORDER     = 3;

interface Props {
  isScanning: boolean;
}

export function ScanFrame({ isScanning }: Props) {
  const { colors } = useThemeContext();
  const scanY   = useRef(new Animated.Value(0)).current;
  const blink   = useRef(new Animated.Value(1)).current;
  const cornerOp = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    if (isScanning) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(scanY, { toValue: 1, duration: 2200, useNativeDriver: true }),
          Animated.timing(scanY, { toValue: 0, duration: 2200, useNativeDriver: true }),
        ])
      ).start();
      Animated.loop(
        Animated.sequence([
          Animated.timing(cornerOp, { toValue: 1, duration: 800, useNativeDriver: true }),
          Animated.timing(cornerOp, { toValue: 0.5, duration: 800, useNativeDriver: true }),
        ])
      ).start();
    } else {
      scanY.stopAnimation();
      cornerOp.stopAnimation();
      Animated.timing(cornerOp, { toValue: 0.6, duration: 200, useNativeDriver: true }).start();
    }
  }, [isScanning]);

  const scanTranslate = scanY.interpolate({
    inputRange:  [0, 1],
    outputRange: [0, FRAME_SIZE - 4],
  });

  const CornerTL = () => (
    <Animated.View style={[styles.corner, { top: 0, left: 0, opacity: cornerOp }]}>
      <View style={[styles.cornerH, { backgroundColor: colors.accent }]} />
      <View style={[styles.cornerV, { backgroundColor: colors.accent }]} />
    </Animated.View>
  );
  const CornerTR = () => (
    <Animated.View style={[styles.corner, { top: 0, right: 0, opacity: cornerOp }]}>
      <View style={[styles.cornerH, { backgroundColor: colors.accent, right: 0, left: undefined }]} />
      <View style={[styles.cornerV, { backgroundColor: colors.accent, right: 0, left: undefined }]} />
    </Animated.View>
  );
  const CornerBL = () => (
    <Animated.View style={[styles.corner, { bottom: 0, left: 0, opacity: cornerOp }]}>
      <View style={[styles.cornerH, { backgroundColor: colors.accent, bottom: 0, top: undefined }]} />
      <View style={[styles.cornerV, { backgroundColor: colors.accent, bottom: 0, top: undefined }]} />
    </Animated.View>
  );
  const CornerBR = () => (
    <Animated.View style={[styles.corner, { bottom: 0, right: 0, opacity: cornerOp }]}>
      <View style={[styles.cornerH, { backgroundColor: colors.accent, right: 0, left: undefined, bottom: 0, top: undefined }]} />
      <View style={[styles.cornerV, { backgroundColor: colors.accent, right: 0, left: undefined, bottom: 0, top: undefined }]} />
    </Animated.View>
  );

  return (
    <View style={styles.wrapper}>
      <View style={[styles.frame, { width: FRAME_SIZE, height: FRAME_SIZE }]}>
        <CornerTL /><CornerTR /><CornerBL /><CornerBR />

        {isScanning && (
          <Animated.View
            style={[
              styles.scanLine,
              { backgroundColor: colors.scanLine },
              { transform: [{ translateY: scanTranslate }] },
            ]}
          />
        )}

        <View style={styles.labelRow}>
          <View style={[styles.dot2, { backgroundColor: isScanning ? colors.accent : colors.textMuted }]} />
          <Text style={[styles.label, { color: isScanning ? colors.accent : colors.textMuted }]}>
            {isScanning ? 'SCANNING' : 'READY'}
          </Text>
        </View>
      </View>

      <Text style={[styles.hint, { color: colors.textSecondary }]}>
        Point at Braille text and tap scan
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { alignItems: 'center', gap: 16 },
  frame: {
    position: 'relative',
    overflow: 'hidden',
  },
  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
  },
  cornerH: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: BORDER,
    borderRadius: BORDER,
  },
  cornerV: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    width: BORDER,
    borderRadius: BORDER,
  },
  scanLine: {
    position: 'absolute',
    left: 8,
    right: 8,
    height: 2,
    borderRadius: 1,
    opacity: 0.85,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 6,
    elevation: 8,
  },
  labelRow: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  dot2: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2,
  },
  hint: {
    fontSize: 13,
    textAlign: 'center',
    letterSpacing: 0.3,
  },
});
