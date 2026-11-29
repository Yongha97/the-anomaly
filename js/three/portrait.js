import * as THREE from "../vendor/three.module.min.js";
import { buildCharacter, disposeTree } from "./models.js";

const WIDTH = 104;
const HEIGHT = 120;
const cache = new Map();
let renderer;
let scene;
let camera;

function setup() {
  // One small offscreen renderer; each face is drawn once and cached as an image URL.
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(WIDTH, HEIGHT, false);
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight("#d9e2ea", "#2a3028", 1.6));
  const key = new THREE.DirectionalLight("#fff1dc", 1.4);
  key.position.set(1.5, 2, 3);
  scene.add(key);
  camera = new THREE.PerspectiveCamera(24, WIDTH / HEIGHT, 0.1, 10);
  camera.position.set(0.3, 1.02, 1.4);
  camera.lookAt(0, 0.92, 0);
}

export function portraitUrl(appearance = {}) {
  const key = JSON.stringify(appearance);
  if (cache.has(key)) return cache.get(key);
  if (!renderer) setup();
  const character = buildCharacter(appearance);
  scene.add(character);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL("image/png");
  scene.remove(character);
  disposeTree(character);
  cache.set(key, url);
  return url;
}
