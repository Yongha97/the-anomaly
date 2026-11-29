import * as THREE from "../vendor/three.module.min.js";
import { addInjuryMarks, buildCharacter, mesh, poseWalk } from "./models.js";
import { equip } from "./items.js";

// What each assigned task looks like in the shelter yard. Positions match FACILITY_SPOTS in field-scene.js:
// farm (-4.5,-1.2), barracks (-2.6,-1.4), kitchen (-0.6,-1.4), clinic (1.5,-1.4), workshop (3.5,-1.4), fire (-0.3,1.25).
const FIRE = new THREE.Vector2(-0.3, 1.25);
const COT = { x: 1.55, z: -0.45 };
const BENCH = { x: 3.5, z: -0.45 };
const PILE = { x: -3.1, z: 0.9 };
const WALL_SPOT = { x: -1.6, z: -2.75 };

const face = (body, dx, dz) => { body.rotation.y = Math.atan2(dx, dz); };

function tool(body, size, position, color) {
  body.userData.arms[1].add(mesh(new THREE.BoxGeometry(...size), color, position));
}

function sit(body) {
  const { legs, arms } = body.userData;
  body.position.y = -0.2;
  legs.forEach((leg) => { leg.rotation.x = -1.45; });
  arms.forEach((arm) => { arm.rotation.x = -0.55; });
}

// Walk along a path between points; returns the facing-corrected position for progress t (0..1).
function stepAlong(body, from, to, t, time, phase) {
  body.position.x = from.x + (to.x - from.x) * t;
  body.position.z = from.z + (to.z - from.z) * t;
  face(body, to.x - from.x, to.z - from.z);
  poseWalk(body, time, phase);
}

const behaviors = {
  휴식(body, index, ctx) {
    if (ctx.injured && !ctx.cotTaken.value) {
      // The injured rest on the clinic cot.
      ctx.cotTaken.value = true;
      body.rotation.y = Math.PI / 2;
      body.rotation.x = -Math.PI / 2;
      body.position.set(COT.x + 0.58, 0.36, COT.z);
      return (time) => { body.userData.arms[0].rotation.x = Math.sin(time * 0.8) * 0.08; };
    }
    const seat = ctx.fireSeat.value++;
    const angle = [0.35, -0.35, 1.25, -1.25, 2.4, -2.4][seat % 6] * Math.PI / 2;
    const x = FIRE.x + Math.sin(angle) * 0.85;
    const z = FIRE.y + Math.cos(angle) * 0.85;
    ctx.world.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 6).rotateZ(Math.PI / 2), "#5b4632", [x, 0.1, z]));
    body.position.set(x, 0, z);
    face(body, FIRE.x - x, FIRE.y - z);
    sit(body);
    return (time) => {
      body.userData.head.rotation.x = 0.1 + Math.max(0, Math.sin(time * 0.6 + index * 2)) * 0.25; // dozing off
    };
  },

  농사(body, index) {
    body.position.set(-5 + (index % 3) * 0.55, 0, -1.95);
    face(body, 0, 1);
    tool(body, [0.04, 0.6, 0.04], [0, -0.55, 0.05], "#6b5236");
    tool(body, [0.14, 0.05, 0.1], [0, -0.85, 0.1], "#8d8f8a");
    return (time) => {
      const swing = (Math.sin(time * 3.2 + index * 1.3) + 1) / 2; // 0 = hoe down, 1 = raised
      body.rotation.x = 0.35 + (1 - swing) * 0.15;
      body.userData.arms.forEach((arm) => { arm.rotation.x = -0.5 - swing * 1.6; });
    };
  },

  요리(body, index) {
    body.position.set(-0.85 - index * 0.5, 0, -0.62);
    face(body, 1, 0);
    tool(body, [0.03, 0.4, 0.03], [0, -0.45, 0.05], "#9b8b6e");
    return (time) => {
      const { arms, head } = body.userData;
      arms[1].rotation.x = -0.9 + Math.sin(time * 4 + index) * 0.25;
      arms[1].rotation.z = Math.cos(time * 4 + index) * 0.25; // stirring circles
      head.rotation.x = 0.3;
    };
  },

  건축(body, index, ctx) {
    const from = { x: PILE.x - index * 0.3, z: PILE.z };
    const to = { x: WALL_SPOT.x + index * 0.4, z: WALL_SPOT.z };
    const plank = mesh(new THREE.BoxGeometry(0.9, 0.06, 0.12), "#8a6a42", [0.1, 0.92, 0]);
    body.add(plank);
    if (index === 0) {
      [0, 1, 2].forEach((layer) => ctx.world.add(mesh(new THREE.BoxGeometry(0.9, 0.06, 0.4), "#7a5d3a", [PILE.x - 0.5, 0.04 + layer * 0.07, PILE.z + 0.2])));
    }
    tool(body, [0.04, 0.3, 0.04], [0, -0.4, 0.05], "#4a3a2a");
    return (time) => {
      const t = ((time / 8 + index * 0.37) % 1 + 1) % 1;
      const { arms } = body.userData;
      if (t < 0.35) { // carry a plank to the wall
        stepAlong(body, from, to, t / 0.35, time, index);
        plank.visible = true;
        arms.forEach((arm) => { arm.rotation.x = -2.4; });
      } else if (t < 0.65) { // nail it up
        body.position.set(to.x, 0, to.z);
        face(body, 0, -1);
        plank.visible = false;
        poseWalk(body, time, index, 0);
        arms[1].rotation.x = -1.6 - Math.abs(Math.sin(time * 9)) * 0.9;
        arms[0].rotation.x = -1.5;
      } else { // back for the next one
        stepAlong(body, to, from, (t - 0.65) / 0.35, time, index);
        plank.visible = false;
      }
    };
  },

  제작(body, index, ctx) {
    if (index === 0) {
      ctx.world.add(mesh(new THREE.BoxGeometry(0.8, 0.45, 0.42), "#5b4632", [BENCH.x, 0.225, BENCH.z]),
        mesh(new THREE.BoxGeometry(0.3, 0.1, 0.2), "#3e4245", [BENCH.x, 0.5, BENCH.z]));
    }
    const side = index % 2 ? 1 : -1;
    body.position.set(BENCH.x - side * (0.62 + Math.floor(index / 2) * 0.45), 0, BENCH.z); // first one on the right, clear of the cot
    face(body, side, 0);
    tool(body, [0.04, 0.28, 0.04], [0, -0.42, 0.05], "#4a3a2a");
    tool(body, [0.1, 0.07, 0.07], [0, -0.58, 0.05], "#6d7275");
    return (time) => {
      const { arms } = body.userData;
      const hit = Math.abs(Math.sin(time * 5 + index * 1.7));
      arms[1].rotation.x = -0.6 - hit * 1.5;
      arms[0].rotation.x = -0.75;
      body.rotation.x = 0.15;
    };
  },

  의학(body, index, ctx) {
    body.position.set(COT.x - 0.85 - index * 0.5, 0, COT.z + 0.1);
    face(body, 1, 0);
    return (time) => {
      const { arms, head } = body.userData;
      body.rotation.x = 0.35;
      head.rotation.x = 0.3;
      arms.forEach((arm, side) => { arm.rotation.x = -1 + Math.sin(time * 2.5 + side * 1.4) * 0.18; });
      if (!ctx.cotTaken.value) body.rotation.x = 0.1 + Math.sin(time * 0.8) * 0.05; // nobody to treat: tidying up
    };
  },

  경계(body, index, ctx) {
    if (!ctx.armed) tool(body, [0.06, 0.55, 0.06], [0, -0.5, 0.05], "#5b4632"); // no weapon issued: a club
    const z = 2.0 + (index % 2) * 0.35;
    return (time) => {
      const t = ((time / 11 + index * 0.43) % 1 + 1) % 1;
      const out = t < 0.5;
      const along = out ? t * 2 : 2 - t * 2;
      const paused = along < 0.06 || along > 0.94; // stop at each end and scan the dark
      const x = -4.8 + Math.min(1, Math.max(0, (along - 0.06) / 0.88)) * 9.6;
      body.position.set(index % 2 ? -x : x, 0, z);
      face(body, (out !== (index % 2 === 1)) ? 1 : -1, 0);
      poseWalk(body, time, index, paused ? 0 : 0.4);
      body.userData.arms[1].rotation.x = -0.35;
      body.userData.head.rotation.y = paused ? Math.sin(time * 1.5) * 0.6 : 0;
    };
  },

  훈련(body, index) {
    const pair = Math.floor(index / 2);
    const side = index % 2 ? 1 : -1;
    body.position.set(4.1 + side * 0.55, 0, 1.3 + pair * 0.7);
    face(body, -side, 0);
    return (time) => {
      const { arms, legs } = body.userData;
      const beat = time * 6 + index * 1.9;
      arms[0].rotation.x = -1.4 - Math.max(0, Math.sin(beat)) * 0.3;
      arms[1].rotation.x = -1.4 - Math.max(0, Math.sin(beat + Math.PI)) * 0.3;
      legs[0].rotation.x = 0.2;
      legs[1].rotation.x = -0.2;
      body.position.y = Math.abs(Math.sin(time * 5 + index)) * 0.05; // bouncing on the toes
    };
  },
};

// Builds a figure per visible member and returns [{ body, update(time) }] in the same order.
export function placeWorkers(world, members) {
  world.add(mesh(new THREE.BoxGeometry(1.2, 0.25, 0.45), "#cfcabd", [COT.x, 0.2, COT.z]));
  const ctx = { world, cotTaken: { value: false }, fireSeat: { value: 0 } };
  const perTask = {};
  // Lay the injured down first so they get the cot before healthy members are seated.
  const order = [...members].sort((a, b) => (b.injuries?.length > 0) - (a.injuries?.length > 0));
  const built = new Map(order.map((member) => {
    const body = buildCharacter(member.appearance);
    const injured = member.injuries?.length > 0;
    if (injured) addInjuryMarks(body);
    const armed = equip(body, member.equipment, member.task === "경계" ? "hand" : "stowed");
    world.add(body);
    const behave = behaviors[member.task] ?? behaviors.경계;
    const index = perTask[member.task] = (perTask[member.task] ?? -1) + 1;
    return [member, { body, update: behave(body, index, { ...ctx, injured, armed }) }];
  }));
  return members.map((member) => built.get(member));
}
