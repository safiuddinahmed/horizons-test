import { FlowerDefinition } from './types';

/**
 * Available flower definitions
 */
export const FLOWER_DEFINITIONS: Record<string, FlowerDefinition> = {
  daisy: {
    id: 1,
    name: 'Simple Daisy',
    description: 'A pure white daisy representing innocence and simplicity',
    color: '#FFFFFF',
    modelPath: './assets/models/flowers/Daisy.glb',
    symbolism: 'Innocence, purity, and new beginnings',
    defaultScale: 1.5
  },
  rose: {
    id: 2,
    name: 'Classic Rose',
    description: 'A timeless red rose symbolizing deep love',
    color: '#DC143C',
    modelPath: './assets/models/flowers/Rose.glb',
    symbolism: 'Timeless love and cherished memories',
    defaultScale: 0.0144
  },
  sunflower: {
    id: 3,
    name: 'Sunflower',
    description: 'A bright sunflower for unplanned moments of joy',
    color: '#FFD700',
    modelPath: './assets/models/flowers/Sunflower.glb',
    symbolism: 'Unplanned moments and spontaneous happiness',
    defaultScale: 1.35
  }
};

/**
 * Get flower definition by ID
 */
export function getFlowerDefinition(id: number): FlowerDefinition | undefined {
  return Object.values(FLOWER_DEFINITIONS).find(def => def.id === id);
}
