import React, { useEffect, useRef } from 'react';
import { Dimensions, PanResponder, StyleSheet, Text, View } from 'react-native';

const { width: W, height: H } = Dimensions.get('window');

export interface LensRect { x: number; y: number; w: number; h: number }

export const DEFAULT_LENS_RECT: LensRect = {
  x: W * 0.06,
  y: H * 0.20,
  w: W * 0.88,
  h: H * 0.36,
};

const MIN_SIZE   = 80;
const HANDLE_HIT = 38; // generous touch target

function clamp(r: LensRect): LensRect {
  const w = Math.max(MIN_SIZE, Math.min(r.w, W - 4));
  const h = Math.max(MIN_SIZE, Math.min(r.h, H - 4));
  return {
    x: Math.max(0, Math.min(r.x, W - w)),
    y: Math.max(0, Math.min(r.y, H - h)),
    w, h,
  };
}

type Handle = 'tl' | 'tr' | 'bl' | 'br' | 'center' | 'none';

function detectHandle(tx: number, ty: number, r: LensRect): Handle {
  const near = (a: number, b: number) => Math.abs(a - b) < HANDLE_HIT;
  if (near(tx, r.x)       && near(ty, r.y))       return 'tl';
  if (near(tx, r.x + r.w) && near(ty, r.y))       return 'tr';
  if (near(tx, r.x)       && near(ty, r.y + r.h)) return 'bl';
  if (near(tx, r.x + r.w) && near(ty, r.y + r.h)) return 'br';
  const inside = tx > r.x + HANDLE_HIT && tx < r.x + r.w - HANDLE_HIT
              && ty > r.y + HANDLE_HIT && ty < r.y + r.h - HANDLE_HIT;
  if (inside) return 'center';
  return 'none';
}

// ── Google-Lens L-shaped corner bracket ───────────────────────────────────────
function Corner({ pos }: { pos: 'tl' | 'tr' | 'bl' | 'br' }) {
  const ARM = 24, T = 3;
  const isL = pos === 'tl' || pos === 'bl';
  const isT = pos === 'tl' || pos === 'tr';
  return (
    <View style={{
      position: 'absolute',
      [isL ? 'left' : 'right']: -T / 2,
      [isT ? 'top'  : 'bottom']: -T / 2,
      width: ARM, height: ARM,
    }}>
      <View style={{ position:'absolute', [isT?'top':'bottom']:0, [isL?'left':'right']:0, width:ARM, height:T, borderRadius:2, backgroundColor:'#fff' }} />
      <View style={{ position:'absolute', [isL?'left':'right']:0, [isT?'top':'bottom']:0, width:T, height:ARM, borderRadius:2, backgroundColor:'#fff' }} />
    </View>
  );
}

// ── Corner drag-handle circle (visible hit-target) ────────────────────────────
function HandleDot({ pos }: { pos: 'tl' | 'tr' | 'bl' | 'br' }) {
  const isL = pos === 'tl' || pos === 'bl';
  const isT = pos === 'tl' || pos === 'tr';
  return (
    <View style={{
      position: 'absolute',
      [isL ? 'left' : 'right']: -8,
      [isT ? 'top'  : 'bottom']: -8,
      width: 16, height: 16, borderRadius: 8,
      backgroundColor: '#fff',
      shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 4, shadowOffset: { width:0, height:1 },
      elevation: 4,
    }} />
  );
}

interface Props { rect: LensRect; onRect: (r: LensRect) => void; areaH?: number }

export function LensOverlay({ rect, onRect, areaH = H }: Props) {
  const rectRef   = useRef(rect);
  const handleRef = useRef<Handle>('none');
  const startRef  = useRef<{ rect: LensRect }>({ rect });

  // Keep ref in sync with latest prop so gesture closures see current value
  useEffect(() => { rectRef.current = rect; }, [rect]);

  const pan = useRef(
    PanResponder.create({
      // Capture ALL touches so camera view cannot intercept
      onStartShouldSetPanResponder:        () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder:         () => true,
      onMoveShouldSetPanResponderCapture:  () => true,

      onPanResponderGrant: (_e, gs) => {
        // Use gestureState.x0/y0 — page coords of initial touch
        const tx = gs.x0;
        const ty = gs.y0;
        handleRef.current = detectHandle(tx, ty, rectRef.current);
        // Snapshot rect AT gesture start so cumulative dx/dy is applied correctly
        startRef.current = { rect: { ...rectRef.current } };
      },

      onPanResponderMove: (_e, gs) => {
        const { dx, dy } = gs;
        const r0 = startRef.current.rect;
        let nr: LensRect;
        switch (handleRef.current) {
          case 'tl':     nr = { x:r0.x+dx, y:r0.y+dy, w:r0.w-dx, h:r0.h-dy }; break;
          case 'tr':     nr = { x:r0.x,    y:r0.y+dy, w:r0.w+dx, h:r0.h-dy }; break;
          case 'bl':     nr = { x:r0.x+dx, y:r0.y,    w:r0.w-dx, h:r0.h+dy }; break;
          case 'br':     nr = { x:r0.x,    y:r0.y,    w:r0.w+dx, h:r0.h+dy }; break;
          case 'center': nr = { x:r0.x+dx, y:r0.y+dy, w:r0.w,    h:r0.h    }; break;
          default: return;
        }
        onRect(clamp(nr));
      },
    })
  ).current;

  const { x, y, w, h } = rect;

  return (
    <View
      style={{ position:'absolute', top:0, left:0, width:W, height:areaH, zIndex:50 }}
      {...pan.panHandlers}
    >
      {/* ── Dark overlay — 4 panels around the selection cutout ── */}
      <View style={[s.shade, { top:0,   left:0, right:0,  height:Math.max(0,y) }]} />
      <View style={[s.shade, { top:y+h, left:0, right:0,  bottom:0 }]} />
      <View style={[s.shade, { top:y,   left:0, width:Math.max(0,x), height:h }]} />
      <View style={[s.shade, { top:y,   left:x+w, right:0, height:h }]} />

      {/* ── Selection border ── */}
      <View style={[s.border, { left:x, top:y, width:w, height:h }]}>
        {/* Subtle rule-of-thirds grid */}
        <View style={[s.gridH, { top: h / 3 }]} />
        <View style={[s.gridH, { top: h * 2 / 3 }]} />
        <View style={[s.gridV, { left: w / 3 }]} />
        <View style={[s.gridV, { left: w * 2 / 3 }]} />

        {/* L-shaped corners */}
        <Corner pos="tl" /><Corner pos="tr" />
        <Corner pos="bl" /><Corner pos="br" />

        {/* Draggable dot handles */}
        <HandleDot pos="tl" /><HandleDot pos="tr" />
        <HandleDot pos="bl" /><HandleDot pos="br" />

        {/* Center move indicator */}
        <View style={s.centerDot} />

        {/* Dimension label */}
        <View style={s.sizeTag}>
          <Text style={s.sizeTxt}>{Math.round(w)} × {Math.round(h)}</Text>
        </View>
      </View>

      {/* Instruction label */}
      <View style={[s.instructionWrap, { top: y + h + 10, left: x, width: w }]}>
        <Text style={s.instructionTxt} numberOfLines={1}>Drag corners to resize · drag inside to move</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  shade: { position:'absolute', backgroundColor:'rgba(0,0,0,0.55)' },
  border: { position:'absolute', borderWidth:1.5, borderColor:'rgba(255,255,255,0.85)' },
  gridH: { position:'absolute', left:0, right:0, height:StyleSheet.hairlineWidth, backgroundColor:'rgba(255,255,255,0.2)' },
  gridV: { position:'absolute', top:0,  bottom:0, width:StyleSheet.hairlineWidth, backgroundColor:'rgba(255,255,255,0.2)' },
  centerDot: {
    position:'absolute', alignSelf:'center', top:'50%',
    width:20, height:20, borderRadius:10, marginTop:-10,
    backgroundColor:'rgba(255,255,255,0.3)',
    borderWidth:1.5, borderColor:'rgba(255,255,255,0.7)',
  },
  sizeTag: {
    position:'absolute', bottom:-24, right:0,
    backgroundColor:'rgba(0,0,0,0.65)', borderRadius:6,
    paddingHorizontal:8, paddingVertical:3,
  },
  sizeTxt: { color:'#fff', fontSize:10, fontWeight:'600' },
  instructionWrap: { position:'absolute', alignItems:'center' },
  instructionTxt:  { color:'rgba(255,255,255,0.55)', fontSize:11, letterSpacing:0.2 },
});
