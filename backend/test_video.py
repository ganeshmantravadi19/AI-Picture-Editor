"""Integration test for the video generation engine."""

import httpx
import io
import numpy as np
from PIL import Image

BASE = "http://localhost:8000"

# Create test images for video generation
print("Creating test frames...")
frames = []
for i in range(5):
    img = Image.new("RGB", (320, 240))
    pixels = img.load()
    for x in range(320):
        for y in range(240):
            r = int(255 * (x / 320))
            g = int(255 * (y / 240))
            b = int(255 * ((i / 4)))
            pixels[x, y] = (r, g, b)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=90)
    frames.append(("files", (f"frame_{i}.jpg", buf.getvalue(), "image/jpeg")))

# Test video generation from images with vintage effect
effects = [
    {"operation": "vintage_tone", "params": {"warmth": 15.0, "saturation": 0.75}, "start_frame": 0, "end_frame": -1}
]

print("Testing /api/v1/video/generate-from-images...")
r = httpx.post(
    f"{BASE}/api/v1/video/generate-from-images",
    files=frames,
    data={
        "effects_json": str(effects).replace("'", '"'),
        "fps": "10",
        "transition_frames": "10",
    },
    timeout=60,
)

if r.status_code == 200:
    resp = r.json()
    print(f"✓ Video generated!")
    print(f"  Status: {resp['status']}")
    print(f"  Total frames: {resp['total_frames']}")
    print(f"  Duration: {resp['duration_seconds']}s")
    print(f"  Processing time: {resp['processing_time_ms']}ms")
    print(f"  Effects: {resp['effects_applied']}")
    print(f"  Video base64 length: {len(resp.get('video_base64', ''))} chars")
else:
    print(f"✗ Failed: {r.status_code}")
    print(r.text)

print("\n✅ Video engine test complete!")
