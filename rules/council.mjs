import {offerTrade} from './trade.mjs'
// Delegation, public finance and inter-tribal relations.
export function council(add){
 function law(id,name,desc,fn){
 add(id,'Government',name,desc,[],ctx=>{
 let {p,c}=ctx
 if(p.id!==c.leader)return 'Elected leader only'
 return fn(ctx)})}
 law('deputy','Appoint deputy','Delegate labor and recruitment to the most productive other worker.',({p,c,group})=>{
 let other=group.filter(x=>x!==p).sort((a,b)=>b.work-a.work)[0]
 if(!other)return 'Needs a second tribe member';c.gov.deputy=other.id})
 law('recall','Recall deputy','Remove delegated labor authority.',({c})=>{if(!c.gov.deputy)return 'No deputy';c.gov.deputy=0})
 law('resign','Transfer office','Hand the leadership to your appointed deputy.',({p,c,group})=>{
 if(!group.some(x=>x.id===c.gov.deputy))return 'Appoint a deputy first'
 c.leader=c.gov.deputy;c.gov.deputy=0;c.votes={}})
 law('ration','Emergency rationing','Halve workers’ food consumption in exchange for lower trust.',({c})=>{c.gov.ration=!c.gov.ration})
 law('wages','Pay workers','Use one iron per production cycle to raise trust.',({c})=>{c.gov.wages=!c.gov.wages})
 law('levy','Levy duties','Divert one in four hand-gathered goods to a protected reserve.',({c})=>{c.gov.levy=!c.gov.levy})
 law('relief','Release reserves','Transfer the entire public reserve to the shared stockpile.',({c})=>{
 if(!c.gov.vault.some(Boolean))return 'Reserves empty'
 c.gov.vault.forEach((n,i)=>c.stock[i]+=n);c.gov.vault.fill(0)})
 law('sanctuary','Declare sanctuary','Spend five meals for 45 seconds of safe mining and travel. Defense towers stand down.',({c,t})=>{
 if(c.gov.peace>t)return 'Sanctuary already active'
 if(c.food<5)return 'Needs five meals';c.food-=5;c.gov.peace=t+45})
 law('referendum','Call a referendum','Vote on the new labor policy for the next 45 seconds.',({c,t})=>{
 if(c.gov.ballot?.end>t)return 'Voting already open';c.gov.ballot={end:t+45,votes:{}}})
 add('ballot','Government','Cast policy vote','Cycle your vote between balanced, farming or extraction.',[],({p,c,t})=>{
 let b=c.gov.ballot;if(!b||b.end<=t)return 'No open referendum'
 b.votes[p.id]=((b.votes[p.id]??-1)+1)%3})
 add('strike','Government','Call strike','Pause mining for 20 seconds at low trust, forcing a food subsidy.',[],({c,t})=>{
 if(c.trust>=45||c.gov.strike>t)return 'Requires low trust and no active strike'
 c.gov.strike=t+20;c.policy=1})
 add('donate','Government','Donate personal rations','Transfer a travel ration to the tribe for two meals and influence.',[],({p,c})=>{
 if(!p.rations)return 'No travel ration';p.rations--;c.food+=2;p.work+=3})
 law('workday','Extended shift','Spend extra meals for faster extraction.',({c})=>{c.gov.long=!c.gov.long})
 law('school','Apprenticeship','Spend six planks and four meals training a new builder.',({c})=>{
 if(c.food<4||c.mill.planks<6||c.jobs[2]>=30)return 'Needs four meals and six planks'
 c.jobs[2]++;c.food-=4;c.mill.planks-=6})
 law('festival','Island festival','Spend 10 meals to end a strike and restore 25 trust.',({c})=>{
 if(c.food<10)return 'Needs ten meals';c.food-=10;c.gov.strike=0;c.trust=Math.min(100,c.trust+25)})
 law('stocktake','Emergency buyback','Spend three steel to refill emergency wood and food.',({c})=>{if(c.mill.steel<3)return 'Needs three steel';c.mill.steel-=3;c.food+=4;c.stock[0]+=6})
 function diplomacy(id,name,desc,fn){
 add(id,'Diplomacy',name,desc,[],ctx=>{
 let {c,p,crews}=ctx,other=crews[p.partner]
 if(!other||other===c)return 'Select another tribe'
 if(c.leader!==p.id&&id!=='embassy')return 'Leader only'
 return fn(ctx,other)})}
 add('partner','Diplomacy','Select partner','Cycle to the next other tribe for diplomatic actions.',[],({c,p,crews})=>{
 p.partner=((p.partner??c.id)+1)%crews.length;if(p.partner===c.id)p.partner=(p.partner+1)%crews.length})
 diplomacy('aid','Deliver relief','Send five meals and gain reputation from the recipient.',({c},o)=>{
 if(c.food<5)return 'Insufficient food';c.food-=5;o.food+=5;c.gov.rep[o.id]=(c.gov.rep[o.id]||0)+8})
 diplomacy('embassy','Visit ally','Travel to an allied beach with two travel rations.',({c,p,islands},o)=>{
 if(!c.treaties.includes(o.id)||p.rations<2)return 'Needs a treaty and two rations'
 p.rations-=2;p.mode=0;p.x=islands[o.id].x;p.z=islands[o.id].z-20;p.y=2;p.vx=p.vz=p.vy=0})
 diplomacy('gift','Transfer technology','Teach an ally one of your discoveries.',({c},o)=>{
 let n=c.known.find(x=>!o.known.includes(x));if(!n||!c.treaties.includes(o.id))return 'Need an ally with missing knowledge'
 o.known.push(n);o.tech=Math.max(n,o.tech)})
 diplomacy('embargo','Impose embargo','Block exchange with one tribe until the embargo is lifted.',({c},o)=>{
 c.gov.embargo[o.id]=!c.gov.embargo[o.id]})
 diplomacy('market','Automate barter','Propose five voyages of two wood for one iron. Use Trade in the tribe menu to change terms or stop.',({c,islands,t,p},o)=>{
 if(c.exchange&&!c.exchange.closed)return 'Manage the current offer in Tribe → Trade'
 return offerTrade(c,o,{give:0,want:1,send:2,take:1,trips:5},islands,t,p.tradeIdentity)})
 diplomacy('cession','Cede outpost','Give an ally this outpost, including wharf and crane cargo. Boats keep loaded crates.',({c,a},o)=>{
 if(!c.treaties.includes(o.id)||a.owner!==c.id||!a.tier)return 'Requires a controlled outpost and treaty'
 if(c.sites?.some(b=>b.outpost&&b.source===a.id))return 'Finish or cancel construction first'
 if(c.hulls?.some(b=>b.type===6&&b.island===a.id&&!b.atSea))return 'Bring the rover home before transferring the outpost'
 const crane=c.routes?.find(w=>w.target===a.id)?.crane
 const crates=(c.wharves?.[a.id]||0)+(crane?.hook||0)
 if(crates){
 o.wharves??={}
 o.wharves[a.id]=(o.wharves[a.id]||0)+crates
 if(c.wharves)delete c.wharves[a.id]
 if(crane)crane.hook=crane.phase=crane.rate=0
 }
 a.owner=o.id})
 diplomacy('reject','Reject treaty','Withdraw an incoming treaty offer.',({c},o)=>{
 if(!c.offers.includes(o.id))return 'No offer';c.offers=c.offers.filter(x=>x!==o.id)})
 diplomacy('alliance','Federate','Share a score bonus with an ally after building 24 reputation.',({c},o)=>{
 if(!c.treaties.includes(o.id)||(c.gov.rep[o.id]||0)<24)return 'Need treaty and 24 reputation'
 c.gov.federation=o.id;o.gov.federation=c.id})
}
export function govern(c,t,crews){
 let g=c.gov
 if(g.ballot&&g.ballot.end<=t){
 let votes=Object.values(g.ballot.votes)
 if(votes.length)c.policy=[0,1,2].sort((a,b)=>votes.filter(n=>n===b).length-votes.filter(n=>n===a).length)[0]
 g.ballot=null}
 if(g.wages&&c.stock[1]>0){c.stock[1]--;c.trust=Math.min(100,c.trust+4)}
 if(g.ration)c.trust=Math.max(0,c.trust-3)
 if(!c.exchange||c.exchange.closed)g.market=-1
 if(!c.treaties.includes(g.federation))g.federation=-1
}

