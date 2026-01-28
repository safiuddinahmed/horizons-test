/**
 * Flower System Types
 */

export interface FlowerDefinition {
  id: number;
  name: string;
  description: string;
  color: string;
  modelPath: string; // Path to .glb model
  symbolism: string;
  defaultScale: number;
}

export type FlowerState = 'BUD' | 'BLOOMED' | 'OPEN';

export interface PlacedFlower {
  id: string;
  flowerDefinitionId: number;
  gardenId: string;
  position: {
    x: number;
    y: number;
    z: number;
  };
  rotation: number;
  scale: number;
  placedAt: Date;
  state: FlowerState;
  bloomAt?: Date;
  bloomedAt?: Date;
}

/**
 * Garden Configuration System
 */

export interface GardenConfig {
  key: string;
  displayName: string;
  description: string;
  tierAccess: 'FREE' | 'PRO' | 'PREMIUM';
  
  colors: {
    primary: string;
    secondary: string;
    sky: [string, string];
    ground: string;
    ambient: string;
  };
  
  lighting: {
    ambient: {
      color: string;
      intensity: number;
    };
    directional: {
      color: string;
      intensity: number;
      position: [number, number, number];
    };
  };
  
  environment: {
    ground: 'moss_grass' | 'lush_grass' | 'fallen_leaves' | 'snow';
    grassDensity: 'sparse' | 'medium' | 'dense'; // Grass patch density (web: sparse=10x10, medium=16x16, dense=20x20)
    trees: {
      type: 'birch' | 'maple' | 'pine' | 'mixed';
      count: number;
      spacing: 'sparse' | 'medium' | 'dense';
    };
    details: string[];
  };
}

/**
 * Helper functions
 */
export function generateFlowerId(): string {
  return `flower_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}
