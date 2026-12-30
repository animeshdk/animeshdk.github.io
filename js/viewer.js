import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { loadDrone } from './drone.js';

gsap.registerPlugin(ScrollTrigger);

const clamp = (value) => Math.max(0, Math.min(value, 1));
const smooth = (value) => { const t = clamp(value); return t * t * (3 - 2 * t); };
const between = (value, start, end) => smooth((value - start) / Math.max(1, end - start));
const orbitByChapter = [-.08, .15, -.17, .10, -.11];
const pitchByChapter = [.48, .43, .58, .53, .35];

export async function mountViewer(enabled = () => true) {
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('drone-canvas');
  const sequence = document.getElementById('sequence');
  const about = document.getElementById('about');
  const systems = document.getElementById('exploded-view');
  const reassemble = document.getElementById('reassemble');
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
  drone.weave.anisotropy = Math.min(12, renderer.capabilities.getMaxAnisotropy());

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

  // The slot is a sibling of the decorative layers inside the pinned stage.
  stage.removeAttribute('aria-hidden');
  canvas.setAttribute('aria-hidden', 'true');
  leader.setAttribute('aria-hidden', 'true');
  const cardSlot = document.createElement('aside');
  cardSlot.className = 'project-slot';
  cardSlot.setAttribute('aria-label', 'Active drone system');
  cardSlot.hidden = true;
  cardSlot.innerHTML = '<div class="slot-card"></div><nav class="slot-navigation" aria-label="Drone projects"><button type="button" data-direction="-1" aria-label="Previous project">←</button><span aria-live="polite"></span><button type="button" data-direction="1" aria-label="Next project">→</button></nav>';
  stage.append(cardSlot);

  const cardContent = cardSlot.querySelector('.slot-card');
  const cardNavigation = cardSlot.querySelector('.slot-navigation');
  const chapterStatus = cardNavigation.querySelector('span');
  const chapterButtons = [...cardNavigation.querySelectorAll('button')];

  document.body.classList.add('has-drone');
  stage.hidden = false;
  stage.dataset.model = drone.modelSource;

  const tracker = {progress:0};
  let layout, view;
  let activeIndex = -1;
  let shownIndex = -1;
  let cardTween;
  let hoverSystem;
  let pointerCandidate;
  let pointerDirty = false;
  let hoveringAt = -1;
  let previous, propellerAngle = 0;
  let yaw = 0, pitch = .36;
  let show = true;
  let invalidContext = false;
  let contextTimeout;
  let disposed = false;

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const targetPoint = new THREE.Vector3();
  const highlight = new THREE.Color(0xc8ff4d);
  const spin = new THREE.Quaternion();
  const hits = [];
  const interactiveMeshes = drone.parts.map(part => part.mesh);
  const rigBounds = new THREE.Box3();
  const leaderBounds = new THREE.Box3();
  const fitBounds = new THREE.Box3();
  const aim = new THREE.Vector3();
  const outward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0,1,0);
  const worldToFit = new THREE.Matrix4();
  const meshToFit = new THREE.Matrix4();

  function measure() {
    view = stage.getBoundingClientRect();
    if (!view.width || !view.height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(view.width, view.height, false);
    camera.aspect = view.width / view.height;
    leader.setAttribute('viewBox', `0 0 ${view.width} ${view.height}`);
    const base = sequence.getBoundingClientRect().top;
    const top = element => element.getBoundingClientRect().top - base;
    layout = {
      total:Math.max(1, sequence.offsetHeight - view.height),
      about:top(about),
      aboutHeight:about.offsetHeight,
      systems:top(systems),
      steps:steps.map(top),
      closing:top(reassemble)
    };
  }

  measure();
  const tween = gsap.to(tracker, {
    progress:1,
    ease:'none',
    scrollTrigger:{
      trigger:sequence,
      start:'top top',
      end:'bottom bottom',
      scrub:.38,
      pin:stage,
      pinSpacing:false,
      anticipatePin:1,
      onRefresh:measure
    }
  });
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

  function systemAt(y, height) {
    const middle = y + height * .52;
    if (middle < layout.systems || middle > layout.closing) return -1;
    return Math.max(0, layout.steps.findLastIndex(top => top <= middle));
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

  cardNavigation.addEventListener('click', event => {
    const button = event.target.closest('button[data-direction]');
    if (!button || button.getAttribute('aria-disabled') === 'true' || shownIndex < 0) return;
    const next = shownIndex + Number(button.dataset.direction);
    const trigger = tween.scrollTrigger;
    const y = layout.steps[next] - view.height * .36;
    window.scrollTo({top:trigger.start + Math.max(0, Math.min(layout.total, y)), behavior:'smooth'});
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
    const targetNode = drone.targets.get(system);
    if (!targetNode || leaderBounds.setFromObject(targetNode).isEmpty()) {
      leader.classList.remove('visible');
      return;
    }

    // Read the selected CAD group's world bounds after the pose and camera matrices are current.
    leaderBounds.getCenter(targetPoint).project(camera);
    const rect = stage.getBoundingClientRect();
    const card = cardContent.firstElementChild.getBoundingClientRect();
    const x = (targetPoint.x + 1) * .5 * rect.width;
    const y = (1 - targetPoint.y) * .5 * rect.height;
    if (targetPoint.z < -1 || targetPoint.z > 1 || !Number.isFinite(x + y)) {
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

  function fittedDistance(fraction) {
    right.crossVectors(worldUp, outward).normalize();
    up.crossVectors(outward, right);
    worldToFit.set(
      right.x, right.y, right.z, -right.dot(aim),
      up.x, up.y, up.z, -up.dot(aim),
      outward.x, outward.y, outward.z, -outward.dot(aim),
      0, 0, 0, 1
    );
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfWidth = halfHeight * camera.aspect;
    let distance = 1.1;

    // Use each moving part's bounds rather than the loose diagonal of the entire assembly.
    // Horizontal fit keeps the geometry inside narrower desktop viewports.
    for (const {mesh} of drone.parts) {
      meshToFit.multiplyMatrices(worldToFit, mesh.matrixWorld);
      fitBounds.copy(mesh.geometry.boundingBox).applyMatrix4(meshToFit);
      const vertical = Math.max(Math.abs(fitBounds.min.y), Math.abs(fitBounds.max.y)) / (halfHeight * fraction);
      const horizontal = Math.max(Math.abs(fitBounds.min.x), Math.abs(fitBounds.max.x)) / (halfWidth * .93);
      distance = Math.max(distance, fitBounds.max.z + Math.max(vertical, horizontal));
    }
    return distance;
  }

  function positionCamera(centered, zoom, index, delta) {
    yaw = THREE.MathUtils.damp(yaw, (orbitByChapter[index] ?? 0) * zoom, 5.8, delta);
    pitch = THREE.MathUtils.damp(pitch, THREE.MathUtils.lerp(.36, pitchByChapter[index] ?? .46, zoom), 5.8, delta);
    outward.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    rigBounds.setFromObject(drone.rig).getCenter(aim).multiplyScalar(centered);
    camera.fov = THREE.MathUtils.lerp(34, 29, zoom);
    const desiredHeight = THREE.MathUtils.lerp(.55, .75, zoom);
    const distance = centered > 0 ? THREE.MathUtils.lerp(6.05, fittedDistance(desiredHeight), centered) : 6.05;
    camera.position.copy(aim).addScaledVector(outward, distance);
    camera.lookAt(aim);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }

  function shade(focus, aboutDim) {
    for (const {live, system, color, emission, strength, isLed} of drone.materials) {
      const active = focus && system === focus;
      const hovered = hoverSystem && system === hoverSystem;
      const dim = focus && !active && !hovered ? .59 : 1;
      live.color.copy(color).multiplyScalar(dim * aboutDim);
      live.emissive.copy(emission);
      if (isLed) {
        live.emissiveIntensity = strength * dim * aboutDim;
      } else {
        if (active || hovered) {
          live.color.lerp(highlight, hovered ? .19 : .075);
          live.emissive.lerp(highlight, hovered ? .50 : .39);
        }
        live.emissiveIntensity = hovered ? .53 : active ? .32 : 1;
      }
    }
  }

  function draw(time) {
    if (!layout || !show || invalidContext || document.hidden) return;
    const delta = Math.min(.05, Math.max(0, previous === undefined ? 1 / 60 : time - previous));
    previous = time;
    const height = view.height;
    const y = tracker.progress * layout.total;
    const centeredAt = layout.about + layout.aboutHeight * .28;
    const centered = between(y, layout.about - height * .72, centeredAt);
    const exploded = between(y, centeredAt, layout.steps[0] + height * .11);
    const closing = between(y, layout.closing - height * .22, layout.total);
    const spread = exploded * (1 - closing);
    const zoom = between(y, layout.systems - height * .56, layout.steps[0] + height * .01) * (1 - closing);
    const index = systemAt(y, height);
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
    propellerAngle += delta * (1 - centered) * 8.5;
    for (const {mesh, home, offset, spin: rotor} of drone.parts) {
      mesh.position.copy(home).addScaledVector(offset, spread);
      if (rotor) {
        spin.setFromAxisAngle(rotor.axis, rotor.direction * propellerAngle);
        mesh.quaternion.copy(rotor.home).multiply(spin);
      }
    }
    drone.rig.updateMatrixWorld(true);
    positionCamera(centered, zoom, index, delta);

    if (pointerDirty || (pointerCandidate && time - hoveringAt > .075)) {
      hoverSystem = pointerCandidate ? pick(pointerCandidate) : undefined;
      sequence.classList.toggle('is-pickable', Boolean(hoverSystem));
      pointerDirty = false;
      hoveringAt = time;
    }
    const focus = index < 0 ? undefined : steps[shownIndex < 0 ? index : shownIndex].dataset.system;
    shade(focus, 1 - centered * .22 * (1 - exploded));
    updateLeader();
    renderer.render(scene, camera);
  }

  sequence.addEventListener('pointermove', onPointer, {passive:true});
  sequence.addEventListener('pointerleave', onLeave);
  sequence.addEventListener('click', onClick);
  gsap.ticker.add(draw);
  ScrollTrigger.refresh();

  function unmount() {
    if (disposed) return;
    disposed = true;
    window.clearTimeout(contextTimeout);
    cardTween?.kill();
    gsap.ticker.remove(draw);
    tween.scrollTrigger?.kill();
    tween.kill();
    observer.disconnect();
    sequence.removeEventListener('pointermove', onPointer);
    sequence.removeEventListener('pointerleave', onLeave);
    sequence.removeEventListener('click', onClick);
    canvas.removeEventListener('webglcontextlost', onContextLoss);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    cardSlot.remove();
    sequence.classList.remove('is-pickable');
    document.body.classList.remove('has-drone');
    stage.hidden = true;
    stage.setAttribute('aria-hidden', 'true');
    leader.classList.remove('visible');
    drone.dispose();
    scene.environment = null;
    reflections.dispose();
    renderer.dispose();
  }

  return unmount;
}
