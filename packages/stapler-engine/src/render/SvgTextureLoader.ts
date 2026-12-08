import * as THREE from 'three';
import type { AssetManager } from '../core/AssetManager';
import type { AssetScope } from '../types/contracts';

export interface SvgRasterizeOptions {
  width: number;
  height: number;
  scope?: AssetScope;
  cacheKey?: string;
  /** Enables crisp nearest-neighbor pixel-art filtering and disables mipmaps/smoothing. */
  pixelArt?: boolean;
}

/** Builds a deterministic cache key distinguishing smooth vs pixel-art rasterization. */
export function buildTextureCacheKey(
  url: string,
  options: Pick<SvgRasterizeOptions, 'width' | 'height' | 'pixelArt' | 'cacheKey'>,
): string {
  if (options.cacheKey) {
    return options.cacheKey;
  }
  const mode = options.pixelArt ? 'px' : 'smooth';
  return `tex:${url}:${options.width}x${options.height}:${mode}`;
}

/**
 * Configures Three.js texture sampling for either crisp pixel-art sprites
 * (`NearestFilter`, no mipmaps) or smooth high-DPI vector/illustrated sprites.
 */
export function applyTextureSampling<T extends THREE.Texture>(
  texture: T,
  pixelArt = false,
): T {
  texture.colorSpace = THREE.SRGBColorSpace;
  if (pixelArt) {
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
  } else {
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
  }
  texture.needsUpdate = true;
  return texture;
}

/**
 * Fetches an SVG or raster image (.png/.webp) file and renders it cleanly onto
 * an offscreen canvas at high DPI so Three.js can render it with PBR lighting
 * and alphaTest shadows.
 */
export class SvgTextureLoader {
  constructor(private readonly assets: AssetManager) {}

  async load(url: string, options: SvgRasterizeOptions): Promise<THREE.CanvasTexture> {
    const pixelArt = options.pixelArt === true;
    const key = buildTextureCacheKey(url, options);
    const cached = this.assets.getTexture(key);
    if (cached instanceof THREE.CanvasTexture) {
      return cached;
    }

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch texture "${url}" (${response.status})`);
    }
    const cleanPath = (url.split('?')[0] ?? '').split('#')[0]?.toLowerCase() ?? '';
    const img = cleanPath.endsWith('.svg')
      ? await this.decodeSvgImage(await response.text(), options.width, options.height)
      : await this.decodeBlobImage(await response.blob(), options.width, options.height);

    const canvas = document.createElement('canvas');
    canvas.width = options.width;
    canvas.height = options.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to acquire 2D canvas context for texture rasterization');
    }

    ctx.clearRect(0, 0, options.width, options.height);
    ctx.imageSmoothingEnabled = !pixelArt;
    // Preserve aspect ratio centered within the target canvas, anchored at bottom
    const scale = Math.min(options.width / img.width, options.height / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const drawX = (options.width - drawW) * 0.5;
    const drawY = options.height - drawH;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    const texture = applyTextureSampling(new THREE.CanvasTexture(canvas), pixelArt);

    this.assets.cacheTexture(key, texture, options.scope ?? 'scene');
    return texture;
  }

  private decodeSvgImage(svgText: string, fallbackW: number, fallbackH: number): Promise<HTMLImageElement> {
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    return this.decodeBlobImage(blob, fallbackW, fallbackH);
  }

  private decodeBlobImage(blob: Blob, fallbackW: number, fallbackH: number): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const blobUrl = URL.createObjectURL(blob);
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        URL.revokeObjectURL(blobUrl);
        if (img.width === 0 || img.height === 0) {
          img.width = fallbackW;
          img.height = fallbackH;
        }
        resolve(img);
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(blobUrl);
        reject(new Error(`Failed to decode sprite image: ${String(err)}`));
      };
      img.src = blobUrl;
    });
  }
}
