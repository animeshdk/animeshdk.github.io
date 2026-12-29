import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { loadDrone } from './drone.js';

gsap.registerPlugin(ScrollTrigger);
const clamp = value => Math.max(0,Math.min(value,1));
const smooth = value => {const p=clamp(value);return p*p*(3-2*p);};
const between = (value,start,end) => smooth((value-start)/Math.max(1,end-start));

export async function mountViewer(enabled = () => true) {
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('drone-canvas');
  const sequence = document.getElementById('sequence');
  const about = document.getElementById('about');
  const reassemble = document.getElementById('reassemble');
  const leader = document.getElementById('leader');
  const line = leader.querySelector('path');
  const dot = leader.querySelector('circle');
  const steps = [...document.querySelectorAll('.system-step')];
  const cards = steps.map(step=>step.querySelector('.system-card'));
  const links = new Map(steps.map(step=>[step.dataset.system,step.querySelector('.card-link').href]));

  const drone = await loadDrone();
  if (!enabled()) {
    release(drone);
    return null;
  }
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
  } catch {
    release(drone);
    return null;
  }
  renderer.setClearColor(0x141414,0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.55));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34,1,.08,35);
  camera.position.set(0,2.15,5.65);
  camera.lookAt(0,0,0);
  scene.add(new THREE.HemisphereLight(0xf2fbff,0x52604e,2.1));
  function light(color,strength,x,y,z) {
    const lamp = new THREE.DirectionalLight(color,strength);
    lamp.position.set(x,y,z);
    scene.add(lamp);
  }
  light(0xfff7e7,3,3,6,4);
  light(0xb5c9ec,2.15,-5,1,-3);
  light(0xc1e7bd,1.65,3,3,-5);
  scene.add(drone.rig);

  document.body.classList.add('has-drone');
  stage.hidden = false;
  stage.dataset.model = drone.modelSource;
  const tracker = {progress:0};
  let layout;
  let view;
  let activeIndex=-1;
  let hoverSystem;
  let show = true;
  let pointerDirty = false;
  let pointerCandidate;
  let previous = 0;
  let propellerAngle = 0;
  let lastLeaderFrame = 0;
  let lastExplode = -1;
  let wasVisible = false;
  let invalidContext = false;
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const projected = new THREE.Vector3();
  const highlight = new THREE.Color(0xc8ff4d);
  const spin = new THREE.Quaternion();
  const hits = [];
  const interactiveMeshes = drone.parts.map(part=>part.mesh);
  const position = new THREE.Vector3(0,0,0);
  const rotate = new THREE.Euler();

  function measure() {
    view = stage.getBoundingClientRect();
    if (!view.width || !view.height) return;
    renderer.setSize(view.width,view.height,false);
    camera.aspect = view.width/view.height;
    camera.updateProjectionMatrix();
    leader.setAttribute('viewBox',`0 0 ${view.width} ${view.height}`);
    const base = sequence.getBoundingClientRect().top;
    const top = element => element.getBoundingClientRect().top-base;
    layout = {
      total:Math.max(1,sequence.offsetHeight - view.height),
      about:top(about),
      aboutHeight:about.offsetHeight,
      steps:steps.map(top),
      closing:top(reassemble)
    };
  }

  measure();
  const tween = gsap.to(tracker,{
    progress:1,ease:'none',
    scrollTrigger:{
      trigger:sequence,start:'top top',end:'bottom bottom',scrub:.38,pin:stage,pinSpacing:false,anticipatePin:1,
      onRefresh:measure
    }
  });
  const observer = new IntersectionObserver(([entry]) => {
    show = entry.isIntersecting;
    if (!show) {
      leader.classList.remove('visible');
      sequence.classList.remove('is-pickable');
    }
  },{rootMargin:'100px 0px'});
  observer.observe(sequence);
  let contextTimeout;
  function onContextLoss(event) {
    event.preventDefault();
    invalidContext = true;
    contextTimeout = window.setTimeout(() => unmount(),700);
  }
  function onContextRestored() {
    window.clearTimeout(contextTimeout);
    invalidContext = false;
  }
  canvas.addEventListener('webglcontextlost',onContextLoss);
  canvas.addEventListener('webglcontextrestored',onContextRestored);

  function systemAt(y,height) {
    const center = y + height*.51;
    const end = layout.closing + height*.13;
    if (center < layout.steps[0] || center > end) return -1;
    return Math.min(steps.length-1,layout.steps.findLastIndex(top => top <= center));
  }

  function pick(event) {
    const rect = stage.getBoundingClientRect();
    if (event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom || !show || activeIndex<0) return;
    pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
    ray.setFromCamera(pointer,camera);
    hits.length = 0;
    ray.intersectObjects(interactiveMeshes,false,hits);
    for (const {object} of hits) {
      if (object.userData.system) return object.userData.system;
      // A noninteractive solid in front occludes selectable parts behind it.
      if (!object.material.transparent) return;
    }
  }

  function onPointer(event) {
    pointerCandidate = event.target instanceof Element && !event.target.closest('a,button,.system-card') ? event : undefined;
    pointerDirty = true;
  }
  function onLeave() {
    pointerCandidate = undefined;
    pointerDirty = true;
  }
  function onClick(event) {
    if (event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element) || event.target.closest('a,button,.system-card')) return;
    const system = pick(event);
    if (system) window.location.assign(links.get(system));
  }

  function leaderFor(index) {
    if (index < 0) {leader.classList.remove('visible');return;}
    const card = cards[index].getBoundingClientRect();
    const rect = stage.getBoundingClientRect();
    if (card.bottom<rect.top || card.top>rect.bottom) {leader.classList.remove('visible');return;}
    const right = card.left+card.width/2 > rect.left+rect.width/2;
    const startX = (right?card.left:card.right)-rect.left;
    const startY = card.top+card.height*.43-rect.top;
    let anchorX,anchorY,distance=Infinity;
    for (const part of drone.bySystem.get(steps[index].dataset.system)) {
      projected.copy(part.anchor);
      part.mesh.localToWorld(projected);
      projected.project(camera);
      const x = (projected.x*.5+.5)*rect.width;
      const y = (.5-projected.y*.5)*rect.height;
      if ((right && x>=startX) || (!right && x<=startX)) continue;
      const weight = Math.abs(x-startX) + .37*Math.abs(y-startY);
      if (weight<distance) {anchorX=x;anchorY=y;distance=weight;}
    }
    if (!Number.isFinite(distance)) {leader.classList.remove('visible');return;}
    const knee = startX+(anchorX-startX)*.55;
    line.setAttribute('d',`M${startX} ${startY}H${knee}L${anchorX} ${anchorY}`);
    dot.setAttribute('cx',anchorX);
    dot.setAttribute('cy',anchorY);
    leader.classList.add('visible');
  }

  function draw(time) {
    if (!layout || !show || invalidContext || document.hidden) return;
    const delta = Math.min(.04,Math.max(0,time-previous));
    previous=time;
    const height=view.height;
    const y=tracker.progress*layout.total;
    const atAbout=between(y,layout.about-height*.72,layout.about+layout.aboutHeight*.36);
    const explodeIn=between(y,layout.about+layout.aboutHeight*.20,layout.steps[0]+height*.22);
    const closeOut=between(y,layout.closing-height*.43,layout.total);
    const explode=explodeIn*(1-closeOut);
    const index=systemAt(y,height);
    const focus=index>=0?steps[index].dataset.system:undefined;
    if (index!==activeIndex) {
      if (activeIndex>=0) steps[activeIndex].classList.remove('active-system');
      if (index>=0) steps[index].classList.add('active-system');
      activeIndex=index;
      pointerDirty=true;
    }

    const aspect=camera.aspect;
    const heroX=.44+Math.min(.67,Math.max(0,aspect-1)*.67);
    const orbit=focus ? (index-2)*.10 : 0;
    position.set(heroX*(1-atAbout),.08+.04*Math.sin(time*1.45)*(1-atAbout),0);
    rotate.set(THREE.MathUtils.lerp(.17,.39,explode),THREE.MathUtils.lerp(-.51,.27+orbit,atAbout),.035*(1-atAbout));
    drone.rig.position.lerp(position,.16);
    drone.rig.rotation.x=THREE.MathUtils.lerp(drone.rig.rotation.x,rotate.x,.13);
    drone.rig.rotation.y=THREE.MathUtils.lerp(drone.rig.rotation.y,rotate.y,.13);
    drone.rig.rotation.z=THREE.MathUtils.lerp(drone.rig.rotation.z,rotate.z,.13);
    const size = THREE.MathUtils.lerp(aspect<1.27?.91:1.26,aspect<1.42?.72:.88,explode);
    drone.rig.scale.lerp(position.setScalar(size),.16);
    propellerAngle += delta*(1-atAbout)*(1-explode)*8.5;

    const recolor = Math.abs(explode-lastExplode)>.002 || hoverSystem || pointerDirty || focus;
    for (const part of drone.parts) {
      part.mesh.position.copy(part.home).addScaledVector(part.offset,explode);
      if (part.spin) {
        spin.setFromAxisAngle(part.spin.axis,part.spin.direction*propellerAngle);
        part.mesh.quaternion.copy(part.spin.home).multiply(spin);
      }
      if (recolor || !wasVisible) {
        const highlighted=part.system && (part.system===focus || part.system===hoverSystem);
        const dim=focus && !highlighted ? .68 : 1;
        for (const mat of part.materials) {
          if (mat.color) {
            mat.live.color.copy(mat.color).multiplyScalar(dim*(1-atAbout*.22*(1-explode)));
            if (highlighted) mat.live.color.lerp(highlight,part.system===hoverSystem?.22:.13);
          }
          if (mat.emission) {
            mat.live.emissive.copy(mat.emission);
            if (highlighted) mat.live.emissive.lerp(highlight,.43);
            mat.live.emissiveIntensity=highlighted?.33:mat.strength;
          }
        }
      }
    }
    lastExplode=explode;
    wasVisible=true;
    drone.rig.updateMatrixWorld(true);
    if (pointerDirty) {
      hoverSystem=pointerCandidate?pick(pointerCandidate):undefined;
      sequence.classList.toggle('is-pickable',Boolean(hoverSystem));
      pointerDirty=false;
    }
    if (time-lastLeaderFrame>.028) {
      leaderFor(index);
      lastLeaderFrame=time;
    }
    renderer.render(scene,camera);
  }
  sequence.addEventListener('pointermove',onPointer,{passive:true});
  sequence.addEventListener('pointerleave',onLeave);
  sequence.addEventListener('click',onClick);
  gsap.ticker.add(draw);
  ScrollTrigger.refresh();

  let disposed = false;
  function unmount() {
    if (disposed) return;
    disposed = true;
    window.clearTimeout(contextTimeout);
    gsap.ticker.remove(draw);
    tween.scrollTrigger?.kill();
    tween.kill();
    observer.disconnect();
    sequence.removeEventListener('pointermove',onPointer);
    sequence.removeEventListener('pointerleave',onLeave);
    sequence.removeEventListener('click',onClick);
    canvas.removeEventListener('webglcontextlost',onContextLoss);
    canvas.removeEventListener('webglcontextrestored',onContextRestored);
    sequence.classList.remove('is-pickable');
    document.body.classList.remove('has-drone');
    stage.hidden=true;
    leader.classList.remove('visible');
    release(drone);
    renderer.dispose();
  }
  return unmount;
}

function release({parts}) {
  const geometries = new Set();
  const materials = new Set();
  for (const part of parts) {
    geometries.add(part.mesh.geometry);
    for (const {live} of part.materials) materials.add(live);
  }
  geometries.forEach(geometry=>geometry.dispose());
  materials.forEach(material=>material.dispose());
}

