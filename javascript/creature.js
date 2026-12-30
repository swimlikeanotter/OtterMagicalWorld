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

// The Way of the Otter: procedural woodland imps.

const woodlandImps = [];
const impPalettes = {};

const IMP_PHYSICS = {
    headHeight: 23,
    headRadius: 16
};

const IMP_BEHAVIOUR = {

    playerCollisionDistance: 16,

    donkLeverageMultiplier: 0.8,
    donkChargeMultiplier: 1.4,

    reboundSpeed: 52,
    reboundLift: 30,
    reboundGravity: 65,
    reboundFriction: 1.8,

    awarenessDistance: 500,
    forgetDistance: 700,

    approachDistance: 150,
    chargeDistance: 16,

    preparationMin: 0.35,
    preparationMax: 1.2,

    chargeMultiplier: 4.5,

    // Purple / blue imps: relentless, high-speed rush attacks.
    rushMaxMuddlement: 2,
    rushSpeed: 200,
    startingGrace: 5,
    rushDelayMin: 0.4,
    rushDelayMax: 1.8,
    rushBounce: 8,
    rushBounceRate: 12,
    rushReboundSpeed: 180,
    rushReboundLift: 50,
    retreatMultiplier: 1.5,

    agitationDistance: 72,
    agitationGain: 1.5,
    agitationDecay: 0.5,

    noticeDuration: 0.35,
    noticeBounce: 10.0,
    approachBounce: 3.5,
    preparationBounce: 7.0,
    chargeBounce: 6.0,

    // A shinai strike gives a much stronger horizontal impulse without
    // increasing its unmuddling power or the time spent airborne.
    donkReboundSpeed: 160,
    donkReboundLift: 28,
    donkAirFriction: 1.15,

    // Every strike topples the imp; a powerful strike adds rapid somersaults.
    tumbleMinimumPower: 1.5,
    tumbleSpeedMultiplier: 1.5,
    tumbleLiftMultiplier: 1.12,
    tumbleTurns: 3,             // Complete turns before landing on its back.
    tumbleDownDuration: 0.30,   // Slide face-up, decelerating to rest.
    tumbleRiseDuration: 0.24,

    // When the carrot falls, nearby imps back off and laugh at a safe range.
    tauntRange: 210,
    tauntStandBack: 65,
    tauntRetreatSpeed: 115,
    tauntBounce: 6,
    tauntGiggleGap: 0.35,

    celebrationDuration: 2.5,
    celebrationBounce: 6.0,
    celebrationBounceRate: 8.0,

    happySpeedMultiplier: 0.80,
    happyBounce: 1.5,
    happyBounceRate: 5.0,

    happyGiggleMin: 8.0,
    happyGiggleMax: 20.0,
    happyGiggleDistance: 100,

};

// UpdateCreatures only runs after the welcome screen is dismissed.
let impGraceRemaining = IMP_BEHAVIOUR.startingGrace;
let impTauntGiggleCooldown = 0;

const IMP_TYPES = [
    { name:'purple', colour:[128,76,165], min:0.95, max:1.05, muddlement:0.5, speed:14, dart:0.10 },
    { name:'blue',   colour:[65,120,205], min:0.85, max:1.00, muddlement:1, speed:22, dart:0.35 },
    { name:'red',    colour:[195,65,65],  min:0.90, max:1.10, muddlement:2.5, speed:30, dart:1.00 },
    { name:'green',  colour:[65,145,80],  min:1.05, max:1.25, muddlement:3, speed:18, dart:0.25 },
    { name:'golden', colour:[205,155,45], min:0.90, max:1.15, muddlement:1.5, speed:25, dart:0.70 }
];

function CreateImp(x, z, type, random = Math.random) {

    const scale = type.min + random() * (type.max - type.min);

    if (!impPalettes[type.name]) {

        const pale = type.colour.map(c =>
            Math.round(c + (255-c)*0.35)
        );

        impPalettes[type.name] = {
            body: makeColourTexture(...type.colour),
            pale: makeColourTexture(...pale),
            white: makeColourTexture(250,245,210),
            dark: makeColourTexture(35,24,45)
        };
    }

    const {body,pale,white,dark} = impPalettes[type.name];
    const parts = [];

    function box(x0,y0,z0,x1,y1,z1,texture) {

        const coords = [x0,y0,z0,x1,y1,z1].map(v => v*scale);

        parts.push({
            mesh:OtterBox(...coords),
            texture
        });
    }

    // Body and head
    box(-8,4,-5,8,20,5,body);
    box(-6,18,-5,6,28,6,pale);

    // Ears
    box(-8,26,-3,-4,34,2,body);
    box(4,26,-3,8,34,2,body);

    // Feet
    box(-6,0,-4,-1,5,6,dark);
    box(1,0,-4,6,5,6,dark);

    // Arms
    box(-10,8,-3,-7,17,3,body);
    box(7,8,-3,10,17,3,body);

    // Eyes
    box(-5,21,6,-0.5,26,7,white);
    box(0.5,21,6,5,26,7,white);

    // Pupils
    box(-3.5,22,7,-2,25,7.5,dark);
    box(2,22,7,3.5,25,7.5,dark);

    // Mouth
    //box(-2,19,6,2,20,6.5,dark);

    // Normal mouth

    // Unhappy mouth: inverted smile.
    box(-2,19.7,6,2,20.5,6.5,dark);
    parts[parts.length - 1].expression = 'normal';
    box(-3,18.7,6,-2,20,6.5,dark);
    parts[parts.length - 1].expression = 'normal';
    box(2,18.7,6,3,20,6.5,dark);
    parts[parts.length - 1].expression = 'normal';

    // Angry eyebrows: stepped inward slopes, in front of eyes.
    box(-5,26,7.6,-3,27,8.2,dark);
    parts[parts.length - 1].expression = 'normal';
    box(-3,25,7.6,-0.5,26,8.2,dark);
    parts[parts.length - 1].expression = 'normal';
    box(3,26,7.6,5,27,8.2,dark);
    parts[parts.length - 1].expression = 'normal';
    box(0.5,25,7.6,3,26,8.2,dark);
    parts[parts.length - 1].expression = 'normal';

    // Happy mouth - bottom of smile

    box(-2,19,6,2,19.7,6.5,dark);
    parts[parts.length - 1].expression = 'happy';

    // Left corner of smile

    box(-3,19.5,6,-2,21,6.5,dark);
    parts[parts.length - 1].expression = 'happy';

    // Right corner of smile

    box(2,19.5,6,3,21,6.5,dark);
    parts[parts.length - 1].expression = 'happy';

    return {
        x,z,
        homeX:x,
        homeZ:z,
        scale,
        parts,
        type:type.name,
        angle:random()*360,
        heading:random()*Math.PI*2,
        speed:type.speed,
        dart:type.dart,
        baseMuddlement:type.muddlement,
        muddlement:type.muddlement * ImpMuddlementMultiplier(),
        maxMuddlement:type.muddlement * ImpMuddlementMultiplier(),
        state:'wandering',
        stateTimer:0,
        agitation:0,
        turnTimer:0,
        phase:random()*6.28,
        bob:0
    };
}

function SpawnImp(x,z,type,random = Math.random) {

    const imp = CreateImp(x,z,type,random);
    

    woodlandImps.push(imp);

    return imp;
}

// Procedural population management

const impChunks = new Map();

// Remember unmuddled family members by their original chunk.
// Each bit represents one member (families contain at most five imps).
// Only chunks in which an imp has been unmuddled need an entry.
const unmuddledImpMasks = new Map();

let impStarter = null;

function ImpRandom(cx, cz) {

    let seed = (Math.imul(cx, 73856093) ^
                Math.imul(cz, 19349663) ^
                0x719b34a1) >>> 0;

    return () => {
        seed = (Math.imul(seed, 1664525)
                + 1013904223) >>> 0;

        return seed / 4294967296;
    };
}

function SpawnImpFamily(x, z, type, count, chunkKey,
                        random = Math.random) {

    const family = [];
    const savedMask = unmuddledImpMasks.get(chunkKey) || 0;
    const startAngle = random() * Math.PI * 2;

    for (let i = 0; i < count; i++) {

        const a = startAngle + i * Math.PI * 2 / count;
        const r = count === 1 ? 0 : 22 + random() * 12;

        const imp = SpawnImp(
            x + Math.sin(a)*r,
            z + Math.cos(a)*r,
            type,
            random
        );

        // The chunk and family slot are stable, even when an imp moves.
        imp.chunkKey = chunkKey;
        imp.familyBit = 1 << i;

        if (savedMask & imp.familyBit) {

            imp.muddlement = 0;
            imp.state = 'pacified';
            imp.giggleTimer = IMP_BEHAVIOUR.happyGiggleMin +
                Math.random() * (
                    IMP_BEHAVIOUR.happyGiggleMax -
                    IMP_BEHAVIOUR.happyGiggleMin
                );
        }

        family.push(imp);
    }

    return family;
}

function CreateImpChunk(cx, cz) {

    const random = ImpRandom(cx, cz);
    const chunkKey = cx + ',' + cz;

    // Our friendly introductory purple family.

    if (impStarter &&
        cx === impStarter.cx &&
        cz === impStarter.cz) {

        return SpawnImpFamily(
            impStarter.x,
            impStarter.z,
            IMP_TYPES[0],
            3,
            chunkKey,
            random
        );
    }

    // Determine the population of this chunk.

    const roll = random();

    if (roll < 0.50) return [];

    const count = roll < 0.70 ? 1 :
                  roll < 0.95 ? 2 + Math.floor(random()*2) :
                                4 + Math.floor(random()*2);

    const type = IMP_TYPES[
        Math.floor(random()*IMP_TYPES.length)
    ];

    const x = cx*800 + (random()-0.5)*460;
    const z = cz*800 + (random()-0.5)*460;

    return SpawnImpFamily(x,z,type,count,chunkKey,random);
}

function UpdateImpChunks() {

    const cx = Math.floor((-x_location + 400)/800);
    const cz = Math.floor((-z_location + 400)/800);

    const required = new Set();

    // Activate the nine nearest chunks.

    for (let dz = -1; dz <= 1; dz++) {

        for (let dx = -1; dx <= 1; dx++) {

            const key = (cx+dx) + ',' + (cz+dz);

            required.add(key);

            if (!impChunks.has(key)) {

                impChunks.set(
                    key,
                    CreateImpChunk(cx+dx,cz+dz)
                );
            }
        }
    }

    // Remove distant populations and release buffers.

    for (const [key,family] of impChunks) {

        if (required.has(key)) continue;

        for (const imp of family) {

            ReleaseImpBuffers(imp);

            const index = woodlandImps.indexOf(imp);
            if (index >= 0) woodlandImps.splice(index,1);
        }

        impChunks.delete(key);
    }
}

function ReleaseImpBuffers(imp) {

    for (const {mesh} of imp.parts) {
        gl.deleteBuffer(mesh.vertices);
        gl.deleteBuffer(mesh.normals);
        gl.deleteBuffer(mesh.texture);
        gl.deleteBuffer(mesh.indices);
    }
}

// Level advancement deliberately forgets every old pacification, including
// distant chunks. Recreate only the nearby population using the same seeds
// and the new level's muddlement. Shared palette textures remain available.
function ResetImpWorldForHarmony() {
    for (const imp of woodlandImps) ReleaseImpBuffers(imp);
    woodlandImps.length = 0;
    impChunks.clear();
    unmuddledImpMasks.clear();
    ResetCarrotKnockdown();
    impTauntGiggleCooldown = 0;
    impGraceRemaining = Math.max(impGraceRemaining, HARMONY.graceAfterAdvance);
    UpdateImpChunks();
}

function InitWoodlandImp() {

    if (impStarter) return;

    const a = camera_angle * Math.PI/180;
    const px = -x_location;
    const pz = -z_location;

    const starterDistance = 320;
    const x = px + starterDistance*Math.sin(a);
    const z = pz - starterDistance*Math.cos(a);

    impStarter = {
        x,z,
        cx:Math.floor((x+400)/800),
        cz:Math.floor((z+400)/800)
    };

    UpdateImpChunks();
}

// Creature behaviour

function IsRushImp(imp) {
    return (imp.baseMuddlement ?? imp.maxMuddlement) <= IMP_BEHAVIOUR.rushMaxMuddlement;
}

function UpdateImpRebound(imp, dt) {

    const rules = IMP_BEHAVIOUR;

    if (imp.tumble) {
        UpdateImpTumble(imp, dt);
        return;
    }

    imp.x += imp.reboundVX * dt;
    imp.z += imp.reboundVZ * dt;

    imp.reboundHeight += imp.reboundVY * dt;

    imp.reboundVY -=
        rules.reboundGravity * dt;

    const friction = Math.exp(
        -rules.reboundFriction * dt
    );

    imp.reboundVX *= friction;
    imp.reboundVZ *= friction;

    imp.bob = Math.max(
        0, imp.reboundHeight
    );

    // Has the imp landed?

    if (
        imp.reboundHeight <= 0 &&
        imp.reboundVY < 0
    ) {

        imp.bob = 0;
        FinishImpRebound(imp);
    }
}

// Both short rebounds and theatrical tumbles end here.
function FinishImpRebound(imp, tumbled = false) {

    const rules = IMP_BEHAVIOUR;

    if (imp.muddlement <= 0) {

        imp.state = 'celebrating';
        imp.stateTimer = rules.celebrationDuration;
        imp.agitation = 0;
        imp.phase = 0;

        PlayImpGiggle(imp.scale);

    } else if (tumbled && impGraceRemaining <= 0) {

        // A cross imp gets its feet under it, then comes straight back.
        if (IsRushImp(imp)) imp.rushCommitted = true;
        imp.state = 'charging';
        imp.stateTimer = 4.0;
        imp.phase = 0;

    } else if (IsRushImp(imp)) {

        // A committed rush imp comes straight back. One struck
        // before its first charge must still wait its turn.
        imp.state = imp.rushCommitted ? 'charging' : 'wandering';
        imp.stateTimer = 0;

    } else {

        imp.state = 'preparing';

        imp.stateTimer =
            rules.preparationMin +
            Math.random() * (
                rules.preparationMax -
                rules.preparationMin
            );
    }
}

// Use the same swept wall test in the air and during the grounded slide.
function MoveReboundingImp(imp, dx, dz) {
    const samples = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 2));
    const startX = imp.x, startZ = imp.z;
    for (let i = 1; i <= samples; i++) {
        const nx = startX + dx*i/samples;
        const nz = startZ + dz*i/samples;
        if (CastleBlocked(nx, nz)) {
            imp.reboundVX = imp.reboundVZ = 0;
            return;
        }
        imp.x = nx;
        imp.z = nz;
    }
}

// Remain in the existing rebounding state during the whole sequence.
// This keeps encounter music and other systems compatible.
function UpdateImpTumble(imp, dt) {

    const rules = IMP_BEHAVIOUR;
    const tumble = imp.tumble;
    let remaining = dt * 2.5;

    // Consume leftover frame time across animation stages without skipping
    // the landing or allowing an imp to attack during recovery.
    while (remaining > 0 && imp.tumble) {
        if (tumble.phase === 'airborne') {
            const step = Math.min(remaining, Math.max(0, tumble.flightTime - tumble.elapsed));
            const friction = Math.exp(-rules.donkAirFriction * step);
            const travel = rules.donkAirFriction > 0
                ? (1 - friction) / rules.donkAirFriction : step;
            MoveReboundingImp(imp, imp.reboundVX * travel, imp.reboundVZ * travel);
            imp.reboundVX *= friction;
            imp.reboundVZ *= friction;

            tumble.elapsed += step;
            remaining -= step;
            const t = tumble.elapsed;
            imp.bob = Math.max(0, tumble.startHeight + tumble.lift*t
                - 0.5*rules.reboundGravity*t*t);

            // A quarter-turn for a light strike; several full backwards
            // somersaults plus a quarter-turn for a strong one. In either
            // case the landing pose is exactly face-up.
            tumble.angle = -tumble.rotation * Math.min(1, t/tumble.flightTime);
            if (t >= tumble.flightTime - 1e-9) {
                imp.bob = 0;
                tumble.phase = 'down';
                tumble.elapsed = 0;
                tumble.angle = -90;
            }
        } else {
            const duration = tumble.phase === 'down'
                ? rules.tumbleDownDuration : rules.tumbleRiseDuration;
            const timeLeft = Math.max(0, duration - tumble.elapsed);
            const step = Math.min(remaining, timeLeft);

            if (tumble.phase === 'down' && step > 0) {
                // Keep the horizontal momentum from the landing. Constant
                // ground deceleration brings it smoothly to rest at the
                // end of the slide, regardless of frame rate.
                const speedFraction = Math.max(0, 1 - step/timeLeft);
                const travel = step * (1 + speedFraction) / 2;
                MoveReboundingImp(imp, imp.reboundVX * travel, imp.reboundVZ * travel);
                imp.reboundVX *= speedFraction;
                imp.reboundVZ *= speedFraction;
            }
            tumble.elapsed += step;
            remaining -= step;

            if (tumble.phase === 'rising') {
                const u = duration > 0 ? Math.min(1, tumble.elapsed/duration) : 1;
                const eased = u*u*(3-2*u);
                tumble.angle = -90 * (1-eased);
            }

            if (tumble.elapsed >= duration - 1e-9) {
                if (tumble.phase === 'down') {
                    tumble.phase = 'rising';
                    tumble.elapsed = 0;
                } else {
                    imp.tumble = null;
                    imp.bob = 0;
                    imp.angle = Math.atan2(-x_location-imp.x, -z_location-imp.z) * 180/Math.PI;
                    FinishImpRebound(imp, tumble.strong);
                }
            }
        }
    }
}


function UpdateCreatures(dt) {

    UpdateImpChunks();

    impGraceRemaining = Math.max(0, impGraceRemaining - dt);
    impTauntGiggleCooldown = Math.max(0,impTauntGiggleCooldown-dt);

    const px = -x_location;
    const pz = -z_location;

    for (const imp of woodlandImps)
        UpdateImp(imp, dt, px, pz);

    UpdateDiscord(dt);
}

function ReboundImp(imp, px, pz, donked = false,
                    leverage = 0.7, strikePower = 0) {

    const rules = IMP_BEHAVIOUR;

    const angle = Math.atan2(
        imp.x - px,
        imp.z - pz
    );

    let speed = donked
        ? rules.donkReboundSpeed
        : rules.reboundSpeed;

    let lift = donked
        ? rules.donkReboundLift
        : rules.reboundLift;

    if (!donked && IsRushImp(imp)) {
        speed = rules.rushReboundSpeed;
        lift = rules.rushReboundLift;
    }

    if (donked) {

        leverage = Math.max(0, Math.min(1, leverage));

        const impact = 1 +
            leverage * rules.donkLeverageMultiplier;

        speed *= impact;
        lift *= Math.sqrt(impact);

        // Reward a well-timed counterstrike.

        if (imp.state === 'charging') {

            speed *= rules.donkChargeMultiplier;
            lift *= Math.sqrt(rules.donkChargeMultiplier);
        }
    }

    imp.tumble = null;
    imp.taunting = false;

    if (donked) {
        const strong = strikePower >= rules.tumbleMinimumPower;
        if (strong) {
            speed *= rules.tumbleSpeedMultiplier;
            lift *= rules.tumbleLiftMultiplier;
        }

        // An imp faces the player as it tumbles backwards away from them.
        imp.angle = (angle + Math.PI) * 180/Math.PI;
        const startHeight = Math.max(0, imp.bob);
        imp.tumble = {
            phase:'airborne',
            elapsed:0,
            angle:0,
            strong,
            rotation:90 + (strong ? rules.tumbleTurns * 360 : 0),
            lift,
            startHeight,
            flightTime:(lift + Math.sqrt(lift*lift + 2*rules.reboundGravity*startHeight))
                / rules.reboundGravity
        };
    }

    imp.reboundVX = Math.sin(angle) * speed;
    imp.reboundVZ = Math.cos(angle) * speed;

    imp.reboundVY = lift;
    imp.reboundHeight = imp.bob;

    imp.state = 'rebounding';
}

function UpdateImpCelebration(imp, dt, px, pz) {

    const rules = IMP_BEHAVIOUR;

    imp.stateTimer -= dt;

    // Look towards the player.

    imp.angle = Math.atan2(
        px - imp.x,
        pz - imp.z
    ) * 180 / Math.PI;

    // Excited little celebratory hops.

    imp.phase += dt * rules.celebrationBounceRate;

    imp.bob =
        Math.abs(Math.sin(imp.phase)) *
        rules.celebrationBounce *
        imp.scale;

    // A little wiggle of happiness.

    imp.angle += Math.sin(imp.phase) * 20;

    if (imp.stateTimer <= 0) {

        imp.state = 'pacified';
        imp.turnTimer = 0;
        imp.bob = 0;
        imp.phase = 0;

        imp.giggleTimer =
            rules.happyGiggleMin +
            Math.random() * (
                rules.happyGiggleMax -
                rules.happyGiggleMin
            );
    }
}

function UpdateDiscord(dt) {

    // The heavy impact pays its Discord penalty once. No extra imp pressure
    // while the carrot cannot defend itself or is catching its breath.
    if (impGraceRemaining > 0 || CarrotKnockdownProtected()) return;

    let engagedImps = 0;

    for (const imp of woodlandImps) {

        if (imp.muddlement <= 0 || imp.taunting) continue;
        if (imp.state === 'wandering' || imp.state === 'rushWaiting') continue;

        // A distant rush imp is coming for us, but must not fill
        // Discord before it reaches the ordinary awareness range.
        if (IsRushImp(imp) && Math.hypot(
            imp.x + x_location, imp.z + z_location
        ) > IMP_BEHAVIOUR.awarenessDistance) continue;

        engagedImps++;
    }

    discord += engagedImps *
        DISCORD_RULES.gainPerImp * dt;

    discord = Math.min(
        DISCORD_RULES.maximum,
        discord
    );
}

// Nearby muddled imps enjoy their victory rather than attacking a fallen
// player. Their original muddlement and rush commitment are not changed.
function UpdateImpTaunt(imp, dt, px, pz) {
    const rules=IMP_BEHAVIOUR;
    if (!imp.taunting) {
        imp.taunting=true;
        imp.tauntGigglePending=true;
        imp.phase=Math.random()*Math.PI*2;
    }

    const dx=imp.x-px, dz=imp.z-pz;
    const distance=Math.hypot(dx,dz);
    const away=distance>0.001 ? Math.atan2(dx,dz) : imp.heading;
    const travel=Math.min(rules.tauntRetreatSpeed*dt,Math.max(0,rules.tauntStandBack-distance));
    const nx=imp.x+Math.sin(away)*travel, nz=imp.z+Math.cos(away)*travel;
    const blocked=travel>0 && CastleBlocked(nx,nz);
    if (!blocked) { imp.x=nx; imp.z=nz; }

    imp.phase+=dt*10;
    imp.bob=Math.abs(Math.sin(imp.phase))*rules.tauntBounce*imp.scale;
    imp.angle=Math.atan2(px-imp.x,pz-imp.z)*180/Math.PI+Math.sin(imp.phase)*12;

    // Stagger the existing giggles and play each imp's chuckle only once.
    if (imp.tauntGigglePending && impTauntGiggleCooldown<=0 &&
        (Math.hypot(imp.x-px,imp.z-pz)>=rules.tauntStandBack-8 || blocked)) {
        imp.tauntGigglePending=false;
        impTauntGiggleCooldown=rules.tauntGiggleGap;
        PlayImpGiggle(imp.scale);
    }
}

// The existing impact consequences are shared by both attack styles.
function ImpHitsPlayer(imp, px, pz) {
    if (CarrotKnockdownProtected()) {
        UpdateImpTaunt(imp,0,px,pz);
        return;
    }
    const speed=IsRushImp(imp) ? IMP_BEHAVIOUR.rushSpeed :
        imp.speed*IMP_BEHAVIOUR.chargeMultiplier;
    const impact=speed*imp.scale;
    const heavy=imp.state==='charging' && KnockDownCarrot(imp,px,pz,impact);

    discord = Math.min(
        DISCORD_RULES.maximum,
        discord + DISCORD_RULES.collisionPenalty +
            (heavy ? CARROT_KNOCKDOWN.extraDiscord : 0)
    );

    ReduceOtterPower();
    PlayImpCollision(imp.scale);
    TriggerCameraJolt();
    if (heavy) {
        ShowCarrotKnockdown();
        UpdateImpTaunt(imp,0,px,pz);
    } else {
        ReboundImp(imp, px, pz);
    }
}

function UpdateImp(imp, dt, px, pz) {

    if (imp.state === 'rebounding') {

        UpdateImpRebound(imp, dt);
        return;
    }
    if (imp.state === 'celebrating') {

        UpdateImpCelebration(imp, dt, px, pz);
        return;
    }

    const rules = IMP_BEHAVIOUR;

    const dx = px - imp.x;
    const dz = pz - imp.z;

    const distance = Math.hypot(dx, dz);
    const towardPlayer = Math.atan2(dx, dz);

    if (imp.muddlement>0 && CarrotKnockdownProtected() &&
        (imp.taunting || distance<=rules.tauntRange)) {
        UpdateImpTaunt(imp,dt,px,pz);
        return;
    }
    if (imp.taunting) {
        imp.taunting=false;
        // Ordinary imps regroup instead of all charging on the same frame.
        // Rush imps retain their original staggered/committed charge rules.
        if (imp.muddlement>0 && !IsRushImp(imp)) {
            imp.state='preparing';
            imp.stateTimer=0.4+Math.random()*0.8;
        }
    }

    imp.stateTimer -= dt;

    // Determine whether the imp is aware of us.

    if (imp.muddlement <= 0) {

        imp.state = 'pacified';
        imp.agitation = 0;

    } else if (impGraceRemaining > 0) {

        // Let the player get their bearings before any imp attacks.
        imp.state = 'wandering';
        imp.agitation = 0;

    } else if (
        IsRushImp(imp) &&
        !imp.rushCommitted &&
        distance > rules.awarenessDistance

    ) {
        
        imp.state = 'wandering';
        imp.rushDelayRemaining = undefined;

    } else if (IsRushImp(imp)) {    

        // Each imp gets a one-off, staggered first charge.
        if (!imp.rushCommitted) {
            if (imp.rushDelayRemaining === undefined) {
                imp.rushDelayRemaining = rules.rushDelayMin +
                    Math.random() * (rules.rushDelayMax - rules.rushDelayMin);
            }

            imp.rushDelayRemaining -= dt;
            if (imp.rushDelayRemaining <= 0) {
                imp.rushCommitted = true;
            }
        }

        if (imp.rushCommitted) {
            if (imp.state !== 'charging') imp.phase = 0;
            imp.state = 'charging';
        } else {
            imp.state = 'rushWaiting';
        }

    } else if (
        distance > rules.forgetDistance &&
        imp.state !== 'preparing' &&
        imp.state !== 'charging'
    ) {

    imp.state = 'wandering';

    } else if (
        imp.state === 'wandering' &&
        distance < rules.awarenessDistance
    ) {

        imp.state = 'noticing';
        imp.stateTimer = rules.noticeDuration;
        PlayImpNotice(imp.scale);
    }

    // Proximity influences agitation.

    if (
        imp.muddlement > 0 &&
        impGraceRemaining <= 0 &&
        distance < rules.agitationDistance
    ) {

        imp.agitation += dt * rules.agitationGain;

    } else {

        imp.agitation -= dt * rules.agitationDecay;
    }

    imp.agitation = Math.max(
        0, Math.min(1, imp.agitation)
    );

    let heading = imp.heading;
    let speed = 0;

    let bounce = 1.5;
    let bounceRate = 4 + imp.speed * 0.15;

    switch (imp.state) {

        case 'wandering':
        case 'pacified':

            imp.turnTimer -= dt;

            if (imp.turnTimer <= 0) {

                imp.heading +=
                    (Math.random() - 0.5) * Math.PI;

                imp.turnTimer =
                    1 + Math.random() * 3;
            }

            heading = imp.heading;
            speed = imp.speed * 0.45;

            // Stay reasonably close to home.

            if (Math.hypot(
                imp.x - imp.homeX,
                imp.z - imp.homeZ
            ) > 90) {

                heading = Math.atan2(
                    imp.homeX - imp.x,
                    imp.homeZ - imp.z
                );

                imp.heading = heading;
            }

            //if (imp.state === 'pacified') {

                /*speed *= 0.65;
                bounce = 0.8;
                bounceRate = 4;*/

            if (imp.state === 'pacified') {

                speed = imp.speed *
                    rules.happySpeedMultiplier;

                bounce = rules.happyBounce;
                bounceRate = rules.happyBounceRate;

                imp.giggleTimer -= dt;

                if (imp.giggleTimer <= 0) {

                    if (distance < rules.happyGiggleDistance) {

                        PlayImpGiggle(imp.scale);
                    }

                    imp.giggleTimer =
                        rules.happyGiggleMin +
                        Math.random() * (
                            rules.happyGiggleMax -
                            rules.happyGiggleMin
                        );
                }
            }

            break;


        case 'noticing':

            heading = towardPlayer;
            speed = 0;
            // One deliberate hop, beginning and ending at ground level.
            imp.bob = Math.sin(Math.PI * Math.max(0,
                Math.min(1, 1 - imp.stateTimer / rules.noticeDuration))) *
                rules.noticeBounce * imp.scale;
            imp.angle = towardPlayer * 180 / Math.PI;
            if (imp.stateTimer <= 0) {
                imp.state = 'approaching';
                imp.phase = 0;
            }
            return;

        case 'approaching':

            heading = towardPlayer;
            bounce = rules.approachBounce;

            speed = Math.min(
                imp.speed,
                Math.max(
                    0,
                    distance - rules.approachDistance
                ) / Math.max(dt, 0.001)
            );

            if (distance <= rules.approachDistance + 0.1) {

                imp.state = 'preparing';

                imp.stateTimer =
                    rules.preparationMin +
                    Math.random() * (
                        rules.preparationMax -
                        rules.preparationMin
                    );
            }

            break;


        case 'preparing':

            // Sinister little stationary bounces.

            heading = towardPlayer;
            speed = 0;

            bounce = rules.preparationBounce;
            bounceRate = 8 + imp.agitation * 2;

            // Getting too close may provoke a charge.

            if (
                imp.stateTimer <= 0 ||
                Math.random() <
                    imp.agitation * dt * 2
            ) {

                imp.state = 'charging';
                imp.stateTimer = 4.0;
            }

            break;


        case 'rushWaiting':

            // A warning bounce before the first rush.
            heading = towardPlayer;
            bounce = rules.preparationBounce;
            bounceRate = 8;
            break;

        case 'charging':

            heading = towardPlayer;

            if (IsRushImp(imp)) {

                // Direct pursuit, no darting or retreating.
                speed = rules.rushSpeed;
                bounce = rules.rushBounce;
                bounceRate = rules.rushBounceRate;

                // Resolve the impact on this update rather than
                // overshooting the otter or waiting another frame.
                const travel = Math.max(
                    0, distance - rules.playerCollisionDistance
                );

                if (travel <= speed * dt) {
                    imp.x += Math.sin(heading) * travel;
                    imp.z += Math.cos(heading) * travel;
                    imp.angle = towardPlayer * 180 / Math.PI;
                    ImpHitsPlayer(imp, px, pz);
                    return;
                }

                break;
            }

            speed = imp.speed *
                rules.chargeMultiplier;

            heading +=
                Math.sin(imp.phase) *
                imp.dart * 0.45;

            bounce = rules.chargeBounce;
            bounceRate = 6;

            speed = Math.min(
                speed,
                Math.max(
                    0,
                    distance - rules.chargeDistance
                ) / Math.max(dt, 0.001)
            );
            if (
                distance <= rules.playerCollisionDistance + 0.1
            ) {

                ImpHitsPlayer(imp, px, pz);
                return;
            }
            
            else if (imp.stateTimer <= 0) {

                imp.state = 'retreating';
                imp.stateTimer = 1.0;
                speed = 0;
            }

            break;


        case 'retreating':

            heading = towardPlayer + Math.PI;

            speed = imp.speed *
                rules.retreatMultiplier;

            bounce = 2.5;
            bounceRate = 7;

            if (
                distance >= rules.approachDistance ||
                imp.stateTimer <= 0
            ) {

                imp.state = 'approaching';
            }

            break;
    }

    // Apply movement.

    imp.x += Math.sin(heading) * speed * dt;
    imp.z += Math.cos(heading) * speed * dt;

    // Keep engaged imps facing the player.

    if (
        imp.state === 'wandering' ||
        imp.state === 'pacified'
    ) {

        imp.angle = heading * 180 / Math.PI;

    } else {

        imp.angle = towardPlayer * 180 / Math.PI;
    }

    // Procedural bouncing.

    imp.phase += dt * bounceRate;

    imp.bob =
        Math.abs(Math.sin(imp.phase)) *
        bounce * imp.scale;
}



// Creature collision detection

function GetImpHitSphere(imp) {

    return {
        centre: [
            imp.x,
            terrainHeight(imp.x, imp.z)
                + imp.bob
                + IMP_PHYSICS.headHeight * imp.scale,
            imp.z
        ],

        radius: IMP_PHYSICS.headRadius * imp.scale
    };
}

function DonkImp(imp, contact) {

    if (imp.muddlement <= 0 || imp.tumble) return;

    PlayDonkSound(contact.leverage, imp.scale);

    /*imp.muddlement = Math.max(
        0, imp.muddlement - 1
    );*/

    const donkPower = otterStrikePower * (1 -
    (discord / DISCORD_RULES.maximum) *
    (1 - DISCORD_RULES.minimumDonkPower));

    ShowShockwave(
        contact.point[0],
        contact.point[1],
        contact.point[2],
        otterStrikePower
    );

    imp.muddlement = Math.max(
        0, imp.muddlement - donkPower
    );

    discord = Math.max(
        0, discord - (donkPower > 0 ? DISCORD_RULES.donkReduction : 0)
    );

    ReboundImp(
    imp,
    -x_location,
    -z_location,
    true,
    contact.leverage,
    otterStrikePower
);

    console.log("DONK!", {
        type: imp.type,
        muddlement: imp.muddlement,
        leverage: contact.leverage,
        strikePower: otterStrikePower,
        donkPower: donkPower
    });


    if (imp.muddlement === 0) {

        // Record the final blow immediately, even if the imp's
        // celebration is interrupted by leaving its chunk.
        const mask = unmuddledImpMasks.get(imp.chunkKey) || 0;
        const newMask = mask | imp.familyBit;
        unmuddledImpMasks.set(imp.chunkKey, newMask);

        imp.turnTimer = 0;

        const karmaAward = 20 * Math.max(1, Math.round(donkPower));
        karma += karmaAward;
        ShowUnmuddled(imp, karmaAward);

        discord = Math.max(
            0,
            discord - DISCORD_RULES.liberationReduction
        );

        console.log("Imp unmuddled!");
        console.log("Karma:", karma);

        // One area is the imp's original 800-unit world chunk.
        // Only the final family member makes the mask complete.
        const family = impChunks.get(imp.chunkKey);
        if (family && newMask === (1 << family.length) - 1) {
            ShowAreaUnmuddled();
            NotifyMuddlerChunkCleared();
        }

    } else {

        ShowImpHit(contact.point, otterStrikePower);
    }
}

function CheckImpCollisions(previousElapsed, camera, previousCamera = camera) {

    if (previousElapsed < 0) return;

    const elapsed = otterStrikeElapsed < 0
        ? OTTER_STRIKE_DURATION
        : otterStrikeElapsed;

    const start = Math.max(
        previousElapsed,
        SWORD_PHYSICS.strikeStart
    );

    const end = Math.min(
        elapsed,
        SWORD_PHYSICS.strikeEnd
    );

    if (end < start) return;

    const steps = Math.max(
        1,
        Math.ceil(
            (end - start) / SWORD_PHYSICS.collisionStep
        )
    );

    for (let i = 0; i <= steps; i++) {

        const time = start + (end - start) * i / steps;

        // Sample the actual advancing root as well as the swinging blade.
        // Use the shortest yaw arc across the 0/360-degree boundary.
        const t = elapsed > previousElapsed
            ? Math.max(0,Math.min(1,(time-previousElapsed)/(elapsed-previousElapsed))) : 1;
        const yawDelta = ((camera.yaw-previousCamera.yaw+540)%360)-180;
        const frame = {
            x: previousCamera.x+(camera.x-previousCamera.x)*t,
            y: previousCamera.y+(camera.y-previousCamera.y)*t,
            z: previousCamera.z+(camera.z-previousCamera.z)*t,
            pitch: previousCamera.pitch+(camera.pitch-previousCamera.pitch)*t,
            yaw: previousCamera.yaw+yawDelta*t
        };
        const segment = GetOtterSwordSegment(time,frame);

        CheckMuddlerSegment(segment);

        for (const imp of woodlandImps) {

            // No repeated punishment while an imp is airborne or getting up.
            if (imp.muddlement <= 0 || imp.tumble) continue;
            if (swordContacts.has(imp)) continue;

            const sphere = GetImpHitSphere(imp);

            const contact = SwordSphereContact(
                segment,
                sphere.centre,
                sphere.radius
            );

            if (contact) {

                swordContacts.add(imp);
                DonkImp(imp, contact);
            }
        }
    }
}


// Creature graphics

function DrawImp(imp) {

    movePushMatrix();

    moveTranslate([
        imp.x,
        terrainHeight(imp.x,imp.z)+imp.bob,
        imp.z
    ]);

    moveRotate(imp.angle,[0,1,0]);

    if (imp.tumble) {
        // Rotate about the middle of the imp, rather than its feet. Lift
        // the pivot by the rotated bounding box's lower extent so the body
        // rests on the grass when flat and doesn't sink while somersaulting.
        const angle = imp.tumble.angle;
        const rad = angle * Math.PI/180;
        const sin = Math.sin(rad), cos = Math.cos(rad);
        const pivot = 17*imp.scale;
        const support = (17*Math.abs(cos) + (sin >= 0 ? 8.2*sin : -5*sin))*imp.scale;
        moveTranslate([0,support,0]);
        moveRotate(angle,[1,0,0]);
        moveTranslate([0,-pivot,0]);
    }

    for (const part of imp.parts) {

    const happy = imp.muddlement <= 0 || imp.taunting;

    if (part.expression === 'normal' && happy)
        continue;

    if (part.expression === 'happy' && !happy)
        continue;

    DrawMesh(part.mesh, part.texture);
}

    movePopMatrix();
}

function DrawWoodlandImp() {

    for (const imp of woodlandImps)
        DrawImp(imp);
}
