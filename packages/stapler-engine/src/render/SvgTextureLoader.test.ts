import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyTextureSampling, buildTextureCacheKey } from './SvgTextureLoader';

describe('SvgTextureLoader texture sampling helpers', () => {
  it('configures NearestFilter without mipmaps when pixelArt is enabled', () => {
    const texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    applyTextureSampling(texture, true);

    expect(texture.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(texture.minFilter).toBe(THREE.NearestFilter);
    expect(texture.magFilter).toBe(THREE.NearestFilter);
    expect(texture.generateMipmaps).toBe(false);
  });

  it('configures smooth linear mipmap filtering by default', () => {
    const texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    applyTextureSampling(texture, false);

    expect(texture.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(texture.minFilter).toBe(THREE.LinearMipmapLinearFilter);
    expect(texture.magFilter).toBe(THREE.LinearFilter);
    expect(texture.generateMipmaps).toBe(true);
  });

  it('produces distinct cache keys for smooth vs pixel-art rasterization', () => {
    const smoothKey = buildTextureCacheKey('/assets/sprites/hero.png', {
      width: 64,
      height: 64,
      pixelArt: false,
    });
    const pixelKey = buildTextureCacheKey('/assets/sprites/hero.png', {
      width: 64,
      height: 64,
      pixelArt: true,
    });
    const explicitKey = buildTextureCacheKey('/assets/sprites/hero.png', {
      width: 64,
      height: 64,
      pixelArt: true,
      cacheKey: 'custom_key',
    });

    expect(smoothKey).not.toBe(pixelKey);
    expect(pixelKey).toContain(':px');
    expect(smoothKey).toContain(':smooth');
    expect(explicitKey).toBe('custom_key');
  });
});
