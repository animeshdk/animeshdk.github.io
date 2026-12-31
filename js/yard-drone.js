import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
const SKIN = '#1A1D2B';
const ACCENT = '#F0653F';

function makeQuadcopter() {
  const drone = new THREE.Group();
  drone.name = 'Yard quadcopter';
  const shell = new THREE.MeshStandardMaterial({color:SKIN, metalness:.35, roughness:.43});
  const alloy = new THREE.MeshStandardMaterial({color:'#303646', metalness:.6, roughness:.31});
  const accent = new THREE.MeshStandardMaterial({color:ACCENT, roughness:.4, emissive:ACCENT, emissiveIntensity:.2});
  const prop = new THREE.MeshStandardMaterial({color:'#242937', roughness:.35});
  const add = (parent, geometry, material, x, y, z) => {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x,y,z);
    parent.add(part);
    return part;
  };
  add(drone, new RoundedBoxGeometry(25,8,31,3,3), shell,0,0,0);
  add(drone, new RoundedBoxGeometry(16,3,20,1.2,2), alloy,0,4,-2);
  add(drone, new RoundedBoxGeometry(15,2,4,.8,2), accent,0,2,15);
  add(drone, new RoundedBoxGeometry(8,5,5,1.5,2), alloy,0,-3,15);

  const rotors = [];
  const motorGeometry = new THREE.CylinderGeometry(4.6,4.2,5,16);
  const bladeGeometry = new RoundedBoxGeometry(11.2,1,3.25,.45,2);
  const hubGeometry = new THREE.CylinderGeometry(2.4,2.8,2.1,12);
  const localX = new THREE.Vector3(1,0,0);
  for (const side of [-1,1]) for (const end of [-1,1]) {
    const x=side*21, z=end*17;
    const start = new THREE.Vector3(side*6,-1,end*5);
    const finish = new THREE.Vector3(x,-1,z);
    const midpoint = start.clone().lerp(finish,.5);
    const arm = add(drone, new RoundedBoxGeometry(start.distanceTo(finish)+2,3.2,4.3,1.2,2), shell,midpoint.x,midpoint.y,midpoint.z);
    arm.quaternion.setFromUnitVectors(localX,finish.sub(start).normalize());
    add(drone,motorGeometry,alloy,x,0,z);
    add(drone,hubGeometry,accent,x,-2.25,z);
    const rotor=new THREE.Group();
    rotor.position.set(x,3.8,z);
    add(rotor,bladeGeometry,prop,-5.4,0,0).rotation.x=.16;
    add(rotor,bladeGeometry,prop,5.4,0,0).rotation.x=-.16;
    add(rotor,hubGeometry,alloy,0,.1,0);
    drone.add(rotor);
    rotors.push({rotor,direction:side*end});
  }
  return {drone,rotors};
}

function refuge(sky, bounds, preferredRadius) {
  const gap=6;
  const pockets=[
    {x0:sky.x0,x1:Math.min(sky.x1,bounds.x0-gap),y0:sky.y0,y1:sky.y1},
    {x0:Math.max(sky.x0,bounds.x1+gap),x1:sky.x1,y0:sky.y0,y1:sky.y1},
    {x0:sky.x0,x1:sky.x1,y0:sky.y0,y1:Math.min(sky.y1,bounds.y0-gap)},
    {x0:sky.x0,x1:sky.x1,y0:Math.max(sky.y0,bounds.y1+gap),y1:sky.y1}
  ].map((area,index)=>({
    area, index,
    radius:Math.min(preferredRadius,(area.x1-area.x0)/2,(area.y1-area.y0)/2)
  })).filter(option=>option.radius>=9);
  return pockets.reduce((best,option)=>!best || option.radius>best.radius ? option : best,null);
}

export function createYardDrone(scene, camera, stage, reduced) {
  const {drone,rotors}=makeQuadcopter();
  scene.add(drone);
  drone.visible=false;
  const pointer=new THREE.Vector2();
  const projection=new THREE.Vector2();
  const ray=new THREE.Raycaster();
  const plane=new THREE.Plane(new THREE.Vector3(0,0,1),-75);
  let sky, width, height, radius, unitsPerPixel;
  let x, y, size, previousTime;
  let currentCard, destination;

  stage.addEventListener('pointermove',event=>{
    if(reduced || event.pointerType!=='mouse') return;
    const rect=stage.getBoundingClientRect();
    pointer.set(clamp((event.clientX-rect.left)/rect.width*2-1,-1,1),clamp((event.clientY-rect.top)/rect.height*2-1,-1,1));
  },{passive:true});
  stage.addEventListener('pointerleave',()=>pointer.set(0,0));

  function layout(w,h,rail,pileTop,worldScale) {
    width=w; height=h; unitsPerPixel=worldScale;
    sky={x0:10,x1:w-10,y0:rail+12,y1:Math.min(h-12,pileTop-9)};
    radius=Math.min(clamp(w*.035,18,40),(sky.y1-sky.y0)*.29);
    currentCard=null;
    if(x===undefined){
      x=(sky.x0+sky.x1)/2;
      y=(sky.y0+sky.y1)/2;
      size=radius;
    }
  }

  function update(now, bounds, cardVisible) {
    const dt=previousTime===undefined ? 1/60 : Math.min(.05,Math.max(.001,(now-previousTime)/1000));
    previousTime=now;
    if(!sky || radius<9){
      drone.visible=false;
      return;
    }
    if(bounds!==currentCard){
      currentCard=bounds;
      destination=bounds ? refuge(sky,bounds,radius) : null;
    }
    if(bounds && !destination && cardVisible){
      drone.visible=false;
      return;
    }
    const goal=destination?.area??sky;
    const goalSize=destination?.radius??radius;
    const ease=reduced?1:1-Math.exp(-dt*(bounds?7:3.4));
    size=Math.min(radius,mix(size,goalSize,ease));
    if(cardVisible && destination) size=Math.min(size,goalSize);
    const margin=destination?goalSize:radius;
    const mx=(goal.x0+goal.x1)/2, my=(goal.y0+goal.y1)/2;
    const rangeX=(goal.x1-goal.x0)/2-margin, rangeY=(goal.y1-goal.y0)/2-margin;
    const targetX=destination
      ? (destination.index===1 ? goal.x1-margin : goal.x0+margin)
      : mx-pointer.x*rangeX;
    const targetY=destination
      ? goal.y0+margin
      : my-pointer.y*rangeY;
    const beforeX=x, beforeY=y;
    const limit=cardVisible && destination ? goal : sky;
    x=clamp(mix(x,targetX,ease),limit.x0+size,limit.x1-size);
    y=clamp(mix(y,targetY,ease),limit.y0+size,limit.y1-size);
    const bob=reduced?0:Math.sin(now*.0031)*Math.min(3,rangeY*.25);
    const displayY=clamp(y+bob,limit.y0+size,limit.y1-size);
    projection.set(x/width*2-1,1-displayY/height*2);
    ray.setFromCamera(projection,camera);
    drone.visible=Boolean(ray.ray.intersectPlane(plane,drone.position));
    drone.scale.setScalar(size*unitsPerPixel/55);

    const bank=reduced?0:clamp((x-beforeX)/dt*.002,-.22,.22);
    const pitch=reduced?0:clamp((y-beforeY)/dt*.0015,-.16,.16);
    drone.rotation.z=mix(drone.rotation.z,-bank,ease);
    drone.rotation.x=mix(drone.rotation.x,.14+pitch,ease);
    drone.rotation.y=reduced?-.24:-.24+Math.sin(now*.0012)*.065;
    if(!reduced) for(const {rotor,direction} of rotors){
      rotor.rotation.y+=direction*dt*25;
    }
  }
  return {layout,update};
}
