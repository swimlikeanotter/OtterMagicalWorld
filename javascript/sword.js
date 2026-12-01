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

function ToggleOtterStance() {
    otterStance = !otterStance;
    if (!otterStance) otterStrikeElapsed = -1;
}

function StartOtterStrike() {
    // Only strike in guard, once the weapon is in position.
    if (otterStance && otterGuard > 0.90 && otterStrikeElapsed < 0) {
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
