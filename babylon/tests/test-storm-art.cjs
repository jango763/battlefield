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
