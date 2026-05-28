import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert, Clipboard, FlatList, Image, Modal,
  Platform, Pressable, ScrollView, Share,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeContext } from '@/context/ThemeContext';
import { useHistory, ScanRecord } from '@/hooks/useHistory';

const LOGO_LIGHT = require('../../assets/cph2.jpg');
const LOGO_DARK  = require('../../assets/cphj_logo2.jpg');

// ── Date helpers ──────────────────────────────────────────────────────────────
function dateGroup(ts: number): string {
  const now  = new Date();
  const date = new Date(ts);
  const diffDays = Math.floor((now.getTime() - ts) / 86400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7)  return 'This Week';
  if (date.getFullYear() === now.getFullYear()) return date.toLocaleDateString('en-US', { month:'long' });
  return date.toLocaleDateString('en-US', { month:'long', year:'numeric' });
}

function formatTime(ts: number) {
  const diff = Date.now() - ts;
  if (diff < 60_000)    return 'just now';
  if (diff < 3600_000)  return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86400_000) return new Date(ts).toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' });
  return new Date(ts).toLocaleDateString('en-US', { month:'short', day:'numeric' });
}

type GroupedItem =
  | { type: 'header'; label: string; key: string }
  | { type: 'record'; record: ScanRecord; key: string };

function buildGroups(records: ScanRecord[]): GroupedItem[] {
  const items: GroupedItem[] = [];
  let lastGroup = '';
  for (const r of records) {
    const group = dateGroup(r.timestamp);
    if (group !== lastGroup) {
      items.push({ type: 'header', label: group, key: `h-${group}` });
      lastGroup = group;
    }
    items.push({ type: 'record', record: r, key: r.id });
  }
  return items;
}

// ── Detail modal ──────────────────────────────────────────────────────────────
function DetailModal({ record, onClose, onDelete, onRescan }: {
  record: ScanRecord | null;
  onClose:  () => void;
  onDelete: () => void;
  onRescan: () => void;
}) {
  const { colors } = useThemeContext();
  const insets     = useSafeAreaInsets();
  const [copied, setCopied] = useState(false);
  if (!record) return null;

  function copyText() {
    if (Platform.OS === 'web') navigator.clipboard?.writeText(record!.text);
    else Clipboard.setString(record!.text);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }

  async function shareText() {
    try { await Share.share({ message: `BrailleAI scan:\n\n${record!.text}` }); } catch {}
  }

  function confirmDelete() {
    Alert.alert('Delete Scan', 'Remove this record from history?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { onDelete(); onClose(); } },
    ]);
  }

  const lines = record.text.split('\n').filter(l => l.trim());

  return (
    <Modal visible={!!record} animationType="slide" transparent presentationStyle="overFullScreen">
      <View style={dm.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[dm.sheet, { backgroundColor: colors.background, paddingBottom: insets.bottom + 16 }]}>
          {/* Handle */}
          <View style={[dm.handle, { backgroundColor: colors.border }]} />

          {/* Image */}
          {record.imageUri ? (
            <Image source={{ uri: record.imageUri }} style={dm.fullImg} resizeMode="cover" />
          ) : (
            <View style={[dm.fullImg, { backgroundColor: colors.accentLight, justifyContent:'center', alignItems:'center' }]}>
              <Ionicons name="scan-outline" size={48} color={colors.accent} />
            </View>
          )}

          {/* Meta strip */}
          <View style={[dm.metaStrip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={dm.metaItem}>
              <Ionicons name="time-outline" size={14} color={colors.textMuted} />
              <Text style={[dm.metaTxt, { color: colors.textMuted }]}>{formatTime(record.timestamp)}</Text>
            </View>
            {record.processingMs > 0 && (
              <View style={dm.metaItem}>
                <Ionicons name="flash-outline" size={14} color={colors.textMuted} />
                <Text style={[dm.metaTxt, { color: colors.textMuted }]}>{record.processingMs}ms</Text>
              </View>
            )}
            <View style={dm.metaItem}>
              <Ionicons name="text-outline" size={14} color={colors.textMuted} />
              <Text style={[dm.metaTxt, { color: colors.textMuted }]}>
                {record.detections.filter(d => d.char !== ' ' && d.char !== '').length} chars
              </Text>
            </View>
          </View>

          {/* Text */}
          <ScrollView style={dm.textScroll} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 12 }}>
            {lines.length > 0 ? lines.map((line, i) => (
              <View key={i} style={[dm.lineRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
                <View style={[dm.linePill, { backgroundColor: colors.accentLight }]}>
                  <Text style={[dm.linePillTxt, { color: colors.accent }]}>{i + 1}</Text>
                </View>
                <Text selectable style={[dm.lineText, { color: colors.text }]}>{line}</Text>
              </View>
            )) : (
              <Text style={[dm.noText, { color: colors.textMuted }]}>No text was detected in this scan.</Text>
            )}
          </ScrollView>

          {/* Action buttons */}
          <View style={dm.actionRow}>
            <Pressable onPress={copyText} style={[dm.actionBtn, { backgroundColor: colors.accent }]}>
              <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={18} color="#fff" />
              <Text style={dm.actionBtnTxt}>{copied ? 'Copied' : 'Copy'}</Text>
            </Pressable>
            <Pressable onPress={shareText} style={[dm.actionBtn, { backgroundColor: colors.accentLight }]}>
              <Ionicons name="share-outline" size={18} color={colors.accent} />
              <Text style={[dm.actionBtnTxt, { color: colors.accent }]}>Share</Text>
            </Pressable>
            <Pressable onPress={onRescan} style={[dm.actionBtn, { backgroundColor: colors.accentLight }]}>
              <Ionicons name="scan-outline" size={18} color={colors.accent} />
              <Text style={[dm.actionBtnTxt, { color: colors.accent }]}>Rescan</Text>
            </Pressable>
            <Pressable onPress={confirmDelete} style={[dm.actionBtn, { backgroundColor: 'rgba(239,68,68,0.1)' }]}>
              <Ionicons name="trash-outline" size={18} color="#EF4444" />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── History card ──────────────────────────────────────────────────────────────
function HistoryCard({ record, onPress }: { record: ScanRecord; onPress: () => void }) {
  const { colors } = useThemeContext();
  const charCount  = record.detections.filter(d => d.char !== ' ' && d.char !== '').length;
  const lines      = record.text.split('\n').filter(l => l.trim());

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [hs.card, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 }]}
    >
      {/* Thumbnail */}
      <View style={hs.thumbWrap}>
        {record.imageUri ? (
          <Image source={{ uri: record.imageUri }} style={hs.thumb} resizeMode="cover" />
        ) : (
          <View style={[hs.thumb, { backgroundColor: colors.accentLight, justifyContent:'center', alignItems:'center' }]}>
            <Ionicons name="scan-outline" size={28} color={colors.accent} />
          </View>
        )}
        {/* Line count badge */}
        {lines.length > 1 && (
          <View style={[hs.lineBadge, { backgroundColor: colors.accent }]}>
            <Text style={hs.lineBadgeTxt}>{lines.length}</Text>
          </View>
        )}
      </View>

      {/* Content */}
      <View style={hs.cardBody}>
        <Text numberOfLines={2} style={[hs.cardText, { color: record.text.trim() ? colors.text : colors.textMuted }]}>
          {record.text.trim() || '(no text detected)'}
        </Text>
        <View style={hs.cardMeta}>
          <Ionicons name="time-outline" size={11} color={colors.textMuted} />
          <Text style={[hs.metaTxt, { color: colors.textMuted }]}>{formatTime(record.timestamp)}</Text>
          {charCount > 0 && (
            <>
              <Text style={[hs.metaDot, { color: colors.textMuted }]}>·</Text>
              <Text style={[hs.metaTxt, { color: colors.textMuted }]}>{charCount} chars</Text>
            </>
          )}
          {record.processingMs > 0 && (
            <>
              <Text style={[hs.metaDot, { color: colors.textMuted }]}>·</Text>
              <Text style={[hs.metaTxt, { color: colors.textMuted }]}>{record.processingMs}ms</Text>
            </>
          )}
        </View>
      </View>

      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────
export default function HistoryScreen() {
  const { colors, isDark }                      = useThemeContext();
  const { history, removeRecord, clearHistory } = useHistory();
  const insets   = useSafeAreaInsets();
  const router   = useRouter();
  const [query,   setQuery]   = useState('');
  const [detail,  setDetail]  = useState<ScanRecord | null>(null);

  const filtered = query.trim()
    ? history.filter(r => r.text.toLowerCase().includes(query.toLowerCase()))
    : history;

  const groups = buildGroups(filtered);

  const totalChars = history.reduce((s, r) => s + r.detections.filter(d => d.char !== ' ' && d.char !== '').length, 0);

  function confirmClear() {
    Alert.alert('Clear History', 'Delete all scan records?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear All', style: 'destructive', onPress: clearHistory },
    ]);
  }

  function handleRescan(record: ScanRecord) {
    setDetail(null);
    router.navigate({ pathname: '/', params: { rescanUri: record.imageUri } } as any);
  }

  return (
    <View style={[hs.root, { backgroundColor: colors.background }]}>
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>

        {/* ── Header ── */}
        <View style={hs.header}>
          <View style={hs.headerLeft}>
            <Image
              source={isDark ? LOGO_DARK : LOGO_LIGHT}
              style={hs.headerLogo}
              resizeMode="contain"
            />
            <View>
              <Text style={[hs.title, { color: colors.text }]}>History</Text>
              <Text style={[hs.subtitle, { color: colors.textSecondary }]}>
                {history.length} scan{history.length !== 1 ? 's' : ''} · {totalChars} chars total
              </Text>
            </View>
          </View>
          {history.length > 0 && (
            <Pressable onPress={confirmClear} style={[hs.clearBtn, { borderColor: 'rgba(239,68,68,0.3)' }]}>
              <Ionicons name="trash-outline" size={14} color="#EF4444" />
              <Text style={[hs.clearBtnTxt, { color: '#EF4444' }]}>Clear</Text>
            </Pressable>
          )}
        </View>

        {/* ── Search ── */}
        {history.length > 0 && (
          <View style={[hs.searchRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="search-outline" size={17} color={colors.textMuted} />
            <TextInput
              value={query} onChangeText={setQuery}
              placeholder="Search scans…" placeholderTextColor={colors.textMuted}
              autoCapitalize="none" autoCorrect={false} returnKeyType="search"
              style={[hs.searchInput, { color: colors.text }]}
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={colors.textMuted} />
              </Pressable>
            )}
          </View>
        )}

        {/* ── Content ── */}
        {history.length === 0 ? (
          <View style={hs.empty}>
            <View style={[hs.emptyIcon, { backgroundColor: colors.accentLight }]}>
              <Ionicons name="scan-outline" size={44} color={colors.accent} />
            </View>
            <Text style={[hs.emptyTitle, { color: colors.text }]}>No scans yet</Text>
            <Text style={[hs.emptySub, { color: colors.textSecondary }]}>
              Tap the Scan tab to start reading Braille
            </Text>
          </View>
        ) : groups.length === 0 ? (
          <View style={hs.empty}>
            <Ionicons name="search-outline" size={40} color={colors.textMuted} />
            <Text style={[hs.emptyTitle, { color: colors.text }]}>No results for "{query}"</Text>
          </View>
        ) : (
          <FlatList
            data={groups}
            keyExtractor={item => item.key}
            contentContainerStyle={[hs.list, { paddingBottom: insets.bottom + 100 }]}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              if (item.type === 'header') {
                return (
                  <View style={hs.groupHeader}>
                    <Text style={[hs.groupLabel, { color: colors.textMuted }]}>{item.label}</Text>
                    <View style={[hs.groupLine, { backgroundColor: colors.border }]} />
                  </View>
                );
              }
              return (
                <HistoryCard
                  record={item.record}
                  onPress={() => setDetail(item.record)}
                />
              );
            }}
            ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          />
        )}
      </SafeAreaView>

      <DetailModal
        record={detail}
        onClose={()  => setDetail(null)}
        onDelete={() => detail && removeRecord(detail.id)}
        onRescan={() => detail && handleRescan(detail)}
      />
    </View>
  );
}

// ── History styles ─────────────────────────────────────────────────────────────
const hs = StyleSheet.create({
  root:    { flex: 1 },
  header:     { flexDirection:'row', justifyContent:'space-between', alignItems:'center', paddingHorizontal:20, paddingTop:8, paddingBottom:12 },
  headerLeft: { flexDirection:'row', alignItems:'center', gap:12 },
  headerLogo: { width:44, height:44, borderRadius:10, overflow:'hidden' },
  title:   { fontSize:28, fontWeight:'800', letterSpacing:-0.5 },
  subtitle:{ fontSize:13, marginTop:2 },
  clearBtn:{ flexDirection:'row', alignItems:'center', gap:5, paddingHorizontal:12, paddingVertical:7, borderRadius:12, borderWidth:1 },
  clearBtnTxt: { fontSize:13, fontWeight:'600' },

  searchRow:   { flexDirection:'row', alignItems:'center', marginHorizontal:16, marginBottom:8, paddingHorizontal:12, paddingVertical:4, borderRadius:14, borderWidth:1, gap:8, height:44 },
  searchInput: { flex:1, fontSize:15, height:'100%' },

  list: { paddingHorizontal:16, paddingTop:4 },
  groupHeader: { flexDirection:'row', alignItems:'center', gap:10, marginTop:16, marginBottom:8 },
  groupLabel:  { fontSize:11, fontWeight:'700', letterSpacing:0.8 },
  groupLine:   { flex:1, height:1 },

  card:       { flexDirection:'row', alignItems:'center', borderRadius:16, borderWidth:1, padding:12, gap:12 },
  thumbWrap:  { position:'relative' },
  thumb:      { width:72, height:72, borderRadius:12, overflow:'hidden' },
  lineBadge:  { position:'absolute', top:-6, right:-6, minWidth:20, height:20, borderRadius:10, justifyContent:'center', alignItems:'center', paddingHorizontal:4 },
  lineBadgeTxt: { color:'#fff', fontSize:10, fontWeight:'800' },
  cardBody:   { flex:1, gap:6 },
  cardText:   { fontSize:16, fontWeight:'500', lineHeight:22 },
  cardMeta:   { flexDirection:'row', alignItems:'center', gap:4, flexWrap:'wrap' },
  metaTxt:    { fontSize:11 },
  metaDot:    { fontSize:11 },

  empty:      { flex:1, justifyContent:'center', alignItems:'center', gap:16, paddingBottom:80 },
  emptyIcon:  { width:90, height:90, borderRadius:45, justifyContent:'center', alignItems:'center' },
  emptyTitle: { fontSize:20, fontWeight:'700' },
  emptySub:   { fontSize:14, textAlign:'center', paddingHorizontal:40, lineHeight:22 },
});

// ── Detail modal styles ────────────────────────────────────────────────────────
const dm = StyleSheet.create({
  backdrop: { flex:1, justifyContent:'flex-end', backgroundColor:'rgba(0,0,0,0.5)' },
  sheet:    { borderTopLeftRadius:28, borderTopRightRadius:28, overflow:'hidden', maxHeight:'85%' },
  handle:   { width:36, height:4, borderRadius:2, alignSelf:'center', marginTop:12, marginBottom:8 },
  fullImg:  { width:'100%', height:220 },
  metaStrip:{ flexDirection:'row', gap:16, paddingHorizontal:20, paddingVertical:10, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  metaItem: { flexDirection:'row', alignItems:'center', gap:4 },
  metaTxt:  { fontSize:12 },
  textScroll:{ maxHeight:180 },
  lineRow:  { flexDirection:'row', alignItems:'flex-start', gap:10, paddingVertical:10 },
  linePill: { minWidth:24, height:24, borderRadius:12, justifyContent:'center', alignItems:'center', paddingHorizontal:5, marginTop:2 },
  linePillTxt: { fontSize:10, fontWeight:'800' },
  lineText: { fontSize:18, fontWeight:'500', lineHeight:28, flex:1 },
  noText:   { fontSize:15, textAlign:'center', paddingVertical:20 },
  actionRow:{ flexDirection:'row', gap:8, paddingHorizontal:16, paddingTop:12 },
  actionBtn:{ flex:1, flexDirection:'row', alignItems:'center', justifyContent:'center', gap:6, paddingVertical:13, borderRadius:13 },
  actionBtnTxt: { color:'#fff', fontWeight:'700', fontSize:14 },
});
