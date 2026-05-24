# Grade-1 Braille YOLO11n — Model Usage & Export Guide

## Model Overview

| Property | Value |
|---|---|
| Architecture | YOLO11n (Ultralytics) |
| Task | Object Detection |
| Classes | 67 |
| Input size | 800 × 800 |
| Parameters | 2.6 M |
| GFLOPs | 6.5 |
| mAP50 (test) | **0.9856** |
| mAP50-95 (test) | **0.8115** |
| Precision | 0.9688 |
| Recall | 0.9613 |
| Dataset | grade1_dataset_updated |
| Test images | 1,063 |

### Class List (67 classes)

| Group | Classes |
|---|---|
| Digits | `0 1 2 3 4 5 6 7 8 9` |
| Uppercase | `A B C D E F G H I J K L M N O P Q R S T U V W X Y Z ENYE` |
| Lowercase | `a b c d e f g h i j k l m n o p q r s t u v w x y z enye` |
| Special | `capital  number  dot_4` |

> **Note:** The model does not detect punctuation (`? , . !`). It works best on **photos of physical braille pages** (embossed dots). Digital/synthetic braille images require additional preprocessing or fine-tuning.

---

## Available Weight Files

| File | Format | Size | Best for |
|---|---|---|---|
| `best.pt` | PyTorch | 5.3 MB | Development, fine-tuning, flexible input size |
| `best.onnx` | ONNX opset 18 | 11 MB | Cross-platform, CPU, edge devices |
| `best.torchscript` | TorchScript | 11 MB | C++ apps, pure PyTorch deployment |
| `best.engine` | TensorRT FP16 | 7.4 MB | Fastest inference on NVIDIA GPUs |

---

## Quick Start

### 1. Install dependencies

```bash
pip install ultralytics opencv-python
```

For ONNX Runtime (optional, only needed for raw ONNX inference):
```bash
pip install onnxruntime-gpu   # GPU
pip install onnxruntime       # CPU only
```

### 2. Download the weights

Clone this branch:
```bash
git clone -b weights https://github.com/karman07/braille_hack.git
cd braille_hack/weights
```

---

## How to Use

### Basic inference — PyTorch (.pt) — recommended for getting started

```python
from ultralytics import YOLO

# Load model
model = YOLO('weights/best.pt')

# Run on a single image
results = model.predict(
    source='path/to/braille_image.jpg',
    imgsz=800,
    conf=0.25,    # confidence threshold (lower for dense pages)
    iou=0.45,     # NMS IoU threshold
    device=0      # 0 = GPU, 'cpu' = CPU
)

# Print detections
for r in results:
    for box in r.boxes:
        cls_name     = model.names[int(box.cls)]
        confidence   = float(box.conf)
        x1,y1,x2,y2 = box.xyxy[0].tolist()
        print(f'{cls_name}: {confidence:.2f}  box=[{x1:.0f},{y1:.0f},{x2:.0f},{y2:.0f}]')
```

### Run on a folder of images

```python
from ultralytics import YOLO

model   = YOLO('weights/best.pt')
results = model.predict(
    source='path/to/images/',   # folder, glob, or list of paths
    imgsz=800,
    conf=0.25,
    save=True,                  # saves annotated images to runs/detect/predict/
    device=0
)
```

### Save annotated image manually

```python
from ultralytics import YOLO
import cv2

model  = YOLO('weights/best.pt')
result = model.predict('braille.jpg', imgsz=800, conf=0.25)[0]

# Draw boxes on image
annotated = result.plot()           # returns BGR numpy array
cv2.imwrite('annotated.jpg', annotated)
```

### Get only the detected characters as text (reading order)

```python
from ultralytics import YOLO
import numpy as np

model  = YOLO('weights/best.pt')
result = model.predict('braille.jpg', imgsz=800, conf=0.25)[0]

boxes   = result.boxes.xyxy.cpu().numpy()
cls_ids = result.boxes.cls.cpu().numpy().astype(int)

# Sort detections left-to-right, top-to-bottom
order = sorted(range(len(boxes)),
               key=lambda i: (int((boxes[i][1]+boxes[i][3])/2 // 60), boxes[i][0]))

text = ' '.join(model.names[cls_ids[i]] for i in order)
print('Detected:', text)
```

---

### Inference with ONNX (.onnx) — no PyTorch required

```python
from ultralytics import YOLO

model   = YOLO('weights/best.onnx')
results = model.predict('braille.jpg', imgsz=800, conf=0.25)
```

Or using raw ONNX Runtime:

```python
import onnxruntime as ort
import numpy as np
import cv2

# Load session (GPU preferred, falls back to CPU)
sess = ort.InferenceSession(
    'weights/best.onnx',
    providers=['CUDAExecutionProvider', 'CPUExecutionProvider']
)

# Preprocess image
img  = cv2.imread('braille.jpg')
img  = cv2.resize(img, (800, 800))
img  = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
blob = img.astype(np.float32) / 255.0
blob = blob.transpose(2, 0, 1)[np.newaxis]   # HWC → NCHW [1,3,800,800]

# Run inference
outputs = sess.run(None, {sess.get_inputs()[0].name: blob})
# outputs[0] shape: [1, 71, 8400]  → 4 box coords + 67 class scores × 8400 anchors

# Simple confidence filter (apply NMS separately for production use)
pred = outputs[0][0].T                         # [8400, 71]
class_scores = pred[:, 4:]
class_ids    = class_scores.argmax(axis=1)
confidences  = class_scores.max(axis=1)
mask         = confidences > 0.25

CLASS_NAMES = ['0','1','2','3','4','5','6','7','8','9',
               'A','B','C','D','E','ENYE','F','G','H','I','J','K','L','M','N',
               'O','P','Q','R','S','T','U','V','W','X','Y','Z',
               'a','b','c','capital','d','dot_4','e','enye','f','g','h','i',
               'j','k','l','m','n','number','o','p','q','r','s','t','u','v',
               'w','x','y','z']

for cid, conf in zip(class_ids[mask], confidences[mask]):
    print(f'{CLASS_NAMES[cid]}: {conf:.2f}')
```

---

### Inference with TensorRT (.engine) — fastest on NVIDIA GPU

> **Important:** `.engine` files are compiled for a specific GPU + CUDA + TensorRT version.
> If you're on a different machine, re-export from `best.pt` (see Export section below).

```python
from ultralytics import YOLO

model   = YOLO('weights/best.engine')
results = model.predict(
    'braille.jpg',
    imgsz=800,
    conf=0.25,
    half=True,    # must match the FP16 export setting
    device=0
)
```

---

### Batch inference (multiple images at once)

```python
from ultralytics import YOLO

model = YOLO('weights/best.pt')

images  = ['img1.jpg', 'img2.jpg', 'img3.jpg']
results = model.predict(images, imgsz=800, conf=0.25, batch=8, device=0)

for path, r in zip(images, results):
    n = len(r.boxes) if r.boxes else 0
    print(f'{path}: {n} detections')
```

---

### Validate accuracy on your own test set

Prepare a `data.yaml` matching this format:
```yaml
path: /path/to/your/dataset
train: train/images
val:   valid/images
test:  test/images
nc: 67
names: ['0','1','2','3','4','5','6','7','8','9',
        'A','B','C','D','E','ENYE','F','G','H','I','J','K','L','M','N',
        'O','P','Q','R','S','T','U','V','W','X','Y','Z',
        'a','b','c','capital','d','dot_4','e','enye','f','g','h','i',
        'j','k','l','m','n','number','o','p','q','r','s','t','u','v',
        'w','x','y','z']
```

Then run:
```python
from ultralytics import YOLO

model   = YOLO('weights/best.pt')
metrics = model.val(
    data='data.yaml',
    split='test',
    imgsz=800,
    batch=16,
    device=0
)
print(f'mAP50:     {metrics.box.map50:.4f}')
print(f'mAP50-95:  {metrics.box.map:.4f}')
print(f'Precision: {metrics.box.mp:.4f}')
print(f'Recall:    {metrics.box.mr:.4f}')
```

---

## How to Export (Re-generate weight files)

```bash
# Install dependencies
pip install ultralytics

# Activate environment (if on the training server)
source /home/nvidia/ramneek/venv/bin/activate
cd /home/nvidia/ramneek/data
```

### → ONNX
```python
from ultralytics import YOLO
model = YOLO('weights/best.pt')
model.export(format='onnx', imgsz=800, simplify=True, opset=18, device=0)
```

### → TorchScript
```python
from ultralytics import YOLO
model = YOLO('weights/best.pt')
model.export(format='torchscript', imgsz=800)
```

### → TensorRT FP16
```python
from ultralytics import YOLO
model = YOLO('weights/best.pt')
model.export(format='engine', imgsz=800, half=True, device=0)
```

### CLI equivalents
```bash
yolo export model=weights/best.pt format=onnx        imgsz=800 simplify=True
yolo export model=weights/best.pt format=torchscript imgsz=800
yolo export model=weights/best.pt format=engine      imgsz=800 half=True device=0
```

---

## Recommended Format by Use Case

| Use Case | Recommended |
|---|---|
| Getting started / experimenting | `best.pt` |
| Production on NVIDIA GPU | `best.engine` (TensorRT FP16) |
| CPU or non-NVIDIA deployment | `best.onnx` |
| C++ / mobile embedding | `best.onnx` or `best.torchscript` |
| Fine-tuning on new data | `best.pt` |

---

## Confidence Threshold Guide

| Scene | Recommended `conf` |
|---|---|
| Single character / sparse image | `0.40` |
| Normal braille page | `0.25` |
| Dense page (many small characters) | `0.10` |

---

## Environment Used for Training & Export

| Library | Version |
|---|---|
| Python | 3.12.3 |
| Ultralytics | 8.4.52 |
| PyTorch | 2.12.0+cu130 |
| ONNX | 1.21.0 |
| TensorRT | 10.16.1.11 |
| CUDA | 13.0 |
| GPU | NVIDIA A100-SXM4-80GB |

---

## Known Limitations

- Works best on **photos of physical braille pages**. Digital/synthetic braille (clean vector-style dot patterns) has significantly lower confidence without preprocessing or fine-tuning.
- **`best.engine` is not portable** — it must be re-exported on each new machine.
- **Input is fixed at 800×800** for `.onnx` and `.engine`. Use `.pt` for variable input sizes.
- No punctuation classes — `? , . !` are not detected.
