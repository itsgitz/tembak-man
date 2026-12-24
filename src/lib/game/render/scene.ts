import * as THREE from 'three';
import { createBackground } from './factories/background-mesh.js';
import type { Background } from './factories/background-mesh.js';

export interface SceneContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  background: Background;
  getHalfWidth(): number;
  resize(width: number, height: number): void;
  dispose(): void;
}

/** Visible world height in units. Bottom edge sits at y = -2, top at y = 13. */
export const FRUSTUM_HEIGHT = 15;
/** Camera centre y so that the visible bottom is y = -2. */
export const CAMERA_CENTRE_Y = 5.5;

export function createScene(container: HTMLElement): SceneContext {
  const width = container.clientWidth;
  const height = container.clientHeight;
  const aspect = width / height;

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(width, height);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // clear colour matches the sky horizon; the sky plane covers the frustum, and setTheme
  // swaps this per stage theme
  scene.background = new THREE.Color(0x9ad8c8);

  const halfH = FRUSTUM_HEIGHT / 2;
  let currentHalfW = halfH * aspect;
  const camera = new THREE.OrthographicCamera(-currentHalfW, currentHalfW, halfH, -halfH, 0.1, 100);
  camera.position.set(0, CAMERA_CENTRE_Y, 50);

  // lighting: cool ambient + warm key + hemisphere fill
  const ambient = new THREE.AmbientLight(0x6677aa, 0.45);
  scene.add(ambient);

  const directional = new THREE.DirectionalLight(0xffeedd, 0.9);
  directional.position.set(-5, 10, 5);
  scene.add(directional);

  const hemisphere = new THREE.HemisphereLight(0x5566aa, 0x332211, 0.5);
  scene.add(hemisphere);

  const background = createBackground(scene, FRUSTUM_HEIGHT, aspect);

  return {
    renderer,
    scene,
    camera,
    background,

    getHalfWidth(): number { return currentHalfW; },

    resize(w: number, h: number): void {
      const asp = w / h;
      currentHalfW = (FRUSTUM_HEIGHT / 2) * asp;
      const hh = FRUSTUM_HEIGHT / 2;
      camera.left = -currentHalfW;
      camera.right = currentHalfW;
      camera.top = hh;
      camera.bottom = -hh;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    },

    dispose(): void {
      background.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
