'use strict';
const assert=require('node:assert/strict');
const S=require('../render-foundation-core.js');
assert.equal(S.cameraProfile().radius,19.5);
assert(S.cameraProfile(true).fov<S.cameraProfile(false).fov);
const faces=S.cubeFaces(32);
assert.equal(faces.length,6);
assert(faces.every(f=>f.length===4096));
assert(faces.every(f=>f.every((n,i)=>i%4!==3||n===255)));
assert(faces[2][0]>faces[3][0]);
class Color{constructor(r,g,b){Object.assign(this,{r,g,b});}static FromHexString(){return new Color(.5,.5,.5);}}
class Tex{constructor(){this.noMipmap=false;}updateSamplingMode(){}}
Tex.TRILINEAR_SAMPLINGMODE=3;Tex.CUBIC_MODE=3;Tex.WRAP_ADDRESSMODE=1;
class Cube{constructor(scene,faces,size){this.size=size;}}
const B={Color3:Color,Texture:Tex,RawCubeTexture:Cube,Constants:{TEXTUREFORMAT_RGBA:5,TEXTURETYPE_UNSIGNED_BYTE:0}};
const scene={imageProcessingConfiguration:{}},sun={},ambient={},tracked=[];
const ground={material:{diffuseTexture:{}}};
const F=S.create({B,scene,sun,ambient,world:{ground},infantry:{light:{},track:m=>tracked.push(...m)}});
assert.equal(F.snapshot().environment,'local-sky-ground-cube');
assert.equal(scene.environmentTexture.size,32);
assert.equal(ground.material.bumpTexture.uScale,24);
const texture={anisotropicFilteringLevel:1};
const skin={albedoColor:new Color(.4,.4,.4),albedoTexture:texture,emissiveColor:new Color(0,0,0),directIntensity:1,environmentIntensity:1,maxSimultaneousLights:4};
const model={material:skin,getTotalVertices:()=>1000,metadata:{squadSlot:0}};
const proto={material:{diffuseColor:new Color(.4,.4,.4),ambientColor:new Color(0,0,0)},getTotalVertices:()=>100,metadata:{squadSlot:1,britishOriginal:true}};
F.track([model,proto,{getTotalVertices:()=>100,isVisible:false}]);F.track([model]);
assert.equal(F.snapshot().modelMeshes,2);
assert.equal(F.snapshot().prototypeMeshes,1);
assert.equal(F.snapshot().texturedMaterials,1);
assert.equal(skin.albedoTexture,texture);
assert.equal(skin.emissiveTexture,texture);
assert.equal(texture.anisotropicFilteringLevel,4);
assert.equal(F.snapshot().materials,2);
assert.equal(sun.intensity,S.PROFILE.sun);
console.log('RENDER_FOUNDATION_PASS');
