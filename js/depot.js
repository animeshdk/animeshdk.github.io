import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createYardDrone } from './yard-drone.js';

export async function prepareDepot() {
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('gl');
  const cardEl = document.getElementById('card');
  const cardContent = cardEl.querySelector('.card-content');
  const root = document.documentElement;

  /* ---------- content ---------- */
  const C = {
    navy:'#1F2E5C', mustard:'#E0A93B', ivory:'#F2EBDD', sky:'#8FC3E6', inside:'#1A1D2B'
  };
  const CONTAINERS = [
    { id:'process', label:['RESEARCH'], color:C.ivory, ink:C.navy, size:'std',
      pos:[330,610,15], rot:[0.18,-0.25,0.14],
      card:{eb:'04 / VIRGINIA TECH GRA', h:'Lamb-wave <em>dynamics.</em>', p:'Automated Abaqus/Explicit &amp; Python pipeline modeling A0/S0 mode conversion across 9 alignments and 11 thickness ratios (2:1–3:1).'} },
    { id:'do', label:['WHAT','I DO'], color:C.navy, ink:'#FFFFFF', size:'hero',
      pos:[680,620,0], rot:[0.14,0.04,0],
      card:{eb:'02 / WHAT I DO &amp; WORK', h:'Structural <em>CAE &amp; Work.</em>', chips:['Transient Dynamics','Modal &amp; Vibration FEA','Topology Optimization (-32% Mass)','Guided Waves'], cta:{href:'#engineering-shelf', text:'Browse the Engineering Shelf ↓'}} },
    { id:'about', label:['ABOUT','ME'], color:C.mustard, ink:'#FFFFFF', size:'cube',
      pos:[555,492,-5], rot:[0.16,0.18,0],
      card:{eb:'01 / HELLO', h:'Hi, I’m <em>Animesh.</em>', p:'M.S. Aerospace Engineering student at Virginia Tech (GPA 3.77) specializing in structural dynamics, FEA, and computational mechanics.'} },
    { id:'kit', label:['TOOL','KIT'], color:C.sky, ink:'#FFFFFF', size:'cube',
      pos:[775,492,-5], rot:[0.16,-0.15,0],
      card:{eb:'05 / TOOL KIT', h:'Solvers &amp; <em>code.</em>', chips:['Abaqus','ANSYS Mechanical','HyperMesh','LS-DYNA','Python','MATLAB','SOLIDWORKS']} },
    { id:'hello', label:['SAY','HELLO'], color:C.sky, ink:'#FFFFFF', size:'std',
      pos:[1015,500,-15], rot:[0.18,-0.22,-0.16],
      card:{eb:'07 / SAY HELLO', h:'Let’s <em>connect.</em>', p:'Blacksburg, VA · STEM OPT eligible.', mail:'animeshdk@vt.edu', links:[['LinkedIn','https://www.linkedin.com/in/animeshkulkarni']]} },
    { id:'archive', label:['PAPERS'], color:C.mustard, ink:'#FFFFFF', size:'std',
      pos:[1055,635,35], rot:[0.16,-0.28,-0.12], grabZ:42,
      card:{eb:'06 / PUBLICATIONS', h:'Published <em>work.</em>', p:'APS DFD 2025 (Supercooled Droplet Impacts) &amp; ICCET 2023 (Ultra-High-Speed Rotor Stress &amp; Ti-6Al-4V Optimization).'} },
  ];
  // Keep the requested poses and give the tilted crates clearance at their corners.
  const SIZES = { std:{L:252,H:104,D:104}, hero:{L:404,H:158,D:140}, cube:{L:142,H:89,D:112} };
  const FLOOR_Y = -742;

  /* ---------- renderer ---------- */
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 10, 20000);
  const PITCH = THREE.MathUtils.degToRad(8);
  const yardDrone = createYardDrone(scene,camera,stage,REDUCED);

  scene.add(new THREE.AmbientLight(0xffffff, 2.2), new THREE.HemisphereLight(0xffffff, 0xd27a5e, .22));
  const sun = new THREE.DirectionalLight(0xfffaf4, .78);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xffe6d8, .35);
  scene.add(fill, fill.target);

  /* shadow catchers: floor under the pile + the page behind it */
  // floor shadows stop at the top of the giant word, so the cream letters never get a grey smear
  const floorMat = new THREE.ShadowMaterial({opacity:.22});
  const shadowCut = {value:0}, shadowFade = {value:12};
  floorMat.onBeforeCompile = sh=>{
    sh.uniforms.uCut=shadowCut; sh.uniforms.uFade=shadowFade;
    sh.fragmentShader = 'uniform float uCut; uniform float uFade;\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.a *= smoothstep(uCut, uCut + uFade, gl_FragCoord.y);\n#include <tonemapping_fragment>');
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000,3000), floorMat);
  floor.rotation.x = -Math.PI/2; floor.receiveShadow = true; scene.add(floor);
  const wall = new THREE.Object3D(); // (no shadows on the page itself; the mockup keeps it clean)

  /* ---------- corrugation normal map ---------- */
  function corrugation(){
    const w=64,h=4,cv=document.createElement('canvas'); cv.width=w; cv.height=h;
    const x=cv.getContext('2d'), img=x.createImageData(w,h);
    for(let i=0;i<w;i++){
      const a=i/w*Math.PI*2, nx=Math.cos(a)*.62, nz=Math.sqrt(1-nx*nx);
      for(let j=0;j<h;j++){const k=(j*w+i)*4; img.data[k]=(nx*.5+.5)*255; img.data[k+1]=128; img.data[k+2]=nz*255; img.data[k+3]=255;}
    }
    x.putImageData(img,0,0);
    const t=new THREE.CanvasTexture(cv); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.colorSpace=THREE.NoColorSpace; return t;
  }
  const CORR = corrugation();
  const RIDGE = 10; // design px per ridge
  const matCache = new Map();
  function paint(color, uLen, horizontal=false){
    const key=color+'|'+Math.round(uLen)+'|'+horizontal;
    if(matCache.has(key)) return matCache.get(key);
    const n=CORR.clone(); n.needsUpdate=true;
    if(horizontal){ n.rotation=Math.PI/2; n.center.set(.5,.5); }
    n.repeat.set(Math.max(1,Math.round(uLen/RIDGE)),1);
    const m=new THREE.MeshStandardMaterial({color, roughness:.6, metalness:0, normalMap:n, normalScale:new THREE.Vector2(.55,.55)});
    matCache.set(key,m); return m;
  }
  const plain = (color,r=.5)=>new THREE.MeshStandardMaterial({color,roughness:r,metalness:.1});

  /* box with per-face materials: order +x,-x,+y,-y,+z,-z */
  function slab(w,h,d,mats){
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mats);
    m.castShadow=true; m.receiveShadow=true; return m;
  }

  /* ---------- label texture ---------- */
  function labelTexture(lines, ink, L, H){
    const cw=1024, ch=Math.round(1024*H/L), cv=document.createElement('canvas');
    cv.width=cw; cv.height=ch; const x=cv.getContext('2d');
    let fs = ch*(lines.length>1?.27:.3);
    const font = s=>`900 ${s}px "Archivo X"`;
    x.font=font(fs);
    const maxW = cw*.82;
    const widest = Math.max(...lines.map(l=>x.measureText(l).width));
    if(widest>maxW){ fs*=maxW/widest; x.font=font(fs); }
    x.fillStyle=ink; x.textBaseline='alphabetic';
    const lh=fs*.9, total=lh*lines.length, top=(ch-total)/2+fs*.76;
    lines.forEach((l,i)=>x.fillText(l, cw*.075, top+i*lh));
    const t=new THREE.CanvasTexture(cv); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; return t;
  }

  /* ---------- container ---------- */
  function makeContainer(def){
    const {L,H,D}=SIZES[def.size]; const T=4;
    const g=new THREE.Group();
    const out=def.color, inn=C.inside;
    const oL=paint(out,L), oD=paint(out,D), oLh=paint(out,L,true);
    const iL=paint(inn,L), iD=paint(inn,D), iLh=paint(inn,L,true);
    const flat=plain(out,.55);
    // back wall (+z face is inside)
    const back=slab(L,H,T,[flat,flat,flat,flat,iL,oL]); back.position.z=-D/2+T/2; g.add(back);
    // roof (-y inside) and floor (+y inside)
    const roof=slab(L,T,D,[flat,flat,oLh,iLh,flat,flat]); roof.position.y=H/2-T/2; g.add(roof);
    const flr=slab(L,T,D,[flat,flat,iLh,oLh,flat,flat]); flr.position.y=-H/2+T/2; g.add(flr);
    // ends
    const endL=slab(T,H,D,[iD,oD,flat,flat,flat,flat]); endL.position.x=-L/2+T/2; g.add(endL);
    const endR=slab(T,H,D,[oD,iD,flat,flat,flat,flat]); endR.position.x=L/2-T/2; g.add(endR);
    // frame: corner posts + rails (slightly proud)
    const fr=plain(new THREE.Color(out).multiplyScalar(.9).getStyle(),.45), F=7;
    for(const sx of [-1,1]) for(const sz of [-1,1]){
      const p=slab(F,H+1,F,fr); p.position.set(sx*(L/2-F/2+.5),0,sz*(D/2-F/2+.5)); g.add(p);
    }
    for(const sy of [-1,1]) for(const sz of [-1,1]){
      const r=slab(L+1,F,F,fr); r.position.set(0,sy*(H/2-F/2+.5),sz*(D/2-F/2+.5)); g.add(r);
    }
    for(const sx of [-1,1]) for(const sy of [-1,1]){
      const r=slab(F,F,D+1,fr); r.position.set(sx*(L/2-F/2+.5),sy*(H/2-F/2+.5),0); g.add(r);
    }
    // doors: two half-panels on the front, hinged at the outer corners
    const dW=L/2-F, dH=H-2*F;
    const doorMat=paint(out,dW);
    const mkDoor=side=>{
      const pivot=new THREE.Group(); pivot.position.set(side*(L/2-F),0,D/2-F/2);
      const panel=slab(dW,dH,T,doorMat); panel.position.set(-side*dW/2,0,0); pivot.add(panel);
      // lock bars on both faces
      const barM=plain('#d8d3cb',.4);
      for(const f of [.32,.72]){ for(const z of [-T/2-1.6]){
        const b=new THREE.Mesh(new THREE.CylinderGeometry(1.4,1.4,dH*.92,8),barM); b.position.set(-side*dW*f,0,z); b.castShadow=true; pivot.add(b);
      }}
      g.add(pivot); return pivot;
    };
    const doorL=mkDoor(-1), doorR=mkDoor(1);
    // label decal across the closed front
    const lt=labelTexture(def.label, def.ink, L, H);
    const label=new THREE.Mesh(new THREE.PlaneGeometry(L-2*F, H-2*F), new THREE.MeshStandardMaterial({map:lt, transparent:true, roughness:.6, metalness:0, polygonOffset:true, polygonOffsetFactor:-2}));
    label.position.z=D/2-F/2+T/2+2.2; g.add(label);

    g.traverse(o=>{ o.userData.box=def; });
    const localBounds=new THREE.Box3().setFromObject(g);
    const homeP=new THREE.Vector3(def.pos[0],-def.pos[1],def.pos[2]);
    const homeQ=new THREE.Quaternion().setFromEuler(new THREE.Euler(def.rot[0],def.rot[1],def.rot[2],'XYZ'));
    g.position.copy(homeP); g.quaternion.copy(homeQ);
    Object.assign(def,{g,L,H,D,F,T,doorL,doorR,labelMesh:label,localBounds,homeP,homeQ,
      openP:new THREE.Vector3(),openScale:new THREE.Vector3(),open:0});
    scene.add(g); return def;
  }

  /* ---------- crane: rail, trolley, cable, spreader ---------- */
  const crane = new THREE.Group(); scene.add(crane);
  const steel = plain('#E4E1DC',.38);
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(6.5,6.5,9000,24), steel);
  rail.rotation.z=Math.PI/2; crane.add(rail);
  const bolts=new THREE.InstancedMesh(new THREE.SphereGeometry(2.2,10,8), plain('#9b968f',.5), 140);
  crane.add(bolts);
  const trolley=new THREE.Group(); crane.add(trolley);
  { const body=new THREE.Mesh(new RoundedBoxGeometry(62,30,30,4,7), steel); body.castShadow=true; trolley.add(body);
    for(const s of [-1,1]){ const w=new THREE.Mesh(new THREE.CylinderGeometry(6,6,32,16), plain('#bdb8b0',.4)); w.rotation.x=Math.PI/2; w.position.set(s*17,2,0); trolley.add(w); }
    const hub=new THREE.Mesh(new RoundedBoxGeometry(22,16,20,3,4), steel); hub.position.y=-22; trolley.add(hub);
  }
  const cable=new THREE.Mesh(new THREE.CylinderGeometry(2.4,2.4,1,10), plain('#d9d6d0',.35)); crane.add(cable);
  const spreader=new THREE.Group(); crane.add(spreader);
  { const plate=new THREE.Mesh(new RoundedBoxGeometry(58,22,30,3,6), steel); plate.position.y=11; plate.castShadow=true; spreader.add(plate);
    const knob=new THREE.Mesh(new THREE.CylinderGeometry(7,7,32,18), plain('#cfcac2',.35)); knob.rotation.x=Math.PI/2; knob.position.y=11; knob.position.z=1; spreader.add(knob);
    const arm=new THREE.Mesh(new THREE.BoxGeometry(90,6,10), steel); arm.position.y=2; arm.castShadow=true; spreader.add(arm);
  }
  const SPREADER_H=24, TROLLEY_DROP=31;

  /* ---------- layout (design 1440x900 → screen) ---------- */
  const V={vw:0,vh:0,k:1,tx:0,ty:0,railY:73,portrait:false};
  const toWorld=(sx,sy)=>new THREE.Vector3((sx-V.tx)/V.k, -(sy-V.ty)/V.k, 0);

  function layoutFlight(railScreen) {
    // Project the home poses, so the drone stays above the pile even when a crate is lifted.
    const point=new THREE.Vector3();
    let pileTop=V.vh;
    for(const b of CONTAINERS){
      for(const x of [-b.L/2,b.L/2]) for(const y of [-b.H/2,b.H/2]) for(const z of [-b.D/2,b.D/2]){
        point.set(x,y,z).applyQuaternion(b.homeQ).add(b.homeP).project(camera);
        pileTop=Math.min(pileTop, (1-point.y)*V.vh/2);
      }
    }
    yardDrone.layout(V.vw,V.vh,railScreen,pileTop,1/V.k);
  }

  function openDimensions(box,vw,vh,railScreen,portrait) {
    const headroom=Math.min(35,Math.max(15,vh*.035));
    const widthLimit=vw*(portrait?.91:.78);
    const ratio=box.size==='cube'?1.6:box.size==='hero'?2.35:2;
    const height=Math.min(vh*.52,Math.max(40,vh-railScreen-headroom-12),Math.max(190,widthLimit/ratio));
    const width=Math.min(widthLimit,height*(box.size==='cube'?2.5:3.35));
    // Leave enough room for the open doors, even when the walls fill most of the viewport.
    const doorWidth=width*(.5-box.F/box.L);
    const doorRoom=Math.max(0,(vw*.92-width)/2);
    const doorAngle=Math.min(portrait?98:122,90+Math.asin(Math.min(1,doorRoom/doorWidth))*180/Math.PI);
    return {width,height,doorAngle,centerY:railScreen+headroom+height/2};
  }

  const INSPECTION_Z=280, PILE_CLEARANCE=40;
  let pileFrontZ;

  function frameInFrontOfPile(b,cameraPosition,frontZ) {
    const oldBackZ=b.openP.z+b.localBounds.min.z*b.openScale.z;
    const centerRatio=(cameraPosition.z-INSPECTION_Z)/(cameraPosition.z-b.openP.z);
    const backRatio=(cameraPosition.z-frontZ-PILE_CLEARANCE)/(cameraPosition.z-oldBackZ);
    const ratio=Math.min(1,centerRatio,backRatio);
    // Moving and shrinking about the camera preserves the projected wall, doors, and text area.
    b.openP.lerpVectors(cameraPosition,b.openP,ratio);
    b.openScale.multiplyScalar(ratio);
  }

  function layout(){
    const vw=stage.clientWidth, vh=stage.clientHeight; V.vw=vw; V.vh=vh;
    V.portrait = vw/vh < 1.05;
    const kL=Math.min(vw/1440, vh/900);
    const n = V.portrait ? Math.min(1, Math.max(.62, vw/560)) : Math.max(.62, kL);
    root.style.setProperty('--n', n+'px');

    // the giant word fills the width and sits on the bottom edge
    const w=document.getElementById('word');
    const fsProbe=200; w.style.fontSize=fsProbe+'px';
    const ww=w.getBoundingClientRect().width||1;
    const fs=fsProbe*(vw*1.005)/ww;
    root.style.setProperty('--wordFS', fs+'px');
    root.style.setProperty('--wordX', (-vw*.004)+'px');
    // put the baseline 35 design px above the bottom edge (mockup: cap top 711, baseline 865)
    const mc=document.createElement('canvas').getContext('2d');
    mc.font=`900 ${fs}px "Archivo X"`;
    const mt=mc.measureText("PROJECTS");
    const fA=mt.fontBoundingBoxAscent, fD=mt.fontBoundingBoxDescent, cap=mt.actualBoundingBoxAscent;
    const baseFromBoxBottom=(fs-(fA+fD))/2+fD;
    const baseGap = V.portrait ? 34*n : 35*kL;
    root.style.setProperty('--wordB', (baseGap-baseFromBoxBottom)+'px');
    root.style.setProperty('--wordH', (baseGap+cap+40)+'px');
    V.wordTop = vh-baseGap-cap;
    w.style.fontSize='';

    // design frame (1440x900) → screen
    if(!V.portrait){
      V.k=kL; V.tx=(vw-1440*V.k)/2; V.ty=vh-900*V.k;
    }else{
      // narrow screens: a tighter pile, bigger, resting on the word like the mockup
      V.k=vw/1130; V.tx=vw/2-768*V.k; V.ty=V.wordTop-716*V.k;
    }
    const k=V.k;
    root.style.setProperty('--k', k+'px');
    // rail pinned just under the nav
    const railScreen = Math.max(73*k, 58*n + 15*n);
    root.style.setProperty('--rail', railScreen+'px');
    V.railY = -(railScreen-V.ty)/k;

    // camera looks at the centre of the viewport in design space
    const c=toWorld(vw/2, vh/2), h=vh/k;
    camera.aspect=vw/vh; camera.fov=20;
    const D=(h/2)/Math.tan(THREE.MathUtils.degToRad(10));
    camera.position.set(c.x, c.y+Math.sin(PITCH)*D, Math.cos(PITCH)*D);
    camera.lookAt(c); camera.near=D*.3; camera.far=D*3; camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    sun.position.set(c.x-500, c.y+1500, 1100); sun.target.position.copy(c);
    const sc=sun.shadow.camera, ext=Math.max(vw,vh)/k*.75;
    sc.left=-ext; sc.right=ext; sc.top=ext; sc.bottom=-ext; sc.near=10; sc.far=5000; sc.updateProjectionMatrix();
    fill.position.set(c.x+900,c.y+200,900); fill.target.position.copy(c);

    floor.position.set(c.x, FLOOR_Y, 0);
    wall.position.x=c.x; wall.position.y=c.y;

    rail.position.set(c.x, V.railY, -10);
    const m=new THREE.Matrix4(); let i=0;
    for(let x=c.x-4500; x<c.x+4500 && i<140; x+=72, i++){ m.makeTranslation(Math.round(x/72)*72, V.railY+4, -3.5); bolts.setMatrixAt(i,m); }
    bolts.count=i; bolts.instanceMatrix.needsUpdate=true;

    for(const b of CONTAINERS){
      const {width,height,doorAngle,centerY}=openDimensions(b,vw,vh,railScreen,V.portrait);
      const sx=width/(b.L*k), sy=height/(b.H*k);
      b.openP.copy(toWorld(vw/2,centerY));
      b.openP.z=70;
      // Size the face to the viewport while keeping enough depth to see the corrugated interior.
      b.openScale.set(sx,sy,Math.min(sx,sy,2.35));
      frameInFrontOfPile(b,camera.position,pileFrontZ);
      b.doorAngle=doorAngle;
      b.cardBounds=projectCard(b);
    }
    layoutFlight(railScreen);

    renderer.setSize(vw,vh,false);
    const pr=renderer.getPixelRatio();
    shadowCut.value=(vh-V.wordTop)*pr; shadowFade.value=14*pr;
    if(state.open && !state.lowering){ placeOpen(state.open); placeCard(state.open); pillAway(state.open); }
    updateCrane();
  }

  /* ---------- tiny tween engine ---------- */
  const tweens=[];
  const E={
    outQuad:t=>1-(1-t)*(1-t), inQuad:t=>t*t, outCubic:t=>1-Math.pow(1-t,3),
    inOutQuad:t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2, inOutCubic:t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2
  };
  function tween(dur, fn, ease=E.outQuad){
    return new Promise(res=>{
      if(REDUCED || dur<=0){ fn(1); res(); return; }
      tweens.push({t0:performance.now(), dur:dur*1000, fn, ease, res});
    });
  }
  const wait=s=>REDUCED?Promise.resolve():new Promise(r=>setTimeout(r,s*1000));

  /* ---------- crane state ---------- */
  const state={ trolleyX:720, cableLen:118, cableZ:6, approaching:null, held:null, open:null, lowering:false, busy:false, pending:undefined, swing:0 };
  const cableTop=new THREE.Vector3(), cableBottom=new THREE.Vector3(), cableDirection=new THREE.Vector3();
  const upAxis=new THREE.Vector3(0,1,0);
  function attachPoint(b,result=new THREE.Vector3()){ return b.g.localToWorld(result.set(0,b.H/2,b.grabZ??0)); }
  function reachProgress(b,t){ return b.grabZ?Math.min(1,t*2.5):t; }
  function updateCrane(){
    const topY=V.railY-TROLLEY_DROP;
    if(state.held){
      attachPoint(state.held,spreader.position);
      state.trolleyX=spreader.position.x;
    } else {
      spreader.position.set(state.trolleyX,topY-state.cableLen-SPREADER_H,state.cableZ);
    }
    trolley.position.set(state.trolleyX,V.railY-6,6);
    cableTop.set(state.trolleyX,topY,6);
    cableBottom.copy(spreader.position);
    cableBottom.y+=SPREADER_H;
    cableDirection.subVectors(cableTop,cableBottom);
    const len=cableDirection.length();
    cable.position.lerpVectors(cableTop,cableBottom,.5);
    cable.scale.y=len;
    if(len>0) cable.quaternion.setFromUnitVectors(upAxis,cableDirection.multiplyScalar(1/len));
    cable.visible = len>2;
  }

  /* ---------- open / close ---------- */
  function targetQuat(){ return new THREE.Quaternion(); }
  function placeOpen(b){
    b.g.position.copy(b.openP);
    b.g.quaternion.copy(targetQuat());
    b.g.scale.copy(b.openScale);
    setDoors(b,b.open);
  }
  function setDoors(b,a){
    const th=THREE.MathUtils.degToRad(b.doorAngle)*a;
    b.doorL.rotation.y=-th; b.doorR.rotation.y=th; b.open=a;
    b.labelMesh.material.opacity=Math.max(0,1-a*8);
    b.labelMesh.visible=b.labelMesh.material.opacity>0.01;
  }
  function cardHTML(c){
    let h=`<div class="eb">${c.eb}</div><h2>${c.h}</h2>`;
    if(c.p) h+=`<p>${c.p}</p>`;
    if(c.chips) h+=`<div class="chips">${c.chips.map(x=>`<span>${x}</span>`).join('')}</div>`;
    if(c.cta) h+=`<a class="mail" href="${c.cta.href}">${c.cta.text}</a>`;
    if(c.mail){
      const links=(c.links??[]).map(([label,url])=>`<a href="${url}">${label}</a>`).join('');
      h+=`<div class="card-contact"><a class="mail" href="mailto:${c.mail}">${c.mail}</a>${links}</div>`;
    }
    return h;
  }
  const proj=new THREE.Vector3();
  function projectCard(b){
    // interior back wall of the hanging container, projected to the screen
    const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sy])=>{
      proj.set(sx*(b.L/2-b.F), sy*(b.H/2-b.F), -b.D/2+b.T).multiply(b.openScale).add(b.openP).project(camera);
      return [(proj.x*.5+.5)*V.vw, (-proj.y*.5+.5)*V.vh];
    });
    // Use the rectangle inside all four edges, so copy cannot spill across the wall's perspective taper.
    const [bl,br,tr,tl]=pts;
    const x0=Math.max(5,bl[0],tl[0]), x1=Math.min(V.vw-5,br[0],tr[0]);
    const y0=Math.max(5,tl[1],tr[1])+4, y1=Math.min(V.vh-5,bl[1],br[1])-4;
    return {x0,x1,y0,y1};
  }
  function placeCard(b){
    const {x0,x1,y0,y1}=b.cardBounds;
    const width=x1-x0, height=y1-y0;
    Object.assign(cardEl.style,{left:x0+'px',top:y0+'px',width:width+'px',height:height+'px'});
    const preferred=Math.max(.76,Math.min(1.65,height/205,width/460));
    const applyScale=scale=>{
      cardEl.style.setProperty('--c',scale+'px');
      cardEl.style.setProperty('--min-c',Math.min(1,scale/preferred)+'px');
    };
    const fits=()=>cardContent.offsetHeight<=height-5 && cardContent.scrollWidth<=cardContent.clientWidth;
    applyScale(preferred);
    if(fits()) return;

    // Fit the rendered content against the wall; the card remains plain text and links.
    let low=.18, high=preferred;
    for(let pass=0;pass<8;pass++){
      const middle=(low+high)/2;
      applyScale(middle);
      if(fits()) low=middle;
      else high=middle;
    }
    applyScale(low);
  }

  async function pickUp(b){
    state.approaching=b;
    state.lowering=false;
    b.g.updateMatrixWorld();
    const a=attachPoint(b);
    // Turn the spreader edge-on to fit between the two crates above the hero.
    spreader.rotation.y=b.id==='do'?Math.PI/2:0;
    spreader.scale.z=b.id==='do'?.82:1;
    // travel along the rail, cable stays short
    const x0=state.trolleyX, d=Math.abs(a.x-x0);
    if(d>1) await tween(.22+d/2600, t=>{ state.trolleyX=x0+(a.x-x0)*t; }, E.inOutCubic);
    // lower the cable onto the container
    const topY=V.railY-TROLLEY_DROP, L0=state.cableLen, L1=Math.max(10, topY-a.y-SPREADER_H);
    const z0=state.cableZ;
    await tween(.36, t=>{
      state.cableLen=L0+(L1-L0)*t;
      state.cableZ=THREE.MathUtils.lerp(z0,a.z,reachProgress(b,t));
    }, E.outQuad);
    await wait(.08);
    // hoist: measured 0.55 s ease-out-quad
    state.held=b;
    castShadows(b,false);
    if(b.releaseP){
      const home=b.g.position.clone();
      await tween(.25,t=>b.g.position.lerpVectors(home,b.releaseP,t),E.inOutQuad);
    }
    b.settling=settleDependents(b);
    const p0=b.g.position.clone(), q0=b.g.quaternion.clone(), q1=targetQuat(), scale=b.g.scale.clone();
    await tween(.55, t=>{
      b.g.position.lerpVectors(p0, b.openP, t);
      b.g.quaternion.slerpQuaternions(q0, q1, t);
      b.g.scale.lerpVectors(scale,b.openScale,Math.max(0,(t-.25)/.75));
    }, E.outQuad);
    // small swing that settles while the doors open
    swingOut(b);
    await wait(.05);
    cardContent.innerHTML=cardHTML(b.card);
    cardEl.hidden=false;
    placeCard(b);
    pillAway(b);
    cardEl.inert=false;
    cardEl.setAttribute('aria-hidden','false');
    setTimeout(()=>{
      if(state.held===b && !state.lowering) cardEl.classList.add('on');
    }, REDUCED?0:150);
    await tween(.42, t=>setDoors(b,t), E.outCubic);
    state.approaching=null;
  }
  /* The crates above a lifted support settle and return when it comes back. */
  const SUPPORTS = {
    do:[['about',{dy:200}],['kit',{dy:200}]],
  };
  function settledPose(b,{dy,drx=0,drz=0}) {
    const p=b.homeP.clone();
    const [rx,ry,rz]=b.rot;
    const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(rx+drx,ry,rz+drz,'XYZ'));
    const up=new THREE.Vector3(0,1,0).applyQuaternion(q.clone().invert());
    const halfHeight=(Math.abs(up.x)*b.L+Math.abs(up.y)*b.H+Math.abs(up.z)*b.D)/2;
    p.y=Math.max(FLOOR_Y+halfHeight,p.y-dy);
    return {p,q};
  }

  function measurePileFront() {
    const transform=new THREE.Matrix4(), bounds=new THREE.Box3(), unit=new THREE.Vector3(1,1,1);
    const front=(b,p,q)=>bounds.copy(b.localBounds).applyMatrix4(transform.compose(p,q,unit)).max.z;
    let maxZ=Math.max(...CONTAINERS.map(b=>front(b,b.homeP,b.homeQ)));
    for(const dependents of Object.values(SUPPORTS)){
      for(const [id,offset] of dependents){
        const d=CONTAINERS.find(box=>box.id===id);
        const {p,q}=settledPose(d,offset);
        maxZ=Math.max(maxZ,front(d,p,q));
      }
    }
    return maxZ;
  }

  function setReleasePositions() {
    const transform=new THREE.Matrix4(), unit=new THREE.Vector3(1,1,1);
    const homeBounds=b=>b.localBounds.clone().applyMatrix4(transform.compose(b.homeP,b.homeQ,unit));
    for(const [id,dependents] of Object.entries(SUPPORTS)){
      const support=CONTAINERS.find(box=>box.id===id);
      const rear=homeBounds(support).min.z;
      const front=Math.max(...dependents.map(([key])=>homeBounds(CONTAINERS.find(box=>box.id===key)).max.z));
      const distance=Math.max(0,front-rear+12);
      const roofNormal=new THREE.Vector3(0,1,0).applyQuaternion(support.homeQ);
      support.releaseP=support.homeP.clone();
      support.releaseP.z+=distance;
      support.releaseP.y-=distance*roofNormal.z/roofNormal.y;
    }
    // Papers clears the front of Say Hello before moving up into the inspection view.
    const papers=CONTAINERS.find(box=>box.id==='archive');
    const front=Math.max(...CONTAINERS.filter(box=>box!==papers).map(box=>homeBounds(box).max.z));
    papers.releaseP=papers.homeP.clone();
    papers.releaseP.z+=Math.max(0,front-homeBounds(papers).min.z+12);
    papers.releaseP.y-=22;
  }

  function settleDependents(b){
    return Promise.all((SUPPORTS[b.id]??[]).map(async ([id,offset])=>{
      const d=CONTAINERS.find(box=>box.id===id);
      const {p,q}=settledPose(d,offset), p0=d.g.position.clone(), q0=d.g.quaternion.clone();
      await wait(.12);
      await tween(.38, t=>{ d.g.position.lerpVectors(p0,p,t); d.g.quaternion.slerpQuaternions(q0,q,t); }, E.inQuad);
      await tween(.18, t=>{ d.g.position.y=p.y+Math.sin(t*Math.PI)*(1-t)*4; }, t=>t);
    }));
  }
  async function restoreDependents(b){
    await b.settling;
    await wait(.24);
    await Promise.all((SUPPORTS[b.id]??[]).map(async ([id])=>{
      const d=CONTAINERS.find(box=>box.id===id);
      const p0=d.g.position.clone(), q0=d.g.quaternion.clone();
      await tween(.3, t=>{
        d.g.position.lerpVectors(p0,d.homeP,t);
        d.g.quaternion.slerpQuaternions(q0,d.homeQ,t);
      }, E.outQuad);
      d.g.position.copy(d.homeP);
      d.g.quaternion.copy(d.homeQ);
    }));
  }
  const pillEl=document.querySelector('.pill');
  /* on short screens the open container can reach the pill: hide the pill while it hangs there */
  function pillAway(b){
    const was=b.open; setDoors(b,1); b.g.updateMatrixWorld(true);
    let L=1e9,R=-1e9,T=1e9,B=-1e9; const v=new THREE.Vector3();
    b.g.traverse(o=>{ if(!o.isMesh) return; o.geometry.computeBoundingBox(); const bb=o.geometry.boundingBox;
      for(const x of [bb.min.x,bb.max.x]) for(const y of [bb.min.y,bb.max.y]) for(const z of [bb.min.z,bb.max.z]){
        v.set(x,y,z); o.localToWorld(v).project(camera); const sx=(v.x*.5+.5)*V.vw, sy=(-v.y*.5+.5)*V.vh;
        L=Math.min(L,sx); R=Math.max(R,sx); T=Math.min(T,sy); B=Math.max(B,sy); } });
    setDoors(b,was);
    const p=pillEl.getBoundingClientRect(), bounds=stage.getBoundingClientRect();
    pillEl.classList.toggle('away', L<p.right-bounds.left && R>p.left-bounds.left && T<p.bottom-bounds.top && B>p.top-bounds.top);
  }
  function castShadows(b,on){ b.g.traverse(o=>{ if(o.isMesh) o.castShadow=on; }); }
  function swingOut(b){
    if(REDUCED) return;
    tween(.7, t=>{ state.swing=.03*Math.sin(t*Math.PI*3)*(1-t); }, t=>t).then(()=>state.swing=0);
  }
  async function closeAndLower(b){
    state.lowering=true;
    cardEl.classList.remove('on');
    cardEl.inert=true;
    cardEl.setAttribute('aria-hidden','true');
    pillEl.classList.remove('away');
    await tween(.17, t=>setDoors(b,1-t), E.inQuad);
    cardEl.hidden=true;
    cardContent.replaceChildren();
    await wait(.06);
    const p0=b.g.position.clone(), q0=b.g.quaternion.clone(), s0=b.g.scale.clone();
    const normalScale=new THREE.Vector3(1,1,1);
    const landing=b.releaseP??b.homeP;
    await tween(.64, t=>{
      b.g.position.lerpVectors(p0,landing,t);
      b.g.position.y=THREE.MathUtils.lerp(p0.y,landing.y,t*t);
      b.g.quaternion.slerpQuaternions(q0,b.homeQ,t);
      b.g.scale.lerpVectors(s0,normalScale,Math.min(1,t/.76));
    }, E.inOutQuad);
    if(b.releaseP){
      if(SUPPORTS[b.id]) await restoreDependents(b);
      await tween(.25,t=>b.g.position.lerpVectors(landing,b.homeP,t),E.inOutQuad);
    }
    // little landing bounce
    if(!b.releaseP) await tween(.2, t=>{ b.g.position.y=b.homeP.y+Math.sin(t*Math.PI)*(1-t)*5; }, t=>t);
    b.g.position.copy(b.homeP);
    b.g.quaternion.copy(b.homeQ);
    b.g.scale.setScalar(1);
    castShadows(b,true);
    state.held=null;
    state.swing=0;
    const a=attachPoint(b), topY=V.railY-TROLLEY_DROP, L0=topY-a.y-SPREADER_H;
    state.cableLen=L0;
    state.cableZ=a.z;
    await tween(.3, t=>{
      state.cableLen=L0+(118-L0)*t;
      state.cableZ=THREE.MathUtils.lerp(6,a.z,reachProgress(b,1-t));
    }, E.outQuad);
  }
  async function handle(b){
    if(state.open===b){ await closeAndLower(b); state.open=null; return; }
    if(state.open){ const o=state.open; state.open=null; await closeAndLower(o); }
    await pickUp(b); state.open=b;
  }
  async function request(b){
    if(state.busy){ state.pending=b; return; }
    state.busy=true;
    try{ await handle(b); } finally { state.busy=false; }
    if(state.pending!==undefined){ const p=state.pending; state.pending=undefined; if(p) request(p); }
  }

  /* ---------- picking ---------- */
  const ray=new THREE.Raycaster(), ptr=new THREE.Vector2();
  function hit(e){
    const r=canvas.getBoundingClientRect();
    ptr.set(((e.clientX-r.left)/r.width)*2-1, -((e.clientY-r.top)/r.height)*2+1);
    ray.setFromCamera(ptr,camera);
    const h=ray.intersectObjects(CONTAINERS.map(b=>b.g),true)[0];
    return h?h.object.userData.box:null;
  }
  canvas.addEventListener('pointermove',e=>{ canvas.style.cursor=hit(e)?'pointer':'default'; });
  canvas.addEventListener('click',e=>{ const b=hit(e); if(b) request(b); });

  /* keyboard access */
  const menu=document.getElementById('menu');
  /* ---------- boot ---------- */
  await Promise.allSettled([
    document.fonts.load('900 40px "Archivo X"'),
    document.fonts.load('800 20px Manrope'),
    document.fonts.load('italic 20px "Instrument Serif"')
  ]);
  CONTAINERS.forEach(makeContainer);
  setReleasePositions();
  pileFrontZ=measurePileFront();
  CONTAINERS.forEach(b=>{
    const bt=document.createElement('button'); bt.textContent='Open '+b.label.join(' ').toLowerCase();
    bt.dataset.box=b.id;
    bt.addEventListener('click',()=>request(b)); menu.appendChild(bt);
  });
  layout();
  new ResizeObserver(layout).observe(stage);

  stage.addEventListener('click', event=>{
    const link=event.target.closest('[data-depot-open]');
    if(!link || stage.dataset.webgl!=='ready') return;
    event.preventDefault();
    const box=CONTAINERS.find(entry=>entry.id===link.dataset.depotOpen);
    if(box) request(box);
  });
  stage.addEventListener('keydown', event=>{
    if(event.key==='Escape' && state.open && !state.busy){
      const previous=menu.querySelector('[data-box="'+state.open.id+'"]');
      if(cardEl.contains(document.activeElement)) previous?.focus({preventScroll:true});
      request(state.open);
    }
  });

  let heroVisible=true;
  new IntersectionObserver(([entry])=>{
    heroVisible=entry.isIntersecting;
  },{rootMargin:'80px'}).observe(stage);
  const swingQ=new THREE.Quaternion(), zAxis=new THREE.Vector3(0,0,1);
  function frame(now){
    for(let i=tweens.length-1;i>=0;i--){
      const tw=tweens[i]; const p=Math.min(1,(now-tw.t0)/tw.dur);
      tw.fn(tw.ease(p));
      if(p>=1){ tweens.splice(i,1); tw.res(); }
    }
    if(state.open && state.held===state.open && !tweens.length && state.swing===0){
      state.open.g.quaternion.identity();
    }
    if(state.held && state.swing && !state.lowering){ swingQ.setFromAxisAngle(zAxis,state.swing); state.held.g.quaternion.copy(targetQuat()).multiply(swingQ); }
    updateCrane();
    if(heroVisible){
      const box=state.held??state.approaching;
      yardDrone.update(now,box?.cardBounds,!cardEl.inert);
      renderer.render(scene,camera);
    }
    requestAnimationFrame(frame);
  }

  // Prime shaders, textures, and shadows behind the intro without starting the render loop.
  if(typeof renderer.compileAsync==='function') await renderer.compileAsync(scene,camera);
  else renderer.compile(scene,camera);
  const warmFrame=await new Promise(requestAnimationFrame);
  yardDrone.update(warmFrame);
  renderer.render(scene,camera);
  await new Promise(requestAnimationFrame);

  return ()=>{
    stage.dataset.webgl='ready';
    requestAnimationFrame(frame);
    window.__depot={CONTAINERS,request,state,V,camera,renderer,scene};
  };
}
