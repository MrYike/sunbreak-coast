const clock = { value: 0 };
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let elapsed = 0;

export function animateOcean(dt) {
  if (!motionPreference.matches) elapsed += dt;
  clock.value = elapsed;
}

export function prepareOcean(island) {
  let surfaces = 0;
  let crests = 0;
  island.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const name = (mesh.name + mesh.parent.name).toLowerCase().replace(/[^a-z]/g,'');
    const incoming = name.includes('incomingswell');
    const beachBreak = name.includes('beachbreak');
    const wash = name.includes('aroundrocks');
    const foam = incoming || beachBreak || wash;
    const water = name.includes('deepwaterandturquoiseshallows') || name.includes('continuoushorizon');
    if (!foam && !water) return;
    if (foam) {
      crests++;
      mesh.renderOrder = wash ? 4 : incoming ? 2 : 3;
    } else {
      surfaces++;
    }
    const original = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const materials = original.map((mat)=>oceanMaterial(mat,foam,incoming ? 1 : beachBreak ? 2 : 0));
    mesh.material = Array.isArray(mesh.material) ? materials : materials[0];
  });
  return {surfaces,crests};
}

function oceanMaterial(source,foam,travelMode) {
  const material=source.clone();
  if (foam) {
    material.transparent=true;
    material.depthWrite=false;
  }
  const phaseCode = travelMode === 1
    ? 'fract(coastTime * .15 + floor(angle * 13.0) * .163)'
    : travelMode === 2
      ? 'fract(coastTime * .23 + floor(angle * 27.0) * .147)'
      : 'fract(coastTime * .21 + floor(angle * 17.0) * .12)';
  const displacement = travelMode === 1 ? '4.3 - cycle * 8.9' : travelMode === 2 ? '1.6 - cycle * 3.2' : '0.0';
  material.onBeforeCompile=(shader)=>{
    shader.uniforms.coastTime=clock;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>
        uniform float coastTime;
        varying vec2 oceanPoint;
        varying float oceanCycle;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vec3 coastPosition=(modelMatrix*vec4(position,1.0)).xyz;
        oceanPoint=coastPosition.xz;
        float angle=atan(coastPosition.z,coastPosition.x);
        float cycle=${phaseCode};
        oceanCycle=cycle;
        ${foam ? `
          vec2 outward=normalize(coastPosition.xz+vec2(.0001,.0));
          transformed.xz+=outward*(${displacement});
          transformed.y+=.003*sin(coastTime*1.3+angle*11.);` : ''}
      `);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        uniform float coastTime;
        varying vec2 oceanPoint;
        varying float oceanCycle;`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        ${foam ? `
          float fade=smoothstep(0.0,.22,oceanCycle)*(1.0-smoothstep(.69,1.0,oceanCycle));
          float ripple=.88+.12*sin(dot(oceanPoint,vec2(.65,.46))+coastTime*1.38);
          diffuseColor.a*=ripple*(${travelMode === 0 ? '.58 + .39 * fade' : '.10 + .89 * fade'});
        ` : `
          vec2 p=oceanPoint;
          float swell=sin(dot(p,vec2(.10,.058))-coastTime*1.48);
          float crossing=sin(dot(p,vec2(-.024,.12))-coastTime*.97);
          float grain=sin(dot(p,vec2(.28,.44))-coastTime*1.92+crossing*.49);
          float crests=smoothstep(.80,.99,swell)*(.53+.47*crossing);
          diffuseColor.rgb*=1.0+.031*swell+.017*crossing+.018*grain;
          diffuseColor.rgb+=vec3(.13,.28,.32)*crests*.18;
        `}
      `);
  };
  material.customProgramCacheKey=()=>foam?'island-foam-'+travelMode:'island-water';
  return material;
}
