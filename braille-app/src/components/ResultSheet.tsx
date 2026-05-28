import * as Speech from 'expo-speech';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated, Clipboard, Dimensions, Platform,
  Pressable, ScrollView, Share, StyleSheet, Text, View,
} from 'react-native';
import { BrailleCellStatic } from './BrailleCell';
import { usePreferences } from '@/context/PreferencesContext';
import { useThemeContext } from '@/context/ThemeContext';
import { Detection } from '@/utils/inference';

const SCREEN_H = Dimensions.get('window').height;
const SHEET_H  = SCREEN_H * 0.54;

interface Props {
  visible:      boolean;
  text:         string;
  detections:   Detection[];
  processingMs: number;
  onClose:      () => void;
}

function confColor(score: number) {
  if (score >= 0.70) return '#22C55E';
  if (score >= 0.50) return '#F59E0B';
  return '#EF4444';
}

export function ResultSheet({ visible, text, detections, processingMs, onClose }: Props) {
  const { colors }     = useThemeContext();
  const { ttsEnabled } = usePreferences();
  const slideY         = useRef(new Animated.Value(SHEET_H)).current;
  const bgOpacity      = useRef(new Animated.Value(0)).current;
  const [copied,   setCopied]   = useState(false);
  const [speaking, setSpeaking] = useState(false);

  // Slide in/out + auto-TTS
  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(slideY,    { toValue: 0,   useNativeDriver: true, tension: 80, friction: 11 }),
        Animated.timing(bgOpacity, { toValue: 0.6, useNativeDriver: true, duration: 250 }),
      ]).start();
      if (ttsEnabled && text.trim()) {
        setSpeaking(true);
        Speech.speak(text, {
          language: 'en', pitch: 1, rate: 0.88,
          onDone:    () => setSpeaking(false),
          onStopped: () => setSpeaking(false),
          onError:   () => setSpeaking(false),
        });
      }
    } else {
      Speech.stop();
      setSpeaking(false);
      Animated.parallel([
        Animated.timing(slideY,    { toValue: SHEET_H, useNativeDriver: true, duration: 280 }),
        Animated.timing(bgOpacity, { toValue: 0,       useNativeDriver: true, duration: 250 }),
      ]).start();
    }
  }, [visible]);

  function toggleSpeak() {
    if (speaking) {
      Speech.stop();
      setSpeaking(false);
    } else if (text.trim()) {
      setSpeaking(true);
      Speech.speak(text, {
        language: 'en', pitch: 1, rate: 0.88,
        onDone:    () => setSpeaking(false),
        onStopped: () => setSpeaking(false),
        onError:   () => setSpeaking(false),
      });
    }
  }

  function copyText() {
    if (Platform.OS === 'web') {
      navigator.clipboard?.writeText(text);
    } else {
      Clipboard.setString(text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function shareText() {
    try {
      await Share.share({ message: `BrailleAI scan result:\n\n${text}`, title: 'BrailleAI Scan' });
    } catch {}
  }

  const uniqueChars = detections.filter(d => d.classIdx !== -1 && d.char !== ' ');
  const charCount   = detections.filter(d => d.classIdx !== -1).length;
  const avgConf     = uniqueChars.length
    ? Math.round(uniqueChars.reduce((s, d) => s + d.score, 0) / uniqueChars.length * 100)
    : 0;

  return (
    <>
      {/* Scrim */}
      <Animated.View
        pointerEvents={visible ? 'auto' : 'none'}
        style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: bgOpacity }]}
      />
      <Pressable
        style={StyleSheet.absoluteFill}
        pointerEvents={visible ? 'auto' : 'none'}
        onPress={onClose}
      />

      {/* Sheet */}
      <Animated.View
        style={[styles.sheet, { backgroundColor: colors.surface, transform: [{ translateY: slideY }] }]}
      >
        <View style={[styles.handle, { backgroundColor: colors.border }]} />

        {/* ── Header ── */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Scan Result</Text>
            <View style={styles.metaRow}>
              <View style={[styles.badge, { backgroundColor: colors.accentLight }]}>
                <Text style={[styles.badgeText, { color: colors.accent }]}>{charCount} chars</Text>
              </View>
              {processingMs > 0 && (
                <Text style={[styles.metaTime, { color: colors.textMuted }]}>{processingMs}ms</Text>
              )}
              {avgConf > 0 && (
                <View style={[styles.badge, { backgroundColor: 'rgba(34,197,94,0.12)' }]}>
                  <Text style={[styles.badgeText, { color: confColor(avgConf / 100) }]}>
                    {avgConf}% avg
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* TTS speak button */}
          <Pressable
            onPress={toggleSpeak}
            disabled={!text.trim()}
            style={({ pressed }) => [
              styles.speakBtn,
              {
                backgroundColor: speaking ? colors.accent : colors.accentLight,
                opacity: pressed ? 0.8 : text.trim() ? 1 : 0.35,
              },
            ]}
          >
            <Ionicons
              name={speaking ? 'stop' : 'volume-high-outline'}
              size={15}
              color={speaking ? '#fff' : colors.accent}
            />
            <Text style={[styles.speakLabel, { color: speaking ? '#fff' : colors.accent }]}>
              {speaking ? 'Stop' : 'Read'}
            </Text>
          </Pressable>
        </View>

        {/* ── Braille cells with confidence bars ── */}
        {uniqueChars.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.cellsScroll}
            contentContainerStyle={styles.cellsRow}
          >
            {uniqueChars.slice(0, 24).map((det, i) => (
              <View key={i} style={styles.cellItem}>
                <BrailleCellStatic char={det.className} size={24} />
                <Text style={[styles.cellLabel, { color: colors.textSecondary }]}>{det.char}</Text>
                {/* Confidence bar */}
                <View style={[styles.confTrack, { backgroundColor: colors.border }]}>
                  <View
                    style={[
                      styles.confFill,
                      { width: `${Math.round(det.score * 100)}%`, backgroundColor: confColor(det.score) },
                    ]}
                  />
                </View>
                <Text style={[styles.confPct, { color: colors.textMuted }]}>
                  {Math.round(det.score * 100)}%
                </Text>
              </View>
            ))}
          </ScrollView>
        )}

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* ── Translated text ── */}
        <ScrollView style={styles.textScroll} showsVerticalScrollIndicator={false}>
          <Text
            selectable
            style={[styles.resultText, { color: text.trim() ? colors.text : colors.textMuted }]}
          >
            {text.trim() || 'No Braille detected.\nTry again with better lighting or a clearer image.'}
          </Text>
        </ScrollView>

        {/* ── Action row ── */}
        {text.trim().length > 0 && (
          <View style={styles.actionRow}>
            <Pressable
              onPress={copyText}
              style={({ pressed }) => [
                styles.actionBtn,
                { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1, flex: 1 },
              ]}
            >
              <View style={styles.actionBtnInner}>
                <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={16} color="#fff" />
                <Text style={styles.actionBtnText}>{copied ? 'Copied' : 'Copy'}</Text>
              </View>
            </Pressable>
            <Pressable
              onPress={shareText}
              style={({ pressed }) => [
                styles.actionBtn,
                { backgroundColor: colors.accentLight, opacity: pressed ? 0.85 : 1, flex: 1 },
              ]}
            >
              <View style={styles.actionBtnInner}>
                <Ionicons name="share-outline" size={16} color={colors.accent} />
                <Text style={[styles.actionBtnText, { color: colors.accent }]}>Share</Text>
              </View>
            </Pressable>
          </View>
        )}
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    height: SHEET_H,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingBottom: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 24,
  },
  handle: {
    width: 38, height: 4, borderRadius: 2,
    alignSelf: 'center', marginTop: 12, marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  headerTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  metaRow:     { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  badge: {
    paddingHorizontal: 9, paddingVertical: 3,
    borderRadius: 20,
  },
  badgeText:  { fontSize: 11, fontWeight: '700' },
  metaTime:   { fontSize: 12 },
  speakBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
  },
  speakLabel: { fontSize: 13, fontWeight: '700' },

  cellsScroll:  { maxHeight: 96 },
  cellsRow: {
    paddingVertical: 4,
    paddingHorizontal: 4,
    gap: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  cellItem:   { alignItems: 'center', gap: 2 },
  cellLabel:  { fontSize: 10, fontWeight: '600' },
  confTrack: {
    width: 32, height: 3, borderRadius: 2, overflow: 'hidden', marginTop: 2,
  },
  confFill:  { height: '100%', borderRadius: 2 },
  confPct:   { fontSize: 9, letterSpacing: 0.2 },

  divider:   { height: 1, marginVertical: 10 },
  textScroll:{ flex: 1 },
  resultText:{
    fontSize: 24,
    fontWeight: '500',
    lineHeight: 34,
    letterSpacing: 0.3,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  actionBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
    letterSpacing: 0.3,
  },
});
