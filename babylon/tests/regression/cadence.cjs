'use strict';
const assert = require('node:assert/strict');
const { WEAPONS, createBattle } = require('../../combat-balance-core.js');

// A sustained burst must not lose the remainder of every frame to rounding.
// Derive the target from current weapon tuning, before the first reload.
for (const weapon of ['MP40','MG42']) {
  const { interval, magazineSize } = WEAPONS[weapon];
  for (const fps of [30, 60, 120]) {
    const battle = createBattle({
      funds:1000, random:() => .999, prices:{[weapon]:{weapon:100,magazine:10}},
    });
    const ally = battle.addUnit({id:'a',team:'A'});
    const enemy = battle.addUnit({id:'b',team:'B',x:20,hp:100000});
    assert.ok(battle.buyWeapon(ally, weapon, {atBase:true}).ok);
    const frames = Math.floor(fps * (magazineSize - 2) * interval);
    let count = 0;
    for (let frame=0; frame<frames; frame++) {
      if (battle.fire(ally,enemy).ok) count++;
      battle.tick(1/fps);
    }
    const expected = Math.ceil(frames / (fps * interval));
    assert.ok(expected > 1 && Math.abs(count - expected) <= 1,
      weapon + ' at ' + fps + ' fps: ' + count + ' shots, expected ' + expected + ' +/- 1');
  }
}
