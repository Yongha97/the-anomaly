import * as THREE from "../vendor/three.module.min.js";
import { addInjuryMarks, buildCharacter, buildFacility, buildFence, buildFirepit, disposeTree, mat, mesh, poseWalk, updateInjuryMarkers } from "./models.js";
import { equip, holdWeapon } from "./items.js";

// Animated stage at the top of event, recruit and expedition-result modals.
// Each modal's slot says which kind it is (data-kind="event" | "recruit" | "return").
const VIEW_HALF_WIDTH = 4.5;
const WALK_IN = 2.2;
const ZOMBIE = { skinColor: "#7d8c6a", hair: 3, hairColor: 6, eyes: 3, mouth: 2, outfitColors: ["#4a4038", "#2a2622"] };

let renderer;
let scene;
let camera;
let stage;
let currentKey = null;
let director = () => {};
let slot;
let running = false;
const clock = new THREE.Clock();

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const smooth = (value) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
const lerp = (from, to, t) => from + (to - from) * t;

function setup() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = "scene-canvas";
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 2, 0.1, 60);
}

// Small seeded random so each destination gets its own, stable skyline.
function seeded(text) {
  let seed = [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function setSky(color, night) {
  scene.background = new THREE.Color(color);
  scene.fog = new THREE.Fog(color, 10, 24);
  stage.add(new THREE.HemisphereLight(night ? "#5d6f88" : "#9aa59a", "#15181a", night ? 0.9 : 1.2));
  const key = new THREE.DirectionalLight(night ? "#b9c8e6" : "#e9b47a", night ? 0.9 : 1.3);
  key.position.set(night ? 6 : -6, night ? 8 : 4, 4);
  stage.add(key);
}

function deadTree(x, z) {
  const tree = new THREE.Group();
  tree.add(mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.8, 5), "#3a2d22", [0, 0.9, 0]));
  [[0.3, 1.4, 0.7], [-0.25, 1.2, -0.8], [0.1, 1.7, 0.4]].forEach(([bx, y, tilt]) => {
    const branch = mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.6, 4), "#3a2d22", [bx, y, 0]);
    branch.rotation.z = -tilt;
    tree.add(branch);
  });
  tree.position.set(x, 0, z);
  return tree;
}

function buildRoad(destinationId = "road") {
  setSky("#2b302b", false);
  const group = new THREE.Group();
  const road = mesh(new THREE.BoxGeometry(40, 0.04, 3.2), "#262924", [0, 0, 0]);
  const verge = mesh(new THREE.PlaneGeometry(40, 20), "#2c3326", [0, -0.01, -5]);
  verge.rotation.x = -Math.PI / 2;
  group.add(road, verge);
  for (let x = -18; x < 18; x += 1.6) group.add(mesh(new THREE.BoxGeometry(0.7, 0.045, 0.08), "#6b6b5c", [x, 0.005, 0]));

  const rand = seeded(destinationId);
  for (let i = 0; i < 12; i += 1) {
    const height = 1.5 + rand() * 4;
    const width = 1.4 + rand() * 1.6;
    const building = mesh(new THREE.BoxGeometry(width, height, 1.6), ["#3a403a", "#343833", "#41443d"][i % 3], [-11 + i * 2 + rand(), height / 2, -6.5 - rand() * 2]);
    building.rotation.z = (rand() - 0.5) * 0.06; // ruined, slightly leaning
    group.add(building);
    for (let row = 0.8; row < height - 0.4; row += 0.9) {
      group.add(mesh(new THREE.BoxGeometry(0.3, 0.35, 0.02), "#161916", [building.position.x - width / 4, row, building.position.z + 0.81]));
    }
  }
  // Burnt-out car and a dead tree for scale.
  const car = new THREE.Group();
  car.add(mesh(new THREE.BoxGeometry(1.7, 0.45, 0.8), "#5a3a2c", [0, 0.32, 0]), mesh(new THREE.BoxGeometry(0.9, 0.35, 0.74), "#3b2a22", [-0.1, 0.72, 0]));
  [-0.55, 0.55].forEach((x) => car.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.82, 7).rotateX(Math.PI / 2), "#141414", [x, 0.17, 0])));
  car.position.set(rand() < 0.5 ? -3.8 : 4.2, 0, -2.4);
  car.rotation.y = 0.3;
  group.add(car, deadTree(1.5, -3));
  stage.add(group);
}

// The shelter seen from the side: yard on the left, wall and gate at x=1.9, outside on the right.
function buildYard(state, night) {
  setSky(night ? "#141b22" : "#2b302b", night);
  const level = (id) => state.facilities.find((item) => item.id === id)?.level ?? 0;
  const tier = (value) => (value <= 0 ? 0 : value >= 3 ? 2 : 1);
  const ground = mesh(new THREE.PlaneGeometry(40, 20), "#232a20", [0, 0, -4]);
  ground.rotation.x = -Math.PI / 2;
  const outside = mesh(new THREE.PlaneGeometry(14, 20), "#1d211b", [9, 0.005, -4]);
  outside.rotation.x = -Math.PI / 2;
  stage.add(ground, outside);
  [["barracks", -3.4, -2.6], ["kitchen", -1.2, -2.9]].forEach(([id, x, z]) => {
    const building = buildFacility(id, tier(level(id)));
    building.position.set(x, 0, z);
    stage.add(building);
  });
  const firepit = buildFirepit();
  firepit.position.set(-2.2, 0, 1.1);
  const fire = new THREE.PointLight("#ff8a3c", night ? 5 : 2, 6, 1.6);
  fire.position.set(-2.2, 0.6, 1.1);
  // The wall runs away from the camera; a pivot at its base lets it lean inward when it gives way.
  const fence = buildFence(level("wall"), 9);
  fence.rotation.y = Math.PI / 2;
  const wall = new THREE.Group();
  wall.position.x = 1.9;
  wall.add(fence);
  stage.add(firepit, fire, wall, deadTree(5.5, -3.5));
  if (night) stage.add(mesh(new THREE.IcosahedronGeometry(0.45, 1), new THREE.MeshBasicMaterial({ color: "#d7d8bd", fog: false }), [4.5, 3.6, -11]));
  return { wall, flame: firepit.userData.flame };
}

// `who` is either a member (appearance + equipment) or a bare appearance for extras like zombies.
function addActor(who, { x, z, targetX, facing = 1, phase = 0, weapon = "stowed" }) {
  const member = who.appearance ? who : null;
  const body = buildCharacter(member ? member.appearance : who);
  const armed = member ? equip(body, member.equipment, weapon) : false;
  body.position.set(x, 0, z);
  body.rotation.y = facing * Math.PI / 2;
  stage.add(body);
  return { body, startX: x, targetX, phase, facing, armed };
}

// Walk from startX to targetX between `from` and `to` seconds; stand still otherwise.
function walk(actor, time, from = 0, to = WALK_IN, swing = 0.5) {
  const t = clamp01((time - from) / (to - from));
  actor.body.position.x = lerp(actor.startX, actor.targetX, t);
  poseWalk(actor.body, time, actor.phase, t > 0 && t < 1 ? swing : 0);
  return t;
}

function giveRifle(actor, armband = true) {
  holdWeapon(actor.body, "rifle");
  if (armband) actor.body.userData.arms[0].add(mesh(new THREE.BoxGeometry(0.1, 0.06, 0.11), "#a03a2c", [0, -0.06, 0]));
}

function giveClub(actor) {
  actor.body.userData.arms[1].add(mesh(new THREE.BoxGeometry(0.06, 0.55, 0.06), "#5b4632", [0, -0.5, 0.05]));
}

// A line of people walking in from the left and stopping between x = startAt and further left.
function lineUp(members, { startAt = -1.3, gap = 0.75, from = -7.5, weapon = "stowed" } = {}) {
  return members.slice(0, 5).map((member, index) => addActor(member, {
    x: from - index * 0.7,
    z: index % 2 ? -0.5 : 0.4,
    targetX: startAt - index * gap,
    phase: index * 0.37,
    weapon,
  }));
}

function zombieHorde(count, { from = 7.5, stopAt = 2.4, gap = 0.55 } = {}) {
  return Array.from({ length: Math.min(6, count) }, (_, index) => {
    const zombie = addActor({ ...ZOMBIE, beard: index % 3 ? 0 : 5 }, {
      x: from + index * 0.9,
      z: [0.2, -0.6, 0.7, -0.2, 0.45, -0.9][index],
      targetX: stopAt + index * gap,
      facing: -1,
      phase: index * 0.53,
    });
    zombie.body.userData.head.rotation.z = 0.25 * (index % 2 ? 1 : -1);
    return zombie;
  });
}

function shamble(zombie, time, from, to) {
  const t = walk(zombie, time, from, to, 0.3);
  const { arms, head } = zombie.body.userData;
  arms.forEach((arm, side) => { arm.rotation.x = -1.45 + Math.sin(time * 2.3 + zombie.phase * 9 + side) * 0.15; });
  zombie.body.rotation.z = Math.sin(time * 2.6 + zombie.phase * 7) * 0.07;
  head.rotation.x = 0.2;
  if (t >= 1) zombie.body.position.x = zombie.targetX + Math.sin(time * 3 + zombie.phase * 11) * 0.08; // pressing on the wall
}

// ---- expedition scenes -------------------------------------------------

function emergencyDirector(members) {
  const squad = lineUp(members);
  const victim = squad[squad.length - 1];
  const medic = squad.length > 1 ? squad[0] : null;
  victim.targetX = 0.6;
  victim.startX = -6.2;
  victim.body.position.z = 0.35;
  const blood = mesh(new THREE.CircleGeometry(0.45, 8), mat("#7a1c16", { transparent: true, opacity: 0.9 }), [0.1, 0.012, 0.35]);
  blood.rotation.x = -Math.PI / 2;
  blood.scale.setScalar(0.001);
  stage.add(blood);
  const medicFrom = medic ? medic.targetX : 0;
  const medicZ = medic ? medic.body.position.z : 0;

  return (time) => {
    squad.forEach((actor) => actor !== victim && actor !== medic && walk(actor, time));
    // Victim stumbles and falls backwards onto the road.
    walk(victim, time);
    const fall = smooth((time - 2.4) / 0.45);
    victim.body.rotation.x = -fall * Math.PI / 2;
    victim.body.position.y = fall * 0.12;
    if (fall >= 1) victim.body.userData.arms[0].rotation.x = Math.sin(time * 3) * 0.15 - 0.2;
    blood.scale.setScalar(Math.max(0.001, smooth((time - 2.8) / 2.5)));

    if (!medic) return;
    if (time < 3.1) {
      walk(medic, time);
      return;
    }
    // Medic rushes over, then kneels and presses on the wound.
    const rush = clamp01((time - 3.1) / 0.6);
    medic.body.position.x = lerp(medicFrom, 0.05, rush);
    medic.body.position.z = lerp(medicZ, -0.45, rush);
    medic.body.rotation.y = rush < 1 ? Math.PI / 2 : 0;
    if (rush < 1) {
      poseWalk(medic.body, time, medic.phase);
      return;
    }
    const { legs, arms, head } = medic.body.userData;
    medic.body.position.y = -0.17;
    legs.forEach((leg) => { leg.rotation.x = -1.3; });
    medic.body.rotation.x = 0.35;
    const press = Math.sin(time * 6) * 0.15;
    arms.forEach((arm) => { arm.rotation.x = -1.1 + press; });
    head.rotation.x = 0.3;
  };
}

function armedGroup(count, { from = 7.5, stopAt = 1.3, armband = true } = {}) {
  return Array.from({ length: Math.min(5, count) }, (_, index) => {
    const enemy = addActor({ skin: (index % 4) + 1, hair: 3, hairColor: 1, outfit: 5, eyes: 2, mouth: 3, beard: index % 3 }, {
      x: from + index * 0.7,
      z: index % 2 ? -0.45 : 0.45,
      targetX: stopAt + index * 0.75,
      facing: -1,
      phase: index * 0.29 + 0.1,
    });
    giveRifle(enemy, armband);
    return enemy;
  });
}

function aimRifles(enemies, time, start) {
  const aim = smooth((time - start) / 0.35);
  if (aim <= 0) return;
  enemies.forEach((enemy, index) => {
    const sway = Math.sin(time * 1.6 + index) * 0.04;
    enemy.body.userData.arms[1].rotation.x = lerp(0, -1.45, aim) + sway;
    enemy.body.userData.arms[0].rotation.x = lerp(0, -1.2, aim) + sway;
  });
}

function raiseHand(actor, time, start) {
  const halt = smooth((time - start) / 0.3);
  if (halt > 0) actor.body.userData.arms[1].rotation.x = lerp(0, -2.7, halt) + Math.sin(time * 2.2) * 0.05;
}

function lookAround(actors, time) {
  actors.forEach((actor, index) => {
    actor.body.userData.head.rotation.y = Math.sin(time * 0.9 + index * 1.7) * 0.35;
  });
}

function factionDirector(members, event) {
  const squad = lineUp(members, { weapon: "hand" });
  const enemies = armedGroup(event.contact?.count ?? 3);
  return (time) => {
    squad.forEach((actor) => walk(actor, time));
    enemies.forEach((enemy) => walk(enemy, time, 0.5, 0.5 + WALK_IN));
    // Standoff: enemies shoulder rifles, our leader raises a hand to hold everyone back.
    aimRifles(enemies, time, 2.9);
    raiseHand(squad[0], time, 3.3);
    if (time > WALK_IN) lookAround(squad.slice(1), time);
  };
}

// A lone survivor steps out of the ruins with hands raised: clearly a separate encounter.
function strangerDirector(members, offer) {
  const squad = lineUp(members, { from: -4.5 });
  const stranger = addActor(offer.member, { x: 7, z: 0.1, targetX: 1.5, facing: -1, phase: 0.2 });
  if (offer.affiliation?.id) giveRifle(stranger);
  return (time) => {
    squad.forEach((actor) => walk(actor, time, 0, 1.4));
    const t = walk(stranger, time, 0.8, 3.6, 0.35);
    const { arms, head } = stranger.body.userData;
    if (t < 1) {
      head.rotation.x = 0.15; // cautious, head low
      return;
    }
    const raise = smooth((time - 3.6) / 0.4);
    arms.forEach((arm, side) => { arm.rotation.x = lerp(0, -2.9, raise) + (side ? Math.sin(time * 4) * 0.15 * raise : 0); });
    head.rotation.x = 0;
    raiseHand(squad[0], time, 4.1);
    lookAround(squad.slice(1), time);
  };
}

// Expedition over: survivors head home carrying supply crates; the injured limp along behind.
function returnDirector(members, recruitedIds = []) {
  const squad = members.slice(0, 5).map((member, index) => {
    const injured = member.injuries?.length > 0;
    const recruit = recruitedIds.includes(member.id);
    const actor = addActor(member, {
      x: -7.5 - index * 0.8,
      z: index % 2 ? -0.5 : 0.4,
      targetX: 2.4 - index * 1.05,
      phase: index * 0.41,
    });
    actor.injured = injured;
    actor.carries = !injured && !recruit;
    if (injured) addInjuryMarks(actor.body);
    if (actor.carries) actor.body.add(mesh(new THREE.BoxGeometry(0.34, 0.26, 0.26), "#7a6142", [0, 0.6, 0.3]));
    return actor;
  });
  return (time) => squad.forEach((actor) => {
    const duration = actor.injured ? 4.6 : 3.2;
    const t = clamp01(time / duration);
    actor.body.position.x = lerp(actor.startX, actor.targetX, t);
    const moving = t < 1;
    const { legs, arms, head } = actor.body.userData;
    if (!actor.injured) {
      poseWalk(actor.body, time, actor.phase, moving ? 0.45 : 0);
      if (actor.carries) arms.forEach((arm) => { arm.rotation.x = -0.75; });
      return;
    }
    // Limp: the hurt leg stays stiff and the body dips and leans each time weight lands on it.
    const step = Math.sin(time * 5 + actor.phase * 20);
    legs[0].rotation.x = moving ? step * 0.45 : 0;
    legs[1].rotation.x = moving ? step * 0.08 : 0;
    actor.body.position.y = moving ? -Math.max(0, -step) * 0.07 : 0;
    actor.body.rotation.z = moving ? -0.08 - Math.max(0, -step) * 0.1 : -0.05;
    arms[0].rotation.x = -1.15; // arm held against the ribs
    arms[1].rotation.x = moving ? -step * 0.3 : 0;
    head.rotation.x = 0.25;
  });
}

// ---- shelter scenes ----------------------------------------------------

// Defenders: the people on watch already stand at the gate; everyone else runs out of the barracks.
function defenders(home, watcherIds = []) {
  const watchers = home.filter((member) => watcherIds.includes(member.id));
  const others = home.filter((member) => !watcherIds.includes(member.id));
  const atGate = watchers.slice(0, 3).map((member, index) => addActor(member, {
    x: 1.2 - index * 0.5, z: index % 2 ? -0.6 : 0.5, targetX: 1.2 - index * 0.5, phase: index * 0.3, weapon: "hand",
  }));
  const runners = others.slice(0, 5 - atGate.length).map((member, index) => addActor(member, {
    x: -3.6, z: index % 2 ? -0.4 : 0.6, targetX: 0.4 - atGate.length * 0.5 - index * 0.7, phase: index * 0.41 + 0.2, weapon: "hand",
  }));
  [...atGate, ...runners].forEach((actor) => { if (!actor.armed) giveClub(actor); });
  return { atGate, runners, all: [...atGate, ...runners] };
}

function brace(actors, time, start, push = false) {
  const ready = smooth((time - start) / 0.3);
  actors.forEach((actor, index) => {
    const { arms } = actor.body.userData;
    arms[1].rotation.x = lerp(arms[1].rotation.x, push ? -1.4 : -2.2 + Math.sin(time * 5 + index) * 0.25, ready);
    arms[0].rotation.x = lerp(arms[0].rotation.x, push ? -1.4 : -0.6, ready);
    actor.body.rotation.x = push ? 0.25 * ready : 0.08 * ready;
  });
}

function nightRaidDirector(state, event, home) {
  const { flame } = buildYard(state, true);
  const team = defenders(home, event.watcherIds);
  const zombies = event.contact?.kind === "zombies";
  const attackers = zombies ? zombieHorde(event.contact?.count ?? 4) : armedGroup(event.contact?.count ?? 3, { stopAt: 3.4, armband: event.contact?.kind === "faction" });
  return (time) => {
    flame.scale.y = 1 + Math.sin(time * 13) * 0.1;
    team.runners.forEach((actor) => walk(actor, time, 0.6, 2.6, 0.6));
    if (zombies) attackers.forEach((zombie) => shamble(zombie, time, 0, 3.6));
    else {
      attackers.forEach((enemy) => walk(enemy, time, 0.3, 2.8));
      aimRifles(attackers, time, 3);
    }
    brace(team.atGate, time, 1);
    brace(team.runners, time, 2.7);
  };
}

function wallBreachDirector(state, event, home) {
  const { wall, flame } = buildYard(state, true);
  const team = defenders(home, []);
  const horde = zombieHorde(event.contact?.count ?? 6, { stopAt: 2.2, gap: 0.4 });
  const breachers = horde.slice(0, 2);
  return (time) => {
    flame.scale.y = 1 + Math.sin(time * 13) * 0.1;
    team.runners.forEach((actor) => walk(actor, time, 0.4, 2.4, 0.6));
    horde.forEach((zombie) => shamble(zombie, time, 0, 3));
    // The wall leans in under the weight, then two zombies squeeze through the gap.
    const strain = smooth((time - 2.6) / 2);
    wall.rotation.z = strain * 0.28 + Math.sin(time * 9) * 0.02 * strain;
    if (time > 4.2) breachers.forEach((zombie, index) => {
      const t = clamp01((time - 4.2 - index * 0.4) / 1.4);
      zombie.body.position.x = lerp(zombie.targetX, 1.1 - index * 0.25, t);
    });
    brace(team.runners, time, 2.6, true);
  };
}

function refugeesDirector(state, home) {
  buildYard(state, false);
  const leader = home.find((member) => member.leader) ?? home[0];
  const guard = leader ? addActor(leader, { x: -3.4, z: 0.3, targetX: 1.1, phase: 0.1 }) : null;
  const watchers = home.filter((member) => member !== leader).slice(0, 3).map((member, index) => addActor(member, {
    x: -2.6 - index * 0.4, z: index % 2 ? -0.7 : 0.7, targetX: -0.6 - index * 0.6, phase: index * 0.3 + 0.4,
  }));
  const refugees = [0, 1, 2].map((index) => {
    const refugee = addActor({ skin: [2, 3, 1][index], hair: [7, 2, 9][index], hairColor: [4, 2, 6][index], outfit: [2, 4, 1][index], eyes: 2, mouth: 4 }, {
      x: 7 + index * 0.8, z: [0.1, -0.6, 0.6][index], targetX: 2.6 + index * 0.6, facing: -1, phase: index * 0.47,
    });
    refugee.body.rotation.x = 0.18; // hunched with hunger
    return refugee;
  });
  return (time) => {
    refugees.forEach((refugee) => {
      walk(refugee, time, 0, 3.4, 0.3);
      refugee.body.rotation.x = 0.18;
    });
    // The first refugee waves for help at the gate.
    const wave = smooth((time - 3.4) / 0.4);
    refugees[0].body.userData.arms[1].rotation.x = lerp(0, -2.8, wave) + Math.sin(time * 6) * 0.25 * wave;
    if (guard) walk(guard, time, 1.6, 3.8);
    watchers.forEach((actor) => walk(actor, time, 2, 3.8));
    lookAround(watchers, time);
  };
}

function conflictDirector(state, home) {
  buildYard(state, false);
  // The two people who like each other least are the ones arguing.
  let pair = [home[0], home[1]];
  let worst = Infinity;
  home.forEach((a) => home.forEach((b) => {
    const value = a !== b ? (a.relationships?.[b.id] ?? 0) : Infinity;
    if (value < worst) {
      worst = value;
      pair = [a, b];
    }
  }));
  if (!pair[1]) return () => {};
  const left = addActor(pair[0], { x: -0.55, z: 0.3, targetX: -0.55, facing: 1, phase: 0 });
  const right = addActor(pair[1], { x: 0.55, z: 0.3, targetX: 0.55, facing: -1, phase: 0.5 });
  const crowd = home.filter((member) => !pair.includes(member)).slice(0, 3).map((member, index) => addActor(member, {
    x: [-2.4, 2.2, -3][index], z: [-0.8, -0.6, 0.6][index], targetX: [-1.7, 1.6, -2.3][index], facing: index === 1 ? -1 : 1, phase: index * 0.3,
  }));
  return (time) => {
    // Alternate shouting: lean in and jab with the arm, then pull back.
    [left, right].forEach((actor, index) => {
      const turn = Math.max(0, Math.sin(time * 2.4 + index * Math.PI));
      const { arms, head } = actor.body.userData;
      actor.body.rotation.x = turn * 0.22;
      arms[1].rotation.x = -0.4 - turn * (1.3 + Math.sin(time * 14) * 0.25);
      arms[0].rotation.x = -turn * 0.5;
      head.rotation.x = -turn * 0.15;
    });
    // At the peak, one shoves the other back a step.
    const shove = Math.max(0, Math.sin((time - 3) * 1.2)) * (time > 3 ? 1 : 0);
    right.body.position.x = 0.55 + shove * 0.35;
    crowd.forEach((actor) => walk(actor, time, 0.8, 2.4));
    crowd.forEach((actor) => {
      actor.body.userData.head.rotation.y = Math.sin(time * 0.7) * 0.2;
    });
  };
}

// ---- wiring ------------------------------------------------------------

function sceneFor(kind, state) {
  const expedition = state.expedition;
  const squadMembers = (ids) => ids
    .filter((id) => !expedition?.deadIds.includes(id))
    .map((id) => state.members.find((member) => member.id === id))
    .filter(Boolean);
  const home = state.members.filter((member) => member.task !== "원정");

  if (kind === "recruit") {
    const offer = state.pendingRecruit;
    if (!offer || !expedition) return null;
    return { key: offer, build: () => { buildRoad(expedition.destination.id); return strangerDirector(squadMembers(expedition.members), offer); } };
  }
  if (kind === "return") {
    if (!expedition) return null;
    // On the way home the new recruits walk with the survivors, at the back of the line.
    const members = squadMembers([...expedition.members, ...expedition.recruitedIds]);
    return { key: expedition, build: () => { buildRoad(expedition.destination.id); return returnDirector(members, expedition.recruitedIds); } };
  }
  const event = state.pendingEvent;
  if (!event) return null;
  const build = {
    exp_faction: () => { buildRoad(expedition?.destination.id); return factionDirector(squadMembers(expedition?.members ?? []), event); },
    exp_emergency: () => { buildRoad(expedition?.destination.id); return emergencyDirector(squadMembers(expedition?.members ?? [])); },
    night_raid: () => nightRaidDirector(state, event, home),
    wall_breach: () => wallBreachDirector(state, event, home),
    refugees: () => refugeesDirector(state, home),
    conflict: () => conflictDirector(state, home),
  }[event.id];
  return build ? { key: event, build } : null;
}

function frame() {
  if (!slot?.isConnected) {
    running = false;
    return;
  }
  requestAnimationFrame(frame);
  const width = slot.clientWidth;
  const height = slot.clientHeight;
  const size = renderer.getSize(new THREE.Vector2());
  if (size.x !== width || size.y !== height) {
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const distance = Math.max(8, VIEW_HALF_WIDTH / (camera.aspect * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
    camera.position.set(0, 1.2 + distance * 0.08, distance);
    camera.lookAt(0, 1.15, 0);
    camera.updateProjectionMatrix();
  }
  const time = clock.getElapsedTime();
  director(time);
  updateInjuryMarkers(stage, time);
  renderer.render(scene, camera);
}

// Called after every app render while a modal with a scene is open;
// the animation restarts only when the thing it shows (event, recruit offer, expedition) changes.
export function mountEventScene(target, state) {
  const chosen = sceneFor(target.dataset.kind, state);
  if (!chosen) return;
  if (!renderer) setup();
  slot = target;
  slot.prepend(renderer.domElement);
  if (chosen.key !== currentKey) {
    if (stage) {
      scene.remove(stage);
      disposeTree(stage);
    }
    stage = new THREE.Group();
    scene.add(stage);
    director = chosen.build();
    currentKey = chosen.key;
    clock.start();
  }
  if (!running) {
    running = true;
    requestAnimationFrame(frame);
  }
}
