import * as THREE from "../vendor/three.module.min.js";
import { buildCharacter, disposeTree } from "./models.js";
import { buildItemModel, wearArmor } from "./items.js";
import { ITEMS } from "../data/items.js";

const WIDTH = 104;
const HEIGHT = 120;
const ICON = 96;
const cache = new Map();
let renderer;
let scene;
let camera;

function setup() {
  // One small offscreen renderer; each face or item is drawn once and cached as an image URL.
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight("#d9e2ea", "#2a3028", 1.6));
  const key = new THREE.DirectionalLight("#fff1dc", 1.4);
  key.position.set(1.5, 2, 3);
  scene.add(key);
  camera = new THREE.PerspectiveCamera(24, 1, 0.1, 10);
}

function snapshot(object, width, height) {
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  scene.add(object);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL("image/png");
  scene.remove(object);
  disposeTree(object);
  return url;
}

// Head-and-shoulders portrait; worn armor shows at the collar.
export function portraitUrl(appearance = {}, armor = null) {
  const key = JSON.stringify([appearance, armor]);
  if (cache.has(key)) return cache.get(key);
  if (!renderer) setup();
  const character = buildCharacter(appearance);
  if (armor) wearArmor(character, armor);
  camera.position.set(0.3, 1.02, 1.4);
  camera.lookAt(0, 0.92, 0);
  const url = snapshot(character, WIDTH, HEIGHT);
  cache.set(key, url);
  return url;
}

// Three-quarter view of a single item, framed to fit.
export function itemIconUrl(id) {
  const key = `item:${id}`;
  if (cache.has(key)) return cache.get(key);
  if (!renderer) setup();
  const model = buildItemModel(id);
  model.rotation.y = ITEMS[id]?.slot === "weapon" ? Math.PI / 2 : 0.5; // weapons in profile, armor three-quarter
  const sphere = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere());
  const distance = sphere.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.05;
  camera.position.copy(sphere.center).add(new THREE.Vector3(0.35, 0.45, 1).normalize().multiplyScalar(distance));
  camera.lookAt(sphere.center);
  const url = snapshot(model, ICON, ICON);
  cache.set(key, url);
  return url;
}
