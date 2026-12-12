const assert=require('node:assert/strict');
const {create}=require('../navigation-core');
const n=create({obstacles:[{x:15,z:15,hw:5,hd:5},{x:28,z:15,hw:.05,hd:10}],size:50});
assert(!n.lineOfSight({x:5,z:15},{x:25,z:15}));
const u={x:5,z:15},goal={x:24,z:15};
for(let i=0;i<500;i++){n.follow(u,goal,9,.05);assert(n.free(u),'Actor penetrated obstacle');}
assert(Math.hypot(u.x-goal.x,u.z-goal.z)<.4,'A* must navigate around building');
n.slide(u,100,0);assert(u.x<27.54,'Swept collision must stop a high-speed move at thin wall');
assert(n.free(n.nearestFree({x:15,z:15})),'Blocked destination projected to reachable ground');
const concave=create({size:50,obstacles:[{x:20,z:15,hw:1,hd:8},{x:30,z:15,hw:1,hd:8},{x:25,z:23,hw:6,hd:1}]});
const bot={x:25,z:18};for(let i=0;i<1000;i++){concave.follow(bot,{x:25,z:30},9,.05);assert(concave.free(bot));}
assert(Math.hypot(bot.x-25,bot.z-30)<.4,'Escape U-shaped obstruction without oscillation');
const {create:army}=require('../first-game-army-core');const hero={id:'hero',x:5,z:15,alive:true};
const orders=army({hero,allies:[hero],enemies:[],farms:[{id:'f',x:40,z:40}],navigation:n});
orders.setMovement(1,0);for(let i=0;i<100;i++)orders.updateAllies(.1);
assert(hero.x<9.59&&n.free(hero),'Direct controls stop at wall');
orders.setDestination(24,15);for(let i=0;i<700;i++)orders.updateAllies(.05);
assert(Math.hypot(hero.x-24,hero.z-15)<.4,'Tap order navigates around wall');
console.log('NAVIGATION_PASS',n.stats);

/* Original-inspired acceleration and friendly spacing regressions. */
const unit=(id,x,z)=>({id,x,z,alive:true});
const farm={id:'target',x:200,z:200,owner:'blue'};
const hold={decide:()=>({goal:null,speed:0,stop:0}),snapshot:()=>({stance:'auto'})};
const h=unit('h2',20,20),r=unit('r2',100,100);
const motion=army({hero:h,allies:[h],enemies:[r],farms:[farm]});
const startX=r.x,startZ=r.z;
motion.updateEnemies(.05);
const first=Math.hypot(r.x-startX,r.z-startZ);
const x1=r.x,z1=r.z;motion.updateEnemies(.05);
const second=Math.hypot(r.x-x1,r.z-z1);
assert(first>0&&first<.5&&second>first&&second<=.5,'Bot accelerates without exceeding speed');
for(let i=0;i<40;i++)motion.updateEnemies(.05);
const x2=r.x,z2=r.z;motion.updateEnemies(.05);
assert(Math.hypot(r.x-x2,r.z-z2)>.49,'Bot reaches normal cruising speed');
const a=unit('a',100,100),b=unit('b',100,100);
const crowd=army({hero:h,allies:[h],enemies:[a,b],farms:[farm],tactical:hold});
for(let i=0;i<20;i++)crowd.updateEnemies(.05);
assert(Math.hypot(a.x-b.x,a.z-b.z)>=1.19,'Friendly bots separate even at exact overlap');
const h3=unit('h3',100,100),ally=unit('ally',100,100),crew=unit('crew',100,100);
const support={assignment:u=>u===crew?{seat:{x:100,z:100}}:null};
const team=army({hero:h3,allies:[h3,ally,crew],enemies:[],farms:[farm],support});
for(let i=0;i<20;i++)team.updateAllies(.05);
assert.equal(h3.x,100);assert.equal(h3.z,100);
assert.equal(crew.x,100);assert.equal(crew.z,100);
assert(Math.hypot(ally.x-100,ally.z-100)>=1.19,'Spacing never moves hero or assigned crew');
const wallNav=create({obstacles:[{x:102,z:100,hw:.4,hd:10}]});
const w1=unit('w1',101,100),w2=unit('w2',101,100);
const wallArmy=army({hero:h,allies:[h],enemies:[w1,w2],farms:[farm],navigation:wallNav,tactical:hold});
for(let i=0;i<80;i++){wallArmy.updateEnemies(.05);assert(wallNav.free(w1)&&wallNav.free(w2),'Separation must not cross walls');}
const one=unit('one',100,100),two=unit('two',100.1,100),dead=unit('dead',100,100);
dead.alive=false;
const deadArmy=army({hero:h,allies:[h],enemies:[one,two,dead],farms:[farm],tactical:hold});
for(let i=0;i<20;i++)deadArmy.updateEnemies(.05);
assert.equal(dead.x,100);assert.equal(dead.z,100);
assert(Math.hypot(one.x-two.x,one.z-two.z)>=1.19,'Living infantry ignores dead bodies');
console.log('BOT_MOVEMENT_SPACING_PASS');
