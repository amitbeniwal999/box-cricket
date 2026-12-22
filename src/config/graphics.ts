import { GraphicsTier } from '../types/game';

export interface GraphicsPreset {
  tier: GraphicsTier;
  maxPixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  antialias: boolean;
}

export const GRAPHICS_PRESETS: Record<GraphicsTier, GraphicsPreset> = {
  low: { tier: 'low', maxPixelRatio: 1.0, shadows: false, shadowMapSize: 512, antialias: false },
  medium: { tier: 'medium', maxPixelRatio: 1.5, shadows: true, shadowMapSize: 1024, antialias: true },
  high: { tier: 'high', maxPixelRatio: 2.0, shadows: true, shadowMapSize: 2048, antialias: true },
  ultra: { tier: 'ultra', maxPixelRatio: 2.5, shadows: true, shadowMapSize: 4096, antialias: true },
};

export function detectDefaultGraphics(): GraphicsTier {
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  return isMobile ? 'medium' : 'high';
}
