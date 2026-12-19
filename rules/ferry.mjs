import {depot,loadSize,setHauling} from './rover.mjs'
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

export function parking(a,height,crews,except,radius=except?.design.radius||2){
 const site=depot(a)
 for(let ring of [6,8,4])for(let i=0;i<24;i++){
 const angle=i*Math.PI/12,x=site.x+ring*Math.cos(angle),z=site.z+ring*Math.sin(angle),y=height(a,x,z)
 if(y<1||crews.some(c=>[...c.built,...c.hulls,...c.sites].some(o=>o!==except&&!o.atSea&&distance(o,{x,z})<3+Math.max(0,radius-2)+Math.max(0,(o.design?.radius||2)-2))))continue
 return {x,y,z,r:Math.PI}
 }
}

function resetCourse(w){
 delete w.out;delete w.back
 w.leg=w.best=w.stuck=w.vx=w.vz=0
 delete w.loading;delete w.dockTime
}
export function bookFerry(c,w,b,islands){
 if(!w||!b||b.type!==6)return 'Select a rover and a sailing route'
 if(w.ferry||b.transfer!=null||w.driver||b.driver)return 'Vehicle already in use'
 if(b.island!==c.id&&b.island!==w.target)return 'Route does not serve this camp'
 if(islands[w.target].owner!==c.id)return 'Reclaim the island first'
 if(b.design.bed&&b.tilt>.08)return 'Lower the tipper bed before shipping'
 if(loadSize(b)||b.hauling||distance(b,depot(islands[b.island]))>9)return 'Park an empty rover within 9 m of camp'
 w.ferry={id:b.id,from:b.island,to:b.island===c.id?w.target:c.id,aboard:false}
 b.transfer=w.target;w.off=false;w.partialRun=true;resetCourse(w)
}
export function recall(c,w){
 const trip=w?.ferry
 if(!trip)return 'No rover booked'
 if(trip.aboard){
 trip.to=trip.from;trip.returning=true;delete trip.blocked
 }else{
 const b=c.hulls.find(b=>b.id===trip.id)
 delete b.transfer;delete w.ferry
 }
 w.off=false;resetCourse(w)
}
export function homebound(w,c){
 const f=w.ferry
 return !!w.load&&!w.loading||!!f&&(f.aboard?f.to:f.from)===c.id
}
export function transferAtPort(c,w,islands,height,crews,home){
 const trip=w.ferry,b=c.hulls.find(b=>b.id===trip.id)
 const port=home?c.id:w.target
 if(!trip.aboard){
 if(port!==trip.from){resetCourse(w);return}
 b.atSea=true;trip.aboard=true;trip.mass=b.design.mass
 resetCourse(w);return
 }
 if(port!==trip.to)return
 const a=islands[port],place=parking(a,height,crews,b)
 if(!place){trip.blocked=true;w.off=true;resetCourse(w);return}
 Object.assign(b,place,{island:port,job:'Parked',pitch:0,roll:0})
 delete b.atSea;delete b.transfer;delete w.ferry
 if(!trip.returning&&port!==c.id&&b.controller)setHauling(b,c,true)
 resetCourse(w)
}
