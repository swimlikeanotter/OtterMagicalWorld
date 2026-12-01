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

// The Way of the Otter: procedural woodland imps.

const woodlandImps = [];
const impPalettes = {};

const IMP_TYPES = [
    { name:'purple', colour:[128,76,165], min:0.95, max:1.05, muddlement:1, speed:14, dart:0.10 },
    { name:'blue',   colour:[65,120,205], min:0.85, max:1.00, muddlement:2, speed:22, dart:0.35 },
    { name:'red',    colour:[195,65,65],  min:0.90, max:1.10, muddlement:5, speed:30, dart:1.00 },
    { name:'green',  colour:[65,145,80],  min:1.05, max:1.25, muddlement:8, speed:18, dart:0.25 },
    { name:'golden', colour:[205,155,45], min:0.90, max:1.15, muddlement:3, speed:25, dart:0.70 }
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
    box(-2,19,6,2,20,6.5,dark);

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
        muddlement:type.muddlement,
        maxMuddlement:type.muddlement,
        state:'wandering',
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

function SpawnImpFamily(x, z, type, count,
                        random = Math.random) {

    const family = [];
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

        family.push(imp);
    }

    return family;
}

function CreateImpChunk(cx, cz) {

    const random = ImpRandom(cx, cz);

    // Our friendly introductory purple family.

    if (impStarter &&
        cx === impStarter.cx &&
        cz === impStarter.cz) {

        return SpawnImpFamily(
            impStarter.x,
            impStarter.z,
            IMP_TYPES[0],
            3,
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

    return SpawnImpFamily(x,z,type,count,random);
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

            for (const {mesh} of imp.parts) {

                gl.deleteBuffer(mesh.vertices);
                gl.deleteBuffer(mesh.normals);
                gl.deleteBuffer(mesh.texture);
                gl.deleteBuffer(mesh.indices);
            }

            woodlandImps.splice(
                woodlandImps.indexOf(imp),1
            );
        }

        impChunks.delete(key);
    }
}

function InitWoodlandImp() {

    if (impStarter) return;

    const a = camera_angle * Math.PI/180;
    const px = -x_location;
    const pz = -z_location;

    const x = px + 100*Math.sin(a);
    const z = pz - 100*Math.cos(a);

    impStarter = {
        x,z,
        cx:Math.floor((x+400)/800),
        cz:Math.floor((z+400)/800)
    };

    UpdateImpChunks();
}

// Creature behaviour

function UpdateImp(imp,dt,px,pz) {

    const dx = px-imp.x;
    const dz = pz-imp.z;
    const distance = Math.hypot(dx,dz);

    if (imp.muddlement <= 0)
        imp.state = 'pacified';
    else if (distance < 100)
        imp.state = 'approaching';
    else if (distance > 145)
        imp.state = 'wandering';

    imp.phase += dt*(4+imp.speed*0.15);

    let heading = imp.heading;
    let speed = imp.speed*0.45;

    if (imp.state === 'approaching') {

        heading = Math.atan2(dx,dz);

        // Leave space for the sword.

        speed = distance > 24 ?
            Math.min(
                imp.speed,
                (distance-24)/Math.max(dt,0.001)
            ) : 0;

        heading += Math.sin(imp.phase)*imp.dart*0.85;

    } else {

        imp.turnTimer -= dt;

        if (imp.turnTimer <= 0) {

            imp.heading += (Math.random()-0.5)*Math.PI;
            imp.turnTimer = 1+Math.random()*3;
        }

        heading = imp.heading;

        // Avoid wandering too far from home.

        if (Math.hypot(
            imp.x-imp.homeX,
            imp.z-imp.homeZ
        ) > 90) {

            heading = Math.atan2(
                imp.homeX-imp.x,
                imp.homeZ-imp.z
            );

            imp.heading = heading;
        }
    }

    imp.x += Math.sin(heading)*speed*dt;
    imp.z += Math.cos(heading)*speed*dt;

    imp.angle = (
        speed>0 ? heading : Math.atan2(dx,dz)
    )*180/Math.PI;

    imp.bob = speed>0 ?
        Math.abs(Math.sin(imp.phase))*1.5*imp.scale : 0;
}

function UpdateCreatures(dt) {

    UpdateImpChunks();

    const px = -x_location;
    const pz = -z_location;

    for (const imp of woodlandImps)
        UpdateImp(imp,dt,px,pz);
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

    for (const part of imp.parts) {
        DrawTreePart(part.mesh,part.texture);
    }

    movePopMatrix();
}

function DrawWoodlandImp() {

    for (const imp of woodlandImps)
        DrawImp(imp);
}
