/*
 * The Way of the Otter
 *
 * Copyright (c) 2026 SwimLikeAnOtter
 * All rights reserved.
 *
 * No reproduction, modification or redistribution
 * without prior written permission, except as
 * permitted by applicable law.
 */

// The Way of the Otter: first-person practice stance.
let otterStance = true;
let otterGuard = 0;           // 0 = lowered, 1 = raised
let otterStrikeElapsed = -1;  // -1 = idle; otherwise seconds into a strike
const OTTER_STRIKE_DURATION = 0.90;
const OTTER_SWORD_BASE = [-0.35, -3.50, -9.60];
const OTTER_SWORD_TIP = [0.20, 7.50, -19.0];

const SWORD_PHYSICS = {
    radius: 3.0,
    strikeStart: 0.30,
    strikeEnd: 0.60,
    collisionStep: 0.005
};

const swordContacts = new Set();

// Sword timing: one pass is one traversal of the rail.
const SWORD_POWER = {
    initialPassTime: 1.5,
    speedMultiplier: 1.3,
    maximumPower: 4,
    timingExponent: 2,
    inactivityTimeout: 30
};

let otterPowerState = 'IDLE';
let otterPowerPosition = 0;
let otterPowerDirection = 1;
let otterPowerPass = 1;
let otterStrikePower = 0;
let otterLastAction = 0;

function OtterTimingPower() {
    // Explicit zero at the ends avoids floating-point residue.
    if (otterPowerPosition <= 0 || otterPowerPosition >= 1) return 0;
    return otterPowerPass * Math.pow(
        Math.cos(Math.PI * (otterPowerPosition - 0.5)),
        SWORD_POWER.timingExponent
    );
}

function OtterSwordGlow() {

    let power = 0;

    if (otterPowerState === 'CHARGING') {
        power = OtterTimingPower();
    } else if (otterPowerState === 'STRIKING') {
        power = otterStrikePower;
    } else {
        return 0;
    }

    const peak = otterPowerPass;

    const accuracy = Math.max(0, Math.min(1,
        power / peak
    ));

    const intensity = Math.pow(
        peak / SWORD_POWER.maximumPower,
        0.35
    );

    return intensity * Math.pow(accuracy, 1.25);
}

function UpdateOtterPowerRail() {
    const rail = document.getElementById('swordPower');
    if (!rail) return;
    rail.hidden = otterPowerState === 'IDLE';
    if (rail.hidden) return;

    const power = otterPowerState === 'CHARGING'
        ? OtterTimingPower() : otterStrikePower;
    document.getElementById('swordPowerMarker').style.left =
        (otterPowerPosition * 100) + '%';
    document.getElementById('swordPowerText').textContent =
        otterPowerState === 'CHARGING'
            ? 'Power ' + power.toFixed(2) + ' / ' + otterPowerPass + '×'
            : 'Released: ' + power.toFixed(2) + '×';
}

function ReduceOtterPower() {

    if (otterPowerState !== 'CHARGING') return;

    otterPowerPass = Math.max(1, otterPowerPass - 1);

    UpdateOtterPowerRail();
}

function AdvanceOtterPower(dt) {
    // Carry any remaining time across reversals, even on a slow frame.
    while (dt > 0) {
        const speed = Math.pow(SWORD_POWER.speedMultiplier,
            otterPowerPass - 1) / SWORD_POWER.initialPassTime;
        const remaining = otterPowerDirection > 0
            ? 1 - otterPowerPosition : otterPowerPosition;
        const timeToEdge = remaining / speed;

        if (dt < timeToEdge) {
            otterPowerPosition += otterPowerDirection * speed * dt;
            break;
        }
        dt -= timeToEdge;
        otterPowerPosition = otterPowerDirection > 0 ? 1 : 0;
        otterPowerDirection *= -1;
        otterPowerPass = Math.min(SWORD_POWER.maximumPower, otterPowerPass + 1);
    }
}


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
    if (!otterStance) {
        otterStrikeElapsed = -1;
        otterPowerState = 'IDLE';
        UpdateOtterPowerRail();
    }
}

function ResetOtterCharge() {
    otterPowerPosition = 0;
    otterPowerDirection = 1;
    otterPowerPass = 1;
    otterStrikePower = 0;
    otterPowerState = 'CHARGING';
}

function StopOtterCharge() {
    otterPowerState = 'IDLE';
    otterStrikeElapsed = -1;
    otterStrikePower = 0;
    swordContacts.clear();
    UpdateOtterPowerRail();
}

// First press activates; subsequent presses release a strike.
function StartOtterStrike() {
    if (!otterStance || otterGuard <= 0.90) return;
    otterLastAction = performance.now();
    if (otterPowerState === 'STRIKING' || otterStrikeElapsed >= 0) return;

    if (otterPowerState === 'IDLE') {
        InitOtterAudio();
        ResetOtterCharge();
    } else {
        otterStrikePower = OtterTimingPower();
        swordContacts.clear();
        otterStrikeElapsed = 0;
        otterPowerState = 'STRIKING';
    }
    UpdateOtterPowerRail();
}

function UpdateOtterSword(dt) {
    const target = otterStance ? 1 : 0;
    const step = Math.min(1, dt * 3.2);
    otterGuard += (target - otterGuard) * step;
    if (Math.abs(target - otterGuard) < 0.001) otterGuard = target;

    if (otterPowerState === 'CHARGING' &&
        performance.now() - otterLastAction >= SWORD_POWER.inactivityTimeout * 1000) {
        StopOtterCharge();
    }

    if (otterPowerState === 'CHARGING') {
        AdvanceOtterPower(dt);
        UpdateOtterPowerRail();
    }

    if (otterStrikeElapsed >= 0) {
        otterStrikeElapsed += dt;
        if (otterStrikeElapsed >= OTTER_STRIKE_DURATION) {
            otterStrikeElapsed = -1;
            if (performance.now() - otterLastAction >= SWORD_POWER.inactivityTimeout * 1000) {
                StopOtterCharge();
            } else {
                ResetOtterCharge();
                UpdateOtterPowerRail();
            }
        }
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
