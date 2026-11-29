import * as THREE from "../vendor/three.module.min.js";
import { mesh } from "./models.js";

// Low-poly equipment. Weapons are modelled with the grip at the origin and the muzzle/tip along +z;
// armor is modelled around a character torso (body cylinder centred at y=0.56).
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const METAL = "#2a2c2d";
const WOOD = "#6b4a2e";

const weapons = {
  pipe() {
    const group = new THREE.Group();
    group.add(mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.62, 6).rotateX(Math.PI / 2), "#7d8487", [0, 0, 0.22]));
    group.add(mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.14, 6).rotateX(Math.PI / 2), "#2b2b28", [0, 0, -0.02])); // taped grip
    group.add(mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.05, 6).rotateX(Math.PI / 2), "#6a4a35", [0, 0, 0.5])); // rusty joint
    return group;
  },
  pistol() {
    const group = new THREE.Group();
    const grip = mesh(box(0.04, 0.11, 0.05), "#3a332c", [0, -0.03, -0.01]);
    grip.rotation.x = -0.25;
    group.add(grip, mesh(box(0.042, 0.05, 0.17), METAL, [0, 0.045, 0.05]), mesh(box(0.01, 0.025, 0.04), METAL, [0, 0.0, 0.02]));
    return group;
  },
  rifle() {
    const group = new THREE.Group();
    group.add(
      mesh(box(0.045, 0.08, 0.2), WOOD, [0, 0.0, -0.17]), // stock
      mesh(box(0.05, 0.075, 0.3), METAL, [0, 0.03, 0.07]), // receiver
      mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.32, 6).rotateX(Math.PI / 2), METAL, [0, 0.04, 0.37]), // barrel
      mesh(box(0.035, 0.11, 0.05), METAL, [0, -0.05, 0.1]), // magazine
      mesh(box(0.045, 0.035, 0.16), WOOD, [0, 0.0, 0.24]), // handguard
      mesh(box(0.02, 0.03, 0.08), "#151616", [0, 0.085, 0.05]), // sight
    );
    return group;
  },
};

const armors = {
  leather(group) {
    const brown = "#5c3b26";
    group.add(mesh(new THREE.CylinderGeometry(0.175, 0.215, 0.42, 6), brown, [0, 0.56, 0]));
    group.add(mesh(new THREE.CylinderGeometry(0.13, 0.165, 0.07, 6), "#4a2f1f", [0, 0.78, 0])); // collar
    group.add(mesh(box(0.012, 0.36, 0.01), "#a08a64", [0, 0.56, 0.205])); // zipper
    return { sleeve: brown };
  },
  vest(group) {
    const olive = "#4a5233";
    group.add(mesh(box(0.33, 0.32, 0.07), olive, [0, 0.58, 0.16]), mesh(box(0.33, 0.32, 0.07), olive, [0, 0.58, -0.16]));
    [-0.11, 0.11].forEach((x) => group.add(mesh(box(0.07, 0.04, 0.38), "#3a4128", [x, 0.76, 0]))); // shoulder straps
    [-0.09, 0, 0.09].forEach((x) => group.add(mesh(box(0.07, 0.08, 0.05), "#3a4128", [x, 0.5, 0.215]))); // pouches
    return { sleeve: null };
  },
};

export function buildWeapon(id) {
  return weapons[id]?.() ?? null;
}

// Put a weapon in the right hand, pointing down the arm (so it aims forward when the arm is raised).
export function holdWeapon(body, id) {
  const weapon = buildWeapon(id);
  if (!weapon) return false;
  weapon.rotation.x = Math.PI / 2;
  weapon.position.set(0, -0.36, 0.03);
  body.userData.arms[1].add(weapon);
  return true;
}

// Carry a weapon without using the hands: long weapons slung across the back, pistols in a hip holster.
function stowWeapon(body, id) {
  const weapon = buildWeapon(id);
  if (!weapon) return;
  const mount = new THREE.Group();
  if (id === "pistol") {
    weapon.rotation.x = Math.PI / 2;
    mount.position.set(0.21, 0.42, 0.02);
    mount.add(mesh(box(0.06, 0.13, 0.08), "#4a3424", [0, -0.02, 0]), weapon);
  } else {
    weapon.rotation.x = -Math.PI / 2;
    weapon.position.y = -0.25;
    mount.position.set(0, 0.6, -0.21);
    mount.rotation.z = 0.75;
    mount.add(weapon);
  }
  body.add(mount);
}

export function wearArmor(body, id) {
  const make = armors[id];
  if (!make) return;
  const group = new THREE.Group();
  const { sleeve } = make(group);
  body.add(group);
  if (sleeve) body.userData.arms.forEach((arm) => arm.add(mesh(box(0.105, 0.24, 0.115), sleeve, [0, -0.12, 0])));
}

// Dress a character in a member's gear. weaponMode: "hand" | "stowed".
// Returns true when a weapon ended up in the hand.
export function equip(body, equipment = {}, weaponMode = "stowed") {
  if (equipment?.armor) wearArmor(body, equipment.armor);
  if (!equipment?.weapon) return false;
  if (weaponMode === "hand") return holdWeapon(body, equipment.weapon);
  stowWeapon(body, equipment.weapon);
  return false;
}

// A standalone model for inventory icons.
export function buildItemModel(id) {
  const weapon = buildWeapon(id);
  if (weapon) return weapon;
  const group = new THREE.Group();
  group.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.4, 6), "#2e332d", [0, 0.56, 0])); // mannequin torso
  const { sleeve } = armors[id]?.(group) ?? {};
  if (sleeve) [-0.24, 0.24].forEach((x) => group.add(mesh(box(0.105, 0.24, 0.115), sleeve, [x, 0.64, 0])));
  return group;
}
