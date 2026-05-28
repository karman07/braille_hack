import React, { useEffect, useRef } from 'react';
import {
  Animated, Dimensions, Easing, Image, Platform, StyleSheet, Text, View,
} from 'react-native';
import { useThemeContext } from '@/context/ThemeContext';

const LOGO_LIGHT = require('../../assets/cph2.jpg');
const LOGO_DARK  = require('../../assets/cphj_logo2.jpg');

const { width: W } = Dimensions.get('window');

interface Props { progress: number; onDone: () => void }

export function SplashScreen({ progress, onDone }: Props) {
  const { colors, isDark } = useThemeContext();

  const logoScale  = useRef(new Animated.Value(0.7)).current;
  const logoOp     = useRef(new Animated.Value(0)).current;
  const titleY     = useRef(new Animated.Value(20)).current;
  const titleOp    = useRef(new Animated.Value(0)).current;
  const tagOp      = useRef(new Animated.Value(0)).current;
  const barW       = useRef(new Animated.Value(0)).current;
  const fadeOut    = useRef(new Animated.Value(1)).current;

  // Progress bar tracks prop
  useEffect(() => {
    Animated.timing(barW, {
      toValue: progress,
      duration: 400,
      useNativeDriver: false,
      easing: Easing.out(Easing.quad),
    }).start();
  }, [progress]);

  // Entry animations (one-shot)
  useEffect(() => {
    Animated.parallel([
      // Logo springs in
      Animated.spring(logoScale, { toValue: 1, useNativeDriver: true, tension: 120, friction: 9 }),
      Animated.timing(logoOp, { toValue: 1, duration: 500, useNativeDriver: true }),
      // Title slides up after logo
      Animated.sequence([
        Animated.delay(350),
        Animated.parallel([
          Animated.spring(titleY, { toValue: 0, useNativeDriver: true, tension: 80, friction: 12 }),
          Animated.timing(titleOp, { toValue: 1, duration: 500, useNativeDriver: true }),
        ]),
      ]),
      // Tagline fades in last
      Animated.sequence([
        Animated.delay(650),
        Animated.timing(tagOp, { toValue: 1, duration: 450, useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  // Fade out when loading completes
  useEffect(() => {
    if (progress < 1) return;
    const t = setTimeout(() => {
      Animated.timing(fadeOut, {
        toValue: 0, duration: 600, useNativeDriver: true, easing: Easing.in(Easing.quad),
      }).start(({ finished }) => { if (finished) onDone(); });
    }, 500);
    return () => clearTimeout(t);
  }, [progress]);

  const accentColor = isDark ? '#60A5FA' : '#2563EB';

  return (
    <Animated.View style={[styles.root, { backgroundColor: colors.background, opacity: fadeOut }]}>

      {/* Logo */}
      <Animated.View style={{ opacity: logoOp, transform: [{ scale: logoScale }] }}>
        <Image
          source={isDark ? LOGO_DARK : LOGO_LIGHT}
          style={styles.logo}
          resizeMode="cover"
        />
      </Animated.View>

      {/* App name + tagline */}
      <Animated.View style={[styles.textBlock, { opacity: titleOp, transform: [{ translateY: titleY }] }]}>
        <Text style={[styles.title, { color: colors.text }]}>BrailleAI</Text>
        <Text style={[styles.powered, { color: colors.textSecondary }]}>
          powered by{' '}
          <Text style={{ color: accentColor, fontWeight: '700' }}>Cipher</Text>
        </Text>
      </Animated.View>

      {/* Tagline */}
      <Animated.Text style={[styles.tagline, { color: colors.textMuted, opacity: tagOp }]}>
        Reading the world, one dot at a time
      </Animated.Text>

      {/* Progress bar */}
      <View style={[styles.barTrack, { backgroundColor: colors.border }]}>
        <Animated.View
          style={[
            styles.barFill,
            {
              backgroundColor: accentColor,
              width: barW.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
            },
          ]}
        />
      </View>

      {/* Status text */}
      <Animated.Text style={[styles.statusText, { color: colors.textMuted, opacity: tagOp }]}>
        {progress < 0.3 ? 'Initialising...' :
         progress < 0.6 ? 'Loading YOLO model...' :
         progress < 1   ? 'Preparing inference...' : 'Ready'}
      </Animated.Text>

      {/* Footer */}
      <View style={styles.footer}>
        <View style={[styles.footerDot, { backgroundColor: accentColor }]} />
        <Text style={[styles.footerText, { color: colors.textMuted }]}>
          YOLO11 · Grade 1 Braille · 67 classes
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    zIndex: 999,
  },
  logo: {
    width: 140,
    height: 140,
    borderRadius: 32,
    overflow: 'hidden',
  },
  textBlock: {
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: -1,
    textAlign: 'center',
    ...(Platform.OS === 'ios' ? { fontFamily: 'System' } : {}),
  },
  powered: {
    fontSize: 13,
    letterSpacing: 0.2,
  },
  tagline: {
    fontSize: 14,
    letterSpacing: 0.3,
    textAlign: 'center',
    paddingHorizontal: 48,
  },
  barTrack: {
    width: W * 0.52,
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: 4,
  },
  barFill: {
    height: '100%',
    borderRadius: 2,
  },
  statusText: {
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  footer: {
    position: 'absolute',
    bottom: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  footerDot: {
    width: 6, height: 6, borderRadius: 3,
  },
  footerText: {
    fontSize: 11,
    letterSpacing: 0.5,
  },
});
