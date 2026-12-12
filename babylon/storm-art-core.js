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
 return Object.freeze({PROFILE,skyPixel,weatherEnabled,apply});
});
