import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { loadDrone } from './drone.js';

const clamp = (value) => Math.max(0, Math.min(value, 1));
const smooth = (value) => { const t = clamp(value); return t * t * (3 - 2 * t); };
const between = (value, start, end) => smooth((value - start) / Math.max(Number.EPSILON, end - start));
const chapterStart = .15;
const chapterEnd = .95;
const inspectionStart = .26;
const homeDistance = 6.05;
const entryDistance = homeDistance * .65;
const cameraShots = [
  {yaw:.06,pitch:.55,from:3.20,to:2.42,fov:29},
  {yaw:.62,pitch:.36,from:2.55,to:1.72,fov:28},
  {yaw:.76,pitch:.71,from:2.40,to:1.61,fov:28},
  {yaw:.16,pitch:.94,from:2.55,to:1.63,fov:27},
  {yaw:.44,pitch:-.14,from:2.48,to:1.70,fov:29}
];
const chapterSpan = (chapterEnd - chapterStart) / cameraShots.length;

export async function mountViewer(enabled = () => true) {
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('drone-canvas');
  const sequence = document.getElementById('sequence');
  const hero = stage.querySelector('.hero');
  const about = document.getElementById('about');
  const systems = document.getElementById('exploded-view');
  const layers = [hero, about, systems];
  const leader = document.getElementById('leader');
  const line = leader.querySelector('path');
  const dot = leader.querySelector('circle');
  const steps = [...document.querySelectorAll('.system-step')];
  const cards = steps.map(step => step.querySelector('.system-card'));
  const links = new Map(steps.map((step, index) => [step.dataset.system, cards[index].querySelector('.card-link').href]));

  const drone = await loadDrone();
  if (!enabled()) {
    drone.dispose();
    return null;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true, powerPreference:'high-performance'});
  } catch {
    drone.dispose();
    return null;
  }
  renderer.setClearColor(0x141414, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  for (const texture of drone.textures) {
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
  }

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studio = new RoomEnvironment();
  let reflections;
  try {
    reflections = pmrem.fromScene(studio, .045);
    scene.environment = reflections.texture;
    scene.environmentIntensity = .92;
  } catch {
    drone.dispose();
    renderer.dispose();
    return null;
  } finally {
    studio.dispose();
    pmrem.dispose();
  }

  const camera = new THREE.PerspectiveCamera(34, 1, .08, 40);
  scene.add(new THREE.HemisphereLight(0xe9f1ff, 0x44474d, .68));
  for (const [color, strength, x, y, z] of [
    [0xffefe1, 1.80, 2, 5, 4],
    [0xb7d0ff, 1.45, -4, 1, -2],
    [0xe7f8ea, 1.05, 2, 3, -4]
  ]) {
    const light = new THREE.DirectionalLight(color, strength);
    light.position.set(x, y, z);
    scene.add(light);
  }
  scene.add(drone.rig);
  for (const {live} of drone.materials) live.envMap=reflections.texture;

  // The slot is a sibling of the decorative layers inside the pinned stage.
  const cardSlot = document.createElement('aside');
  cardSlot.className = 'project-slot';
  cardSlot.setAttribute('aria-label', 'Active drone system');
  cardSlot.hidden = true;
  cardSlot.innerHTML = '<div class="slot-card"></div><nav class="slot-navigation" aria-label="Drone projects"><button type="button" data-direction="-1" aria-label="Previous project">&lt;</button><span aria-live="polite"></span><button type="button" data-direction="1" aria-label="Next project">&gt;</button></nav>';
  stage.append(cardSlot);

  const cardContent = cardSlot.querySelector('.slot-card');
  const cardNavigation = cardSlot.querySelector('.slot-navigation');
  const chapterStatus = cardNavigation.querySelector('span');
  const chapterButtons = [...cardNavigation.querySelectorAll('button')];

  document.body.classList.add('has-drone');
  canvas.hidden = false;
  leader.removeAttribute('hidden');
  stage.dataset.model = drone.modelSource;

  const stageState = {progress:0};
  let measured = false;
  let activeIndex = -1;
  let shownIndex = -1;
  let cardTween;
  let hoverSystem;
  let pointerCandidate;
  let pointerDirty = false;
  let hoveringAt = -1;
  let previous, propellerAngle = 0;
  let previousPhase;
  let show = true;
  let invalidContext = false;
  let contextTimeout;
  let disposed = false;
  let master;

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const targetPoint = new THREE.Vector3();
  const highlight = new THREE.Color('#C8FF4D');
  const spin = new THREE.Quaternion();
  const hits = [];
  const interactiveMeshes = drone.parts.map(part => part.mesh);
  const rigBounds = new THREE.Box3();
  const leaderBounds = new THREE.Box3();
  const aim = new THREE.Vector3();
  const previousAim = new THREE.Vector3();
  const nextAim = new THREE.Vector3();
  const assemblyCenter = new THREE.Vector3();
  const boundsCenter = new THREE.Vector3();
  const outward = new THREE.Vector3();

  function measure() {
    const view = stage.getBoundingClientRect();
    if (!view.width || !view.height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(view.width, view.height, false);
    camera.aspect = view.width / view.height;
    leader.setAttribute('viewBox', `0 0 ${view.width} ${view.height}`);
    measured = true;
  }

  measure();
  const observer = new IntersectionObserver(([entry]) => {
    show = entry.isIntersecting;
    if (!show) {
      leader.classList.remove('visible');
      sequence.classList.remove('is-pickable');
    }
  }, {rootMargin:'100px 0px'});
  observer.observe(sequence);

  function onContextLoss(event) {
    event.preventDefault();
    invalidContext = true;
    contextTimeout = window.setTimeout(unmount, 700);
  }

  function onContextRestored() {
    window.clearTimeout(contextTimeout);
    invalidContext = false;
  }

  canvas.addEventListener('webglcontextlost', onContextLoss);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  function systemAt(progress) {
    if (progress < chapterStart || progress >= chapterEnd) return -1;
    return Math.min(steps.length - 1, Math.floor((progress - chapterStart) / chapterSpan + 1e-8));
  }

  function revealCard(index) {
    const moveFocus = cardContent.contains(document.activeElement);
    const card = cards[index].cloneNode(true);
    cardContent.replaceChildren(card);
    stage.dataset.activeSystem = steps[index].dataset.system;
    shownIndex = index;
    chapterStatus.textContent = `${index + 1} / ${cards.length}`;
    chapterButtons[0].setAttribute('aria-disabled', String(index === 0));
    chapterButtons[1].setAttribute('aria-disabled', String(index === cards.length - 1));
    cardSlot.hidden = false;
    cardSlot.inert = false;
    if (moveFocus) card.querySelector('.card-link').focus({preventScroll:true});
    cardTween = gsap.fromTo(cardContent, {opacity:0}, {opacity:1, duration:.20, ease:'power1.out'});
  }

  function scheduleCard(index) {
    cardTween?.kill();
    if (index < 0) {
      cardSlot.inert = true;
      leader.classList.remove('visible');
      delete stage.dataset.activeSystem;
      if (cardSlot.hidden) return;
      cardTween = gsap.to(cardContent, {opacity:0, duration:.13, onComplete:() => {
        cardSlot.hidden = true;
        shownIndex = -1;
      }});
      return;
    }

    cardSlot.inert = false;
    if (index === shownIndex && !cardSlot.hidden) {
      cardTween = gsap.to(cardContent, {opacity:1, duration:.16});
    } else if (cardSlot.hidden) {
      revealCard(index);
    } else {
      // Fade out the current project before replacing it, so only one card is present.
      cardTween = gsap.to(cardContent, {opacity:0, duration:.12, ease:'power1.in', onComplete:() => revealCard(index)});
    }
  }

  function scrollToProgress(progress, behavior) {
    const {start, end} = master.scrollTrigger;
    window.scrollTo({top:start + (end - start) * progress, behavior});
  }

  const stageLinks = new Map([
    ['#hero-heading', 0], ['#about', .23], ['#exploded-view', .30]
  ]);

  function followHash(behavior) {
    const hash = window.location.hash;
    if (stageLinks.has(hash)) {
      scrollToProgress(stageLinks.get(hash), behavior);
      return true;
    }
    if (hash === '#skills' || hash === '#contact') {
      document.getElementById(hash.slice(1)).scrollIntoView({behavior});
      return true;
    }
    return false;
  }

  function onHashChange() {
    if (followHash('instant')) snapToScroll();
  }

  function onStageLink(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element && event.target.closest('a[href^="#"]');
    const hash = link?.getAttribute('href');
    if (!stageLinks.has(hash)) return;
    event.preventDefault();
    if (window.location.hash !== hash) window.history.pushState(null, '', hash);
    followHash(hash === '#hero-heading' ? 'instant' : 'smooth');
    if (hash === '#hero-heading') {
      snapToScroll();
      document.getElementById('hero-heading').focus({preventScroll:true});
    }
  }

  function snapToScroll(progress) {
    ScrollTrigger.update();
    const trigger = master.scrollTrigger;
    trigger.getTween()?.progress(1);
    master.progress(progress ?? trigger.progress);
    draw(gsap.ticker.time, true);
  }

  cardNavigation.addEventListener('click', event => {
    const button = event.target.closest('button[data-direction]');
    if (!button || button.getAttribute('aria-disabled') === 'true' || shownIndex < 0) return;
    const next = shownIndex + Number(button.dataset.direction);
    const progress = chapterStart + (next + .72) * chapterSpan;
    scrollToProgress(inspectionStart + (1 - inspectionStart) * progress, 'smooth');
  });

  function pick(event) {
    if (!show || activeIndex < 0) return;
    const rect = stage.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return;
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    ray.setFromCamera(pointer, camera);
    hits.length = 0;
    ray.intersectObjects(interactiveMeshes, false, hits);
    for (const {object} of hits) {
      if (object.userData.system) return object.userData.system;
      if (!object.material.transparent) return;
    }
  }

  function onPointer(event) {
    pointerCandidate = event.target instanceof Element && !event.target.closest('a,button,.project-slot') ? event : undefined;
    pointerDirty = true;
  }

  function onLeave() {
    pointerCandidate = undefined;
    pointerDirty = true;
  }

  function onClick(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element) || event.target.closest('a,button,.project-slot')) return;
    const system = pick(event);
    if (system) window.location.assign(links.get(system));
  }

  function updateLeader() {
    if (activeIndex < 0 || shownIndex < 0 || cardSlot.hidden) {
      leader.classList.remove('visible');
      return;
    }
    const system = steps[shownIndex].dataset.system;
    const targetNode = drone.targets.get(system)?.anchor;
    if (!targetNode || leaderBounds.setFromObject(targetNode).isEmpty()) {
      leader.classList.remove('visible');
      return;
    }

    // Project the selected child (for example, the front-right motor bell), after all pose updates.
    leaderBounds.getCenter(targetPoint).project(camera);
    const rect = stage.getBoundingClientRect();
    const card = cardContent.firstElementChild.getBoundingClientRect();
    const x = (targetPoint.x + 1) * .5 * rect.width;
    const y = (1 - targetPoint.y) * .5 * rect.height;
    if (targetPoint.z < -1 || targetPoint.z > 1 || x < 0 || x > rect.width || y < 0 || y > rect.height || !Number.isFinite(x + y)) {
      leader.classList.remove('visible');
      return;
    }

    const left = card.left - rect.left;
    const top = card.top - rect.top;
    const bottom = card.bottom - rect.top;
    const rightEdge = card.right - rect.left;
    const bestY = THREE.MathUtils.clamp(y, top + 16, bottom - 16);
    const bestX = THREE.MathUtils.clamp(x, left + 16, rightEdge - 16);
    const useLeft = x <= left;
    const startX = useLeft ? left : bestX;
    const startY = useLeft ? bestY : top;
    const elbow = useLeft ? startX - Math.min(32, (startX - x) * .46) : startY - Math.min(30, Math.max(0, startY - y) * .46);
    line.setAttribute('d', useLeft ? `M${startX} ${startY}H${elbow}L${x} ${y}` : `M${startX} ${startY}V${elbow}L${x} ${y}`);
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', y);
    leader.classList.add('visible');
  }

  function chapterPoint(index,point) {
    const framing=drone.targets.get(steps[index].dataset.system)?.framing ?? [];
    point.set(0,0,0);
    let total=0;
    for (const [node,weight] of framing) {
      const bounds=rigBounds.setFromObject(node);
      if (bounds.isEmpty()) continue;
      point.addScaledVector(bounds.getCenter(boundsCenter),weight);
      total+=weight;
    }
    if (total) point.multiplyScalar(1/total);
    else point.copy(assemblyCenter);
  }

  function positionCamera(centered,progress,index) {
    const mix=THREE.MathUtils.lerp;
    rigBounds.setFromObject(drone.rig).getCenter(assemblyCenter);
    const entry=smooth(progress/chapterStart);
    let yaw=0, pitch=mix(.36,.46,entry), distance=mix(homeDistance,entryDistance,entry), fov=mix(34,31,entry);
    aim.copy(assemblyCenter).multiplyScalar(centered);

    if (index>=0) {
      const shot=cameraShots[index];
      const previousShot=cameraShots[index-1];
      const phase=clamp((progress-chapterStart-index*chapterSpan)/chapterSpan);
      const pan=smooth(phase/.56);
      const dolly=smooth((phase-.16)/.84);
      const fromYaw=previousShot?previousShot.yaw+.10:0;
      const fromPitch=previousShot?previousShot.pitch+.035:.46;
      if (previousShot) chapterPoint(index-1,previousAim);
      else previousAim.copy(assemblyCenter);
      chapterPoint(index,nextAim);
      aim.lerpVectors(previousAim,nextAim,pan);
      distance=mix(previousShot?.to??entryDistance,mix(shot.from,shot.to,dolly),pan);
      yaw=mix(fromYaw,shot.yaw+.10*dolly,pan);
      pitch=mix(fromPitch,shot.pitch+.035*dolly,pan);
      fov=mix(previousShot?.fov??31,shot.fov,pan);
    } else if (progress>=chapterEnd) {
      const last=cameraShots.length-1;
      const shot=cameraShots[last];
      const exit=between(progress,chapterEnd,1);
      chapterPoint(last,previousAim);
      aim.lerpVectors(previousAim,assemblyCenter,exit);
      distance=mix(shot.to,homeDistance,exit);
      yaw=mix(shot.yaw+.10,0,exit);
      pitch=mix(shot.pitch+.035,.36,exit);
      fov=mix(shot.fov,34,exit);
    }

    outward.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
    camera.fov=fov;
    camera.position.copy(aim).addScaledVector(outward, distance);
    camera.lookAt(aim);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }

  function shade(focus,aboutDim,time) {
    for (const {live,system,focal,emission,strength,isLed} of drone.materials) {
      const active=Boolean(focus&&system===focus&&focal);
      const hovered=Boolean(hoverSystem&&system===hoverSystem&&focal);
      const dim=focus&&!active&&!hovered?.69:1;
      live.envMapIntensity=.92*dim*aboutDim;
      live.emissive.copy(emission);
      if (isLed) {
        live.emissiveIntensity=strength*dim*aboutDim;
      } else if (active||hovered) {
        live.emissive.copy(highlight);
        live.emissiveIntensity=active?.28+.02*Math.sin(time*2.15):.14;
      } else {
        live.emissiveIntensity=strength;
      }
    }
  }

  function setLayerOpacity(layer, opacity) {
    layer.style.setProperty('--stage-opacity', opacity.toFixed(3));
    layer.inert = opacity <= .08;
  }

  function draw(time, force) {
    if (!measured || (force !== true && !show) || invalidContext || document.hidden) return;
    const delta = Math.min(.05, Math.max(0, previous === undefined ? 1 / 60 : time - previous));
    previous = time;
    const phase = clamp(stageState.progress);
    const progress = clamp((phase - inspectionStart) / (1 - inspectionStart));
    const centered = between(phase, .08, inspectionStart);
    const aboutOpacity = between(phase, .14, .22) * (1 - between(phase, .24, .30));
    if (phase !== previousPhase) {
      setLayerOpacity(hero, 1 - between(phase, .07, .17));
      setLayerOpacity(about, aboutOpacity);
      setLayerOpacity(systems, between(phase, .27, .30) * (1 - between(phase, .32, .37)));
      previousPhase = phase;
    }
    const entry=smooth(progress/chapterStart);
    const exit=between(progress,chapterEnd,1);
    const spread=entry*(1-exit);
    const index=systemAt(progress);
    if (index !== activeIndex) {
      activeIndex = index;
      scheduleCard(index);
      pointerDirty = true;
    }

    const aspect = camera.aspect;
    const heroX = .44 + Math.min(.67, Math.max(0, aspect - 1) * .67);
    drone.rig.position.set(heroX * (1 - centered), (.065 + .029 * Math.sin(time * 1.45)) * (1 - centered), 0);
    drone.rig.rotation.set(THREE.MathUtils.lerp(.15, .10, centered), THREE.MathUtils.lerp(-.51, .26, centered), .033 * (1 - centered));
    drone.rig.scale.setScalar(THREE.MathUtils.lerp(aspect < 1.27 ? .92 : 1.26, 1, centered));
    propellerAngle = (propellerAngle + delta * THREE.MathUtils.lerp(8.5, 4, spread)) % (2 * Math.PI);
    for (const {mesh, home, offset, spin: rotor} of drone.parts) {
      mesh.position.copy(home).addScaledVector(offset, spread);
      if (rotor) {
        spin.setFromAxisAngle(rotor.axis, rotor.direction * propellerAngle);
        mesh.quaternion.copy(rotor.home).multiply(spin);
      }
    }
    drone.rig.updateMatrixWorld(true);
    positionCamera(centered,progress,index);

    if (pointerDirty || (pointerCandidate && time - hoveringAt > .075)) {
      hoverSystem = pointerCandidate ? pick(pointerCandidate) : undefined;
      sequence.classList.toggle('is-pickable', Boolean(hoverSystem));
      pointerDirty = false;
      hoveringAt = time;
    }
    const focus = index < 0 ? undefined : steps[shownIndex < 0 ? index : shownIndex].dataset.system;
    shade(focus, 1 - aboutOpacity * .22, time);
    updateLeader();
    renderer.render(scene, camera);
  }

  sequence.addEventListener('pointermove', onPointer, {passive:true});
  sequence.addEventListener('pointerleave', onLeave);
  sequence.addEventListener('click', onClick);
  gsap.ticker.add(draw);
  draw(gsap.ticker.time, true);

  function start() {
    if (master || disposed || window.scrollY !== 0) return;
    gsap.registerPlugin(ScrollTrigger);
    // Reserve roughly five viewport heights for the inspection within this single pin.
    master = gsap.timeline({
      scrollTrigger:{
        trigger:sequence, start:'top top', end:'+=680%', scrub:1,
        pin:stage, pinSpacing:true, anticipatePin:1, onRefresh:measure,
        onLeave(self) {
          self.getTween()?.progress(1);
          self.animation.progress(1);
          draw(gsap.ticker.time, true);
          cardTween?.kill();
          cardSlot.hidden = true;
          shownIndex = -1;
        }
      }
    });
    master.to(stageState,{progress:1,duration:1,ease:'none'});
    document.addEventListener('click', onStageLink);
    window.addEventListener('hashchange', onHashChange);
    ScrollTrigger.refresh();
    snapToScroll(0);
  }

  function unmount() {
    if (disposed) return;
    disposed = true;
    window.clearTimeout(contextTimeout);
    cardTween?.kill();
    gsap.ticker.remove(draw);
    master?.scrollTrigger?.kill();
    master?.kill();
    observer.disconnect();
    sequence.removeEventListener('pointermove', onPointer);
    sequence.removeEventListener('pointerleave', onLeave);
    sequence.removeEventListener('click', onClick);
    document.removeEventListener('click', onStageLink);
    window.removeEventListener('hashchange', onHashChange);
    canvas.removeEventListener('webglcontextlost', onContextLoss);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    cardSlot.remove();
    sequence.classList.remove('is-pickable');
    document.body.classList.remove('has-drone');
    canvas.hidden = true;
    leader.setAttribute('hidden', '');
    for (const layer of layers) {
      layer.style.removeProperty('--stage-opacity');
      layer.inert = false;
    }
    leader.classList.remove('visible');
    drone.dispose();
    scene.environment = null;
    reflections.dispose();
    renderer.dispose();
  }

  return {
    start,
    reset() {
      if (master && !disposed) snapToScroll(0);
    },
    dispose:unmount
  };
}
