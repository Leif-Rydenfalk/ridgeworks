import {chipTools,prepareChips} from './chips.mjs'
import {fieldcraft,moveKit} from './fieldcraft.mjs'
import {production,runPlant} from './production.mjs'
import {council,govern} from './council.mjs'
import {frontier} from './frontier.mjs'
export {moveKit,runPlant,govern}
const actions=new Map()
function register(id,page,title,tip,cost,fn){
 if(actions.has(id))throw Error('Duplicate action '+id)
 actions.set(id,{id,page,title,tip,cost,fn})
}
for(let install of [fieldcraft,production,council,frontier,chipTools])install(register)
export const list=[...actions.values()].map(({fn,...x})=>x)
export function equip(p){
 p.kit={};p.energy=100;p.water=0;p.rations=0;p.shielding=0;p.heading=null;p.chute=false;p.rest=0;p.pin=null;p.partner=-1;p.goal=-1
}
export function prepare(c){
 c.mill??={fuel:0,steel:0,boards:0,planks:0,scrap:0,compost:0,priority:0,used:0,capacity:0,power:0,generation:0,foodCap:500}
 c.gov??={vault:[0,0,0,0,0],deputy:0,market:-1,rep:{},embargo:{},federation:-1,nextTrade:0,peace:0,strike:0}
 prepareChips(c)
 c.harvests??=[];c.sites??=[];c.hands??=[];c.routes??=[];c.completed??=0;c.mill.coal??=0
 c.gov.deputy=0;c.gov.ballot=null
}
export function use(id,ctx){
 const action=actions.get(id)
 if(!action)return 'Unknown action'
 const {p,c,t,dist}=ctx
 if(action.cost.some((n,i)=>(i===5?c.food:c.stock[i])<n))return 'Insufficient resources'
 ctx.locals=ctx.group.filter(q=>!q.space&&dist(p,q)<10)
 ctx.close=k=>c.built.find(b=>b.k===k&&dist(b,p)<6)
 const failed=action.fn(ctx)
 if(failed)return failed
 action.cost.forEach((n,i)=>{if(i===5)c.food-=n;else c.stock[i]-=n})
 return ''
}
export function privateState(p,height){
 return {throttle:Math.round((p.throttle||0)*100),climb:Math.round(p.vy),course:p.course?.legs.slice(p.course.leg,p.course.leg+24),kit:p.kit,energy:Math.round(p.energy),water:p.water,rations:p.rations,partner:p.partner,shield:p.shielding,pin:p.pin,
 depth:Math.max(0,-Math.round(height)),speed:Math.round(Math.hypot(p.vx,p.vz)),goal:p.goal}
}

