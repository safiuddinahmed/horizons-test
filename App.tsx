import React, { useState, useRef, useCallback, useEffect } from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, SafeAreaView, Dimensions, GestureResponderEvent } from 'react-native';
import { GLView } from 'expo-gl';
import { Renderer } from 'expo-three';
import { Asset } from 'expo-asset';
import * as THREE from 'three';
import { GLTFLoader } from 'three-stdlib';
import { GARDEN_CONFIGS } from './gardenConfigs';
import { FLOWER_DEFINITIONS, getFlowerDefinition } from './flowerDefinitions';
import { GardenConfig, PlacedFlower, generateFlowerId } from './types';

const { width, height } = Dimensions.get('window');

// Pre-register assets - Flowers
const daisyAsset = require('./assets/models/flowers/Daisy.glb');
const roseAsset = require('./assets/models/flowers/Rose.glb');
const sunflowerAsset = require('./assets/models/flowers/Sunflower.glb');

// Pre-register assets - Environment
const grassAsset = require('./assets/models/environment/GrassPatch.glb');
const rocksAsset = require('./assets/models/environment/Rocks.glb');
const stonesAsset = require('./assets/models/environment/Stones.glb');
const fountainAsset = require('./assets/models/environment/Fountain.glb');
const pathAsset = require('./assets/models/environment/Path Straight.glb');

// Pre-register assets - Trees
const treeAsset = require('./assets/models/environment/Tree.glb');
const fallTreeAsset = require('./assets/models/environment/Fall Tree.glb');
const snowTreeAsset = require('./assets/models/environment/Dead Trees With Snow.glb');

export default function App() {
  const [currentGarden, setCurrentGarden] = useState<GardenConfig>(GARDEN_CONFIGS.quiet_garden);
  const [flowers, setFlowers] = useState<PlacedFlower[]>([]);
  const [selectedFlower, setSelectedFlower] = useState<PlacedFlower | null>(null);
  const [placingFlowerType, setPlacingFlowerType] = useState<number | null>(null);
  const [isFlowerPaletteOpen, setIsFlowerPaletteOpen] = useState(false);
  const [cameraDistance, setCameraDistance] = useState(14);
  const [glViewLayout, setGLViewLayout] = useState({ x: 0, y: 0, width, height });
  
  // Track touch for click vs drag detection
  const touchStartTime = useRef<number>(0);
  const touchStartPos = useRef({ x: 0, y: 0 });
  
  // Camera orbit state
  const cameraOrbitRef = useRef({ azimuth: 0, polar: Math.PI / 3.5 });
  const lastTouchPos = useRef({ x: 0, y: 0 });
  
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<any>(null);
  const flowerMeshesRef = useRef<Map<string, THREE.Group>>(new Map());
  const grassPatchModelRef = useRef<THREE.Group | null>(null);
  const flowerModelsRef = useRef<Map<number, THREE.Group>>(new Map());
  const groundPlaneRef = useRef<THREE.Mesh | null>(null);
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());
  const grassPatchesRef = useRef<THREE.Group[]>([]);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const directionalLightRef = useRef<THREE.DirectionalLight | null>(null);
  
  // Environment asset models
  const rocksModelRef = useRef<THREE.Group | null>(null);
  const stonesModelRef = useRef<THREE.Group | null>(null);
  const fountainModelRef = useRef<THREE.Group | null>(null);
  const pathModelRef = useRef<THREE.Group | null>(null);
  
  // Tree models
  const treeModelRef = useRef<THREE.Group | null>(null);
  const fallTreeModelRef = useRef<THREE.Group | null>(null);
  const snowTreeModelRef = useRef<THREE.Group | null>(null);
  
  // Track environment objects for cleanup
  const environmentObjectsRef = useRef<THREE.Object3D[]>([]);

  // Watch for garden changes and update the scene
  useEffect(() => {
    if (!sceneRef.current) return;
    
    console.log(`🔄 Switching to ${currentGarden.displayName}`);
    updateGardenScene();
  }, [currentGarden]);

  // Watch for camera distance changes and update camera position
  useEffect(() => {
    if (!cameraRef.current) return;
    
    // Update camera position based on new zoom distance
    const x = cameraDistance * Math.sin(cameraOrbitRef.current.polar) * Math.cos(cameraOrbitRef.current.azimuth);
    const y = cameraDistance * Math.cos(cameraOrbitRef.current.polar);
    const z = cameraDistance * Math.sin(cameraOrbitRef.current.polar) * Math.sin(cameraOrbitRef.current.azimuth);
    
    cameraRef.current.position.set(x, y, z);
    cameraRef.current.lookAt(0, 0, 0);
    
    console.log(`📷 Camera updated: distance=${cameraDistance}, position=(${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
  }, [cameraDistance]);

  // Update scene when garden changes
  const updateGardenScene = () => {
    if (!sceneRef.current || !grassPatchModelRef.current) return;
    
    const scene = sceneRef.current;
    
    // Update background color
    scene.background = new THREE.Color(currentGarden.colors.sky[1]);
    
    // Update ground color
    if (groundPlaneRef.current && groundPlaneRef.current.material) {
      (groundPlaneRef.current.material as THREE.MeshStandardMaterial).color.set(currentGarden.colors.ground);
    }
    
    // Update lights
    if (ambientLightRef.current) {
      ambientLightRef.current.color.set(currentGarden.lighting.ambient.color);
      ambientLightRef.current.intensity = currentGarden.lighting.ambient.intensity;
    }
    
    if (directionalLightRef.current) {
      directionalLightRef.current.color.set(currentGarden.lighting.directional.color);
      directionalLightRef.current.intensity = currentGarden.lighting.directional.intensity;
      directionalLightRef.current.position.set(...currentGarden.lighting.directional.position);
    }
    
    // Remove old grass patches
    grassPatchesRef.current.forEach((grassPatch) => {
      scene.remove(grassPatch);
    });
    grassPatchesRef.current = [];
    
    // Remove old environment objects (trees, rocks, stones, etc.)
    environmentObjectsRef.current.forEach((obj) => {
      scene.remove(obj);
    });
    environmentObjectsRef.current = [];
    
    // Regenerate grass with new density
    const density = currentGarden.environment.grassDensity;
    let spacing: number;
    let count: number;
    
    switch (density) {
      case 'sparse':
        spacing = 4;
        count = 10;
        break;
      case 'medium':
        spacing = 2.5;
        count = 16;
        break;
      case 'dense':
        spacing = 2;
        count = 20;
        break;
      default:
        spacing = 2;
        count = 20;
    }
    
    const offset = (count * spacing) / 2;
    
    for (let x = 0; x < count; x++) {
      for (let z = 0; z < count; z++) {
        const clone = grassPatchModelRef.current.clone();
        clone.position.set(
          x * spacing - offset + (Math.random() - 0.5) * 0.3,
          0,
          z * spacing - offset + (Math.random() - 0.5) * 0.3
        );
        clone.rotation.y = Math.random() * Math.PI * 2;
        
        // Apply color
        clone.traverse((child: any) => {
          if (child.isMesh && child.material) {
            child.material.color.set(currentGarden.colors.primary);
          }
        });
        
        scene.add(clone);
        grassPatchesRef.current.push(clone);
      }
    }
    
    // Add garden-specific environment assets and trees (matches web exactly)
    if (currentGarden.key === 'quiet_garden') {
      // Quiet Garden: 8 stones, 4-5 trees (scale 1.2, spread 12)
      addScatteredObjects(stonesModelRef.current, 8, 10);
      addSeasonalTrees(treeModelRef.current, 5, 12, 1.2);
      console.log('🏞️ Added Quiet Garden environment: 8 stones, 5 trees');
    }
    
    if (currentGarden.key === 'spring_meadow') {
      // Spring Meadow: Large fountain + pathways + rocks + trees
      // 1. Large fountain at center
      if (fountainModelRef.current && sceneRef.current) {
        const fountain = fountainModelRef.current.clone();
        fountain.position.set(0, 0, -5);
        fountain.scale.setScalar(4); // Large scale (web uses 4)
        fountain.castShadow = true;
        fountain.receiveShadow = true;
        sceneRef.current.add(fountain);
        environmentObjectsRef.current.push(fountain);
      }
      
      // 2. Spring pathways (12 path pieces in 4 directions from fountain)
      if (pathModelRef.current && sceneRef.current) {
        const fountainZ = -5;
        const pathSpacing = 9;
        const pathways: [number, number, number, number][] = [
          // North (from behind, positive Z)
          ...Array.from({ length: 3 }, (_, i): [number, number, number, number] => [0, 0, fountainZ + (i + 1) * pathSpacing, 0]),
          // South (from front, negative Z)
          ...Array.from({ length: 3 }, (_, i): [number, number, number, number] => [0, 0, fountainZ - (i + 1) * pathSpacing, 0]),
          // East (from right, positive X) - rotated 90°
          ...Array.from({ length: 3 }, (_, i): [number, number, number, number] => [(i + 1) * pathSpacing, 0, fountainZ, Math.PI / 2]),
          // West (from left, negative X) - rotated 90°
          ...Array.from({ length: 3 }, (_, i): [number, number, number, number] => [-(i + 1) * pathSpacing, 0, fountainZ, Math.PI / 2]),
        ];
        
        pathways.forEach(([x, y, z, rotation]) => {
          const path = pathModelRef.current!.clone();
          path.position.set(x, y, z);
          path.rotation.y = rotation;
          path.scale.setScalar(9); // Large scale for paths
          path.castShadow = true;
          path.receiveShadow = true;
          sceneRef.current!.add(path);
          environmentObjectsRef.current.push(path);
        });
      }
      
      // 3. Rocks and trees
      addScatteredObjects(rocksModelRef.current, 4, 12);
      addSeasonalTrees(treeModelRef.current, 6, 16, 1.2);
      console.log('🌸 Added Spring Meadow environment: fountain, 12 paths, 4 rocks, 6 trees');
    }
    
    if (currentGarden.key === 'autumn_grove') {
      // Autumn Grove: 10 rocks + 6 stones + 6 fall trees (scale 5.4)
      addScatteredObjects(rocksModelRef.current, 10, 14);
      addScatteredObjects(stonesModelRef.current, 6, 8);
      addSeasonalTrees(fallTreeModelRef.current, 6, 16, 5.4);
      console.log('🍂 Added Autumn Grove environment: 10 rocks, 6 stones, 6 fall trees');
    }
    
    if (currentGarden.key === 'winter_wonderland') {
      // Winter Wonderland: 12 stones + 5 snow trees (scale 63!)
      addScatteredObjects(stonesModelRef.current, 12, 15);
      addSeasonalTrees(snowTreeModelRef.current, 5, 16, 63.0);
      console.log('❄️ Added Winter Wonderland environment: 12 stones, 5 snow trees');
    }
    
    console.log(`✅ Garden updated: ${currentGarden.displayName} (${count}x${count} = ${count*count} grass patches, ${density} density)`);
  };

  const handleTouchStart = useCallback((event: GestureResponderEvent) => {
    const { locationX, locationY } = event.nativeEvent;
    touchStartTime.current = Date.now();
    touchStartPos.current = { x: locationX, y: locationY };
    lastTouchPos.current = { x: locationX, y: locationY };
  }, []);

  const handleTouchMove = useCallback((event: GestureResponderEvent) => {
    if (!cameraRef.current) return;
    
    const { locationX, locationY } = event.nativeEvent;
    
    // Calculate delta movement
    const deltaX = locationX - lastTouchPos.current.x;
    const deltaY = locationY - lastTouchPos.current.y;
    
    // Update orbit angles (simple drag-to-rotate)
    cameraOrbitRef.current.azimuth -= deltaX * 0.01; // Horizontal rotation
    cameraOrbitRef.current.polar = Math.max(
      0.1,
      Math.min(Math.PI / 2.2, cameraOrbitRef.current.polar - deltaY * 0.01)
    ); // Vertical rotation (clamped)
    
    // Update camera position based on orbit (use zoom distance)
    const x = cameraDistance * Math.sin(cameraOrbitRef.current.polar) * Math.cos(cameraOrbitRef.current.azimuth);
    const y = cameraDistance * Math.cos(cameraOrbitRef.current.polar);
    const z = cameraDistance * Math.sin(cameraOrbitRef.current.polar) * Math.sin(cameraOrbitRef.current.azimuth);
    
    cameraRef.current.position.set(x, y, z);
    cameraRef.current.lookAt(0, 0, 0);
    
    // Update last position
    lastTouchPos.current = { x: locationX, y: locationY };
  }, []);

  const handleTouchEnd = useCallback((event: GestureResponderEvent) => {
    if (!cameraRef.current) return;

    const { locationX, locationY, pageX, pageY } = event.nativeEvent;
    
    // Calculate time and distance since touch start
    const touchDuration = Date.now() - touchStartTime.current;
    const touchDistance = Math.sqrt(
      Math.pow(locationX - touchStartPos.current.x, 2) +
      Math.pow(locationY - touchStartPos.current.y, 2)
    );

    // Only count as tap if quick and didn't move much (not a drag/pan)
    // Mobile-friendly thresholds: 1000ms, 100px
    const isTap = touchDuration < 1000 && touchDistance < 100;
    
    if (!isTap) {
      console.log(`🚫 Tap ignored (drag detected): duration=${touchDuration}ms, distance=${touchDistance}px`);
      return;
    }
    
    console.log(`✅ TAP DETECTED: duration=${touchDuration}ms, distance=${touchDistance}px`);
    console.log(`📍 Touch position: locationX=${locationX}, locationY=${locationY}, pageX=${pageX}, pageY=${pageY}`);
    console.log(`📐 GLView layout: x=${glViewLayout.x}, y=${glViewLayout.y}, width=${glViewLayout.width}, height=${glViewLayout.height}`);

    // CRITICAL FIX: Convert to GLView-relative coordinates
    // pageX/pageY are absolute screen coordinates
    // We need to subtract GLView's offset to get coordinates relative to the GLView
    const glViewX = pageX - glViewLayout.x;
    const glViewY = pageY - glViewLayout.y;
    
    console.log(`📍 GLView-relative coords: glViewX=${glViewX}, glViewY=${glViewY}`);

    // Convert GLView-relative coordinates to Normalized Device Coordinates (NDC)
    const x = (glViewX / glViewLayout.width) * 2 - 1;
    const y = -(glViewY / glViewLayout.height) * 2 + 1;
    
    console.log(`📍 NDC coords: x=${x}, y=${y}`);

    raycasterRef.current.setFromCamera(new THREE.Vector2(x, y), cameraRef.current);

    // If placing a flower, raycast to ground
    if (placingFlowerType && groundPlaneRef.current) {
      const intersects = raycasterRef.current.intersectObject(groundPlaneRef.current);
      if (intersects.length > 0) {
        const point = intersects[0].point;
        addFlower(placingFlowerType, point.x, point.z);
        setPlacingFlowerType(null);
        return;
      }
    }

    // Otherwise, check if tapping a flower to select it
    const flowerObjects = Array.from(flowerMeshesRef.current.values());
    const intersects = raycasterRef.current.intersectObjects(flowerObjects, true);

    if (intersects.length > 0) {
      // Find the flower group from the intersected object
      let intersectedGroup = intersects[0].object;
      while (intersectedGroup.parent && !intersectedGroup.userData.flowerId) {
        intersectedGroup = intersectedGroup.parent as THREE.Object3D;
      }

      const flowerId = intersectedGroup.userData.flowerId;
      if (flowerId) {
        const flower = flowers.find(f => f.id === flowerId);
        if (flower) {
          setSelectedFlower(flower);
          const flowerDef = getFlowerDefinition(flower.flowerDefinitionId);
          console.log(`🌸 Flower selected: ${flowerDef?.name}, state: ${flower.state}`);
          console.log(`✅ selectedFlower state updated, bloom button should appear: ${flower.state === 'BUD'}`);
        }
      }
    } else {
      // Tapped empty space - deselect
      if (selectedFlower) {
        console.log('❌ Deselecting flower');
      }
      setSelectedFlower(null);
    }

  }, [placingFlowerType, flowers]);

  const addFlower = useCallback((flowerDefId: number, x: number, z: number) => {
    const definition = getFlowerDefinition(flowerDefId);
    if (!definition) return;

    const newFlower: PlacedFlower = {
      id: generateFlowerId(),
      flowerDefinitionId: flowerDefId,
      gardenId: currentGarden.key,
      position: { x, y: 0, z },
      rotation: Math.random() * Math.PI * 2,
      scale: definition.defaultScale,
      placedAt: new Date(),
      state: 'BUD'
    };

    setFlowers(prev => [...prev, newFlower]);
    addFlowerToScene(newFlower);
  }, [currentGarden.key]);

  const updateFlower = useCallback((flowerId: string, updates: Partial<PlacedFlower>) => {
    setFlowers(prev => prev.map(f => {
      if (f.id === flowerId) {
        const updated = { ...f, ...updates };
        // Update the 3D scene
        updateFlowerInScene(updated);
        // Update selected flower if it's the one being updated
        if (selectedFlower?.id === flowerId) {
          setSelectedFlower(updated);
        }
        return updated;
      }
      return f;
    }));
  }, [selectedFlower]);

  const updateFlowerInScene = (flower: PlacedFlower) => {
    const group = flowerMeshesRef.current.get(flower.id);
    if (!group || !sceneRef.current) return;

    // Remove old flower
    sceneRef.current.remove(group);
    flowerMeshesRef.current.delete(flower.id);

    // Add updated flower
    addFlowerToScene(flower);
  };

  const addFlowerToScene = (flower: PlacedFlower) => {
    if (!sceneRef.current) return;

    const group = new THREE.Group();
    const flowerDefinition = getFlowerDefinition(flower.flowerDefinitionId);

    if (flower.state === 'BUD') {
      // BUD STATE: Green stem + closed green sphere bud (matches web exactly!)
      
      // Green stem
      const stemGeometry = new THREE.CylinderGeometry(0.05, 0.05, 1, 8);
      const stemMaterial = new THREE.MeshStandardMaterial({ color: '#2d5016' });
      const stem = new THREE.Mesh(stemGeometry, stemMaterial);
      stem.position.y = 0.5;
      stem.castShadow = true;
      stem.receiveShadow = true;
      group.add(stem);
      
      // Closed green bud (olive green sphere)
      const budGeometry = new THREE.SphereGeometry(1, 12, 12);
      const budMaterial = new THREE.MeshStandardMaterial({ 
        color: '#6B8E23',  // Olive green
        roughness: 0.8 
      });
      const bud = new THREE.Mesh(budGeometry, budMaterial);
      bud.position.y = 1.1;
      bud.scale.set(0.3, 0.4, 0.3);  // Slightly elongated
      bud.castShadow = true;
      bud.receiveShadow = true;
      group.add(bud);
      
      // Tiny color hint at top (unopened petals peeking)
      const hintGeometry = new THREE.SphereGeometry(1, 8, 8);
      const flowerColor = flowerDefinition?.color || '#FFD700';
      const hintMaterial = new THREE.MeshStandardMaterial({ 
        color: flowerColor,
        roughness: 0.6,
        emissive: flowerColor,
        emissiveIntensity: 0.2
      });
      const hint = new THREE.Mesh(hintGeometry, hintMaterial);
      hint.position.y = 1.25;
      hint.scale.setScalar(0.08);
      group.add(hint);
      
      console.log(`🌱 Added BUD: ${flowerDefinition?.name} (green stem + sphere)`);
    } else {
      // BLOOMED STATE: Full flower model raised to y=1 (matches web)
      const flowerModel = flowerModelsRef.current.get(flower.flowerDefinitionId);
      
      if (flowerModel) {
        const clone = flowerModel.clone();
        
        // CRITICAL FIX: Ensure materials are properly cloned and applied
        clone.traverse((child: any) => {
          if (child.isMesh) {
            // Clone the material to avoid sharing references
            if (child.material) {
              child.material = child.material.clone();
              // Ensure material properties are set correctly
              child.material.needsUpdate = true;
            }
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        
        clone.scale.set(flower.scale, flower.scale, flower.scale);
        clone.position.y = 1; // Raise bloomed flower
        clone.castShadow = true;
        clone.receiveShadow = true;
        group.add(clone);
        console.log(`🌸 Added BLOOMED: ${flowerDefinition?.name} at scale ${flower.scale}`);
      } else {
        // Fallback if model not loaded
        const fallbackGeometry = new THREE.SphereGeometry(0.5, 16, 16);
        const fallbackMaterial = new THREE.MeshStandardMaterial({ 
          color: flowerDefinition?.color || '#ffffff'
        });
        const fallback = new THREE.Mesh(fallbackGeometry, fallbackMaterial);
        fallback.position.y = 1;
        fallback.castShadow = true;
        group.add(fallback);
      }
    }

    group.position.set(flower.position.x, flower.position.y, flower.position.z);
    group.rotation.y = flower.rotation;
    group.userData = { flowerId: flower.id, flowerState: flower.state };

    sceneRef.current.add(group);
    flowerMeshesRef.current.set(flower.id, group);
  };

  const onContextCreate = async (gl: any) => {
    // Setup renderer
    const renderer = new Renderer({ gl });
    renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight);
    renderer.shadowMap.enabled = true;
    rendererRef.current = renderer;

    // Setup scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(currentGarden.colors.sky[1]);
    sceneRef.current = scene;

    // Setup camera
    const camera = new THREE.PerspectiveCamera(
      60,
      gl.drawingBufferWidth / gl.drawingBufferHeight,
      0.1,
      1000
    );
    camera.position.set(0, 8, 12);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    // Add lights and store refs
    const ambientLight = new THREE.AmbientLight(
      currentGarden.lighting.ambient.color,
      currentGarden.lighting.ambient.intensity
    );
    ambientLightRef.current = ambientLight;
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(
      currentGarden.lighting.directional.color,
      currentGarden.lighting.directional.intensity
    );
    directionalLight.position.set(...currentGarden.lighting.directional.position);
    directionalLight.castShadow = true;
    directionalLightRef.current = directionalLight;
    scene.add(directionalLight);

    // Add ground
    const groundGeometry = new THREE.PlaneGeometry(60, 60);
    const groundMaterial = new THREE.MeshStandardMaterial({ 
      color: currentGarden.colors.ground 
    });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    groundPlaneRef.current = ground;
    scene.add(ground);

    // Load and add grass patches
    await loadGrassPatches(scene, currentGarden.colors.primary);

    // Load flower models
    await loadFlowerModels();

    // Load environment assets (rocks, stones, fountain, paths)
    await loadEnvironmentAssets();

    // Load tree assets (3 types for seasons)
    await loadTreeAssets();

    // Animation loop
    const render = () => {
      requestAnimationFrame(render);
      renderer.render(scene, camera);
      gl.endFrameEXP();
    };
    render();
  };

  const loadGrassPatches = async (scene: THREE.Scene, color: string) => {
    try {
      // Load grass patch model
      const asset = Asset.fromModule(grassAsset);
      await asset.downloadAsync();
      
      if (!asset.localUri) {
        console.error('Failed to download grass asset');
        return;
      }
      
      const loader = new GLTFLoader();
      loader.load(
        asset.localUri,
        (gltf: any) => {
          grassPatchModelRef.current = gltf.scene;
          console.log('✅ Grass model loaded successfully');
          
          // Get density from current garden config (matches web exactly)
          const density = currentGarden.environment.grassDensity;
          let spacing: number;
          let count: number;
          
          switch (density) {
            case 'sparse':
              spacing = 4;
              count = 10; // 10x10 = 100 patches
              break;
            case 'medium':
              spacing = 2.5;
              count = 16; // 16x16 = 256 patches
              break;
            case 'dense':
              spacing = 2;
              count = 20; // 20x20 = 400 patches
              break;
            default:
              spacing = 2;
              count = 20;
          }
          
          const offset = (count * spacing) / 2;
          
          // Clear existing grass patches
          grassPatchesRef.current = [];
          
          for (let x = 0; x < count; x++) {
            for (let z = 0; z < count; z++) {
              const clone = gltf.scene.clone();
              clone.position.set(
                x * spacing - offset + (Math.random() - 0.5) * 0.3,
                0,
                z * spacing - offset + (Math.random() - 0.5) * 0.3
              );
              clone.rotation.y = Math.random() * Math.PI * 2;
              
              // Apply color
              clone.traverse((child: any) => {
                if (child.isMesh && child.material) {
                  child.material.color.set(color);
                }
              });
              
              scene.add(clone);
              // Store ref for later updates
              grassPatchesRef.current.push(clone);
            }
          }
          console.log(`✅ Added ${count * count} grass patches (${density} density)`);
        },
        undefined,
        (error: any) => console.error('Error loading grass model:', error)
      );
    } catch (error) {
      console.error('Error loading grass asset:', error);
    }
  };

  const loadFlowerModels = async () => {
    const loader = new GLTFLoader();
    const flowerAssets = [
      { id: 1, asset: daisyAsset, name: 'Daisy' },
      { id: 2, asset: roseAsset, name: 'Rose' },
      { id: 3, asset: sunflowerAsset, name: 'Sunflower' }
    ];

    for (const { id, asset, name } of flowerAssets) {
      try {
        const assetModule = Asset.fromModule(asset);
        await assetModule.downloadAsync();
        
        if (!assetModule.localUri) {
          console.error(`Failed to download ${name} asset`);
          continue;
        }

        await new Promise<void>((resolve, reject) => {
          loader.load(
            assetModule.localUri!,
            (gltf: any) => {
              flowerModelsRef.current.set(id, gltf.scene);
              console.log(`✅ ${name} model loaded`);
              resolve();
            },
            undefined,
            (error: any) => {
              console.error(`Error loading ${name} model:`, error);
              reject(error);
            }
          );
        });
      } catch (error) {
        console.error(`Error with ${name} asset:`, error);
      }
    }
    console.log(`✅ Loaded ${flowerModelsRef.current.size} flower models`);
  };

  const loadEnvironmentAssets = async () => {
    const loader = new GLTFLoader();
    const envAssets = [
      { asset: rocksAsset, name: 'Rocks', ref: rocksModelRef },
      { asset: stonesAsset, name: 'Stones', ref: stonesModelRef },
      { asset: fountainAsset, name: 'Fountain', ref: fountainModelRef },
      { asset: pathAsset, name: 'Path', ref: pathModelRef }
    ];

    for (const { asset, name, ref } of envAssets) {
      try {
        const assetModule = Asset.fromModule(asset);
        await assetModule.downloadAsync();
        
        if (!assetModule.localUri) {
          console.error(`Failed to download ${name} asset`);
          continue;
        }

        await new Promise<void>((resolve, reject) => {
          loader.load(
            assetModule.localUri!,
            (gltf: any) => {
              ref.current = gltf.scene;
              console.log(`✅ ${name} model loaded`);
              resolve();
            },
            undefined,
            (error: any) => {
              console.error(`Error loading ${name} model:`, error);
              reject(error);
            }
          );
        });
      } catch (error) {
        console.error(`Error with ${name} asset:`, error);
      }
    }
    console.log('✅ Environment assets loaded');
  };

  const loadTreeAssets = async () => {
    const loader = new GLTFLoader();
    const treeAssets = [
      { asset: treeAsset, name: 'Tree', ref: treeModelRef },
      { asset: fallTreeAsset, name: 'Fall Tree', ref: fallTreeModelRef },
      { asset: snowTreeAsset, name: 'Snow Tree', ref: snowTreeModelRef }
    ];

    for (const { asset, name, ref } of treeAssets) {
      try {
        const assetModule = Asset.fromModule(asset);
        await assetModule.downloadAsync();
        
        if (!assetModule.localUri) {
          console.error(`Failed to download ${name} asset`);
          continue;
        }

        await new Promise<void>((resolve, reject) => {
          loader.load(
            assetModule.localUri!,
            (gltf: any) => {
              ref.current = gltf.scene;
              console.log(`✅ ${name} model loaded`);
              resolve();
            },
            undefined,
            (error: any) => {
              console.error(`Error loading ${name} model:`, error);
              reject(error);
            }
          );
        });
      } catch (error) {
        console.error(`Error with ${name} asset:`, error);
      }
    }
    console.log('✅ Tree assets loaded');
  };

  // Helper: Add random scattered environment objects (rocks, stones)
  const addScatteredObjects = (model: THREE.Group | null, count: number, spread: number, scale: number = 1) => {
    if (!model || !sceneRef.current) return;
    
    for (let i = 0; i < count; i++) {
      const clone = model.clone();
      const angle = Math.random() * Math.PI * 2;
      const distance = Math.random() * spread;
      const x = Math.cos(angle) * distance;
      const z = Math.sin(angle) * distance;
      
      clone.position.set(x, 0, z);
      clone.rotation.y = Math.random() * Math.PI * 2;
      clone.scale.setScalar(0.8 + Math.random() * 0.4); // Random size variation
      clone.castShadow = true;
      clone.receiveShadow = true;
      
      sceneRef.current.add(clone);
      environmentObjectsRef.current.push(clone);
    }
  };

  // Helper: Add seasonal trees around garden perimeter
  const addSeasonalTrees = (model: THREE.Group | null, count: number, spread: number, scale: number) => {
    if (!model || !sceneRef.current) return;
    
    for (let i = 0; i < count; i++) {
      const clone = model.clone();
      // Position around perimeter
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const distance = spread + Math.random() * 3;
      const x = Math.cos(angle) * distance;
      const z = Math.sin(angle) * distance;
      
      clone.position.set(x, 0, z);
      clone.rotation.y = Math.random() * Math.PI * 2;
      clone.scale.setScalar(scale);
      clone.castShadow = true;
      clone.receiveShadow = true;
      
      sceneRef.current.add(clone);
      environmentObjectsRef.current.push(clone);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Garden Selector */}
      <View style={styles.gardenSelector}>
        <Text style={styles.selectorTitle}>🌸 Select Garden</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {Object.values(GARDEN_CONFIGS).map((garden) => (
            <TouchableOpacity
              key={garden.key}
              style={[
                styles.gardenButton,
                currentGarden.key === garden.key && styles.gardenButtonActive
              ]}
              onPress={() => setCurrentGarden(garden)}
            >
              <Text style={styles.gardenButtonText}>{garden.displayName}</Text>
              <Text style={styles.gardenTierText}>{garden.tierAccess}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* 3D View */}
      <GLView 
        style={styles.glView} 
        onContextCreate={onContextCreate}
        onLayout={(event) => {
          const { x, y, width, height } = event.nativeEvent.layout;
          setGLViewLayout({ x, y, width, height });
          console.log(`📐 GLView layout: x=${x}, y=${y}, width=${width}, height=${height}`);
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      />

      {/* Zoom Controls - Top right */}
      {!selectedFlower && (
        <View style={styles.zoomControls}>
          <TouchableOpacity
            style={styles.zoomButton}
            onPress={() => {
              setCameraDistance(prev => Math.max(8, prev - 2));
              console.log(`🔍 Zoom In: distance=${cameraDistance - 2}`);
            }}
          >
            <Text style={styles.zoomButtonText}>+</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.zoomButton}
            onPress={() => {
              setCameraDistance(prev => Math.min(40, prev + 2));
              console.log(`🔍 Zoom Out: distance=${cameraDistance + 2}`);
            }}
          >
            <Text style={styles.zoomButtonText}>−</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Add Flower Button - Below garden selector */}
      {!isFlowerPaletteOpen && !selectedFlower && (
        <TouchableOpacity
          style={styles.addFlowerButton}
          onPress={() => {
            console.log('🌸 Flower palette button tapped!');
            setIsFlowerPaletteOpen(true);
          }}
        >
          <Text style={styles.addFlowerButtonText}>🌸 Add Flowers</Text>
        </TouchableOpacity>
      )}

      {/* Flower Palette Modal - Only shows when open */}
      {isFlowerPaletteOpen && (
        <View style={styles.flowerPaletteModal}>
          <View style={styles.flowerPalette}>
            {/* Close button for palette */}
            <View style={styles.paletteHeader}>
              <Text style={styles.paletteTitle}>🌺 Add Flowers</Text>
              <TouchableOpacity
                style={styles.paletteCloseButton}
                onPress={() => setIsFlowerPaletteOpen(false)}
              >
                <Text style={styles.paletteCloseButtonText}>✕</Text>
              </TouchableOpacity>
            </View>
            
            {Object.values(FLOWER_DEFINITIONS).map((flower) => (
              <TouchableOpacity
                key={flower.id}
                style={[
                  styles.flowerButton,
                  placingFlowerType === flower.id && styles.flowerButtonActive
                ]}
                onPress={() => {
                  setPlacingFlowerType(flower.id);
                  setIsFlowerPaletteOpen(false); // Auto-close after selection
                }}
              >
                <Text style={styles.flowerButtonText}>{flower.name}</Text>
                <Text style={styles.flowerSymbolism}>{flower.symbolism}</Text>
              </TouchableOpacity>
            ))}
            
            {/* Helper Text */}
            <View style={styles.paletteHelper}>
              <Text style={styles.paletteHelperText}>
                {placingFlowerType 
                  ? '👆 Tap garden to place flower' 
                  : 'Tap a flower to place it'}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Garden Info - Hides when flower selected (matches web) */}
      {!selectedFlower && (
        <View style={styles.gardenInfo}>
          <Text style={styles.infoTitle}>{currentGarden.displayName}</Text>
          <Text style={styles.infoText}>{currentGarden.description}</Text>
          <Text style={styles.infoText}>{flowers.length} flower{flowers.length !== 1 ? 's' : ''} planted</Text>
        </View>
      )}

      {/* Romantic Card Panel - Shows when ANY flower is selected (like web) */}
      {selectedFlower && (
        <View style={styles.cardPanel}>
          <ScrollView style={styles.cardScroll}>
            {/* Close Button */}
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => {
                console.log('✕ Closing card panel');
                setSelectedFlower(null);
              }}
            >
              <Text style={styles.closeButtonText}>✕</Text>
            </TouchableOpacity>

            {/* Header */}
            <View style={styles.cardHeader}>
              <Text style={styles.cardForYou}>💝 For You</Text>
              <Text style={styles.cardFlowerIcon}>
                {selectedFlower.flowerDefinitionId === 1 ? '🌼' : 
                 selectedFlower.flowerDefinitionId === 2 ? '🌹' : '🌻'}
              </Text>
              <Text style={styles.cardFlowerName}>
                {getFlowerDefinition(selectedFlower.flowerDefinitionId)?.name}
              </Text>
              <View style={styles.cardStateBadge}>
                <Text style={styles.cardStateBadgeText}>
                  {selectedFlower.state === 'BUD' ? '🌱 A surprise waiting to bloom' : '🌸 In full bloom'}
                </Text>
              </View>
              <Text style={styles.cardPlantedDate}>
                Planted with love on {selectedFlower.placedAt.toLocaleDateString()}
              </Text>
            </View>

            {/* Symbolism Quote */}
            <View style={styles.cardQuote}>
              <Text style={styles.cardQuoteText}>
                {getFlowerDefinition(selectedFlower.flowerDefinitionId)?.symbolism}
              </Text>
            </View>

            {/* Description */}
            <View style={styles.cardDescription}>
              <Text style={styles.cardDescriptionText}>
                {getFlowerDefinition(selectedFlower.flowerDefinitionId)?.description}
              </Text>
            </View>

            {/* State Message */}
            {selectedFlower.state === 'BUD' && (
              <View style={styles.cardBudMessage}>
                <Text style={styles.cardBudMessageIcon}>🌱</Text>
                <Text style={styles.cardBudMessageText}>
                  Your surprise is waiting to bloom!{'\n'}
                  <Text style={styles.cardBudMessageHighlight}>
                    Tap below to see the magic ✨
                  </Text>
                </Text>
              </View>
            )}

            {selectedFlower.state === 'BLOOMED' && (
              <View style={styles.cardBloomedMessage}>
                <Text style={styles.cardBloomedMessageIcon}>🌸</Text>
                <Text style={styles.cardBloomedMessageText}>
                  This beautiful flower has bloomed,{'\n'}just for you 💝
                </Text>
              </View>
            )}
          </ScrollView>

          {/* Bloom Button - Bottom of Card (only for buds) */}
          {selectedFlower.state === 'BUD' && (
            <TouchableOpacity
              style={styles.cardBloomButton}
              onPress={() => {
                updateFlower(selectedFlower.id, { 
                  state: 'BLOOMED',
                  bloomedAt: new Date()
                });
                console.log(`🌸 ${getFlowerDefinition(selectedFlower.flowerDefinitionId)?.name} bloomed!`);
              }}
            >
              <Text style={styles.cardBloomButtonText}>✨ Bloom this Flower ✨</Text>
            </TouchableOpacity>
          )}

          {/* Remove Flower Button - Card Footer (matches web) */}
          <View style={styles.cardFooter}>
            <TouchableOpacity
              style={styles.removeFlowerButton}
              onPress={() => {
                // Remove from state
                setFlowers(prev => prev.filter(f => f.id !== selectedFlower.id));
                // Remove from scene
                const group = flowerMeshesRef.current.get(selectedFlower.id);
                if (group && sceneRef.current) {
                  sceneRef.current.remove(group);
                  flowerMeshesRef.current.delete(selectedFlower.id);
                }
                // Close card
                setSelectedFlower(null);
                console.log(`🗑️ Flower removed`);
              }}
            >
              <Text style={styles.removeFlowerButtonText}>Remove Flower</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  gardenSelector: {
    position: 'absolute',
    top: 50,
    left: 10,
    right: 10,
    zIndex: 100,
    backgroundColor: 'rgba(30, 30, 30, 0.85)',
    padding: 15,
    borderRadius: 12,
  },
  selectorTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFF',
    marginBottom: 10,
  },
  gardenButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginRight: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  gardenButtonActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderColor: '#4A90A4',
  },
  gardenButtonText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },
  gardenTierText: {
    color: '#A0A0A0',
    fontSize: 12,
    marginTop: 4,
  },
  glView: {
    flex: 1,
  },
  addFlowerButton: {
    position: 'absolute',
    top: 155, // Right below garden selector (which is top:50 + ~105px height)
    left: 10,
    right: 10,
    paddingVertical: 12,
    backgroundColor: '#FFB6C1',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  addFlowerButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFF',
  },
  zoomControls: {
    position: 'absolute',
    top: 50,
    right: 10,
    zIndex: 100,
    flexDirection: 'column',
    gap: 10,
  },
  zoomButton: {
    width: 44,
    height: 44,
    backgroundColor: 'rgba(30, 30, 30, 0.85)',
    borderRadius: 22,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  zoomButtonText: {
    fontSize: 24,
    fontWeight: '600',
    color: '#FFF',
  },
  flowerPaletteModal: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    zIndex: 150,
    justifyContent: 'center',
    alignItems: 'center',
  },
  paletteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  paletteCloseButton: {
    width: 28,
    height: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  paletteCloseButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
  },
  flowerPalette: {
    position: 'absolute',
    top: 150,
    right: 10,
    zIndex: 100,
    backgroundColor: 'rgba(30, 30, 30, 0.85)',
    padding: 15,
    borderRadius: 12,
    minWidth: 150,
  },
  paletteTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFF',
    marginBottom: 10,
  },
  flowerButton: {
    paddingVertical: 10,
    paddingHorizontal: 15,
    marginBottom: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  flowerButtonActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderColor: '#FFB6C1',
  },
  flowerButtonText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '600',
  },
  flowerSymbolism: {
    color: '#A0A0A0',
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 4,
  },
  paletteHelper: {
    marginTop: 15,
    padding: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 6,
  },
  paletteHelperText: {
    fontSize: 12,
    color: '#B0B0B0',
    lineHeight: 16,
  },
  gardenInfo: {
    position: 'absolute',
    bottom: 20,
    left: 10,
    right: 10,
    zIndex: 100,
    backgroundColor: 'rgba(30, 30, 30, 0.85)',
    padding: 15,
    borderRadius: 12,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFF',
    marginBottom: 5,
  },
  infoText: {
    fontSize: 13,
    color: '#E0E0E0',
    marginBottom: 3,
  },
  bloomButton: {
    position: 'absolute',
    bottom: 100,
    left: '50%',
    marginLeft: -100,
    width: 200,
    paddingVertical: 15,
    backgroundColor: '#FFB6C1',
    borderRadius: 25,
    borderWidth: 3,
    borderColor: '#FFF',
    zIndex: 150,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  bloomButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  // Romantic Card Panel Styles
  cardPanel: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 340,
    height: '100%',
    backgroundColor: '#FFF8F0',
    zIndex: 200,
    shadowColor: '#000',
    shadowOffset: { width: -4, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 10,
  },
  cardScroll: {
    flex: 1,
  },
  closeButton: {
    position: 'absolute',
    top: 20,
    right: 20,
    width: 36,
    height: 36,
    backgroundColor: '#FFF',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#FFE4E1',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  closeButtonText: {
    fontSize: 18,
    color: '#8B6F47',
    fontWeight: '600',
  },
  cardHeader: {
    padding: 32,
    paddingTop: 40,
    borderBottomWidth: 2,
    borderBottomColor: '#FFE4E1',
    alignItems: 'center',
  },
  cardForYou: {
    fontSize: 12,
    fontWeight: '600',
    color: '#C73866',
    letterSpacing: 2,
    textTransform: 'uppercase',
    marginBottom: 16,
  },
  cardFlowerIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  cardFlowerName: {
    fontSize: 28,
    fontWeight: '700',
    color: '#5C4033',
    marginBottom: 12,
    textAlign: 'center',
  },
  cardStateBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#FFF4E0',
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#FFD700',
    marginBottom: 12,
  },
  cardStateBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#5C4033',
  },
  cardPlantedDate: {
    fontSize: 11,
    color: '#A0826D',
    fontStyle: 'italic',
    textAlign: 'center',
  },
  cardQuote: {
    margin: 24,
    padding: 20,
    backgroundColor: '#FFF',
    borderRadius: 12,
    borderWidth: 3,
    borderColor: 'rgba(255, 182, 193, 0.3)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  cardQuoteText: {
    fontSize: 15,
    color: '#5C4033',
    fontStyle: 'italic',
    lineHeight: 24,
    textAlign: 'center',
  },
  cardDescription: {
    marginHorizontal: 24,
    marginBottom: 24,
    padding: 20,
    backgroundColor: '#FFF9F0',
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#FFB6C1',
  },
  cardDescriptionText: {
    fontSize: 14,
    color: '#6B5744',
    lineHeight: 22,
  },
  cardBudMessage: {
    marginHorizontal: 24,
    marginBottom: 24,
    padding: 24,
    backgroundColor: '#FFF4E0',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FFD700',
    alignItems: 'center',
  },
  cardBudMessageIcon: {
    fontSize: 36,
    marginBottom: 12,
  },
  cardBudMessageText: {
    fontSize: 14,
    color: '#5C4033',
    lineHeight: 22,
    textAlign: 'center',
  },
  cardBudMessageHighlight: {
    color: '#C73866',
    fontWeight: '700',
    fontSize: 15,
  },
  cardBloomedMessage: {
    marginHorizontal: 24,
    marginBottom: 24,
    padding: 24,
    backgroundColor: '#FFE4E9',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FFB6C1',
    alignItems: 'center',
  },
  cardBloomedMessageIcon: {
    fontSize: 36,
    marginBottom: 12,
  },
  cardBloomedMessageText: {
    fontSize: 14,
    color: '#5C4033',
    fontStyle: 'italic',
    lineHeight: 22,
    textAlign: 'center',
  },
  cardBloomButton: {
    margin: 20,
    paddingVertical: 16,
    backgroundColor: '#FFB6C1',
    borderRadius: 25,
    borderWidth: 3,
    borderColor: '#FFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  cardBloomButtonText: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.2)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  cardFooter: {
    padding: 20,
    paddingHorizontal: 32,
    backgroundColor: '#FFF8F0',
    borderTopWidth: 2,
    borderTopColor: '#FFE4E1',
  },
  removeFlowerButton: {
    width: '100%',
    paddingVertical: 12,
    backgroundColor: '#FFF',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#E8B4B8',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  removeFlowerButtonText: {
    color: '#C73866',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
