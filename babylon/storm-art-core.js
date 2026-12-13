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
 // Auto quality changes effect budgets only after sustained FPS evidence.
 function createQualityController(mobile=false){
  let auto='auto',slow=0,fast=0;
  function sample(fps){
   if(!Number.isFinite(fps)||fps<=0)return auto;
   if(fps<30){slow++;fast=0;}else if(fps>=50){fast++;slow=0;}else{slow=0;fast=0;}
   if(slow>=2){auto='low';slow=0;}
   if(fast>=4){auto='auto';fast=0;}
   return auto;
  }
  function reset(){auto='auto';slow=0;fast=0;}
  function effective(mode){return mode==='auto'?auto:mode==='high'&&!mobile?'high':mode==='low'?'low':'auto';}
  return Object.freeze({sample,reset,effective,snapshot:()=>({automaticTier:auto,slow,fast,mobile})});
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
 function weatherBudget(mode,mobile,reduced=false){
  if(reduced)return {rain:0,mist:2,smoke:2};
  if(mode==='low')return {rain:80,mist:3,smoke:4};
  if(mobile||mode==='auto')return {rain:150,mist:5,smoke:6};
  return {rain:320,mist:9,smoke:12};
 }
 function mistPixel(u,v){
  const r=Math.hypot((u-.5)*2,(v-.5)*2);
  const a=Math.pow(clamp(1-r,0,1),1.6);
  const cloud=.5*noise(u*6,v*6,6)+.3*noise(u*13,v*13,13)+.2*noise(u*27,v*27,27);
  return [255,255,255,Math.round(255*a*(.35+.65*cloud))];
 }
 function installWeather({B,scene,camera,sites=[],quality=()=>'auto',mobile=false,reducedMotion=false}){
  if(!B?.MeshBuilder?.CreateLineSystem||!B.MeshBuilder.CreatePlane||!scene?.onBeforeRenderObservable||!camera)
   throw Error('Missing storm particle dependency');
  const C=B.Color3.FromHexString;
  const max=weatherBudget('high',mobile,reducedMotion);
  const valid=sites.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.z));
  const drops=[],lines=[],mist=[],smoke=[],resources=[];
  let rain=null,observer=null,disposed=false,time=0,refresh=1,selected=[],budget=weatherBudget(quality(),mobile,reducedMotion);
  let seed=812734;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  function own(o){resources.push(o);return o;}
  function center(){return camera.target||camera.position||{x:150,z:150};}
  function resetDrop(d){d.x=(random()-.5)*58;d.z=(random()-.5)*58;d.y=random()*22;d.speed=19+random()*11;}
  function setActive(mesh,on){if(mesh.isEnabled()!==on)mesh.setEnabled(on);}
  function makeCard(name,mat){
   const mesh=own(B.MeshBuilder.CreatePlane(name,{size:1},scene));
   mesh.material=mat;mesh.billboardMode=B.Mesh.BILLBOARDMODE_ALL;
   mesh.isPickable=false;mesh.checkCollisions=false;mesh.applyFog=false;
   mesh.setEnabled(false);return mesh;
  }
  function update(dt){
   if(disposed)return;
   dt=clamp(Number.isFinite(dt)?dt:0,0,.1);time+=dt;refresh+=dt;
   const c=center();
   if(refresh>=.35){
    refresh=0;budget=weatherBudget(quality(),mobile,reducedMotion);
    selected=valid.map(p=>({p,d:Math.hypot(p.x-c.x,p.z-c.z)}))
     .filter(v=>v.d<48).sort((a,b)=>a.d-b.d).slice(0,3).map(v=>v.p);
   }
   for(let i=0;i<drops.length;i++){
    const d=drops[i],line=lines[i];
    if(i>=budget.rain){
     line[0].set(c.x,0,c.z);line[1].set(c.x,0,c.z);continue;
    }
    d.y-=d.speed*dt;d.x+=3.8*dt;d.z+=1.2*dt;
    if(d.y<0||d.x>29||d.z>29){resetDrop(d);d.y=22;}
    line[0].set(c.x+d.x,d.y,c.z+d.z);
    line[1].set(c.x+d.x-.16,d.y+.85,c.z+d.z-.05);
   }
   if(rain){
    setActive(rain,budget.rain>0);
    if(budget.rain>0)B.MeshBuilder.CreateLineSystem('storm-rain',{lines,instance:rain},scene);
   }
   for(let i=0;i<mist.length;i++){
    const mesh=mist[i],on=i<budget.mist;
    setActive(mesh,on);if(!on)continue;
    const angle=i*2.399963,drift=reducedMotion?0:time*.045;
    const radius=13+(i%3)*8;
    mesh.position.set(c.x+Math.cos(angle+drift)*radius,1.3+(i%3)*.65,c.z+Math.sin(angle+drift)*radius);
    mesh.scaling.set(21+(i%3)*5,3.8+(i%2)*2,1);
    mesh.visibility=.22+(i%2)*.07;
   }
   for(let i=0;i<smoke.length;i++){
    const mesh=smoke[i],site=selected[i%Math.max(1,selected.length)],on=i<budget.smoke&&!!site;
    setActive(mesh,on);if(!on)continue;
    const age=((reducedMotion?0:time*.14)+Math.floor(i/selected.length)*.27+(i%selected.length)*.11+.12)%1;
    mesh.position.set(site.x+age*5,1.8+age*10,site.z+age*2);
    mesh.scaling.set(2.6+age*6,2.4+age*6,1);
    mesh.visibility=.62*Math.sin(Math.PI*age);
   }
  }
  function dispose(){
   if(disposed)return;disposed=true;
   if(observer)scene.onBeforeRenderObservable.remove(observer);
   for(const resource of resources.reverse())resource.dispose();
  }
  try{
   for(let i=0;i<max.rain;i++){const d={};resetDrop(d);drops.push(d);lines.push([new B.Vector3(0,0,0),new B.Vector3(0,0,0)]);}
   if(lines.length){
    rain=own(B.MeshBuilder.CreateLineSystem('storm-rain',{lines,updatable:true},scene));
    rain.color=C('#b9d1e4');rain.alpha=.42;rain.isPickable=false;
    rain.checkCollisions=false;rain.alwaysSelectAsActiveMesh=true;rain.applyFog=false;
   }
   const size=128,tex=own(new B.DynamicTexture('storm-mist-atlas',{width:size,height:size},scene,false));
   const ctx=tex.getContext(),img=ctx.createImageData(size,size);
   for(let y=0;y<size;y++)for(let x=0;x<size;x++)img.data.set(mistPixel(x/(size-1),y/(size-1)),(y*size+x)*4);
   ctx.putImageData(img,0,0);tex.hasAlpha=true;tex.update(false);
   function material(name,color){
    const m=own(new B.StandardMaterial(name,scene));m.disableLighting=true;m.backFaceCulling=false;
    m.opacityTexture=tex;m.emissiveColor=C(color);
    m.diffuseColor=C('#000000');m.specularColor=C('#000000');
    m.disableDepthWrite=true;m.fogEnabled=false;return m;
   }
   const mistMat=material('storm-mist-material','#8299aa'),smokeMat=material('storm-smoke-material','#34383e');
   for(let i=0;i<max.mist;i++)mist.push(makeCard('storm-mist-'+i,mistMat));
   for(let i=0;i<max.smoke;i++)smoke.push(makeCard('storm-smoke-'+i,smokeMat));
   observer=scene.onBeforeRenderObservable.add(()=>update(scene.getEngine().getDeltaTime()/1000));
   scene.onDisposeObservable?.addOnce(dispose);update(0);
  }catch(error){dispose();throw error;}
  return Object.freeze({update,dispose,snapshot:()=>({
   profile:'storm-weather-v3',rain:budget.rain,mist:mist.filter(m=>m.isEnabled()).length,
   smoke:smoke.filter(m=>m.isEnabled()).length,smokeSites:selected.length,
   pool:{rain:drops.length,mist:mist.length,smoke:smoke.length},additionalLights:0,
   textureBytes:128*128*4,reducedMotion,fogType:'layered-billboards'})});
 }
 // Wet-road overlay: shared procedural atlas, fixed non-colliding puddles.
 function puddlePixel(u,v){
  const x=(u-.5)*2,y=(v-.5)*2,r=Math.hypot(x,y);
  const a=Math.atan2(y,x);
  const edge=.77+.08*Math.sin(a*3+1)+.05*Math.cos(a*7);
  const mask=clamp((edge-r)*15,0,1);
  const ripple=.5+.5*Math.sin(r*48+noise(u*8,v*8,8)*2);
  const cloud=noise(u*5,v*5,5);
  const k=.48+.30*cloud+.045*ripple;
  return [Math.round(75*k+28),Math.round(103*k+32),Math.round(138*k+34),Math.round(mask*(155+35*cloud))];
 }
 function puddleSites({obstacles=[],farms=[],bases=[],size=300}={}){
  const out=[];
  function add(x,z,w,d,angle){
   const radius=Math.hypot(w,d)/2+.4;
   if(x<radius||z<radius||x>size-radius||z>size-radius)return;
   if(obstacles.some(o=>Math.abs(x-o.x)<(o.hw||0)+radius&&Math.abs(z-o.z)<(o.hd||0)+radius))return;
   if([...farms,...bases].some(p=>Math.hypot(x-p.x,z-p.z)<12+radius))return;
   if(out.some(p=>Math.hypot(x-p.x,z-p.z)<radius+Math.hypot(p.w,p.d)/2))return;
   out.push({x,z,w,d,angle});
  }
  for(let i=0;i<31;i++){
   const t=22+i*8.4,off=hash(i,711)>.5?1:-1;
   const width=1.5+hash(i,712)*2.1,depth=.9+hash(i,713)*1.4;
   add(150+off*(.8+hash(i,714)*1.0),t,depth,width,0);
   add(t,150+off*(.8+hash(i,715)*1.0),width,depth,0);
  }
  return out;
 }
 function sceneSites(sites,world){
  return sites.map(p=>{const v=world?.toScene?.(p.x,p.z)||p;return {...p,x:v.x,z:v.z};});
 }
 function puddleBudget(mode,mobile){return mode==='low'?10:mobile||mode==='auto'?18:32;}
 function installWetGround({B,scene,camera,world,map={},quality=()=>'auto',mobile=false}){
  if(!world?.ground?.material||!B?.MeshBuilder?.CreateGround||!scene?.onBeforeRenderObservable)
   throw Error('Missing wet-ground dependency');
  const C=B.Color3.FromHexString;
  const old=[],resources=[],cards=[];
  let observer=null,disposed=false,refresh=1,active=0;
  function own(o){resources.push(o);return o;}
  function change(mat,key,value){
   if(!(key in mat))return;
   old.push({mat,key,value:mat[key]});mat[key]=value;
  }
  const sites=sceneSites(puddleSites({obstacles:world.obstacles||[],farms:map.farms||[],bases:map.bases||[]}),world);
  function tint(mat,key,factor){
   const c=mat[key];if(c&&typeof c.scale==='function')change(mat,key,c.scale(factor));
  }
  function update(dt){
   if(disposed)return;
   refresh+=clamp(Number.isFinite(dt)?dt:0,0,.2);
   if(refresh<.35)return;refresh=0;
   const p=camera.target||camera.position||{x:150,z:150};
   const visible=sites.map(s=>({s,d:Math.hypot(s.x-p.x,s.z-p.z)}))
    .filter(v=>v.d<45).sort((a,b)=>a.d-b.d).slice(0,puddleBudget(quality(),mobile));
   active=visible.length;
   for(let i=0;i<cards.length;i++){
    const mesh=cards[i],v=visible[i];
    if(!v){if(mesh.isEnabled())mesh.setEnabled(false);continue;}
    const s=v.s;
    mesh.position.set(s.x,.18,s.z);
    mesh.scaling.set(s.w,1,s.d);mesh.rotation.y=s.angle;
    if(!mesh.isEnabled())mesh.setEnabled(true);
   }
  }
  function dispose(){
   if(disposed)return;disposed=true;
   if(observer)scene.onBeforeRenderObservable.remove(observer);
   for(const resource of resources.reverse())resource.dispose();
   for(const entry of old.reverse())entry.mat[entry.key]=entry.value;
  }
  try{
   const ground=world.ground.material;
   tint(ground,'diffuseColor',.72);tint(ground,'albedoColor',.72);
   change(ground,'specularColor',C('#414c58'));
   change(ground,'specularPower',48);change(ground,'roughness',.62);
   const roads=new Set((scene.meshes||[]).filter(m=>/^(hd2026-organic-road-|north-south-road$|west-east-road$)/.test(m.name)).map(m=>m.material).filter(m=>m&&m!==ground));
   for(const road of roads){
    tint(road,'albedoColor',.61);tint(road,'diffuseColor',.61);
    change(road,'roughness',.32);change(road,'specularIntensity',.55);
    change(road,'specularColor',C('#8293a5'));change(road,'specularPower',64);
   }
   const size=128,tex=own(new B.DynamicTexture('storm-puddle-atlas',{width:size,height:size},scene,false));
   const ctx=tex.getContext(),img=ctx.createImageData(size,size);
   for(let y=0;y<size;y++)for(let x=0;x<size;x++)img.data.set(puddlePixel(x/(size-1),y/(size-1)),(y*size+x)*4);
   ctx.putImageData(img,0,0);tex.hasAlpha=true;tex.update(false);
   const mat=own(new B.StandardMaterial('storm-puddle-material',scene));
   mat.diffuseTexture=tex;mat.useAlphaFromDiffuseTexture=true;
   mat.diffuseColor=C('#a6b6c8');mat.emissiveColor=C('#1d2935');
   mat.specularColor=C('#b8cce1');mat.specularPower=96;
   mat.disableDepthWrite=true;mat.backFaceCulling=false;
   for(let i=0;i<Math.min(sites.length,puddleBudget('high',mobile));i++){
    const mesh=own(B.MeshBuilder.CreateGround('storm-puddle-'+i,{width:1,height:1,subdivisions:1},scene));
    mesh.material=mat;mesh.isPickable=false;mesh.checkCollisions=false;
    mesh.receiveShadows=true;mesh.setEnabled(false);cards.push(mesh);
   }
   observer=scene.onBeforeRenderObservable.add(()=>update(scene.getEngine().getDeltaTime()/1000));
   scene.onDisposeObservable?.addOnce(dispose);update(0);
  }catch(error){dispose();throw error;}
  return Object.freeze({update,dispose,snapshot:()=>({
   profile:'storm-wet-ground-v4',active,pool:cards.length,sites:sites.length,
   materialProperties:old.length,textureBytes:128*128*4,
   reflection:'procedural-sky-tint-and-specular',realTimeReflection:false,collidersAdded:0})});
 }
 // Reuse already-blocked building footprints. No new collision or cover data.
 function cityPlans(map,obstacles){
  const plans=[];
  for(const farm of map.farms||[]){
   const o=obstacles.find(o=>o.type==='barn'&&Math.hypot(o.x-farm.x-6,o.z-farm.z)<.1);
   if(o)plans.push({id:'barn-'+farm.id,x:o.x,z:o.z,w:o.hw*2-.25,d:o.hd*2-.25,
    floors:2,hide:['farm-barn-'+farm.id,'farm-barn-roof-'+farm.id]});
   const house=obstacles.find(o=>o.type==='farm-building'&&Math.hypot(o.x-farm.x+2,o.z-farm.z)<.1);
   if(house)plans.push({id:'upper-'+farm.id,x:house.x,z:house.z,w:house.hw*2-.4,d:house.hd*2-.4,
    floors:1,baseY:6.85,hide:[]});
  }
  let index=0;
  for(const o of obstacles.filter(o=>o.type==='libya-village-wall')){
   plans.push({id:'village-'+index,x:o.x,z:o.z,w:o.hw*2-.95,d:o.hd*2-.95,
    floors:2+(index%2),villageIndex:index,hide:[]});
   index++;
  }
  return plans.filter(p=>p.w>3&&p.d>3);
 }
 function cityPieces(p){
  const pieces=[];
  function box(mat,x,y,z,w,h,d,ry=0,rz=0){
   if(w>0&&h>0&&d>0)pieces.push({mat,x:p.x+x,y:(p.baseY||0)+y,z:p.z+z,w,h,d,ry,rz});
  }
  const w=p.w,d=p.d,t=.34,level=2.8;
  const seed=Math.floor(p.x*19+p.z*31);
  const noiseAt=i=>hash(seed,i);
  for(let f=0;f<p.floors;f++){
   const y=f*level,last=f===p.floors-1;
   box('stone',0,y+.11,0,w,.22,d);
   for(const side of [-1,1]){
    const z=side*(d/2-t/2),count=w>6?3:2,cell=w/count;
    for(let j=0;j<=count;j++){
     const x=-w/2+j*cell,ww=j===0||j===count?.36:.52;
     const h=last?1.15+1.55*noiseAt(f*17+j+side*43):2.6;
     box('plaster',clamp(x,-w/2+ww/2,w/2-ww/2),y+.22+h/2,z,ww,h,t);
    }
    for(let j=0;j<count;j++){
     const x=-w/2+(j+.5)*cell,span=cell-.52;
     if(!(f===0&&j===0&&side===1))box('brick',x,y+.56,z,span,.68,t);
     if(!last||noiseAt(j+side*7)>.45)box('plaster',x,y+2.42,z,span,.66,t);
     if(last&&noiseAt(j+side*13)>.55)box('brick',x,y+2.84,z,span*.55,.36,t);
    }
   }
   for(const side of [-1,1]){
    const x=side*(w/2-t/2);
    const h=last?1.35+noiseAt(f+side*16)*1.25:2.6;
    box('brick',x,y+.22+h/2,-d*.25,t,h,d*.5);
    if(!last||side===1)box('plaster',x,y+.22+h*.4,d*.25,t,h*.8,d*.5);
   }
   if(!last)box('stone',0,y+2.74,0,w,.18,d);
  }
  // Restrict rotated joists and debris by their conservative bounding radius.
  for(let i=0;i<5;i++){
   const len=Math.min(w,d)*.38,radius=Math.hypot(len,.19,.19)/2+.05;
   const x=(noiseAt(100+i)-.5)*(w-radius*2),z=(noiseAt(120+i)-.5)*(d-radius*2);
   box('wood',x,.48+noiseAt(130+i)*.3,z,len,.19,.19,noiseAt(140+i)*Math.PI,.15);
  }
  for(let i=0;i<18;i++){
   const bw=.24+noiseAt(290+i)*.34,bd=.24+noiseAt(320+i)*.34;
   const radius=Math.hypot(bw,bd)/2+.05;
   const x=(noiseAt(200+i)-.5)*(w-radius*2),z=(noiseAt(230+i)-.5)*(d-radius*2);
   const h=.12+noiseAt(260+i)*.32;
   box(i%3?'brick':'stone',x,h*.5+.05,z,bw,h,bd,noiseAt(350+i)*Math.PI);
  }
  return pieces;
 }
 function installCity({B,scene,world,map}){
  if(!world?.obstacles||!B?.MeshBuilder?.CreateBox)throw Error('Missing city dependencies');
  const C=B.Color3.FromHexString;
  const plans=cityPlans(map,world.obstacles),materials={},batches={},created=[],hidden=[];
  const oldMeshes=[...(scene.meshes||[])];
  const colors={plaster:'#92918a',brick:'#704d42',stone:'#747d82',wood:'#39332f'};
  const source={plaster:'hd2026-battered-plaster',brick:'hd2026-weathered-brick',stone:'hd2026-pitted-stone',wood:'hd2026-warped-timber'};
  let pieces=0,merged=0;
  try{
   for(const key of Object.keys(colors)){
    const original=scene.getMaterialByName?.(source[key]);
    const mat=original?.clone?.('storm-city-'+key)||new B.StandardMaterial('storm-city-'+key,scene);
    if('albedoColor' in mat){mat.albedoColor=C(colors[key]);mat.roughness=.76;mat.metallic=0;}
    else{mat.diffuseColor=C(colors[key]);mat.specularColor=C('#3b4247');}
    materials[key]=mat;
   }
   for(const plan of plans){
    for(const p of cityPieces(plan)){
     const m=B.MeshBuilder.CreateBox('storm-city-part-'+plan.id+'--'+pieces,{width:p.w,height:p.h,depth:p.d},scene);
     created.push(m);pieces++;
     const v=world.toScene?.(p.x,p.z,p.y)||{x:p.x,y:p.y,z:p.z};
     m.position.set(v.x,p.y,v.z);m.rotation.y=p.ry;m.rotation.z=p.rz;
     m.material=materials[p.mat];m.isPickable=false;m.checkCollisions=false;m.receiveShadows=true;
     const key=plan.id+'--'+p.mat;
     (batches[key]||(batches[key]=[])).push(m);
    }
   }
   if(B.Mesh?.MergeMeshes)for(const [key,list] of Object.entries(batches)){
    if(list.length<2)continue;
    const m=B.Mesh.MergeMeshes(list,true,true);
    if(m){created.push(m);m.name='storm-city-batch-'+key;merged++;m.isPickable=false;m.checkCollisions=false;m.receiveShadows=true;m.freezeWorldMatrix?.();}
   }
   for(const p of plans)for(const m of oldMeshes){
    const indexed=p.villageIndex!==undefined&&
     new RegExp('^libya-(?:adobe-body|stone-footing|flat-roof|roof-rail-x|roof-rail-z|deep-door|door-lintel|window-sill|window-lintel|window|buttress|broken-crest-small|broken-crest|awning-support|awning)-'+p.villageIndex+'(?:-|$)').test(m.name);
    if(p.hide.includes(m.name)||indexed){hidden.push({m,visible:m.isVisible});m.isVisible=false;}
   }
  }catch(error){
   for(const m of created)if(!m.isDisposed?.())m.dispose();
   for(const v of hidden)v.m.isVisible=v.visible;
   for(const m of Object.values(materials))m.dispose?.(false,false);
   throw error;
  }
  return Object.freeze({profile:'storm-city-v5',buildings:plans.length,pieces,mergedBatches:merged,
   hiddenOriginals:hidden.length,collidersAdded:0,externalAssets:0});
 }
 // Procedural flame sprites and a single reusable spark line batch.
 // Authored European architecture already licensed and stored in art/models/.
 // Use original GLB geometry and textures, not more block-built substitutes.
 function modelAssignments(plans){
  return plans.filter(p=>p.id.startsWith('barn-')||p.id.startsWith('village-')).map(p=>({
   ...p,asset:p.id.startsWith('barn-')?'normandy-hay-barn':
    ['normandy-timber-house','normandy-hay-barn','village-church'][p.villageIndex%3]
  }));
 }
 function modelFit(plan,lo,hi){
  const w=hi.x-lo.x,d=hi.z-lo.z,h=hi.y-lo.y;
  if(![w,d,h,plan.w,plan.d].every(Number.isFinite)||Math.min(w,d,h,plan.w,plan.d)<.01)
   throw Error('Invalid original architecture bounds');
  const scale=Math.min(plan.w/w,plan.d/d,8.5/h)*.96;
  return {scale,x:-(lo.x+hi.x)/2,y:-lo.y,z:-(lo.z+hi.z)/2};
 }
 function hideCityPlaceholder(meshes,id){
  let count=0;
  for(const m of meshes)if(m.name.startsWith('storm-city-part-'+id+'--')||
    m.name.startsWith('storm-city-batch-'+id+'--')){m.isVisible=false;count++;}
  return count;
 }
 // Start-area replacement uses the already approved base/barrack collision footprints.
 function startAreaModels(map,obstacles){
  const base=(map.bases||[]).find(b=>b.team==='blue');
  if(!base)return [];
  const plans=[];
  const hq=obstacles.find(o=>o.type==='base'&&Math.hypot(o.x-base.x,o.z-base.z)<.1);
  if(hq)plans.push({id:'start-hq',asset:'normandy-timber-house',x:hq.x,z:hq.z,
    w:hq.hw*2-.25,d:hq.hd*2-.25,hide:['base-hq-'+base.id,'base-hq-roof-'+base.id,'base-door-'+base.id]});
  for(const side of [-1,1]){
   const name='barrack-'+base.id+'-'+side;
   const o=obstacles.find(o=>o.type===name);
   if(o)plans.push({id:'start-barrack-'+side,asset:'normandy-hay-barn',x:o.x,z:o.z,
    w:o.hw*2-.25,d:o.hd*2-.25,hide:[name,'barrack-roof-'+base.id+'-'+side]});
  }
  return plans.filter(p=>p.w>1&&p.d>1);
 }
 function farmBarnModels(map,obstacles){
  const plans=[];
  for(const f of map.farms||[]){
   const o=obstacles.find(o=>o.type==='barn'&&Math.hypot(o.x-(f.x+6),o.z-f.z)<.1);
   if(o&&o.hw>1&&o.hd>1)plans.push({id:'farm-barn-'+f.id,asset:'normandy-hay-barn',x:o.x,z:o.z,
    w:o.hw*2-.25,d:o.hd*2-.25,hide:['farm-barn-'+f.id,'farm-barn-roof-'+f.id]});
  }
  return plans;
 }
 function tuneArchitectureMaterial(mat,B,seen){
  if(!mat||seen.has(mat))return;seen.add(mat);
  if(mat.subMaterials){for(const sub of mat.subMaterials)tuneArchitectureMaterial(sub,B,seen);return;}
  const tex=mat.albedoTexture||mat.diffuseTexture;
  if(tex&&'anisotropicFilteringLevel' in tex)tex.anisotropicFilteringLevel=Math.max(4,tex.anisotropicFilteringLevel||1);
  if('directIntensity' in mat)mat.directIntensity=Math.max(1.05,mat.directIntensity||0);
  if(tex&&'emissiveTexture' in mat&&!mat.emissiveTexture&&mat.emissiveColor&&
    mat.emissiveColor.r+mat.emissiveColor.g+mat.emissiveColor.b<.001){
   mat.emissiveTexture=tex;mat.emissiveColor=new B.Color3(.12,.12,.12);
  }
 }
 async function installCityModels({B,scene,world,map,startArea=false}){
  const assignments=[...(startArea?[...startAreaModels(map,world.obstacles),...farmBarnModels(map,world.obstacles)]:[]),...modelAssignments(cityPlans(map,world.obstacles))];
  const result={profile:startArea?'storm-authored-city-v2':'storm-authored-city-v1',planned:assignments.length,loaded:0,
   hiddenPlaceholders:0,triangles:0,errors:[],assets:[],finished:false};
  const groups=new Map(),tunedMaterials=new Set();
  for(const p of assignments){if(!groups.has(p.asset))groups.set(p.asset,[]);groups.get(p.asset).push(p);}
  if(!B.SceneLoader?.LoadAssetContainerAsync||!B.TransformNode){
   result.errors.push('glTF asset loader unavailable');result.finished=true;return result;
  }
  for(const [asset,plans] of groups){
   let container=null,success=0;
   try{
    container=await B.SceneLoader.LoadAssetContainerAsync('./art/models/',asset+'.glb',scene);
    if(!container.instantiateModelsToScene)throw Error('Asset instancing unavailable');
    for(const plan of plans){
     let outer=null,entry=null;
     try{
      entry=container.instantiateModelsToScene(n=>'storm-model-'+plan.id+'-'+n,false);
      outer=new B.TransformNode('storm-model-'+plan.id,scene);
      const pivot=new B.TransformNode('storm-model-center-'+plan.id,scene);pivot.parent=outer;
      for(const root of entry.rootNodes||[])root.parent=pivot;
      const real=[...new Set((entry.rootNodes||[]).flatMap(root=>[root,...(root.getChildMeshes?.()||[])]))]
       .filter(m=>m.getTotalVertices?.()>0);
      if(!real.length)throw Error('Original model has no mesh geometry');
      const lo={x:Infinity,y:Infinity,z:Infinity},hi={x:-Infinity,y:-Infinity,z:-Infinity};
      for(const m of real){
       m.computeWorldMatrix(true);
       const b=m.getBoundingInfo()?.boundingBox;
       if(!b)continue;
       for(const axis of ['x','y','z']){lo[axis]=Math.min(lo[axis],b.minimumWorld[axis]);hi[axis]=Math.max(hi[axis],b.maximumWorld[axis]);}
       m.isPickable=false;m.checkCollisions=false;m.receiveShadows=true;
       if(startArea)tuneArchitectureMaterial(m.material,B,tunedMaterials);
      }
      const fit=modelFit(plan,lo,hi);
      pivot.position.set(fit.x,fit.y,fit.z);outer.scaling.setAll(fit.scale);
      const v=world.toScene(plan.x,plan.z,0);outer.position.set(v.x,0,v.z);
      outer.computeWorldMatrix(true);
      for(const m of real)m.computeWorldMatrix(true);
      // The old blocked footprint remains authoritative. Never alter pathfinding.
      result.hiddenPlaceholders+=hideCityPlaceholder(scene.meshes,plan.id);
      if(plan.hide)for(const m of scene.meshes)if(plan.hide.includes(m.name)&&m.isVisible!==false){
       m.isVisible=false;result.hiddenPlaceholders++;
      }
      result.triangles+=real.reduce((n,m)=>n+(m.getTotalIndices?.()||0)/3,0);
      result.loaded++;success++;
     }catch(error){
      if(outer)outer.dispose();else for(const root of entry?.rootNodes||[])root.dispose?.();
      result.errors.push(plan.id+': '+String(error?.message||error));
     }
    }
    if(success){result.assets.push(asset);scene.onDisposeObservable?.addOnce(()=>container.dispose());}
    else container.dispose();
   }catch(error){container?.dispose();result.errors.push(asset+': '+String(error?.message||error));}
  }
  result.materialsReviewed=tunedMaterials.size;
  result.finished=true;return result;
 }
 function fireBudget(mode,mobile,reduced=false){
  if(reduced)return {sites:2,flames:2,sparks:0};
  if(mode==='low')return {sites:1,flames:2,sparks:12};
  if(mobile||mode==='auto')return {sites:2,flames:3,sparks:30};
  return {sites:3,flames:4,sparks:66};
 }
 function flamePixel(u,v){
  const h=clamp(1-v,0,1),x=(u-.5)*2;
  const n=noise(u*7,v*8,7);
  const center=.11*Math.sin(h*12)+.07*Math.sin(h*25);
  const width=.77*Math.pow(1-h,.64);
  const shape=clamp((width-Math.abs(x-center)+(n-.5)*.24)*5,0,1);
  const edge=clamp(Math.min(u,1-u)*18,0,1);
  const fade=clamp(h*15,0,1)*clamp((1-h)*9,0,1);
  const heat=clamp((1-h)*.82+(1-Math.abs(x-center))*.25+(n-.5)*.32,0,1);
  return [255,Math.round(45+heat*207),Math.round(8+Math.pow(heat,3)*210),
   Math.round(255*shape*edge*fade)];
 }
 function installFire({B,scene,camera,sites=[],quality=()=>'auto',mobile=false,reducedMotion=false}){
  if(!B?.MeshBuilder?.CreatePlane||!B.MeshBuilder.CreateLineSystem||!scene?.onBeforeRenderObservable||!camera)
   throw Error('Missing fire visual dependency');
  const C=B.Color3.FromHexString;
  const valid=sites.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.z));
  const max=fireBudget('high',mobile,reducedMotion),resources=[],cards=[],lines=[];
  let observer=null,sparks=null,disposed=false,time=0,refresh=1,selected=[],budget=fireBudget(quality(),mobile,reducedMotion);
  let seed=20261214;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  function own(o){resources.push(o);return o;}
  function setActive(m,on){if(m.isEnabled()!==on)m.setEnabled(on);}
  function update(dt){
   if(disposed)return;
   dt=clamp(Number.isFinite(dt)?dt:0,0,.1);time+=dt;refresh+=dt;
   const c=camera.target||camera.position||{x:0,z:0};
   if(refresh>=.35){
    refresh=0;budget=fireBudget(quality(),mobile,reducedMotion);
    selected=valid.map(p=>({p,d:Math.hypot(p.x-c.x,p.z-c.z)}))
     .filter(v=>v.d<42).sort((a,b)=>a.d-b.d).slice(0,budget.sites).map(v=>v.p);
   }
   for(let i=0;i<cards.length;i++){
    const m=cards[i],site=selected[Math.floor(i/budget.flames)],on=!!site;
    setActive(m,on);if(!on)continue;
    const lane=i%budget.flames,phase=i*2.37+(reducedMotion?0:time*5.2);
    const heading=Number.isFinite(site.heading)?site.heading:0;
    const offset=(lane-(budget.flames-1)/2)*.79;
    const flicker=.86+.14*Math.sin(phase)+.07*Math.cos(phase*1.73);
    const h=(2.0+hash(i,32)*1.25)*flicker;
    m.position.set(site.x+Math.cos(heading)*offset+.12*Math.sin(phase),1.45+h*.5,site.z+Math.sin(heading)*offset);
    m.scaling.set((1.45+hash(i,33)*.65)*flicker,h,1);
    m.visibility=.83+.12*Math.sin(phase*.83);
   }
   for(let i=0;i<lines.length;i++){
    const l=lines[i],site=selected[i%Math.max(1,selected.length)];
    if(!site||i>=budget.sparks){l[0].set(0,-10,0);l[1].set(0,-10,0);continue;}
    const age=(time*(.34+hash(i,51)*.46)+hash(i,52))%1;
    const az=hash(i,53)*Math.PI*2;
    const dx=Math.cos(az)*(.35+age*1.7),dz=Math.sin(az)*(.35+age*1.7);
    const x=site.x+dx+age*3.1,y=2.1+age*(2.5+hash(i,54)*3.2),z=site.z+dz+age*.9;
    const length=.10+(1-age)*.18;
    l[0].set(x,y,z);l[1].set(x-.12,y-length,z-.04);
   }
   if(sparks){setActive(sparks,budget.sparks>0&&selected.length>0);
    if(sparks.isEnabled())B.MeshBuilder.CreateLineSystem('storm-embers',{lines,instance:sparks},scene);}
  }
  function dispose(){
   if(disposed)return;disposed=true;
   if(observer)scene.onBeforeRenderObservable.remove(observer);
   for(const resource of resources.reverse())resource.dispose();
  }
  try{
   const size=128,tex=own(new B.DynamicTexture('storm-flame-atlas',{width:size,height:size},scene,false));
   const ctx=tex.getContext(),img=ctx.createImageData(size,size);
   for(let y=0;y<size;y++)for(let x=0;x<size;x++)img.data.set(flamePixel(x/(size-1),y/(size-1)),(y*size+x)*4);
   ctx.putImageData(img,0,0);tex.hasAlpha=true;tex.update(false);
   const mat=own(new B.StandardMaterial('storm-flame-material',scene));
   mat.disableLighting=true;mat.backFaceCulling=false;mat.disableDepthWrite=true;
   mat.emissiveTexture=tex;mat.emissiveColor=C('#ffffff');mat.opacityTexture=tex;tex.getAlphaFromRGB=false;
   mat.diffuseColor=C('#000000');mat.specularColor=C('#000000');
   for(let i=0;i<Math.min(valid.length,max.sites)*max.flames;i++){
    const m=own(B.MeshBuilder.CreatePlane('storm-flame-'+i,{size:1},scene));
    m.material=mat;m.billboardMode=B.Mesh.BILLBOARDMODE_ALL;m.isPickable=false;
    m.checkCollisions=false;m.setEnabled(false);cards.push(m);
   }
   for(let i=0;i<max.sparks;i++)lines.push([new B.Vector3(0,-10,0),new B.Vector3(0,-10,0)]);
   if(lines.length){
    sparks=own(B.MeshBuilder.CreateLineSystem('storm-embers',{lines,updatable:true},scene));
    sparks.color=C('#ffb45c');sparks.alpha=.83;sparks.isPickable=false;sparks.checkCollisions=false;
    sparks.alwaysSelectAsActiveMesh=true;sparks.setEnabled(false);
   }
   observer=scene.onBeforeRenderObservable.add(()=>update(scene.getEngine().getDeltaTime()/1000));
   scene.onDisposeObservable?.addOnce(dispose);update(0);
  }catch(error){dispose();throw error;}
  return Object.freeze({update,dispose,snapshot:()=>({
   profile:'storm-fire-v6',sites:selected.length,flames:cards.filter(m=>m.isEnabled()).length,
   sparks:sparks?.isEnabled()?budget.sparks:0,pool:{flames:cards.length,sparks:lines.length},
   textureBytes:128*128*4,additionalLights:0,collidersAdded:0,reducedMotion})});
 }
 // One shared planar reflection target. Mobile keeps the painted wet look.
 function cinemaBudget(mode,mobile){
  const full=mode==='high'&&!mobile;
  return {mirror:full?256:0,mirrorMeshes:full?24:0,bloom:full,vignette:mode==='low'?.55:.85};
 }
 function reflectionList(meshes,target,limit){
  const accepted=[];
  for(const m of meshes){
   if(m.isVisible===false||m.isDisposed?.()||m.isEnabled?.()===false)continue;
   let eligible=/^(storm-city-(?:batch|part)-|storm-flame-|legacy-btr-position-|btr-top-|btr-wheel-)/.test(m.name||'');
   for(let p=m.parent;p&&!eligible;p=p.parent)eligible=/^(real-btr-|storm-model-)/.test(p.name||'');
   if(!eligible||m.getTotalVertices?.()===0)continue;
   const box=m.getBoundingInfo?.()?.boundingBox;
   const c=box?.centerWorld||m.absolutePosition||m.position;
   if(!c||!Number.isFinite(c.x)||!Number.isFinite(c.z))continue;
   const distance=Math.hypot(c.x-target.x,c.z-target.z);
   if(distance<42)accepted.push({m,distance});
  }
  return accepted.sort((a,b)=>a.distance-b.distance).slice(0,limit).map(v=>v.m);
 }
 function installCinema({B,scene,camera,quality=()=>'auto',mobile=false}){
  if(!scene?.onBeforeRenderObservable||!camera)throw Error('Missing cinema scene');
  const config=scene.imageProcessingConfiguration;
  const previous=config?{vignetteEnabled:config.vignetteEnabled,vignetteWeight:config.vignetteWeight,
   vignetteColor:config.vignetteColor}:null;
  let observer=null,mirror=null,pipeline=null,puddle=null,oldReflection=null,
   disposed=false,elapsed=1,lastMode='',reflectionError=null,bloomError=null;
  function dropMirror(){
   if(puddle&&mirror&&puddle.reflectionTexture===mirror)puddle.reflectionTexture=oldReflection;
   mirror?.dispose();mirror=null;puddle=null;oldReflection=null;
  }
  function dropPipeline(){pipeline?.dispose();pipeline=null;}
  function configure(mode){
   const b=cinemaBudget(mode,mobile);
   if(config){config.vignetteEnabled=true;config.vignetteWeight=b.vignette;
    config.vignetteColor=new B.Color4(.04,.055,.07,0);}
   if(!b.mirror)dropMirror();
   else if(!mirror&&B.MirrorTexture&&B.Plane){
    try{
     puddle=scene.getMaterialByName?.('storm-puddle-material');
     if(puddle){
      oldReflection=puddle.reflectionTexture;
      mirror=new B.MirrorTexture('storm-planar-reflection',b.mirror,scene,false);
      mirror.mirrorPlane=new B.Plane(0,-1,0,.18);
      mirror.refreshRate=2;mirror.level=.32;mirror.renderList=[];
      if(B.Texture?.PROJECTION_MODE!==undefined)mirror.coordinatesMode=B.Texture.PROJECTION_MODE;
      puddle.reflectionTexture=mirror;
     }
    }catch(error){reflectionError=String(error);dropMirror();}
   }
   if(!b.bloom)dropPipeline();
   else if(!pipeline&&B.DefaultRenderingPipeline){
    try{
     pipeline=new B.DefaultRenderingPipeline('storm-cinema-pipeline',true,scene,[camera]);
     pipeline.samples=1;pipeline.bloomScale=.5;pipeline.bloomThreshold=.68;
     pipeline.bloomWeight=.26;pipeline.bloomKernel=32;
     pipeline.bloomEnabled=true;pipeline.imageProcessingEnabled=true;
    }catch(error){bloomError=String(error);dropPipeline();}
   }
  }
  function update(dt){
   if(disposed)return;
   const mode=quality();
   if(lastMode!==mode){lastMode=mode;configure(mode);elapsed=1;}
   elapsed+=clamp(Number.isFinite(dt)?dt:0,0,.2);
   if(mirror&&elapsed>=.35){
    elapsed=0;
    const target=camera.target||camera.position||{x:0,z:0};
    mirror.renderList=reflectionList(scene.meshes||[],target,cinemaBudget(mode,mobile).mirrorMeshes);
   }
  }
  function dispose(){
   if(disposed)return;disposed=true;
   if(observer)scene.onBeforeRenderObservable.remove(observer);
   dropMirror();dropPipeline();if(config&&previous)Object.assign(config,previous);
  }
  try{
   observer=scene.onBeforeRenderObservable.add(()=>update(scene.getEngine().getDeltaTime()/1000));
   scene.onDisposeObservable?.addOnce(dispose);update(0);
  }catch(error){dispose();throw error;}
  return Object.freeze({update,dispose,snapshot:()=>({
   profile:'storm-cinema-v7',realTimeReflection:!!mirror,reflectionResolution:mirror?256:0,
   reflectedMeshes:mirror?.renderList?.length||0,reflectionEveryFrames:mirror?2:0,
   bloom:!!pipeline?.bloomEnabled,vignette:!!config?.vignetteEnabled,
   mobile,reflectionError,bloomError})});
 }
 return Object.freeze({PROFILE,skyPixel,weatherEnabled,apply,flashAt,createClock,lightBudget,installLighting,weatherBudget,mistPixel,installWeather,puddlePixel,puddleSites,puddleBudget,installWetGround,sceneSites,cityPlans,cityPieces,installCity,fireBudget,flamePixel,installFire,cinemaBudget,reflectionList,installCinema,createQualityController,modelAssignments,modelFit,hideCityPlaceholder,installCityModels,startAreaModels,farmBarnModels,tuneArchitectureMaterial});
});
