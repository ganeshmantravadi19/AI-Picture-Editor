"""Quick integration test for the image processing pipeline."""

import httpx

BASE = "http://localhost:8000"

# Health check
r = httpx.get(f"{BASE}/health")
assert r.status_code == 200, f"Health check failed: {r.text}"
print("✓ Health check passed")

# Upload + process with vintage tone
with open("test_image.jpg", "rb") as f:
    files = {"file": ("test.jpg", f, "image/jpeg")}
    data = {
        "pipeline_json": '{"pipeline":[{"operation":"vintage_tone","warmth":12.0,"saturation":0.8}]}'
    }
    r = httpx.post(f"{BASE}/api/v1/process-upload", files=files, data=data, timeout=30)

assert r.status_code == 200, f"Process failed: {r.text}"
resp = r.json()
print(f"✓ Vintage tone processed in {resp['processing_time_ms']}ms")
print(f"  Original: {resp['original_dimensions']} → Result: {resp['result_dimensions']}")
print(f"  Operations: {resp['operations_applied']}")

# Upload + process with cyberpunk neon
with open("test_image.jpg", "rb") as f:
    files = {"file": ("test.jpg", f, "image/jpeg")}
    data = {
        "pipeline_json": '{"pipeline":[{"operation":"cyberpunk_neon","bilateral_diameter":9,"bilateral_sigma_color":75.0,"bilateral_sigma_space":75.0,"contrast_alpha":1.5,"contrast_beta":-25.0,"red_multiplier":0.85,"blue_multiplier":1.3}]}'
    }
    r = httpx.post(f"{BASE}/api/v1/process-upload", files=files, data=data, timeout=30)

assert r.status_code == 200, f"Cyberpunk failed: {r.text}"
resp = r.json()
print(f"✓ Cyberpunk neon processed in {resp['processing_time_ms']}ms")

# Upload + process with bilateral + convolve
with open("test_image.jpg", "rb") as f:
    files = {"file": ("test.jpg", f, "image/jpeg")}
    data = {
        "pipeline_json": '{"pipeline":[{"operation":"bilateral_filter","diameter":5,"sigma_color":50.0,"sigma_space":50.0},{"operation":"convolve","kernel":[[0,-1,0],[-1,5,-1],[0,-1,0]]}]}'
    }
    r = httpx.post(f"{BASE}/api/v1/process-upload", files=files, data=data, timeout=30)

assert r.status_code == 200, f"Convolve failed: {r.text}"
resp = r.json()
print(f"✓ Bilateral+Sharpen processed in {resp['processing_time_ms']}ms")
print(f"  Operations: {resp['operations_applied']}")

print("\n✅ All pipeline tests passed!")
