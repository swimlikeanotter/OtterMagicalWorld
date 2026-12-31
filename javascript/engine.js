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

let canvas;
let gl;
let movementMatrix = [];
let matrixStack = [];
let shaderProgram;
let vertexPositionAttribute;
let textureCoordAttribute;
let vertexNormalAttribute;
let terrainChunks = new Map();
let cottageTextures;
let rockTexture;
let treeTrunkTexture;
let treeCrownTexture;
let fps = 0;
let frames = 0;
let currentChunkX = null;
let currentChunkZ = null;
let x_location = 0;
let z_location = -500;
let y_location = -100;
let y_camera_angle = 21;
let camera_angle = 150;
let player_speed = 1.0;
let player_rotation_speed = 0;
let movement_direction = 0;
let acceleration = 0;
let rotate_direction = 0;
let terrainTexture;
let personTextures;
let personCloakPalettes;
let lastPeopleUpdate = performance.now();
let gameplayUpdates = 0;
let otterSleeveMesh = null;
let otterGripPoints = null;
let otterViewMeshes = null;
let otterViewTextures = null;
let adventureStarted = false;
let karma = 0;
let discord = 0;

let visualDiscord = 0;
let discordUniform = null;
let swordGlowUniform = null;
let castleLightUniform = null;

const DISCORD_VISUALS = {
    transitionSpeed: 0.8,
    harmonySky: [0.76, 0.87, 0.97],
    discordSky: [0.28, 0.30, 0.38]
};

const IMP_IMPACT = {
    cameraJolt: 3.0,
    cameraJoltDuration: 0.22
};

let cameraJoltTimer = 0;

const DISCORD_RULES = {
    maximum: 100,
    gainPerImp: 0.1,
    collisionPenalty: 0.75,
    donkReduction: 1,
    liberationReduction: 10,
    monkRecoveryRate: 5,
    monkRecoveryDistance: 120,
    minimumDonkPower: 0.75
};

const DISCORD_WARNING = {
    threshold: 50,
    resetThreshold: 40,
    duration: 6
};

let discordWarningShown = false;
let discordWarningTimer = 0;

// Fixed story landmark; distances are in existing world units.
const DARK_CASTLE = { x: 1600, z: 3200, radius: 650,
    plateau: 180, height: 330, arrivalDistance: 180 };

const QUEST_UI = {
    rewardDuration: 3,
    hitMessageDuration: 0.9,
    areaMessageDuration: 4,
    maxRewards: 8,
    shockwaveDuration: 0.7,
    maxShockwaves: 6,
    shockwaveThreshold: 0.1
};

let castleParts = [];
let castleWalls = [];
let nearestMonk = null;
let rewardMessages = [];
let areaMessage = null;
let shockwaves = [];

let gameOver = false;
let gameOverElapsed = 0;
let urgentDiscordShown = false;

function DarkMountainWeight(x, z) {
    const distance = Math.hypot(x - DARK_CASTLE.x, z - DARK_CASTLE.z);
    const t = Math.max(0, Math.min(1,
        (DARK_CASTLE.radius - distance) / (DARK_CASTLE.radius - DARK_CASTLE.plateau)));
    return t * t * (3 - 2 * t);
}

function InitDarkCastle() {
    const stone = makeColourTexture(224, 49, 58);
    const trim = makeColourTexture(246, 181, 87);
    const window = makeColourTexture(255, 232, 157);
    const ivory = makeColourTexture(252, 226, 180);
    const jade = makeColourTexture(75, 203, 155);
    function part(x0,y0,z0,x1,y1,z1,texture,solid=false) {
        castleParts.push([OtterBox(x0,y0,z0,x1,y1,z1),texture]);
        if (solid) castleWalls.push([x0,z0,x1,z1]);
    }
    // Open entrance on the south-facing side (towards the starting area).
    part(-105,0,-105,-22,55,-94,stone,true);
    part(22,0,-105,105,55,-94,stone,true);
    part(-105,0,94,105,55,105,stone,true);
    part(-105,0,-94,-94,55,94,stone,true);
    part(94,0,-94,105,55,94,stone,true);
    part(-22,43,-105,22,62,-94,trim);
    for (const x of [-92,92]) for (const z of [-92,92]) {
        part(x-19,0,z-19,x+19,105,z+19,stone,true);
        part(x-22,105,z-22,x+22,113,z+22,trim);
        for (const dx of [-17,11]) for (const dz of [-17,11])
            part(x+dx,113,z+dz,x+dx+6,124,z+dz+6,trim);
        part(x-5,72,z-19.2,x+5,91,z-18.9,window);
    }
    // Central keep and crenellations; courtyard is accessible.
    part(-38,0,15,38,137,78,stone,true);
    part(-42,137,11,42,145,82,trim);
    for (let x=-38;x<=34;x+=18) {
        part(x,145,11,x+8,156,19,trim);
        part(x,145,74,x+8,156,82,trim);
    }
    for (const x of [-23,0,23]) part(x-4,82,14.8,x+4,102,15.1,window);
    // A welcoming Harmony shrine replaces the old wizard's dais.
    part(-17,0,-40,17,4,-6,ivory);
    part(-12,4,-35,12,9,-11,trim);
    part(-8,9,-31,8,28,-15,ivory);
    part(-12,27,-35,12,31,-11,trim);
    part(-7,31,-30,7,46,-16,jade);
    part(-10,35,-33,10,42,-13,jade);
    part(-4,46,-27,4,52,-19,window);
    // Gold entry pillars highlight the open gate.
    for (const x of [-24,24]) {
        part(x-2,0,-106.5,x+2,43,-103,ivory);
    }
}

function DrawDarkCastle() {
    if (Math.hypot(-x_location-DARK_CASTLE.x, -z_location-DARK_CASTLE.z) > 2000) return;
    movePushMatrix();
    moveTranslate([DARK_CASTLE.x, DARK_CASTLE.height, DARK_CASTLE.z]);
    // A gentle material-specific fill light keeps the red masonry visible
    // even on the shaded side and as Discord darkens the countryside.
    gl.uniform1f(castleLightUniform,1.0);
    for (const [mesh,texture] of castleParts) DrawMesh(mesh,texture);
    gl.uniform1f(castleLightUniform,0.0);
    movePopMatrix();
}

function CastleBlocked(x,z) {
    x -= DARK_CASTLE.x; z -= DARK_CASTLE.z;
    return castleWalls.some(([x0,z0,x1,z1]) =>
        x >= x0-3 && x <= x1+3 && z >= z0-3 && z <= z1+3);
}

// Project a world point with the same camera matrices as WebGL.
// Called with the same restored world-view matrix as the scene.
function ProjectQuestPoint(x,y,z) {
    const v = [x,y,z,1];
    const eye = movementMatrix.map(row => row.reduce((sum,n,i)=>sum+n*v[i],0));
    const depth = -eye[2];
    if (depth <= 0.1 || depth >= 2000) return null;
    const f = 1 / Math.tan(45 * Math.PI / 360);
    const nx = eye[0] * f / (depth * canvas.width / canvas.height);
    const ny = eye[1] * f / depth;
    if (Math.abs(nx)>1 || Math.abs(ny)>1) return null;
    // When fitted, labels live inside the same transformed body as the
    // canvas. Use their shared logical coordinates, not zoomed client pixels.
    if (screenFitActive)
        return [(nx+1)*canvas.clientWidth/2, (1-ny)*canvas.clientHeight/2];
    const r = canvas.getBoundingClientRect();
    return [r.left+(nx+1)*r.width/2, r.top+(1-ny)*r.height/2];
}

function PositionQuestLabel(el,point,offset=0) {
    el.hidden = !point;
    if (!point) return;
    const width = screenFitActive ? canvas.clientWidth : window.innerWidth;
    const half = Math.min(el.offsetWidth/2, width/2);
    el.style.left = Math.max(half, Math.min(width-half,point[0]))+'px';
    el.style.top = Math.max(el.offsetHeight+8,point[1]-offset)+'px';
}

// Original retro comic-book bursts, built from text and CSS.
function CreateComicBurst(kind, headline, detail = '') {
    const el = document.createElement('div');
    el.className = 'comicMessage ' + kind;

    const burst = document.createElement('div');
    burst.className = 'comicBurst';

    const title = document.createElement('div');
    title.className = 'comicHeadline';
    title.textContent = headline;
    burst.appendChild(title);

    if (detail) {
        const line = document.createElement('div');
        line.className = 'comicDetail';
        line.textContent = detail;
        burst.appendChild(line);
    }

    el.appendChild(burst);
    document.body.appendChild(el);
    return el;
}

function AddComicMessage(el, data) {
    if (rewardMessages.length >= QUEST_UI.maxRewards)
        rewardMessages.shift().el.remove();
    // Keep it invisible until the first world-space projection.
    el.hidden = true;
    rewardMessages.push({el, start:performance.now(), ...data});
}

function ShowImpHit(point, power) {
    const word = power >= 2.5 ? 'KAPOW!' :
                 power >= 1.3 ? 'WHAM!' : 'DONK!';
    const el = CreateComicBurst('comicHit', word);
    AddComicMessage(el, {
        point: [...point],
        duration: QUEST_UI.hitMessageDuration
    });
}

function ShowCarrotKnockdown() {
    const px=-x_location, pz=-z_location;
    const el=CreateComicBurst('comicHit','WHUMP!');
    AddComicMessage(el,{
        point:[px,terrainHeight(px,pz)+32,pz],
        duration:QUEST_UI.hitMessageDuration
    });
}

function ShowUnmuddled(imp, award) {
    const el = CreateComicBurst('karmaReward', 'UNMUDDLED!',
        '+' + award + ' KARMA');
    AddComicMessage(el, {imp, duration: QUEST_UI.rewardDuration});
}

function ShowAreaUnmuddled() {
    if (areaMessage) areaMessage.el.remove();
    const el = CreateComicBurst('comicArea',
        'This part of the world has been unmuddled!');
    el.setAttribute('role', 'status');
    areaMessage = {el, start:performance.now()};
}

function ShowShockwave(x, y, z, power) {

    if (power < QUEST_UI.shockwaveThreshold) return;

    if (shockwaves.length >= QUEST_UI.maxShockwaves) {
        shockwaves.shift().el.remove();
    }

    const el = document.createElement('div');
    el.className = 'impShockwave';
    el.style.visibility = 'hidden';

    const strength = Math.max(0, Math.min(1, power / 4));
    el.style.setProperty('--burst-size', (260 + 100 * strength) + 'px');
    el.style.setProperty('--burst-time', QUEST_UI.shockwaveDuration + 's');

    for (const name of ['flash', 'ring', 'echo']) {
        const part = document.createElement('span');
        part.className = 'shockwave-' + name;
        el.appendChild(part);
    }

    // Golden rays fly outwards from the actual point of contact.
    for (let i = 0; i < 16; i++) {
        const spark = document.createElement('span');
        spark.className = 'shockwave-spark';
        spark.style.setProperty('--angle', (i * 22.5) + 'deg');
        spark.style.setProperty('--travel', (100 + 75 * strength + (i % 3) * 14) + 'px');
        el.appendChild(spark);
    }
    document.body.appendChild(el);

    shockwaves.push({
        el,
        x, y, z,
        power,
        start: performance.now()
    });
}

function MonkDirection() {
    const dx = DARK_CASTLE.x + x_location;
    const dz = DARK_CASTLE.z + z_location;
    if (Math.hypot(dx,dz)<800) return 'The Castle of Harmony is close now, brave Carrot.';
    const yaw = camera_angle*Math.PI/180;
    const relative = Math.atan2(dx*Math.cos(yaw)+dz*Math.sin(yaw),
                                dx*Math.sin(yaw)-dz*Math.cos(yaw));
    // The camera's right direction is (cos(yaw), sin(yaw)).
    if (Math.abs(relative)<Math.PI/5) return 'You are facing the right direction.';
    if (Math.abs(relative)>Math.PI*0.8) return 'Harmony Hill lies behind you.';
    return relative>0 ? 'Look to your right for Harmony Hill.' :
                        'Look to your left for Harmony Hill.';
}

function UpdateQuestLabels() {
    const bubble = document.getElementById('monkSpeech');
    if (nearestMonk && adventureStarted) {
        const p = nearestMonk;
        const hint = MonkDirection();
        const text = 'Brave Carrot, your good deeds earn Karma. At the red Castle of Harmony, exchange '+HARMONY.levelUpCost.toLocaleString('en-GB')+' Karma to reach the next Harmony level. '+hint;
        if (bubble.textContent !== text) bubble.textContent = text;
        PositionQuestLabel(bubble,ProjectQuestPoint(p.x,terrainHeight(p.x,p.z)+35,p.z));
    } else bubble.hidden = true;
    const now = performance.now();
    rewardMessages = rewardMessages.filter(r=> {
        const age = (now-r.start)/1000;
        if (age >= r.duration || gameOver) { r.el.remove(); return false; }

        const p = r.imp;
        const point = p
            ? ProjectQuestPoint(p.x,terrainHeight(p.x,p.z)+p.bob+40*p.scale,p.z)
            : ProjectQuestPoint(...r.point);
        PositionQuestLabel(r.el,point,p ? age*12 : 12+age*24);
        r.el.style.opacity = Math.min(1,(r.duration-age)/(p ? .7 : .28));
        return true;
    });

    if (areaMessage) {
        const age = (now-areaMessage.start)/1000;
        if (age >= QUEST_UI.areaMessageDuration || gameOver) {
            areaMessage.el.remove();
            areaMessage = null;
        } else {
            areaMessage.el.style.opacity = Math.min(
                1,(QUEST_UI.areaMessageDuration-age)/.65);
        }
    }

    shockwaves = shockwaves.filter(s => {
        const age = (now - s.start) / 1000;

        if (age >= QUEST_UI.shockwaveDuration || gameOver) {
            s.el.remove();
            return false;
        }

        const point = ProjectQuestPoint(s.x, s.y, s.z);
        s.el.style.visibility = point ? 'visible' : 'hidden';
        if (!point) return true;

        // Reproject every frame so the burst stays at the impact point.
        s.el.style.left = point[0] + 'px';
        s.el.style.top = point[1] + 'px';

        return true;
    });
}

function BeginGameOver() {
    if (gameOver) return;
    gameOver = true;
    adventureStarted = false;
    EndOtterSave();
    gameOverElapsed = 0;
    movement_direction = rotate_direction = acceleration = 0;
    touchMove.x = touchMove.y = 0;
    nearestMonk = null;
    otterStance = false;
    otterChargeInput = null;
    StopOtterCharge();
    FinishMuddlerEvent(false,true);
    document.getElementById('discordWarning').classList.remove('visible');
    document.getElementById('questNotice').classList.remove('visible');
    document.getElementById('finalKarma').textContent = karma;
    PlayDiscordEnd();
    UpdateStats();
}

function UpdateGameOver(dt) {
    gameOverElapsed += dt;
    UpdateOtterSword(dt);
    if (gameOverElapsed >= 0.8) document.getElementById('gameOverOverlay').classList.add('visible');
    if (gameOverElapsed >= 2.5) document.getElementById('gameOverOverlay').classList.add('finished');
}


// Mobile analogue input, independent of keyboard input.
const touchMove = { x: 0, y: 0 };

function InitTouchControls() {
    const resetters = [];

    function bindStick(id, input) {
        const pad = document.getElementById(id);
        const knob = pad.querySelector('.touch-knob');
        let pointer = null;

        function reset() {
            const oldPointer = pointer;
            pointer = null;
            input.x = input.y = 0;
            knob.style.transform = 'translate(-50%, -50%)';
            if (oldPointer !== null && pad.hasPointerCapture(oldPointer)) {
                pad.releasePointerCapture(oldPointer);
            }
        }

        function update(e) {
            const rect = pad.getBoundingClientRect();
            const radius = rect.width * 0.32;
            const dx = (e.clientX - rect.left - rect.width / 2) / radius;
            const dy = (e.clientY - rect.top - rect.height / 2) / radius;
            const length = Math.hypot(dx, dy);
            const divisor = Math.max(1, length);
            const x = dx / divisor;
            const y = dy / divisor;
            // Pointer coordinates are visual CSS pixels; the knob's
            // transform is in the unscaled joystick's local pixels.
            const localRadius = screenFitActive ? radius * GetScreenViewport().scale : radius;
            knob.style.transform = `translate(-50%, -50%) translate(${x * localRadius}px, ${y * localRadius}px)`;

            // Small dead zone, with a continuous transition outside it.
            const magnitude = Math.min(1, length);
            const strength = Math.max(0, (magnitude - 0.12) / 0.88);
            input.x = length ? dx / length * strength : 0;
            input.y = length ? dy / length * strength : 0;
        }

        pad.addEventListener('pointerdown', e => {
            if (pointer !== null) return;
            e.preventDefault();
            pointer = e.pointerId;
            pad.setPointerCapture(pointer);
            update(e);
        });
        pad.addEventListener('pointermove', e => {
            if (e.pointerId === pointer) update(e);
        });
        for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            pad.addEventListener(event, e => {
                if (e.pointerId === pointer) reset();
            });
        }
        resetters.push(reset);
    }

    bindStick('touchMove', touchMove);
    //bindStick('touchLook', touchLook);

    function resetControls() {
        for (const reset of resetters) reset();
    }
    window.addEventListener('blur', resetControls);
    window.addEventListener('orientationchange', resetControls);
    window.addEventListener('otter-screen-fit', resetControls);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) resetControls();
    });
}

function InitTouchProtection() {

    // Intercept Safari's native zoom gestures.

    function preventZoom(e) {

        if (adventureStarted && e.cancelable) {
            e.preventDefault();
        }
    }

    for (const event of [
        'gesturestart',
        'gesturechange',
        'gestureend'
    ]) {

        document.addEventListener(
            event,
            preventZoom,
            { passive: false }
        );
    }

    // Prevent default multi-touch browser gestures.

    document.addEventListener('touchmove', e => {

        if (
            adventureStarted &&
            e.touches.length > 1 &&
            e.cancelable
        ) {
            e.preventDefault();
        }

    }, { passive: false });
}

// iOS can zoom its visual viewport independently of the layout viewport.
// JavaScript cannot set visualViewport.scale. FIT SCREEN instead compensates
// for that scale and pan on the entire game, without restarting WebGL.
let screenFitActive = false;
let screenFitOriginal = null;
let screenFitButton = null;
let screenFitQueued = false;
const SCREEN_FIT_PROPERTIES = [
    'position','left','top','width','height','transform','transformOrigin'
];

function GetScreenViewport() {
    const v = window.visualViewport;
    if (v && Number.isFinite(v.scale) && v.scale>0 &&
        Number.isFinite(v.width) && v.width>0 &&
        Number.isFinite(v.height) && v.height>0) {
        return {scale:v.scale,width:v.width,height:v.height,
            x:Number.isFinite(v.offsetLeft)?v.offsetLeft:0,
            y:Number.isFinite(v.offsetTop)?v.offsetTop:0};
    }
    return {scale:1,width:window.innerWidth,height:window.innerHeight,x:0,y:0};
}

function RestoreScreenLayout() {
    if (!screenFitActive) return;
    for (const property of SCREEN_FIT_PROPERTIES)
        document.body.style[property] = screenFitOriginal[property];
    screenFitOriginal = null;
    screenFitActive = false;
}

function ScreenCanvasDimensions() {
    return {
        width:Math.max(1,Math.round(screenFitActive ? canvas.clientWidth : window.innerWidth)),
        height:Math.max(1,Math.round(screenFitActive ? canvas.clientHeight : window.innerHeight))
    };
}

function UpdateScreenFit() {
    if (!screenFitButton) return;
    const v = GetScreenViewport();
    const zoomed = Math.abs(v.scale-1)>0.01;
    const wasFitted = screenFitActive;

    if (screenFitActive && !zoomed) RestoreScreenLayout();

    if (screenFitActive) {
        // The browser still zooms the page by v.scale, so undo that
        // magnification in the game and follow the visible viewport.
        const style = document.body.style;
        style.position = 'fixed';
        style.left = '0px';
        style.top = '0px';
        style.width = (v.width*v.scale)+'px';
        style.height = (v.height*v.scale)+'px';
        style.transformOrigin = '0 0';
        style.transform = `translate(${v.x}px, ${v.y}px) scale(${1/v.scale})`;
    }

    // The emergency control is positioned in the *visible* part of the
    // zoomed page, even when the player has panned far from its centre.
    // Once fitted it disappears; it reappears if zoom escapes again.
    screenFitButton.hidden = !zoomed || screenFitActive;
    if (!screenFitButton.hidden) {
        screenFitButton.style.left = (v.x+v.width/2)+'px';
        screenFitButton.style.top = (v.y+v.height/2)+'px';
        screenFitButton.style.transform = `translate(-50%, -50%) scale(${1/v.scale})`;
    }

    if (gl && canvas && (screenFitActive || wasFitted)) {
        const size = ScreenCanvasDimensions();
        if (canvas.width!==size.width || canvas.height!==size.height)
            ResizeCanvas();
    }
}

function FitGameScreen() {
    const v = GetScreenViewport();
    if (Math.abs(v.scale-1)>0.01) {
        if (!screenFitActive) {
            screenFitOriginal={};
            for (const property of SCREEN_FIT_PROPERTIES)
                screenFitOriginal[property]=document.body.style[property];
            screenFitActive=true;
        }
    } else RestoreScreenLayout();

    // Release stuck touch pointers/charges, not game progress. The normal
    // render loop, music, Karma, Discord and encounters keep running.
    window.dispatchEvent(new Event('otter-screen-fit'));
    UpdateScreenFit();
    if (gl && canvas) ResizeCanvas();
}

function InitScreenFit() {
    if (screenFitButton) return;
    const button = document.createElement('button');
    button.id = 'screenFit';
    button.type = 'button';
    button.textContent = 'FIT SCREEN';
    button.setAttribute('aria-label','Fit the game to the visible screen without restarting');
    button.hidden = true;
    Object.assign(button.style,{
        position:'fixed',zIndex:'4000',minHeight:'48px',
        padding:'12px 20px',border:'2px solid #fff1bd',borderRadius:'10px',
        background:'#284f36',color:'#fff4d1',font:'800 16px system-ui, sans-serif',
        boxShadow:'0 3px 14px #0008',whiteSpace:'nowrap',
        transformOrigin:'center center',touchAction:'manipulation',
        userSelect:'none',webkitUserSelect:'none',cursor:'pointer'
    });
    button.addEventListener('click',()=>{FitGameScreen();button.blur();});
    document.body.appendChild(button);
    screenFitButton = button;
    const queue = ()=>{
        if (screenFitQueued) return;
        screenFitQueued=true;
        requestAnimationFrame(()=>{screenFitQueued=false;UpdateScreenFit();});
    };
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize',queue);
        window.visualViewport.addEventListener('scroll',queue);
    }
    window.addEventListener('resize',queue);
    window.addEventListener('orientationchange',queue);
    UpdateScreenFit();
}

function InitTouchCamera() {

    let pointer = null;
    let lastX = 0;
    let lastY = 0;

    const lookSensitivity = 0.25;

    canvas.style.touchAction = 'none';

    canvas.addEventListener('pointerdown', e => {

        if (!adventureStarted) return;
        if (e.pointerType !== 'touch') return;
        if (pointer !== null) return;

        e.preventDefault();

        pointer = e.pointerId;
        lastX = e.clientX;
        lastY = e.clientY;

        canvas.setPointerCapture(pointer);
    });

    canvas.addEventListener('pointermove', e => {

        if (!adventureStarted || e.pointerId !== pointer) return;

        e.preventDefault();

        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;

        lastX = e.clientX;
        lastY = e.clientY;

        // Undo the CSS compensation for the same finger sensitivity.
        const fitScale=screenFitActive ? GetScreenViewport().scale : 1;
        camera_angle += dx * lookSensitivity * fitScale;

        camera_angle =
            (camera_angle % 360 + 360) % 360;

        y_camera_angle = Math.max(CARROT.cameraMinPitch, Math.min(CARROT.cameraMaxPitch,
            y_camera_angle + dy * lookSensitivity * fitScale
        ));
    });

    function reset() {

        const oldPointer = pointer;
        pointer = null;

        if (oldPointer !== null &&
            canvas.hasPointerCapture(oldPointer)) {

            canvas.releasePointerCapture(oldPointer);
        }
    }

    for (const event of [
        'pointerup',
        'pointercancel',
        'lostpointercapture'
    ]) {
        canvas.addEventListener(event, e => {
            if (e.pointerId === pointer) reset();
        });
    }

    window.addEventListener('blur', reset);
    window.addEventListener('orientationchange', reset);
    window.addEventListener('otter-screen-fit', reset);

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) reset();
    });
}

function ControlTouchMovement(dt, movementScale = 1) {

    const forward = -touchMove.y;
    const sideways = touchMove.x;

    if (forward === 0 && sideways === 0) return;

    const angle = camera_angle * Math.PI / 180;

    const distance = (player_speed + acceleration) * 240 * dt * movementScale;

    x_location -= (
        Math.sin(angle) * forward +
        Math.cos(angle) * sideways
    ) * distance;

    z_location += (
        Math.cos(angle) * forward -
        Math.sin(angle) * sideways
    ) * distance;
}

window.addEventListener("keydown", checkKeyPressed, false);
window.addEventListener("keyup", checkKeyUnPressed, false);

function CreateChunkCottages(chunkX, chunkZ) {

    const cottages = [];

    // Each chunk gets repeatable randomness.
    let seed = (
        Math.imul(chunkX, 9147823) ^
        Math.imul(chunkZ, 7297193) ^
        87654
    ) >>> 0;

    function random() {
        seed = (
            Math.imul(1664525, seed) + 1013904223
        ) >>> 0;
        return seed / 4294967296;
    }

    // Most chunks have no houses.
    if (random() > 0.12) {
        return cottages;
    }

    // Usually one cottage, occasionally two.
    const count = random() < 0.20 ? 2 : 1;

    for (let i = 0; i < count; i++) {

        const x = chunkX * 800 - 300 + random() * 600;
        const z = chunkZ * 800 - 300 + random() * 600;

        if (Math.hypot(x-DARK_CASTLE.x,z-DARK_CASTLE.z)<DARK_CASTLE.plateau+30) continue;
        const house = generateCottage(x, z);

        cottages.push({
            x, z,
            walls: makeTreeBuffers(house.walls),
            roof: makeTreeBuffers(house.roof),
            door: makeTreeBuffers(house.door),
            windows: makeTreeBuffers(house.windows)
        });
    }

    return cottages;
}


function CreateChunkTrees(chunkX, chunkZ) {

    const chunkTrees = [];

    // A unique, repeatable seed for each chunk.
    let seed = (
        Math.imul(chunkX, 83492791) ^
        Math.imul(chunkZ, 29765797) ^
        54321
    ) >>> 0;

    function random() {
        seed = (
            Math.imul(1664525, seed) + 1013904223
        ) >>> 0;

        return seed / 4294967296;
    }

    // Try twelve possible tree positions per chunk.
    for (let i = 0; i < 12; i++) {

        const x = chunkX * 800 - 350 + random() * 700;
        const z = chunkZ * 800 - 350 + random() * 700;

        // Use the same regional signal as our hills.
        const region = regionalNoise(x, z, 3800);

        let t = (region - 0.28) / 0.44;
        t = Math.max(0, Math.min(1, t));

        // Smooth transition from plains to highlands.
        const hilliness = t * t * (3 - 2 * t);

        // Maximum tree density in rolling countryside.
        const rolling = 4 * hilliness * (1 - hilliness);

        const treeChance = 0.25 + 0.55 * rolling;

        // Not every candidate becomes a tree.
        if (random() > treeChance) {
            continue;
        }

        if (Math.hypot(x-DARK_CASTLE.x,z-DARK_CASTLE.z)<DARK_CASTLE.plateau+30) continue;
        const tree = generateTree(x, z);

        chunkTrees.push({
            x, z,
            trunk: makeTreeBuffers(tree.trunk),
            crown: makeTreeBuffers(tree.crown)
        });
    }

    return chunkTrees;
}

function UpdateTerrainChunks() {

    const required = new Set();

    // Keep our 5 x 5 landscape.
    for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {

            const x = currentChunkX + dx;
            const z = currentChunkZ + dz;
            const key = x + "," + z;

            required.add(key);

            // Generate a missing chunk and its scenery.
            if (!terrainChunks.has(key)) {
                terrainChunks.set(
                    key,
                    CreateTerrainChunk(x, z)
                );
            }
        }
    }

    // Remove chunks that are no longer needed.
    for (const [key, chunk] of terrainChunks) {

        if (!required.has(key)) {

            // Terrain.
            gl.deleteBuffer(chunk.vertices);
            gl.deleteBuffer(chunk.indices);
            gl.deleteBuffer(chunk.texture);
            gl.deleteBuffer(chunk.normals);

            // Rocks.
            for (const rock of chunk.rocks) {
                gl.deleteBuffer(rock.vertices);
                gl.deleteBuffer(rock.indices);
                gl.deleteBuffer(rock.texture);
                gl.deleteBuffer(rock.normals);
            }

            // Trees.
            for (const tree of chunk.trees) {
                for (const part of [tree.trunk, tree.crown]) {
                    gl.deleteBuffer(part.vertices);
                    gl.deleteBuffer(part.indices);
                    gl.deleteBuffer(part.texture);
                    gl.deleteBuffer(part.normals);
                }
            }

            // Cottages.
            for (const house of chunk.cottages) {
                for (const part of [
                    house.walls,
                    house.roof,
                    house.door,
                    house.windows
                ]) {
                    gl.deleteBuffer(part.vertices);
                    gl.deleteBuffer(part.indices);
                    gl.deleteBuffer(part.texture);
                    gl.deleteBuffer(part.normals);
                }
            }

            // Delete inhabitants belonging to this chunk.
            for (const person of chunk.people) {
                for (const mesh of Object.values(person)) {
                    gl.deleteBuffer(mesh.vertices);
                    gl.deleteBuffer(mesh.indices);
                    gl.deleteBuffer(mesh.texture);
                    gl.deleteBuffer(mesh.normals);
                }
            }

            // Delete inhabitants belonging to this chunk.
            for (const person of chunk.people) {

                for (const mesh of Object.values(person.meshes)) {

                    gl.deleteBuffer(mesh.vertices);
                    gl.deleteBuffer(mesh.indices);
                    gl.deleteBuffer(mesh.texture);
                    gl.deleteBuffer(mesh.normals);
                }
            }

            // Remove the chunk after all its buffers.
            terrainChunks.delete(key);
        }
    }

    console.log("Active terrain chunks:", terrainChunks.size);
}

function CreateChunkRocks(chunkX, chunkZ) {

    const chunkRocks = [];

    // Give every chunk its own repeatable random sequence.
    let seed = (
        Math.imul(chunkX, 73856093) ^
        Math.imul(chunkZ, 19349663) ^
        12345
    ) >>> 0;

    function random() {
        seed = (
            Math.imul(1664525, seed) + 1013904223
        ) >>> 0;

        return seed / 4294967296;
    }

    // Fifteen rocks in this chunk.
    for (let i = 0; i < 6; i++) {

        const x = chunkX * 800 - 400 + random() * 800;
        const z = chunkZ * 800 - 400 + random() * 800;

        if (Math.hypot(x-DARK_CASTLE.x,z-DARK_CASTLE.z)<DARK_CASTLE.plateau+30) continue;
        const scale = 0.65 + random() * 1.25;
        const rock = generateRock(x, z, scale);   

        chunkRocks.push({
            x, z, scale,
            vertices: generateBuffers(
                rock.vertices, "ARRAY_BUFFER"),

            normals: generateBuffers(
                rock.normals, "ARRAY_BUFFER"),

            texture: generateBuffers(
                rock.textureCoordinates, "ARRAY_BUFFER"),

            indices: generateBuffers(
                rock.indices, "ELEMENT_ARRAY_BUFFER"),

            count: rock.indices.length
        });
    }

    return chunkRocks;
}

function CreateTerrainChunk(chunkX, chunkZ) {

    const terrain = generateTerrain(chunkX, chunkZ);

    const chunk = {
        vertices: generateBuffers(
            terrain.vertices, "ARRAY_BUFFER"),

        indices: generateBuffers(
            terrain.indices, "ELEMENT_ARRAY_BUFFER"),

        texture: generateBuffers(
            terrain.textureCoordinates, "ARRAY_BUFFER"),

        normals: generateBuffers(
            terrain.normals, "ARRAY_BUFFER"),

        count: terrain.indices.length,

        // Every chunk owns its own rocks!
        rocks: CreateChunkRocks(chunkX, chunkZ),
        trees: CreateChunkTrees(chunkX, chunkZ),
        cottages: CreateChunkCottages(chunkX, chunkZ),
        people: CreateChunkPeople(chunkX, chunkZ)
    };
    chunk.present = CreateChunkPresent(chunkX, chunkZ, chunk);
    return chunk;
}

function UpdatePerson(person, dt) {

    // Find the player's position.
    const playerX = -x_location;
    const playerZ = -z_location;

    const playerDX = playerX - person.x;
    const playerDZ = playerZ - person.z;

    const playerDistance = Math.hypot(
        playerDX, playerDZ
    );

    // Have we noticed the player?
    if (playerDistance < DISCORD_RULES.monkRecoveryDistance) {

        // Calculate the direction towards the player.
        const targetAngle =
            Math.atan2(playerDX, playerDZ) * 180 / Math.PI;

        // Find the shortest rotation towards the player.
        const difference =
            ((targetAngle - person.angle + 540) % 360) - 180;

        // Turn gently rather than snapping around.
        person.angle += difference * Math.min(1, dt * 3);

        // Stop walking while the player is nearby.
        return;
    }


    let dx = person.targetX - person.x;
    let dz = person.targetZ - person.z;

    let distance = Math.hypot(dx, dz);

    // Reached our destination: choose somewhere new.
    if (distance < 1) {

        const direction = Math.random() * Math.PI * 2;
        const radius = 30 + Math.random() * 120;

        person.targetX =
            person.homeX + Math.sin(direction) * radius;

        person.targetZ =
            person.homeZ + Math.cos(direction) * radius;

        // Keep the person safely inside their home chunk.
        const minX = person.chunkX * 800 - 370;
        const maxX = person.chunkX * 800 + 370;

        const minZ = person.chunkZ * 800 - 370;
        const maxZ = person.chunkZ * 800 + 370;

        person.targetX = Math.max(
            minX, Math.min(maxX, person.targetX)
        );

        person.targetZ = Math.max(
            minZ, Math.min(maxZ, person.targetZ)
        );

        dx = person.targetX - person.x;
        dz = person.targetZ - person.z;

        distance = Math.hypot(dx, dz);
    }

    if (distance < 0.001) {
        return;
    }

    // Face the direction of travel.
    person.angle =
        Math.atan2(dx, dz) * 180 / Math.PI;

    // Wander towards the destination.
    const step = Math.min(person.speed * dt, distance);

    person.x += dx / distance * step;
    person.z += dz / distance * step;
}

function DrawPerson(person) {

    movePushMatrix();

    const ground = terrainHeight(person.x, person.z);

    // Move the little person into the world.
    moveTranslate([
        person.x,
        ground,
        person.z
    ]);

    // Turn to face the direction of travel.
    moveRotate(person.angle, [0, 1, 0]);

    const palette =
        personCloakPalettes[person.colourIndex];

    for (const [name, mesh] of Object.entries(person.meshes)) {

        let texture = personTextures[name];

        if (name === "cloak" || name === "hood") {
            texture = palette[name];
        }

        DrawMesh(mesh, texture);
    }

    movePopMatrix();
}


function CreateChunkPeople(chunkX, chunkZ) {

    const people = [];

    // Unique, repeatable randomness for each chunk.
    let seed = (
        Math.imul(chunkX, 628939) ^
        Math.imul(chunkZ, 927733) ^
        43210
    ) >>> 0;

    function random() {
        seed = (
            Math.imul(1664525, seed) + 1013904223
        ) >>> 0;

        return seed / 4294967296;
    }

    // Only 25% of chunks contain inhabitants.
    if (random() >= 0.1) {
        return people;
    }

    // Usually one person, occasionally two.
    const count = random() < 0.15 ? 2 : 1;

    for (let i = 0; i < count; i++) {

        const x = chunkX * 800 - 300 + random() * 600;
        const z = chunkZ * 800 - 300 + random() * 600;
        if (Math.hypot(x-DARK_CASTLE.x,z-DARK_CASTLE.z)<DARK_CASTLE.plateau+30) continue;
        const geometry = generatePerson();

        const resident = {

            meshes: {},
            colourIndex: Math.floor(random() * 4),

            homeX: x,
            homeZ: z,

            x: x,
            z: z,

            targetX: x,
            targetZ: z,

            angle: 0,
            speed: 20 + ((seed >>> 8) % 10),

            chunkX: chunkX,
            chunkZ: chunkZ
        };


        for (const [name, mesh] of Object.entries(geometry)) {
            resident.meshes[name] = makeTreeBuffers(mesh);
        }

        people.push(resident);
    }

    return people;
}

function makeColourTexture(r,g,b) {

    const texture = gl.createTexture();

    gl.bindTexture(gl.TEXTURE_2D,texture);

    gl.texImage2D(
        gl.TEXTURE_2D,0,gl.RGBA,
        1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,
        new Uint8Array([r,g,b,255])
    );

    gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR
    );

    return texture;
}

function UpdateCameraChunk() {

    // Our engine stores inverse player translations.
    const cameraX = -x_location;
    const cameraZ = -z_location;

    // Which 800-unit chunk are we standing in?
    const chunkX = Math.floor((cameraX + 400) / 800);
    const chunkZ = Math.floor((cameraZ + 400) / 800);

    // Only report when we enter a different chunk.
    if (chunkX !== currentChunkX ||
        chunkZ !== currentChunkZ) {

        currentChunkX = chunkX;
        currentChunkZ = chunkZ;

        UpdateTerrainChunks();

        console.log(
            "Entered terrain chunk:",
            chunkX, chunkZ
        );
    }
}

function DrawMesh(mesh, texture) {

    movePushMatrix();

    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.texture);
    gl.vertexAttribPointer(
        textureCoordAttribute,2,gl.FLOAT,false,0,0
    );

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.uniform1i(
        gl.getUniformLocation(shaderProgram,"uSampler"),0
    );

    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.normals);
    gl.vertexAttribPointer(
        vertexNormalAttribute,3,gl.FLOAT,false,0,0
    );

    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.vertices);
    gl.vertexAttribPointer(
        vertexPositionAttribute,3,gl.FLOAT,false,0,0
    );

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.indices);

    setMatrixUniforms();

    gl.drawElements(
        gl.TRIANGLES,
        mesh.count,
        gl.UNSIGNED_SHORT,
        0
    );

    movePopMatrix();
}

let lastFrameCheck = performance.now();

function FrameMonitor() {

  console.log("Gameplay updates:", gameplayUpdates);

  gameplayUpdates = 0;

  const now = performance.now();

  const elapsed = (now - lastFrameCheck) / 1000;

  fps = Math.round(frames / elapsed);

  frames = 0;

  lastFrameCheck = now;

  UpdateStats();
}

function generatePerson(x, z) {

    const scale = 0.65;

    function mesh() {
        return {
            vertices: [],
            normals: [],
            textureCoordinates: [],
            indices: []
        };
    }

    // Just five coloured parts!
    const person = {
        cloak: mesh(),
        hood: mesh(),
        face: mesh(),
        eyes: mesh(),
        boots: mesh()
    };

    function P(a, b, c) {
      return [
          a * scale,
          b * scale,
          c * scale
      ];
    }

    function triangle(m, a, b, c) {

        const ux = b[0] - a[0];
        const uy = b[1] - a[1];
        const uz = b[2] - a[2];

        const vx = c[0] - a[0];
        const vy = c[1] - a[1];
        const vz = c[2] - a[2];

        const nx = uy*vz - uz*vy;
        const ny = uz*vx - ux*vz;
        const nz = ux*vy - uy*vx;

        const length = Math.hypot(nx, ny, nz);
        const first = m.vertices.length / 3;

        for (const p of [a, b, c]) {
            m.vertices.push(...p);
            m.normals.push(nx/length, ny/length, nz/length);
            m.textureCoordinates.push(0, 0);
        }

        m.indices.push(first, first+1, first+2);
    }

    function quad(m, a, b, c, d) {
        triangle(m, a, b, c);
        triangle(m, a, c, d);
    }

    function box(m, x1, x2, y1, y2, z1, z2) {

        const l = x1, r = x2;
        const b = y1, t = y2;
        const back = z1, front = z2;

        quad(m, P(l,b,front), P(r,b,front),
                P(r,t,front), P(l,t,front));

        quad(m, P(r,b,back), P(l,b,back),
                P(l,t,back), P(r,t,back));

        quad(m, P(l,b,back), P(l,b,front),
                P(l,t,front), P(l,t,back));

        quad(m, P(r,b,front), P(r,b,back),
                P(r,t,back), P(r,t,front));

        quad(m, P(l,t,front), P(r,t,front),
                P(r,t,back), P(l,t,back));

        quad(m, P(l,b,back), P(r,b,back),
                P(r,b,front), P(l,b,front));
    }

    // SHORT LITTLE BOOTS
    box(person.boots, -7, -1, 0, 6, -4, 10);
    box(person.boots, 1, 7, 0, 6, -4, 10);

    // FLARED CLOAK: narrow shoulders, wider hem.
    // Front
    quad(person.cloak,
        P(-14,4,8), P(14,4,8),
        P(9,25,5), P(-9,25,5));

    // Back
    quad(person.cloak,
        P(14,4,-9), P(-14,4,-9),
        P(-9,25,-6), P(9,25,-6));

    // Left side
    quad(person.cloak,
        P(-14,4,-9), P(-14,4,8),
        P(-9,25,5), P(-9,25,-6));

    // Right side
    quad(person.cloak,
        P(14,4,8), P(14,4,-9),
        P(9,25,-6), P(9,25,5));

    // Top
    quad(person.cloak,
        P(-9,25,5), P(9,25,5),
        P(9,25,-6), P(-9,25,-6));

    // DARK FACE INSIDE THE HOOD.
    // No skin, nose, mouth or ears.
    box(person.face, -7, 7, 25, 39, -6, 7.5);

    // HOOD: solid rear and narrow side panels.
    // The open front frames the dark face.
    box(person.hood, -10, -7, 25, 40, -9, 9);
    box(person.hood, 7, 10, 25, 40, -9, 9);
    box(person.hood, -10, 10, 25, 40, -9, -6);

    // A simple pointed roof over the face.
    quad(person.hood,
        P(-10,40,9), P(0,44,9),
        P(0,44,-9), P(-10,40,-9));

    quad(person.hood,
        P(0,44,9), P(10,40,9),
        P(10,40,-9), P(0,44,-9));

    // Front triangular peak.
    triangle(person.hood,
        P(-10,40,9),
        P(10,40,9),
        P(0,44,9));

    // TWO LITTLE RED EYES.
    // Slightly forward of the dark face.
    box(person.eyes, -5, -3, 31, 33, 7.5, 8.1);
    box(person.eyes, 3, 5, 31, 33, 7.5, 8.1);

    return person;
}

function DrawTree(tree) {

    DrawMesh(tree.trunk, treeTrunkTexture);
    DrawMesh(tree.crown, treeCrownTexture);
}

function DrawCottage(house) {

    DrawMesh(house.walls, cottageTextures.walls);
    DrawMesh(house.roof, cottageTextures.roof);
    DrawMesh(house.door, cottageTextures.door);
    DrawMesh(house.windows, cottageTextures.windows);
}

function makeTreeBuffers(mesh) {
    return {
        vertices: generateBuffers(
            mesh.vertices, "ARRAY_BUFFER"),

        normals: generateBuffers(
            mesh.normals, "ARRAY_BUFFER"),

        texture: generateBuffers(
            mesh.textureCoordinates, "ARRAY_BUFFER"),

        indices: generateBuffers(
            mesh.indices, "ELEMENT_ARRAY_BUFFER"),

        count: mesh.indices.length
    };
}


// One tiny procedural mesh format, reused by all view-model parts.
function OtterBox(x0, y0, z0, x1, y1, z1) {
    const mesh = { vertices: [], normals: [], textureCoordinates: [], indices: [] };
    const faces = [
        [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],
        [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]],
        [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]],
        [[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]],
        [[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]],
        [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]]
    ];
    for (const f of faces) {
        const a = f[0], b = f[1], c = f[2];
        const u = b.map((n,i) => n-a[i]);
        const v = c.map((n,i) => n-a[i]);
        const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
        const len = Math.hypot(...n) || 1;
        const first = mesh.vertices.length / 3;
        for (const point of f) {
            mesh.vertices.push(...point);
            mesh.normals.push(...n.map(q => q/len));
            mesh.textureCoordinates.push(0,0);
        }
        mesh.indices.push(first,first+1,first+2,first,first+2,first+3);
    }
    return makeTreeBuffers(mesh);
}

// A straight, rectangular beam between any two points; used for sleeves and shinai.
function OtterBeam(a, b, half) {
    const d = b.map((v,i) => v-a[i]);
    const len = Math.hypot(...d);
    const forward = d.map(v => v/len);
    const side = [forward[1],-forward[0],0];
    const sl = Math.hypot(...side);
    const u = side.map(v => v/sl);
    const v = [forward[1]*u[2]-forward[2]*u[1],
               forward[2]*u[0]-forward[0]*u[2],
               forward[0]*u[1]-forward[1]*u[0]];
    const mesh = { vertices: [], normals: [], textureCoordinates: [], indices: [] };
    const ring = point => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]) =>
        point.map((n,k) => n + half*(i*u[k]+j*v[k])));
    const ends = [ring(a),ring(b)];
    const faces = [];
    for (let k=0;k<4;k++) faces.push([ends[0][k],ends[0][(k+1)%4],ends[1][(k+1)%4],ends[1][k]]);
    faces.push([...ends[0]].reverse(),ends[1]);
    for (const f of faces) {
        const p=f[0],q=f[1],r=f[2];
        const x=q.map((n,i)=>n-p[i]),y=r.map((n,i)=>n-p[i]);
        const normal=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
        const mag=Math.hypot(...normal)||1;
        const idx=mesh.vertices.length/3;
        for(const point of f){mesh.vertices.push(...point);mesh.normals.push(...normal.map(n=>n/mag));mesh.textureCoordinates.push(0,0)}
        mesh.indices.push(idx,idx+1,idx+2,idx,idx+2,idx+3);
    }
    return makeTreeBuffers(mesh);
}

// Build a proper four-stave kendo shinai along the same physical
// axis used by the collision code. All geometry is made once at startup.
function OtterShinai() {
    const axis=OTTER_SWORD_DIRECTION;
    const u0=[axis[1],-axis[0],0];
    const mag=Math.hypot(...u0);
    const u=u0.map(n=>n/mag);
    const v=[axis[1]*u[2]-axis[2]*u[1],
             axis[2]*u[0]-axis[0]*u[2],
             axis[0]*u[1]-axis[1]*u[0]];
    const groups=new Map();
    function p(t,r,a) {
        const centre=OtterGripPoint(t);
        // Use a common orthonormal basis so all four slats and the
        // leather fittings are perfectly aligned with the shinai.
        return centre.map((n,i)=>n+r*(Math.cos(a)*u[i]+Math.sin(a)*v[i]));
    }
    function section(t0,t1,r0,r1,material,angle0=0,angle1=2*Math.PI,sides=16,caps=true) {
        if(!groups.has(material)) groups.set(material,CarrotMesh());
        const mesh=groups.get(material);
        for(let i=0;i<sides;i++) {
            const a=angle0+(angle1-angle0)*i/sides;
            const b=angle0+(angle1-angle0)*(i+1)/sides;
            const l=p(t0,r0,a), r=p(t0,r0,b);
            const L=p(t1,r1,a), R=p(t1,r1,b);
            CarrotTriangle(mesh,l,r,R);
            CarrotTriangle(mesh,l,R,L);
            if(caps) {
                CarrotTriangle(mesh,OtterGripPoint(t0),r,l);
                CarrotTriangle(mesh,OtterGripPoint(t1),L,R);
            }
        }
    }
    // A recessed darker core makes continuous longitudinal stave seams.
    // Four gently rounded bamboo quarters form the pale outer blade.
    section(0.204,0.973,0.91,0.64,'shinaiSeam');
    for(let i=0;i<4;i++) {
        const from=i*Math.PI/2+0.045, to=(i+1)*Math.PI/2-0.045;
        section(0.205,0.974,1.16,0.83,
            i%2===0?'shinai':'shinaiLight',from,to,4,false);
    }
    // Subtle bamboo nodes on one narrow band, plus the nakayui binding.
    section(0.456,0.465,1.075,1.07,'shinaiNode');
    section(0.710,0.744,0.955,0.943,'binding');
    section(0.719,0.735,0.985,0.977,'gripEdge');
    // The leather cap (sakigawa) reaches exactly to the collision tip.
    section(0.950,0.992,0.90,0.87,'binding');
    section(0.992,1.0,0.87,0.62,'binding');
    // Long two-handed leather handle and rounded rear end.
    section(0.0,0.014,0.93,1.16,'gripEdge');
    section(0.014,0.203,1.10,1.10,'grip');
    for(let i=1;i<=7;i++) {
        const t=0.014+i*0.024;
        section(t,t+0.006,1.135,1.135,'gripEdge');
    }
    // The round tsuba and its retaining ring.
    section(0.194,0.201,1.55,2.65,'guardRim');
    section(0.201,0.215,2.65,2.65,'guard');
    section(0.215,0.222,2.65,1.45,'guardRim');
    section(0.222,0.233,1.39,1.21,'guard');
    return [...groups].map(([material,mesh])=>[makeTreeBuffers(mesh),material]);
}

function InitOtterStance() {
    otterViewTextures = {
        sleeves: makeColourTexture(238, 116, 31),
        gloves: makeColourTexture(33, 38, 43),
        cuffs: makeColourTexture(65, 67, 65),
        shinai: makeColourTexture(225, 186, 100),
        shinaiLight: makeColourTexture(240, 207, 126),
        shinaiSeam: makeColourTexture(135, 96, 46),
        shinaiNode: makeColourTexture(173, 128, 65),
        grip: makeColourTexture(227, 213, 176),
        gripEdge: makeColourTexture(186, 165, 125),
        binding: makeColourTexture(246, 230, 190),
        guard: makeColourTexture(110, 58, 32),
        guardRim: makeColourTexture(67, 38, 24)
    };
    // Local weapon geometry, attached to the carrot in world space.
    // Left hand lower on the grip, right hand above it.
    // The glove centres follow the same line as the shinai shaft.
    // Place both glove centres exactly on the current shinai shaft.

    const leftGrip = OtterGripPoint(OTTER_GRIP_LOWER);
    const rightGrip = OtterGripPoint(OTTER_GRIP_UPPER);

    otterGripPoints = [leftGrip, rightGrip];
    const gloveHalf = 1.30;

    // One reusable unit sleeve; its endpoints are transformed each frame.
    otterSleeveMesh = OtterBox(-0.75, 0, -0.75, 0.75, 1, 0.75);
    otterViewMeshes = [
        [OtterBox(...leftGrip.map(n => n-gloveHalf),
                  ...leftGrip.map(n => n+gloveHalf)), 'gloves'],
        [OtterBox(...rightGrip.map(n => n-gloveHalf),
                  ...rightGrip.map(n => n+gloveHalf)), 'gloves'],
        ...OtterShinai()
    ];
}







// Orient a reusable sleeve between an arm anchor and its moving glove.
// No new WebGL buffers are created during the animation.
function DrawOtterSleeve(a, b) {
    const d = b.map((v,i) => v-a[i]);
    const len = Math.hypot(...d);
    if (len < 0.001) return;
    const y = d.map(v => v/len);
    const side = [y[1], -y[0], 0];
    const sl = Math.hypot(...side);
    const x = sl > 0.0001 ? side.map(v => v/sl) : [1,0,0];
    const z = [x[1]*y[2]-x[2]*y[1], x[2]*y[0]-x[0]*y[2], x[0]*y[1]-x[1]*y[0]];
    movePushMatrix();
    movementMatrix = multiplyMatrices(movementMatrix, [
        [x[0], d[0], z[0], a[0]],
        [x[1], d[1], z[1], a[1]],
        [x[2], d[2], z[2], a[2]],
        [0, 0, 0, 1]
    ]);
    //DrawTreePart(otterSleeveMesh, otterViewTextures.sleeves);
    DrawMesh(otterSleeveMesh, otterViewTextures.sleeves);
    movePopMatrix();
}

// Two fixed-length arm segments.
// The elbow bends outwards and downwards.

function DrawOtterArm(side, wrist) {

    const arm = CalculateOtterArm(side, wrist);

    if (!arm) return;

    DrawOtterSleeve(arm.shoulder, arm.elbow);
    DrawOtterSleeve(arm.elbow, arm.wrist);
}

function DrawOtterStance() {
    if (!otterViewMeshes || otterGuard < 0.002) return;

    movePushMatrix();

    // Both wrists and the physical sword use precisely the same pose.
    // The carrot's torso transform is already in the matrix stack.
    const pose = OtterWeaponMatrix(otterStrikeElapsed,otterGuard);
    DrawOtterArm(-1,OtterTransformPoint(pose,otterGripPoints[0]));
    DrawOtterArm( 1,OtterTransformPoint(pose,otterGripPoints[1]));
    movementMatrix = multiplyMatrices(movementMatrix,pose);

    const glow = OtterSwordGlow();

    for (const [mesh, material] of otterViewMeshes) {

        gl.uniform1f(
            swordGlowUniform,
            material.startsWith('shinai') ? glow : 0.0
        );

        DrawMesh(mesh, otterViewTextures[material]);
    }

    // Prevent magical light affecting other objects.

    gl.uniform1f(swordGlowUniform, 0.0);
    movePopMatrix();
}

function ResizeCanvas() {

    const size = ScreenCanvasDimensions();
    canvas.width = size.width;
    canvas.height = size.height;

    gl.viewport(0, 0, canvas.width, canvas.height);

    const perspectiveMatrix = createPerspective(
        45,
        canvas.width / canvas.height,
        0.1,
        2000.0
    );

    const pUniform = gl.getUniformLocation(
        shaderProgram, "uPMatrix"
    );

    gl.uniformMatrix4fv(
        pUniform,
        false,
        new Float32Array(perspectiveMatrix)
    );
}


function BeginAdventure(resume = false) {

    if (adventureStarted || !PrepareOtterJourney(resume)) return;
    InitOtterAudio();
    InitImpMusic();
    InitMuddlerMusic();
    document.getElementById("welcomeOverlay").hidden = true;
    adventureStarted = true;
    document.body.classList.add('otter-playing');
    SaveOtterGame();
}

function start() {

  canvas = document.getElementById("glcanvas");
  canvas.width = window.innerWidth - 10;
  canvas.height = window.innerHeight - 10;

  initWebGL(canvas);

  if (gl) {
    gl.clearColor(0.76, 0.87, 0.97, 1.0);
    gl.clearDepth(1.0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    initShaders();

    discordUniform = gl.getUniformLocation(
        shaderProgram, "uDiscord"
    );

    swordGlowUniform = gl.getUniformLocation(
        shaderProgram, "uSwordGlow"
    );
    castleLightUniform = gl.getUniformLocation(shaderProgram, "uCastleLight");

    treeTrunkTexture = makeColourTexture(115, 75, 42);
    treeCrownTexture = makeColourTexture(66, 145, 62);

    cottageTextures = {
        walls: makeColourTexture(220, 205, 165),
        roof: makeColourTexture(155, 75, 48),
        door: makeColourTexture(95, 60, 35),
        windows: makeColourTexture(110, 170, 185)
    };

    personTextures = {
        face: makeColourTexture(24, 19, 25),
        eyes: makeColourTexture(255, 65, 35),
        boots: makeColourTexture(90, 60, 40)
    };

    personCloakPalettes = [
        {
            cloak: makeColourTexture(185, 55, 75),
            hood: makeColourTexture(205, 70, 85)
        },
        {
            cloak: makeColourTexture(55, 85, 155),
            hood: makeColourTexture(70, 105, 180)
        },
        {
            cloak: makeColourTexture(65, 125, 75),
            hood: makeColourTexture(85, 145, 95)
        },
        {
            cloak: makeColourTexture(115, 75, 145),
            hood: makeColourTexture(140, 95, 170)
        }
    ];

    InitOtterStance();
    InitCarrot();
    InitDarkCastle();
    gl.uniform4f(gl.getUniformLocation(shaderProgram,"uDarkMountain"),
        DARK_CASTLE.x,DARK_CASTLE.z,DARK_CASTLE.plateau,DARK_CASTLE.radius);

    InitWoodlandImp();

    terrainTexture = gl.createTexture();

    gl.bindTexture(gl.TEXTURE_2D, terrainTexture);

    gl.texImage2D(
              gl.TEXTURE_2D, 0, gl.RGBA,
              1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
              new Uint8Array([90, 160, 65, 255])
    );

    gl.texParameteri(
              gl.TEXTURE_2D,
              gl.TEXTURE_MIN_FILTER,
              gl.LINEAR
    );

    // A single grey pixel for our rock colour.
    rockTexture = gl.createTexture();

    gl.bindTexture(gl.TEXTURE_2D, rockTexture);

    gl.texImage2D(
          gl.TEXTURE_2D, 0, gl.RGBA,
          1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
          new Uint8Array([145, 148, 139, 255])
    );

    gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR
    );

    ResizeCanvas();
    //InitTouchControls();
    //InitOtterStrikeControls();

    InitTouchControls();
    InitTouchCamera();
    InitTouchProtection();
    InitOtterStrikeControls();
    InitScreenFit();
    InitOtterSave();

    window.addEventListener("resize", ResizeCanvas);

    let lastFrameTime = performance.now();

    function renderFrame() {

        const now = performance.now();

        const dt = Math.min(
            (now - lastFrameTime) / 1000,
            0.05
        );

        lastFrameTime = now;

        if (adventureStarted) {
            GameplayLoop(dt);
            UpdateOtterSave();
        }
        if (gameOver) UpdateGameOver(dt);
        UpdateImpMusic(dt);

        UpdateDiscordAtmosphere(dt);

        GraphicsLoop();

        requestAnimationFrame(renderFrame);
    }

    requestAnimationFrame(renderFrame);

    setInterval(function() { FrameMonitor() }, 1000);
  }
}

function TriggerCameraJolt() {

    cameraJoltTimer =
        IMP_IMPACT.cameraJoltDuration;
}

function GetCameraJolt(dt) {

    if (cameraJoltTimer <= 0) return 0;

    cameraJoltTimer = Math.max(
        0, cameraJoltTimer - dt
    );

    const strength = cameraJoltTimer /
        IMP_IMPACT.cameraJoltDuration;

    return Math.sin(cameraJoltTimer * 65) *
        strength * IMP_IMPACT.cameraJolt;
}

function UpdateDiscordAtmosphere(dt) {

    const target = Math.max(0, Math.min(1,
        discord / DISCORD_RULES.maximum
    ));

    const smoothing = 1 - Math.exp(
        -DISCORD_VISUALS.transitionSpeed * dt
    );

    visualDiscord +=
        (target - visualDiscord) * smoothing;

    const sunny = DISCORD_VISUALS.harmonySky;
    const gloomy = DISCORD_VISUALS.discordSky;

    gl.clearColor(
        sunny[0] + (gloomy[0] - sunny[0]) * visualDiscord,
        sunny[1] + (gloomy[1] - sunny[1]) * visualDiscord,
        sunny[2] + (gloomy[2] - sunny[2]) * visualDiscord,
        1.0
    );

    gl.uniform1f(discordUniform, visualDiscord);
}

function GraphicsLoop() {

      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      UpdateCameraChunk();

      const now = performance.now();

      const dt = Math.min(
          (now - lastPeopleUpdate) / 1000,
          0.05
      );

      lastPeopleUpdate = now;

      // Render from a trailing eye, without moving the actual player.
      const view = GetCarrotView(dt);
      loadIdentity();
      moveRotate(view.pitch, [1, 0, 0]);
      moveRotate(view.yaw, [0, 1, 0]);
      moveTranslate([-view.x, -view.y, -view.z]);

      gl.uniform1f(
        gl.getUniformLocation(shaderProgram, "uTerrainPatch"),
        1.0
      );

      for (const chunk of terrainChunks.values()) {
        DrawTerrain(chunk);
      }

      gl.uniform1f(
      gl.getUniformLocation(shaderProgram, "uTerrainPatch"),
      0.0
      );

      for (const chunk of terrainChunks.values()) {
          for (const rock of chunk.rocks) {
              DrawRock(rock);
          }
      }

      for (const chunk of terrainChunks.values()) {
          for (const tree of chunk.trees) {
              DrawTree(tree);
          }
      }

      for (const chunk of terrainChunks.values()) {
          for (const house of chunk.cottages) {
              DrawCottage(house);
          }
      }

      for (const chunk of terrainChunks.values()) {
        for (const person of chunk.people) {

          if (adventureStarted) UpdatePerson(person, dt);
          DrawPerson(person);
        }
      }

    DrawDarkCastle();
    DrawWoodlandImp();
    DrawMuddlerEvent();
    DrawPresents();
    DrawCarrot();
    UpdateQuestLabels();
    UpdateMuddlerHUD();
    UpdateCastleHUD();

    frames++;
}

function UpdateMonkRecovery(dt) {
    const px = -x_location, pz = -z_location;
    let closest = DISCORD_RULES.monkRecoveryDistance;
    nearestMonk = null;
    for (const chunk of terrainChunks.values()) {
        for (const person of chunk.people) {
            const distance = Math.hypot(person.x-px,person.z-pz);
            if (distance < closest) { closest=distance; nearestMonk=person; }
        }
    }
    if (nearestMonk) discord = Math.max(0, discord-DISCORD_RULES.monkRecoveryRate*dt);
}

function UpdateDiscordWarning(dt) {

    const warning =
        document.getElementById('discordWarning');

    if (!warning) return;

    // Rearm the warning after harmony improves.

    if (discord < DISCORD_WARNING.resetThreshold) {
        discordWarningShown = false;
    }

    // Display when Discord becomes dangerous.

    if (
        discord > DISCORD_WARNING.threshold &&
        !discordWarningShown
    ) {

        discordWarningShown = true;

        discordWarningTimer =
            DISCORD_WARNING.duration;

        warning.classList.add('visible');
    }

    // Fade away after the display duration.

    if (discordWarningTimer > 0) {

        discordWarningTimer = Math.max(
            0, discordWarningTimer - dt
        );

        if (discordWarningTimer === 0) {
            warning.classList.remove('visible');
        }
    }
}

function GameplayLoop(dt) {

    gameplayUpdates++;

    const wasDown = CarrotKnockdownActive();
    UpdateCarrotKnockdown(dt);
    const previousElapsed = otterStrikeElapsed;
    const previousFrame = GetCarrotSwordFrame();

    if (!wasDown) {
        const oldX = x_location, oldZ = z_location;
        const movementScale = OtterMovementScale(previousElapsed);
        ControlPlayerMovement(dt,movementScale);
        ControlTouchMovement(dt,movementScale);
        if (CastleBlocked(-x_location,-z_location)) {
            x_location=oldX; z_location=oldZ;
        }

        // Walk-cycle uses manual movement; the cut has its own planted footwork.
        UpdateCarrotWalk(dt, Math.hypot(x_location-oldX,z_location-oldZ));
        AdvanceOtterStep(previousElapsed,dt);
    }
    UpdateOtterSword(dt);
    UpdateCreatures(dt);
    UpdateMuddlerEvent(dt);
    if (discord >= DISCORD_RULES.maximum) { BeginGameOver(); return; }
    UpdateMonkRecovery(dt);

    // Collision is attached to the carrot, not its third-person viewing eye.
    // A heavy impact can cancel a cut in the middle of this very frame.
    // Do not mistake that cancellation for a completed strike.
    if (!wasDown && !CarrotKnockdownActive())
        CheckImpCollisions(previousElapsed, GetCarrotSwordFrame(), previousFrame);

    UpdatePresents(dt);
    UpdateDiscordWarning(dt);
    const notice = document.getElementById('questNotice');
    if (discord < 65) urgentDiscordShown = false;
    if (discord >= 75 && !urgentDiscordShown) {
        urgentDiscordShown = true;
        notice.textContent = 'Discord is overwhelming you. Find a monk before darkness consumes you!';
        notice.classList.add('visible');
        notice.dataset.until = performance.now()+6000;
    }
    if (performance.now()>Number(notice.dataset.until || 0)) notice.classList.remove('visible');
}

function checkKeyUnPressed(e) {
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    e.preventDefault();
    EndSwordInput(e.code);
  }
  
  // Note the keyCodes are ASCII codes
  if (e.keyCode == "37") {
    rotate_direction = 0;
    player_rotation_speed = 0;
  }
  if (e.keyCode == "39") {
    rotate_direction = 0;
    player_rotation_speed = 0;
  }
  if (e.keyCode == "68") {
    rotate_direction = 0;
    player_rotation_speed = 0;
  }
  if (e.keyCode == "65") {
    rotate_direction = 0;
    player_rotation_speed = 0;
  }
  if (e.keyCode == "40") {
    movement_direction = 0;
  }
  if (e.keyCode == "38") {
    movement_direction = 0;
  }
  if (e.keyCode == "87") {
    movement_direction = 0;
  }
  if (e.keyCode == "83") {
    movement_direction = 0;
  } 
  if (e.keyCode == "41") {
    movement_direction = 0;
  }
  if (e.keyCode == "44") {
    movement_direction = 0;
  }
  if (e.keyCode == "188") {
    movement_direction = 0;
  }
  if (e.keyCode == "190") {
    movement_direction = 0;
  }
  if (e.keyCode == "79") {
    movement_direction = 0;
  }
  if (e.keyCode == "76") {
    movement_direction = 0;
  }
  if (e.keyCode == "37") {
    rotate_direction = 0;
    player_rotation_speed = 0;
  }
  if (e.keyCode == "39") {
    rotate_direction = 0;
    player_rotation_speed = 0;
  }
  if (e.keyCode == "65") {
    rotate_direction = 0;
    player_rotation_speed = 0;
  }
  if (e.keyCode == "68") {
    rotate_direction = 0;
    player_rotation_speed = 0;
  }
} 

// Only the input that started the charge may release it.
let otterChargeInput = null;

function BeginSwordInput(input) {
    if (!adventureStarted || gameOver || CarrotKnockdownActive() || otterChargeInput !== null) return false;
    if (!StartOtterStrike()) return false;
    otterChargeInput = input;
    return true;
}

function EndSwordInput(input, cancelled = false) {
    if (otterChargeInput !== input) return;
    otterChargeInput = null;
    if (cancelled) {
        CancelOtterCharge();
    } else if (adventureStarted && !gameOver) {
        ReleaseOtterStrike();
    }
}

function InitOtterStrikeControls() {
    const strikeButton = document.getElementById('touchStrike');

    function bindStrikePointer(element, mouseOnly) {
        if (!element) return;
        element.addEventListener('pointerdown', e => {
            if (mouseOnly && e.pointerType !== 'mouse') return;
            if (e.button !== 0) return;
            if (!BeginSwordInput('pointer:' + e.pointerId)) return;
            e.preventDefault();
            element.setPointerCapture(e.pointerId);
        });
        element.addEventListener('pointerup', e => {
            EndSwordInput('pointer:' + e.pointerId);
        });
        for (const event of ['pointercancel', 'lostpointercapture']) {
            element.addEventListener(event, e => {
                EndSwordInput('pointer:' + e.pointerId, true);
            });
        }
    }

    bindStrikePointer(strikeButton, false);
    bindStrikePointer(canvas, true);

    function cancelCharge() {
        if (otterChargeInput !== null) EndSwordInput(otterChargeInput, true);
        // A released but not yet executed next strike must not fire on return.
        CancelOtterCharge();
    }
    window.addEventListener('blur', cancelCharge);
    window.addEventListener('orientationchange', cancelCharge);
    window.addEventListener('otter-screen-fit', cancelCharge);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) cancelCharge();
    });
}

function checkKeyPressed(e) {

  if (!adventureStarted) return;

  // Hold Shift to charge; keyup releases the strike.
  if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
    e.preventDefault();
    if (!e.repeat) BeginSwordInput(e.code);
  }
  
  if (e.keyCode == "37") {
    rotate_direction = 1;
  }
  if (e.keyCode == "65") {
    rotate_direction = 1;
  }
  if (e.keyCode == "39") {
    rotate_direction = 2;
  }
  if (e.keyCode == "68") {
    rotate_direction = 2;
  }  
  if (e.keyCode == "87") {
    movement_direction = 1;
  }
  if (e.keyCode == "38") {
    movement_direction = 1;
  }
  if (e.keyCode == "40") {
    movement_direction = 2;
  }
  if (e.keyCode == "83") {
    movement_direction = 2;
  }
}

function ControlPlayerMovement(dt, movementScale = 1) {

    const timeScale = dt * 240 * movementScale;

    // Smooth camera rotation.
    const minTurnSpeed = 25;
    const maxTurnSpeed = 120;
    const turnAcceleration = 160;

    if (rotate_direction === 1 || rotate_direction === 2) {

        player_rotation_speed = Math.min(
            maxTurnSpeed,
            Math.max(minTurnSpeed, player_rotation_speed)
                + turnAcceleration * dt
        );

        if (rotate_direction === 1) {
            camera_angle -= player_rotation_speed * dt;
        }
        else {
            camera_angle += player_rotation_speed * dt;
        }

        camera_angle = (camera_angle % 360 + 360) % 360;
    }
    else {
        player_rotation_speed = 0;
    }

    if (movement_direction == 2) {
    
      let camera_angle_in_radians = camera_angle * 0.0174532925;
      let x_probable = x_location;
      let z_probable = z_location;
    
      x_probable += Math.sin( camera_angle_in_radians ) * (player_speed+acceleration) * timeScale;
      z_probable -= Math.cos( camera_angle_in_radians ) * (player_speed+acceleration) * timeScale;
    
      x_location = x_probable;    
      z_location = z_probable;
    }
    
    if (movement_direction == 1) {
    
      let camera_angle_in_radians = camera_angle * 0.0174532925;
      let x_probable = x_location;
      let z_probable = z_location;

      x_probable -= Math.sin( camera_angle_in_radians ) * (player_speed+acceleration) * timeScale;
      z_probable += Math.cos( camera_angle_in_radians ) * (player_speed+acceleration) * timeScale;
    
      x_location = x_probable;
      z_location = z_probable;
    } 

    if (movement_direction == 3) { // Move left
    
      let camera_angle_in_radians = (camera_angle-90) * 0.0174532925;
      let x_probable = x_location;
      let z_probable = z_location;
    
      x_probable -= Math.sin( camera_angle_in_radians ) * (player_speed+acceleration) * timeScale;
      z_probable += Math.cos( camera_angle_in_radians ) * (player_speed+acceleration) * timeScale;
    
      x_location = x_probable;
      z_location = z_probable;
    } 

    if (movement_direction == 4) { // move right
    
      let camera_angle_in_radians = (camera_angle + 90) * 0.0174532925;
      let x_probable = x_location;
      let z_probable = z_location;
    
      x_probable -= Math.sin( camera_angle_in_radians ) * (player_speed+acceleration) * timeScale;
      z_probable += Math.cos( camera_angle_in_radians ) * (player_speed+acceleration) * timeScale;
      
      x_location = x_probable;
      z_location = z_probable;
    } 
}

function DrawRock(rock) {

    movePushMatrix();

    gl.bindBuffer(gl.ARRAY_BUFFER, rock.texture);
    gl.vertexAttribPointer(
        textureCoordAttribute, 2, gl.FLOAT, false, 0, 0
    );

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, rockTexture);

    gl.uniform1i(
        gl.getUniformLocation(shaderProgram, "uSampler"), 0
    );

    gl.bindBuffer(gl.ARRAY_BUFFER, rock.normals);
    gl.vertexAttribPointer(
        vertexNormalAttribute, 3, gl.FLOAT, false, 0, 0
    );

    gl.bindBuffer(gl.ARRAY_BUFFER, rock.vertices);
    gl.vertexAttribPointer(
        vertexPositionAttribute, 3, gl.FLOAT, false, 0, 0
    );

    gl.bindBuffer(
        gl.ELEMENT_ARRAY_BUFFER,
        rock.indices
    );

    setMatrixUniforms();

    gl.drawElements(
        gl.TRIANGLES,
        rock.count,
        gl.UNSIGNED_SHORT,
        0
    );

    movePopMatrix();
}

function DrawTerrain(chunk) {

    movePushMatrix();

    // Texture coordinates
    gl.bindBuffer(gl.ARRAY_BUFFER, chunk.texture);
    gl.vertexAttribPointer(textureCoordAttribute, 2, gl.FLOAT, false, 0, 0);

    // Green terrain texture
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, terrainTexture);
    gl.uniform1i(
        gl.getUniformLocation(shaderProgram, "uSampler"), 0
    );

    // Tell WebGL which way each terrain vertex faces.
    gl.bindBuffer(gl.ARRAY_BUFFER, chunk.normals);

    gl.vertexAttribPointer(
        vertexNormalAttribute,
        3,
        gl.FLOAT,
        false,
        0,
        0
    );

    // Terrain vertices
    gl.bindBuffer(gl.ARRAY_BUFFER, chunk.vertices);
    gl.vertexAttribPointer(vertexPositionAttribute, 3, gl.FLOAT, false, 0, 0);

    // Terrain triangles
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, chunk.indices);

    setMatrixUniforms();

    const time = performance.now() * 0.0001;
    const sunX = Math.cos(time);
    const sunY = Math.sin(time);
    const sunZ = 0.5;

    gl.uniform3f(
      gl.getUniformLocation(shaderProgram, "uSunDirection"),
      sunX, sunY, sunZ
    );

    gl.drawElements(
        gl.TRIANGLES,
        chunk.count,
        gl.UNSIGNED_SHORT,
        0
    );

    if (!window.terrainChecked) {

    window.terrainChecked = true;

    console.log("DrawTerrain was called");
    console.log("Triangles requested:", chunk.count / 3);
    console.log("WebGL error:", gl.getError());
    console.log("Terrain texture:", gl.isTexture(terrainTexture));

  }

  movePopMatrix();
}

function multiplyMatrices(a, b) {

  const result = Array(4).fill().map(() => Array(4).fill(0));

  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      for (let k = 0; k < 4; k++) {
        result[i][j] += a[i][k] * b[k][j];
      }
    }
  }
  return result;
}

function translateMatrix(vector,current_location_metrix) {

  let new_location_matrix = [[1,0,0,vector[0],],
                             [0,1,0,vector[1],],
                             [0,0,1,vector[2],],
                             [0,0,0,1]];

  return multiplyMatrices(current_location_metrix, new_location_matrix );
}

function rotateMatrix(angle, axis, current_location_metrix) {

  let length = Math.hypot(axis[0], axis[1], axis[2]);
  let x = axis[0] / length;
  let y = axis[1] / length;
  let z = axis[2] / length;

  let c = Math.cos(angle);
  let s = Math.sin(angle);
  let t = 1 - c;

  let rotate_matrix = [
    [t*x*x + c,     t*x*y - z*s,   t*x*z + y*s,   0],
    [t*x*y + z*s,   t*y*y + c,     t*y*z - x*s,   0],
    [t*x*z - y*s,   t*y*z + x*s,   t*z*z + c,     0],
    [0,             0,             0,             1]
  ];

  return multiplyMatrices(current_location_metrix, rotate_matrix );
}

function flattenMatrix(multi_dimentional_matrix) {
    let result = [];
    for (let j = 0; j < multi_dimentional_matrix[0].length; j++)
        for (let i = 0; i < multi_dimentional_matrix.length; i++)
            result.push(multi_dimentional_matrix[i][j]);
    return result;
}

function createPerspective(fovy, aspect, znear, zfar) {
    let ymax = znear * Math.tan(fovy * Math.PI / 360.0);
    let ymin = -ymax;
    let xmin = ymin * aspect;
    let xmax = ymax * aspect;
    let X = 2*znear/(xmax-xmin);
    let Y = 2*znear/(ymax-ymin);
    let A = (xmax+xmin)/(xmax-xmin);
    let B = (ymax+ymin)/(ymax-ymin);
    let C = -(zfar+znear)/(zfar-znear);
    let D = -1;

    let perspective_matrix = flattenMatrix([[X, 0, A, 0],
                              [0, Y, B, 0],
                              [0, 0, C, D],
                              [0, 0, -1, 0]]);

    return perspective_matrix;
}

function loadIdentity() {

  movementMatrix =  [[1,0,0,0,],
                  [0,1,0,0,],
                  [0,0,1,0,],
                  [0,0,0,1]
                 ];
}

function moveTranslate(v) {
  movementMatrix = translateMatrix(v,movementMatrix);
}

function setMatrixUniforms() {
  let mvUniform = gl.getUniformLocation(shaderProgram, "uMVMatrix");
  gl.uniformMatrix4fv(mvUniform, false, new Float32Array(flattenMatrix(movementMatrix)));
}

function movePushMatrix() {
    let duplicate = movementMatrix;
    matrixStack.push(duplicate);
}

function movePopMatrix() {
  if (!matrixStack.length) {
    throw("Can't pop from an empty matrix stack.");
  }
  movementMatrix = matrixStack.pop();
}

function moveRotate(angle, v) {

  let inRadians = angle * Math.PI / 180.0;
  movementMatrix = rotateMatrix(inRadians,v,movementMatrix);
}

function regionalNoise(x, z, scale) {

    const gx = x / scale;
    const gz = z / scale;

    const ix = Math.floor(gx);
    const iz = Math.floor(gz);

    let fx = gx - ix;
    let fz = gz - iz;

    // Smooth interpolation between grid points.
    fx = fx * fx * (3 - 2 * fx);
    fz = fz * fz * (3 - 2 * fz);

    function random(a, b) {
        let h = Math.imul(a, 374761393) +
                Math.imul(b, 668265263);

        h = Math.imul(h ^ (h >>> 13), 1274126177);

        return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    }

    const a = random(ix,     iz);
    const b = random(ix + 1, iz);
    const c = random(ix,     iz + 1);
    const d = random(ix + 1, iz + 1);

    const top = a + (b - a) * fx;
    const bottom = c + (d - c) * fx;

    return top + (bottom - top) * fz;
}

function terrainHeight(worldX, worldZ) {

    // Broad regions of different landscape character.
    const region = regionalNoise(worldX, worldZ, 3800);

    // Convert the regional signal into smooth hilliness.
    let t = (region - 0.28) / 0.44;
    t = Math.max(0, Math.min(1, t));

    const blend = t * t * (3 - 2 * t);

    // Large and medium rolling hills.
    const hills =
        100 * Math.sin(worldX * 0.003) *
              Math.cos(worldZ * 0.003) +

          25 * Math.sin(worldX * 0.012) *
              Math.cos(worldZ * 0.009) +

          5 * Math.sin(worldX * 0.04) *
              Math.cos(worldZ * 0.035);

    const ripples =
    3 * Math.sin(worldX * 0.025) *
        Math.cos(worldZ * 0.022) +

    2 * Math.sin(worldX * 0.035 + worldZ * 0.015);

    const hillStrength = 0.18 + 0.87 * blend;

    const rippleStrength = 0.50 - 0.25 * blend;

    const highlands = 100 * blend;

    // Gentle folds across the basin.
    const basinDetail =
    2.5 * Math.sin(worldX * 0.018) *
          Math.cos(worldZ * 0.021) +

    1.5 * Math.sin(worldX * 0.031 +
                   worldZ * 0.014);

    const ordinary = hills * hillStrength + ripples * rippleStrength + highlands;
    const mountain = DarkMountainWeight(worldX,worldZ);
    return ordinary*(1-mountain)+DARK_CASTLE.height*mountain;
}

function generateTree(x, z) {

    const ground = terrainHeight(x, z);

    // A helper to build triangle meshes.
    function createMesh() {
        return {
            vertices: [],
            normals: [],
            textureCoordinates: [],
            indices: []
        };
    }

    const trunk = createMesh();
    const crown = createMesh();

    function addTriangle(mesh, a, b, c) {

        const u = [
            b[0] - a[0],
            b[1] - a[1],
            b[2] - a[2]
        ];

        const v = [
            c[0] - a[0],
            c[1] - a[1],
            c[2] - a[2]
        ];

        const nx = u[1]*v[2] - u[2]*v[1];
        const ny = u[2]*v[0] - u[0]*v[2];
        const nz = u[0]*v[1] - u[1]*v[0];

        const length = Math.hypot(nx, ny, nz);

        const first = mesh.vertices.length / 3;

        for (const p of [a, b, c]) {
            mesh.vertices.push(...p);
            mesh.normals.push(
                nx / length,
                ny / length,
                nz / length
            );
            mesh.textureCoordinates.push(0, 0);
        }

        mesh.indices.push(first, first+1, first+2);
    }

    // Brown rectangular trunk.
    const w = 3;
    const bottom = ground - 3;
    const top = ground + 24;

    const a = [x-w, bottom, z-w];
    const b = [x+w, bottom, z-w];
    const c = [x+w, bottom, z+w];
    const d = [x-w, bottom, z+w];

    const e = [x-w, top, z-w];
    const f = [x+w, top, z-w];
    const g = [x+w, top, z+w];
    const h = [x-w, top, z+w];

    // Four sides of the trunk.
    for (const face of [
        [a,b,f,e],
        [b,c,g,f],
        [c,d,h,g],
        [d,a,e,h]
    ]) {
        addTriangle(trunk,face[0],face[1],face[2]);
        addTriangle(trunk,face[0],face[2],face[3]);
    }

    // Pine tree: three overlapping layers of foliage.
    const sides = 9;

    const layers = [
        {base: 18, top: 42, radius: 19},
        {base: 30, top: 53, radius: 14},
        {base: 43, top: 64, radius: 9}
    ];

    for (const layer of layers) {

        const ring = [];

        for (let i = 0; i < sides; i++) {

            const angle = i * Math.PI * 2 / sides;

            // Slight irregularity avoids perfect cones.
            const radius = layer.radius *
                (1 + 0.10 * Math.sin(i * 2.7));
                

            ring.push([
                x + Math.cos(angle) * radius,
                ground + layer.base +
                    1.5 * Math.sin(i * 1.9),
                z + Math.sin(angle) * radius
            ]);
        }

        const peak = [
            x + 1,
            ground + layer.top,
            z - 1
        ];

        const underside = [
            x,
            ground + layer.base - 2,
            z
        ];

        for (let i = 0; i < sides; i++) {

            const next = (i + 1) % sides;

            addTriangle(
                crown,
                ring[i],
                peak,
                ring[next]
            );

            addTriangle(
                crown,
                ring[next],
                underside,
                ring[i]
            );
        }
    }
    return {trunk,crown};
}

function generateCottage(x, z) {

    const ground = terrainHeight(x, z);

    function mesh() {
        return {
            vertices: [],
            normals: [],
            textureCoordinates: [],
            indices: []
        };
    }

    const walls = mesh();
    const roof = mesh();
    const door = mesh();
    const windows = mesh();

    function triangle(m, a, b, c) {

        const u = a.map((v, i) => b[i] - v);
        const v = a.map((n, i) => c[i] - n);

        const nx = u[1]*v[2] - u[2]*v[1];
        const ny = u[2]*v[0] - u[0]*v[2];
        const nz = u[0]*v[1] - u[1]*v[0];

        const length = Math.hypot(nx, ny, nz);
        const first = m.vertices.length / 3;

        for (const p of [a, b, c]) {
            m.vertices.push(...p);
            m.normals.push(
                nx / length, ny / length, nz / length
            );
            m.textureCoordinates.push(0, 0);
        }

        m.indices.push(first, first+1, first+2);
    }

    function quad(m, a, b, c, d) {
        triangle(m, a, b, c);
        triangle(m, a, c, d);
    }

    // Cottage dimensions.
    const left = x - 40;
    const right = x + 40;
    const back = z - 32;
    const front = z + 32;

    const bottom = ground - 5;
    const eaves = ground + 48;
    const ridge = ground + 78;

    // Four rectangular walls.
    quad(walls,
        [left,bottom,front], [right,bottom,front],
        [right,eaves,front], [left,eaves,front]);

    quad(walls,
        [right,bottom,back], [left,bottom,back],
        [left,eaves,back], [right,eaves,back]);

    quad(walls,
        [left,bottom,back], [left,bottom,front],
        [left,eaves,front], [left,eaves,back]);

    quad(walls,
        [right,bottom,front], [right,bottom,back],
        [right,eaves,back], [right,eaves,front]);

    // Triangular gable walls.
    triangle(walls,
        [left,eaves,front],
        [right,eaves,front],
        [x,ridge,front]);

    triangle(walls,
        [right,eaves,back],
        [left,eaves,back],
        [x,ridge,back]);

    // Two sloping roof panels with overhangs.
    const roofFront = front + 5;
    const roofBack = back - 5;

    quad(roof,
        [left-5,eaves,roofFront],
        [x,ridge+3,roofFront],
        [x,ridge+3,roofBack],
        [left-5,eaves,roofBack]);

    quad(roof,
        [x,ridge+3,roofFront],
        [right+5,eaves,roofFront],
        [right+5,eaves,roofBack],
        [x,ridge+3,roofBack]);

    // Wooden front door.
    quad(door,
        [x-10,bottom,front+1],
        [x+10,bottom,front+1],
        [x+10,ground+30,front+1],
        [x-10,ground+30,front+1]);

    // Two little square windows.
    for (const wx of [x-26, x+26]) {

        quad(windows,
            [wx-7,ground+23,front+1.5],
            [wx+7,ground+23,front+1.5],
            [wx+7,ground+37,front+1.5],
            [wx-7,ground+37,front+1.5]);
    }

    return {walls, roof, door, windows};
}

function generateRock(x, z, scale = 1) {

    const vertices = [];
    const normals = [];
    const indices = [];
    const textureCoordinates = [];

    const ground = terrainHeight(x, z);

    // Seven uneven corners.
    const radii = [18, 15, 20, 16, 19, 14, 17];
    const sides = radii.length;

    const bottom = [];
    const shoulder = [];

    for (let i = 0; i < sides; i++) {

        const angle = i * Math.PI * 2 / sides;

        const dx = Math.cos(angle);
        const dz = Math.sin(angle);

        const radius = radii[i] * scale;

        bottom.push([
            x + dx * radius,
            ground - 4 * scale,
            z + dz * radius
        ]);

        shoulder.push([
            x + dx * radius * 0.82,
            ground + (7 + (i % 3)) * scale,
            z + dz * radius * 0.82
        ]);
    }

    // A low, slightly off-centre top.
    const peak = [
        x + 2 * scale,
        ground + 11 * scale,
        z - 3 * scale
    ];


    // Add one triangular face with its own normal.
    function addTriangle(a, b, c) {

        const ux = b[0] - a[0];
        const uy = b[1] - a[1];
        const uz = b[2] - a[2];

        const vx = c[0] - a[0];
        const vy = c[1] - a[1];
        const vz = c[2] - a[2];

        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;

        const length = Math.hypot(nx, ny, nz);

        nx /= length;
        ny /= length;
        nz /= length;

        const first = vertices.length / 3;

        for (const point of [a, b, c]) {
            vertices.push(...point);
            normals.push(nx, ny, nz);
            textureCoordinates.push(0, 0);
        }

        indices.push(first, first + 1, first + 2);
    }

    // Seven sides, each divided into two triangles.
    for (let i = 0; i < sides; i++) {

        const next = (i + 1) % sides;

        addTriangle(
            bottom[i], shoulder[i], bottom[next]
        );

        addTriangle(
            bottom[next], shoulder[i], shoulder[next]
        );

        // Sloping upper faces.
        addTriangle(
            shoulder[i], peak, shoulder[next]
        );
    }

    return { vertices, normals, indices, textureCoordinates };
}


function grassNoise(x, z, scale) {

    const gx = x / scale;
    const gz = z / scale;

    const ix = Math.floor(gx);
    const iz = Math.floor(gz);

    let fx = gx - ix;
    let fz = gz - iz;

    // Smooth the transitions.
    fx = fx * fx * (3 - 2 * fx);
    fz = fz * fz * (3 - 2 * fz);

    function random(a, b) {
        let h = (
            Math.imul(a, 374761393) +
            Math.imul(b, 668265263)
        ) | 0;

        h = Math.imul(h ^ (h >>> 13), 1274126177);

        return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    }

    const a = random(ix, iz);
    const b = random(ix + 1, iz);
    const c = random(ix, iz + 1);
    const d = random(ix + 1, iz + 1);

    const top = a + (b - a) * fx;
    const bottom = c + (d - c) * fx;

    return top + (bottom - top) * fz;
}

function grassPatch(x, z) {

    // Broad colour regions.
    const large = grassNoise(x, z, 1100);

    // Smaller variations soften their shapes.
    const detail = grassNoise(x, z, 350);

    return large * 0.75 + detail * 0.25;
}

function generateTerrain(chunkX, chunkZ) {

    const size = 40;
    const spacing = 20;

    let vertices = [];
    let indices = [];
    let textureCoordinates = [];

    // Generate all the vertices.

    for (let z = 0; z <= size; z++) {
        for (let x = 0; x <= size; x++) {

            let worldX = chunkX * size * spacing +
             (x - size / 2) * spacing;

            let worldZ = chunkZ * size * spacing +
             (z - size / 2) * spacing;

            let height = terrainHeight(worldX, worldZ); 
                    
            vertices.push(worldX, height, worldZ);

            const patch = grassPatch(worldX, worldZ);

            textureCoordinates.push(patch, 0);
        }
    }

    // Join the vertices together into triangles.
    for (let z = 0; z < size; z++) {
        for (let x = 0; x < size; x++) {

            let a = z * (size + 1) + x;
            let b = a + 1;
            let c = a + size + 1;
            let d = c + 1;

            indices.push(a, c, b);
            indices.push(b, c, d);
        }
    }

    const normals = [];

    for (let z = 0; z <= size; z++) {
        for (let x = 0; x <= size; x++) {

            const worldX = chunkX * size * spacing +
                          (x - size / 2) * spacing;

            const worldZ = chunkZ * size * spacing +
                          (z - size / 2) * spacing;

            const nx =
                terrainHeight(worldX - spacing, worldZ) -
                terrainHeight(worldX + spacing, worldZ);

            const nz =
                terrainHeight(worldX, worldZ - spacing) -
                terrainHeight(worldX, worldZ + spacing);

            const ny = 2 * spacing;
            const length = Math.hypot(nx, ny, nz);

            normals.push(
                nx / length,
                ny / length,
                nz / length
            );
        }
    }

    return { vertices, indices, textureCoordinates, normals };
}

function generateBuffers(data,data_type) {
  let buffer_object = gl.createBuffer();

  if (data_type == "ARRAY_BUFFER") {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer_object);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  }
  else {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer_object);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data), gl.STATIC_DRAW);
  }
  return buffer_object;
}

function UpdateStats() {

    document.getElementById("fps").value = fps;
    document.getElementById("karma").value = karma;
    document.getElementById("harmonyLevel").textContent = harmonyLevel;

    document.getElementById("discord").value =
        Math.round(discord);
}

function initWebGL() {

  gl = null;

  try {

    gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: true,
      preserveDrawingBuffer: false,
      premultipliedAlpha: true,
      desynchronized: true,
    });

  }
  catch(e) {
  }

  if (!gl) {
    alert("Unable to initialize WebGL. Your browser may not support it.");
  }
}

function getShader(gl, id) {
  let shaderScript = document.getElementById(id);

  if (!shaderScript) {
    return null;
  }

  let theSource = "";
  let currentChild = shaderScript.firstChild;

  while(currentChild) {
    if (currentChild.nodeType == 3) {
      theSource += currentChild.textContent;
    }

    currentChild = currentChild.nextSibling;
  }

  let shader;

  if (shaderScript.type == "x-shader/x-fragment") {
    shader = gl.createShader(gl.FRAGMENT_SHADER);
  } else if (shaderScript.type == "x-shader/x-vertex") {
    shader = gl.createShader(gl.VERTEX_SHADER);
  } else {
    return null;
  }

  gl.shaderSource(shader, theSource);

  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    alert("An error occurred compiling the shaders: " + gl.getShaderInfoLog(shader));
    return null;
  }

  return shader;
}

function initShaders() {
  let fragmentShader = getShader(gl, "shader-fs");
  let vertexShader = getShader(gl, "shader-vs");

  shaderProgram = gl.createProgram();
  gl.attachShader(shaderProgram, vertexShader);
  gl.attachShader(shaderProgram, fragmentShader);
  gl.linkProgram(shaderProgram);

  if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
    alert("Unable to initialize the shader program.");
  }

  gl.useProgram(shaderProgram);

  vertexPositionAttribute = gl.getAttribLocation(shaderProgram, "aVertexPosition");
    gl.enableVertexAttribArray(vertexPositionAttribute);

  textureCoordAttribute = gl.getAttribLocation(shaderProgram, "aTextureCoord");
    gl.enableVertexAttribArray(textureCoordAttribute);

  vertexNormalAttribute =
    gl.getAttribLocation(shaderProgram, "aVertexNormal");

  gl.enableVertexAttribArray(vertexNormalAttribute);

}

