'use strict';
const assert = require('node:assert/strict');
const art = require('../../modern-art-v1.js');

// Stop at the public ground material assignment. Exercise the real procedural
// painter without the renderer, textures, or other objects in the scene.
const test = require('node:test');
const washes = [];
function canvasContext() {
  const stack = [];
  return {
    globalAlpha:1, beginPath(){}, ellipse(){}, fill(){}, rotate(){}, translate(){}, drawImage(){},
    save(){ stack.push(this.globalAlpha); },
    restore(){ this.globalAlpha = stack.pop(); },
    createLinearGradient(){ return {addColorStop(){}}; },
    createRadialGradient(){ return {radial:true,addColorStop(){}}; },
    fillRect(){
      if (this.fillStyle?.radial) {
        washes.push(this.globalAlpha);
      }
    },
  };
}
global.document = {createElement:() => ({getContext:canvasContext})};
const B = {
  PBRMaterial:class {}, StandardMaterial:class {backFaceCulling=true;}, Texture:class {},
  Color3:{FromHexString:hex=>hex, Black:()=>0},
  DynamicTexture:class {getContext(){return canvasContext();} update(){} updateSamplingMode(){}},
};
let material;
const done = Symbol('ground assigned');
const ground = {set material(value){material=value; throw done;}};
try {
  art.apply({scene:{},B,world:{nodes:[],ground},camera:{},sun:{},map:{farms:[]}});
} catch(error) {
  if (error !== done) throw error;
}
test('terrain gradient opacity is independent of previous brush', () => {
  assert.ok(washes.length > 0);
  assert.ok(washes.every(alpha => alpha === 1), 'Random brush opacity leaked into a terrain gradient');
});
test('ground remains two-sided after trench vertex edits', () => {
  assert.equal(material.backFaceCulling,false);
});
