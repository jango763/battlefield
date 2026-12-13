/* Battlefield Babylon — first Three.js game's MOVEMENT and ARMY BEHAVIOUR.
 * One freely walking hero, up to 6 magnetic guards (turtle -> battle arc),
 * independently roaming blue/red infantry taking and defending farm points.
 * Everything here is pure gameplay math. It never alters GLB rig, animation
 * groups, visual scale, weapon metadata or approved character models.
 */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.BattlefieldFirstGameArmy=api;
})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 const SIZE=300, HERO_SPEED=9, INFANTRY_SPEED=10, MAGNET_SPEED=16;
 const MAX_GUARDS=6, ENEMY_ALERT=55, FOLLOW_RECRUIT=14, FOLLOW_DROP=32;
 const BOT_ACCEL=6, BOT_BRAKE=10, BOT_SPACING=1.2, BOT_SEPARATION_RATE=3;
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 function create({hero,allies,enemies,farms,centralOpen=()=>false,onArrive=()=>{},navigation=null,support=null,tactical=null}={}){
  if(!hero||!Array.isArray(allies)||allies[0]!==hero||
     !Array.isArray(enemies)||!Array.isArray(farms)||!farms.length)
   throw Error('Invalid first Battlefield hero/army inputs');
  let direct={x:0,z:0},destination=null,heading={x:0,z:1};
  let threat=null,mode='turtle',arrivalCount=0;
  const FORMATION_HOLD=1.9, FORMATION_TURN=5, FORMATION_BLEND=3.5;
  let formationHold=0,formationAngle=0,formationBlend=0,lastThreatAngle=0;
  const guardSlots=new Map(),guardOrder=[1,0,2,4,3,5];
  const goalCache=new Map();
  const botSpeed=new WeakMap(),requested=new Set();
  const groupRoles=new Map();
  const GROUP_RADIUS=10, REAR_GAP=4;
  const WOUND_ENTER=.35, WOUND_EXIT=.70, RECOVERY_RATE=.03, RECOVERY_CLEARANCE=35;
  const recovering=new Map();
  let ticks=0;
  const toUnit=(side)=>side==='blue'?allies.slice(1):enemies;
  const teamOf=(u)=>u===hero||allies.includes(u)?'blue':'red';
  const opposite=(side)=>side==='blue'?enemies:allies;
  function setMovement(x,z){
   if(!Number.isFinite(x)||!Number.isFinite(z))return {ok:false};
   const len=Math.hypot(x,z);
   if(len<.08){direct={x:0,z:0};return {ok:true};}
   direct={x:x/Math.max(1,len),z:z/Math.max(1,len)};
   destination=null; // Real thumbstick always wins over a stale tap waypoint.
   return {ok:true};
  }
  function clearMovement(){direct={x:0,z:0}}
  function setDestination(x,z){
   if(!Number.isFinite(x)||!Number.isFinite(z))return {ok:false};
   destination=navigation?navigation.nearestFree({x,z}):{x:clamp(x,0,SIZE),z:clamp(z,0,SIZE)};
   if(!destination)return {ok:false,reason:'blocked-destination'};
   direct={x:0,z:0};
   const dx=destination.x-hero.x,dz=destination.z-hero.z;
   if(Math.hypot(dx,dz)>.05)heading={x:dx/Math.hypot(dx,dz),z:dz/Math.hypot(dx,dz)};
   return {ok:true,destination:{...destination}};
  }
  function clearDestination(){destination=null}
  function advance(u,point,speed,dt,stop=.3){
   speed*=u.suppressed>0?.6:1;
   const d0=dist(u,point);
   if(u!==hero&&!support?.assignment(u)){
    requested.add(u);
    // Preserve the navigation route; smooth speed, not collision geometry.
    const previous=botSpeed.get(u)||0;
    const target=Math.min(speed,Math.max(0,d0-stop)*6);
    speed=previous+(target-previous)*(1-Math.exp(-dt*(target>previous?BOT_ACCEL:BOT_BRAKE)));
    botSpeed.set(u,speed);
    if(d0<=stop||speed<.001){botSpeed.delete(u);return false;}
   }
   if(navigation)return navigation.follow(u,point,speed,dt,stop);
   const dx=point.x-u.x,dz=point.z-u.z,d=Math.hypot(dx,dz);
   if(d<=stop)return false;
   const amount=Math.min(speed*dt,d-stop);
   if(amount<=1e-5)return false;
   u.x=clamp(u.x+dx/d*amount,1,SIZE-1);
   u.z=clamp(u.z+dz/d*amount,1,SIZE-1);
   return true;
  }
  // Pairwise friendly spacing, like the first game. Never displace the player
  // or assigned weapon crews, and use swept navigation for every correction.
  function separate(team,dt,moved){
   const living=team.filter(u=>u.alive);
   const fixed=new Set(living.filter(u=>u===hero||support?.assignment(u)));
   const corrections=new Map();
   function add(u,x,z){
    if(fixed.has(u))return;
    const p=corrections.get(u)||{x:0,z:0};
    p.x+=x;p.z+=z;corrections.set(u,p);
   }
   for(let i=0;i<living.length;i++)for(let j=i+1;j<living.length;j++){
    const a=living[i],b=living[j];
    if(fixed.has(a)&&fixed.has(b))continue;
    let dx=a.x-b.x,dz=a.z-b.z;
    const d=Math.hypot(dx,dz);
    if(d>=BOT_SPACING)continue;
    // Deterministic direction for exact overlap (e.g. simultaneous spawn).
    if(d<1e-6){dx=1;dz=0;}else{dx/=d;dz/=d;}
    const amount=Math.min(BOT_SPACING-d,BOT_SEPARATION_RATE*dt);
    const wa=fixed.has(b)?1:.5,wb=fixed.has(a)?1:.5;
    add(a,dx*amount*wa,dz*amount*wa);
    add(b,-dx*amount*wb,-dz*amount*wb);
   }
   for(const [u,p] of corrections){
    const len=Math.hypot(p.x,p.z);
    if(len<.001)continue;
    const scale=Math.min(1,BOT_SEPARATION_RATE*dt/len);
    const x=u.x,z=u.z;
    if(navigation)navigation.slide(u,p.x*scale,p.z*scale);
    else {u.x=clamp(x+p.x*scale,1,SIZE-1);u.z=clamp(z+p.z*scale,1,SIZE-1);}
    if(Math.hypot(u.x-x,u.z-z)>.001)moved.add(u);
   }
  }
  function finishMovement(team,dt,moved){
   for(const u of team){
    if(!u.alive||!requested.has(u)||support?.assignment(u))botSpeed.delete(u);
    requested.delete(u);
   }
   separate(team,dt,moved);
  }
  function soldierThreat(u,other,range=ENEMY_ALERT){
   let near=null,d=range;
   for(const v of other){
    if(!v.alive||(navigation&&!navigation.lineOfSight(u,v)))continue;
    const rd=dist(u,v);
    if(rd<d){near=v;d=rd}
   }
   return near;
  }
  // Match the original game's low-health hysteresis. Only autonomous
  // infantry and escorts participate; player and assigned crews are exempt.
  function updateRecovery(side,dt){
   for(const u of toUnit(side)){
    if(!u.alive||support?.assignment(u)||!Number.isFinite(u.hp)||
      !Number.isFinite(u.maxHp)||u.maxHp<=0||u.hp<=0){
     recovering.delete(u);continue;
    }
    let entry=recovering.get(u);
    if(u.hp>=u.maxHp*WOUND_EXIT){
     if(entry){recovering.delete(u);botSpeed.delete(u);}
     continue;
    }
    if(!entry&&u.hp<u.maxHp*WOUND_ENTER){
     const home=u.spawn&&Number.isFinite(u.spawn.x)&&Number.isFinite(u.spawn.z)?
      {x:u.spawn.x,z:u.spawn.z}:{x:u.x,z:side==='blue'?25:275};
     const fallback={x:clamp(home.x,1,SIZE-1),z:clamp(home.z,1,SIZE-1)};
     const goal=navigation?navigation.nearestFree(fallback):fallback;
     entry={goal};recovering.set(u,entry);
     guardSlots.delete(u);groupRoles.delete(u);goalCache.delete(u);
     botSpeed.delete(u);tactical?.release?.(u);
    }
    if(!entry)continue;
    // Regenerate only outside nearby visible contact and suppression.
    // Use fractional max HP so the timing is independent of faction HP.
    if(!(u.suppressed>0)&&!soldierThreat(u,opposite(side),RECOVERY_CLEARANCE)){
     u.hp=Math.min(u.maxHp*WOUND_EXIT,u.hp+u.maxHp*RECOVERY_RATE*dt);
     if(u.hp>=u.maxHp*WOUND_EXIT-1e-8){
      u.hp=u.maxHp*WOUND_EXIT;recovering.delete(u);botSpeed.delete(u);
     }
    }
   }
  }
  function moveRecovering(u,dt,moved){
   const state=recovering.get(u);
   if(!state)return false;
   u.tacticalState='recover';
   if(state.goal&&advance(u,state.goal,INFANTRY_SPEED*.65,dt,1))moved.add(u);
   return true;
  }
  function reconcileGuards(){
   for(const [u] of guardSlots){
    if(support?.assignment(u)||recovering.has(u)||!u.alive||!allies.includes(u)||!hero.alive||dist(u,hero)>FOLLOW_DROP)
     guardSlots.delete(u);
   }
   if(!hero.alive)return;
   // Magnet recruitment replicates the first Three.js game: ONLY nearby
   // uncommitted allies join the six-person escort. Others remain autonomous.
   const available=allies.slice(1).filter(u=>u.alive&&!support?.assignment(u)&&!recovering.has(u)&&!guardSlots.has(u)&&
    dist(u,hero)<FOLLOW_RECRUIT).sort((a,b)=>dist(a,hero)-dist(b,hero));
   for(const u of available){
    if(guardSlots.size>=MAX_GUARDS)break;
    const occupied=new Set(guardSlots.values());
    const slot=guardOrder.find(i=>!occupied.has(i));
    if(slot===undefined)break;
    guardSlots.set(u,slot);
   }
  }
  function updateHero(dt,moved){
   if(!hero.alive){navigation?.resetManual?.(hero);return;}
   const length=Math.hypot(direct.x,direct.z);
   if(length<=.08)navigation?.resetManual?.(hero);
   if(length>.08){
    // Direct analog motion like the ORIGINAL WASD/joystick, not a chain of
    // short-click destinations that makes the character hesitate.
    const oldX=hero.x,oldZ=hero.z;
    if(navigation)(navigation.manualSlide||navigation.slide)(hero,direct.x*HERO_SPEED*dt,direct.z*HERO_SPEED*dt);
    else {hero.x=clamp(hero.x+direct.x*HERO_SPEED*dt,1,SIZE-1);
    hero.z=clamp(hero.z+direct.z*HERO_SPEED*dt,1,SIZE-1);}
    const movedX=hero.x-oldX,movedZ=hero.z-oldZ,actual=Math.hypot(movedX,movedZ);
    if(actual>.001){moved.add(hero);heading={x:movedX/actual,z:movedZ/actual};}
    else heading={x:direct.x/length,z:direct.z/length};
   }else if(destination){
    const dx=destination.x-hero.x,dz=destination.z-hero.z,d=Math.hypot(dx,dz);
    if(d<.35){destination=null;arrivalCount++;onArrive();}
    else {
     heading={x:dx/d,z:dz/d};
     if(advance(hero,destination,HERO_SPEED,dt,.1))moved.add(hero);
    }
   }
  }
  function escortTarget(slot){
   const fx=Math.sin(formationAngle),fz=Math.cos(formationAngle);
   const row=Math.floor(slot/3),lane=slot%3-1;
   const angle=(slot/5-.5)*Math.PI*.82;
   const forward=3.6+row*2.9+(5.25*Math.cos(angle)-(3.6+row*2.9))*formationBlend;
   const lateral=lane*2.45+(5.25*Math.sin(angle)-lane*2.45)*formationBlend;
   return {x:hero.x+fx*forward-fz*lateral,
    z:hero.z+fz*forward+fx*lateral};
  }
  function updateFormation(dt){
   const homeAngle=Math.atan2(heading.x,heading.z);
   threat=null;
   if(!hero.alive||guardSlots.size===0){
    formationHold=0;formationBlend=0;formationAngle=homeAngle;mode='turtle';return;
   }
   // Retain a brief contact memory so momentary occlusion does not
   // switch the entire formation back and forth every frame.
   let best=Infinity;
   function consider(u,range){
    const candidate=soldierThreat(u,enemies,range);
    if(!candidate)return;
    const d=dist(u,candidate);
    if(d<best){best=d;threat=candidate;}
   }
   consider(hero,27);
   for(const [u] of guardSlots)consider(u,21);
   if(threat){
    formationHold=FORMATION_HOLD;
    const dx=threat.x-hero.x,dz=threat.z-hero.z;
    if(Math.hypot(dx,dz)>.01)lastThreatAngle=Math.atan2(dx,dz);
   }else formationHold=Math.max(0,formationHold-dt);
   if(formationHold<1e-8)formationHold=0;
   mode=formationHold>0?'semicircle':'turtle';
   const desired=mode==='semicircle'?lastThreatAngle:homeAngle;
   const delta=Math.atan2(Math.sin(desired-formationAngle),Math.cos(desired-formationAngle));
   formationAngle+=clamp(delta,-FORMATION_TURN*dt,FORMATION_TURN*dt);
   formationAngle=Math.atan2(Math.sin(formationAngle),Math.cos(formationAngle));
   const target=mode==='semicircle'?1:0;
   formationBlend+=clamp(target-formationBlend,-FORMATION_BLEND*dt,FORMATION_BLEND*dt);
   formationBlend=clamp(formationBlend,0,1);
  }
  function availableFarms(side){
   const open=centralOpen();
   return farms.filter(f=>(f.id!=='center'||open)&&f.owner!==side);
  }
  function objective(u,side){
   const candidates=availableFarms(side);
   // A direct ATTACK order overrides garrison assignments, but does not
   // interfere with the hero's six-slot magnetic escort.
   const forcedAttack=side==='blue'&&tactical?.snapshot().stance==='attack';
   if(forcedAttack&&candidates.length)
    return candidates.slice().sort((a,b)=>dist(u,a)-dist(u,b))[0];
   // Previously the army always returned an uncaptured farm, so the
   // tactical AI's "defend owned farm" branch was unreachable until the
   // whole map had been captured. Reserve one autonomous defender for each
   // held farm when at least three independent soldiers are available.
   const owned=farms.filter(f=>f.owner===side&&(f.id!=='center'||centralOpen()));
   if(owned.length&&candidates.length&&!forcedAttack){
    const independent=toUnit(side).filter(v=>v.alive&&!support?.assignment(v)&&
     !recovering.has(v)&&!guardSlots.has(v));
    const defenderCount=Math.min(owned.length,Math.floor(independent.length/3));
    const rank=independent.indexOf(u);
    if(rank>=0&&rank<defenderCount)return owned[rank];
   }
   if(!candidates.length){
    const defended=farms.filter(f=>f.owner===side);
    return defended.length?defended[Math.abs(hash(u.id))%defended.length]:null;
   }
   // Reserve stable lane goals for autonomous units; different IDs fan out
   // across farms instead of all 8+ soldiers piling onto the nearest one.
   const index=Math.abs(hash(u.id))%candidates.length;
   const preferred=candidates[index];
   const nearest=candidates.slice().sort((a,b)=>dist(u,a)-dist(u,b))[0];
   if(!nearest)return preferred;
   return dist(u,nearest)+25<dist(u,preferred)?nearest:preferred;
  }
  function hash(str){
   let h=2166136261;
   for(const c of String(str??''))h=Math.imul(h^c.charCodeAt(0),16777619)|0;
   return h;
  }
  // Local group roles apply during contact only; individual cover and orders win.
  function assignGroupRoles(side){
   const team=toUnit(side);
   for(const u of team)groupRoles.delete(u);
   if(!tactical||(side==='blue'&&tactical.snapshot().stance!=='auto'))return;
   const available=team.filter(u=>u.alive&&!recovering.has(u)&&!guardSlots.has(u)&&!support?.assignment(u)&&
    !(u.suppressed>0)&&objective(u,side)?.owner!==side);
   const contacts=new Map();
   for(const u of available){
    const enemy=soldierThreat(u,opposite(side));
    if(enemy)contacts.set(u,enemy);
   }
   const remaining=new Set(contacts.keys());
   for(const seed of contacts.keys()){
    if(!remaining.has(seed))continue;
    const enemy=contacts.get(seed);
    const group=[...remaining].filter(u=>contacts.get(u)===enemy&&dist(seed,u)<=GROUP_RADIUS);
    if(group.length<3)continue;
    for(const u of group)remaining.delete(u);
    const cx=group.reduce((v,u)=>v+u.x,0)/group.length;
    const cz=group.reduce((v,u)=>v+u.z,0)/group.length;
    const dx=enemy.x-cx,dz=enemy.z-cz,len=Math.hypot(dx,dz);
    if(len<.01)continue;
    const fx=dx/len,fz=dz/len;
    const projection=u=>(u.x-cx)*fx+(u.z-cz)*fz;
    group.sort((a,b)=>projection(b)-projection(a)||String(a.id).localeCompare(String(b.id)));
    const fronts=group.slice(0,Math.ceil(group.length/2));
    const frontLine=fronts.reduce((v,u)=>v+projection(u),0)/fronts.length;
    for(const u of group){
     const isFront=fronts.includes(u);
     const offset=frontLine-REAR_GAP-projection(u);
     groupRoles.set(u,{role:isFront?'front':'rear',enemy,
      goal:isFront?null:{x:u.x+fx*offset,z:u.z+fz*offset}});
    }
   }
  }
  function moveAutonomous(u,side,dt,moved){
   if(!u.alive)return;
   const job=support?.assignment(u);
   if(job){if(advance(u,job.seat,INFANTRY_SPEED,dt,.25))moved.add(u);return;}
   if(moveRecovering(u,dt,moved))return;
   const enemy=soldierThreat(u,opposite(side));
   if(tactical){
    const farm=objective(u,side);if(farm)goalCache.set(u,farm.id);
    const plan=tactical.decide(u,{side,enemy,farm,dt});
    const group=groupRoles.get(u);
    if(group?.role==='rear'&&group.enemy===enemy&&enemy?.alive&&
      (plan.state==='attack'||plan.state==='engage')&&farm?.owner!==side){
     const goal=group.goal;
     if(!navigation||navigation.free(goal)){
      if(dist(u,goal)>1.2&&advance(u,goal,INFANTRY_SPEED*.7,dt,1.2))moved.add(u);
      return;
     }
    }
    if(plan.goal&&advance(u,plan.goal,INFANTRY_SPEED*plan.speed,dt,plan.stop))moved.add(u);
    return;
   }
   if(enemy){
    const d=dist(u,enemy);
    // Stop and engage while within effective rifle range, preserving
    // firing stance and the original ammunition/reloading simulation.
    if(d>37&&advance(u,enemy,INFANTRY_SPEED,dt,36.5))moved.add(u);
    return;
   }
   const farm=objective(u,side);
   if(farm){
    goalCache.set(u,farm.id);
    if(advance(u,farm,INFANTRY_SPEED,dt,4.1))moved.add(u);
   }
  }
  function updateAllies(dt){
   if(!Number.isFinite(dt)||dt<0||dt>.2)throw Error('Invalid first-game army delta');
   const moved=new Set();
   updateRecovery('blue',dt);
   reconcileGuards();
   updateHero(dt,moved);
   assignGroupRoles('blue');
   updateFormation(dt);
   for(const u of allies.slice(1)){
    if(!u.alive)continue;
    if(guardSlots.has(u) && hero.alive){
     const target=escortTarget(guardSlots.get(u));
     const speed=dist(u,hero)>16?MAGNET_SPEED:INFANTRY_SPEED*1.2;
     if(advance(u,target,speed,dt,.6))moved.add(u);
    }else moveAutonomous(u,'blue',dt,moved);
   }
   finishMovement(allies,dt,moved);
   ticks++;
   return moved;
  }
  function updateEnemies(dt){
   if(!Number.isFinite(dt)||dt<0||dt>.2)throw Error('Invalid enemy army delta');
   const moved=new Set();
   updateRecovery('red',dt);
   assignGroupRoles('red');
   for(const u of enemies)moveAutonomous(u,'red',dt,moved);
   finishMovement(enemies,dt,moved);
   return moved;
  }
  function snapshot(){
   const goals={};
   for(const [u,id] of goalCache)if(u.alive)goals[u.id]=id;
   return {mode,focus:threat?.alive?threat.id:null,
    formation:{hold:formationHold,angle:formationAngle,blend:formationBlend},
    heading:{...heading},destination:destination?{...destination}:null,
    direct:{...direct},arrivalCount,aliveGuards:[...guardSlots.keys()].filter(u=>u.alive).length,
    guards:[...guardSlots].filter(([u])=>u.alive).map(([u,slot])=>({id:u.id,slot})),
    autonomousBlue:allies.slice(1).filter(u=>u.alive&&!guardSlots.has(u)).length,
    autonomousRed:enemies.filter(u=>u.alive).length,
    goals,recovering:[...recovering.keys()].filter(u=>u.alive).map(u=>u.id),groupRoles:Object.fromEntries([...groupRoles].filter(([u])=>u.alive&&!guardSlots.has(u)&&!support?.assignment(u)).map(([u,g])=>[u.id,g.role])),ticks};
  }
  return Object.freeze({setMovement,clearMovement,setDestination,
   clearDestination,updateAllies,updateEnemies,snapshot});
 }
 return Object.freeze({create,SIZE,HERO_SPEED,INFANTRY_SPEED,MAGNET_SPEED,MAX_GUARDS});
});