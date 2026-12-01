import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const models=import.meta.glob('./models/coastal/*.glb',{eager:true,query:'?url',import:'default'});
const names=(keys)=>keys.map((key)=>key.match(/([^/]+)\.glb$/)[1]);
const occupants=[];
const occupied=new Map();
const people=[];
const watercraft=[];
const baseFoundation=new THREE.BoxGeometry(1,1,1);
const foundationMaterial=new THREE.MeshStandardMaterial({color:0xb9aa94,roughness:.94});
const root=new THREE.Group();
root.name='Sunbreak coastal dressing';

const palms=[
  [-151,553,6.7],[-126,545,7.2],[-88,540,8.1],[-60,537,6.4],[-34,537,7.6],
  [-9,537,6.8],[17,538,8.4],[45,542,7.3],[72,545,6.8],[102,549,8.3],
  [129,554,6.7],[153,556,8.1],[180,560,7.1],[214,563,7.8],[245,567,6.2],
  [-174,551,8],[-194,559,7.1],[-219,569,7.7],[-250,577,6.7],
  [-116,383,6.8],[-47,380,7.9],[117,374,6.9],[210,373,7.1],[255,370,8.2]
];
const cars=[
  ['sedan-sports',-70,516,1.51,4.45],['sedan',-30,515,-1.55,4.4],
  ['sedan',35,521,1.43,4.4],['police',135,522,-1.42,4.85],
  ['delivery',-157,368,1.57,5.15],['sedan-sports',35,350,1.57,4.4],
  ['sedan',142,316,0,4.4],['police',-21,191,Math.PI,4.9],
  ['delivery',270,224,0,5.3],['sedan',-205,345,1.56,4.4],
  ['sedan',362,233,1.18,4.35]
];
const boats=[
  ['boat-sail-a',-21,620,.55,11.2],['boat-sail-b',48,647,-.55,12.2],
  ['boat-fishing-small',124,631,-1.15,8.6],['boat-sail-a',214,689,1.15,13.2],
  ['boat-sail-b',-183,690,-.60,11.3],['boat-fishing-small',-276,706,.7,8]
];
const shops=[
  ['building-a',-145,342,Math.PI,18],['building-d',-113,340,Math.PI,21],
  ['building-h',-78,342,Math.PI,17],['building-d',19,341,Math.PI,17],
  ['building-a',53,340,Math.PI,20],['building-h',89,340,Math.PI,22],
  ['building-a',157,342,Math.PI,20],['building-d',190,341,Math.PI,17],
  ['building-h',232,341,Math.PI,23],['building-a',253,281,Math.PI/2,19],
  ['building-h',-151,283,Math.PI/2,19],['building-d',-239,234,0,22],
  ['building-a',-285,279,0,17],['building-h',34,240,0,21],
  ['building-d',78,231,Math.PI,19],['building-a',170,231,0,21],
  ['building-skyscraper-b',-108,198,0,56],['building-skyscraper-d',34,172,0,76],
  ['building-skyscraper-b',83,199,Math.PI/2,51],
  ['building-skyscraper-d',172,190,Math.PI/2,64],
  ['building-skyscraper-b',209,117,0,48],['building-a',-79,111,Math.PI,22]
];
const homes=[
  ['building-type-c',320,316,0,9],['building-type-q',339,309,Math.PI,9.5],
  ['building-type-h',362,295,Math.PI,10],['building-type-c',388,285,0,9.5],
  ['building-type-h',346,183,-.35,11],['building-type-q',364,177,-.35,10],
  ['building-type-c',387,173,-.4,9.5],['building-type-q',419,157,-.45,11],
  ['building-type-c',442,147,-.56,10],['building-type-h',458,174,-.8,10],
  ['building-type-q',-470,253,-.6,9],['building-type-c',-441,252,.20,9.6],
  ['building-type-h',-421,247,.22,10],['building-type-q',-389,245,.19,10]
];
const lamps=[
  [-113,544,1.6],[-71,539,1.6],[-19,538,1.55],[29,541,1.42],[81,547,1.4],
  [127,553,1.4],[178,560,1.45],[231,568,1.4],[-181,562,1.77],
  [-152,347,Math.PI],[-71,347,Math.PI],[22,347,Math.PI],[84,347,Math.PI],[173,346,Math.PI],
  [224,347,Math.PI],[-30+9,255,.2],[126-9,244,Math.PI/2],[281-9,244,0]
];
const junctions=[
  [-170,345,Math.PI],[-42,345,Math.PI],[139,346,Math.PI],[266,346,Math.PI],
  [-192,270,0],[-19,266,0],[134,271,0]
];
const signs=[[-322,342,Math.PI],[-175,156,Math.PI],[-41,138,0],[135,155,Math.PI],[269,43,0]];

function addSolid(x,z,halfX,halfZ,rotation,bottom,top) {
  const sin=Math.sin(rotation),cos=Math.cos(rotation);
  const extentX=Math.abs(cos)*halfX+Math.abs(sin)*halfZ+.37;
  const extentZ=Math.abs(sin)*halfX+Math.abs(cos)*halfZ+.37;
  const shape={x,z,halfX,halfZ,sin,cos,bottom,top};
  for(let a=Math.floor((x-extentX)/24);a<=Math.floor((x+extentX)/24);a++) {
    for(let b=Math.floor((z-extentZ)/24);b<=Math.floor((z+extentZ)/24);b++) {
      const id=a+','+b;
      if(!occupied.has(id)) occupied.set(id,[]);
      occupied.get(id).push(shape);
    }
  }
}

export function blocksWalker(x,z,height) {
  const near=occupied.get(Math.floor(x/24)+','+Math.floor(z/24));
  return near?.some(({x:a,z:b,halfX,halfZ,sin,cos,bottom,top})=>{
    const dx=x-a,dz=z-b;
    return height+1.6>bottom&&height<top&&
      Math.abs(cos*dx-sin*dz)<halfX+.28&&Math.abs(sin*dx+cos*dz)<halfZ+.28;
  }) ?? false;
}

export async function dressCoast(loader,scene,heightAt) {
  const modelData=new Map(await Promise.all(Object.entries(models).map(async ([path,url])=>{
    const pack=await loader.loadAsync(url);
    const box=new THREE.Box3().setFromObject(pack.scene);
    return [names([path])[0],{...pack,box,size:box.getSize(new THREE.Vector3()),center:box.getCenter(new THREE.Vector3())}];
  })));
  scene.add(root);
  function foundation(x,z,y,sx,sz,angle) {
    let base=y-.3;
    const c=Math.cos(angle),s=Math.sin(angle);
    for(const a of [-sx*.5,sx*.5])for(const b of [-sz*.5,sz*.5]) {
      const h=heightAt(x+a*c+b*s,z-a*s+b*c);
      if(h!==null)base=Math.min(base,h-.24);
    }
    const block=new THREE.Mesh(baseFoundation,foundationMaterial);
    block.position.set(x,(base+y)/2,z);
    block.scale.set(sx,y-base,sz);
    block.rotation.y=angle;
    root.add(block);
  }
  function place(id,x,z,yaw,dimension,options={}) {
    const template=modelData.get(id);
    const {size,center,box}=template;
    const dim=options.length?'z':'y';
    const scale=dimension/size[dim];
    const object=new THREE.Group();
    const model=template.scene.clone(true);
    const y=options.water?-.24:heightAt(x,z);
    if(y===null) return;
    object.position.set(x,y,z);
    object.rotation.y=yaw;
    model.scale.setScalar(scale);
    model.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
    if(options.water)model.position.y-=.41;
    object.add(model);
    root.add(object);
    occupants.push(object);
    if(options.foundation) foundation(x,z,y,size.x*scale*.98,size.z*scale*.98,yaw);
    if(options.solid) {
      const shape=options.trunk ? [.32,.32] : [size.x*scale/2,size.z*scale/2];
      addSolid(x,z,shape[0],shape[1],yaw,y,y+size.y*scale);
    }
    if(options.water)watercraft.push({object,y,phase:watercraft.length*1.14});
    return object;
  }
  palms.forEach(([x,z,height],i)=>place('palm',x,z,i*2.4,height,{solid:true,trunk:true}));
  cars.forEach(([id,x,z,yaw,length])=>place(id,x,z,yaw,length,{solid:true,length:true}));
  boats.forEach(([id,x,z,yaw,length])=>place(id,x,z,yaw,length,{water:true,length:true}));
  [...shops,...homes].forEach(([id,x,z,yaw,height])=>place(id,x,z,yaw,height,{foundation:true,solid:true}));
  lamps.forEach(([x,z,rot])=>place('light-curved',x,z,rot,6.1));
  junctions.forEach(([x,z,rot])=>place('traffic-light',x,z,rot,3.9));
  signs.forEach(([x,z,rot])=>place('road-sign-stop',x,z,rot,2.55));
  const pedestrian=modelData.get('npc');
  const clip=pedestrian.animations.find((animation)=>animation.name.endsWith('_Walk'));
  if(clip) {
    const paths=[
      [[-93,545],[-64,544],[-40,541]], [[-153,557],[-128,551],[-111,549]],
      [[-11,543],[18,545],[44,548]], [[-147,349],[-123,349],[-99,349]],
      [[42,345],[72,345],[97,345]], [[160,350],[188,350],[220,350]]
    ];
    paths.forEach((route,index)=>{
      const actor=new THREE.Group();
      const mesh=clone(pedestrian.scene);
      const mixer=new THREE.AnimationMixer(mesh);
      const action=mixer.clipAction(clip).play();
      const start=(index*.19)%clip.duration;
      mixer.update(start);
      mesh.updateMatrixWorld(true);
      const pose=new THREE.Box3().setFromObject(mesh,true);
      const height=pose.max.y-pose.min.y;
      const scale=1.75/height;
      mesh.scale.setScalar(scale);
      mesh.position.y=-pose.min.y*scale;
      actor.add(mesh);
      root.add(actor);
      people.push({actor,mixer,route,index:0,t:index*.08,heading:null});
    });
    updateCoast(0,0,heightAt);
  }
  return {props:occupants.length,pedestrians:people.length};
}

export function updateCoast(dt,time,heightAt) {
  for(const {object,y,phase} of watercraft) {
    object.position.y=y+Math.sin(time*1.22+phase)*.17;
    object.rotation.z=Math.sin(time*.67+phase)*.034;
    object.rotation.x=Math.sin(time*.74+phase)*.021;
  }
  for(const person of people) {
    const {route,actor,mixer,index}=person;
    const roundTrip=2*(route.length-1);
    const from=index<route.length?index:roundTrip-index;
    const after=(index+1)%roundTrip;
    const to=after<route.length?after:roundTrip-after;
    const a=route[from],b=route[to];
    const dx=b[0]-a[0],dz=b[1]-a[1];
    person.t+=dt*1.12/Math.hypot(dx,dz);
    if(person.t>1) {
      person.t=0;
      person.index=after;
      continue;
    }
    const x=a[0]+dx*person.t,z=a[1]+dz*person.t,y=heightAt(x,z);
    if(y!==null)actor.position.set(x,y,z);
    const desired=Math.atan2(dx,dz);
    if(person.heading===null)person.heading=desired;
    const turn=Math.atan2(Math.sin(desired-person.heading),Math.cos(desired-person.heading));
    person.heading+=turn*(1-Math.exp(-8*dt));
    actor.rotation.y=person.heading;
    mixer.update(dt*.84);
  }
}
