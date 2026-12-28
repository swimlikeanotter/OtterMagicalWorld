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

/*
 * The Way of the Otter
 * Copyright (c) 2026 SwimLikeAnOtter
 * All rights reserved.
 *
 * A roaming, timed Muddlebeet event. Independent of the terrain/imp chunks.
 */

const MUDDLER = {
    chunksPerEvent: 4,
    clearanceDelay: 4.2,
    quietRadius: 280,
    spawnDistance: 150, // Centre of the vegetable patch
    muddlerStandBack: 60, // Extra distance behind the patch centre
    arrivalTime: 1.4,
    vegetableCount: 10,
    vegetableTime: 20,
    vegetableKarma: 10,
    escapeDiscord: 10,
    vegetableHitRadius: 19,
    vegetableSpeed: 18,
    scatterRadius: 100,
    chaseTime: 20,
    chaseSpeed: 130,
    closeChaseSpeed: 30,
    closeChaseDistance: 75,
    closeChaseReleaseDistance: 95,
    closeChaseSpacing: 48,
    jinkInterval: 0.55,
    staggerJinkSpeed: 14,
    chaseHeadStart: 0.75,
    escapeDistance: 700,
    muddlerMuddlement: 1.5,
    muddlerHitRadius: 21,
    muddlerStagger: 1.1,
    muddlerKarma: 200,
    muddlerEscapeDiscord: 40,
};

let muddlerClearances = 0;
let muddlerDelay = 0;
let muddlerEvent = null;
let muddlerModels = null;
let muddlerBanner = null;

// Called only when DonkImp completes the persistent mask of a whole family.
function NotifyMuddlerChunkCleared() {
    muddlerClearances++;
    muddlerDelay = MUDDLER.clearanceDelay;
}

function MuddlerQuietAt(x, z) {
    return !woodlandImps.some(imp => imp.muddlement > 0 &&
        Math.hypot(imp.x-x, imp.z-z) < MUDDLER.quietRadius);
}

// Use the actual trailing camera and a terrain ray, not the player's sword
// direction alone. This also works on a narrow portrait phone screen.
function MuddlerVisible(x, z, height, view) {
    const yaw = view.yaw*Math.PI/180, pitch = view.pitch*Math.PI/180;
    const dx = x-view.x, dy = terrainHeight(x,z)+height-view.y, dz = z-view.z;
    const forward = dx*Math.sin(yaw)-dz*Math.cos(yaw);
    const depth = forward*Math.cos(pitch)-dy*Math.sin(pitch);
    if (depth <= 0.1 || depth > 2000) return false;
    const right = dx*Math.cos(yaw)+dz*Math.sin(yaw);
    const up = forward*Math.sin(pitch)+dy*Math.cos(pitch);
    const aspect = canvas && canvas.height ? canvas.width/canvas.height : 16/9;
    const half = depth*Math.tan(Math.PI/8);
    if (Math.abs(right) > half*aspect*.82 || Math.abs(up) > half*.83)
        return false;
    for (let i=1; i<12; i++) {
        const t=i/12;
        if (terrainHeight(view.x+dx*t,view.z+dz*t) > view.y+dy*t-2)
            return false;
    }
    return true;
}

function FindMuddlerSpawn() {
    const x=-x_location, z=-z_location;
    if (!MuddlerQuietAt(x,z)) return null;
    // Don't start an event beside the castle walls or on its steep slopes.
    if (Math.hypot(x-DARK_CASTLE.x,z-DARK_CASTLE.z)<DARK_CASTLE.radius+100)
        return null;
    const view=GetCarrotView(0);
    for (const distance of [MUDDLER.spawnDistance,75,130,55]) {
        for (const offset of [0,10,-10,20,-20,30,-30]) {
            const a=(camera_angle+offset)*Math.PI/180;
            const dx=Math.sin(a), dz=-Math.cos(a);
            const sx=x+distance*dx, sz=z+distance*dz;
            if (CastleBlocked(sx,sz) || !MuddlerQuietAt(sx,sz) ||
                !MuddlerVisible(sx,sz,28,view)) continue;

            // The patch stays in its original place. The Muddlebeet stands
            // behind it, with a shorter offset only if the terrain requires it.
            for(const fraction of [1,.75,.5]) {
                const back=MUDDLER.muddlerStandBack*fraction;
                const mx=sx+back*dx, mz=sz+back*dz;
                if(CastleBlocked(mx,mz) || !MuddlerQuietAt(mx,mz) ||
                    !MuddlerVisible(mx,mz,28,view)) continue;
                return {x:mx,z:mz,scatterX:sx,scatterZ:sz};
            }
        }
    }
    return null;
}

// Geometry is shared by all vegetables. Allocate once per encounter,
// then delete every buffer and texture on exit. No persistent creature list.
function BuildMuddlerModels() {
    const meshes=[], textures=[];
    function texture(r,g,b) {
        const t=makeColourTexture(r,g,b); textures.push(t); return t;
    }
    function mesh(m) { meshes.push(m); return m; }
    function box(x0,y0,z0,x1,y1,z1) { return mesh(OtterBox(x0,y0,z0,x1,y1,z1)); }
    function bulb(scale) {
        const rings=[[1,1],[5,5],[11,9],[17,10],[22,8],[25,3],[26,0.2]];
        const n=12, m=CarrotMesh();
        const point=([y,r],i)=>{
            const a=i*2*Math.PI/n;
            return [Math.cos(a)*r*scale,y*scale,Math.sin(a)*r*scale];
        };
        for (let k=0;k<rings.length-1;k++) for (let i=0;i<n;i++) {
            const a=point(rings[k],i), b=point(rings[k],i+1);
            const c=point(rings[k+1],i+1), d=point(rings[k+1],i);
            CarrotTriangle(m,a,d,c); CarrotTriangle(m,a,c,b);
        }
        return mesh(makeTreeBuffers(m));
    }
    const white=texture(255,246,217), ink=texture(42,19,54);
    const leaf=texture(58,190,99), brightLeaf=texture(157,221,62);
    const red=texture(194,45,77), gold=texture(255,186,45);
    const violet=texture(119,54,170), baker=texture(106,65,34);
    const colours=[red,texture(218,97,169),texture(247,177,48),
        texture(103,125,231),texture(161,196,45)];
    const smallBody=bulb(1);
    const sproutParts=[
        [box(-2,24,-2,2,34,2),leaf],
        [box(-10,27,-2,-1,31,2),brightLeaf],
        [box(1,28,-2,10,32,2),leaf],
        [box(-7,1,-5,-2,5,5),ink],[box(2,1,-5,7,5,5),ink],
        [box(-6,17,8,-1,23,10),white],[box(1,17,8,6,23,10),white],
        [box(-4,19,10,-2,22,11),ink],[box(2,19,10,4,22,11),ink],
        [box(-3,13,9,3,14,11),ink],
        [box(-4,14,9,-3,16,11),ink],[box(3,14,9,4,16,11),ink]
    ];
    // A big purple beet in a jaunty red hat, carrying a seed sack.
    const bigParts=[
        [bulb(1.65),violet],
        [box(-10,1,-8,-3,7,8),ink],[box(3,1,-8,10,7,8),ink],
        [box(-20,14,-5,-12,28,5),violet],[box(12,14,-5,20,28,5),violet],
        [box(-10,28,13,-2,36,16),white],[box(2,28,13,10,36,16),white],
        [box(-7,30,16,-3,34,17),ink],[box(3,30,16,7,34,17),ink],
        [box(-5,22,15,5,24,17),ink],
        [box(-7,24,15,-5,26,17),ink],[box(5,24,15,7,26,17),ink],
        [box(-18,38,-18,18,41,18),red],
        [box(-11,41,-11,11,52,11),red],
        [box(-11,42,-11.5,11,45,11.5),gold],
        [box(-8,12,-22,8,32,-12),baker],
        [box(-5,30,-24,5,34,-13),gold]
    ];
    return {meshes,textures,smallBody,sproutParts,bigParts,colours};
}

function ReleaseMuddlerModels() {
    if (!muddlerModels) return;
    for (const m of muddlerModels.meshes)
        for (const key of ['vertices','normals','texture','indices'])
            gl.deleteBuffer(m[key]);
    for (const t of muddlerModels.textures) gl.deleteTexture(t);
    muddlerModels=null;
}

function MuddlerNotice(text, detail='') {
    if (muddlerBanner) muddlerBanner.el.remove();
    const el=CreateComicBurst('comicArea muddlerBanner',text,detail);
    el.setAttribute('role','status');
    muddlerBanner={el,start:performance.now()};
}

function UpdateMuddlerNotice() {
    if (!muddlerBanner) return;
    const age=(performance.now()-muddlerBanner.start)/1000;
    if (age>=2.25 || gameOver) {
        muddlerBanner.el.remove(); muddlerBanner=null;
    } else muddlerBanner.el.style.opacity=Math.min(1,(2.25-age)/.35);
}

function StartMuddlerEvent(spawn) {
    if (muddlerEvent) return false;
    muddlerModels=BuildMuddlerModels();
    const heading=Math.atan2(-x_location-spawn.x,-z_location-spawn.z);
    muddlerEvent={
        phase:'arrival', remaining:MUDDLER.arrivalTime,
        muddler:{x:spawn.x,z:spawn.z,bob:0,angle:heading*180/Math.PI,
            phase:0,muddlement:MUDDLER.muddlerMuddlement,stagger:0,squaredUp:false},
        scatterX:spawn.scatterX ?? spawn.x,
        scatterZ:spawn.scatterZ ?? spawn.z,
        vegetables:[], saved:0, missed:0, headStart:0
    };
    MuddlerNotice('THE MUDDLEBEET HAS ARRIVED!','Get ready!');
    return true;
}

function SowMuddlerVegetables(event) {
    const m=event.muddler;
    // Throw the vegetables from the Muddlebeet into two staggered rings
    // centred on the original patch, not on his new, more distant position.
    const cx=event.scatterX, cz=event.scatterZ;
    const n=MUDDLER.vegetableCount;
    for(let i=0;i<n;i++){
        const inner=i<Math.ceil(n/2);
        const ringCount=inner?Math.ceil(n/2):Math.floor(n/2);
        const index=inner?i:i-Math.ceil(n/2);
        const a=(index+(inner?0:.5))*2*Math.PI/Math.max(1,ringCount);
        const r=(inner?.53:1)*MUDDLER.scatterRadius;
        let hx=cx+Math.sin(a)*r, hz=cz+Math.cos(a)*r;
        if(CastleBlocked(hx,hz)){hx=cx;hz=cz;}
        event.vegetables.push({
            x:m.x,z:m.z,originX:m.x,originZ:m.z,homeX:hx,homeZ:hz,
            scatter:0,phase:i*1.7,bob:0,angle:i*137.5,
            heading:Math.random()*2*Math.PI,colour:i%5,active:true
        });
    }
    event.phase='scramble';
    event.remaining=MUDDLER.vegetableTime;
}

function BeginMuddlerChase(event) {
    if (event.phase==='chase') return;
    event.phase='chase';
    event.remaining=MUDDLER.chaseTime;
    event.headStart=MUDDLER.chaseHeadStart;
    MuddlerNotice('HE’S MAKING A RUN FOR IT!','Catch him for '+MUDDLER.muddlerKarma+' Karma!');
}

function FinishMuddlerEvent(caught, silent=false) {
    const event=muddlerEvent;
    if (!event) return;
    muddlerEvent=null;
    muddlerDelay=Math.max(muddlerDelay,MUDDLER.clearanceDelay);
    ReleaseMuddlerModels();
    const hud=document.getElementById('muddlerHUD');
    if (hud) hud.hidden=true;
    if (muddlerBanner) {muddlerBanner.el.remove();muddlerBanner=null;}
    if (!silent) {
        if(caught) {
            PlayImpGiggle(1.25);
            MuddlerNotice('MUDDLEBEET UNMUDDLED!','+'+MUDDLER.muddlerKarma+' KARMA');
        } else {
            discord = Math.min(
                DISCORD_RULES.maximum,
                discord + MUDDLER.muddlerEscapeDiscord
            );
            MuddlerNotice('THE MUDDLEBEET ESCAPED!',
                '+' + MUDDLER.muddlerEscapeDiscord + ' DISCORD');
        }
    }
}

function UpdateMuddlerEvent(dt) {
    muddlerDelay=Math.max(0,muddlerDelay-dt);
    if (!muddlerEvent) {
        if (muddlerClearances>=MUDDLER.chunksPerEvent && muddlerDelay<=0) {
            const spawn=FindMuddlerSpawn();
            if(spawn && StartMuddlerEvent(spawn))
                muddlerClearances-=MUDDLER.chunksPerEvent;
            else muddlerDelay=.5; // Sample again when the view/area is safe.
        }
        return;
    }
    const e=muddlerEvent,m=e.muddler;
    const px=-x_location,pz=-z_location;
    e.remaining=Math.max(0,e.remaining-dt);
    m.phase+=dt*10;
    m.bob=Math.abs(Math.sin(m.phase))*(e.phase==='chase'?5:2);
    if(e.phase==='arrival'){
        m.angle=Math.atan2(px-m.x,pz-m.z)*180/Math.PI;
        if(e.remaining<=0) SowMuddlerVegetables(e);
    } else if(e.phase==='scramble'){
        for(const v of e.vegetables){
            if(!v.active) continue;
            v.phase+=dt*10;
            if(v.scatter<.65){
                v.scatter=Math.min(.65,v.scatter+dt);
                const t=v.scatter/.65;
                v.x=v.originX+(v.homeX-v.originX)*t;
                v.z=v.originZ+(v.homeZ-v.originZ)*t;
                v.bob=Math.sin(t*Math.PI)*17+Math.abs(Math.sin(v.phase))*5;
            }else{
                const dx=v.homeX-v.x,dz=v.homeZ-v.z;
                if(Math.hypot(dx,dz)>15)
                    v.heading=Math.atan2(dx,dz);
                v.heading+=Math.sin(v.phase*.37)*dt*2;
                v.x+=Math.sin(v.heading)*MUDDLER.vegetableSpeed*dt;
                v.z+=Math.cos(v.heading)*MUDDLER.vegetableSpeed*dt;
                v.bob=Math.abs(Math.sin(v.phase))*9;
                v.angle=v.heading*180/Math.PI;
            }
            // In the final second, duck visibly into the earth.
            if(e.remaining<1) v.bob-=30*(1-e.remaining);
        }
        if(e.remaining<=0){
            for(const v of e.vegetables) if(v.active){
                v.active=false;
                e.missed++;
                discord=Math.min(DISCORD_RULES.maximum,discord+MUDDLER.escapeDiscord);
            }
            BeginMuddlerChase(e);
        }
    }else{
        const distance=Math.hypot(m.x-px,m.z-pz);
        if(e.remaining<=0 || distance>MUDDLER.escapeDistance){
            FinishMuddlerEvent(false); return;
        }
        e.headStart=Math.max(0,e.headStart-dt);
        m.stagger=Math.max(0,m.stagger-dt);
        const heading=Math.atan2(m.x-px,m.z-pz);
        // Once caught, square up to the carrot and dodge sideways instead
        // of turning our back. Only resume fleeing when the player falls away.
        m.squaredUp=e.headStart<=0 && (m.stagger>0 ||
            distance<(m.squaredUp?MUDDLER.closeChaseReleaseDistance:MUDDLER.closeChaseDistance));
        if(m.squaredUp){
            const speed=m.stagger>0?MUDDLER.staggerJinkSpeed:MUDDLER.closeChaseSpeed;
            // Smoothly reverse direction every jinkInterval seconds.
            const sideways=Math.sin(m.phase*Math.PI/(10*MUDDLER.jinkInterval));
            // Keep roughly within striking distance without colliding with the player.
            const radial=Math.max(-.45,Math.min(.45,
                (MUDDLER.closeChaseSpacing-distance)/MUDDLER.closeChaseSpacing));
            for(const sign of [1,-1]){
                const nx=m.x+(Math.sin(heading)*radial+Math.cos(heading)*sideways*sign)*speed*dt;
                const nz=m.z+(Math.cos(heading)*radial-Math.sin(heading)*sideways*sign)*speed*dt;
                if(CastleBlocked(nx,nz)) continue;
                m.x=nx;m.z=nz;break;
            }
            m.angle=Math.atan2(px-m.x,pz-m.z)*180/Math.PI;
            return;
        }
        const speed=MUDDLER.chaseSpeed;
        for(const offset of [0,.55,-.55,1.1,-1.1,Math.PI]){
            const a=heading+Math.sin(m.phase*.18)*.15+offset;
            const nx=m.x+Math.sin(a)*speed*dt,nz=m.z+Math.cos(a)*speed*dt;
            if(CastleBlocked(nx,nz)) continue;
            m.x=nx;m.z=nz;m.angle=a*180/Math.PI;break;
        }
    }
}

// Same swept shinai segment and contact Set as imp combat. Called once
// for each sampled segment, but a target can only be hit once per swing.
function CheckMuddlerSegment(segment) {
    const e=muddlerEvent;
    if(!e || otterStrikePower<=0) return;
    const hit=(target,height,radius)=>{
        if(swordContacts.has(target)) return null;
        const contact=SwordSphereContact(segment,
            [target.x,terrainHeight(target.x,target.z)+target.bob+height,target.z],radius);
        if(contact) swordContacts.add(target);
        return contact;
    };
    if(e.phase==='scramble'){
        for(const v of e.vegetables){
            if(!v.active || v.scatter<.2) continue;
            const contact=hit(v,17,MUDDLER.vegetableHitRadius);
            if(!contact) continue;
            v.active=false;e.saved++;
            karma+=MUDDLER.vegetableKarma;
            PlayDonkSound(contact.leverage,1);
            ShowShockwave(...contact.point,otterStrikePower);
            const el=CreateComicBurst('karmaReward','UNMUDDLED!','+'+MUDDLER.vegetableKarma+' KARMA');
            AddComicMessage(el,{point:[v.x,terrainHeight(v.x,v.z)+34,v.z],duration:QUEST_UI.rewardDuration});
        }
        if(e.vegetables.every(v=>!v.active)) BeginMuddlerChase(e);
    }else if(e.phase==='chase' && e.headStart<=0){
        const m=e.muddler,contact=hit(m,27,MUDDLER.muddlerHitRadius);
        if(!contact) return;
        const power=otterStrikePower*(1-(discord/DISCORD_RULES.maximum)*(1-DISCORD_RULES.minimumDonkPower));
        m.muddlement=Math.max(0,m.muddlement-power);
        m.stagger=MUDDLER.muddlerStagger;
        PlayDonkSound(contact.leverage,1.3);
        ShowShockwave(...contact.point,otterStrikePower);
        if(m.muddlement===0){
            karma+=MUDDLER.muddlerKarma;
            FinishMuddlerEvent(true);
        }else {
            // A successful clunk makes him turn immediately, even mid-swing.
            m.squaredUp=true;
            m.angle=Math.atan2(-x_location-m.x,-z_location-m.z)*180/Math.PI;
            ShowImpHit(contact.point,otterStrikePower);
        }
    }
}

function DrawMuddlerActor(actor,parts,body=null,colour=null){
    movePushMatrix();
    moveTranslate([actor.x,terrainHeight(actor.x,actor.z)+actor.bob,actor.z]);
    moveRotate(actor.angle,[0,1,0]);
    if(body) DrawMesh(body,colour);
    for(const [mesh,tex] of parts) DrawMesh(mesh,tex);
    movePopMatrix();
}

function DrawMuddlerEvent(){
    if(!muddlerEvent || !muddlerModels) return;
    const e=muddlerEvent,models=muddlerModels;
    DrawMuddlerActor(e.muddler,models.bigParts);
    for(const v of e.vegetables) if(v.active)
        DrawMuddlerActor(v,models.sproutParts,models.smallBody,models.colours[v.colour]);
}

function UpdateMuddlerHUD(){
    UpdateMuddlerNotice();
    const hud=document.getElementById('muddlerHUD');
    if(!hud) return;
    const e=muddlerEvent;
    hud.hidden=!e || gameOver;
    if(hud.hidden) return;
    const clock=document.getElementById('muddlerClock');
    const label=document.getElementById('muddlerLabel');
    const detail=document.getElementById('muddlerDetail');
    const arrow=document.getElementById('muddlerArrow');
    const timer=String(Math.ceil(e.remaining));
    if(clock.textContent!==timer) clock.textContent=timer;
    const phaseLabel=e.phase==='chase'?'CATCH THE MUDDLEBEET!':
        e.phase==='arrival'?'GET READY!':'UNMUDDLE THE VEGETABLES!';
    if(label.textContent!==phaseLabel) label.textContent=phaseLabel;
    const count=e.phase==='chase'?MUDDLER.muddlerKarma+' Karma bounty':
        e.phase==='arrival'?'The Muddlebeet is sowing Discord!':
        e.saved+' / '+MUDDLER.vegetableCount+' saved';
    if(detail.textContent!==count) detail.textContent=count;
    hud.classList.toggle('urgent',e.remaining<=5&&e.phase!=='arrival');
    // A small directional arrow helps locate the nearest remaining
    // vegetable or the fleeing Muddlebeet, even after turning the camera.
    const px=-x_location,pz=-z_location;
    let target=e.muddler;
    if(e.phase==='scramble'){
        let distance=Infinity;
        for(const v of e.vegetables) if(v.active){
            const d=Math.hypot(v.x-px,v.z-pz);
            if(d<distance){distance=d;target=v;}
        }
    }
    const angle=Math.atan2(target.x-px,-(target.z-pz))*180/Math.PI-camera_angle;
    arrow.style.transform='rotate('+angle+'deg)';
}
