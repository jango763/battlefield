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
