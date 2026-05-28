import { Ionicons } from '@expo/vector-icons';
import * as ExpoSplashScreen from 'expo-splash-screen';
import { Tabs } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SplashScreen } from '@/components/SplashScreen';
import { ModelProvider, useModel } from '@/context/ModelContext';
import { PreferencesProvider } from '@/context/PreferencesContext';
import { ThemeProvider, useThemeContext } from '@/context/ThemeContext';

ExpoSplashScreen.preventAutoHideAsync();

const TAB_CONFIG = [
  { name: 'index',    label: 'Scan',     icon: 'scan-outline' as const,     iconFocused: 'scan' as const },
  { name: 'history',  label: 'History',  icon: 'time-outline' as const,     iconFocused: 'time' as const },
  { name: 'settings', label: 'Settings', icon: 'settings-outline' as const, iconFocused: 'settings' as const },
];

// ── Single tab item ────────────────────────────────────────────────────────────
function TabItem({
  label, icon, iconFocused, focused, onPress,
}: { label: string; icon: string; iconFocused: string; focused: boolean; onPress: () => void }) {
  const { colors } = useThemeContext();
  return (
    <Pressable
      onPress={onPress}
      style={styles.tabItem}
      android_ripple={{ color: colors.accentLight, borderless: true, radius: 40 }}
    >
      <View style={[
        styles.tabPill,
        focused && { backgroundColor: colors.accentLight },
      ]}>
        <Ionicons
          name={(focused ? iconFocused : icon) as any}
          size={22}
          color={focused ? colors.accent : colors.textMuted}
        />
        {focused && (
          <Text style={[styles.tabLabel, { color: colors.accent }]} numberOfLines={1}>
            {label}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

// ── Floating tab bar ───────────────────────────────────────────────────────────
function FloatingTabBar({ state, navigation }: { state: any; navigation: any }) {
  const { colors } = useThemeContext();
  const insets     = useSafeAreaInsets();

  return (
    <View style={[styles.barWrapper, { bottom: insets.bottom + 12 }]} pointerEvents="box-none">
      <View style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderColor:     colors.border,
          shadowColor:     colors.text,
        },
      ]}>
        {state.routes.map((route: { key: string; name: string }, index: number) => {
          const tab     = TAB_CONFIG[index];
          const focused = state.index === index;
          return (
            <TabItem
              key={route.key}
              label={tab.label}
              icon={tab.icon}
              iconFocused={tab.iconFocused}
              focused={focused}
              onPress={() => navigation.navigate(route.name)}
            />
          );
        })}
      </View>
    </View>
  );
}

// ── Inner app (has access to model context) ────────────────────────────────────
function InnerApp() {
  const { colors }   = useThemeContext();
  const { progress } = useModel();
  const [splashVisible, setSplashVisible] = useState(true);

  useEffect(() => {
    ExpoSplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{ headerShown: false }}
      >
        <Tabs.Screen name="index"    />
        <Tabs.Screen name="history"  />
        <Tabs.Screen name="settings" />
      </Tabs>

      {splashVisible && (
        <SplashScreen progress={progress} onDone={() => setSplashVisible(false)} />
      )}
    </View>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────
export default function RootLayout() {
  return (
    <ThemeProvider>
      <PreferencesProvider>
        <ModelProvider>
          <InnerApp />
        </ModelProvider>
      </PreferencesProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  barWrapper: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
    zIndex: 999,
  },
  bar: {
    flexDirection: 'row',
    borderRadius: 32,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 4,
    // iOS shadow
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    // Android shadow
    elevation: 16,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    minWidth: 48,
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
});
