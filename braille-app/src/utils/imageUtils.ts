import * as ImageManipulator from 'expo-image-manipulator';
import { Image } from 'react-native';

// Must match the ONNX model's expected input resolution
const MODEL_SIZE = 800;

// YOLO letterbox fill — matches Ultralytics training pipeline exactly
const PAD_VALUE = 114; // 114/255 ≈ 0.447

export interface LetterboxInfo {
  offX:  number;
  offY:  number;
  scale: number; // ratio: model pixels / original pixels
}

export interface PreprocessResult {
  tensor:    Float32Array;
  letterbox: LetterboxInfo;
  origW:     number;
  origH:     number;
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const out    = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function getImageSize(uri: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) =>
    Image.getSize(uri, (w, h) => resolve({ w, h }), reject)
  );
}

/**
 * Preprocess an image for YOLO11n inference.
 *
 * Pipeline (matches Ultralytics training):
 *   1. Get original dimensions
 *   2. Letterbox-scale so longest side = 800, preserve aspect ratio
 *   3. Pad shorter dimension with gray (114) to reach 800×800
 *   4. Normalize pixels to [0, 1] — NO extra contrast or sharpening
 *
 * Returns the tensor plus letterbox metadata needed to un-transform
 * model output coordinates back to original image space.
 */
export async function preprocessImageForYolo(uri: string): Promise<PreprocessResult> {
  // 1. Original dimensions without re-encoding
  const { w: origW, h: origH } = await getImageSize(uri);

  // 2. Letterbox dimensions — scale longest side to MODEL_SIZE
  const scale = Math.min(MODEL_SIZE / origW, MODEL_SIZE / origH);
  const newW  = Math.round(origW * scale);
  const newH  = Math.round(origH * scale);
  const offX  = Math.floor((MODEL_SIZE - newW) / 2);
  const offY  = Math.floor((MODEL_SIZE - newH) / 2);

  // 3. Resize to letterbox dimensions (lossless-ish: compress=1)
  const resized = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: newW, height: newH } }],
    { format: ImageManipulator.SaveFormat.JPEG, base64: true, compress: 1 },
  );
  if (!resized.base64) throw new Error('No base64 from manipulator');

  // 4. Decode JPEG → RGBA bytes
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const jpegJs  = require('jpeg-js');
  const decoded = jpegJs.decode(base64ToUint8Array(resized.base64), {
    useTArray: true, colorTransform: true,
  });
  const rgba: Uint8Array = decoded.data;

  // 5. Build float tensor [3, 800, 800], filled with YOLO gray pad value
  const pixels = MODEL_SIZE * MODEL_SIZE;
  const tensor = new Float32Array(3 * pixels);
  tensor.fill(PAD_VALUE / 255);

  // 6. Blit letterboxed pixels — plain /255 normalisation, no extra processing
  for (let y = 0; y < newH; y++) {
    for (let x = 0; x < newW; x++) {
      const src = (y * newW + x) * 4;
      const dst = (y + offY) * MODEL_SIZE + (x + offX);
      tensor[0 * pixels + dst] = rgba[src    ] / 255; // R
      tensor[1 * pixels + dst] = rgba[src + 1] / 255; // G
      tensor[2 * pixels + dst] = rgba[src + 2] / 255; // B
    }
  }

  return { tensor, letterbox: { offX, offY, scale }, origW, origH };
}
