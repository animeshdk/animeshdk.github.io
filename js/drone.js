import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const focusGroups = {
  chassis: ['Body_Top_Shell','Body_Bottom_Shell','Arm_Sockets'],
  vibration: ['Arm_Tubes_Carbon','Motor_Mount_Pods','Motor_base','Motor_stator','Motor_windings','Motor_bell','Motor_magnets','Motor_shaft','Motor_accent'],
  rotor: ['Props_15in','Prop_Nuts'],
  composite: ['Smart_Batteries','Battery_Buttons','Battery_LEDs'],
  wave: ['Landing_Gear_Tubes','Landing_Gear_Joints','Landing_Gear_Feet']
};
const systemByGroup = new Map(Object.entries(focusGroups).flatMap(([system,names]) => names.map(name => [name,system])));
const secondaryGroups = ['Sensor_Windows','Arm_Hinges','Arm_Lock_Knobs','Arm_Hinge_Pins','Nav_LED_Front','Nav_LED_Rear',
  'Gimbal_Damper_Plates','Gimbal_Dampers','Gimbal_Motors','Gimbal_Accent','Gimbal_Arms','Camera_Head','Camera_Faceplate',
  'Camera_Lens_Barrels','Camera_Glass','GNSS_Mast','GNSS_Antenna'];

const motorSeparation = {
  Motor_Mount_Pods: -.13, Motor_base: -.055, Motor_stator: .09, Motor_windings: .17,
  Motor_bell: .32, Motor_magnets: .245, Motor_shaft: .54, Motor_accent: .39, Props_15in: .69, Prop_Nuts: .85
};

function makeFallback() {
  const root = new THREE.Group();
  root.name = 'Inspection_Quadcopter_700';
  const groups = new Map();
  for (const name of [...systemByGroup.keys(), ...secondaryGroups]) {
    const group = new THREE.Group();
    group.name = name;
    groups.set(name,group);
    root.add(group);
  }
  const surface = (color, metalness = .25) => new THREE.MeshStandardMaterial({color, metalness, roughness:.47});
  const carbon = surface(0x333a3d), shell = surface(0x525b5d), alloy = surface(0x8c9799,.58);
  const dark = surface(0x1b2529), copper = surface(0xbc7649,.5), indicator = surface(0xaadc64);
  function add(group, geometry, material, x,y,z) {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    groups.get(group).add(mesh);
    return mesh;
  }
  const box = (group,w,h,d,material,x,y,z) => add(group,new THREE.BoxGeometry(w,h,d),material,x,y,z);
  const cylinder = (group,r,h,material,x,y,z) => add(group,new THREE.CylinderGeometry(r,r,h,20),material,x,y,z);
  function rod(group,start,end,r,material) {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
    const direction = b.clone().sub(a);
    const mesh = add(group,new THREE.CylinderGeometry(r,r,direction.length(),12),material,0,0,0);
    mesh.position.copy(a).lerp(b,.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
    return mesh;
  }
  function housing(group,y,depth,material) {
    const shape = new THREE.Shape();
    shape.moveTo(-.084,-.16); shape.lineTo(.084,-.16); shape.lineTo(.128,-.086);
    shape.lineTo(.106,.125); shape.lineTo(.067,.17); shape.lineTo(-.067,.17);
    shape.lineTo(-.106,.125); shape.lineTo(-.128,-.086); shape.closePath();
    const mesh = add(group,new THREE.ExtrudeGeometry(shape,{depth,bevelSize:.012,bevelThickness:.008,bevelSegments:1}),material,0,y,0);
    mesh.rotation.x = -Math.PI/2;
  }
  housing('Body_Bottom_Shell',-.05,.032,carbon);
  housing('Body_Top_Shell',-.016,.04,shell);
  for (const side of [-1,1]) {
    box('Smart_Batteries',.06,.036,.131,dark,side*.043,.044,-.013);
    box('Battery_Buttons',.012,.008,.012,alloy,side*.048,.065,-.066);
    box('Battery_LEDs',.019,.005,.008,indicator,side*.048,.065,-.039);
    box('Sensor_Windows',.022,.019,.034,dark,side*.112,.007,.066);
    for (const end of [-1,1]) {
      const x=side*.265,z=end*.235;
      const socket=[side*.084,0,end*.109];
      box('Arm_Sockets',.062,.042,.048,shell,...socket);
      cylinder('Arm_Hinges',.024,.017,alloy,...socket);
      cylinder('Arm_Lock_Knobs',.015,.015,dark,side*.102,.022,end*.102);
      cylinder('Arm_Hinge_Pins',.008,.055,alloy,side*.089,0,end*.107);
      rod('Arm_Tubes_Carbon',socket,[x,0,z],.018,carbon);
      cylinder('Motor_Mount_Pods',.044,.016,carbon,x,.004,z);
      cylinder('Motor_base',.036,.012,alloy,x,.018,z);
      cylinder('Motor_stator',.03,.012,dark,x,.025,z);
      cylinder('Motor_windings',.031,.008,copper,x,.032,z);
      cylinder('Motor_magnets',.029,.008,alloy,x,.035,z);
      cylinder('Motor_bell',.035,.024,shell,x,.039,z);
      cylinder('Motor_shaft',.008,.042,alloy,x,.046,z);
      cylinder('Motor_accent',.036,.004,copper,x,.052,z);
      const prop = box('Props_15in',.295,.008,.030,carbon,x,.061,z);
      prop.rotation.y = side*end*.56;
      cylinder('Prop_Nuts',.013,.012,alloy,x,.073,z);
      box(end>0?'Nav_LED_Front':'Nav_LED_Rear',.026,.008,.008,indicator,x,-.005,z+end*.045);
      const foot=[side*.139,-.146,end*.116];
      rod('Landing_Gear_Tubes',[side*.077,-.04,end*.088],foot,.009,carbon);
      cylinder('Landing_Gear_Joints',.017,.017,alloy,side*.081,-.057,end*.09);
      box('Landing_Gear_Feet',.037,.012,.022,dark,...foot);
    }
  }
  box('Gimbal_Damper_Plates',.097,.009,.056,carbon,0,-.063,.104);
  cylinder('Gimbal_Dampers',.012,.019,dark,0,-.074,.106);
  cylinder('Gimbal_Motors',.025,.013,alloy,0,-.09,.129);
  cylinder('Gimbal_Accent',.026,.005,copper,0,-.099,.129);
  box('Gimbal_Arms',.074,.019,.034,shell,0,-.103,.122);
  box('Camera_Head',.068,.038,.043,carbon,0,-.117,.141);
  box('Camera_Faceplate',.056,.03,.007,alloy,0,-.117,.166);
  cylinder('Camera_Lens_Barrels',.013,.013,dark,0,-.117,.173).rotation.x=Math.PI/2;
  cylinder('Camera_Glass',.009,.006,surface(0x366673,.5),0,-.117,.182).rotation.x=Math.PI/2;
  cylinder('GNSS_Mast',.007,.057,carbon,0,.072,-.104);
  cylinder('GNSS_Antenna',.019,.017,dark,0,.107,-.104);
  return root;
}

function familyOf(mesh) {
  for (let node = mesh; node; node = node.parent) {
    if (systemByGroup.has(node.name) || secondaryGroups.includes(node.name)) return node.name;
  }
  return '';
}

function explosionOffset(name, center, max, hubs) {
  const [x,y,z] = center.toArray();
  const scale = max*0.47;
  const lateral = new THREE.Vector3(x,0,z);
  // Keep adjacent parts of each motor and arm cluster on the same radial lane.
  if (name in motorSeparation || /^(Arm_|Nav_LED_)/.test(name)) {
    if (name in motorSeparation && hubs.length) {
      const nearest = hubs.reduce((best,hub) =>
        (hub.x-x)**2+(hub.z-z)**2 < (best.x-x)**2+(best.z-z)**2 ? hub : best);
      lateral.set(nearest.x,0,nearest.z);
    }
    if (lateral.lengthSq() > .0001) lateral.normalize().multiplyScalar(.30*max);
    return lateral.setY((motorSeparation[name] ?? (/Hinge|Lock/.test(name) ? .12 : .03))*scale);
  }
  if (name === 'Body_Top_Shell') return new THREE.Vector3(0,.43*scale,0);
  if (name === 'Body_Bottom_Shell') return new THREE.Vector3(0,-.28*scale,0);
  if (name.startsWith('GNSS')) return new THREE.Vector3(0,(name==='GNSS_Antenna'?.93:.72)*scale,0);
  if (/^Smart_Batteries|^Battery_/.test(name)) {
    return new THREE.Vector3(Math.sign(x || z || 1)*.30*scale,(name==='Smart_Batteries'?.40:.61)*scale,-.31*scale);
  }
  if (name.startsWith('Landing_Gear')) return new THREE.Vector3(Math.sign(x)*.26*scale,-(name.endsWith('Feet')?.78:.56)*scale,Math.sign(z)*.13*scale);
  if (/^Camera_|^Gimbal_/.test(name)) {
    const forward = Math.abs(z)>1e-4 ? Math.sign(z) : 1;
    const layer = name.startsWith('Camera_') ? .47 : .28;
    return new THREE.Vector3(x*.25,-layer*scale,forward*(layer+.04)*scale);
  }
  return new THREE.Vector3(Math.sign(x||.1)*.26*scale,Math.sign(y||.1)*.21*scale,Math.sign(z)*.17*scale);
}

export async function loadDrone() {
  const url = new URL('../assets/drone.glb',import.meta.url);
  let model, modelSource = 'cad';
  try {
    const response = await fetch(url,{signal:AbortSignal.timeout(12500)});
    if (!response.ok) throw new Error('Model unavailable');
    const data = await response.arrayBuffer();
    model = (await new GLTFLoader().parseAsync(data,new URL('./',url).href)).scene;
    if (!model.getObjectByName('Inspection_Quadcopter_700')) throw new Error('Assembly root missing');
  } catch {
    model = makeFallback();
    modelSource = 'procedural';
  }

  const rig = new THREE.Group();
  const assembly = new THREE.Group();
  rig.add(assembly);
  assembly.add(model);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const rawSize = box.getSize(new THREE.Vector3());
  const max = 2.25;
  const scale = max/Math.max(rawSize.x,rawSize.y,rawSize.z,.001);
  assembly.scale.setScalar(scale);
  assembly.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-scale);
  rig.updateMatrixWorld(true);

  const parts = [];
  const bySystem = new Map(Object.keys(focusGroups).map(system=>[system,[]]));
  const hubs = [];
  model.getObjectByName('Motor_base')?.traverse(node => {
    if (node.isMesh) hubs.push(new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3()));
  });
  const inverse = new THREE.Matrix3();
  const tempQuat = new THREE.Quaternion();
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    const name = familyOf(mesh);
    const system = systemByGroup.get(name);
    const center = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
    const home = mesh.position.clone();
    const offset = explosionOffset(name,center,max,hubs);
    offset.applyMatrix3(inverse.setFromMatrix4(mesh.parent.matrixWorld).invert());

    let spin = null;
    if (system === 'rotor') {
      mesh.geometry.computeBoundingBox();
      const hub = mesh.geometry.boundingBox.getCenter(new THREE.Vector3());
      // CAD meshes carry their offsets in vertex space; translate each hub to its own local origin.
      mesh.geometry = mesh.geometry.clone().translate(-hub.x,-hub.y,-hub.z);
      home.add(hub.multiply(mesh.scale).applyQuaternion(mesh.quaternion));
      mesh.position.copy(home);
      mesh.getWorldQuaternion(tempQuat);
      spin = {
        axis: new THREE.Vector3(0,1,0).applyQuaternion(tempQuat.invert()),
        home: mesh.quaternion.clone(),
        direction: center.x*center.z < 0 ? -1 : 1
      };
    }

    const originals = Array.isArray(mesh.material)?mesh.material:[mesh.material];
    const materials = originals.map(material => {
      const live = material.clone();
      return {live, color:live.color?.clone(), emission:live.emissive?.clone(), strength:live.emissiveIntensity??1};
    });
    mesh.material = Array.isArray(mesh.material)?materials.map(m=>m.live):materials[0].live;
    mesh.updateMatrixWorld(true);
    const anchor = mesh.worldToLocal(center.clone());
    const part = {mesh, home, offset, spin, materials, system, anchor};
    mesh.userData.system = system;
    if (system) bySystem.get(system).push(part);
    parts.push(part);
  });

  return {rig,parts,bySystem,modelSource};
}

