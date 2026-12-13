'use strict';
const assert=require('node:assert/strict');
const S=require('../storm-art-core.js');
assert(S.weatherEnabled(''));
assert(!S.weatherEnabled('?weather=clear'));
assert(S.weatherEnabled('?weather=storm'));
for(let i=0;i<32;i++){
 const v=i/31,a=S.skyPixel(0,v),b=S.skyPixel(1,v);
 assert.deepEqual(a,b,'Cloud texture must wrap without a seam');
 assert(a.every(n=>Number.isInteger(n)&&n>=0&&n<=255));
}
class Color {constructor(r,g,b,a){Object.assign(this,{r,g,b,a});}static FromHexString(s){return new Color(parseInt(s.slice(1,3),16)/255,parseInt(s.slice(3,5),16)/255,parseInt(s.slice(5,7),16)/255);}}
class DT{constructor(n,size){this.size=size;}getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:()=>{}};}update(){}}
class M{constructor(n){this.name=n;}}
const B={Color3:Color,Color4:Color,Scene:{FOGMODE_EXP2:2},ImageProcessingConfiguration:{TONEMAPPING_ACES:1},
 DynamicTexture:DT,StandardMaterial:M,Mesh:{BACKSIDE:1},MeshBuilder:{CreateSphere:(name)=>({name})}};
const scene={imageProcessingConfiguration:{}},sun={},ambient={},camera={};
const report=S.apply({B,scene,sun,ambient,camera});
assert.equal(report.sky,'procedural-cloud-dome');
assert.equal(report.externalAssets,0);
assert.equal(report.additionalLights,0);
assert.equal(scene.fogDensity,S.PROFILE.fogDensity);
assert.equal(scene.imageProcessingConfiguration.exposure,S.PROFILE.exposure);
assert.equal(sun.intensity,S.PROFILE.sunIntensity);
assert.equal(ambient.intensity,S.PROFILE.hemiIntensity);
assert.equal(scene.metadata.battlefieldStormArt,report);
const fallback=S.apply({B:{...B,DynamicTexture:class {constructor(){throw Error('no canvas');}}},scene:{},sun:{},ambient:{},camera});
assert.equal(fallback.sky,'fallback-clear-color');
console.log('STORM_ART_STAGE1_PASS');

/* Stage 2: bounded flash envelope and reusable local lights. */
assert.equal(S.flashAt(-1),0);
assert.equal(S.flashAt(0),0);
assert.equal(S.flashAt(.09),1);
assert(S.flashAt(.2)<1&&S.flashAt(.2)>0);
assert.equal(S.flashAt(.65),0);
let clock=S.createClock(),strikes=0,previous=0;
for(let i=0;i<2000;i++){
 const current=clock.step(.05).flash;
 if(current>0&&previous===0)strikes++;
 assert(current>=0&&current<=1);
 previous=current;
}
assert(strikes>=5&&strikes<=12);
assert.equal(S.lightBudget('high',true),1);
assert.equal(S.lightBudget('high',false),2);
assert.equal(S.lightBudget('auto',false),1);
assert.equal(S.lightBudget('low',false),1);
class V{constructor(x,y,z){Object.assign(this,{x,y,z});}}
class L{constructor(n,p){this.position=p;this.enabled=true;}setEnabled(v){this.enabled=v;}isEnabled(){return this.enabled;}dispose(){this.enabled=false;}}
let mode='high';const observers=new Set();
const mockScene={onBeforeRenderObservable:{add:f=>{observers.add(f);return f;},remove:f=>observers.delete(f)},
 getMaterialByName:()=>null};
const sun2={intensity:.62},amb2={intensity:.72},cam={target:{x:10,z:10}};
const install=options=>S.installLighting({B:{...B,Vector3:V,PointLight:L},scene:mockScene,
 sun:sun2,ambient:amb2,camera:cam,quality:()=>mode,sites:[{x:10,z:10},{x:13,z:10},{x:200,z:200}],...options});
const lighting=install({});
assert.equal(lighting.snapshot().active,2);
mode='low';for(let i=0;i<5;i++)lighting.update(.1);
assert.equal(lighting.snapshot().active,1);
cam.target={x:100,z:100};for(let i=0;i<5;i++)lighting.update(.1);
assert.equal(lighting.snapshot().active,0);
cam.target={x:10,z:10};mode='high';
let peak=0;for(let i=0;i<120;i++){lighting.update(.1);peak=Math.max(peak,sun2.intensity);}
assert(peak>.62&&peak<=1.22+1e-8);
assert.equal(lighting.snapshot().shadowLights,0);
lighting.dispose();assert.equal(observers.size,0);assert.equal(sun2.intensity,.62);
const reduced=install({mobile:true,reducedMotion:true});
assert.equal(reduced.snapshot().active,1);
for(let i=0;i<150;i++){reduced.update(.1);assert.equal(sun2.intensity,.62);}
reduced.dispose();assert.equal(observers.size,0);
console.log('STORM_LIGHTING_STAGE2_PASS');

/* Stage 3: bounded weather pools, no collider or pointer interference. */
assert.equal(S.weatherBudget('high',false).rain,320);
assert.equal(S.weatherBudget('high',true).rain,150);
assert.equal(S.weatherBudget('low',true).rain,80);
assert.equal(S.weatherBudget('high',false,true).rain,0);
assert.equal(S.mistPixel(0,0)[3],0);
assert(S.mistPixel(.5,.5)[3]>0);
class Vec{constructor(x,y,z){this.set(x,y,z);}set(x,y,z){Object.assign(this,{x,y,z});}}
class WeatherMesh{constructor(name){this.name=name;this.enabled=true;this.position=new Vec(0,0,0);this.scaling=new Vec(1,1,1);}setEnabled(v){this.enabled=v;}isEnabled(){return this.enabled;}dispose(){this.disposed=true;}}
const meshes=[];let updates=0;
function make(name){const mesh=new WeatherMesh(name);meshes.push(mesh);return mesh;}
class Tex extends DT{dispose(){this.disposed=true;}}
class Mat extends M{dispose(){this.disposed=true;}}
const WB={...B,Vector3:Vec,DynamicTexture:Tex,StandardMaterial:Mat,Mesh:{...B.Mesh,BILLBOARDMODE_ALL:7},
 MeshBuilder:{CreatePlane:make,CreateLineSystem:(name,opt)=>{if(opt.instance){updates++;return opt.instance;}return make(name);}}};
const wc={target:{x:10,z:10}};mode='high';
const weather=S.installWeather({B:WB,scene:mockScene,camera:wc,sites:[{x:10,z:10},{x:20,z:20}],quality:()=>mode});
assert.equal(weather.snapshot().rain,320);
assert.equal(weather.snapshot().mist,9);
assert.equal(weather.snapshot().smoke,12);
assert.equal(meshes.length,22);
assert(meshes.every(m=>m.isPickable===false&&m.checkCollisions===false));
for(let i=0;i<30;i++)weather.update(.05);
assert.equal(meshes.length,22,'Never allocate additional meshes during update');
assert(updates>0);
mode='low';for(let i=0;i<9;i++)weather.update(.05);
assert.equal(weather.snapshot().rain,80);
assert.equal(weather.snapshot().mist,3);
assert.equal(weather.snapshot().smoke,4);
wc.target={x:200,z:200};for(let i=0;i<9;i++)weather.update(.05);
assert.equal(weather.snapshot().smoke,0);
weather.dispose();assert(meshes.every(m=>m.disposed));assert.equal(observers.size,0);
const reducedWeather=S.installWeather({B:WB,scene:mockScene,camera:wc,mobile:true,reducedMotion:true});
assert.equal(reducedWeather.snapshot().rain,0);
assert.equal(reducedWeather.snapshot().pool.rain,0);
reducedWeather.dispose();assert.equal(observers.size,0);
console.log('STORM_WEATHER_STAGE3_PASS');

/* Stage 4: irregular alpha-masked puddles, bounded pools, material rollback. */
assert.equal(S.puddlePixel(0,0)[3],0);
assert(S.puddlePixel(.5,.5)[3]>150);
for(let i=0;i<32;i++)assert(S.puddlePixel(i/31,.5).every(n=>Number.isInteger(n)&&n>=0&&n<=255));
assert.equal(S.puddleBudget('high',true),18);
assert.equal(S.puddleBudget('high',false),32);
assert.equal(S.puddleBudget('low',true),10);
const blocked={x:150,z:150,hw:10,hd:10};
const sites=S.puddleSites({obstacles:[blocked],farms:[{x:150,z:50}]});
assert(sites.length>10);
assert(sites.every(p=>Math.abs(p.x-150)>=10+Math.hypot(p.w,p.d)/2+.4||Math.abs(p.z-150)>=10+Math.hypot(p.w,p.d)/2+.4));
assert(sites.every(p=>Math.hypot(p.x-150,p.z-50)>=12+Math.hypot(p.w,p.d)/2+.4));
const tintColor={scale:n=>({factor:n})};
const earth={diffuseColor:tintColor,specularColor:'old',specularPower:8};
const road={albedoColor:tintColor,roughness:1,specularIntensity:0};
const ground={material:earth},obstacles=[blocked];
const wetScene={...mockScene,meshes:[{name:'hd2026-organic-road-north',material:road}]};
const wetMeshes=[];
const wetB={...WB,MeshBuilder:{CreateGround:name=>{const m=new WeatherMesh(name);m.rotation={y:0};wetMeshes.push(m);return m;}}};
mode='high';const wetCam={target:{x:150,z:90}};
const wet=S.installWetGround({B:wetB,scene:wetScene,camera:wetCam,world:{ground,obstacles},quality:()=>mode});
assert(wet.snapshot().active>0);
assert(wet.snapshot().pool<=32);
assert.equal(road.roughness,.32);
assert.equal(earth.diffuseColor.factor,.72);
assert.equal(road.albedoColor.factor,.61);
assert.equal(wet.snapshot().realTimeReflection,false);
assert.equal(ground.material,earth);
assert.equal(obstacles.length,1);
assert(wetMeshes.every(m=>!m.isPickable&&!m.checkCollisions));
const pool=wetMeshes.length;
mode='low';for(let i=0;i<9;i++)wet.update(.05);
assert(wet.snapshot().active<=10);
wetCam.target={x:0,z:0};for(let i=0;i<9;i++)wet.update(.05);
assert.equal(wet.snapshot().active,0);
assert.equal(wetMeshes.length,pool);
wet.dispose();
assert.equal(earth.diffuseColor,tintColor);
assert.equal(road.roughness,1);
assert.equal(earth.specularColor,'old');
assert(wetMeshes.every(m=>m.disposed));
assert.equal(observers.size,0);
console.log('STORM_WET_GROUND_STAGE4_PASS');

/* Stage 5: exact map/scene coordinates and existing-footprint geometry. */
const transform={toScene:(x,z,y=0)=>({x:x-150,y,z:z-150})};
const converted=S.sceneSites([{id:'wreck',x:125,z:111}],transform)[0];
assert.equal(converted.x,-25);assert.equal(converted.z,-39);assert.equal(converted.id,'wreck');
const cityMap={farms:[{id:'one',x:70,z:95}]};
const cityObs=[{type:'barn',x:76,z:95,hw:2.5,hd:3.5},{type:'farm-building',x:68,z:95,hw:4.5,hd:3.5},
 {type:'libya-village-wall',x:166,z:64,hw:4.3,hd:3.7}];
const city= S.cityPlans(cityMap,cityObs);
assert.equal(city.length,3);
assert(city.every(p=>p.w>3&&p.d>3));
for(const p of city){
 const parts=S.cityPieces(p);
 assert(parts.length>30);
 assert.deepEqual(parts,S.cityPieces(p),'Deterministic authored geometry');
 for(const part of parts){
  assert(Number.isFinite(part.x+part.y+part.z+part.w+part.h+part.d));
  assert(part.w>0&&part.h>0&&part.d>0);
  const rx=Math.abs(Math.cos(part.ry))*part.w/2+Math.abs(Math.sin(part.ry))*part.d/2+Math.abs(Math.sin(part.rz))*part.h/2;
  const rz=Math.abs(Math.sin(part.ry))*part.w/2+Math.abs(Math.cos(part.ry))*part.d/2+Math.abs(Math.sin(part.rz))*part.h/2;
  assert(Math.abs(part.x-p.x)+rx<=p.w/2+.001,'X bound '+p.id+' '+JSON.stringify(part));
  assert(Math.abs(part.z-p.z)+rz<=p.d/2+.001,'Z bound '+p.id+' '+JSON.stringify(part));
 }
}
const originalBarn={name:'farm-barn-one',isVisible:true};
const originalVillage={name:'libya-adobe-body-0',isVisible:true};
const playerMesh={name:'hero',isVisible:true};
const cityScene={meshes:[originalBarn,originalVillage,playerMesh]};
const cityMeshes=[];
const cityB={...WB,MeshBuilder:{CreateBox:name=>{const m=new WeatherMesh(name);m.rotation={y:0,z:0};cityMeshes.push(m);return m;}}};
const cityReport=S.installCity({B:cityB,scene:cityScene,world:{...transform,obstacles:cityObs},map:cityMap});
assert.equal(cityReport.buildings,3);
assert.equal(cityReport.collidersAdded,0);
assert.equal(cityObs.length,3);
assert.equal(originalBarn.isVisible,false);
assert.equal(originalVillage.isVisible,false);
assert.equal(playerMesh.isVisible,true);
assert(cityMeshes.every(m=>!m.isPickable&&!m.checkCollisions));
assert(cityMeshes.some(m=>m.position.x<0));
console.log('STORM_CITY_STAGE5_PASS');

/* Stage 6: procedural flames, bounded reusable effects and mobile budgets. */
assert.equal(S.fireBudget('high',false).sparks,66);
assert.equal(S.fireBudget('high',true).sparks,30);
assert.equal(S.fireBudget('low',true).sparks,12);
assert.equal(S.fireBudget('high',false,true).sparks,0);
for(let i=0;i<33;i++){
 const v=i/32;
 assert.equal(S.flamePixel(0,v)[3],0);
 assert.equal(S.flamePixel(1,v)[3],0);
 assert.equal(S.flamePixel(v,0)[3],0);
 assert.equal(S.flamePixel(v,1)[3],0);
 assert(S.flamePixel(.5,v).every(n=>Number.isInteger(n)&&n>=0&&n<=255));
}
assert(S.flamePixel(.5,.75)[3]>150);
const fc={target:{x:-25,z:-39}},fsites=[{x:-25,z:-39,heading:-.32},{x:-13,z:-31},{x:-2,z:-24}];
mode='high';const beforeFire=meshes.length;
const fire=S.installFire({B:WB,scene:mockScene,camera:fc,sites:fsites,quality:()=>mode});
assert.equal(fire.snapshot().sites,3);
assert.equal(fire.snapshot().flames,12);
assert.equal(fire.snapshot().sparks,66);
assert.equal(fire.snapshot().additionalLights,0);
const fireMeshes=meshes.slice(beforeFire);
assert.equal(fireMeshes.length,13);
assert(fireMeshes.every(m=>!m.isPickable&&!m.checkCollisions));
for(let i=0;i<120;i++)fire.update(.05);
assert.equal(meshes.length-beforeFire,13);
assert(fireMeshes.filter(m=>m.name.startsWith('storm-flame-')).every(m=>m.position.y>1.45));
mode='low';for(let i=0;i<9;i++)fire.update(.05);
assert.equal(fire.snapshot().flames,2);assert.equal(fire.snapshot().sparks,12);
fc.target={x:100,z:100};for(let i=0;i<9;i++)fire.update(.05);
assert.equal(fire.snapshot().flames,0);assert.equal(fire.snapshot().sparks,0);
fire.dispose();assert(fireMeshes.every(m=>m.disposed));assert.equal(observers.size,0);
fc.target={x:-25,z:-39};mode='high';
const quietFire=S.installFire({B:WB,scene:mockScene,camera:fc,sites:fsites,quality:()=>mode,mobile:true,reducedMotion:true});
assert.equal(quietFire.snapshot().pool.sparks,0);assert.equal(quietFire.snapshot().flames,4);
quietFire.dispose();assert.equal(observers.size,0);
console.log('STORM_FIRE_STAGE6_PASS');

/* Stage 7: one shared reflection target, local allowlist, dynamic quality rollback. */
assert.equal(S.cinemaBudget('high',false).mirror,256);
assert.equal(S.cinemaBudget('high',true).mirror,0);
assert.equal(S.cinemaBudget('auto',false).bloom,false);
assert.equal(S.cinemaBudget('low',false).bloom,false);
const nearCity={name:'storm-city-batch-0',position:{x:1,z:2}};
const nearFire={name:'storm-flame-1',position:{x:2,z:3}};
const nearBtr={name:'Object_2',parent:{name:'real-btr-1'},position:{x:3,z:4}};
const farCity={name:'storm-city-batch-1',position:{x:100,z:100}};
const hiddenCity={name:'storm-city-batch-2',isVisible:false,position:{x:1,z:1}};
const waterMesh={name:'storm-puddle-0',position:{x:0,z:0}};
const list=[nearCity,nearFire,nearBtr,farCity,hiddenCity,waterMesh];
assert.deepEqual(S.reflectionList(list,{x:0,z:0},24),[nearCity,nearFire,nearBtr]);
assert.deepEqual(S.reflectionList(list,{x:0,z:0},1),[nearCity]);
const mirrors=[],pipelines=[];
class Mirror{constructor(name,size){this.size=size;mirrors.push(this);}dispose(){this.disposed=true;}}
class Plane{constructor(a,b,c,d){Object.assign(this,{a,b,c,d});}}
class Pipeline{constructor(){pipelines.push(this);}dispose(){this.disposed=true;}}
const CB={...B,MirrorTexture:Mirror,Plane,DefaultRenderingPipeline:Pipeline,Texture:{PROJECTION_MODE:4}};
const puddle={reflectionTexture:null};
const cinemaScene={...mockScene,meshes:list,imageProcessingConfiguration:{vignetteEnabled:false,vignetteWeight:1},
 getMaterialByName:n=>n==='storm-puddle-material'?puddle:null};
mode='high';
const cinema=S.installCinema({B:CB,scene:cinemaScene,camera:{target:{x:0,z:0}},quality:()=>mode});
assert.equal(cinema.snapshot().reflectionResolution,256);
assert.equal(cinema.snapshot().reflectedMeshes,3);
assert.equal(cinema.snapshot().bloom,true);
assert.equal(cinema.snapshot().reflectionEveryFrames,2);
assert.equal(mirrors[0].mirrorPlane.d,.18);
assert.equal(puddle.reflectionTexture,mirrors[0]);
for(let i=0;i<60;i++)cinema.update(.05);
assert.equal(mirrors.length,1);assert.equal(pipelines.length,1);
mode='low';cinema.update(.05);
assert.equal(puddle.reflectionTexture,null);assert(mirrors[0].disposed&&pipelines[0].disposed);
assert.equal(cinema.snapshot().bloom,false);assert.equal(cinema.snapshot().realTimeReflection,false);
mode='high';cinema.update(.05);assert.equal(mirrors.length,2);
cinema.dispose();assert.equal(observers.size,0);assert.equal(puddle.reflectionTexture,null);
assert.equal(cinemaScene.imageProcessingConfiguration.vignetteEnabled,false);
const phone=S.installCinema({B:CB,scene:cinemaScene,camera:{target:{x:0,z:0}},quality:()=>mode,mobile:true});
assert.equal(phone.snapshot().realTimeReflection,false);assert.equal(phone.snapshot().bloom,false);
assert.equal(mirrors.length,2);phone.dispose();
const failed=S.installCinema({B:{...CB,MirrorTexture:class{constructor(){throw Error('unsupported');}}},
 scene:cinemaScene,camera:{target:{x:0,z:0}},quality:()=>mode});
assert.equal(failed.snapshot().realTimeReflection,false);assert(failed.snapshot().reflectionError.includes('unsupported'));
assert.equal(failed.snapshot().bloom,true);failed.dispose();assert.equal(observers.size,0);
console.log('STORM_CINEMA_STAGE7_PASS');

/* Stage 8: adaptive FX hysteresis and manual priority. */
const qc=S.createQualityController(true);
assert.equal(qc.effective('auto'),'auto');
assert.equal(qc.sample(23),'auto');
assert.equal(qc.sample(24),'low');
assert.equal(qc.effective('auto'),'low');
assert.equal(qc.effective('high'),'auto','Mobile manual high preserves mobile effect cap');
assert.equal(qc.effective('low'),'low');
for(let i=0;i<3;i++)assert.equal(qc.sample(55),'low');
assert.equal(qc.sample(54),'auto');
qc.sample(20);qc.sample(20);qc.sample(53);qc.sample(40);
assert.equal(qc.snapshot().fast,0);
assert.equal(qc.sample(NaN),'low');
qc.reset();assert.equal(qc.effective('auto'),'auto');
const desktop=S.createQualityController(false);
desktop.sample(15);desktop.sample(15);
assert.equal(desktop.effective('high'),'high');
assert.equal(desktop.effective('auto'),'low');
assert.equal(S.weatherBudget(desktop.effective('auto'),false).rain,80);
assert.equal(S.fireBudget(desktop.effective('auto'),false).sparks,12);
assert.equal(S.puddleBudget(desktop.effective('auto'),false),10);
assert.equal(S.cinemaBudget(desktop.effective('auto'),false).bloom,false);
console.log('STORM_ADAPTIVE_STAGE8_PASS');

/* Player art QA: genuine local GLB geometry is fitted to old colliders. */
const assignments=S.modelAssignments(city);
assert.equal(assignments.length,2);
assert.equal(assignments[0].asset,'normandy-hay-barn');
assert.equal(assignments[1].asset,'normandy-timber-house');
const fitted=S.modelFit({w:4.75,d:6.75},{x:-4,y:2,z:-3},{x:4,y:7,z:3});
assert(fitted.scale*8<=4.75&&fitted.scale*6<=6.75);
assert.equal(fitted.y,-2);
const placeholders=[{name:'storm-city-part-barn-one--4',isVisible:true},
 {name:'storm-city-batch-barn-one--brick',isVisible:true},
 {name:'storm-city-batch-upper-one--brick',isVisible:true},
 {name:'storm-city-batch-barn-one-more--brick',isVisible:true}];
assert.equal(S.hideCityPlaceholder(placeholders,'barn-one'),2);
assert.equal(placeholders[0].isVisible,false);
assert.equal(placeholders[2].isVisible,true);
assert.equal(placeholders[3].isVisible,true);
console.log('STORM_AUTHORED_CITY_FIT_PASS');

/* Start-area visual acceptance: only existing blocked footprints, no navigation mutation. */
const startMap={bases:[{id:'south-base',team:'blue',x:150,z:25},{id:'north-base',team:'red',x:150,z:275}]};
const startObs=[{type:'base',x:150,z:25,hw:6.5,hd:4.5},
 {type:'barrack-south-base--1',x:130,z:27,hw:4.5,hd:2.75},
 {type:'barrack-south-base-1',x:170,z:27,hw:4.5,hd:2.75},
 {type:'base',x:150,z:275,hw:6.5,hd:4.5}];
const startPlans=S.startAreaModels(startMap,startObs);
assert.equal(startPlans.length,3);
assert.equal(startPlans[0].asset,'normandy-timber-house');
assert(startPlans[0].hide.includes('base-hq-south-base'));
assert(startPlans.slice(1).every(p=>p.asset==='normandy-hay-barn'));
assert.equal(startObs.length,4);
assert(startPlans.every(p=>p.z<50));
console.log('START_AREA_MODEL_ASSIGNMENTS_PASS');
