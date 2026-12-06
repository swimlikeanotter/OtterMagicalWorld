/*
 * Copyright (c) 2026 SwimLikeAnOtter
 * SPDX-License-Identifier: 0BSD
 *
 * Free to use, copy, modify and distribute for any purpose,
 * including commercial use. No attribution required.
 *
 * This software is provided "AS IS", without warranty of
 * any kind. The author accepts no liability arising from
 * its use.
 *
 * Please use it responsibly and don't be naughty!
 *
 * See LICENSE for the full licence text.
 *
 */

// The Way of the Otter: first-person practice stance.
let otterStance = false;
let otterGuard = 0;           // 0 = lowered, 1 = raised
let otterStrikeElapsed = -1;  // -1 = idle; otherwise seconds into a strike
const OTTER_STRIKE_DURATION = 0.90;
const OTTER_SWORD_BASE = [-0.35, -3.50, -9.60];
const OTTER_SWORD_TIP = [0.20, 7.50, -19.0];

/*const SWORD_PHYSICS = {
    radius: 0.3,
    strikeStart: 0.35,
    strikeEnd: 0.50,
    collisionStep: 0.005
};*/

const SWORD_PHYSICS = {
    radius: 1.5,
    strikeStart: 0.30,
    strikeEnd: 0.60,
    collisionStep: 0.005
};

const swordContacts = new Set();

function OtterGripPoint(t) {
    return OTTER_SWORD_BASE.map((v, i) =>
        v + t * (OTTER_SWORD_TIP[i] - v)
    );
}

// Camera-space grip translation and pitch, in existing engine units.
function OtterStrikePose(elapsed) {
    const ready  = [0,    0,     0];
    const raised = [7.0,  0.2,  78];
    const struck = [-1.8, -4.8, -37];
    const blend = (a, b, t) => {
        t = Math.max(0, Math.min(1, t));
        t = t*t*(3-2*t);
        return a.map((v,i) => v + (b[i]-v)*t);
    };
    if (elapsed < 0) return ready;
    if (elapsed < 0.35) return blend(ready, raised, elapsed/0.35);
    if (elapsed < 0.50) return blend(raised, struck, (elapsed-0.35)/0.15);
    return blend(struck, ready, (elapsed-0.50)/(OTTER_STRIKE_DURATION-0.50));
}

function TransformOtterSwordPoint(p, elapsed, guard) {

    const [dy, dz, angle] = OtterStrikePose(elapsed);
    const pivot = OtterGripPoint(0.095);

    const rad = angle * Math.PI / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);

    const y = p[1] - pivot[1];
    const z = p[2] - pivot[2];

    return [
        p[0],
        pivot[1] + dy + c*y - s*z - 9*(1-guard),
        pivot[2] + dz + s*y + c*z
    ];
}

function SwordPointToWorld(p, camera) {

    const pitch = -camera.pitch * Math.PI / 180;
    const yaw = -camera.yaw * Math.PI / 180;

    // Reverse camera pitch.

    const x = p[0];

    const y = p[1]*Math.cos(pitch)
            - p[2]*Math.sin(pitch);

    const z = p[1]*Math.sin(pitch)
            + p[2]*Math.cos(pitch);

    // Reverse camera yaw and apply world position.

    return [
        camera.x + x*Math.cos(yaw) + z*Math.sin(yaw),
        camera.y + y,
        camera.z - x*Math.sin(yaw) + z*Math.cos(yaw)
    ];
}

function GetOtterSwordSegment(elapsed, camera) {

    const base = TransformOtterSwordPoint(
        OTTER_SWORD_BASE, elapsed, otterGuard
    );

    const tip = TransformOtterSwordPoint(
        OTTER_SWORD_TIP, elapsed, otterGuard
    );

    return {
        base: SwordPointToWorld(base, camera),
        tip: SwordPointToWorld(tip, camera)
    };
}

function ClosestPointOnSegment(p, a, b) {

    const ab = b.map((v,i) => v-a[i]);
    const ap = p.map((v,i) => v-a[i]);

    const lengthSquared = ab.reduce(
        (sum,v) => sum + v*v, 0
    );

    if (lengthSquared < 0.000001)
        return { point: [...a], t: 0 };

    let t = ap.reduce(
        (sum,v,i) => sum + v*ab[i], 0
    ) / lengthSquared;

    t = Math.max(0, Math.min(1, t));

    return {
        point: a.map((v,i) => v + ab[i]*t),
        t
    };
}

function SwordSphereContact(segment, centre, radius) {

    const contact = ClosestPointOnSegment(
        centre,
        segment.base,
        segment.tip
    );

    const distance = Math.hypot(
        ...contact.point.map((v,i) => v-centre[i])
    );

    if (distance > radius + SWORD_PHYSICS.radius)
        return null;

    return {
        point: contact.point,
        leverage: contact.t,
        distance
    };
}

function ToggleOtterStance() {
    otterStance = !otterStance;
    if (!otterStance) otterStrikeElapsed = -1;
}


function StartOtterStrike() {

    if (otterStance &&
        otterGuard > 0.90 &&
        otterStrikeElapsed < 0) {

        InitOtterAudio(); // NEW

        swordContacts.clear();
        otterStrikeElapsed = 0;
    }
}

function UpdateOtterSword(dt) {
    const target = otterStance ? 1 : 0;
    const step = Math.min(1, dt * 3.2);
    otterGuard += (target - otterGuard) * step;
    if (Math.abs(target - otterGuard) < 0.001) otterGuard = target;

    if (otterStrikeElapsed >= 0) {
        otterStrikeElapsed += dt;
        if (otterStrikeElapsed >= OTTER_STRIKE_DURATION) otterStrikeElapsed = -1;
    }
}

// Two fixed-length arm segments.
// The elbow bends outwards and downwards.

function CalculateOtterArm(side, wrist) {

    const shoulder = [side*3.1, -4, -3];
    const upper = 7.6, lower = 7.4;

    const d = wrist.map((v,i) => v-shoulder[i]);
    const length = Math.hypot(...d);

    if (length < 0.001) return;

    const axis = d.map(v => v/length);
    const reach = Math.min(length, upper+lower);

    const along =
        (upper*upper-lower*lower+reach*reach)/(2*reach);

    const bend =
        Math.sqrt(Math.max(0, upper*upper-along*along));

    const pole = [side*0.65,-1,0.2];

    const dot =
        pole.reduce((sum,v,i) => sum+v*axis[i],0);

    const perpendicular =
        pole.map((v,i) => v-dot*axis[i]);

    const mag = Math.hypot(...perpendicular);

    const elbow = shoulder.map((v,i) =>
        v+along*axis[i]+bend*perpendicular[i]/mag
    );

    return { shoulder, elbow, wrist };
}
