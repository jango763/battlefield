'use strict';
const assert = require('node:assert/strict');
const check = require('./syntax.cjs');
const tracked = new Set(['demo/game.js']);
const modules = new Set();
const page = text => check('demo/index.html',text,tracked,modules);
page('<script type="application/json">{}</script><script type=module src="./game.js?v=3"></script>');
check('demo/game.js','export const version = 1',tracked,modules);
assert.throws(() => page('<script src="dead.js"></script>'),/Missing local script/);
assert.throws(() => page('<script>fn(;</script>'),SyntaxError);
assert.throws(() => check('demo/test.cjs','const module = {};'),SyntaxError);
for (const code of [
  'B.SceneLoader.LoadAssetContainerAsync("", "models/", "m.glb", scene)',
  'window.addEventListner("resize", resize)',
  'document.querySelector("button").forEach(bind)',
  'if (model.isMesh) paint(model)',
]) assert.throws(() => check('demo/a.js',code),/line 1/);
check('demo/a.js', 'B.SceneLoader.LoadAssetContainerAsync("", name, scene); document.querySelectorAll("button").forEach(bind)');
check('demo/doc.js','// Avoid using mesh.isMesh in this renderer.');
