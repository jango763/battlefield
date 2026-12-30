'use strict';
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const check = require('./syntax.cjs');
const files = new Set(execFileSync('git',['ls-files','-z','--cached','--others','--exclude-standard'],
  {encoding:'utf8',maxBuffer:16*1024*1024}).split('\0').filter(Boolean));
assert.ok(files.has('babylon/index.html') && files.has('babylon/game.js'), 'Run from the repo root');
const pages = [...files].filter(f => /^babylon\/.*\.html$/.test(f));
const sources = [...files].filter(f => /^babylon\/.*\.[cm]?js$/.test(f));
const modules = new Set();
const failures = [];
// Read script types from the HTML before checking JS with the correct grammar.
for (const f of [...pages, ...sources]) {
  try {
    check(f,fs.readFileSync(f,'utf8'),files,modules);
  } catch (error) {
    failures.push(f + ': ' + error.message);
  }
}
console.log('Scanned',pages.length,'pages and',sources.length,'scripts');

// Complement the integration gate. Explicit entries make renamed/deleted checks fail
// and avoid accidentally executing browser, rendering or network jobs here.
const tests = [
  'babylon/tests/test-adaptive-quality.cjs',
  'babylon/tests/test-allied-loader.cjs',
  'babylon/tests/test-american-two-hand.cjs',
  'babylon/tests/test-british-army-stage1.cjs',
  'babylon/tests/test-british-army-stage10.cjs',
  'babylon/tests/test-british-army-stage2.cjs',
  'babylon/tests/test-british-army-stage3.cjs',
  'babylon/tests/test-british-army-stage4.cjs',
  'babylon/tests/test-british-army-stage5.cjs',
  'babylon/tests/test-british-army-stage6.cjs',
  'babylon/tests/test-british-army-stage7.cjs',
  'babylon/tests/test-british-army-stage8.cjs',
  'babylon/tests/test-british-army-stage9.cjs',
  'babylon/tests/test-british-mirror.cjs',
  'babylon/tests/test-central-unlock.cjs',
  'babylon/tests/test-character-integration.cjs',
  'babylon/tests/test-combat-presentation.cjs',
  'babylon/tests/test-continuous-reinforcements.cjs',
  'babylon/tests/test-field-orders.cjs',
  'babylon/tests/test-heading-smoothing.cjs',
  'babylon/tests/test-infantry-lighting.cjs',
  'babylon/tests/test-joystick-response.cjs',
  'babylon/tests/test-native-blend.cjs',
  'babylon/tests/test-squad-combat.cjs',
  'babylon/tests/test-stage3-us-hero-autoload.cjs',
  'babylon/tests/test-unit-motion-unifier.cjs',
  'babylon/tests/test-units-first-assets.cjs',
  'babylon/tests/test-us-hero-ara-stage2.cjs',
  'babylon/tests/test-us-hero-stage4-static.cjs',
  'babylon/tests/test-us-hero-stage8-combat.cjs',
  'babylon/tests/test-us-hero-stage9-bridge.cjs',
  'babylon/animstudio-preview/test-combat-cycle.cjs',
  'babylon/tests/regression/cadence.cjs',
  'babylon/tests/regression/terrain.cjs',
  'babylon/tests/regression/self-test.cjs',
];
for (const test of tests) {
  try {
    execFileSync(process.execPath,[test],{timeout:30000, stdio:'pipe'});
    console.log('PASS',test);
  } catch (error) {
    failures.push(test + ': ' + error.message + (error.stdout || '').toString().slice(-2000));
  }
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
}
