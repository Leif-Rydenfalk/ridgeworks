import {floatLayout} from './harbor.mjs'
// One outgoing agreement per crew. Only the proposer owns the raft. The
// other crew's payment is held ashore until the boat reaches their beach.
export function openTrade(c,o){
 return !!o&&o!==c&&c.treaties.includes(o.id)&&o.treaties.includes(c.id)&&!c.gov.embargo[o.id]&&!o.gov.embargo[c.id]
}
const capacity=b=>8+floatLayout(b.rig).parts.length
function available(b,home){
 return b.type===1&&!b.bays?.some(side=>side.length)&&!b.driver&&!b.merchant&&Math.hypot(b.x-home.x,b.z-home.z)<=home.radius+16
}
export function homeRaft(c,home,needed=1){
 return c.hulls?.find(b=>available(b,home)&&capacity(b)>=needed)
}
function depart(c,o,islands,t){
 const d=c.exchange,home=islands[c.id],dest=islands[o.id],w=homeRaft(c,home,Math.max(d.send,d.take))
 if(!w)return 'Park an empty raft with '+Math.max(d.send,d.take)+' slots at home'
 if(c.stock[d.give]<d.send)return 'Waiting for exports'
 if(o.stock[d.want]<d.take)return 'Waiting for payment'
 const distance=Math.hypot(home.x-dest.x,home.z-dest.z)
 const port=(dest.radius+11)/distance
 const reach=(home.radius+11)/distance
 c.stock[d.give]-=d.send;o.stock[d.want]-=d.take
 Object.assign(w,{merchant:true,load:d.send,start:{x:home.x+(dest.x-home.x)*reach,z:home.z+(dest.z-home.z)*reach},
 end:{x:dest.x+(home.x-dest.x)*port,z:dest.z+(home.z-dest.z)*port},
 target:o.id,leg:0,vx:0,vz:0,best:0,stuck:0})
 Object.assign(d,{phase:'outbound',raft:w.id,since:t,wait:''})
}
function finish(c,status){
 const d=c.exchange
 d.phase=status;d.closed=true;d.wait=''
 c.gov.market=-1
}
function reverse(w){
 delete w.out;delete w.back
 w.leg=w.best=w.stuck=0
}
function cancel(c,o){
 const d=c.exchange
 if(d.phase==='outbound'){
 o.stock[d.want]+=d.take
 d.phase='recalled'
 reverse(c.hulls.find(w=>w.id===d.raft))
 }else if(d.phase==='returning')d.stop=true
 else if(d.phase!=='recalled')finish(c,d.done?'stopped':'cancelled')
}
// A drawing rides with the first cargo in each direction. Learning a
// design never launches a free hull or grants sailing technology.
function saved(c,rig){
 return Number.isInteger(rig)&&rig>=0&&rig<128&&c.raftPlans?.includes(rig)
}
function deliver(c,rig){
 if(rig===undefined)return
 c.raftPlans??=[]
 if(!c.raftPlans.includes(rig))c.raftPlans.push(rig)
}
export function offerTrade(c,o,m,islands,t,proposer){
 if(!openTrade(c,o))return 'An active treaty without embargo is required'
 if(m.plan!==undefined&&!saved(c,m.plan))return 'Choose a saved raft blueprint'
 if(c.exchange&&!c.exchange.closed)return 'Finish or withdraw the current offer first'
 if(![m.give,m.want].every(n=>Number.isInteger(n)&&n>=0&&n<5)||m.give===m.want||
 ![m.send,m.take].every(n=>Number.isInteger(n)&&n>=1&&n<=12)||![1,3,5].includes(m.trips))return 'Choose two different goods and 1–12 units'
 if(!homeRaft(c,islands[c.id],Math.max(m.send,m.take)))return 'Park a raft with enough slots for both legs at home'
 if(c.stock[m.give]<m.send)return 'Gather the first shipment before offering'
 if(o.woodCamp&&(m.want!==0||m.give===0||m.send*3<m.take*2))return 'Tide offers up to three wood per two ore'
 c.exchange={id:(c.exchange?.id||0)+1,from:c.id,to:o.id,proposer,give:m.give,want:m.want,send:m.send,take:m.take,trips:m.trips,done:0,phase:'offered',since:t}
 if(m.plan!==undefined)c.exchange.outPlan=m.plan
 if(o.woodCamp){
 if(o.campRaftBuilt&&saved(o,120))c.exchange.backPlan=120
 c.exchange.phase='waiting'
 c.exchange.wait=depart(c,o,islands,t)||''
 c.exchange.retry=t+6
 if(m.trips>1)c.gov.market=o.id
 }
}
export function tradeOrder(c,m,crews,islands,t,actor){
 const from=crews[m.n],d=from?.exchange
 if(m.action==='offer')return offerTrade(c,from,m,islands,t,actor)
 if(!d||d.closed||d.id!==m.id||![d.from,d.to].includes(c.id))return 'Offer no longer available'
 const o=crews[d.to]
 if(m.action==='stop'){cancel(from,o);return}
 if(m.action!=='accept'||c!==o||d.phase!=='offered'||!openTrade(from,o))return 'Only the receiving leader can accept a live offer'
 if(d.proposer&&d.proposer===actor)return 'A different leader must accept your offer'
 if(m.plan!==undefined&&!saved(c,m.plan))return 'Choose a saved return blueprint'
 const problem=depart(from,o,islands,t)
 if(problem)return problem
 if(m.plan!==undefined)d.backPlan=m.plan
 if(d.trips>1)from.gov.market=o.id
}
// Treaty and embargo changes apply before the next transfer. Once the
// partner has received the goods the exchange is final, even after recall.
export function advanceTrade(c,islands,t,crews){
 const d=c.exchange
 if(!d||d.closed)return
 const o=crews[d.to]
 if(!openTrade(c,o)){cancel(c,o);return}
 if(d.phase==='waiting'&&t>=(d.retry||0)){
 d.wait=depart(c,o,islands,t)||''
 d.retry=t+6
 }
}
export function arriveTrade(c,w,crews,t){
 const d=c.exchange,o=crews[d.to]
 if(d.phase==='outbound'){
 if(!d.done)deliver(o,d.outPlan)
 o.stock[d.give]+=w.load
 w.load=d.take;d.phase='returning';reverse(w);return
 }
 const paid=d.phase==='returning'
 c.stock[paid?d.want:d.give]+=w.load
 if(paid&&!d.done)deliver(c,d.backPlan)
 if(paid)d.done++
 d.last=Math.round(t-d.since)
 for(const k of ['merchant','load','start','end','target','out','back','leg','sailingTime','best','stuck','speed','dockTime','vx','vz','helmRate','yawRate'])delete w[k]
 delete d.raft
 if(!paid||d.stop||d.done>=d.trips)finish(c,!paid?'cancelled':d.done===d.trips?'complete':'stopped')
 else{d.phase='waiting';d.retry=t+6}
}
export function tradeView(c,crews,islands){
 const deals=[]
 for(const owner of crews){
 const d=owner.exchange
 if(!d||d.from!==c.id&&d.to!==c.id)continue
 const w=d.raft&&owner.hulls.find(b=>b.id===d.raft)
 const q=w&&(d.phase==='outbound'?w.end:w.start)
 const {proposer,...visible}=d
 deals.push({...visible,meters:q?Math.round(Math.hypot(q.x-w.x,q.z-w.z)):undefined})
 }
 const slots=(c.hulls||[]).reduce((n,b)=>available(b,islands[c.id])?Math.max(n,capacity(b)):n,0)
 const camp=crews.find(o=>o.woodCamp)
 return {deals,ready:!!slots,slots,blocked:c.treaties.filter(i=>!openTrade(c,crews[i])),woodCamp:camp?.id,campReady:!!camp?.campRaftBuilt&&!!saved(camp,120)}
}
