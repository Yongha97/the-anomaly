import * as THREE from "../vendor/three.module.min.js";
import { buildFacility, buildFence, buildFirepit, disposeTree, mesh, updateInjuryMarkers } from "./models.js";
import { placeWorkers } from "./field-tasks.js";

const SKY = "#1d2823";
const FACILITY_SPOTS = [
  ["farm", "농지", -4.5, -1.2],
  ["barracks", "막사", -2.6, -1.4],
  ["kitchen", "주방", -0.6, -1.4],
  ["clinic", "의무실", 1.5, -1.4],
  ["workshop", "공방", 3.5, -1.4],
];
const YARD_HALF_WIDTH = 5.8;

let renderer;
let scene;
let camera;
let world;
let worldKey = "";
let fireLight;
let walkers = [];
let labels = [];
let slot;
let running = false;
const clock = new THREE.Clock();
const projected = new THREE.Vector3();

function setup() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = "scene-canvas";
  scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 14, 32);
  camera = new THREE.PerspectiveCamera(30, 2, 0.1, 60);

  scene.add(new THREE.HemisphereLight("#8ea3b5", "#1a1f18", 1.3));
  const moonLight = new THREE.DirectionalLight("#c9d4e8", 1.1);
  moonLight.position.set(6, 9, 5);
  scene.add(moonLight);
  fireLight = new THREE.PointLight("#ff8a3c", 6, 6, 1.6);
  fireLight.position.set(-0.3, 0.6, 1.25);
  scene.add(fireLight);

  const moon = mesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial({ color: "#d7d8bd", fog: false }), [5, 3.7, -11]);
  const ground = mesh(new THREE.PlaneGeometry(60, 30), "#1f271d", [0, 0, -5]);
  ground.rotation.x = -Math.PI / 2;
  scene.add(moon, ground);
  // Ruined city skyline, fixed pattern so it never jumps between renders.
  [3.2, 5.4, 2.4, 4.6, 6.2, 3, 4, 2.2, 5, 3.6, 4.8, 2.8].forEach((height, i) => {
    scene.add(mesh(new THREE.BoxGeometry(2.1, height, 1.5), "#151a17", [-14 + i * 2.5, height / 2, -13 - (i % 3)]));
  });
}

const sceneKey = (state) => JSON.stringify([
  state.facilities.map((item) => [item.id, item.level]),
  state.members.filter((member) => member.task !== "원정").map((member) => [member.id, member.appearance, member.task, member.equipment, member.injuries?.length > 0]),
]);

function rebuildWorld(state) {
  if (world) {
    scene.remove(world);
    disposeTree(world);
  }
  world = new THREE.Group();
  const level = (id) => state.facilities.find((item) => item.id === id)?.level ?? 0;
  const tier = (value) => (value <= 0 ? 0 : value >= 3 ? 2 : 1);

  const fence = buildFence(level("wall"));
  fence.position.z = -3.2;
  world.add(fence);
  FACILITY_SPOTS.forEach(([id, , x, z]) => {
    const building = buildFacility(id, tier(level(id)));
    building.position.set(x, 0, z);
    world.add(building);
  });
  const firepit = buildFirepit();
  firepit.position.set(-0.3, 0, 1.25); // keep in sync with FIRE in field-tasks.js
  world.add(firepit);
  world.userData.flame = firepit.userData.flame;

  walkers = placeWorkers(world, state.members.filter((member) => member.task !== "원정"));
  scene.add(world);
}

function makeLabels(state, layer) {
  const level = (id) => state.facilities.find((item) => item.id === id)?.level ?? 0;
  const add = (text, className, target) => {
    const element = document.createElement("span");
    element.className = className;
    element.textContent = text;
    layer.append(element);
    return { element, target, worker: className.includes("worker-label") };
  };
  const visible = state.members.filter((member) => member.task !== "원정");
  labels = [
    add(`방벽 ${level("wall")}`, "scene-label", () => projected.set(5.4, 1.4, -3.2)),
    ...FACILITY_SPOTS.map(([id, name, x, z]) => add(`${name} ${level(id)}`, `scene-label ${level(id) ? "" : "dim"}`, () => projected.set(x, 1.55, z))),
    ...visible.map((member, index) => add(`${member.name} · ${member.task}`, "scene-label worker-label", () => projected.copy(walkers[index].body.position).setY(-0.15).setZ(walkers[index].body.position.z + 0.3))),
  ];
}

function frame() {
  if (!slot?.isConnected) {
    running = false; // screen changed; stop drawing until the next mount
    return;
  }
  requestAnimationFrame(frame);
  if (document.querySelector(".modal-backdrop")) return;
  const width = slot.clientWidth;
  const height = slot.clientHeight;
  const size = renderer.getSize(new THREE.Vector2());
  if (size.x !== width || size.y !== height) {
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Fit the yard (about 11.6 units wide) to the screen width, phones included.
    const distance = Math.max(9, YARD_HALF_WIDTH / (camera.aspect * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
    camera.position.set(0, 2.6 + distance * 0.12, distance);
    camera.lookAt(0, 0.9, -0.5);
    camera.updateProjectionMatrix();
  }

  const time = clock.getElapsedTime();
  walkers.forEach((walker) => walker.update(time));
  const flicker = Math.sin(time * 13) * 0.5 + Math.sin(time * 7.3) * 0.5;
  fireLight.intensity = 6 + flicker * 1.5;
  world.userData.flame.scale.set(1 - flicker * 0.08, 1 + flicker * 0.12, 1);

  updateInjuryMarkers(world, time);
  renderer.render(scene, camera);
  const placed = [];
  labels.forEach((label) => {
    label.target().project(camera);
    const w = label.width ||= label.element.offsetWidth; // cached once laid out
    const h = label.element.offsetHeight || 16;
    let x = Math.min(width - w / 2 - 4, Math.max(w / 2 + 4, (projected.x + 1) * width / 2));
    let y = (1 - projected.y) * height / 2;
    // Worker tags move every frame; push one down until it clears the tags already placed.
    if (label.worker) {
      for (let tries = 0; tries < 4 && placed.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 2 && Math.abs(p.y - y) < h); tries += 1) y += h;
      placed.push({ x, y, w });
    }
    label.element.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
  });
}

// Called after every app render: the HTML is rebuilt, so the same canvas is re-attached
// and the 3D world is rebuilt only when buildings or visible members changed.
export function mountFieldScene(target, state) {
  if (!renderer) setup();
  slot = target;
  slot.prepend(renderer.domElement);
  const key = sceneKey(state);
  if (key !== worldKey) {
    rebuildWorld(state);
    worldKey = key;
  }
  makeLabels(state, slot.querySelector(".scene-labels"));
  if (!running) {
    running = true;
    requestAnimationFrame(frame);
  }
}
