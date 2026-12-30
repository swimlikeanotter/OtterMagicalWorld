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
 * Third-person carrot prototype.
 * The world and gameplay coordinates still describe the player, not the camera.
 */

const CARROT = {
    height: 36,
    swordHeight: 30,
    swordPitch: 0,
    cameraDistance: 150,
    cameraTargetHeight: 30,
    cameraLead: 16,
    cameraSide: 26,
    cameraMinPitch: 12,
    cameraMaxPitch: 45,
    cameraClearance: 10
};

// Big impacts are deliberately infrequent, and the player gets a fair
// chance to recover. All timings are in seconds.
const CARROT_KNOCKDOWN = {
    minimumImpact: 140,
    extraDiscord: 2,
    slideDistance: 80,
    fallDuration: 0.32,
    downDuration: 0.55,
    riseDuration: 0.48,
    recoveryGrace: 0.85,
    cooldown: 6.0
};

let carrotKnockdown = null;
let carrotRecoveryGrace = 0;
let carrotKnockdownCooldown = 0;

function CarrotKnockdownActive() {
    return carrotKnockdown !== null;
}

function CarrotKnockdownProtected() {
    return CarrotKnockdownActive() || carrotRecoveryGrace > 0;
}

function SetCarrotKnockdownButton(down) {
    const button = document.getElementById('touchStrike');
    if (button) button.disabled = down;
    const status = document.getElementById('touchStrikeStatus');
    if (status) status.textContent = down ? 'Getting up…' : 'Ready';
}

function ResetCarrotKnockdown() {
    const wasDown = CarrotKnockdownActive();
    carrotKnockdown = null;
    carrotRecoveryGrace = 0;
    carrotKnockdownCooldown = 0;
    if (wasDown) SetCarrotKnockdownButton(false);
}

function KnockDownCarrot(imp, px, pz, impact) {
    const rules = CARROT_KNOCKDOWN;
    if (impact < rules.minimumImpact || CarrotKnockdownProtected() ||
        carrotKnockdownCooldown > 0 || gameOver) return false;

    let dx = px-imp.x, dz = pz-imp.z;
    const distance = Math.hypot(dx,dz);
    if (distance < 0.001) {
        const yaw = camera_angle*Math.PI/180;
        dx = -Math.sin(yaw); dz = Math.cos(yaw);
    } else {
        dx /= distance; dz /= distance;
    }

    carrotKnockdown = {
        elapsed:0, slid:0, dx,dz,
        startYaw:camera_angle,
        // Local -Z is forward, so face the charging imp and fall away.
        impactYaw:Math.atan2(-dx,dz)*180/Math.PI
    };
    carrotStride = carrotWalking = 0;
    player_rotation_speed = 0;
    otterChargeInput = null;
    StopOtterCharge();
    SetCarrotKnockdownButton(true);
    return true;
}

function UpdateCarrotKnockdown(dt) {
    const rules = CARROT_KNOCKDOWN;
    if (!carrotKnockdown) {
        carrotRecoveryGrace = Math.max(0,carrotRecoveryGrace-dt);
        carrotKnockdownCooldown = Math.max(0,carrotKnockdownCooldown-dt);
        return;
    }
    const k = carrotKnockdown;
    k.elapsed += dt;
    const u = Math.max(0, Math.min(1,
        (k.elapsed - rules.fallDuration) / rules.downDuration
    ));
    const desired = rules.slideDistance*(1-(1-u)**2);
    const travel = desired-k.slid;
    k.slid = desired;

    // The body actually moves with the camera; do not slide through masonry.
    const samples = Math.max(1,Math.ceil(travel/2));
    for (let i=0;i<samples;i++) {
        const nx=-x_location+k.dx*travel/samples;
        const nz=-z_location+k.dz*travel/samples;
        if (CastleBlocked(nx,nz)) break;
        x_location=-nx; z_location=-nz;
    }

    if (k.elapsed >= rules.fallDuration+rules.downDuration+rules.riseDuration) {
        carrotKnockdown = null;
        carrotRecoveryGrace = rules.recoveryGrace;
        carrotKnockdownCooldown = rules.cooldown;
        SetCarrotKnockdownButton(false);
    }
}

function GetCarrotKnockdownPose() {
    if (!carrotKnockdown) return null;
    const k=carrotKnockdown, rules=CARROT_KNOCKDOWN;
    const mixYaw=(a,b,t)=>a+(((b-a+540)%360)-180)*t;
    if (k.elapsed < rules.fallDuration) {
        const t=Math.min(1,k.elapsed/rules.fallDuration);
        const eased=1-(1-t)**2;
        return {pitch:90*eased, yaw:mixYaw(k.startYaw,k.impactYaw,eased)};
    }
    const rising=k.elapsed-rules.fallDuration-rules.downDuration;
    if (rising <= 0) return {pitch:90,yaw:k.impactYaw};
    const t=Math.min(1,rising/rules.riseDuration);
    const eased=t*t*(3-2*t);
    return {pitch:90*(1-eased),yaw:mixYaw(k.impactYaw,camera_angle,eased)};
}

let carrotParts = [];
let carrotBoot = null;
let carrotBootTexture = null;
let carrotLeg = null;
let carrotLegTexture = null;
let carrotStride = 0;
let carrotWalking = 0;

// A faceted, upright carrot root. Local -Z is forward, just like the sword.
function CarrotRoot() {
    const rings = [[5,0.7],[9,2.2],[14,3.6],[20,5.1],
                   [26,6.4],[31,7.1],[34,6.4],[36,3.1]];
    const sides = 12;
    const mesh = CarrotMesh();
    const point = ([y,r],i) => {
        const a = 2*Math.PI*i/sides;
        return [r*Math.cos(a),y,r*Math.sin(a)];
    };
    for (let k=0;k<rings.length-1;k++) {
        for (let i=0;i<sides;i++) {
            const a=point(rings[k],i), b=point(rings[k],i+1);
            const c=point(rings[k+1],i+1), d=point(rings[k+1],i);
            // Outward winding for bright, faceted orange surfaces.
            CarrotTriangle(mesh,a,d,c);
            CarrotTriangle(mesh,a,c,b);
        }
    }
    for (let i=0;i<sides;i++) {
        CarrotTriangle(mesh,[0,5,0],point(rings[0],i),point(rings[0],i+1));
        CarrotTriangle(mesh,[0,36,0],point(rings.at(-1),i+1),point(rings.at(-1),i));
    }
    return makeTreeBuffers(mesh);
}

function CarrotMesh() {
    return {vertices:[],normals:[],textureCoordinates:[],indices:[]};
}

function CarrotTriangle(mesh,a,b,c) {
    const u=b.map((v,i)=>v-a[i]), v=c.map((n,i)=>n-a[i]);
    const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const mag=Math.hypot(...normal);
    if (mag<0.00001) return;
    const start=mesh.vertices.length/3;
    for (const p of [a,b,c]) {
        mesh.vertices.push(...p);
        mesh.normals.push(...normal.map(n=>n/mag));
        mesh.textureCoordinates.push(0,0);
    }
    mesh.indices.push(start,start+1,start+2);
}

// Thick folded leaves, each with two visible green facets.
function CarrotLeaf(mesh, angle, height, spread, width) {
    const out=[Math.cos(angle),0,Math.sin(angle)];
    const across=[-out[2],0,out[0]];
    const p=(r,y,w=0)=>[r*out[0]+w*across[0],y,r*out[2]+w*across[2]];
    const start=p(1,34);
    const mid=p(spread*0.55,36+height*0.57);
    const left=p(spread*0.46,36+height*0.50,-width);
    const right=p(spread*0.46,36+height*0.50,width);
    const tip=p(spread,36+height);
    const back=p(spread*0.31,36+height*0.52);
    for (const [a,b,c] of [[start,left,mid],[left,tip,mid],
                           [start,mid,right],[mid,tip,right],
                           [start,back,left],[back,tip,left],
                           [start,right,back],[right,tip,back]]) {
        CarrotTriangle(mesh,a,b,c);
    }
}

// Fine, short root-grooves around several facets of the carrot.
function CarrotGrooves() {
    const mesh=CarrotMesh();
    for (const [y,r,angle] of [[12,3.04,0.5],[18,4.65,2.6],[24,6.04,1.35],
                               [29,6.88,0.65],[27,6.6,3.85],[32,6.99,5.0]]) {
        // A narrow curved marking following the surface (not a floating band).
        const p=(a,h)=>[(r+0.045)*Math.cos(a),y+h,(r+0.045)*Math.sin(a)];
        for (let j=0;j<5;j++) {
            const a=angle-0.36+j*0.144, b=a+0.144;
            const w=0.18*Math.sin(Math.PI*(j+0.5)/5);
            CarrotTriangle(mesh,p(a,-w),p(a,w),p(b,w));
            CarrotTriangle(mesh,p(a,-w),p(b,w),p(b,-w));
        }
    }
    return makeTreeBuffers(mesh);
}

function InitCarrot() {
    const orange=makeColourTexture(255,132,33);
    const groove=makeColourTexture(208,83,17);
    const green=makeColourTexture(53,153,52);
    const lightGreen=makeColourTexture(103,187,58);
    const white=makeColourTexture(255,246,213);
    const dark=makeColourTexture(37,31,26);
    const foliage=CarrotMesh(), brightFoliage=CarrotMesh();
    CarrotLeaf(foliage,0.3,13,8,2.0);
    CarrotLeaf(brightFoliage,1.55,17,5,1.8);
    CarrotLeaf(foliage,2.75,12,9,2.3);
    CarrotLeaf(brightFoliage,3.9,15,6,2.1);
    CarrotLeaf(foliage,5.15,11,9,2.0);
    carrotParts=[
        [CarrotRoot(),orange], [CarrotGrooves(),groove],
        [makeTreeBuffers(foliage),green],[makeTreeBuffers(brightFoliage),lightGreen],
        // Little face on the front, there for future camera/orbit views.
        [OtterBox(-3.9,26.4,-6.4,-1.4,29.1,-5.5),white],
        [OtterBox(1.4,26.4,-6.4,3.9,29.1,-5.5),white],
        [OtterBox(-3.2,27,-6.65,-2.0,28.5,-6.2),dark],
        [OtterBox(2.0,27,-6.65,3.2,28.5,-6.2),dark],
        [OtterBox(-1.3,23.8,-6.12,1.3,24.5,-5.7),dark]
    ];
    carrotBoot=OtterBox(-1.75,0,-3.1,1.75,3.2,1.8);
    carrotBootTexture=dark;
    carrotLeg=OtterBox(-0.85,0,-0.85,0.85,1,0.85);
    carrotLegTexture=orange;
}

function UpdateCarrotWalk(dt,distance) {
    const moving=distance>0.002;
    carrotWalking+=( (moving?1:0)-carrotWalking )*Math.min(1,dt*12);
    if (moving) carrotStride=(carrotStride+distance*0.11)%(2*Math.PI);
}

// Player position and facing remain the authoritative gameplay coordinates.
function GetCarrotSwordFrame() {
    const x=-x_location, z=-z_location;
    return {x,y:terrainHeight(x,z)+CARROT.swordHeight,z,
            yaw:camera_angle,pitch:CARROT.swordPitch};
}

function DrawCarrot() {
    const frame=GetCarrotSwordFrame();
    const ground=frame.y-CARROT.swordHeight;
    movePushMatrix();
    moveTranslate([frame.x,ground,frame.z]);
    const fallen=GetCarrotKnockdownPose();
    moveRotate(-(fallen ? fallen.yaw : frame.yaw),[0,1,0]);

    if (fallen) {
        // Rotate the entire carrot (including the shinai) about its middle.
        // The support height shrinks as it tips flat onto its back.
        const rad=fallen.pitch*Math.PI/180;
        const pivot=25;
        const support=pivot*Math.cos(rad)+9*Math.sin(rad);
        moveTranslate([0,support,0]);
        moveRotate(fallen.pitch,[1,0,0]);
        moveTranslate([0,-pivot,0]);
    }

    const striking = otterStrikeElapsed >= 0;
    const torso = OtterBodyMatrix(otterStrikeElapsed);
    // Feet are independent of the torso. One steps ahead; the rear
    // foot pushes off and follows, while the body leans over the front.
    for (const side of [-1,1]) {
        const step=Math.sin(carrotStride)*side*carrotWalking;
        const walk=[side*2.3,Math.max(0,step)*1.5,step*3.0];
        let foot=walk, footPitch=step*12;
        if (striking) {
            const planted=OtterStrikeFoot(side,otterStrikeElapsed);
            // Ease from the walking stance at the start and back into
            // it during the last part of the recovery.
            const blend=OtterEase(otterStrikeElapsed,0,0.10) *
                        (1-OtterEase(otterStrikeElapsed,0.76,OTTER_STRIKE_DURATION));
            const posed=[planted.x,planted.y,planted.z];
            foot=walk.map((v,i)=>v+(posed[i]-v)*blend);
            footPitch+=(planted.pitch-footPitch)*blend;
        }
        const yaw=-frame.yaw*Math.PI/180;
        const footX=frame.x+foot[0]*Math.cos(yaw)+foot[2]*Math.sin(yaw);
        const footZ=frame.z-foot[0]*Math.sin(yaw)+foot[2]*Math.cos(yaw);
        // A fallen carrot is one rigid pose, not walking on rotated feet.
        if (!fallen) foot[1]+=terrainHeight(footX,footZ)-ground;

        const ankle=[foot[0],foot[1]+2.7,foot[2]];
        const hip=OtterTransformPoint(torso,[side*1.25,9,0]);
        const d=hip.map((v,i)=>v-ankle[i]);
        const len=Math.hypot(...d);
        if (len>0.001) {
            const y=d.map(v=>v/len);
            const axis=[y[1],-y[0],0];
            const mag=Math.hypot(...axis);
            const x=mag>0.00001 ? axis.map(v=>v/mag):[1,0,0];
            const z=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
            movePushMatrix();
            movementMatrix=multiplyMatrices(movementMatrix,[
                [x[0],d[0],z[0],ankle[0]],[x[1],d[1],z[1],ankle[1]],
                [x[2],d[2],z[2],ankle[2]],[0,0,0,1]
            ]);
            DrawMesh(carrotLeg,carrotLegTexture);
            movePopMatrix();
        }
        movePushMatrix();
        moveTranslate(foot);
        moveRotate(footPitch,[1,0,0]);
        DrawMesh(carrotBoot,carrotBootTexture);
        movePopMatrix();
    }

    // Body and arms rotate around the hips, with the sword bolted to
    // exactly the same transform used by GetOtterSwordSegment().
    movementMatrix=multiplyMatrices(movementMatrix,torso);
    for (const [mesh,texture] of carrotParts) DrawMesh(mesh,texture);

    // World-space weapon: exactly the same local-to-world transformation used
    // by GetOtterSwordSegment for the hit test. No depth-buffer reset.
    moveTranslate([0,CARROT.swordHeight,0]);
    moveRotate(-frame.pitch,[1,0,0]);
    DrawOtterStance();
    movePopMatrix();
}

// A trailing camera. Pitch controls viewing angle, not the physical sword.
function GetCarrotView(dt) {
    const x=-x_location, z=-z_location, ground=terrainHeight(x,z);
    const yaw=camera_angle*Math.PI/180;
    const pitch=y_camera_angle*Math.PI/180;
    const fx=Math.sin(yaw), fz=-Math.cos(yaw);
    const rx=Math.cos(yaw), rz=Math.sin(yaw);
    // Look parallel to the carrot but from its right shoulder, so the
    // wooden sword does not disappear behind the carrot’s leafy silhouette.
    const aspect=canvas && canvas.height ? canvas.width/canvas.height : 16/9;
    let side=CARROT.cameraSide*Math.min(1,aspect/(16/9));
    // Keep the carrot in frame on portrait phones and avoid pushing a
    // lateral camera into a nearby castle wall.
    for(let d=3;d<=side;d+=3) {
        if(CastleBlocked(x+rx*d,z+rz*d)) { side=Math.max(0,d-5);break; }
    }
    const target={x:x+fx*CARROT.cameraLead+rx*side,y:ground+CARROT.cameraTargetHeight,
                  z:z+fz*CARROT.cameraLead+rz*side};
    const desired=CARROT.cameraDistance*Math.cos(pitch);
    let horizontal=desired;
    // Shorten the boom if castle masonry is between player and camera.
    // Otherwise, visibility around the castle would be poor from third person.
    const behind=Math.max(0,desired-CARROT.cameraLead);
    for (let d=5;d<=behind;d+=5) {
        if (CastleBlocked(x+rx*side-fx*d,z+rz*side-fz*d)) {
            horizontal=Math.max(CARROT.cameraLead+1,CARROT.cameraLead+d-7);
            break;
        }
    }
    const eyeX=target.x-fx*horizontal, eyeZ=target.z-fz*horizontal;
    let eyeY=target.y+horizontal*Math.tan(pitch);
    // If the castle forces the eye close, lift it rather than zooming right
    // into the character. The view temporarily becomes more overhead.
    if(horizontal<desired) {
        eyeY=Math.max(eyeY,target.y+0.75*Math.sqrt(
            Math.max(0,CARROT.cameraDistance**2-horizontal**2)));
    }
    // Raise the eye above rising terrain along the camera ray.
    for (let i=1;i<=12;i++) {
        const t=i/12;
        const sx=target.x+(eyeX-target.x)*t, sz=target.z+(eyeZ-target.z)*t;
        const clearance=terrainHeight(sx,sz)+CARROT.cameraClearance;
        eyeY=Math.max(eyeY,target.y+(clearance-target.y)/t);
    }
    // Check visibility of the actual carrot as well as the look target.
    for (let i=1;i<=8;i++) {
        const t=i/8;
        const chest=ground+CARROT.swordHeight;
        const sx=x+(eyeX-x)*t,sz=z+(eyeZ-z)*t;
        eyeY=Math.max(eyeY,chest+(terrainHeight(sx,sz)+CARROT.cameraClearance-chest)/t);
    }
    eyeY+=GetCameraJolt(dt);
    return {x:eyeX,y:eyeY,z:eyeZ,
            pitch:Math.atan2(eyeY-target.y,horizontal)*180/Math.PI,
            yaw:camera_angle};
}
