import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial } from 'three';

const PI=Math.PI;
const TAU=2*PI;
const count=640;
const waveProfiles=[
  {color:0x20aebd,opacity:0},
  {color:0x3bc7c4,opacity:.88},
  {color:0x77e0d5,opacity:.94},
  {color:0xe4fff4,opacity:1},
  {color:0xf4fff7,opacity:1},
  {color:0xb4f3e8,opacity:.88},
  {color:0x54d4cb,opacity:0},
];
const washProfiles=[
  {color:0x4ccdc0,opacity:0},
  {color:0x63d4c6,opacity:.28},
  {color:0x98e7d6,opacity:.42},
  {color:0xe6fff2,opacity:.82},
  {color:0xfffff2,opacity:.98},
  {color:0xf8fff5,opacity:.27},
];

const smooth=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};
const bell=(angle,centre,width)=>{
  const d=Math.atan2(Math.sin(angle-centre),Math.cos(angle-centre));
  return Math.exp(-Math.pow(d/width,2));
};
const coast=(t)=>{
  const radius=1+.108*Math.cos(3*t+.42)+.050*Math.sin(5*t+.8)+.028*Math.cos(8*t-.3)
    -.186*bell(t,-1.61,.37)+.102*bell(t,-.91,.25)+.072*bell(t,2.64,.26);
  return [1090*radius*Math.cos(t),-750*radius*Math.sin(t)];
};

function createStrip(scene,name,profiles,order) {
  const columns=count+1;
  const rows=profiles.length;
  const position=new Float32Array(columns*rows*3);
  const rgba=new Float32Array(columns*rows*4);
  const indices=[];
  for(let i=0;i<count;i++){
    for(let j=0;j<rows-1;j++){
      const a=i*rows+j,b=a+rows;
      indices.push(a,b,a+1,a+1,b,b+1);
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new BufferAttribute(position,3).setUsage(DynamicDrawUsage));
  geo.setAttribute('color',new BufferAttribute(rgba,4).setUsage(DynamicDrawUsage));
  geo.setIndex(indices);
  const material=new MeshBasicMaterial({
    vertexColors:true,transparent:true,side:DoubleSide,
    depthWrite:false,forceSinglePass:true,
  });
  const mesh=new Mesh(geo,material);
  mesh.name=name;
  mesh.renderOrder=order;
  mesh.frustumCulled=false;
  scene.add(mesh);
  const colors=profiles.map(({color,opacity})=>({rgb:new Color(color),opacity}));
  return {geo,position,rgba,rows,colors};
}

function setColumn(strip,index,x,z,nx,nz,distances,heights,alphas) {
  for(let j=0;j<strip.rows;j++){
    const k=index*strip.rows+j;
    const p=k*3,c=k*4,dist=distances[j];
    strip.position[p]=x+nx*dist;
    strip.position[p+1]=heights[j];
    strip.position[p+2]=z+nz*dist;
    const {rgb,opacity}=strip.colors[j];
    strip.rgba[c]=rgb.r;
    strip.rgba[c+1]=rgb.g;
    strip.rgba[c+2]=rgb.b;
    strip.rgba[c+3]=Math.max(0,Math.min(1,alphas[j]*opacity));
  }
}

export function makeBreakingSurf(scene,groundAt) {
  const shores=[];
  for(let i=0;i<=count;i++){
    const angle=(i%count)*TAU/count;
    const [x,z]=coast(angle);
    const a=coast(angle-.002);
    const b=coast(angle+.002);
    const dx=b[0]-a[0],dz=b[1]-a[1];
    const length=Math.hypot(dx,dz),nx=-dz/length,nz=dx/length;
    const levels=Array.from({length:8},(_,i)=>{
      const inward=i*2;
      const level=groundAt(x-inward*nx,z-inward*nz);
      const estimate=.15+.048*inward;
      return level===null||level>estimate+1.4?estimate:Math.max(.12,level);
    });
    const reach=5.0+4.0*bell(angle,-1.64,.39)+1.5*Math.sin(angle*13-.3);
    const energy=.78+.20*Math.sin(angle*9+.4)+.11*Math.cos(angle*21);
    const phase=.076*Math.sin(3*angle)+.044*Math.sin(7*angle+.6)+.044*Math.sin(16*angle)+.028*Math.sin(31*angle+.4);
    shores.push({angle,x,z,nx,nz,levels,reach,energy,phase});
  }
  const waves=Array.from({length:3},(_,i)=>({
    back:createStrip(scene,'Incoming raised swell '+(i+1),waveProfiles,5+i),
    wash:createStrip(scene,'Beach run-up '+(i+1),washProfiles,8+i),
  }));
  const d=new Float32Array(7),h=new Float32Array(7),a=new Float32Array(7);

  function update(elapsed) {
    for(let w=0;w<waves.length;w++){
      const {back,wash}=waves[w];
      const time=elapsed/15.7+w/3;
      for(let i=0;i<shores.length;i++){
        const {angle,x,z,nx,nz,levels,reach,energy,phase}=shores[i];
        const progress=((time+phase)%1+1)%1;
        // Water steepens near shore, the lip then overtakes the base
        // and drops before the run-up sheet takes over.
        const inbound=Math.min(1,progress/.692);
        const distance=39*Math.pow(1-inbound,1.27)+.15;
        const lean=smooth(.40,.66,progress);
        const crash=smooth(.66,.742,progress);
        const raised=(.33+2.05*smooth(.13,.64,progress))*(1-crash)*energy;
        const visibility=smooth(0,.084,progress)*(1-smooth(.69,.79,progress));
        const firstWhite=smooth(.31,.56,progress);
        const foamShape=.69+.20*Math.sin(angle*91+w*2.6)+.11*Math.cos(angle*217+w);
        const width=6.3-1.8*lean;
        d[0]=distance+width; d[1]=distance+width*.62; d[2]=distance+width*.24;
        d[3]=distance+.36-lean*.74; d[4]=distance-.60-lean*2.25;
        d[5]=distance-1.17-lean*1.57; d[6]=distance-2.05-lean*.3;
        h[0]=-.16;h[1]=-.15+raised*.23;h[2]=-.15+raised*.62;
        h[3]=-.15+raised*.96;h[4]=-.15+raised*.87;
        h[5]=-.15+raised*.37;h[6]=-.15;
        a[0]=0;a[1]=visibility*.57;a[2]=visibility*.84;
        a[3]=visibility*(.15+.85*firstWhite)*foamShape;
        a[4]=visibility*firstWhite*(.62+.38*foamShape);a[5]=visibility*.91;a[6]=0;
        setColumn(back,i,x,z,nx,nz,d,h,a);

        const rush=smooth(.672,.825,progress);
        const backwash=smooth(.829,.998,progress);
        const waterEdge=.9-reach*rush+reach*1.08*backwash;
        const trail=3.65+2.7*rush-2.3*backwash;
        const stagger=(.56*Math.sin(angle*87+w)+.32*Math.sin(angle*159-w))*rush;
        const foamy=smooth(.667,.724,progress)*(1-smooth(.901,1,progress));
        for(let j=0;j<wash.rows;j++){
          const across=j/(wash.rows-1);
          d[j]=waterEdge+trail*(1-across)+stagger*across;
          const inland=Math.max(0,-d[j])*.5;
          const segment=Math.min(6,Math.floor(inland));
          const terrain=levels[segment]+(levels[segment+1]-levels[segment])*(inland-segment);
          h[j]=d[j]>=0 ? Math.max(-.105,.25-d[j]*.31) : terrain+.10;
          h[j]+=.013*j;
          a[j]=foamy*(.6+.4*foamShape)*(1-(1-across)*.26);
        }
        setColumn(wash,i,x,z,nx,nz,d,h,a);
      }
      for(const strip of [back,wash]){
        strip.geo.attributes.position.needsUpdate=true;
        strip.geo.attributes.color.needsUpdate=true;
      }
    }
  }
  function nearShore(x,z,time,previousTime) {
    // The nearest geographic sample is stable even when the player crosses a cove.
    let nearest=shores[0],distanceSquared=Infinity;
    for(let i=0;i<count;i++){
      const shore=shores[i];
      const d=(shore.x-x)**2+(shore.z-z)**2;
      if(d<distanceSquared){nearest=shore;distanceSquared=d;}
    }
    const {x:shoreX,z:shoreZ,nx,nz,energy,phase}=nearest;
    const offset=phase-.684;
    const impact=waves.some((_,i)=>Math.floor(time/15.7+i/3+offset)>
      Math.floor(previousTime/15.7+i/3+offset));
    return {distance:Math.sqrt(distanceSquared),impact,energy,x:shoreX+nx*1.7,z:shoreZ+nz*1.7};
  }
  update(3);
  return {update,nearShore,sets:waves.length};
}
