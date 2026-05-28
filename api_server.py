#!/usr/bin/env python3
"""
Braille inference API server.
Receives a JPEG image (base64), runs YOLO ONNX detection, returns text + boxes.

Model output shape: [1, 71, 13125]
  71  = 4 bbox (decoded cx,cy,w,h at 800px) + 40 class scores + 27 mask coefs
  13125 = 100²+50²+25² anchors (800px input, strides 8/16/32)

Usage:
    cd braille_hack
    python api_server.py
Listens on: http://0.0.0.0:8000
"""
import base64
import time
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from braille_lookup import CLASS_NAMES, IDX_TO_CLASS

MODEL_PATH = Path(__file__).parent / "weights" / "best.onnx"
MODEL_SIZE = 800   # model was exported at imgsz=800
NUM_CLASS  = 40    # cols 4..43  (classes)
# cols 44..70 are mask coefficients — ignored for detection

CHAR_MAP: dict[str, str] = {
    **{c: c for c in "abcdefghijklmnopqrstuvwxyz"},
    "zero": "0", "one": "1", "two": "2", "three": "3", "four": "4",
    "five": "5", "six": "6", "seven": "7", "eight": "8", "nine": "9",
    "period": ".", "comma": ",", "question": "?", "exclamation": "!",
}

print(f"Loading model: {MODEL_PATH} …")
session = ort.InferenceSession(str(MODEL_PATH), providers=["CPUExecutionProvider"])
INPUT_NAME  = session.get_inputs()[0].name
OUTPUT_NAME = session.get_outputs()[0].name
print(f"Model ready. Input: {session.get_inputs()[0].shape}  Output: {session.get_outputs()[0].shape}")

app = FastAPI(title="BrailleReader API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


class ScanRequest(BaseModel):
    image: str   # base64-encoded JPEG/PNG

class Detection(BaseModel):
    x1: float; y1: float; x2: float; y2: float
    score: float; class_name: str; char: str

class ScanResponse(BaseModel):
    text: str; detections: list[Detection]; processing_ms: int


# ── preprocessing ─────────────────────────────────────────────────────────────
def preprocess(img_bgr: np.ndarray) -> tuple[np.ndarray, float, int, int]:
    """Return (tensor [1,3,800,800], scale, pad_w, pad_h) for coord recovery."""
    gray     = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
    clahe    = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(gray)
    rgb      = cv2.cvtColor(enhanced, cv2.COLOR_GRAY2RGB)

    h, w  = rgb.shape[:2]
    scale = MODEL_SIZE / max(h, w)
    nw, nh = int(w * scale), int(h * scale)
    resized = cv2.resize(rgb, (nw, nh), interpolation=cv2.INTER_LINEAR)

    pad_w = MODEL_SIZE - nw
    pad_h = MODEL_SIZE - nh
    padded = cv2.copyMakeBorder(resized, 0, pad_h, 0, pad_w,
                                cv2.BORDER_CONSTANT, value=(114, 114, 114))

    tensor = (padded.astype(np.float32) / 255.0).transpose(2, 0, 1)[None]
    return tensor, scale, pad_w, pad_h


# ── NMS ───────────────────────────────────────────────────────────────────────
def nms(dets: list[dict], iou_thresh: float) -> list[dict]:
    if not dets:
        return []
    dets = sorted(dets, key=lambda d: d["score"], reverse=True)
    keep: list[dict] = []
    suppressed = set()
    for i, a in enumerate(dets):
        if i in suppressed:
            continue
        keep.append(a)
        for j in range(i + 1, len(dets)):
            if j in suppressed:
                continue
            b = dets[j]
            xi1 = max(a["x1"], b["x1"]); yi1 = max(a["y1"], b["y1"])
            xi2 = min(a["x2"], b["x2"]); yi2 = min(a["y2"], b["y2"])
            inter = max(0.0, xi2 - xi1) * max(0.0, yi2 - yi1)
            if inter == 0:
                continue
            area_a = (a["x2"] - a["x1"]) * (a["y2"] - a["y1"])
            area_b = (b["x2"] - b["x1"]) * (b["y2"] - b["y1"])
            if inter / (area_a + area_b - inter) > iou_thresh:
                suppressed.add(j)
    return keep


# ── reading order + space inference ──────────────────────────────────────────
def sort_and_space(dets: list[dict], space_mult: float = 1.5) -> list[dict]:
    if not dets:
        return []
    avg_h = sum(d["y2"] - d["y1"] for d in dets) / len(dets)
    line_thresh = avg_h * 0.6
    by_cy = sorted(dets, key=lambda d: (d["y1"] + d["y2"]) / 2)
    lines: list[list[dict]] = []
    for d in by_cy:
        cy = (d["y1"] + d["y2"]) / 2
        line = next((l for l in lines if abs((l[0]["y1"] + l[0]["y2"]) / 2 - cy) < line_thresh), None)
        if line:
            line.append(d)
        else:
            lines.append([d])

    avg_w = sum(d["x2"] - d["x1"] for d in dets) / len(dets)
    space_thresh = avg_w * space_mult
    result: list[dict] = []
    for line in lines:
        line.sort(key=lambda d: d["x1"])
        for i, d in enumerate(line):
            result.append(d)
            if i + 1 < len(line) and line[i + 1]["x1"] - d["x2"] > space_thresh:
                result.append({**d, "char": " ", "class_name": "space", "score": 1.0})
    return result


# ── inference ─────────────────────────────────────────────────────────────────
def run_inference(img_bgr: np.ndarray, conf: float = 0.3, iou_thresh: float = 0.45) -> tuple[list[dict], int]:
    t0 = time.time()
    orig_h, orig_w = img_bgr.shape[:2]
    tensor, scale, pad_w, pad_h = preprocess(img_bgr)

    raw_out = session.run([OUTPUT_NAME], {INPUT_NAME: tensor})[0]
    # raw_out shape: [1, 71, 13125]
    # Transpose to [13125, 71]: each row is one anchor
    pred = raw_out[0].T   # [13125, 71]

    # cols 0-3: decoded cx,cy,w,h (in MODEL_SIZE px space)
    # cols 4-43: 40 class sigmoid scores
    # cols 44-70: 27 mask coefficients (ignored)
    cx = pred[:, 0]; cy = pred[:, 1]
    w  = pred[:, 2]; h  = pred[:, 3]
    class_scores = pred[:, 4 : 4 + NUM_CLASS]   # [13125, 40]

    class_ids   = class_scores.argmax(axis=1)
    confidences = class_scores.max(axis=1)

    mask = confidences >= conf
    cx, cy, w, h = cx[mask], cy[mask], w[mask], h[mask]
    class_ids   = class_ids[mask]
    confidences = confidences[mask]

    # Convert decoded cx,cy,w,h (800px) → original image coords
    x1 = ((cx - w / 2) / scale)
    y1 = ((cy - h / 2) / scale)
    x2 = ((cx + w / 2) / scale)
    y2 = ((cy + h / 2) / scale)

    dets = []
    for i in range(len(class_ids)):
        name = IDX_TO_CLASS.get(int(class_ids[i]), "unknown")
        dets.append({
            "x1": float(x1[i]), "y1": float(y1[i]),
            "x2": float(x2[i]), "y2": float(y2[i]),
            "score": float(confidences[i]),
            "class_name": name,
            "char": CHAR_MAP.get(name, "?"),
        })

    kept   = nms(dets, iou_thresh)
    result = sort_and_space(kept)
    return result, int((time.time() - t0) * 1000)


# ── endpoints ─────────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL_PATH.name, "imgsz": MODEL_SIZE}

@app.post("/scan", response_model=ScanResponse)
def scan(req: ScanRequest):
    try:
        raw      = base64.b64decode(req.image)
        arr      = np.frombuffer(raw, dtype=np.uint8)
        img_bgr  = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img_bgr is None:
            raise HTTPException(status_code=400, detail="Cannot decode image")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Decode error: {e}")

    dets, ms = run_inference(img_bgr)
    text = "".join(d["char"] for d in dets)
    return ScanResponse(
        text=text,
        detections=[Detection(**{k: d[k] for k in ("x1","y1","x2","y2","score","class_name","char")}) for d in dets],
        processing_ms=ms,
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, log_level="info")
