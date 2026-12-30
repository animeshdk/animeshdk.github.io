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

const surfaces = {
  composite: {color:0x1b1e23,roughness:.42,metalness:.25,clearcoat:.3,clearcoatRoughness:.39},
  carbon: {color:0xffffff,roughness:.32,metalness:.18,clearcoat:.65,clearcoatRoughness:.27},
  gunmetal: {color:0x4c525c,roughness:.22,metalness:.9,anisotropy:.48},
  copper: {color:0xc47135,roughness:.25,metalness:.92},
  glass: {color:0x05070a,roughness:.05,metalness:0,clearcoat:1,clearcoatRoughness:.05,ior:1.5},
  lime: {color:0x718c27,roughness:.25,metalness:0,emissive:0xc8ff4d,emissiveIntensity:2.15},
  red: {color:0x971e19,roughness:.24,metalness:0,emissive:0xff3b30,emissiveIntensity:2.15},
  graphite: {color:0x2c3138,roughness:.49,metalness:.34,clearcoat:.21,clearcoatRoughness:.43}
};
const surfaceByGroup = new Map([
  ...['Body_Top_Shell','Body_Bottom_Shell','Smart_Batteries','Camera_Head'].map(name=>[name,'composite']),
  ...['Arm_Tubes_Carbon','Landing_Gear_Tubes','Props_15in'].map(name=>[name,'carbon']),
  ...['Motor_bell','Motor_base','Motor_shaft','Prop_Nuts','Arm_Hinges','Arm_Lock_Knobs','Landing_Gear_Joints',
    'Motor_stator','Motor_magnets','Arm_Hinge_Pins','Camera_Lens_Barrels'].map(name=>[name,'gunmetal']),
  ['Motor_windings','copper'],['Camera_Glass','glass'],['Sensor_Windows','glass'],
  ['Nav_LED_Front','lime'],['Battery_LEDs','lime'],['Nav_LED_Rear','red']
]);

function wovenCarbon() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tile = 16;
  ctx.fillStyle = '#141619';
  ctx.fillRect(0,0,128,128);
  for (let row=0; row<8; row++) {
    for (let col=0; col<8; col++) {
      const x=col*tile, y=row*tile;
      const vertical = (row+col)%4<2;
      const shade = vertical ? ctx.createLinearGradient(x,y,x+tile,y) : ctx.createLinearGradient(x,y,x,y+tile);
      shade.addColorStop(0,'#111316');
      shade.addColorStop(.19,vertical?'#30353a':'#24282d');
      shade.addColorStop(.63,vertical?'#252a2e':'#1c2024');
      shade.addColorStop(1,'#141619');
      ctx.fillStyle=shade;
      ctx.fillRect(x,y,tile,tile);
      ctx.fillStyle='#c4d0da15';
      for (let fiber=2; fiber<tile; fiber+=3) {
        if (vertical) ctx.fillRect(x+fiber,y,1,tile);
        else ctx.fillRect(x,y+fiber,tile,1);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.name='Woven charcoal carbon fiber';
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  return texture;
}

function mapSurfaceUVs(mesh) {
  const geometry=mesh.geometry;
  geometry.computeBoundingBox();
  const bounds=geometry.boundingBox;
  const scale=mesh.getWorldScale(new THREE.Vector3()).toArray();
  const extents=bounds.getSize(new THREE.Vector3()).toArray();
  const [u,v]=[0,1,2].sort((a,b)=>extents[b]*scale[b]-extents[a]*scale[a]);
  const min=bounds.min.toArray();
  const position=geometry.attributes.position;
  const accessors=[position.getX,position.getY,position.getZ];
  const readU=accessors[u].bind(position);
  const readV=accessors[v].bind(position);
  const uv=new Float32Array(position.count*2);
  // A carbon tile contains eight bundles. Use world scale for a consistent visible weave pitch.
  for (let i=0;i<position.count;i++) {
    uv[2*i]=(readU(i)-min[u])*scale[u]*6;
    uv[2*i+1]=(readV(i)-min[v])*scale[v]*6;
  }
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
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
  let model, root, modelSource = 'cad';
  try {
    const response = await fetch(url,{signal:AbortSignal.timeout(12500)});
    if (!response.ok) throw new Error('Model unavailable');
    const data = await response.arrayBuffer();
    model = (await new GLTFLoader().parseAsync(data,new URL('./',url).href)).scene;
    root=model.getObjectByName('Inspection_Quadcopter_700');
    if (!root) throw new Error('Assembly root missing');
  } catch {
    model = makeFallback();
    root = model;
    modelSource = 'procedural';
  }

  const rig = new THREE.Group();
  const orientation = new THREE.Group();
  const assembly = new THREE.Group();
  rig.add(orientation);
  orientation.add(assembly);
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
  // GLTFLoader makes duplicate node names unique. Its userData retains the original CAD names.
  const groups = new Map(root.children.map(group=>[group.userData.name??group.name,group]));
  const centerOf=(node)=>new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
  const housing=groups.get('Camera_Head');
  if (housing) {
    // Level the original CAD heading against the camera housing, so +Z is forward and +X is camera-right.
    const nose=centerOf(housing).sub(centerOf(root));
    const heading=Math.abs(nose.x)>Math.abs(nose.z)?Math.sign(nose.x)*Math.PI/2:nose.z<0?Math.PI:0;
    orientation.rotation.y=-heading;
    rig.updateMatrixWorld(true);
  }

  function meshesOf(name) {
    const meshes=[];
    groups.get(name)?.traverse(node=>{if(node.isMesh)meshes.push(node);});
    return meshes;
  }
  const hubs=meshesOf('Motor_base').map(centerOf);
  const frontRight=hubs.length?hubs.reduce((a,b)=>b.x+b.z>a.x+a.z?b:a):new THREE.Vector3(1,0,1);
  const horizontalDistance=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
  const closest=(name,point=frontRight)=>{
    let best, distance=Infinity;
    for (const mesh of meshesOf(name)) {
      const candidate=horizontalDistance(centerOf(mesh),point);
      if (candidate<distance) {best=mesh;distance=candidate;}
    }
    return best;
  };
  const bell=closest('Motor_bell');
  const propeller=closest('Props_15in');
  const battery=closest('Smart_Batteries');
  const tube=closest('Landing_Gear_Tubes');
  const makeTarget=(anchor, framing)=>({anchor,framing:framing.filter(([node])=>node)});
  const targets=new Map([
    ['chassis',makeTarget(groups.get('Body_Top_Shell'),[[groups.get('Body_Top_Shell'),.62],[groups.get('Body_Bottom_Shell'),.38]])],
    ['vibration',makeTarget(bell,[[bell,.62],[closest('Arm_Tubes_Carbon'),.18],[closest('Motor_windings'),.20]])],
    ['rotor',makeTarget(propeller,[[propeller,1]])],
    ['composite',makeTarget(battery,[[battery,.76],[groups.get('Smart_Batteries'),.24]])],
    ['wave',makeTarget(tube,[[tube,.63],[closest('Landing_Gear_Joints'),.37]])]
  ]);
  const focalMeshes=new Set([...targets.values()].flatMap(target=>target.framing.map(([node])=>node)));
  const batteryX=battery?centerOf(battery).x:0;

  function isFocalPart(system,name,mesh,center) {
    if (focalMeshes.has(mesh)) return true;
    if (system==='chassis') return name.startsWith('Body_');
    if (system==='composite') return Math.sign(center.x)===Math.sign(batteryX);
    if (!system||!hubs.length) return false;
    const nearest=hubs.reduce((best,hub)=>horizontalDistance(hub,center)<horizontalDistance(best,center)?hub:best);
    return nearest===frontRight;
  }
  const weave=wovenCarbon();
  const materials=new Map();
  const discardedMaterials=new Set();
  const discardedGeometries=new Set();
  const geometries=new Set();
  function materialFor(name,system,focal) {
    const profile=surfaceByGroup.get(name)??'graphite';
    const key=profile+' '+(system??'')+' '+focal;
    if (!materials.has(key)) {
      const live=new THREE.MeshPhysicalMaterial(surfaces[profile]);
      live.name=profile+' aerospace finish';
      if (profile==='carbon') live.map=weave;
      materials.set(key,{live,system,focal,emission:live.emissive.clone(),strength:live.emissiveIntensity,isLed:profile==='lime'||profile==='red'});
    }
    return materials.get(key).live;
  }
  const inverse = new THREE.Matrix3();
  const tempQuat = new THREE.Quaternion();
  for (const [name,group] of groups) {
    const system = systemByGroup.get(name);
    group.traverse(mesh => {
      if (!mesh.isMesh) return;
      const center = centerOf(mesh);
      const focal = isFocalPart(system,name,mesh,center);
      const home = mesh.position.clone();
      const offset = explosionOffset(name,center,max,hubs).multiplyScalar(.55);
      offset.applyMatrix3(inverse.setFromMatrix4(mesh.parent.matrixWorld).invert());

      const profile=surfaceByGroup.get(name);
      const needsUV=(profile==='carbon'||profile==='gunmetal')&&!mesh.geometry.hasAttribute('uv');
      if (needsUV||system==='rotor') {
        discardedGeometries.add(mesh.geometry);
        mesh.geometry=mesh.geometry.clone();
      }
      if (needsUV) mapSurfaceUVs(mesh);

      let spin = null;
      if (system === 'rotor') {
        mesh.geometry.computeBoundingBox();
        const hub = mesh.geometry.boundingBox.getCenter(new THREE.Vector3());
        // CAD meshes carry their offsets in vertex space; translate each hub to its own local origin.
        mesh.geometry.translate(-hub.x,-hub.y,-hub.z);
        home.add(hub.multiply(mesh.scale).applyQuaternion(mesh.quaternion));
        mesh.position.copy(home);
        mesh.getWorldQuaternion(tempQuat);
        spin = {
          axis: new THREE.Vector3(0,1,0).applyQuaternion(tempQuat.invert()),
          home: mesh.quaternion.clone(),
          direction: center.x*center.z < 0 ? -1 : 1
        };
      }

      for (const old of [].concat(mesh.material)) discardedMaterials.add(old);
      mesh.material=materialFor(name,system,focal);
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      geometries.add(mesh.geometry);
      mesh.userData.system = system;
      parts.push({mesh,home,offset,spin});
    });
  }

  for (const old of discardedMaterials) old.dispose();
  for (const old of discardedGeometries) if (!geometries.has(old)) old.dispose();

  return {
    rig,parts,targets,weave,modelSource,materials:[...materials.values()],
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const {live} of materials.values()) live.dispose();
      weave.dispose();
    }
  };
}

