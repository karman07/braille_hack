import React, { useEffect, useRef } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { useModel } from '@/context/ModelContext';
import { useThemeContext } from '@/context/ThemeContext';

const LOGO_LIGHT = require('../../assets/cph2.jpg');
const LOGO_DARK  = require('../../assets/cphj_logo2.jpg');

export function ModelStatusBar() {
  const { status, isDemo } = useModel();
  const { colors, isDark } = useThemeContext();
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const slideIn   = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(slideIn, { toValue: 1, useNativeDriver: true, tension: 80, friction: 10 }).start();
  }, []);

  useEffect(() => {
    if (status === 'loading') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 0.3, duration: 600, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1,   duration: 600, useNativeDriver: true }),
        ])
      ).start();
    } else {
      pulseAnim.stopAnimation();
      Animated.timing(pulseAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    }
  }, [status]);

  const statusColor =
    status === 'ready'   ? (colors.success ?? '#22C55E') :
    status === 'loading' ? colors.accent :
    status === 'demo'    ? '#F59E0B' :
    status === 'error'   ? '#EF4444' : colors.textMuted;

  const label =
    status === 'ready'   ? 'Ready' :
    status === 'loading' ? 'Loading…' :
    status === 'demo'    ? 'Demo' :
    status === 'error'   ? 'Error' : 'Init…';

  return (
    <Animated.View
      style={[
        styles.bar,
        { backgroundColor: colors.surface },
        {
          opacity:   slideIn,
          transform: [{ translateY: slideIn.interpolate({ inputRange:[0,1], outputRange:[-12,0] }) }],
        },
      ]}
    >
      {/* Cipher logo badge */}
      <Image
        source={isDark ? LOGO_DARK : LOGO_LIGHT}
        style={styles.logo}
        resizeMode="cover"
      />

      {/* Divider */}
      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      {/* Status indicator */}
      <Animated.View style={[styles.dot, { backgroundColor: statusColor, opacity: status === 'loading' ? pulseAnim : 1 }]} />
      <Text style={[styles.text, { color: colors.textSecondary }]} numberOfLines={1}>
        {label}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 4,
    paddingRight: 14,
    paddingVertical: 4,
    borderRadius: 22,
    gap: 7,
    alignSelf: 'flex-start',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  logo: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  divider: {
    width: 1,
    height: 16,
    borderRadius: 1,
  },
  dot:  { width: 7, height: 7, borderRadius: 3.5 },
  text: { fontSize: 12, fontWeight: '600', letterSpacing: 0.2 },
});
