import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const LOGO_LIGHT = require('../../assets/cph2.jpg');
const LOGO_DARK  = require('../../assets/cphj_logo2.jpg');
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrailleCellStatic } from '@/components/BrailleCell';
import { ColorMode, ThemeVariant, Themes } from '@/constants/colors';
import { ConfidenceLevel, NmsLevel, NMS_VALUES, usePreferences } from '@/context/PreferencesContext';
import { useModel } from '@/context/ModelContext';
import { useThemeContext } from '@/context/ThemeContext';

const MODES: { id: ColorMode; label: string; desc: string }[] = [
  { id: 'system', label: 'System', desc: 'Follow device setting' },
  { id: 'light',  label: 'Light',  desc: 'Always light' },
  { id: 'dark',   label: 'Dark',   desc: 'Always dark' },
];

const VARIANTS: { id: ThemeVariant; label: string; accent: string }[] = [
  { id: 'ocean',    label: 'Ocean Blue', accent: '#2563EB' },
  { id: 'midnight', label: 'Midnight',   accent: '#4F46E5' },
  { id: 'slate',    label: 'Sky Slate',  accent: '#0EA5E9' },
];

const CONFIDENCE_LEVELS: { id: ConfidenceLevel; label: string; value: string; desc: string }[] = [
  { id: 'low',    label: 'Dense',   value: '10%', desc: 'Many small chars' },
  { id: 'medium', label: 'Normal',  value: '25%', desc: 'Standard page (default)' },
  { id: 'high',   label: 'Sparse',  value: '40%', desc: 'Few chars, high accuracy' },
];

const PREVIEW_CHARS = ['h', 'e', 'l', 'l', 'o'];

// ── Reusable toggle row ───────────────────────────────────────────────────────
function ToggleRow({
  label, desc, value, onToggle,
}: { label: string; desc: string; value: boolean; onToggle: () => void }) {
  const { colors } = useThemeContext();
  return (
    <Pressable
      onPress={onToggle}
      style={({ pressed }) => [styles.toggleRow, { opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={styles.toggleLeft}>
        <Text style={[styles.toggleLabel, { color: colors.text }]}>{label}</Text>
        <Text style={[styles.toggleDesc, { color: colors.textMuted }]}>{desc}</Text>
      </View>
      <View style={[styles.toggleTrack, { backgroundColor: value ? colors.accent : colors.border }]}>
        <View style={[styles.toggleThumb, { transform: [{ translateX: value ? 20 : 2 }] }]} />
      </View>
    </Pressable>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────
export default function SettingsScreen() {
  const { colors, colorMode, variant, isDark, setColorMode, setVariant } = useThemeContext();
  const { ttsEnabled, hapticsEnabled, confidenceLevel, nmsLevel, setTts, setHaptics, setConfidence, setNms } = usePreferences();
  const { status: modelStatus, isDemo } = useModel();

  const modelStatusLabel =
    modelStatus === 'ready'   ? 'On-device · Ready' :
    modelStatus === 'loading' ? 'Loading model…' :
    modelStatus === 'demo'    ? 'Demo mode (Expo Go)' :
    modelStatus === 'error'   ? 'Load error' : 'Idle';

  const modelStatusColor =
    modelStatus === 'ready'   ? colors.success ?? '#22C55E' :
    modelStatus === 'loading' ? colors.accent :
    modelStatus === 'demo'    ? '#F59E0B' : '#EF4444';

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

          {/* ── Header ── */}
          <View style={styles.header}>
            <View style={styles.headerRow}>
              <View>
                <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
                <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                  Appearance & preferences
                </Text>
              </View>
              <Image
                source={isDark ? LOGO_DARK : LOGO_LIGHT}
                style={styles.headerLogo}
                resizeMode="contain"
              />
            </View>
          </View>

          {/* ── Model status ── */}
          <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>MODEL STATUS</Text>
            <View style={styles.modelRow}>
              <View style={[styles.modelDot, { backgroundColor: modelStatusColor }]} />
              <View style={styles.modelInfo}>
                <Text style={[styles.modelTitle, { color: colors.text }]}>YOLO11n Braille</Text>
                <Text style={[styles.modelSub, { color: modelStatusColor }]}>{modelStatusLabel}</Text>
              </View>
              <View style={[styles.modelBadge, { backgroundColor: colors.accentLight }]}>
                <Text style={[styles.modelBadgeText, { color: colors.accent }]}>67 classes</Text>
              </View>
            </View>
            {isDemo && (
              <View style={[styles.demoBanner, { backgroundColor: 'rgba(245,158,11,0.1)', borderColor: 'rgba(245,158,11,0.3)' }]}>
                <Text style={[styles.demoText, { color: '#F59E0B' }]}>
                  Running in demo mode. Run{' '}
                  <Text style={styles.mono}>npx expo run:ios</Text>
                  {' '}for live on-device inference.
                </Text>
              </View>
            )}
          </View>

          {/* ── Braille preview ── */}
          <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>BRAILLE PREVIEW</Text>
            <View style={styles.previewRow}>
              {PREVIEW_CHARS.map((c, i) => (
                <View key={i} style={styles.previewCell}>
                  <BrailleCellStatic char={c} size={32} />
                  <Text style={[styles.previewChar, { color: colors.textSecondary }]}>{c}</Text>
                </View>
              ))}
            </View>
            <Text style={[styles.previewWord, { color: colors.accent }]}>hello</Text>
          </View>

          {/* ── Appearance ── */}
          <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>APPEARANCE</Text>
            <View style={styles.optionGroup}>
              {MODES.map(m => (
                <Pressable
                  key={m.id}
                  onPress={() => setColorMode(m.id)}
                  style={[
                    styles.optionRow,
                    {
                      backgroundColor: colorMode === m.id ? colors.accentLight : 'transparent',
                      borderColor:     colorMode === m.id ? colors.accent : 'transparent',
                    },
                  ]}
                >
                  <View style={styles.optionLeft}>
                    <Text style={[styles.optionTitle, { color: colorMode === m.id ? colors.accent : colors.text }]}>
                      {m.label}
                    </Text>
                    <Text style={[styles.optionDesc, { color: colors.textMuted }]}>{m.desc}</Text>
                  </View>
                  {colorMode === m.id && (
                    <View style={[styles.checkmark, { backgroundColor: colors.accent }]}>
                      <Ionicons name="checkmark" size={13} color="#fff" />
                    </View>
                  )}
                </Pressable>
              ))}
            </View>
          </View>

          {/* ── Color theme ── */}
          <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>COLOR THEME</Text>
            <View style={styles.variantGrid}>
              {VARIANTS.map(v => {
                const themeColors = Themes[v.id][isDark ? 'dark' : 'light'];
                const selected    = variant === v.id;
                return (
                  <Pressable
                    key={v.id}
                    onPress={() => setVariant(v.id)}
                    style={[
                      styles.variantCard,
                      {
                        backgroundColor: themeColors.surface,
                        borderColor:     selected ? v.accent : colors.border,
                        borderWidth:     selected ? 2 : 1,
                      },
                    ]}
                  >
                    <View style={styles.accentRow}>
                      {[1, 0.6, 0.3].map((op, i) => (
                        <View key={i} style={[styles.accentDot, { backgroundColor: v.accent, opacity: op }]} />
                      ))}
                    </View>
                    <Text style={[styles.variantLabel, { color: themeColors.text }]}>{v.label}</Text>
                    {selected && (
                      <View style={[styles.selectedBadge, { backgroundColor: v.accent }]}>
                        <Text style={styles.selectedText}>Active</Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* ── Confidence threshold ── */}
          <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>DETECTION CONFIDENCE</Text>
            <Text style={[styles.sectionHint, { color: colors.textSecondary }]}>
              Higher = fewer but more accurate detections
            </Text>
            <View style={styles.confRow}>
              {CONFIDENCE_LEVELS.map(c => {
                const active = confidenceLevel === c.id;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setConfidence(c.id)}
                    style={[
                      styles.confBtn,
                      {
                        backgroundColor: active ? colors.accent : colors.background,
                        borderColor:     active ? colors.accent : colors.border,
                        borderWidth:     active ? 2 : 1,
                        flex: 1,
                      },
                    ]}
                  >
                    <Text style={[styles.confBtnLabel, { color: active ? '#fff' : colors.text }]}>{c.label}</Text>
                    <Text style={[styles.confBtnValue, { color: active ? 'rgba(255,255,255,0.8)' : colors.textMuted }]}>
                      {c.value}
                    </Text>
                    <Text style={[styles.confBtnDesc, { color: active ? 'rgba(255,255,255,0.7)' : colors.textMuted }]}>
                      {c.desc}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* ── NMS threshold ── */}
          <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>NMS SUPPRESSION</Text>
            <Text style={[styles.sectionHint, { color: colors.textSecondary }]}>
              Controls how aggressively overlapping detections are merged
            </Text>
            <View style={styles.confRow}>
              {([
                { id: 'light'      as NmsLevel, label: 'Light',      value: `${Math.round(NMS_VALUES.light * 100)}%`,      desc: 'Keep more boxes' },
                { id: 'standard'   as NmsLevel, label: 'Standard',   value: `${Math.round(NMS_VALUES.standard * 100)}%`,   desc: 'Balanced (default)' },
                { id: 'aggressive' as NmsLevel, label: 'Strict',     value: `${Math.round(NMS_VALUES.aggressive * 100)}%`, desc: 'Fewer overlaps' },
              ]).map(n => {
                const active = nmsLevel === n.id;
                return (
                  <Pressable key={n.id} onPress={() => setNms(n.id)}
                    style={[styles.confBtn, { backgroundColor: active ? colors.accent : colors.background, borderColor: active ? colors.accent : colors.border, borderWidth: active ? 2 : 1, flex: 1 }]}>
                    <Text style={[styles.confBtnLabel, { color: active ? '#fff' : colors.text }]}>{n.label}</Text>
                    <Text style={[styles.confBtnValue, { color: active ? 'rgba(255,255,255,0.8)' : colors.textMuted }]}>{n.value}</Text>
                    <Text style={[styles.confBtnDesc,  { color: active ? 'rgba(255,255,255,0.7)' : colors.textMuted }]}>{n.desc}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* ── Accessibility ── */}
          <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>ACCESSIBILITY</Text>
            <ToggleRow
              label="Text-to-Speech"
              desc="Auto-read scan results aloud"
              value={ttsEnabled}
              onToggle={() => setTts(!ttsEnabled)}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <ToggleRow
              label="Haptic Feedback"
              desc="Vibrate on capture and results"
              value={hapticsEnabled}
              onToggle={() => setHaptics(!hapticsEnabled)}
            />
          </View>

          {/* ── About ── */}
          <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>ABOUT</Text>
            {[
              { label: 'Model',    value: 'YOLO11n · ONNX Runtime' },
              { label: 'Classes',  value: '67 · a–z, A–Z, 0–9, Ñ, indicators' },
              { label: 'Speech',   value: 'DeepGram API · expo-speech' },
              { label: 'Language', value: 'English Grade 1 Braille' },
              { label: 'Version',  value: '1.0.0' },
            ].map((row, i, arr) => (
              <React.Fragment key={i}>
                <View style={styles.aboutRow}>
                  <Text style={[styles.aboutLabel, { color: colors.textSecondary }]}>{row.label}</Text>
                  <Text style={[styles.aboutValue, { color: colors.text }]} numberOfLines={1}>{row.value}</Text>
                </View>
                {i < arr.length - 1 && <View style={[styles.divider, { backgroundColor: colors.border }]} />}
              </React.Fragment>
            ))}
          </View>

        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:     { flex: 1 },
  safeArea: { flex: 1 },
  scroll:   { paddingHorizontal: 16, paddingBottom: 48, gap: 16 },
  header:     { paddingTop: 8, paddingBottom: 4, paddingHorizontal: 4 },
  headerRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerLogo: { width: 64, height: 64, borderRadius: 12, overflow: 'hidden' },
  title:    { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { fontSize: 14, marginTop: 4 },

  section: {
    borderRadius: 18, borderWidth: 1,
    padding: 16, gap: 14,
  },
  sectionLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  sectionHint:  { fontSize: 12, marginTop: -6 },

  // Model status
  modelRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  modelDot: { width: 10, height: 10, borderRadius: 5 },
  modelInfo:{ flex: 1 },
  modelTitle: { fontSize: 15, fontWeight: '700' },
  modelSub:   { fontSize: 12, marginTop: 2 },
  modelBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  modelBadgeText: { fontSize: 11, fontWeight: '700' },
  demoBanner: {
    borderRadius: 10, borderWidth: 1,
    padding: 10,
  },
  demoText: { fontSize: 12, lineHeight: 18 },
  mono:     { fontFamily: 'monospace', fontSize: 11 },

  // Braille preview
  previewRow:  { flexDirection: 'row', gap: 12, alignItems: 'flex-end' },
  previewCell: { alignItems: 'center', gap: 4 },
  previewChar: { fontSize: 12, fontWeight: '500' },
  previewWord: { fontSize: 22, fontWeight: '700', letterSpacing: 2 },

  // Appearance
  optionGroup: { gap: 6 },
  optionRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14, paddingVertical: 12,
    borderRadius: 12, borderWidth: 1.5,
  },
  optionLeft:  { gap: 2 },
  optionTitle: { fontSize: 15, fontWeight: '600' },
  optionDesc:  { fontSize: 12 },
  checkmark: {
    width: 22, height: 22, borderRadius: 11,
    justifyContent: 'center', alignItems: 'center',
  },

  // Theme variants
  variantGrid: { flexDirection: 'row', gap: 10 },
  variantCard: {
    flex: 1, borderRadius: 14, padding: 12,
    gap: 8, alignItems: 'flex-start',
  },
  accentRow:  { flexDirection: 'row', gap: 5 },
  accentDot:  { width: 12, height: 12, borderRadius: 6 },
  variantLabel: { fontSize: 12, fontWeight: '600' },
  selectedBadge: {
    paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 8, alignSelf: 'flex-start',
  },
  selectedText: { color: '#fff', fontSize: 10, fontWeight: '700' },

  // Confidence
  confRow: { flexDirection: 'row', gap: 8 },
  confBtn: {
    borderRadius: 12, padding: 10,
    alignItems: 'center', gap: 3,
  },
  confBtnLabel: { fontSize: 14, fontWeight: '700' },
  confBtnValue: { fontSize: 12, fontWeight: '600' },
  confBtnDesc:  { fontSize: 10, textAlign: 'center' },

  // Toggle
  toggleRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
  },
  toggleLeft:  { flex: 1, gap: 2 },
  toggleLabel: { fontSize: 15, fontWeight: '600' },
  toggleDesc:  { fontSize: 12 },
  toggleTrack: {
    width: 44, height: 26, borderRadius: 13,
    justifyContent: 'center',
    padding: 2,
  },
  toggleThumb: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: '#fff',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2, shadowRadius: 2, elevation: 2,
  },

  // About
  aboutRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  aboutLabel:{ fontSize: 13, fontWeight: '500' },
  aboutValue:{ fontSize: 13, flex: 1, textAlign: 'right' },
  divider:   { height: 1 },
});
