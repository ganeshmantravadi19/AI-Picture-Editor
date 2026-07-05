"""
Low-level pixel transformation primitives.
All functions operate on NumPy ndarrays and are agnostic to
color-channel ordering — callers must ensure correct RGB/BGR space.
"""

from __future__ import annotations

from typing import Optional, Tuple

import cv2
import numpy as np

from ..models.types import BoundingBox, ImageDimensions

# ---------------------------------------------------------------------------
# Color-space bridge utilities
# ---------------------------------------------------------------------------

# Precomputed identity mapping for LUT (256->256)
_IDENTITY_LUT: np.ndarray = np.arange(256, dtype=np.uint8)


def rgb_to_bgr(rgb_array: np.ndarray) -> np.ndarray:
    """
    Convert an RGB image array to BGR color space.
    Uses cv2.COLOR_RGB2BGR for explicit channel inversion.

    Args:
        rgb_array: HxWx3 ndarray in RGB channel order.

    Returns:
        HxWx3 ndarray in BGR channel order (new allocation).
    """
    if rgb_array.ndim != 3 or rgb_array.shape[2] != 3:
        raise ValueError(
            f"Expected HxWx3 RGB array, got shape {rgb_array.shape}"
        )
    return cv2.cvtColor(rgb_array, cv2.COLOR_RGB2BGR)


def bgr_to_rgb(bgr_array: np.ndarray) -> np.ndarray:
    """
    Convert a BGR image array to RGB color space.

    Args:
        bgr_array: HxWx3 ndarray in BGR channel order.

    Returns:
        HxWx3 ndarray in RGB channel order (new allocation).
    """
    if bgr_array.ndim != 3 or bgr_array.shape[2] != 3:
        raise ValueError(
            f"Expected HxWx3 BGR array, got shape {bgr_array.shape}"
        )
    return cv2.cvtColor(bgr_array, cv2.COLOR_BGR2RGB)


# ---------------------------------------------------------------------------
# Coordinate translation
# ---------------------------------------------------------------------------


def normalize_coordinates_to_absolute(
    center_x: float,
    center_y: float,
    width_norm: float,
    height_norm: float,
    img_width: int,
    img_height: int,
) -> Tuple[int, int, int, int]:
    """
    Convert normalized [0,1] bounding-box coordinates to absolute pixel
    coordinates with hard clipping to prevent overflow.

    Args:
        center_x:  Normalized X center [0,1].
        center_y:  Normalized Y center [0,1].
        width_norm:  Normalized width  [0,1].
        height_norm: Normalized height [0,1].
        img_width:   Image width in pixels.
        img_height:  Image height in pixels.

    Returns:
        (x1, y1, x2, y2) tuple of absolute pixel coordinates,
        where x2 > x1 and y2 > y1, clipped to image bounds.
    """
    # Scale to absolute
    cx_abs = int(round(center_x * (img_width - 1)))
    cy_abs = int(round(center_y * (img_height - 1)))
    w_abs = int(round(width_norm * img_width))
    h_abs = int(round(height_norm * img_height))

    # Compute top-left and bottom-right
    half_w = w_abs // 2
    half_h = h_abs // 2
    x1 = cx_abs - half_w
    y1 = cy_abs - half_h
    x2 = cx_abs + half_w + (w_abs % 2)  # account for odd widths
    y2 = cy_abs + half_h + (h_abs % 2)

    # Hard clipping to image bounds
    x1 = max(0, min(x1, img_width - 1))
    y1 = max(0, min(y1, img_height - 1))
    x2 = max(x1 + 1, min(x2, img_width))
    y2 = max(y1 + 1, min(y2, img_height))

    return x1, y1, x2, y2


# ---------------------------------------------------------------------------
# Core transformation functions
# ---------------------------------------------------------------------------


def apply_contrast(
    image: np.ndarray, exposure: float, /, inplace: bool = False
) -> np.ndarray:
    """
    Apply linear contrast scaling.
    Formula: output = clip(input * exposure, 0, 255)

    Args:
        image:   HxWxC uint8 ndarray.
        exposure: Contrast multiplier [0.05, 5.0].
        inplace:  When True, modifies the input array directly.

    Returns:
        Contrast-adjusted uint8 ndarray.
    """
    if inplace:
        target = image
    else:
        target = np.empty_like(image)

    np.multiply(image, exposure, out=target, casting="unsafe")
    np.clip(target, 0, 255, out=target)
    return target.astype(np.uint8, copy=False)


def apply_brightness(
    image: np.ndarray, offset: float, /, inplace: bool = False
) -> np.ndarray:
    """
    Apply linear brightness shift.
    Formula: output = clip(input + offset, 0, 255)

    Args:
        image:  HxWxC uint8 ndarray.
        offset: Brightness offset [-255, 255].
        inplace: When True, modifies the input array directly.

    Returns:
        Brightness-adjusted uint8 ndarray.
    """
    if inplace:
        target = image
    else:
        target = np.empty_like(image, dtype=np.float32)

    target_float = target.astype(np.float32, copy=False)
    np.add(image.astype(np.float32, copy=False), offset, out=target_float)
    np.clip(target_float, 0, 255, out=target_float)
    return target_float.astype(np.uint8)


def apply_convolution(
    image: np.ndarray, kernel: np.ndarray, /
) -> np.ndarray:
    """
    Apply a 2D convolution filter independently per channel.

    Args:
        image:  HxWxC uint8 ndarray.
        kernel: Square odd-dimension float kernel (e.g., 3x3, 5x5).

    Returns:
        Convolved uint8 ndarray (same shape as input).
    """
    if image.ndim == 2:
        # Single channel — reshape to HxWx1 for uniform handling
        image = image[..., np.newaxis]

    channels: list[np.ndarray] = []
    for c in range(image.shape[2]):
        filtered = cv2.filter2D(
            image[:, :, c], ddepth=-1, kernel=kernel,
            borderType=cv2.BORDER_REFLECT_101,
        )
        channels.append(filtered)

    result = np.stack(channels, axis=2)
    return np.clip(result, 0, 255).astype(np.uint8)


def apply_bilateral_filter(
    image: np.ndarray,
    diameter: int = 9,
    sigma_color: float = 75.0,
    sigma_space: float = 75.0,
    /,
) -> np.ndarray:
    """
    Edge-preserving bilateral filter.
    Smooths uniform regions while retaining sharp edges.

    Args:
        image:       HxWxC uint8 ndarray (BGR or RGB).
        diameter:    Pixel neighborhood diameter (odd).
        sigma_color: Filter sigma in color space.
        sigma_space: Filter sigma in coordinate space.

    Returns:
        Filtered uint8 ndarray.
    """
    return cv2.bilateralFilter(
        image, d=diameter, sigmaColor=sigma_color, sigmaSpace=sigma_space,
    )


def apply_lut_grading(
    image: np.ndarray,
    alpha: float = 1.4,
    beta: float = -20.0,
    channel_multipliers: Optional[list[float]] = None,
    /,
) -> np.ndarray:
    """
    Apply Look-Up Table (LUT) color grading.
    Builds a 256-entry mapping: LUT[x] = clip(alpha * x + beta, 0, 255).

    Args:
        image:              HxWxC uint8 ndarray.
        alpha:              Contrast multiplier for LUT.
        beta:               Brightness offset for LUT.
        channel_multipliers: Optional per-channel [R, G, B] multipliers
                             applied after LUT.

    Returns:
        Color-graded uint8 ndarray.
    """
    # Build the LUT
    lut = np.clip(
        np.arange(256, dtype=np.float32) * alpha + beta, 0, 255
    ).astype(np.uint8)

    # Apply LUT per channel
    result = cv2.LUT(image, lut)

    # Apply per-channel multipliers if provided
    if channel_multipliers is not None and len(channel_multipliers) == 3:
        for c in range(min(3, result.shape[2])):
            result[:, :, c] = np.clip(
                result[:, :, c].astype(np.float32) * channel_multipliers[c],
                0, 255,
            ).astype(np.uint8)

    return result


def apply_vintage_tone(
    image: np.ndarray,
    warmth: float = 15.0,
    saturation: float = 0.85,
    /,
) -> np.ndarray:
    """
    Apply a cinematic vintage tone transformation.

    The vintage 3x3 color matrix produces a faded warm tone:
        R' = 0.75*R + 0.15*G + 0.10*B
        G' = 0.10*R + 0.70*G + 0.20*B
        B' = 0.05*R + 0.10*G + 0.85*B

    After matrix application, a warmth offset is added to the R channel
    and saturation is reduced for the faded look.

    Args:
        image:      HxWxC uint8 ndarray (BGR or RGB — matrix handles
                    whatever order is given).
        warmth:     Offset added to the first channel (R) after transform.
        saturation: Saturation multiplier [0,2] applied after matrix.

    Returns:
        Vintage-toned uint8 ndarray.
    """
    # 3x3 color transformation matrix (faded vintage)
    vintage_matrix: np.ndarray = np.array(
        [
            [0.75, 0.15, 0.10],
            [0.10, 0.70, 0.20],
            [0.05, 0.10, 0.85],
        ],
        dtype=np.float32,
    )

    img_float = image.astype(np.float32)
    transformed = cv2.transform(img_float, vintage_matrix)

    # Add warmth to red channel (channel 0)
    transformed[:, :, 0] += warmth

    # Desaturate: blend with grayscale
    gray = cv2.cvtColor(
        np.clip(transformed, 0, 255).astype(np.uint8),
        cv2.COLOR_BGR2GRAY,
    )
    gray_3ch = np.stack([gray, gray, gray], axis=2).astype(np.float32)
    blended = (1.0 - saturation) * gray_3ch + saturation * transformed

    return np.clip(blended, 0, 255).astype(np.uint8)


def apply_cyberpunk_neon(
    image: np.ndarray,
    bilateral_diameter: int = 9,
    bilateral_sigma_color: float = 75.0,
    bilateral_sigma_space: float = 75.0,
    contrast_alpha: float = 1.5,
    contrast_beta: float = -25.0,
    red_multiplier: float = 0.85,
    blue_multiplier: float = 1.3,
    /,
) -> np.ndarray:
    """
    Advanced cyberpunk/neon visual pipeline.

    Pipeline:
      1. Bilateral filter (edge-preserving denoise).
      2. LUT contrast (deep shadows, bright highlights).
      3. Per-channel color shift (cyan-magenta cast).
      4. High-saturation boost.

    Args:
        image:                   HxWxC uint8 ndarray.
        bilateral_diameter:      Bilateral filter diameter.
        bilateral_sigma_color:   Bilateral color sigma.
        bilateral_sigma_space:   Bilateral space sigma.
        contrast_alpha:          LUT contrast multiplier.
        contrast_beta:           LUT shadow offset.
        red_multiplier:          Red channel multiplier (reduce = cyan cast).
        blue_multiplier:         Blue channel multiplier (increase = magenta cast).

    Returns:
        Cyberpunk-styled uint8 ndarray.
    """
    # Step 1: Bilateral filter
    filtered = cv2.bilateralFilter(
        image,
        d=bilateral_diameter,
        sigmaColor=bilateral_sigma_color,
        sigmaSpace=bilateral_sigma_space,
    )

    # Step 2: LUT contrast
    lut = np.clip(
        np.arange(256, dtype=np.float32) * contrast_alpha + contrast_beta,
        0, 255,
    ).astype(np.uint8)
    contrasted = cv2.LUT(filtered, lut)

    # Step 3: Channel multipliers for color cast
    result = contrasted.astype(np.float32)
    result[:, :, 0] *= red_multiplier    # Red channel
    result[:, :, 2] *= blue_multiplier   # Blue channel

    # Step 4: Saturation boost
    hsv = cv2.cvtColor(
        np.clip(result, 0, 255).astype(np.uint8),
        cv2.COLOR_BGR2HSV,
    ).astype(np.float32)
    hsv[:, :, 1] = np.clip(hsv[:, :, 1] * 1.4, 0, 255)
    saturated = cv2.cvtColor(
        np.clip(hsv, 0, 255).astype(np.uint8),
        cv2.COLOR_HSV2BGR,
    )

    return np.clip(saturated, 0, 255).astype(np.uint8)


def apply_crop(
    image: np.ndarray,
    center_x: float,
    center_y: float,
    width_norm: float,
    height_norm: float,
    /,
) -> np.ndarray:
    """
    Crop using normalized coordinates.

    Args:
        image:      HxWxC uint8 ndarray.
        center_x:   Normalized X center [0,1].
        center_y:   Normalized Y center [0,1].
        width_norm:  Normalized width [0,1].
        height_norm: Normalized height [0,1].

    Returns:
        Cropped uint8 ndarray.
    """
    h, w = image.shape[:2]
    x1, y1, x2, y2 = normalize_coordinates_to_absolute(
        center_x, center_y, width_norm, height_norm, w, h,
    )
    return image[y1:y2, x1:x2].copy()


def apply_resize(
    image: np.ndarray,
    target_width: int,
    target_height: int,
    maintain_aspect_ratio: bool = True,
    /,
) -> np.ndarray:
    """
    Resize image to target dimensions.

    Args:
        image:                HxWxC uint8 ndarray.
        target_width:         Desired width in pixels.
        target_height:        Desired height in pixels.
        maintain_aspect_ratio: When True, fit inside the target box while
                                preserving aspect ratio (letterboxing).

    Returns:
        Resized uint8 ndarray.
    """
    if maintain_aspect_ratio:
        h, w = image.shape[:2]
        scale = min(target_width / w, target_height / h)
        new_w = int(round(w * scale))
        new_h = int(round(h * scale))
        interp = (
            cv2.INTER_AREA if scale < 1.0 else cv2.INTER_LINEAR
        )
        return cv2.resize(image, (new_w, new_h), interpolation=interp)

    return cv2.resize(image, (target_width, target_height))
