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

// The Way of the Otter: world-space carrot sword stance.
let otterStance = true;
let otterGuard = 0;           // 0 = lowered, 1 = raised
let otterStrikeElapsed = -1;  // -1 = idle; otherwise seconds into a strike
const OTTER_STRIKE_DURATION = 0.90;

// The full-body strike is a tunable step-and-cut, not an arm-only swing.
const OTTER_STEP = {
    distance: 16,
    windupEnd: 0.25,
    cutEnd: 0.43,
    followThroughEnd: 0.56,
    bodyAdvanceStart: 0.20,
    bodyAdvanceEnd: 0.52,
    leadFootStart: 0.10,
    leadFootEnd: 0.39,
    rearFootStart: 0.38,
    rearFootEnd: 0.72,
    footLift: 3.0,
    hipHeight: 9,
    movementResume: 0.66
};
let otterStrikeSide = -1; // flipped on release: first cut starts on the left
let otterStrikeStepMoved = 0;
let otterStrikeStepBlocked = false;
const OTTER_SWORD_BASE = [6.15, -3.50, -9.60];
// Full-sized bamboo shinai. Keep the original sword angle and pivot,
// while extending the physical blade to match its new visual length.
const OTTER_SWORD_LENGTH = 44;
const OTTER_SWORD_DIRECTION = (() => {
    const d = [0.55, 11.0, -9.4];
    const length = Math.hypot(...d);
    return d.map(v => v/length);
})();
const OTTER_SWORD_TIP = OTTER_SWORD_BASE.map((v,i)=>
    v+OTTER_SWORD_LENGTH*OTTER_SWORD_DIRECTION[i]);
const OTTER_GRIP_LOWER = 1.45 / OTTER_SWORD_LENGTH;
const OTTER_GRIP_UPPER = 5.35 / OTTER_SWORD_LENGTH;

const SWORD_PHYSICS = {
    radius: 3.0,
    strikeStart: 0.28,
    strikeEnd: OTTER_STEP.followThroughEnd,
    collisionStep: 0.005
};

const swordContacts = new Set();

// Sword timing: one pass is one traversal of the rail.
const SWORD_POWER = {
    initialPassTime: 0.9,
    speedMultiplier: 1.3,
    maximumPower: 4,
    timingExponent: 2,
    recoveryChargeStart: 0.60 // Charge the next cut during the final 0.30 s.
};

let otterPowerState = 'IDLE';
let otterPowerPosition = 0;
let otterPowerDirection = 1;
let otterPowerPass = 1;
let otterStrikePower = 0;
let otterStrikePeak = 1;
let otterStrikePosition = 0;
let otterQueuedStrikePower = null;

function OtterTimingPower() {
    // Explicit zero at the ends avoids floating-point residue.
    if (otterPowerPosition <= 0 || otterPowerPosition >= 1) return 0;
    return otterPowerPass * Math.pow(
        Math.cos(Math.PI * (otterPowerPosition - 0.5)),
        SWORD_POWER.timingExponent
    );
}

function OtterSwordGlow() {

    // During recovery the glow can show the next charge, but the
    // previous cut retains its own captured power for physics and sound.
    let power = 0, peak = 1;
    if (otterPowerState === 'CHARGING') {
        power = OtterTimingPower();
        peak = otterPowerPass;
    } else if (otterPowerState === 'QUEUED') {
        power = otterQueuedStrikePower;
        peak = otterPowerPass;
    } else if (otterStrikeElapsed >= 0) {
        power = otterStrikePower;
        peak = otterStrikePeak;
    } else {
        return 0;
    }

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
    // The mobile button stays actionable during recovery. The colour and
    // label show whether a press is buffered, charging or awaiting a cut.
    const button = document.getElementById('touchStrike');
    if (button && button.dataset.swordState !== otterPowerState) {
        button.dataset.swordState = otterPowerState;
        const status = document.getElementById('touchStrikeStatus');
        if (status) status.textContent = {
            IDLE: 'Ready', BUFFERED: 'Hold…', CHARGING: 'Release to strike',
            QUEUED: 'Next strike', STRIKING: 'Recovering'
        }[otterPowerState];
    }

    const rail = document.getElementById('swordPower');
    if (!rail) return;
    rail.hidden = otterPowerState === 'IDLE';
    if (rail.hidden) return;

    let position = otterStrikePosition;
    let label = 'Released: ' + otterStrikePower.toFixed(2) + '×';
    if (otterPowerState === 'BUFFERED') {
        position = 0;
        label = 'Hold… next charge';
    } else if (otterPowerState === 'CHARGING') {
        position = otterPowerPosition;
        label = 'Power ' + OtterTimingPower().toFixed(2) + ' / ' + otterPowerPass + '×';
    } else if (otterPowerState === 'QUEUED') {
        position = otterPowerPosition;
        label = 'Next strike: ' + otterQueuedStrikePower.toFixed(2) + '×';
    }
    const marker = document.getElementById('swordPowerMarker');
    const detail = document.getElementById('swordPowerText');
    const left = (position * 100) + '%';
    if (marker.style.left !== left) marker.style.left = left;
    if (detail.textContent !== label) detail.textContent = label;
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

// Smooth motion between keyframes; all angles are in degrees.
function OtterEase(t, start, end) {
    const u = Math.max(0, Math.min(1, (t-start)/(end-start)));
    return u*u*(3-2*u);
}

function OtterStrikePose(elapsed) {
    const side = otterStrikeSide;
    const pivotX = OtterGripPoint(OTTER_GRIP_LOWER)[0];

    // Each pose has [x, y, z, yaw, pitch, roll] for the weapon
    // and for the body. The torso winds up, drives forward, twists
    // through the cut, and returns to guard.
    const ready = {
        weapon: [0,0,0,0,0,0],
        body: [0,0,0,0,0,0]
    };
    const raised = {
        weapon: [-side*4.8-pivotX, 6.1, 4.7, side*12, 72, side*27],
        body: [0,-0.9,1.3, side*17, 7, side*4]
    };
    const cutting = {
        weapon: [-pivotX, -0.5,-2.0,0,-30,0],
        body: [0,-1.35,-1.0,0,-11,0]
    };
    const through = {
        weapon: [side*5.5-pivotX,-3.4,-1.4,-side*26,-53,-side*21],
        body: [0,-0.8,-1.6,-side*22,-14,-side*5]
    };
    if (elapsed < 0 || elapsed >= OTTER_STRIKE_DURATION) return ready;
    const blend = (a,b,t) => ({
        weapon: a.weapon.map((v,i)=>v+(b.weapon[i]-v)*t),
        body: a.body.map((v,i)=>v+(b.body[i]-v)*t)
    });
    if (elapsed < OTTER_STEP.windupEnd)
        return blend(ready,raised,OtterEase(elapsed,0,OTTER_STEP.windupEnd));
    if (elapsed < OTTER_STEP.followThroughEnd) {
        // A cubic Hermite curve shares one non-zero tangent through the
        // contact pose. Unlike two independent smoothsteps it does not
        // decelerate the shinai to a halt in the middle of the cut.
        const before = elapsed < OTTER_STEP.cutEnd;
        const start = before ? OTTER_STEP.windupEnd : OTTER_STEP.cutEnd;
        const end = before ? OTTER_STEP.cutEnd : OTTER_STEP.followThroughEnd;
        const dt = end-start;
        const t = (elapsed-start)/dt, t2=t*t, t3=t2*t;
        const a = before ? raised : cutting;
        const b = before ? cutting : through;
        const span = OTTER_STEP.followThroughEnd-OTTER_STEP.windupEnd;
        const interpolate = part => a[part].map((v,i)=>{
            const velocity = (through[part][i]-raised[part][i])/span;
            const m0 = before ? 0 : velocity*dt;
            const m1 = before ? velocity*dt : 0;
            return (2*t3-3*t2+1)*v+(t3-2*t2+t)*m0+
                   (-2*t3+3*t2)*b[part][i]+(t3-t2)*m1;
        });
        return {weapon:interpolate('weapon'),body:interpolate('body')};
    }
    return blend(through,ready,OtterEase(elapsed,OTTER_STEP.followThroughEnd,OTTER_STRIKE_DURATION));
}

function OtterIdentityMatrix() {
    return [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]];
}

// Shared matrix, used identically by rendering, hands and collision.
function OtterPoseMatrix(pose, pivot) {
    const [x,y,z,yaw,pitch,roll] = pose;
    const rad = Math.PI/180;
    let m = translateMatrix([x,y,z],OtterIdentityMatrix());
    m = translateMatrix(pivot,m);
    m = rotateMatrix(yaw*rad,[0,1,0],m);
    m = rotateMatrix(pitch*rad,[1,0,0],m);
    m = rotateMatrix(roll*rad,[0,0,1],m);
    return translateMatrix(pivot.map(v=>-v),m);
}

function OtterTransformPoint(m,p) {
    return m.slice(0,3).map(r=>r[0]*p[0]+r[1]*p[1]+r[2]*p[2]+r[3]);
}

function OtterWeaponMatrix(elapsed, guard) {
    const pose = OtterStrikePose(elapsed).weapon.slice();
    pose[1] -= 9*(1-guard);
    return OtterPoseMatrix(pose,OtterGripPoint(OTTER_GRIP_LOWER));
}

function OtterBodyMatrix(elapsed) {
    return OtterPoseMatrix(OtterStrikePose(elapsed).body,[0,OTTER_STEP.hipHeight,0]);
}

function TransformOtterSwordPoint(p, elapsed, guard) {
    return OtterTransformPoint(OtterWeaponMatrix(elapsed,guard),p);
}

function OtterStepProgress(elapsed) {
    return elapsed < 0 ? 0 : OtterEase(elapsed,OTTER_STEP.bodyAdvanceStart,OTTER_STEP.bodyAdvanceEnd);
}

function OtterMovementScale(elapsed) {
    // A brief committed step; turning is still available. Movement
    // blends back in during the recovery rather than sliding mid-cut.
    return elapsed < 0 ? 1 : OtterEase(elapsed,OTTER_STEP.movementResume,OTTER_STRIKE_DURATION);
}

// Advance the actual player root, not a cosmetic camera or mesh offset.
function AdvanceOtterStep(previousElapsed, dt) {
    if (previousElapsed < 0) return;
    const next = Math.min(OTTER_STRIKE_DURATION,previousElapsed+dt);
    let remaining = OTTER_STEP.distance *
        (OtterStepProgress(next)-OtterStepProgress(previousElapsed));
    const yaw = camera_angle*Math.PI/180;
    while (remaining > 0.00001) {
        const move = Math.min(remaining,2);
        const x = x_location-Math.sin(yaw)*move;
        const z = z_location+Math.cos(yaw)*move;
        if (CastleBlocked(-x,-z)) {
            otterStrikeStepBlocked = true;
            break;
        }
        x_location = x;
        z_location = z;
        otterStrikeStepMoved += move;
        remaining -= move;
    }
}

// The visual foot placements are tied to the actual forward step.
function OtterStrikeFoot(side,elapsed) {
    const leading = side === -otterStrikeSide;
    const start = leading ? OTTER_STEP.leadFootStart : OTTER_STEP.rearFootStart;
    const end = leading ? OTTER_STEP.leadFootEnd : OTTER_STEP.rearFootEnd;
    const progress = OtterEase(elapsed,start,end);
    let travel = OTTER_STEP.distance*progress;
    if (otterStrikeStepBlocked) travel = Math.min(travel,otterStrikeStepMoved);
    const lift = Math.sin(Math.PI*progress)*OTTER_STEP.footLift;
    return {
        x: side*2.3,
        y: lift,
        z: otterStrikeStepMoved-travel,
        pitch: -10*Math.sin(2*Math.PI*progress)
    };
}

function SwordPointToWorld(p, camera) {

    const pitch = -camera.pitch * Math.PI / 180;
    const yaw = -camera.yaw * Math.PI / 180;

    // Apply the weapon frame pitch.

    const x = p[0];

    const y = p[1]*Math.cos(pitch)
            - p[2]*Math.sin(pitch);

    const z = p[1]*Math.sin(pitch)
            + p[2]*Math.cos(pitch);

    // Apply the weapon frame yaw and world position.

    return [
        camera.x + x*Math.cos(yaw) + z*Math.sin(yaw),
        camera.y + y,
        camera.z - x*Math.sin(yaw) + z*Math.cos(yaw)
    ];
}

function GetOtterSwordSegment(elapsed, camera) {
    const weapon = OtterWeaponMatrix(elapsed,otterGuard);
    const body = OtterBodyMatrix(elapsed);
    let attachment = translateMatrix([0,CARROT.swordHeight,0],OtterIdentityMatrix());
    attachment = rotateMatrix(-camera.pitch*Math.PI/180,[1,0,0],attachment);
    const local = multiplyMatrices(body,multiplyMatrices(attachment,weapon));
    // The player-frame origin is the old sword height; move it to the
    // ground because the body matrix is defined about the carrot's hips.
    const world = {...camera,y:camera.y-CARROT.swordHeight,pitch:0};
    return {
        base: SwordPointToWorld(OtterTransformPoint(local,OTTER_SWORD_BASE),world),
        tip: SwordPointToWorld(OtterTransformPoint(local,OTTER_SWORD_TIP),world)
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
    if (!otterStance) StopOtterCharge();
}

function ResetOtterCharge() {
    otterPowerPosition = 0;
    otterPowerDirection = 1;
    otterPowerPass = 1;
    otterQueuedStrikePower = null;
    otterPowerState = 'CHARGING';
}

// Cancel only the next charge: never interrupt a cut already in flight.
function CancelOtterCharge() {
    if (otterPowerState === 'BUFFERED' || otterPowerState === 'CHARGING' ||
        otterPowerState === 'QUEUED') {
        otterQueuedStrikePower = null;
        otterPowerState = otterStrikeElapsed >= 0 ? 'STRIKING' : 'IDLE';
        UpdateOtterPowerRail();
    }
}

function StopOtterCharge() {
    otterPowerState = 'IDLE';
    otterStrikeElapsed = -1;
    otterStrikePower = 0;
    otterQueuedStrikePower = null;
    swordContacts.clear();
    UpdateOtterPowerRail();
}

function OtterRecoveryChargeStart() {
    // Do not overlap charging with the actual collision window.
    return Math.max(SWORD_PHYSICS.strikeEnd, SWORD_POWER.recoveryChargeStart);
}

// A fresh press is accepted even before the previous blade has recovered.
// At most one next charge can be held or queued.
function StartOtterStrike() {
    if (!otterStance ||
        (otterPowerState !== 'IDLE' && otterPowerState !== 'STRIKING')) return false;
    InitOtterAudio();
    if (otterGuard <= 0.90 ||
        (otterStrikeElapsed >= 0 && otterStrikeElapsed < OtterRecoveryChargeStart())) {
        otterPowerState = 'BUFFERED';
    } else {
        ResetOtterCharge();
    }
    UpdateOtterPowerRail();
    return true;
}

function BeginOtterCut(power) {
    otterStrikePower = power;
    otterStrikePeak = otterPowerPass;
    otterStrikePosition = otterPowerPosition;
    otterQueuedStrikePower = null;
    swordContacts.clear();
    otterStrikeSide *= -1;
    otterStrikeStepMoved = 0;
    otterStrikeStepBlocked = false;
    otterStrikeElapsed = 0;
    otterPowerState = 'STRIKING';
}

function ReleaseOtterStrike() {
    if (otterPowerState === 'BUFFERED') {
        // A tap released before charging starts has not gathered energy.
        CancelOtterCharge();
        return;
    }
    if (otterPowerState !== 'CHARGING') return;
    const power = OtterTimingPower();
    if (otterStrikeElapsed >= 0) {
        // Capture the player's timing now; play the cut after recovery.
        otterQueuedStrikePower = power;
        otterPowerState = 'QUEUED';
    } else {
        BeginOtterCut(power);
    }
    UpdateOtterPowerRail();
}

function UpdateOtterSword(dt) {
    const target = otterStance ? 1 : 0;
    const step = Math.min(1, dt * 3.2);
    otterGuard += (target - otterGuard) * step;
    if (Math.abs(target - otterGuard) < 0.001) otterGuard = target;

    const previous = otterStrikeElapsed;
    if (otterPowerState === 'BUFFERED' && otterGuard > 0.90) {
        const start = OtterRecoveryChargeStart();
        if (previous < 0 || previous + dt >= start) {
            ResetOtterCharge();
            // Count only the part of this frame after recovery permits charging.
            AdvanceOtterPower(previous < 0 ? dt :
                Math.min(dt, Math.max(0, previous + dt - start)));
        }
    } else if (otterPowerState === 'CHARGING') {
        AdvanceOtterPower(dt);
    }

    if (previous >= 0) {
        otterStrikeElapsed += dt;

        // Once per cut, as the torso unwinds and the shinai starts down.
        // Not on charging, missed contacts, or every collision.
        if (previous < OTTER_STEP.windupEnd &&
            otterStrikeElapsed >= OTTER_STEP.windupEnd) {
            PlayOtterKiai(otterStrikePower,SWORD_POWER.maximumPower);
        }

        if (otterStrikeElapsed >= OTTER_STRIKE_DURATION) {
            otterStrikeElapsed = -1;
            otterStrikePower = 0;
            swordContacts.clear();
            if (otterPowerState === 'QUEUED') {
                BeginOtterCut(otterQueuedStrikePower);
            } else if (otterPowerState === 'STRIKING') {
                otterPowerState = 'IDLE';
            }
            // A held next charge simply carries on through the end of recovery.
        }
    }
    UpdateOtterPowerRail();
}

// Two fixed-length arm segments.
// The elbow bends outwards and downwards.

function CalculateOtterArm(side, wrist) {

    const shoulder = [side*5.5, -4, -0.5];
    const upper = 8.5, lower = 8.0;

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

    const mag = Math.hypot(...perpendicular) || 1;

    const elbow = shoulder.map((v,i) =>
        v+along*axis[i]+bend*perpendicular[i]/mag
    );

    return { shoulder, elbow, wrist };
}
