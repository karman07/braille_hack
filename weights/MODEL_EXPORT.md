# Grade-1 Braille YOLO11n — Model Export Guide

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
| Dataset | grade1_dataset_updated (dataset_new) |
| Training run | `data/runs/detect/train-15` |

### Class List (67 classes)

| Group | Classes |
|---|---|
| Digits | `0 1 2 3 4 5 6 7 8 9` |
| Uppercase | `A B C D E F G H I J K L M N O P Q R S T U V W X Y Z ENYE` |
| Lowercase | `a b c d e f g h i j k l m n o p q r s t u v w x y z enye` |
| Special | `capital  number  dot_4` |

---

## Exported Files

All exported files are located in:
```
/home/nvidia/ramneek/data/runs/detect/train-15/weights/
```

| File | Format | Size | Best for |
|---|---|---|---|
| `best.pt` | PyTorch weights | 5.3 MB | Training, fine-tuning, flexible inference |
| `best.onnx` | ONNX (opset 18) | 11 MB | Cross-platform, edge devices, ONNX Runtime |
| `best.torchscript` | TorchScript | 11 MB | Pure PyTorch deployment, C++ apps |
| `best.engine` | TensorRT FP16 | 7.4 MB | Maximum GPU speed on NVIDIA hardware |

---

## Environment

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

## How to Export (Re-run)

Activate the virtual environment first:
```bash
source /home/nvidia/ramneek/venv/bin/activate
cd /home/nvidia/ramneek/data
```

### PyTorch → ONNX
```python
from ultralytics import YOLO

model = YOLO('runs/detect/train-15/weights/best.pt')
model.export(
    format='onnx',
    imgsz=800,
    simplify=True,   # onnxslim optimization
    opset=18,
    device=0
)
# Output: runs/detect/train-15/weights/best.onnx
```

### PyTorch → TorchScript
```python
from ultralytics import YOLO

model = YOLO('runs/detect/train-15/weights/best.pt')
model.export(
    format='torchscript',
    imgsz=800
)
# Output: runs/detect/train-15/weights/best.torchscript
```

### PyTorch → TensorRT (FP16, fastest on GPU)
```python
from ultralytics import YOLO

model = YOLO('runs/detect/train-15/weights/best.pt')
model.export(
    format='engine',
    imgsz=800,
    half=True,    # FP16 precision
    device=0
)
# Output: runs/detect/train-15/weights/best.engine
# Note: .engine files are GPU-specific — regenerate on a different GPU
```

### CLI equivalents
```bash
# ONNX
yolo export model=runs/detect/train-15/weights/best.pt format=onnx imgsz=800 simplify=True

# TorchScript
yolo export model=runs/detect/train-15/weights/best.pt format=torchscript imgsz=800

# TensorRT FP16
yolo export model=runs/detect/train-15/weights/best.pt format=engine imgsz=800 half=True device=0
```

---

## Running Inference

### With PyTorch weights (.pt)
```python
from ultralytics import YOLO

model = YOLO('runs/detect/train-15/weights/best.pt')
results = model.predict(
    source='path/to/image.jpg',
    imgsz=800,
    conf=0.25,
    iou=0.45,
    device=0
)
for r in results:
    for box in r.boxes:
        cls_name = model.names[int(box.cls)]
        conf     = float(box.conf)
        x1,y1,x2,y2 = box.xyxy[0].tolist()
        print(f'{cls_name}: {conf:.2f}  [{x1:.0f},{y1:.0f},{x2:.0f},{y2:.0f}]')
```

### With ONNX (.onnx)
```python
from ultralytics import YOLO

model = YOLO('runs/detect/train-15/weights/best.onnx')
results = model.predict('path/to/image.jpg', imgsz=800, conf=0.25)
```

Or with raw ONNX Runtime (no Ultralytics required):
```python
import onnxruntime as ort
import numpy as np
import cv2

sess = ort.InferenceSession(
    'runs/detect/train-15/weights/best.onnx',
    providers=['CUDAExecutionProvider', 'CPUExecutionProvider']
)

img = cv2.imread('path/to/image.jpg')
img = cv2.resize(img, (800, 800))
img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
blob = img.astype(np.float32) / 255.0
blob = blob.transpose(2, 0, 1)[np.newaxis]   # HWC → NCHW

outputs = sess.run(None, {sess.get_inputs()[0].name: blob})
# outputs[0] shape: [1, 71, 8400]  (4 box coords + 67 class scores, 8400 anchors)
```

### With TensorRT (.engine) — fastest
```python
from ultralytics import YOLO

model = YOLO('runs/detect/train-15/weights/best.engine')
results = model.predict('path/to/image.jpg', imgsz=800, conf=0.25, half=True)
```

### Validation on test set
```python
from ultralytics import YOLO

model = YOLO('runs/detect/train-15/weights/best.pt')   # or .onnx / .engine
metrics = model.val(
    data='dataset_new/grade1_dataset_updated/data.yaml',
    split='test',
    imgsz=800,
    batch=16,
    device=0
)
print(f'mAP50:    {metrics.box.map50:.4f}')
print(f'mAP50-95: {metrics.box.map:.4f}')
```

---

## Recommended Format by Use Case

| Use Case | Recommended Format |
|---|---|
| Development / experimentation | `.pt` |
| Deploying on NVIDIA GPU (production) | `.engine` (TensorRT FP16) |
| Deploying on CPU or non-NVIDIA hardware | `.onnx` |
| Embedding in a C++ / mobile application | `.onnx` or `.torchscript` |
| Further fine-tuning | `.pt` |

---

## Important Notes

- **TensorRT `.engine` files are not portable** — they are compiled for the specific GPU and CUDA/TensorRT version they were built on. Re-export on any new machine.
- **ONNX is the most portable format** — runs on CPU, GPU, edge devices, and any OS with ONNX Runtime installed.
- **Input size is fixed at 800×800** for `.engine` and `.onnx`. Use `.pt` if you need a flexible input size.
- **Confidence threshold**: `0.25` recommended for balanced precision/recall. Lower to `0.10` for dense scenes.
- The model does **not** detect punctuation (`? , . !`) — only digits, uppercase/lowercase letters, and braille indicators (`capital`, `number`, `dot_4`, `enye`).
