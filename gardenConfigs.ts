import { GardenConfig } from './types';

/**
 * Quiet Garden - Peaceful sanctuary for contemplation
 */
export const quietGarden: GardenConfig = {
  key: 'quiet_garden',
  displayName: 'Quiet Garden',
  description: 'A peaceful, timeless garden space for quiet reflection',
  tierAccess: 'FREE',
  
  colors: {
    primary: '#A8B89F',
    secondary: '#D4C5B9',
    sky: ['#E8D4C8', '#F5E8DD'],
    ground: '#C8D4B8',
    ambient: '#FFF4E0'
  },
  
  lighting: {
    ambient: {
      color: '#FFF4E0',
      intensity: 0.6
    },
    directional: {
      color: '#FFFAF0',
      intensity: 0.7,
      position: [10, 15, 5]
    }
  },
  
  environment: {
    ground: 'moss_grass',
    grassDensity: 'medium', // Web: 16x16 = 256 patches
    trees: {
      type: 'birch',
      count: 4,
      spacing: 'sparse'
    },
    details: ['pebbles', 'stone_path', 'bench', 'grass_tufts']
  }
};

/**
 * Spring Meadow - Joyful awakening with vibrant life
 */
export const springMeadow: GardenConfig = {
  key: 'spring_meadow',
  displayName: 'Spring Meadow',
  description: 'A vibrant garden shaped by renewal and fresh beginnings',
  tierAccess: 'PREMIUM',
  
  colors: {
    primary: '#4A7C59',
    secondary: '#FFE66D',
    sky: ['#87CEEB', '#E0F7FA'],
    ground: '#5A8F67',
    ambient: '#FFFACD'
  },
  
  lighting: {
    ambient: {
      color: '#FFFACD',
      intensity: 0.7
    },
    directional: {
      color: '#FFFFFF',
      intensity: 0.9,
      position: [5, 20, 5]
    }
  },
  
  environment: {
    ground: 'lush_grass',
    grassDensity: 'dense', // Web: 20x20 = 400 patches
    trees: {
      type: 'maple',
      count: 6,
      spacing: 'medium'
    },
    details: ['flower_patches', 'bushes', 'stone_path', 'grass_tufts']
  }
};

/**
 * Autumn Grove - Golden nostalgia and cherished memories
 */
export const autumnGrove: GardenConfig = {
  key: 'autumn_grove',
  displayName: 'Autumn Grove',
  description: 'A warm, golden garden made for cherished memories',
  tierAccess: 'PREMIUM',
  
  colors: {
    primary: '#A67C52',
    secondary: '#C1666B',
    sky: ['#D4A574', '#F5DEB3'],
    ground: '#8B7355',
    ambient: '#E8C4A0'
  },
  
  lighting: {
    ambient: {
      color: '#FFAA70',
      intensity: 0.65
    },
    directional: {
      color: '#FFA500',
      intensity: 0.75,
      position: [15, 10, 8]
    }
  },
  
  environment: {
    ground: 'fallen_leaves',
    grassDensity: 'medium', // Web: 16x16 = 256 patches
    trees: {
      type: 'maple',
      count: 6,
      spacing: 'medium'
    },
    details: ['leaf_piles', 'bare_branches', 'fence', 'pumpkins']
  }
};

/**
 * Winter Wonderland - Serene stillness and peaceful rest
 */
export const winterWonderland: GardenConfig = {
  key: 'winter_wonderland',
  displayName: 'Winter Wonderland',
  description: 'A serene, frost-touched garden of peaceful stillness',
  tierAccess: 'PREMIUM',
  
  colors: {
    primary: '#E8F4F8',
    secondary: '#B8C5D6',
    sky: ['#D6E4F0', '#F0F8FF'],
    ground: '#F0F8FF',
    ambient: '#E8F4F8'
  },
  
  lighting: {
    ambient: {
      color: '#E8F4F8',
      intensity: 0.8
    },
    directional: {
      color: '#FFFFFF',
      intensity: 0.6,
      position: [10, 20, 10]
    }
  },
  
  environment: {
    ground: 'snow',
    grassDensity: 'sparse', // Web: 10x10 = 100 patches
    trees: {
      type: 'pine',
      count: 5,
      spacing: 'medium'
    },
    details: ['icicles', 'snow_drifts', 'frosted_bushes', 'tracks']
  }
};

/**
 * All available gardens
 */
export const GARDEN_CONFIGS: Record<string, GardenConfig> = {
  quiet_garden: quietGarden,
  spring_meadow: springMeadow,
  autumn_grove: autumnGrove,
  winter_wonderland: winterWonderland
};
