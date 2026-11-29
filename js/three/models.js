import * as THREE from "../vendor/three.module.min.js";

// Same palette as the CSS pixel characters, so 3D and 2D stay consistent.
const SKIN = ["#f0c49a", "#dba77e", "#b97d59", "#8e5d43"];
// Mostly natural dark tones, plus gray and a couple of dyed colors.
const HAIR = ["#171817", "#201d1a", "#3a2a20", "#5a3f2c", "#7d6249", "#8d8b84", "#b8955a", "#7a3b24"];
const OUTFIT = [
  ["#667d55", "#272e28"],
  ["#6c5550", "#2d2928"],
  ["#4e6671", "#252c30"],
  ["#8a7147", "#332e25"],
  ["#56566d", "#292936"],
];
const DARK = "#191b19";
const LIP = "#633c35";

const materials = new Map();
export function mat(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  if (!materials.has(key)) materials.set(key, new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra }));
  return materials.get(key);
}

export function mesh(geometry, color, [x = 0, y = 0, z = 0] = [], extra) {
  const item = new THREE.Mesh(geometry, typeof color === "string" ? mat(color, extra) : color);
  item.position.set(x, y, z);
  return item;
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function hairMeshes(style, color) {
  const parts = [];
  const cap = new THREE.SphereGeometry(0.225, 7, 4, 0, Math.PI * 2, 0, Math.PI * (style === 3 ? 0.36 : 0.5));
  parts.push(mesh(cap, color, [0, 0.07, -0.01]));
  // Back half of the head down to the nape, shaped like the skull, so no skin shows from the side or behind.
  const back = mesh(new THREE.SphereGeometry(0.222, 8, 6, Math.PI, Math.PI, 0, Math.PI * (style === 3 ? 0.68 : 0.76)), color, [0, 0, -0.01]);
  back.scale.set(1, 1.08, 1);
  parts.push(back);
  if (style === 2 || style === 4 || style === 9) parts.push(mesh(box(0.3, 0.07, 0.1), color, [0.03, 0.13, 0.15]));
  if (style === 5) {
    [-0.1, 0, 0.1].forEach((x) => parts.push(mesh(new THREE.ConeGeometry(0.06, 0.14, 4), color, [x, 0.25, 0])));
  }
  if (style >= 6) {
    // Long hair: a slab down the back plus side locks, tucked up under the cap so they join it.
    parts.push(mesh(box(0.4, style === 8 ? 0.3 : 0.44, 0.12), color, [0, -0.1, -0.13]));
    if (style !== 8) [-0.185, 0.185].forEach((x) => parts.push(mesh(box(0.07, 0.4, 0.2), color, [x, -0.08, 0.02])));
  }
  return parts;
}

function faceMeshes({ eyes = 1, mouth = 1, beard = 0 }, hairColor) {
  const parts = [];
  const eyeGeo = {
    1: box(0.045, 0.045, 0.02),
    2: box(0.055, 0.02, 0.02),
    3: new THREE.SphereGeometry(0.03, 6, 4),
    4: box(0.065, 0.02, 0.02),
    5: box(0.055, 0.065, 0.02),
  }[eyes] ?? box(0.045, 0.045, 0.02);
  [-0.075, 0.075].forEach((x, side) => {
    if (eyes === 6) {
      // Smiling eyes: two short strokes meeting in an arch, like ^ ^.
      [-1, 1].forEach((half) => {
        const stroke = mesh(box(0.038, 0.016, 0.02), DARK, [x + half * 0.014, 0.004, 0.205]);
        stroke.rotation.z = half * -0.6;
        parts.push(stroke);
      });
      return;
    }
    const eye = mesh(eyeGeo, DARK, [x, 0.0, 0.205]);
    if (eyes === 4) eye.rotation.z = side ? 0.25 : -0.25;
    parts.push(eye);
    if (eyes === 5) parts.push(mesh(box(0.018, 0.018, 0.01), "#f4f1e6", [x + 0.012, 0.016, 0.217])); // bright highlight
  });
  const mouthPart = mesh(box(mouth === 2 ? 0.1 : 0.07, mouth === 2 ? 0.03 : 0.02, 0.02), LIP, [0, mouth === 4 ? -0.08 : -0.1, 0.19]);
  if (mouth === 3) mouthPart.rotation.z = 0.15;
  parts.push(mouthPart);
  const beardShapes = {
    1: [box(0.16, 0.03, 0.03), [0, -0.07, 0.2]],
    2: [box(0.08, 0.08, 0.06), [0, -0.19, 0.15]],
    3: [box(0.3, 0.14, 0.12), [0, -0.15, 0.12]],
    4: [box(0.36, 0.17, 0.16), [0, -0.15, 0.1]],
    5: [box(0.28, 0.12, 0.1), [0, -0.14, 0.13]],
  }[beard];
  if (beardShapes) parts.push(mesh(beardShapes[0], hairColor, beardShapes[1], beard === 5 ? { transparent: true, opacity: 0.55 } : {}));
  return parts;
}

// A low-poly survivor about 1.15 units tall, standing on y=0 and facing +z.
export function buildCharacter(appearance = {}) {
  const look = { skin: 1, hair: 1, eyes: 1, mouth: 1, outfit: 1, beard: 0, ...appearance };
  // skinColor / outfitColors are only used for non-member figures such as zombies.
  const skin = look.skinColor ?? SKIN[(look.skin - 1) % SKIN.length];
  const hair = HAIR[((look.hairColor ?? look.hair) - 1) % HAIR.length];
  const [shirt, pants] = look.outfitColors ?? OUTFIT[(look.outfit - 1) % OUTFIT.length];
  const group = new THREE.Group();
  group.rotation.order = "YXZ"; // yaw first, so rotation.x leans the figure forward/back along its facing

  const legGeo = box(0.12, 0.36, 0.14).translate(0, -0.18, 0);
  const legs = [-0.075, 0.075].map((x) => mesh(legGeo, pants, [x, 0.36, 0]));
  const body = mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.4, 6), shirt, [0, 0.56, 0]);
  const armGeo = box(0.09, 0.34, 0.1).translate(0, -0.15, 0);
  const handGeo = box(0.08, 0.07, 0.08).translate(0, -0.34, 0);
  const arms = [-0.24, 0.24].map((x) => {
    const arm = mesh(armGeo, shirt, [x, 0.74, 0]);
    arm.add(mesh(handGeo, skin));
    arm.rotation.z = x < 0 ? -0.12 : 0.12;
    return arm;
  });

  const head = new THREE.Group();
  head.position.y = 0.97;
  const skull = mesh(new THREE.IcosahedronGeometry(0.21, 1), skin);
  skull.scale.set(1, 1.08, 0.98);
  head.add(skull, ...hairMeshes(look.hair, hair), ...faceMeshes(look, hair));

  group.add(...legs, body, ...arms, head);
  group.userData = { legs, arms, head };
  return group;
}

// Visible injury: head bandage, blood on the shirt and a floating red cross above the head.
export function addInjuryMarks(body) {
  const { head } = body.userData;
  const bandage = mesh(new THREE.CylinderGeometry(0.228, 0.228, 0.07, 9, 1, true), mat("#e8e4d8", { side: THREE.DoubleSide }), [0, 0.06, 0]);
  head.add(bandage, mesh(box(0.06, 0.05, 0.02), "#a3241c", [0.08, 0.06, 0.225]));
  body.add(mesh(box(0.14, 0.12, 0.02), "#7a1c16", [0.05, 0.6, 0.19]));
  const red = mat("#ff4a3d", { emissive: "#ff2a1f", emissiveIntensity: 1 });
  const marker = new THREE.Group();
  marker.add(mesh(box(0.26, 0.08, 0.06), red), mesh(box(0.08, 0.26, 0.06), red));
  marker.matrixWorldAutoUpdate = false; // placed in world space by updateInjuryMarkers, never rotated with the body
  body.add(marker);
  body.userData.injuryMarker = marker;
  return body;
}

const markerBox = new THREE.Box3();
const markerCenter = new THREE.Vector3();

// Keep every injury cross upright, facing the camera, and floating just above the whole figure,
// whether it is standing, limping or lying on a cot. Call once per frame before rendering.
export function updateInjuryMarkers(root, time) {
  root.updateMatrixWorld();
  root.traverse((body) => {
    const marker = body.userData?.injuryMarker;
    if (!marker) return;
    markerBox.makeEmpty();
    body.children.forEach((child) => { if (child !== marker) markerBox.expandByObject(child); });
    markerBox.getCenter(markerCenter);
    marker.matrixWorld.makeTranslation(markerCenter.x, markerBox.max.y + 0.25 + Math.sin(time * 3) * 0.04, markerCenter.z);
  });
}

// Swing legs and arms in a walk cycle; swing = 0 returns to standing.
export function poseWalk(body, time, phase = 0, swing = 0.5) {
  const angle = Math.sin(time * 9 + phase * 20) * swing;
  const { legs, arms } = body.userData;
  legs[0].rotation.x = angle;
  legs[1].rotation.x = -angle;
  arms[0].rotation.x = -angle * 0.8;
  arms[1].rotation.x = angle * 0.8;
}

function gable(width, depth, height, color) {
  // Triangular prism roof: a 3-sided cylinder laid along x with its apex up and base at y=0.
  const r = depth / Math.sqrt(3);
  const geometry = new THREE.CylinderGeometry(r, r, width, 3, 1, false, -Math.PI / 2).rotateZ(-Math.PI / 2);
  geometry.scale(1, height / (1.5 * r), 1).translate(0, height / 3, 0);
  return mesh(geometry, color);
}

function house({ shell, roof, width = 1.5, height = 0.85, depth = 1 }) {
  const group = new THREE.Group();
  group.add(mesh(box(width, height, depth), shell, [0, height / 2, 0]));
  const top = gable(width + 0.16, depth + 0.14, 0.45, roof);
  top.position.y = height;
  group.add(top);
  return group;
}

const windowLight = (lit) => (lit ? mat("#f2c46b", { emissive: "#f2a43a", emissiveIntensity: 0.9 }) : mat("#1c211d"));

// tier 0 = not built yet (faded ghost), 1 = built, 2 = level 3+ (bigger, lit, extras).
export function buildFacility(id, tier) {
  const lit = tier >= 2;
  let group;
  if (id === "farm") {
    group = new THREE.Group();
    group.add(mesh(box(1.7, 0.12, 1), "#4a3626", [0, 0.06, 0]));
    const rows = tier >= 2 ? 3 : 2;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        group.add(mesh(new THREE.ConeGeometry(0.06, 0.22, 4), "#6f9a45", [-0.64 + col * 0.32, 0.22, -0.28 + row * (0.56 / Math.max(1, rows - 1))]));
      }
    }
  } else if (id === "barracks") {
    group = house({ shell: "#4b5a44", roof: "#6e5039" });
    group.add(mesh(box(0.3, 0.5, 0.04), "#2a201a", [0, 0.25, 0.51]));
    [-0.48, 0.48].forEach((x) => group.add(mesh(box(0.22, 0.2, 0.04), windowLight(lit), [x, 0.52, 0.51])));
  } else if (id === "kitchen") {
    group = house({ shell: "#46573f", roof: "#8a3f32" });
    group.add(mesh(box(0.18, 0.5, 0.18), "#3a3a36", [0.45, 1.15, -0.1]));
    group.add(mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.18, 7), "#c4642c", [0.25, 0.09, 0.72]));
    group.add(mesh(box(0.4, 0.24, 0.04), windowLight(true), [-0.3, 0.5, 0.51]));
  } else if (id === "clinic") {
    group = house({ shell: "#8d918a", roof: "#5f6560" });
    group.add(mesh(box(0.34, 0.1, 0.04), "#b8322c", [0, 0.55, 0.51]), mesh(box(0.1, 0.34, 0.04), "#b8322c", [0, 0.55, 0.51]));
    group.add(mesh(box(0.22, 0.2, 0.04), windowLight(lit), [-0.5, 0.52, 0.51]));
  } else {
    group = house({ shell: "#353b37", roof: "#2a2f2b" });
    group.add(mesh(box(0.18, 0.55, 0.18), "#262826", [-0.45, 1.15, -0.1]));
    group.add(mesh(box(0.42, 0.28, 0.04), mat("#e0722c", { emissive: "#e0722c", emissiveIntensity: tier ? 0.8 : 0 }), [0.2, 0.3, 0.51]));
  }
  if (tier === 0) {
    group.traverse((item) => {
      if (item.isMesh) item.material = mat("#4a504b", { transparent: true, opacity: 0.35 });
    });
  }
  if (tier >= 2) group.scale.setScalar(1.12);
  return group;
}

export function buildFence(level, span = 16) {
  const group = new THREE.Group();
  const height = level >= 2 ? 1.1 : 0.8;
  const step = 0.55;
  for (let x = -span / 2; x <= span / 2; x += step) {
    if (Math.abs(x) < 0.6) continue; // gate gap
    if (level === 0 && Math.round(x / step) % 3 === 0) continue; // broken posts before the wall is built
    const post = mesh(box(0.1, height, 0.1), "#6b5a45", [x, height / 2, 0]);
    if (level === 0) post.rotation.z = Math.sin(x * 7) * 0.12;
    group.add(post);
  }
  [0.3, height - 0.15].forEach((y) => {
    [-1, 1].forEach((side) => group.add(mesh(box(span / 2 - 0.6, 0.07, 0.06), "#7a6650", [side * (span / 4 + 0.3), y, 0.06])));
  });
  if (level >= 1) {
    [-0.65, 0.65].forEach((x) => group.add(mesh(box(0.16, height + 0.35, 0.16), "#4f4336", [x, (height + 0.35) / 2, 0])));
    group.add(mesh(box(1.46, 0.12, 0.16), "#4f4336", [0, height + 0.35, 0]));
  }
  if (level >= 2) {
    group.add(mesh(new THREE.SphereGeometry(0.08, 6, 4), mat("#ffd27a", { emissive: "#ffb347", emissiveIntensity: 1 }), [0.65, height + 0.6, 0]));
  }
  return group;
}

export function buildFirepit() {
  const group = new THREE.Group();
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2;
    group.add(mesh(new THREE.DodecahedronGeometry(0.09, 0), "#5c605a", [Math.cos(angle) * 0.28, 0.06, Math.sin(angle) * 0.28]));
  }
  const flame = mesh(new THREE.ConeGeometry(0.16, 0.42, 5), mat("#f08a32", { emissive: "#e8642a", emissiveIntensity: 1 }), [0, 0.22, 0]);
  group.add(flame);
  group.userData.flame = flame;
  return group;
}

export function disposeTree(root) {
  // Materials are shared via the cache, so only geometries are freed.
  root.traverse((item) => item.geometry?.dispose());
}
