import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Speech from 'expo-speech';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Clipboard, Dimensions, Image,
  Platform, Pressable, ScrollView, Share, StatusBar, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ModelStatusBar } from '@/components/ModelStatusBar';
import { LensOverlay, LensRect, DEFAULT_LENS_RECT } from '@/components/LensOverlay';
import { useModel } from '@/context/ModelContext';
import { usePreferences } from '@/context/PreferencesContext';
import { useThemeContext } from '@/context/ThemeContext';
import { useHistory } from '@/hooks/useHistory';
import { Detection, detectionsToLines, detectionsToText, parseYoloOutput } from '@/utils/inference';
import { preprocessImageForYolo, LetterboxInfo } from '@/utils/imageUtils';

const { width: W, height: H } = Dimensions.get('window');
const IMG_PANEL_H = H * 0.52;

// ── Demo data ─────────────────────────────────────────────────────────────────
const DEMO_LINES = ['hello', 'world'];
const DEMO_TEXT  = DEMO_LINES.join('\n');
const DEMO_DETS: Detection[] = [
  { x1:10,  y1:10,  x2:50,  y2:70,  cx:30,  cy:40,  score:0.97, classIdx:37, className:'h', char:'h', lineIndex:0 },
  { x1:55,  y1:10,  x2:95,  y2:70,  cx:75,  cy:40,  score:0.95, classIdx:43, className:'e', char:'e', lineIndex:0 },
  { x1:100, y1:10,  x2:140, y2:70,  cx:120, cy:40,  score:0.98, classIdx:51, className:'l', char:'l', lineIndex:0 },
  { x1:145, y1:10,  x2:185, y2:70,  cx:165, cy:40,  score:0.96, classIdx:51, className:'l', char:'l', lineIndex:0 },
  { x1:190, y1:10,  x2:230, y2:70,  cx:210, cy:40,  score:0.94, classIdx:55, className:'o', char:'o', lineIndex:0 },
  { x1:10,  y1:100, x2:50,  y2:160, cx:30,  cy:130, score:0.93, classIdx:63, className:'w', char:'w', lineIndex:1 },
  { x1:55,  y1:100, x2:95,  y2:160, cx:75,  cy:130, score:0.97, classIdx:55, className:'o', char:'o', lineIndex:1 },
  { x1:100, y1:100, x2:140, y2:160, cx:120, cy:130, score:0.95, classIdx:58, className:'r', char:'r', lineIndex:1 },
  { x1:145, y1:100, x2:185, y2:160, cx:165, cy:130, score:0.96, classIdx:51, className:'l', char:'l', lineIndex:1 },
  { x1:190, y1:100, x2:230, y2:160, cx:210, cy:130, score:0.98, classIdx:41, className:'d', char:'d', lineIndex:1 },
];

// ── Single detection box (hooks at component level, not inside map) ────────────
function DetectionBoxItem({ det, scaleX, scaleY, accent }: {
  det: Detection; scaleX: number; scaleY: number; accent: string;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, tension: 180, friction: 10 }).start();
  }, []);
  return (
    <Animated.View style={{
      position: 'absolute',
      left: det.x1 * scaleX, top: det.y1 * scaleY,
      width: (det.x2 - det.x1) * scaleX, height: (det.y2 - det.y1) * scaleY,
      borderWidth: 2, borderColor: accent, borderRadius: 5,
      opacity: anim,
      transform: [{ scale: anim.interpolate({ inputRange:[0,1], outputRange:[0.85,1] }) }],
    }}>
      <View style={[ss.boxLabel, { backgroundColor: accent }]}>
        <Text style={ss.boxLabelText}>{det.char || det.className}</Text>
      </View>
    </Animated.View>
  );
}

function DetectionBoxes({ dets, containerW, containerH, origW, origH }: {
  dets: Detection[]; containerW: number; containerH: number; origW: number; origH: number;
}) {
  const { colors } = useThemeContext();
  const scaleX = containerW / origW;
  const scaleY = containerH / origH;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {dets
        .filter(d => d.classIdx !== -1 && d.char !== ' ' && d.char !== '')
        .map((d, i) => (
          <DetectionBoxItem key={i} det={d} scaleX={scaleX} scaleY={scaleY} accent={colors.accent} />
        ))}
    </View>
  );
}

// ── Camera scan-frame corners ──────────────────────────────────────────────────
function ScanCorners({ isScanning }: { isScanning: boolean }) {
  const { colors } = useThemeContext();
  const pulse = useRef(new Animated.Value(0.7)).current;
  const scanY = useRef(new Animated.Value(0)).current;
  const FRAME_W = W * 0.78;
  const FRAME_H = FRAME_W * 0.75;

  useEffect(() => {
    if (isScanning) {
      Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 1,   duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.5, duration: 600, useNativeDriver: true }),
      ])).start();
      Animated.loop(Animated.sequence([
        Animated.timing(scanY, { toValue: 1, duration: 1800, useNativeDriver: true }),
        Animated.timing(scanY, { toValue: 0, duration: 1800, useNativeDriver: true }),
      ])).start();
    } else {
      pulse.stopAnimation(); scanY.stopAnimation();
      Animated.timing(pulse, { toValue: 0.7, duration: 200, useNativeDriver: true }).start();
    }
  }, [isScanning]);

  const arm = (isH: boolean, pos: object) => (
    <Animated.View style={[
      isH
        ? { position:'absolute', height:3, left:0, right:0, ...pos, borderRadius:2, backgroundColor:colors.accent }
        : { position:'absolute', width:3,  top:0, bottom:0, ...pos, borderRadius:2, backgroundColor:colors.accent },
      { opacity: pulse },
    ]} />
  );

  return (
    <View style={{ width: FRAME_W, height: FRAME_H, position: 'relative' }}>
      {arm(true,{top:0})}{arm(false,{left:0})}
      {arm(true,{top:0,right:0})}{arm(false,{right:0})}
      {arm(true,{bottom:0})}{arm(false,{left:0,bottom:0})}
      {arm(true,{bottom:0,right:0})}{arm(false,{right:0,bottom:0})}
      {isScanning && (
        <Animated.View style={[
          ss.scanLine, { backgroundColor: colors.accent },
          { transform:[{ translateY: scanY.interpolate({ inputRange:[0,1], outputRange:[0,FRAME_H-3] }) }] },
        ]} />
      )}
    </View>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────
export default function ScannerScreen() {
  const { colors }                              = useThemeContext();
  const { status: mStatus, isDemo, run }        = useModel();
  const { addRecord }                           = useHistory();
  const { hapticsEnabled, ttsEnabled, confidenceLevel, confidenceThreshold, nmsThreshold, setConfidence } = usePreferences();
  const [permission, requestPermission]         = useCameraPermissions();
  const insets   = useSafeAreaInsets();
  const cameraRef = useRef<CameraView>(null);

  // ── params (rescan from history) ─────────────────────────────────────────────
  const { rescanUri } = useLocalSearchParams<{ rescanUri?: string }>();

  const [isScanning,   setIsScanning]   = useState(false);
  const [showCapture,  setShowCapture]  = useState(false);
  const [resultText,   setResultText]   = useState('');
  const [resultLines,  setResultLines]  = useState<string[]>([]);
  const [detections,   setDetections]   = useState<Detection[]>([]);
  const [processingMs, setProcessingMs] = useState(0);
  const [capturedUri,  setCapturedUri]  = useState('');
  const [capturedSize, setCapturedSize] = useState({ w: 800, h: 800 });
  const [letterbox,    setLetterbox]    = useState<LetterboxInfo | undefined>();
  const [zoom,         setZoom]         = useState(0);
  const [torch,        setTorch]        = useState(false);
  const [speaking,     setSpeaking]     = useState(false);
  const [copied,       setCopied]       = useState(false);

  // ── Lens selection mode ──────────────────────────────────────────────────────
  const [lensMode,  setLensMode]  = useState(false);
  const [lensRect,  setLensRect]  = useState<LensRect>(DEFAULT_LENS_RECT);

  // ── Post-capture region selection ────────────────────────────────────────────
  const [regionMode, setRegionMode] = useState(false);
  const [regionRect, setRegionRect] = useState<LensRect | null>(null);

  const captureAnim = useRef(new Animated.Value(0)).current;
  const canAct = !isScanning && (mStatus === 'ready' || mStatus === 'demo' || isDemo);

  // ── Rescan from history ──────────────────────────────────────────────────────
  useEffect(() => {
    if (rescanUri && !showCapture && !isScanning) {
      setCapturedUri(rescanUri);
      setShowCapture(true);
      setIsScanning(true);
      runInference(rescanUri).finally(() => setIsScanning(false));
    }
  }, [rescanUri]);

  // ── Core inference (works on any URI) ────────────────────────────────────────
  const runInference = useCallback(async (uri: string) => {
    if (isDemo) {
      await new Promise(r => setTimeout(r, 900));
      setDetections(DEMO_DETS); setResultLines(DEMO_LINES); setResultText(DEMO_TEXT); setProcessingMs(0);
      addRecord({ text: DEMO_TEXT, detections: DEMO_DETS, imageUri: uri, timestamp: Date.now(), processingMs: 0 });
      return;
    }
    const t0 = Date.now();
    const { tensor, letterbox: lb, origW, origH } = await preprocessImageForYolo(uri);
    setLetterbox(lb);
    setCapturedSize({ w: origW, h: origH });
    const rawOut = await run(tensor);
    const ms     = Date.now() - t0;
    setProcessingMs(ms);
    if (rawOut) {
      const dets  = parseYoloOutput(rawOut, origW, origH, confidenceThreshold, nmsThreshold, lb);
      const lines = detectionsToLines(dets);
      const text  = lines.join('\n');
      setDetections(dets); setResultLines(lines); setResultText(text);
      addRecord({ text, detections: dets, imageUri: uri, timestamp: Date.now(), processingMs: ms });
    } else { setDetections([]); setResultLines([]); setResultText(''); }
  }, [isDemo, run, addRecord, confidenceThreshold, nmsThreshold]);

  // ── Crop to lens rect before inference (camera mode) ─────────────────────────
  async function cropAndRun(uri: string, photoW: number, photoH: number, lens: LensRect): Promise<string> {
    const scaleX = photoW / W;
    const scaleY = photoH / H;
    const crop = {
      originX: Math.max(0, Math.round(lens.x * scaleX)),
      originY: Math.max(0, Math.round(lens.y * scaleY)),
      width:   Math.min(photoW, Math.round(lens.w * scaleX)),
      height:  Math.min(photoH, Math.round(lens.h * scaleY)),
    };
    const cropped = await ImageManipulator.manipulateAsync(
      uri, [{ crop }], { format: ImageManipulator.SaveFormat.JPEG, compress: 1 }
    );
    return cropped.uri;
  }

  // ── Crop to post-capture region selection ────────────────────────────────────
  async function rescanRegion() {
    if (!regionRect || !capturedUri) return;
    const { w: origW, h: origH } = capturedSize;
    const scale  = Math.min(W / origW, IMG_PANEL_H / origH);
    const dispW  = origW * scale;
    const dispH  = origH * scale;
    const offX   = (W - dispW) / 2;
    const offY   = (IMG_PANEL_H - dispH) / 2;

    const cropOrigX = Math.max(0, Math.round((regionRect.x - offX) * origW / dispW));
    const cropOrigY = Math.max(0, Math.round((regionRect.y - offY) * origH / dispH));
    const cropOrigW = Math.min(origW - cropOrigX, Math.round(regionRect.w * origW / dispW));
    const cropOrigH = Math.min(origH - cropOrigY, Math.round(regionRect.h * origH / dispH));
    if (cropOrigW < 10 || cropOrigH < 10) return;

    const cropped = await ImageManipulator.manipulateAsync(
      capturedUri,
      [{ crop: { originX: cropOrigX, originY: cropOrigY, width: cropOrigW, height: cropOrigH } }],
      { format: ImageManipulator.SaveFormat.JPEG, compress: 1 }
    );
    setRegionMode(false);
    setRegionRect(null);
    setCapturedUri(cropped.uri);
    setIsScanning(true);
    try { await runInference(cropped.uri); } finally { setIsScanning(false); }
  }

  // ── Camera capture ────────────────────────────────────────────────────────────
  async function handleCameraScan() {
    if (!canAct || !cameraRef.current) return;
    if (hapticsEnabled) await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsScanning(true); setShowCapture(false); setRegionMode(false); setRegionRect(null);
    Animated.sequence([
      Animated.timing(captureAnim, { toValue: 1, duration: 60,  useNativeDriver: true }),
      Animated.timing(captureAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start();
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.92, base64: false, exif: false, skipProcessing: true });
      if (!photo) return;
      let uri = photo.uri;
      if (lensMode) uri = await cropAndRun(uri, photo.width, photo.height, lensRect);
      setCapturedUri(uri);
      setShowCapture(true);
      await runInference(uri);
      if (hapticsEnabled) await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      console.warn('Scan error:', e);
      if (hapticsEnabled) await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setDetections([]); setResultLines([]); setResultText(''); setShowCapture(true);
    } finally { setIsScanning(false); }
  }

  // ── Gallery upload ────────────────────────────────────────────────────────────
  async function handleUpload() {
    if (!canAct) return;
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.95 });
    if (result.canceled || !result.assets[0]) return;
    if (hapticsEnabled) await Haptics.selectionAsync();
    const asset = result.assets[0];
    setIsScanning(true); setShowCapture(false); setRegionMode(false); setRegionRect(null);
    setCapturedUri(asset.uri);
    setShowCapture(true);
    try {
      await runInference(asset.uri);
      if (hapticsEnabled) await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch { setDetections([]); setResultLines([]); setResultText(''); }
    finally   { setIsScanning(false); }
  }

  // ── TTS ───────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!showCapture || !resultText || isScanning) return;
    if (ttsEnabled) {
      setSpeaking(true);
      Speech.speak(resultText, {
        language:'en', pitch:1, rate:0.88,
        onDone:()=>setSpeaking(false), onStopped:()=>setSpeaking(false), onError:()=>setSpeaking(false),
      });
    }
    return () => { Speech.stop(); setSpeaking(false); };
  }, [showCapture, resultText]);

  function toggleSpeak() {
    if (speaking) { Speech.stop(); setSpeaking(false); }
    else if (resultText) {
      setSpeaking(true);
      Speech.speak(resultText, {
        language:'en', pitch:1, rate:0.88,
        onDone:()=>setSpeaking(false), onStopped:()=>setSpeaking(false), onError:()=>setSpeaking(false),
      });
    }
  }

  function copyText() {
    if (Platform.OS === 'web') navigator.clipboard?.writeText(resultText);
    else Clipboard.setString(resultText);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }

  async function shareText() {
    try { await Share.share({ message: `BrailleAI scan:\n\n${resultText}` }); } catch {}
  }

  function retake() {
    Speech.stop(); setSpeaking(false);
    setShowCapture(false); setRegionMode(false); setRegionRect(null);
    setResultLines([]); setResultText('');
  }

  // ── Permission screens ────────────────────────────────────────────────────────
  if (!permission) return <View style={[ss.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.accent} size="large" /></View>;

  if (!permission.granted) return (
    <View style={[ss.center, { backgroundColor: colors.background }]}>
      <View style={[ss.permIcon, { backgroundColor: colors.accentLight }]}>
        <Ionicons name="camera-outline" size={36} color={colors.accent} />
      </View>
      <Text style={[ss.permTitle, { color: colors.text }]}>Camera Access Required</Text>
      <Text style={[ss.permSub, { color: colors.textSecondary }]}>BrailleAI needs camera access to scan Braille text.</Text>
      <Pressable onPress={requestPermission} style={[ss.permBtn, { backgroundColor: colors.accent }]}>
        <Text style={ss.permBtnText}>Grant Permission</Text>
      </Pressable>
    </View>
  );

  // ── Result split-screen ───────────────────────────────────────────────────────
  if (showCapture && capturedUri) {
    const scale = Math.min(W / capturedSize.w, IMG_PANEL_H / capturedSize.h);
    const dispW = capturedSize.w * scale;
    const dispH = capturedSize.h * scale;
    const offX  = (W - dispW) / 2;
    const offY  = (IMG_PANEL_H - dispH) / 2;

    const chars   = detections.filter(d => d.classIdx !== -1 && d.char !== ' ' && d.char !== '');
    const avgConf = chars.length ? Math.round(chars.reduce((s, d) => s + d.score, 0) / chars.length * 100) : 0;
    const hasText = resultText.trim().length > 0;

    // Region selection default: entire image panel content
    const defaultRegion: LensRect = { x: offX, y: offY, w: dispW, h: dispH };

    return (
      <View style={[ss.root, { backgroundColor: colors.background }]}>
        <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

        {/* ── Image panel ── */}
        <View style={[ss.imagePanel, { height: IMG_PANEL_H, backgroundColor: '#000' }]}>
          <Image
            source={{ uri: capturedUri }}
            style={{ position:'absolute', left:offX, top:offY, width:dispW, height:dispH }}
            resizeMode="stretch"
          />
          {!isScanning && detections.length > 0 && !regionMode && (
            <View pointerEvents="none" style={{ position:'absolute', left:offX, top:offY, width:dispW, height:dispH }}>
              <DetectionBoxes dets={detections} containerW={dispW} containerH={dispH} origW={capturedSize.w} origH={capturedSize.h} />
            </View>
          )}

          {/* Region selection overlay */}
          {regionMode && (
            <LensOverlay
              rect={regionRect ?? defaultRegion}
              onRect={setRegionRect}
              areaH={IMG_PANEL_H}
            />
          )}

          {isScanning && (
            <View style={ss.scanOverlay}>
              <ActivityIndicator color="#fff" size="large" />
              <Text style={ss.scanOverlayText}>Analysing…</Text>
            </View>
          )}

          {/* Top bar */}
          <SafeAreaView style={ss.imgTopBar} edges={['top']}>
            <Pressable onPress={retake} style={ss.imgBackBtn}>
              <Ionicons name="chevron-back" size={18} color="#fff" />
              <Text style={ss.imgBackLabel}>New Scan</Text>
            </Pressable>
            <View style={ss.imgChipsRow}>
              {chars.length > 0 && <View style={ss.chip}><Text style={ss.chipTxt}>{chars.length} chars</Text></View>}
              {processingMs > 0 && <View style={ss.chip}><Text style={ss.chipTxt}>{processingMs}ms</Text></View>}
              {avgConf > 0 && <View style={ss.chip}><Text style={ss.chipTxt}>{avgConf}% avg</Text></View>}
            </View>
          </SafeAreaView>

          {/* Region-select action bar */}
          {regionMode && (
            <View style={[ss.regionBar, { backgroundColor: colors.accent }]}>
              <Pressable onPress={() => { setRegionMode(false); setRegionRect(null); }} style={ss.regionBtn}>
                <Ionicons name="close-outline" size={18} color="#fff" />
                <Text style={ss.regionBtnTxt}>Cancel</Text>
              </Pressable>
              <Pressable onPress={rescanRegion} disabled={isScanning} style={ss.regionBtn}>
                <Ionicons name="scan-outline" size={18} color="#fff" />
                <Text style={ss.regionBtnTxt}>Rescan Region</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* ── Result panel ── */}
        <View style={[ss.resultPanel, { backgroundColor: colors.background }]}>
          <View style={[ss.resultHeader, { borderBottomColor: colors.border }]}>
            <View style={ss.resultTitleRow}>
              <View style={[ss.resultDot, { backgroundColor: hasText ? (colors.success ?? '#22C55E') : colors.textMuted }]} />
              <Text style={[ss.resultTitle, { color: colors.text }]}>
                {isScanning ? 'Reading Braille…' : hasText ? 'Detected Text' : 'No Text Found'}
              </Text>
            </View>
            <View style={ss.resultActions}>
              {/* Select region button */}
              {!isScanning && (
                <Pressable onPress={() => { setRegionMode(v => !v); if (!regionRect) setRegionRect(defaultRegion); }}
                  style={[ss.headerBtn, { backgroundColor: regionMode ? colors.accent : colors.accentLight }]}>
                  <Ionicons name="crop-outline" size={16} color={regionMode ? '#fff' : colors.accent} />
                </Pressable>
              )}
              {/* TTS button */}
              <Pressable onPress={toggleSpeak} disabled={!hasText}
                style={[ss.headerBtn, { backgroundColor: speaking ? colors.accent : colors.accentLight }]}>
                <Ionicons name={speaking ? 'stop' : 'volume-high-outline'} size={16} color={speaking ? '#fff' : colors.accent} />
              </Pressable>
            </View>
          </View>

          {/* Quick confidence row */}
          <View style={[ss.confRow, { borderBottomColor: colors.border }]}>
            {(['low','medium','high'] as const).map(lvl => (
              <Pressable key={lvl} onPress={() => setConfidence(lvl)}
                style={[ss.confChip, { backgroundColor: confidenceLevel === lvl ? colors.accent : colors.accentLight }]}>
                <Text style={[ss.confChipTxt, { color: confidenceLevel === lvl ? '#fff' : colors.accent }]}>
                  {lvl === 'low' ? 'Dense' : lvl === 'medium' ? 'Normal' : 'Sparse'}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Line-by-line text */}
          <ScrollView style={ss.textScroll} contentContainerStyle={ss.textScrollContent} showsVerticalScrollIndicator={false}>
            {isScanning ? (
              <View style={ss.loadingText}><ActivityIndicator color={colors.accent} /></View>
            ) : hasText ? (
              resultLines.map((line, idx) => (
                <View key={idx} style={[ss.lineRow, idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
                  <View style={[ss.lineNumPill, { backgroundColor: colors.accentLight }]}>
                    <Text style={[ss.lineNumText, { color: colors.accent }]}>{idx + 1}</Text>
                  </View>
                  <Text selectable style={[ss.bigText, { color: colors.text, flex: 1 }]}>{line}</Text>
                </View>
              ))
            ) : (
              <Text style={[ss.emptyText, { color: colors.textMuted }]}>
                {'No Braille detected.\n\nTips:\n• Good lighting\n• Hold steady\n• Try "Dense" confidence above'}
              </Text>
            )}
          </ScrollView>

          {hasText && !isScanning && (
            <View style={[ss.actionBar, { borderTopColor: colors.border, paddingBottom: insets.bottom + 80 }]}>
              <Pressable onPress={copyText} style={({ pressed }) => [ss.actionBtn, { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 }]}>
                <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={16} color="#fff" />
                <Text style={ss.actionBtnText}>{copied ? 'Copied!' : 'Copy'}</Text>
              </Pressable>
              <Pressable onPress={shareText} style={({ pressed }) => [ss.actionBtn, { backgroundColor: colors.accentLight, opacity: pressed ? 0.85 : 1 }]}>
                <Ionicons name="share-outline" size={16} color={colors.accent} />
                <Text style={[ss.actionBtnText, { color: colors.accent }]}>Share</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    );
  }

  // ── Camera mode ───────────────────────────────────────────────────────────────
  const scanHint = mStatus === 'loading' ? 'Loading model…' : isScanning ? 'Analysing…' : isDemo ? 'Tap for demo' : 'Tap to scan';

  return (
    <View style={ss.root}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" zoom={zoom} enableTorch={torch} />
      <Animated.View pointerEvents="none" style={[ss.shutterFlash, { opacity: captureAnim }]} />

      {/* Lens selection overlay (above camera, below controls) */}
      {lensMode && <LensOverlay rect={lensRect} onRect={setLensRect} />}

      {/* Top bar */}
      <SafeAreaView style={ss.topBar} edges={['top']}>
        <View style={ss.topRow}>
          <ModelStatusBar />
          <View style={ss.topBtns}>
            <Pressable onPress={() => { setLensMode(v => !v); if (!lensMode) setLensRect(DEFAULT_LENS_RECT); }}
              style={[ss.iconBtn, { backgroundColor: lensMode ? colors.accent : 'rgba(255,255,255,0.15)' }]}>
              <Ionicons name="crop-outline" size={18} color="#fff" />
            </Pressable>
            <Pressable onPress={() => setTorch(t => !t)}
              style={[ss.iconBtn, { backgroundColor: torch ? '#F59E0B' : 'rgba(255,255,255,0.15)' }]}>
              <Ionicons name={torch ? 'flash' : 'flash-off-outline'} size={18} color="#fff" />
            </Pressable>
          </View>
        </View>
        {isDemo && (
          <View style={ss.demoBadge}>
            <Text style={ss.demoBadgeTxt}>Demo mode · run <Text style={ss.mono}>npx expo run:ios</Text> for live inference</Text>
          </View>
        )}
        {lensMode && (
          <View style={[ss.lensBadge, { backgroundColor: colors.accent }]}>
            <Ionicons name="crop-outline" size={12} color="#fff" />
            <Text style={ss.lensBadgeTxt}>Drag corners to select scan region</Text>
          </View>
        )}
      </SafeAreaView>

      {/* Zoom strip — sits just above the bottom control bar */}
      <View style={[ss.zoomRow, { bottom: insets.bottom + 220 }]} pointerEvents="box-none">
        {([0, 0.3, 0.6, 1] as const).map(z => (
          <Pressable key={z} onPress={() => setZoom(z)}
            style={[ss.zoomBtn, zoom === z && { backgroundColor: colors.accent }]}>
            <Text style={[ss.zoomTxt, { color: zoom === z ? '#fff' : 'rgba(255,255,255,0.7)' }]}>
              {z === 0 ? '1×' : z === 0.3 ? '2×' : z === 0.6 ? '3×' : '5×'}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Scan frame (shown when lens mode is off) */}
      {!lensMode && (
        <View style={ss.frameContainer} pointerEvents="none">
          <ScanCorners isScanning={isScanning} />
          <Text style={ss.frameHint}>Point at Braille text</Text>
        </View>
      )}

      {/* Bottom controls */}
      <View style={[ss.bottomBar, { paddingBottom: insets.bottom + 90 }]}>
        <View style={ss.controlsRow}>
          <Pressable onPress={handleUpload} disabled={!canAct} style={[ss.sideBtn, { opacity: canAct ? 1 : 0.35 }]}>
            <View style={ss.sideBtnInner}><Ionicons name="image-outline" size={22} color="#fff" /></View>
            <Text style={ss.sideBtnLabel}>Gallery</Text>
          </Pressable>

          <View style={ss.shutterCol}>
            {isScanning ? (
              <View style={[ss.shutterOuter, { borderColor: colors.accent }]}>
                <View style={[ss.shutterInner, { backgroundColor: colors.accent }]}>
                  <ActivityIndicator color="#fff" size="small" />
                </View>
              </View>
            ) : (
              <Pressable onPress={handleCameraScan} disabled={!canAct}
                style={({ pressed }) => [{ transform:[{ scale: pressed ? 0.93 : 1 }], opacity: canAct ? 1 : 0.4 }]}>
                <View style={[ss.shutterOuter, { borderColor: colors.accent }]}>
                  <View style={[ss.shutterInner, { backgroundColor: colors.accent }]}>
                    <View style={ss.shutterDot} />
                  </View>
                </View>
              </Pressable>
            )}
            <Text style={ss.shutterHint}>{scanHint}</Text>
          </View>

          {/* Right: lens mode reset */}
          {lensMode ? (
            <Pressable onPress={() => setLensRect(DEFAULT_LENS_RECT)} style={ss.sideBtn}>
              <View style={ss.sideBtnInner}><Ionicons name="refresh-outline" size={22} color="#fff" /></View>
              <Text style={ss.sideBtnLabel}>Reset</Text>
            </Pressable>
          ) : (
            <View style={[ss.sideBtn, { opacity: 0 }]} pointerEvents="none">
              <View style={ss.sideBtnInner} />
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const ss = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, justifyContent:'center', alignItems:'center', padding:32, gap:20 },
  shutterFlash: { ...StyleSheet.absoluteFill, backgroundColor:'#fff' },

  // ── Image panel ──────────────────────────────────────────────────────────────
  imagePanel:  { width: W, overflow:'hidden', position:'relative' },
  imgTopBar:   { position:'absolute', top:0, left:0, right:0, paddingHorizontal:12, paddingTop:4, flexDirection:'row', justifyContent:'space-between', alignItems:'flex-start' },
  imgBackBtn:  { flexDirection:'row', alignItems:'center', gap:2, backgroundColor:'rgba(0,0,0,0.5)', borderRadius:20, paddingVertical:6, paddingHorizontal:10 },
  imgBackLabel:{ color:'#fff', fontSize:13, fontWeight:'600' },
  imgChipsRow: { flexDirection:'row', gap:6, flexWrap:'wrap', justifyContent:'flex-end', flex:1, marginLeft:8 },
  chip:        { paddingHorizontal:8, paddingVertical:4, borderRadius:10, backgroundColor:'rgba(0,0,0,0.55)' },
  chipTxt:     { color:'#fff', fontSize:11, fontWeight:'600' },
  scanOverlay: { ...StyleSheet.absoluteFill, backgroundColor:'rgba(0,0,0,0.5)', justifyContent:'center', alignItems:'center', gap:12 },
  scanOverlayText: { color:'#fff', fontSize:14, fontWeight:'600', letterSpacing:0.5 },

  // Region select
  regionBar:  { position:'absolute', bottom:0, left:0, right:0, flexDirection:'row', justifyContent:'space-around', paddingVertical:10 },
  regionBtn:  { flexDirection:'row', alignItems:'center', gap:6, paddingHorizontal:16, paddingVertical:8 },
  regionBtnTxt: { color:'#fff', fontWeight:'700', fontSize:14 },

  // ── Result panel ─────────────────────────────────────────────────────────────
  resultPanel:   { flex:1, overflow:'hidden' },
  resultHeader:  { flexDirection:'row', justifyContent:'space-between', alignItems:'center', paddingHorizontal:16, paddingVertical:10, borderBottomWidth: StyleSheet.hairlineWidth },
  resultTitleRow:{ flexDirection:'row', alignItems:'center', gap:8 },
  resultDot:     { width:8, height:8, borderRadius:4 },
  resultTitle:   { fontSize:15, fontWeight:'700', letterSpacing:-0.2 },
  resultActions: { flexDirection:'row', gap:8 },
  headerBtn:     { width:34, height:34, borderRadius:17, justifyContent:'center', alignItems:'center' },

  // Confidence row (result panel)
  confRow:    { flexDirection:'row', gap:6, paddingHorizontal:16, paddingVertical:8, borderBottomWidth: StyleSheet.hairlineWidth },
  confChip:   { paddingHorizontal:14, paddingVertical:5, borderRadius:14 },
  confChipTxt:{ fontSize:12, fontWeight:'700' },

  textScroll:        { flex:1 },
  textScrollContent: { paddingHorizontal:16, paddingVertical:10 },
  lineRow:   { flexDirection:'row', alignItems:'flex-start', gap:10, paddingVertical:12, paddingHorizontal:4 },
  lineNumPill:{ minWidth:26, height:26, borderRadius:13, justifyContent:'center', alignItems:'center', paddingHorizontal:6, marginTop:5 },
  lineNumText:{ fontSize:11, fontWeight:'800' },
  bigText:   { fontSize:24, fontWeight:'500', lineHeight:36, letterSpacing:0.2 },
  emptyText: { fontSize:15, lineHeight:24, paddingHorizontal:4, paddingTop:8 },
  loadingText:{ flex:1, justifyContent:'center', alignItems:'center', paddingVertical:32 },

  actionBar:  { flexDirection:'row', gap:10, paddingHorizontal:16, paddingTop:10, borderTopWidth: StyleSheet.hairlineWidth },
  actionBtn:  { flex:1, flexDirection:'row', alignItems:'center', justifyContent:'center', gap:6, paddingVertical:13, borderRadius:13 },
  actionBtnText: { color:'#fff', fontWeight:'700', fontSize:15 },

  // Detection boxes
  boxLabel:     { position:'absolute', top:-17, left:-1, paddingHorizontal:5, paddingVertical:2, borderRadius:4 },
  boxLabelText: { color:'#fff', fontSize:11, fontWeight:'800' },

  // ── Camera mode ──────────────────────────────────────────────────────────────
  topBar:   { position:'absolute', top:0, left:0, right:0, paddingTop:8, paddingHorizontal:16, gap:8, zIndex:20 },
  topRow:   { flexDirection:'row', justifyContent:'space-between', alignItems:'center' },
  topBtns:  { flexDirection:'row', gap:8 },
  iconBtn:  { width:36, height:36, borderRadius:18, justifyContent:'center', alignItems:'center' },
  demoBadge:{ backgroundColor:'rgba(245,158,11,0.12)', borderWidth:1, borderColor:'rgba(245,158,11,0.4)', borderRadius:10, paddingHorizontal:12, paddingVertical:6 },
  demoBadgeTxt: { color:'#F59E0B', fontSize:11, textAlign:'center' },
  lensBadge:{ flexDirection:'row', alignItems:'center', gap:6, borderRadius:10, paddingHorizontal:12, paddingVertical:6, alignSelf:'center' },
  lensBadgeTxt: { color:'#fff', fontSize:11, fontWeight:'600' },
  mono:     { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize:10 },
  zoomRow:  { position:'absolute', left:0, right:0, flexDirection:'row', justifyContent:'center', gap:8, zIndex:10 },
  zoomBtn:  { paddingHorizontal:12, paddingVertical:5, borderRadius:14, backgroundColor:'rgba(0,0,0,0.4)' },
  zoomTxt:  { fontSize:12, fontWeight:'600', color:'#fff' },
  frameContainer: { ...StyleSheet.absoluteFill, justifyContent:'center', alignItems:'center', paddingBottom:120, gap:14 },
  scanLine: { position:'absolute', left:8, right:8, height:2, borderRadius:1 },
  frameHint:{ fontSize:13, letterSpacing:0.3, color:'rgba(255,255,255,0.55)' },

  bottomBar:    { position:'absolute', bottom:0, left:0, right:0, paddingHorizontal:24, paddingTop:12, backgroundColor:'rgba(0,0,0,0.45)' },
  controlsRow:  { flexDirection:'row', alignItems:'center', justifyContent:'space-between' },
  sideBtn:      { alignItems:'center', gap:6 },
  sideBtnInner: { width:56, height:56, borderRadius:18, borderWidth:1.5, borderColor:'rgba(255,255,255,0.25)', backgroundColor:'rgba(255,255,255,0.12)', justifyContent:'center', alignItems:'center' },
  sideBtnLabel: { fontSize:10, color:'rgba(255,255,255,0.7)', fontWeight:'600', letterSpacing:0.3 },
  shutterCol:   { alignItems:'center', gap:10 },
  shutterOuter: { width:80, height:80, borderRadius:40, borderWidth:3, padding:4 },
  shutterInner: { flex:1, borderRadius:36, justifyContent:'center', alignItems:'center' },
  shutterDot:   { width:28, height:28, borderRadius:14, backgroundColor:'rgba(255,255,255,0.9)' },
  shutterHint:  { fontSize:12, color:'rgba(255,255,255,0.65)', letterSpacing:0.3 },

  permIcon:    { width:80, height:80, borderRadius:40, justifyContent:'center', alignItems:'center' },
  permTitle:   { fontSize:22, fontWeight:'700', textAlign:'center' },
  permSub:     { fontSize:15, textAlign:'center', lineHeight:22, paddingHorizontal:20 },
  permBtn:     { paddingHorizontal:36, paddingVertical:15, borderRadius:16 },
  permBtnText: { color:'#fff', fontWeight:'700', fontSize:16 },
});
