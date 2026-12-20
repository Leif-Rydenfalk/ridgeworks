import {order} from './maritime.mjs'
// One stage per production turn per station. Game batches deliberately compress factory operations.
export const stages=[
 ['Quartz furnace','quartz',2,'silicon',1,2,'Heat quartz with carbon to separate silicon from oxygen.','coal'],
 ['Purifier','silicon',1,'pure silicon',1,2,'Remove impurities that would interfere with tiny electronic switches.'],
 ['Crystal grower','pure silicon',1,'ingot',1,2,'Grow one ordered crystal of silicon.'],
 ['Wafer saw','ingot',1,'wafer',3,1,'Slice and polish thin discs from the crystal.'],
 ['Chip fab','wafer',1,'die',4,4,'Print patterns, etch layers, add switches and copper connections, then cut the wafer into dies.','copper'],
 ['Test and package','die',2,'CPU',2,2,'Test the dies and fit protective packages with electrical contacts. This line uses a CPU design.']
]
// The same costs drive host debits and the optional tribe project board.
export const steelCost=[0,0,0,0,2,4]
export function projectPlan(world,c,target=c.project||world.tech.findIndex((_,i)=>i&&!c.known.includes(i))){
 const steps=[],seen=new Set(c.known),paid=new Set(c.sites.map(s=>s.tech))
 function visit(i){
 if(!(i>0)||seen.has(i))return
 seen.add(i)
 for(const parent of world.prereq[i-1])visit(parent)
 steps.push(i)
 }
 visit(target)
 const totals=c.stock.map(()=>0)
 let steel=0
 for(const i of steps)if(!paid.has(i)){
 world.recipes[i-1].forEach((n,k)=>totals[k]+=n)
 steel+=steelCost[i]
 }
 const smelt=Math.max(0,steel-c.mill.steel)
 totals[1]+=smelt
 totals.push(smelt)
 const have=[...c.stock,c.mill.coal+c.mill.fuel]
 const missing=totals.map((n,k)=>Math.max(0,n-have[k]))
 const next=steps[0],waiting=paid.has(next)&&!!next
 const immediate=totals.map(()=>0)
 if(next&&!waiting){
 const forge=Math.max(0,steelCost[next]-c.mill.steel)
 world.recipes[next-1].forEach((v,k)=>immediate[k]=v)
 immediate[1]+=forge;immediate[5]=forge
 }
 const resource=immediate.findIndex((n,k)=>n>have[k])
 return {target,next,steps,waiting,totals,have,missing,steel,smelt,immediate,resource,short:resource<0?0:immediate[resource]-have[resource]}
}
// Work backwards through whole batches. One ingot yields three wafers,
// so downstream stock can remove several upstream batches at once.
export const cpuTargets=[2,6,12,24,48]
export function chipPlan(c,target=c.chips?.target||0){
 const batches=[],immediate=[0,0,0,0,0,0,0]
 let need=target,power=0
 for(let i=stages.length-1;i>=0;i--){
 const [,input,n,out,qty,cost,,extra]=stages[i]
 const runs=Math.ceil(Math.max(0,need-c.parts[out])/qty)
 batches[i]=runs;power+=runs*cost
 if(extra)immediate[extra==='coal'?5:2]+=runs
 need=runs*n
 if(input==='quartz')immediate[6]=need
 }
 const have=[...c.stock,c.mill.coal,c.parts.quartz]
 const missing=immediate.map((n,i)=>Math.max(0,n-have[i]))
 return {batches,immediate,have,missing,power}
}
// A replacement can use the standing CPU reserve. Once it launches,
// the normal stock target replenishes it. Charcoal can only feed steel.
export function yardSupply(c,bill){
 const plan=chipPlan(c,Math.max(c.chips?.target||0,bill.cpu))
 const smelt=Math.max(0,bill.steel-c.mill.steel)
 plan.immediate[1]=bill.iron+smelt
 plan.immediate[5]+=Math.max(0,smelt-c.mill.fuel)
 plan.missing=plan.immediate.map((n,i)=>Math.max(0,n-plan.have[i]))
 return plan
}
export function setChipTarget(c,p,m){
 if(p.id!==c.leader)return 'Only the elected leader can change CPU stock targets'
 if(!c.known.includes(3))return 'Build a workshop first'
 if(m.revision!==(c.chips?.revision??0))return 'Stock target changed · check the factory'
 if(m.target!==0&&!cpuTargets.includes(m.target))return 'Choose a CPU stock target'
 if(!c.autoBuild)for(const w of c.hands)delete w.supply
 c.chips={target:m.target,revision:m.revision+1}
 return ''
}
export function prepareChips(c){
 c.parts??={quartz:0}
 for(let row of stages)c.parts[row[3]]??=0
}
export function chipTools(add){
 for(let [i,[name,input,n,out,qty,power,lesson,extra]] of stages.entries()){
 add('chip'+i,'Chip factory',name,n+' '+input+(extra?' + 1 '+extra:'')+' → '+qty+' '+out+' · '+power+' power. '+lesson,[2,2,i>2?2:0],({p,c,a,height,dist,delegate})=>{
 if(!c.known.includes(3))return 'Build a workshop first'
 if(a.owner!==c.id||height<.35||p.mode)return 'Stand on claimed land'
 if(c.built.some(b=>dist(p,b)<2.1))return 'Choose clear ground'
 return order(c,{x:p.x,z:p.z,y:height,r:p.face,k:27+i,source:a.id,paid:delegate?[2,2,i>2?2:0]:undefined},delegate)})}
 add('processor','Chip factory','Build a programmable robot','Install a CPU on a circuit board and fit a steel frame. The robot joins your work crew.',[],({c})=>{
 if(!c.parts.CPU||!c.mill.boards||!c.mill.steel)return 'Needs one CPU, one board and one steel'
 c.parts.CPU--;c.mill.boards--;c.mill.steel--;c.robots++})
}
export function fabricate(c,b,energy){
 const [,input,n,out,qty,power,,extra]=stages[b.k-27]
 let need=c.parts[input]<n?input:extra==='coal'&&!c.mill.coal?'coal':extra==='copper'&&!c.stock[2]?'copper':energy<power?'power':''
 b.wait=need
 if(need)return 0
 if(extra==='coal')c.mill.coal--
 if(extra==='copper')c.stock[2]--
 c.parts[input]-=n;c.parts[out]+=qty;b.busy=true
 return power
}
