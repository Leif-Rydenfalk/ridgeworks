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
