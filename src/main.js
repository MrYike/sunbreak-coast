import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createSurfEffects } from './surf-effects.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import './style.css';
import { prepareOcean, animateOcean } from './ocean.js';
import { makeBreakingSurf } from './breaking-surf.js';
import { dressCoast, updateCoast, blocksWalker } from './coastal.js';

const el = (id) => document.getElementById(id);
const viewport = el('viewport');
const assets = {
  island: new URL('./models/island.glb', import.meta.url).href,
  character: new URL('./models/protagonist.glb', import.meta.url).href,
  map: new URL('./models/map.jpg', import.meta.url).href,
};
const settings = { spawn: [-103.3, 547.07], walk: 3.8, sprint: 7.3, acceleration: 15 };
const keys = new Set();
const nav = ['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'];
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x83c8eb);
scene.fog = new THREE.FogExp2(0x91ccee, 0.00047);
const camera = new THREE.PerspectiveCamera(56, 1, .16, 13000);
const pivot = new THREE.Group();
scene.add(pivot);
const hemi = new THREE.HemisphereLight(0xd7ebff, 0xa48b6e, 2.15);
const sun = new THREE.DirectionalLight(0xffe7c2, 2.55);
sun.position.set(-75, 100, 48);
scene.add(hemi,sun);
let renderer;
let terrain;
let animated = [];
let playing = false;
let overview = false;
let yaw = -1.62;
let pitch = .35;
let distance = 5.2;
let cameraClearance = distance;
let phase = 0;
let pace = 0;
let drag;
let movingSpeed = 0;
const target = new THREE.Vector3();
const intended = new THREE.Vector3();
const heading = new THREE.Vector3();
const velocity = new THREE.Vector3();
const ray = new THREE.Raycaster();
const down = new THREE.Vector3(0,-1,0);
const rayStart = new THREE.Vector3();
const groundPoint = new THREE.Vector3();
const focus = new THREE.Vector3();
const cameraOffset = new THREE.Vector3();
const cameraDirection = new THREE.Vector3();
const cameraSample = new THREE.Vector3();
const cameraRay = new THREE.Raycaster();
cameraRay.firstHitOnly=true;
const shadow = new THREE.Mesh(new THREE.CircleGeometry(.38,24),
  new THREE.MeshBasicMaterial({color:0x26303a,opacity:.22,transparent:true,depthWrite:false}));
shadow.rotation.x = -Math.PI/2;
shadow.scale.y = .75;
scene.add(shadow);
shadow.visible=false;

function collider(map) {
  const pieces = [];
  map.updateMatrixWorld(true);
  const nonSolid = /pacific.*(water|surf|horizon)|paint|stripe|centre|crosswalk|footway|dash|parapet|bridgeedge|concretedeck|pier/i;
  map.traverse((node) => {
    if (!node.isMesh || nonSolid.test(node.name)) return;
    if (/surfcrest|water|horizon/i.test(node.name)) return;
    const source=node.geometry.attributes.position;
    const indices=node.geometry.index;
    const count=indices?.count ?? source.count;
    const vertices=new Float32Array(count*3);
    const point=new THREE.Vector3();
    for(let i=0;i<count;i++){
      const index=indices?indices.getX(i):i;
      point.fromBufferAttribute(source,index).applyMatrix4(node.matrixWorld);
      point.toArray(vertices,i*3);
    }
    const data=new THREE.BufferGeometry();
    data.setAttribute('position',new THREE.BufferAttribute(vertices,3));
    pieces.push(data);
  });
  const geometry = mergeGeometries(pieces);
  pieces.forEach((part) => part.dispose());
  geometry.boundsTree = new MeshBVH(geometry);
  const mesh = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  mesh.raycast = acceleratedRaycast;
  return mesh;
}

function sampleGround(x,z,top,reach) {
  rayStart.set(x,top,z);
  ray.set(rayStart,down);
  ray.firstHitOnly = true;
  ray.near = .005;
  ray.far = reach;
  const hit = ray.intersectObject(terrain,false)[0];
  if (!hit) return false;
  groundPoint.copy(hit.point);
  return true;
}

function sceneryHeight(x,z) {
  return sampleGround(x,z,220,225) ? groundPoint.y : null;
}

function collectLimbs(character) {
  const limbs = [];
  character.traverse((node) => {
    if (!node.isMesh) return;
    const names = (node.name + ' ' + node.parent.name).toLowerCase()
      .split(' ').map((name) => name.replace(/[^a-z]/g,''));
    const part = names.find((name) => /^[lr](taperedcargoleg|cargopocket|sneaker|lace|hand|thumb|rolledsleeve)/.test(name));
    const wrist = names.some((name) => name.startsWith('coralwrist'));
    if (!part && !wrist) return;
    const leg = part && /cargoleg|cargopocket|sneaker|lace/.test(part);
    const geometry = node.geometry.clone();
    node.geometry = geometry;
    node.frustumCulled = false;
    limbs.push({
      geometry, leg: Boolean(leg), side: part?.startsWith('r') ? -1 : 1,
      vertices: geometry.attributes.position.array.slice(),
      normals: geometry.attributes.normal?.array.slice(),
    });
  });
  return limbs;
}

const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;
function animateLimbs(dt) {
  const effort = clamp(movingSpeed / settings.walk,0,1);
  pace = THREE.MathUtils.damp(pace,effort,10,dt);
  phase += dt * (5.6 + 3.3 * clamp((movingSpeed-settings.walk)/3.5,0,1));
  for (const limb of animated) {
    const wave = phase + (limb.side === 1 ? 0 : Math.PI);
    const upper = Math.sin(wave) * pace * (limb.leg ? -.37 : .31);
    const lower = limb.leg ? Math.pow(Math.max(0,-Math.cos(wave)),1.6) * pace * .60 : 0;
    const positions = limb.geometry.attributes.position;
    const normals = limb.geometry.attributes.normal;
    const hip = limb.leg ? .87 : 1.39;
    const knee = .53;
    for (let i=0; i<positions.count; i++) {
      const k=i*3;
      const x=limb.vertices[k], y=limb.vertices[k+1], z=limb.vertices[k+2];
      const a=upper * (1 - smooth(y, limb.leg ? .79 : 1.31, limb.leg ? .905 : 1.46));
      const b=lower * (1 - smooth(y,.42,.58));
      const ca=Math.cos(a), sa=Math.sin(a), cb=Math.cos(b), sb=Math.sin(b);
      const by=knee+(y-knee)*cb-z*sb;
      const bz=(y-knee)*sb+z*cb;
      positions.setXYZ(i,x,hip+(by-hip)*ca-bz*sa,(by-hip)*sa+bz*ca);
      if (normals && limb.normals) {
        const ny=limb.normals[k+1], nz=limb.normals[k+2];
        const c=Math.cos(a+b), s=Math.sin(a+b);
        normals.setXYZ(i,limb.normals[k],ny*c-nz*s,ny*s+nz*c);
      }
    }
    positions.needsUpdate=true;
    if (normals) normals.needsUpdate=true;
  }
  const body=pivot.children[0];
  body.position.y = Math.abs(Math.sin(phase)) * pace * .034;
}

function reset() {
  const [x,z] = settings.spawn;
  if (!sampleGround(x,z,80,82)) throw new Error('The beach spawn has no walkable surface.');
  pivot.position.copy(groundPoint);
  velocity.set(0,0,0);
  movingSpeed = 0;
  yaw=-1.62;
  pitch=.35;
  distance=5.2;
  cameraClearance=distance;
  pivot.rotation.y=Math.atan2(-Math.sin(yaw),-Math.cos(yaw));
  focus.copy(pivot.position).add(new THREE.Vector3(0,1.25,0));
}

function updateWalker(dt) {
  const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
  const strafe=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  const sprint=keys.has('ShiftLeft')||keys.has('ShiftRight');
  intended.set(-Math.sin(yaw)*forward+Math.cos(yaw)*strafe,0,-Math.cos(yaw)*forward-Math.sin(yaw)*strafe);
  if (intended.lengthSq()>0) intended.normalize();
  intended.multiplyScalar(sprint ? settings.sprint : settings.walk);
  velocity.lerp(intended, 1-Math.exp(-settings.acceleration*dt));
  const dx=velocity.x*dt, dz=velocity.z*dt;
  const startX=pivot.position.x, startZ=pivot.position.z;
  function step(x,z) {
    if (!sampleGround(x,z,pivot.position.y+.43,1.56)||groundPoint.y<.40) return false;
    if (blocksWalker(x,z,groundPoint.y)) return false;
    const rise=groundPoint.y-pivot.position.y;
    if (rise>.34 || rise<-.33) return false;
    pivot.position.copy(groundPoint);
    return true;
  }
  if (Math.abs(dx)+Math.abs(dz)>.00002) {
    if (!step(startX+dx,startZ+dz)) {
      if (Math.abs(dx)>Math.abs(dz)) {
        if (!step(startX+dx,startZ)) step(startX,startZ+dz);
      } else if (!step(startX,startZ+dz)) step(startX+dx,startZ);
    }
  }
  heading.set(pivot.position.x-startX,0,pivot.position.z-startZ);
  movingSpeed=heading.length()/Math.max(.001,dt);
  if (movingSpeed>.08) {
    const desired=Math.atan2(heading.x,heading.z);
    const turn=Math.atan2(Math.sin(desired-pivot.rotation.y),Math.cos(desired-pivot.rotation.y));
    pivot.rotation.y+=turn*(1-Math.exp(-18*dt));
  }
  animateLimbs(dt);
  shadow.visible=true;
  shadow.position.copy(pivot.position);
  shadow.position.y+=.019;
  el('motion').textContent=movingSpeed>5.3?'SPRINTING':movingSpeed>.2?'WALKING':'ON FOOT';
  const {x,z}=pivot.position;
  el('district').textContent=z>373&&Math.abs(x)<560?'Crescent Beach':
    z>0&&Math.abs(x)<350?'Beachfront Grid':z<-155?'Northern Ridge':x>380?'East Headland':'Island Coast';
  el('marker').style.left=(50+x/26)+'%';
  el('marker').style.top=(50+z/(26*1150/1440))+'%';
  viewport.dataset.position=[x,pivot.position.y,z].map((v)=>v.toFixed(3)).join(',');
}

function updateCamera(dt) {
  if (overview === 'shore' || !playing) {
    camera.position.set(119,24,641);
    camera.lookAt(-78,1,558);
    return;
  }
  if (overview) {
    camera.position.set(-1320,900,1570);
    camera.lookAt(30,18,10);
    camera.far=13000;
    return;
  }
  target.copy(pivot.position);
  target.y+=1.22;
  focus.lerp(target,1-Math.exp(-13*dt));
  const horizontal=Math.cos(pitch)*distance;
  cameraOffset.set(Math.sin(yaw)*horizontal,Math.sin(pitch)*distance,Math.cos(yaw)*horizontal);
  cameraDirection.copy(cameraOffset).normalize();
  cameraRay.set(focus,cameraDirection);
  cameraRay.near=.05;
  cameraRay.far=distance;
  const hit=cameraRay.intersectObject(terrain,false)[0];
  let clear=hit?Math.max(.45,hit.distance-.34):distance;
  for(let along=.45;along<clear;along+=.19){
    cameraSample.copy(focus).addScaledVector(cameraDirection,along);
    if(blocksWalker(cameraSample.x,cameraSample.z,cameraSample.y-.75)){
      clear=Math.max(.42,along-.27);
      break;
    }
  }
  cameraClearance=clear<cameraClearance?clear:THREE.MathUtils.damp(cameraClearance,clear,9,dt);
  camera.position.copy(focus).addScaledVector(cameraDirection,cameraClearance);
  viewport.dataset.cameraClearance=cameraClearance.toFixed(2);
  if (sampleGround(camera.position.x,camera.position.z,camera.position.y+1.5,4)) {
    camera.position.y=Math.max(camera.position.y,groundPoint.y+.34);
  }
  camera.lookAt(focus);
  viewport.dataset.orbit = yaw.toFixed(4);
}

function setOverview(value) {
  overview=value;
  keys.clear();
  el('view-mode').textContent=value===true ? 'Return to character' : 'Island overview';
  el('shore-view').textContent=value==='shore' ? 'Return to walk' : 'Shoreline view';
  viewport.dataset.cameraView=value==='shore' ? 'shore' : value ? 'island' : 'character';
  el('controls').hidden=value;
  el('touch').hidden=value || !matchMedia('(pointer:coarse)').matches;
}

function input() {
  window.addEventListener('keydown',(event) => {
    if (!playing) return;
    if (nav.includes(event.code)) {
      event.preventDefault();
      if (!overview) keys.add(event.code);
    }
    if (event.code==='KeyR') {
      event.preventDefault();
      reset();
      if (overview) setOverview(false);
    }
  });
  window.addEventListener('keyup',(event)=>keys.delete(event.code));
  window.addEventListener('blur',()=>{keys.clear(); drag=undefined;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)keys.clear();});
  const canvas=renderer.domElement;
  canvas.addEventListener('pointerdown',(event)=>{
    if (!playing||overview||event.button!==0) return;
    canvas.setPointerCapture(event.pointerId);
    drag={id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  canvas.addEventListener('pointermove',(event)=>{
    if (drag?.id!==event.pointerId) return;
    yaw-=(event.clientX-drag.x)*.006;
    pitch=clamp(pitch+(event.clientY-drag.y)*.005,.08,1.16);
    drag.x=event.clientX;
    drag.y=event.clientY;
  });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(name,(event)=>{if(drag?.id===event.pointerId)drag=undefined;});
  }
  canvas.addEventListener('wheel',(event)=>{
    if(!playing||overview) return;
    event.preventDefault();
    distance=clamp(distance+event.deltaY*.005,3.05,11);
  },{passive:false});
  for (const button of document.querySelectorAll('[data-key]')) {
    const key=button.dataset.key;
    button.addEventListener('pointerdown',(event)=>{
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      keys.add(key);
    });
    for (const name of ['pointerup','pointercancel','lostpointercapture']) {
      button.addEventListener(name,()=>keys.delete(key));
    }
  }
  el('start').addEventListener('click',()=>{
    reset();
    playing=true;
    viewport.classList.add('playing');
    el('intro').hidden=true;
    el('hud').hidden=false;
    el('view-mode').hidden=false;
    el('shore-view').hidden=false;
    el('surf-audio').hidden=false;
    setOverview(false);
  });
  el('view-mode').addEventListener('click',()=>setOverview(overview!==true));
  el('shore-view').addEventListener('click',()=>setOverview(overview==='shore'?false:'shore'));
}

async function begin() {
  try {
    renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.08;
    renderer.domElement.setAttribute('aria-label','Interactive island viewport');
    viewport.prepend(renderer.domElement);
    function resize() {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6));
      renderer.setSize(viewport.clientWidth,viewport.clientHeight,false);
      camera.aspect=viewport.clientWidth/viewport.clientHeight;
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize',resize);
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    el('map-image').src=assets.map;
    const [world,hero]=await Promise.all([loader.loadAsync(assets.island), loader.loadAsync(assets.character)]);
    scene.add(world.scene);
    terrain=collider(world.scene);
    const water=prepareOcean(world.scene);
    const surf=makeBreakingSurf(scene,sceneryHeight);
    const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
    let surfTime=3,lastImpact=-Infinity,shoreDistance=45;
    const surfEffects=createSurfEffects(scene,el('surf-audio'));
    viewport.dataset.waterSurfaces=String(water.surfaces);
    viewport.dataset.waveCrests=String(surf.sets);
    const dressing=await dressCoast(loader,scene,sceneryHeight);
    viewport.dataset.coastalProps=String(dressing.props);
    viewport.dataset.pedestrians=String(dressing.pedestrians);
    pivot.add(hero.scene);
    animated=collectLimbs(hero.scene);
    reset();
    viewport.dataset.animatedMeshes=String(animated.length);
    input();
    el('start').disabled=false;
    el('start').textContent='Start walking ↗';
    let last=performance.now();
    renderer.setAnimationLoop((now)=>{
      const dt=clamp((now-last)/1000,.001,.045);
      last=now;
      if(playing&&!overview) {
        const substeps=Math.ceil(dt/.015);
        for(let i=0;i<substeps;i++) updateWalker(dt/substeps);
      }
      animateOcean(dt);
      const previousSurfTime=surfTime;
      surfTime+=dt;
      if (!reduceMotion.matches) surf.update(surfTime);
      const listen=playing&&!overview ? pivot.position : {x:-78,z:558};
      const near=surf.nearShore(listen.x,listen.z,surfTime,previousSurfTime);
      shoreDistance=overview===true ? 385 : near.distance;
      if(near.impact&&overview!==true&&surfTime-lastImpact>2.8){
        lastImpact=surfTime;
        surfEffects.impact(near,!reduceMotion.matches&&playing);
        viewport.dataset.surfImpact=String(surfTime);
      }
      surfEffects.update(dt,shoreDistance);
      updateCoast(dt, now/1000, sceneryHeight);
      updateCamera(dt);
      renderer.render(scene,camera);
    });
  } catch(error) {
    console.error(error);
    el('start').textContent='Island unavailable';
    el('error').textContent='The island could not load. Open this demo in a browser with WebGL enabled.';
  }
}
begin();
