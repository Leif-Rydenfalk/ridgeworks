import {list,equip,prepare,use,moveKit,runPlant,govern} from '../rules/index.mjs'
import assert from 'node:assert/strict'
function context(){
 let p={id:3,x:1,z:2,mode:1,hp:60,hunger:84,face:0,keys:'',vx:0,vz:0}
 equip(p);p.water=1;p.rations=4;p.energy=45;p.partner=1
 let c={id:0,policy:1,leader:3,trust:35,jobs:[1,1,1,1],food:30,built:[{k:0,x:2,z:2},{k:1,x:3,z:2},{k:3,x:4,z:2}],stock:[90,90,90,90,90],offers:[1],treaties:[1],known:[1,2,3],robots:1}
 prepare(c);Object.assign(c.mill,{scrap:1,boards:5,planks:7,fuel:4,compost:1,steel:6,capacity:40,power:10})
 let other=structuredClone(c);other.id=1;other.known=[];other.tech=0;other.treaties=[0]
 let a={id:0,x:0,z:0,tier:0,ore:30,radius:20,owner:0,empty:{}}
 return {p,c,a,t:50,height:3,crews:[c,other],islands:[a,{id:1,x:60,z:-80,tier:1,ore:15}],dist:(x,y)=>Math.hypot(x.x-y.x,x.z-y.z),
 monsters:[{x:2,z:3,hp:15},{x:2,z:2,hp:0}],group:[p,{id:5,x:1,z:1,hunger:80,hp:82,energy:30}],shots:[]}
}
let passed=[]
for(let f of list){
 let q=context(),{c,p,a}=q,id=f.id
 if(f.page==='Structures'){p.mode=0;p.x=10}
 if(f.page==='Marine power'){p.x=22;q.height=-1}
 if(f.page==='Chip factory'){p.x=10;p.mode=0;c.parts.CPU=2}
 if(id==='return')p.bed={x:3}
 if(['resign','recall'].includes(id))c.gov.deputy=5
 if(id==='relief')c.gov.vault[2]=6
 if(id==='ballot')c.gov.ballot={end:100,votes:{}}
 if(id==='cession')a.tier=1
 if(id==='alliance')c.gov.rep[1]=24
 if(id==='salvager')q.height=-5
 if(id==='autopilot')p.pin={x:30,z:1}
 if(id==='dash')p.mode=0
 if(id==='turbo')p.mode=2
 if(['glide','parachute'].includes(id)){p.mode=3;p.y=20}
 if(['pause','salvage'].includes(id))c.built.push({k:9,x:1,z:2})
 if(id==='partner')p.partner=-1
 if(id==='market')c.hulls=[{type:1,id:1,x:0,z:24}]
 let before=JSON.stringify(q)
 assert.equal(use(id,q),'',id)
 delete q.locals
 assert.notEqual(JSON.stringify(q),before,id+' made no change')
 if(f.page==='Structures'){let b=c.built.at(-1);assert.ok(b.k>=8);runPlant(c,q);assert.ok(Number.isFinite(c.mill.power));assert.ok(c.stock.every(x=>x>=0))}
 if(id==='volley')assert.equal(q.shots.length,5)
 if(id==='pierce'||id==='decimate')assert.equal(q.shots[0].power,67)
 if(id==='rest'){moveKit(p,true,56,.05);assert.equal(p.hp,95)}
 if(id==='anchor')assert.equal(moveKit(p,false,55,.05).speed,0)
 if(id==='sail')assert.equal(moveKit(p,false,55,.05).wind,5)
 if(id==='fins'){p.mode=0;assert.equal(moveKit(p,false,55,.05).speed,9)}
 if(id==='ballot'){govern(c,101,q.crews);assert.equal(c.policy,0)}
 if(id==='market'){govern(c,51,q.crews);assert.equal(c.exchange.phase,'offered');assert.equal(c.exchange.trips,5);assert.deepEqual(c.stock,[90,90,90,90,90])}
 if(id==='alliance')assert.equal(c.gov.federation,1)
 if(id==='resign')assert.equal(c.leader,5)
 if(id==='gift')assert.deepEqual(q.crews[1].known,[1])
 if(id==='lash')assert.ok(q.monsters[0].hp<=0)
 if(id==='snack')assert.equal(p.hunger,0)
 if(id==='cure'||id==='brew')assert.equal(p.hp,100)
 if(id==='scrap')assert.equal(c.mill.scrap,4)
 if(id==='reinforce')assert.equal(p.shielding,30)
 if(id==='pause')assert.equal(c.built.at(-1).off,true)
 passed.push(id)
}
assert.equal(passed.length,109)
console.log('PASS',passed.length,passed.join(' '))

