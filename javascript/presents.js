/*
 * The Way of the Otter
 * Copyright (c) 2026 SwimLikeAnOtter
 * All rights reserved.
 *
 * Procedural exploration rewards. One possible present per terrain chunk;
 * only collected chunk keys are persisted, not scenery or WebGL resources.
 */

const PRESENTS = {
    spawnChance: 0.27,       // Chance per chunk; roughly one in four.
    cottagePreference: 0.75, // Prefer a cottage when both anchors are available.
    purpleChance: 0.28,
    goldChance: 0.07,       // Remaining presents are red.
    redKarma: 50,
    purpleKarma: 100,
    goldKarma: 250,
    pickupRadius: 28,
    treeDistance: 38,
    cottageDistance: 82,
    bobHeight: 2.5,
    drawDistance: 1350,
    celebrationDuration: 1.65,
    messageDuration: 2.7,
    celebrationStars: 18,
    chimeVolume: 0.18
};

const collectedPresents = new Set();
let presentModels = null;
const presentCelebrations = [];

// Independent, repeatable RNG. Never consume the world's or imps' sequences.
function PresentRandom(chunkX, chunkZ) {
    let state = (Math.imul(chunkX, 0x9e3779b1) ^
                 Math.imul(chunkZ, 0x85ebca77) ^ 0x72a6b391) >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) | 0;
        let n = Math.imul(state ^ (state >>> 15), state | 1);
        n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
        return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
    };
}

function PresentClearSpot(x, z, chunkX, chunkZ, chunk) {
    // Keep the entire gift safely within the chunk, away from neighbouring
    // scenery, the castle, rock footprints and foliage.
    if (Math.abs(x-chunkX*800) > 320 || Math.abs(z-chunkZ*800) > 320)
        return false;
    if (Math.hypot(x-DARK_CASTLE.x,z-DARK_CASTLE.z) < DARK_CASTLE.plateau+45 ||
        CastleBlocked(x,z)) return false;
    if (chunk.trees.some(t => Math.hypot(x-t.x,z-t.z) < 30)) return false;
    if (chunk.cottages.some(h => Math.abs(x-h.x) < 57 && Math.abs(z-h.z) < 49))
        return false;
    if (chunk.rocks.some(r => Math.hypot(x-r.x,z-r.z) < 20*r.scale+16))
        return false;

    // Don't place the box on very steep ground.
    const y = terrainHeight(x,z);
    return [[10,10],[-10,10],[10,-10],[-10,-10]].every(([dx,dz]) =>
        Math.abs(terrainHeight(x+dx,z+dz)-y) <= 6);
}

function CreateChunkPresent(chunkX, chunkZ, chunk) {
    const key = chunkX + ',' + chunkZ;
    const random = PresentRandom(chunkX, chunkZ);
    if (random() >= PRESENTS.spawnChance) return null;
    const rarity = random();
    const type = rarity < PRESENTS.goldChance ? 'gold' :
        rarity < PRESENTS.goldChance+PRESENTS.purpleChance ? 'purple' : 'red';
    const phase = random()*Math.PI*2;
    const preferCottage = random() < PRESENTS.cottagePreference;
    const trees = chunk.trees.map(t => ({x:t.x,z:t.z,distance:PRESENTS.treeDistance}));
    const cottages = chunk.cottages.map(h => ({x:h.x,z:h.z,distance:PRESENTS.cottageDistance}));
    // Rotate each list from a random anchor, then try the other anchors
    // rather than losing a present just because the first site is blocked.
    const rotate = list => {
        const i = Math.floor(random()*list.length);
        return list.slice(i).concat(list.slice(0,i));
    };
    const anchors = preferCottage ? [...rotate(cottages),...rotate(trees)] :
        [...rotate(trees),...rotate(cottages)];
    const angle = random()*Math.PI*2;
    for (const anchor of anchors) {
        for (let i=0;i<12;i++) {
            const a = angle+i*Math.PI/6;
            const x = anchor.x+Math.cos(a)*anchor.distance;
            const z = anchor.z+Math.sin(a)*anchor.distance;
            if (PresentClearSpot(x,z,chunkX,chunkZ,chunk))
                return {key,x,z,y:terrainHeight(x,z),type,phase};
        }
    }
    // A treeless chunk can still have a treasure in a quiet clearing.
    for (let i=0;i<12;i++) {
        const x=chunkX*800-290+random()*580;
        const z=chunkZ*800-290+random()*580;
        if (PresentClearSpot(x,z,chunkX,chunkZ,chunk))
            return {key,x,z,y:terrainHeight(x,z),type,phase};
    }
    return null;
}

function RestorePresentCollection(keys = []) {
    collectedPresents.clear();
    for (const key of keys) collectedPresents.add(key);
    presentCelebrations.length = 0;
}

// One set of shared meshes/textures for the entire streamed landscape.
function BuildPresentModels() {
    const box = OtterBox;
    const red = makeColourTexture(232,44,66);
    const purple = makeColourTexture(145,64,220);
    const gold = makeColourTexture(255,189,37);
    const ribbon = makeColourTexture(255,225,126);
    const ivory = makeColourTexture(255,249,204);
    const darkGold = makeColourTexture(161,91,25);
    return {
        colours:{red,purple,gold},
        ribbon:{red:ribbon,purple:ivory,gold:darkGold},
        body:box(-9,0,-9,9,15,9),
        lid:box(-10,14,-10,10,18,10),
        ribbons:[
            box(-1.8,-0.05,-10.08,1.8,18.08,10.08),
            box(-10.08,-0.05,-1.8,10.08,18.08,1.8)
        ],
        knot:box(-2.5,18,-2.5,2.5,21,2.5),
        bow: [
            OtterBeam([-1,20,0],[-6,23,0],1.5),
            OtterBeam([-6,23,0],[-6,19,0.1],1.5),
            OtterBeam([-6,19,0.1],[-1,20,0],1.5),
            OtterBeam([1,20,0],[6,23,0],1.5),
            OtterBeam([6,23,0],[6,19,0.1],1.5),
            OtterBeam([6,19,0.1],[1,20,0],1.5)
        ],
        star:[
            box(-0.65,-3.3,-0.65,0.65,3.3,0.65),
            box(-3.3,-0.65,-0.65,3.3,0.65,0.65),
            box(-0.65,-0.65,-3.3,0.65,0.65,3.3)
        ],
        sparkle:ivory,
        gold
    };
}

function PresentKarma(type) {
    return type === 'gold' ? PRESENTS.goldKarma :
        type === 'purple' ? PRESENTS.purpleKarma : PRESENTS.redKarma;
}

function PlayPresentChime(type) {
    // Short original synthesized reward sound on the existing audio context.
    if (!otterAudio || otterAudio.state !== 'running') return;
    try {
        const now = otterAudio.currentTime;
        const notes = type === 'gold' ? [523.25,659.25,783.99,1046.50] :
            [659.25,783.99,1046.50];
        notes.forEach((frequency,i) => {
            const oscillator = otterAudio.createOscillator();
            const gain = otterAudio.createGain();
            const start = now+i*0.095;
            oscillator.type = 'sine';
            oscillator.frequency.value = frequency;
            gain.gain.setValueAtTime(0.0001,start);
            gain.gain.exponentialRampToValueAtTime(
                Math.max(0.0001,PRESENTS.chimeVolume),start+0.018);
            gain.gain.exponentialRampToValueAtTime(0.0001,start+0.35);
            oscillator.connect(gain);
            gain.connect(otterAudio.destination);
            oscillator.start(start);
            oscillator.stop(start+0.36);
            oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        });
    } catch (error) {
        // Sound must never prevent a reward or interrupt gameplay.
        console.warn('Otter present chime unavailable:',error);
    }
}

function CollectPresent(present) {
    if (collectedPresents.has(present.key)) return;
    collectedPresents.add(present.key);
    const award = PresentKarma(present.type);
    karma += award;
    UpdateStats();
    const headline = present.type === 'gold' ? 'GOLDEN TREASURE!' : 'TREASURE FOUND!';
    const el = CreateComicBurst('karmaReward presentReward',headline,'+'+award+' KARMA');
    el.setAttribute('role','status');
    AddComicMessage(el, {
        point:[present.x,present.y+32,present.z],
        duration:PRESENTS.messageDuration
    });
    // Bounded visual effects; all particles share geometry.
    if (presentCelebrations.length >= 4) presentCelebrations.shift();
    presentCelebrations.push({x:present.x,y:present.y+16,z:present.z,age:0,phase:present.phase});
    PlayPresentChime(present.type);
}

function UpdatePresents(dt) {
    for (const burst of presentCelebrations) burst.age += dt;
    for (let i=presentCelebrations.length-1;i>=0;i--)
        if (presentCelebrations[i].age >= PRESENTS.celebrationDuration)
            presentCelebrations.splice(i,1);

    if (!adventureStarted || gameOver || discord >= DISCORD_RULES.maximum) return;
    const x=-x_location, z=-z_location;
    for (const chunk of terrainChunks.values()) {
        const p=chunk.present;
        if (p && !collectedPresents.has(p.key) &&
            Math.hypot(x-p.x,z-p.z) <= PRESENTS.pickupRadius)
            CollectPresent(p);
    }
}

function DrawPresentStar(x,y,z,angle,tex) {
    movePushMatrix();
    moveTranslate([x,y,z]);
    moveRotate(angle,[0,1,0]);
    moveRotate(35+angle,[0,0,1]);
    for (const mesh of presentModels.star) DrawMesh(mesh,tex);
    movePopMatrix();
}

function DrawPresents() {
    if (gameOver) return;
    const now=performance.now()/1000;
    const px=-x_location,pz=-z_location;
    for (const chunk of terrainChunks.values()) {
        const p=chunk.present;
        if (!p || collectedPresents.has(p.key) ||
            Math.hypot(px-p.x,pz-p.z) > PRESENTS.drawDistance) continue;
        if (!presentModels) presentModels=BuildPresentModels();
        const m=presentModels;
        const bob=3+PRESENTS.bobHeight*Math.sin(now*2.2+p.phase);
        movePushMatrix();
        moveTranslate([p.x,p.y+bob,p.z]);
        moveRotate(p.phase*180/Math.PI,[0,1,0]);
        DrawMesh(m.body,m.colours[p.type]);
        DrawMesh(m.lid,m.colours[p.type]);
        for (const part of m.ribbons) DrawMesh(part,m.ribbon[p.type]);
        DrawMesh(m.knot,m.ribbon[p.type]);
        for (const part of m.bow) DrawMesh(part,m.ribbon[p.type]);
        movePopMatrix();
        // A gentle twinkle above the bow, more noticeable than the box alone.
        for(let i=0;i<2;i++){
            const a=now*1.8+p.phase+i*Math.PI;
            DrawPresentStar(p.x+Math.cos(a)*12,p.y+bob+29+i*5+3*Math.sin(a*2),
                p.z+Math.sin(a)*12,now*100+i*45,m.sparkle);
        }
    }
    for (const b of presentCelebrations) {
        if (!presentModels) presentModels=BuildPresentModels();
        const t=b.age;
        for(let i=0;i<PRESENTS.celebrationStars;i++){
            // Stagger the trails so the burst gradually clears rather than
            // every last star vanishing on the exact same frame.
            if(t > PRESENTS.celebrationDuration*(0.72+0.28*(i%5)/4)) continue;
            const a=b.phase+i*2.399963;
            const speed=22+(i%5)*8;
            const r=8+speed*t;
            const y=b.y+24+(40+(i%4)*10)*t-24*t*t;
            DrawPresentStar(b.x+Math.cos(a)*r,y,b.z+Math.sin(a)*r,
                i*29+t*220,i%3===0?presentModels.sparkle:presentModels.gold);
        }
    }
}
