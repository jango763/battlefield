/* Battlefield storm art stage 1: presentation only, no gameplay or map changes. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.BattlefieldStormArt=api;
})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 const PROFILE=Object.freeze({
  name:'storm-cinematic-v1',fog:'#536475',fogDensity:.009,
  ambient:'#465362',sun:'#a7bbd5',sunIntensity:.62,hemiIntensity:.72,
  hemiSky:'#b6c7d9',hemiGround:'#5d5a58',exposure:.96,contrast:1.13,
  skyWidth:512,skyHeight:256
 });
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 function hash(x,y){
  let n=Math.imul(x,374761393)+Math.imul(y,668265263);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967295;
 }
 function noise(x,y,period){
  const i=Math.floor(x),j=Math.floor(y);
  let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);
  const a=hash((i%period+period)%period,j),b=hash(((i+1)%period+period)%period,j);
  const c=hash((i%period+period)%period,j+1),d=hash(((i+1)%period+period)%period,j+1);
  return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
 }
 function skyPixel(u,v){
  const cloud=.55*noise(u*8,v*5,8)+.3*noise(u*19,v*12,19)+.15*noise(u*43,v*25,43);
  const horizon=clamp(1-Math.abs(v-.5)*2,0,1);
  const shade=clamp((cloud-.25)*1.6,0,1);
  return [Math.round(30+27*horizon+30*shade),Math.round(41+31*horizon+32*shade),Math.round(55+35*horizon+34*shade),255];
 }
 function weatherEnabled(search){return new URLSearchParams(search).get('weather')!=='clear';}
 function apply({B,scene,camera,sun,ambient}){
  if(!B||!scene||!camera||!sun||!ambient)throw Error('Missing storm scene dependency');
  const C=B.Color3.FromHexString;
  const fog=C(PROFILE.fog);
  scene.clearColor=new B.Color4(fog.r,fog.g,fog.b,1);
  scene.fogMode=B.Scene.FOGMODE_EXP2;
  scene.fogColor=fog;scene.fogDensity=PROFILE.fogDensity;
  scene.ambientColor=C(PROFILE.ambient);
  sun.diffuse=C(PROFILE.sun);sun.specular=C('#9eafbf');sun.intensity=PROFILE.sunIntensity;
  ambient.diffuse=C(PROFILE.hemiSky);ambient.groundColor=C(PROFILE.hemiGround);
  ambient.specular=C('#262d35');ambient.intensity=PROFILE.hemiIntensity;
  const config=scene.imageProcessingConfiguration;
  if(config){
   config.toneMappingEnabled=true;
   if(B.ImageProcessingConfiguration?.TONEMAPPING_ACES!==undefined)config.toneMappingType=B.ImageProcessingConfiguration.TONEMAPPING_ACES;
   config.exposure=PROFILE.exposure;config.contrast=PROFILE.contrast;
  }
  let sky=null,mat=null,tex=null,skyStatus='fallback-clear-color';
  try{
   tex=new B.DynamicTexture('storm-cloud-atlas',{width:PROFILE.skyWidth,height:PROFILE.skyHeight},scene,false);
   const ctx=tex.getContext(),img=ctx.createImageData(PROFILE.skyWidth,PROFILE.skyHeight);
   for(let y=0;y<PROFILE.skyHeight;y++)for(let x=0;x<PROFILE.skyWidth;x++)
    img.data.set(skyPixel(x/PROFILE.skyWidth,y/(PROFILE.skyHeight-1)),(y*PROFILE.skyWidth+x)*4);
   ctx.putImageData(img,0,0);tex.update(false);
   mat=new B.StandardMaterial('storm-sky-material',scene);
   mat.disableLighting=true;mat.backFaceCulling=false;mat.fogEnabled=false;
   mat.emissiveTexture=tex;mat.emissiveColor=C('#ffffff');
   mat.diffuseColor=C('#000000');mat.specularColor=C('#000000');
   mat.disableDepthWrite=true;
   sky=B.MeshBuilder.CreateSphere('storm-sky-dome',{diameter:480,segments:24,sideOrientation:B.Mesh.BACKSIDE},scene);
   sky.material=mat;sky.infiniteDistance=true;sky.isPickable=false;
   sky.applyFog=false;sky.alwaysSelectAsActiveMesh=true;
   skyStatus='procedural-cloud-dome';
  }catch(error){
   sky?.dispose();mat?.dispose();tex?.dispose();
  }
  const report=Object.freeze({profile:PROFILE.name,fog:'exponential-squared',fogDensity:PROFILE.fogDensity,
   sky:skyStatus,cloudTextureBytes:skyStatus==='procedural-cloud-dome'?PROFILE.skyWidth*PROFILE.skyHeight*4:0,
   externalAssets:0,additionalLights:0,gameplayChanges:0});
  scene.metadata=scene.metadata||{};scene.metadata.battlefieldStormArt=report;
  return report;
 }
 // One isolated pulse per strike, with long gaps and a reduced-motion option.
 function flashAt(age){
  if(!Number.isFinite(age)||age<0||age>=.65)return 0;
  if(age<.09)return age/.09;
  return Math.pow(1-(age-.09)/.56,2);
 }
 function createClock(seed=20261213){
  let value=seed>>>0,time=0,next=7,strike=-Infinity;
  function random(){value=(Math.imul(value,1664525)+1013904223)>>>0;return value/4294967296;}
  function step(dt){
   time+=clamp(Number.isFinite(dt)?dt:0,0,.2);
   if(time>=next){strike=next;next=strike+9+random()*11;}
   return {time,flash:flashAt(time-strike)};
  }
  return {step};
 }
 function lightBudget(mode,mobile){return mode==='low'||mobile||mode==='auto'?1:2;}
 function installLighting({B,scene,camera,sun,ambient,sites=[],quality=()=>'auto',mobile=false,reducedMotion=false}){
  if(!B?.PointLight||!scene?.onBeforeRenderObservable||!camera||!sun||!ambient)
   throw Error('Missing storm lighting dependency');
  const C=B.Color3.FromHexString;
  const valid=sites.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.z));
  const lights=[];
  const baseSun=sun.intensity,baseAmbient=ambient.intensity;
  const clock=createClock(),sky=scene.getMaterialByName?.('storm-sky-material');
  let observer=null,elapsed=1,selected=[],disposed=false;
  function disable(light){if(light.isEnabled())light.setEnabled(false);}
  function choose(){
   const target=camera.target||camera.position;
   const limit=lightBudget(quality(),mobile);
   const nearby=target?valid.map(p=>({p,d:Math.hypot(p.x-target.x,p.z-target.z)}))
     .filter(v=>v.d<32).sort((a,b)=>a.d-b.d).slice(0,limit).map(v=>v.p):[];
   selected=nearby;
   for(let i=0;i<lights.length;i++){
    const light=lights[i],p=nearby[i];
    if(!p){disable(light);continue;}
    light.position.x=p.x;light.position.y=2.2;light.position.z=p.z;
    if(!light.isEnabled())light.setEnabled(true);
   }
  }
  function update(dt){
   if(disposed)return;
   const t=clock.step(dt);elapsed+=clamp(dt,0,.2);
   if(elapsed>=.4){elapsed=0;choose();}
   const pulse=reducedMotion?0:t.flash;
   sun.intensity=baseSun+.60*pulse;
   ambient.intensity=baseAmbient+.10*pulse;
   if(sky)sky.emissiveColor.set(1+.15*pulse,1+.15*pulse,1+.20*pulse);
   for(let i=0;i<selected.length;i++){
    const phase=t.time*(4.8+i*1.3)+i;
    lights[i].intensity=.54+(reducedMotion?0:.07*Math.sin(phase)+.04*Math.sin(phase*1.7));
   }
  }
  function dispose(){
   if(disposed)return;disposed=true;
   if(observer)scene.onBeforeRenderObservable.remove(observer);
   for(const light of lights)light.dispose();
   sun.intensity=baseSun;ambient.intensity=baseAmbient;
   if(sky)sky.emissiveColor.set(1,1,1);
  }
  try{
   for(let i=0;i<Math.min(2,valid.length);i++){
    const light=new B.PointLight('storm-warm-light-'+i,new B.Vector3(0,2.2,0),scene);
    lights.push(light);
    light.diffuse=C('#ff9b53');light.specular=C('#ffc285');
    light.range=13;light.radius=.8;light.intensity=.54;light.setEnabled(false);
   }
   observer=scene.onBeforeRenderObservable.add(()=>update(Math.min(.2,Math.max(0,scene.getEngine().getDeltaTime()/1000))));
   scene.onDisposeObservable?.addOnce(dispose);
   update(0);
  }catch(error){dispose();throw error;}
  return Object.freeze({update,dispose,snapshot:()=>({
   profile:'storm-lighting-v2',maxActive:lightBudget(quality(),mobile),
   active:lights.filter(l=>l.isEnabled()).length,pool:lights.length,shadowLights:0,
   reducedMotion,sites:valid.length,sunIntensity:sun.intensity})});
 }
 return Object.freeze({PROFILE,skyPixel,weatherEnabled,apply,flashAt,createClock,lightBudget,installLighting});
});
