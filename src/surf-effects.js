import { Howl } from 'howler';
import { MeshBasicMaterial, Vector3, Vector4 } from 'three';
import { ApplyForce, BatchedRenderer, ParticleSystem, ConstantColor, ConstantValue, HemisphereEmitter, IntervalValue, RenderMode } from 'three.quarks';
import ambienceUrl from './audio/shore-ambience.mp3?url';
import crashUrl from './audio/shore-break.mp3?url';

export function createSurfEffects(scene,button) {
  const batch=new BatchedRenderer();
  scene.add(batch);
  const spray=new ParticleSystem({
    duration:1,
    looping:false,
    worldSpace:true,
    startLife:new IntervalValue(.31,.63),
    startSpeed:new IntervalValue(.9,3.5),
    startSize:new IntervalValue(.12,.28),
    startColor:new ConstantColor(new Vector4(.83,.97,.94,.67)),
    emissionOverTime:new ConstantValue(0),
    emissionBursts:[{time:0,count:new ConstantValue(23),cycle:1,interval:.01,probability:1}],
    shape:new HemisphereEmitter({radius:1.4}),
    behaviors:[new ApplyForce(new Vector3(0,-1,0),new ConstantValue(6.5))],
    material:new MeshBasicMaterial({transparent:true,depthWrite:false}),
    renderMode:RenderMode.BillBoard,
  });
  spray.emitter.rotation.x=-Math.PI/2;
  scene.add(spray.emitter);
  batch.addSystem(spray);
  spray.pause();
  const ambient=new Howl({src:[ambienceUrl],loop:true,volume:0});
  const crash=new Howl({src:[crashUrl],volume:0});
  let enabled=false,level=0,loopId;
  ambient.on('play',()=>{button.dataset.playing='true';});
  ambient.on('pause',()=>{button.dataset.playing='false';});
  crash.on('play',()=>{button.dataset.crashCount=String(Number(button.dataset.crashCount||0)+1);});
  button.addEventListener('click',()=>{
    enabled=!enabled;
    button.setAttribute('aria-pressed',String(enabled));
    button.textContent=enabled?'Mute surf':'Enable surf sound';
    if(enabled){
      ambient.volume(level);
      loopId=ambient.play(loopId);
    }else{
      ambient.pause(loopId);
      crash.stop();
    }
  });
  let nextVolume=0;
  return {
    update(dt,distance){
      batch.update(dt);
      level+=((.24/(1+Math.pow(distance/80,2)))-level)*Math.min(1,dt*2.6);
      nextVolume-=dt;
      if(enabled&&nextVolume<=0){
        ambient.volume(level,loopId);
        nextVolume=.12;
      }
    },
    impact({x,z,energy,distance},animateSpray){
      if(animateSpray&&distance<180){
        spray.emitter.position.set(x,.30,z);
        spray.restart();
        spray.play();
      }
      if(enabled&&distance<260){
        const id=crash.play();
        crash.volume(.71*energy/(1+Math.pow(distance/58,1.6)),id);
        crash.rate(.95+energy*.07,id);
      }
    },
  };
}
