function sandbox(){
let orbitalWS=null,spaceID=0,orbitActive=false,spaceOre=0,lastMsg=0,remoteShips=new Map(),oreBodies=[]
let orbitHz=30,nextPose=0,binaryPilot=false,binaryJet=false
const designs=new Map()
let confirmedHull=0,publication=0,published=null,sharedYard=null,freightNode=0,clockTarget=null,myCrew=0
let shield=100
let contents='',payload=0,capacity=4,dryMass=0,mineAt=0,miningStatus=''
function setLoad(units,pickup){
 payload=units
 if(!ship?.mass||!dryMass)return
 const mass=dryMass+6*units
 if(mass>ship.mass){
 const share=1-ship.mass/mass
 ship.velocity.scale(ship.mass/mass,ship.velocity)
 if(pickup)ship.velocity.vadd(new C.Vec3(...pickup).scale(share),ship.velocity)
 }
 if(hold)hold.limit*=ship.mass/mass
 ship.mass=mass;ship.updateMassProperties();ship.wakeUp()
}
function publishHull(){
 let body=piloting?ship:null
 if(published===body||!spaceID)return
 confirmedHull=0;published=body;publication++
 let cells=body?[...map.values()].filter(p=>p.b===body).map(p=>[p.x-core.x,p.y-core.y,p.z-core.z,p.k,p.d]):null
 if(cells?.length>384){toast('Hull too large to share · 384 welded parts maximum');cells=null}
 spaceSend({op:'hull',cells})
}
function remoteModel(n,version){
 const m=group(s),blueprint=designs.get(n)
 if(typeof n==='string'){alienShape(m,1.65);m.patrol=true}
 else if(version&&blueprint?.version===version){
 for(let [x,y,z,k,d] of blueprint.cells){
 let block=parts[k].clone();block.position.set(x,y,z);block.quaternion.setFromUnitVectors(front,axes[d]);m.add(block)}
 }else{
 box(m,iron,0,0,0,.68,1,.55);box(m,orange,0,.75,0,.58,.55,.56);box(m,cyan,0,.75,-.3,.47,.2,.09)
 for(let j of [-1,1])box(m,dark,j*.18,-.65,0,.22,.65,.28)}
 m.radius=version&&blueprint?1+Math.max(...blueprint.cells.map(([x,y,z])=>Math.hypot(x,y,z))):2
 m.version=version;m.to=vec();m.orientation=new T.Quaternion()
 m.beam=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xff8359}))
 m.beam.frustumCulled=false;s.add(m.beam)
 return m
}
// Estimate velocity from server times, so batched socket deliveries
// cannot produce a false acceleration from two frames arriving together.
function flightSample(m,x,y,z,time){
 m.to.set(x,y,z)
 m.received=performance.now()
 if(!m.sample){m.sample=m.to.clone();m.sampleTime=time;m.speed=vec();return}
 const dt=time-m.sampleTime
 if(dt<.08)return
 if(dt>.5)m.speed.set(0,0,0)
 else m.speed.lerp(m.to.clone().sub(m.sample).multiplyScalar(1/dt).clampLength(0,cruiseLimit),.55)
 m.sample.copy(m.to);m.sampleTime=time
}
function forget(n,m){
 if(m===tracked)releaseCamera()
 if(m.patrol)m.children[0].geometry.dispose()
 s.remove(m,m.beam);m.beam.geometry.dispose();m.beam.material.dispose();remoteShips.delete(n)
}
function glidePeers(dt,center){
 for(let m of remoteShips.values()){
 m.position.lerp(m.to,1-Math.exp(-dt*23));m.quaternion.slerp(m.orientation,1-Math.exp(-dt*22))
 if(m.patrol){
 m.lookAt(m.lock===spaceID?center:remoteShips.get(m.lock)?.position||center)
 m.beam.visible=!!m.shot
 if(m.shot){
 m.beam.material.color.set(m.lock?0xffb832:0xff2445)
 m.beam.geometry.setFromPoints([m.position,m.shot])}
 continue}
 let target=remoteShips.get(m.firing)
 m.beam.visible=!!target
 if(target)m.beam.geometry.setFromPoints([m.position,target.position])
 m.visible=m.position.distanceToSquared(center)>2.25
 }}
function spaceSend(data){
 if(orbitalWS?.readyState===1)orbitalWS.send(binaryPilot&&data.op==='pose'&&(data.pilot||!data.velocity||binaryJet)?packPilotPose(data):JSON.stringify(data))
 else if(['prospect','replace','batchShips','commission','mine','surface','drill','reroute'].includes(data.op)&&scenario==='launch')toast('Waiting for the orbital link')}
function correctPosition(at){
 let target=vec(...at)
 if(piloting&&ship){
 let delta=target.sub(core.m.position)
 let assembly=new Set([ship])
 for(let b of assembly)for(let j of [...links,...hinges]){
 if(j.bodyA===b&&j.bodyB.mass)assembly.add(j.bodyB)
 if(j.bodyB===b&&j.bodyA.mass)assembly.add(j.bodyA)}
 for(let b of assembly){b.position.vadd(cv(delta),b.position);b.velocity.setZero();b.aabbNeedsUpdate=true}
 for(let p of map.values())if(assembly.has(p.b))p.m.position.copy(pos(p))
 flightSetting('assist')
 }else{eye.copy(target);vel.set(0,0,0)}
}
function connectedSpace(){
 if(!location.host)return
 orbitalWS=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/mp?orbit=4&flow=1&fleet=2')
 let baseline,receipt
 orbitalWS.binaryType='arraybuffer'
 orbitalWS.onmessage=e=>{
 const payload=typeof e.data==='string'?e.data:expandFleet(e.data,inflateFleet)
 if(typeof payload!=='string')receipt?.()
 if(typeof payload!=='string'&&!isOrbitFrame(payload))return
 let d=typeof payload==='string'?JSON.parse(payload):unpackOrbit(payload,baseline)
 if(d.fleet)baseline=d
 if(Number.isInteger(d.payload)){capacity=d.capacity
 contents=(d.manifest||[0,0,0,0,d.payload]).map((n,i)=>n?n+' '+minerals[i]:'').filter(Boolean).join(' · ')
 setLoad(d.payload,d.pickup);return}
 if(d.design){designs.set(d.design,d);return}
 if(d.impulse){
 if(piloting&&publication===d.version){ship.applyImpulse(new C.Vec3(...d.impulse));toast('Hull contact')}
 return}
 if(d.correct)correctPosition(d.correct)
 if(Number.isInteger(d.route)){freightNode=d.route;return}
 if(d.notice){toast(d.notice);return}
 if(d.hit){shield=d.shield;hitAt=simTime;return}
 if(d.patrolHit){if(d.disabled){score++;toast('Patrol disabled · +2 iron')}else toast('Patrol · '+d.remainingHP+' shield');return}
 if(d.down){stop();toast('Rescued at Juniper · cargo returned to deposits');return}
 if(d.id){
 if(d.flowControl)receipt=snapshotReceipt(orbitalWS)
 orbitHz=d.orbitHz===60?60:30;binaryPilot=d.pilotPose===1;binaryJet=d.jetPose===1;nextPose=0
 spaceID=d.id
 if(!d.resumed){
 let crew=history.state?.ridgeCrew
 if(!Number.isInteger(crew))try{crew=Number(sessionStorage.getItem('crew'))}catch{}
 spaceSend({op:'join',n:crew>=0&&crew<8?crew:0})
 }
 spaceSend({op:'flight'})
 if(!oreBodies.length)for(let r of d.rocks){
 let g=group(s,r.x,r.y,r.z)
 mesh(g,rock,0x48596e,0,0,0,r.r,r.r,r.r)
 for(let j=0;j<8;j++)cyl(g,0x6dece3,Math.sin(j*2.4)*r.r*.71,0,Math.cos(j*2.4)*r.r*.71,r.r*.19,r.r*1.72,.65,5).rotation.z=j*.7
 batch(g)
 let b=new C.Body({type:C.Body.KINEMATIC,position:new C.Vec3(r.x,r.y,r.z),shape:new C.Sphere(r.r*.87)})
 sim.addBody(b);oreBodies.push({g,r,b,reference:{name:'Crystal '+(oreBodies.length+1),r:r.r,b,ore:true}})}
 return}
 if(d.orbitMotion!==undefined){
 if(!orbitActive)return
 for(const [id,x,y,z,version,rotation,pitch,fire] of d.ships){
 const m=remoteShips.get(id)
 if(!m||m.version!==version)continue
 flightSample(m,x/100,y/100,z/100,d.orbitMotion);m.firing=fire
 if(Array.isArray(rotation))m.orientation.fromArray(rotation).normalize()
 else m.orientation.setFromEuler(new T.Euler(pitch||0,-rotation,0,'YXZ'))
 }
 for(const [id,x,y,z,hp,lock,shot] of d.guards){
 const m=remoteShips.get(id)
 if(!m?.patrol)continue
 m.to.set(x/100,y/100,z/100);m.hp=hp;m.lock=lock;m.shot=shot?vec(...shot):null
 }
 return
 }
 if(!d.fleet)return
 let refresh=false
 if(d.surface)for(const [i,[left,owner,bin]] of d.surface.entries()){
 const r=veins[i];if(!r)continue
 if(r.owner!==owner)refresh=true
 r.left=left;r.owner=owner;r.bin=bin
 r.rig.visible=owner>=0;r.ore.visible=owner<0&&left>0
 }
 let restored=!orbitActive
 // EVA actions are checked against a moving site on the host. Carry the
 // player with its planet before the clocks diverge by a walking stride.
 if(restored||Math.abs(planetTime-d.t)>(piloting?1:.045))alignClock(d.t)
 const routes=y=>JSON.stringify(y?.haulers?.map(([id,node])=>[id,node]))
 if(routes(sharedYard)!==routes(d.yard))refresh=true
 orbitActive=true;spaceOre=d.crystal;sharedYard=d.yard;clockTarget=d.t
 if(!$('colony').hidden){
 $('colony').refreshFreight?.(sharedYard?.freight)
 $('colony').refreshShipOrders?.(sharedYard?.schedule)
 }

 oreBodies.forEach((r,i)=>{r.left=d.remaining[i];r.g.visible=r.left>0;r.b.collisionFilterMask=r.g.visible?-1:0})
 let active=new Set()
 for(const [id,x,y,z,hp,lock,shot,world] of d.patrols||[]){
 active.add(id)
 let m=remoteShips.get(id)
 if(!m){m=remoteModel(id,0);m.position.set(x,y,z);remoteShips.set(id,m)}
 m.to.set(x,y,z);m.hp=hp;m.lock=lock;m.idTag=id;m.world=world;m.shot=shot?vec(...shot):null
 }
 for(let [n,c,x,y,z,heading,hp,q,version,role,load,built,fire,pitch] of d.fleet){
 if(n===spaceID){myCrew=c;shield=hp;confirmedHull=version||0;continue}
 active.add(n)
 let m=remoteShips.get(n)
 if(m&&m.version!==version){forget(n,m);m=null}
 if(!m){m=remoteModel(n,version);m.position.set(x,y,z);remoteShips.set(n,m)}
 m.crew=c;m.role=role;m.load=load;m.hp=hp;m.ready=role?built>=1:!!version
 flightSample(m,x,y,z,d.t);m.firing=fire
 if(q)m.orientation.fromArray(q).normalize()
 else m.orientation.setFromEuler(new T.Euler(pitch||0,-heading,0,'YXZ'))
 if(role)for(let [i,b] of m.children.entries())b.visible=i<=built*m.children.length
 }
 if((restored||refresh)&&!$('colony').hidden)colonyPanel()
 for(let [n,m] of remoteShips)if(!active.has(n)){forget(n,m);designs.delete(n)}
 if(!$('atlas').hidden)$('atlas').updateWing?.()
 }
 orbitalWS.onclose=e=>{
 for(let [n,m] of remoteShips)forget(n,m)
 $('atlas').updateWing?.()
 if(trip?.sortie||trip?.delivery||trip?.wing)trip=null
 contents='';setLoad(0)
 designs.clear();published=null;publication=confirmedHull=0;spaceID=0;orbitActive=false;clockTarget=null;sharedYard=null
 for(let a of oreBodies){a.g.visible=false;a.b.collisionFilterMask=0}
 $('ore-guide').hidden=true
 if(!$('colony').hidden)colonyPanel()
 if(e?.code===4001){toast('Playing in another tab · reload to resume');return}
 toast('Reconnecting to shared orbit…');setTimeout(connectedSpace,1800)}
}
function sendPosition(center){
 publishHull()
 spaceSend({op:'pose',pilot:piloting,velocity:piloting?tv(ship.velocity).toArray():vel.toArray(),q:piloting?quat(ship.quaternion).toArray():null,x:center.x,y:center.y,z:center.z,face:Math.atan2(aim.x,-aim.z),docked:!running})
}
function orderShip(role){
 if(!orbitActive)return toast('Waiting for the orbital link')
 if(!piloting)return toast('F · Pilot your ship to order a copy')
 sendPosition(core.m.position)
 spaceSend({op:'commission',role,node:freightNode})
}
function useVein(node,drill=false){
 if(!orbitActive)return toast('Waiting for the orbital link')
 if(piloting)return toast('F · Step outside to mine')
 sendPosition(eye)
 spaceSend({op:drill?'drill':'surface',node})
}
function mineSpace(e){
 let ray=new T.Raycaster()
 let point=document.pointerLockElement?new T.Vector2():new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
 ray.setFromCamera(point,cam)
 const origin=piloting?core.m.position:eye
 const patrol=ray.intersectObjects([...remoteShips.values()].filter(m=>m.patrol&&m.to.distanceToSquared(origin)<295**2&&clearShot(origin,m)),true)[0]
 if(patrol){
 shoot(patrol.object.parent);return true}
 const surface=ray.intersectObjects(veins.filter(r=>r.ore.visible).map(r=>r.ore),true)[0]
 if(surface&&surface.distance<40){
 const node=veins.findIndex(r=>r.ore===surface.object.parent)
 useVein(node);return true}
 let hit=ray.intersectObjects(oreBodies.filter(a=>a.g.visible).map(a=>a.g),true)[0]
 if(!hit)return false
 let node=oreBodies.findIndex(a=>a.g===hit.object.parent)
 if(node<0)return false
 sendPosition(piloting?core.m.position:eye)
 spaceSend({op:'mine',node,shipVersion:piloting?publication:undefined});mineAt=performance.now()+750;return true}
 function orbitalFrame(t,center){
 if(!orbitalWS||!orbitActive)return
 if(t>=nextPose){
 nextPose=Math.max(nextPose+1000/orbitHz,t)
 sendPosition(center)
 }
 if(t-lastMsg<1000/30)return
 lastMsg=t
 miningStatus=''
 const selectedVein=trip?.body.vein
 const {best,d:range}=selectedVein?{best:selectedVein,d:tv(selectedVein.body.b.position).add(selectedVein.g.position).distanceTo(center)}:closestVein(center)
 if(range<75&&!trip?.body.deposit){
 const guide=$('ore-guide'),point=tv(best.body.b.position).add(best.g.position).addScaledVector(up,3.8).project(cam)
 const name=minerals[best.kind]+' · '+Math.ceil(range)+' m'
 guide.hidden=point.z>1||Math.abs(point.x)>.95||Math.abs(point.y)>.9
 guide.style.left=(1+point.x)*50+'%';guide.style.top=(1-point.y)*50+'%'
 guide.textContent=name
 miningStatus='<br>'+name+' · '+best.left+' left<br>'+(best.owner>=0?'Drill · '+best.bin+'/16 stored · K routes':piloting?'F · Exit to mine':range>6.25?'Move closer · 6 m':'Y mine · U drill (2 steel + CPU)')
 return}
 $('ore-guide').textContent='◆ Crystal'
 const selected=trip?.body.deposit
 let closest=selected?.g.visible?selected:oreBodies.filter(a=>a.g.visible).sort((a,b)=>a.g.position.distanceTo(center)-b.g.position.distanceTo(center))[0]
 $('ore-guide').hidden=!closest
 if(closest){
 let p=closest.g.position.clone().project(cam),d=closest.g.position.distanceTo(center)-closest.r.r
 miningStatus='<br>'+[...remoteShips.keys()].filter(n=>n>0).length+' other pilots · '+spaceOre+' crystal'
 const relative=(piloting?tv(ship.velocity):vel.clone()).sub(tv(closest.b.velocity))
 const speed=relative.length()
 if(piloting&&selected){
 const closing=relative.dot(closest.g.position.clone().sub(center).normalize())
 const brake=Math.max(0,closing**2-12**2)/(2*thrustBudget(payload))
 miningStatus+='<br>Closing '+closing.toFixed(1)+' m/s'+(closing>12?' · brake ≈ '+Math.ceil(brake)+' m':'')
 }
 const cue=trip?.sortie&&trip.body===home?'Returning automatically':trip?.stage===3?'Collecting crystal':payload>=capacity?'Full · T → Juniper':d>=44?'Approach within 44 m':speed>12?'Match within 12 m/s':'Click or hold Y to mine'
 miningStatus+='<br>Crystal '+(oreBodies.indexOf(closest)+1)+' · '+closest.left+' left · '+Math.max(0,d).toFixed(0)+' m · '+speed.toFixed(1)+' m/s relative<br>'+cue
 const collecting=trip?.sortie&&trip.stage===3&&closest===selected
 if((collecting||keys.has('y'))&&t>=mineAt&&d<44&&speed<=12&&payload<capacity){
 spaceSend({op:'mine',node:oreBodies.indexOf(closest),automatic:!!collecting,shipVersion:piloting?publication:undefined});mineAt=t+750}
 let el=$('ore-guide')
 el.hidden=Math.abs(p.x)>.9||Math.abs(p.y)>.78||p.z>1||d<1
 el.style.left=(1+p.x)*50+'%';el.style.top=(1-p.y)*50+'%'}
}
 previewMat.opacity=.19
 const s=new T.Scene(),cam=new T.PerspectiveCamera(68,innerWidth/innerHeight,.045,12000),sim=new C.World({allowSleep:false})
 const lamp=lights(s);lamp.castShadow=true;lamp.shadow.mapSize.set(1536,1536);lamp.shadow.normalBias=.025;lamp.shadow.bias=-.0004
 Object.assign(lamp.shadow.camera,{left:-17,right:17,top:17,bottom:-17,near:1,far:80});lamp.shadow.camera.updateProjectionMatrix();s.add(lamp.target)
 // Planet gravity is applied per body. Cannon otherwise uses zero world
 // gravity to cap every friction impulse, including tyre traction.
 sim.frictionGravity=new C.Vec3(0,-9.81,0)
 sim.solver.iterations=18;sim.defaultContactMaterial.friction=.48;sim.defaultContactMaterial.restitution=.055
 sim.broadphase=new C.SAPBroadphase(sim)
 const vec=(x=0,y=0,z=0)=>new V(x,y,z),cv=v=>new C.Vec3(v.x,v.y,v.z),tv=v=>vec().copy(v),quat=q=>new T.Quaternion().copy(q),up=vec(0,1,0),front=vec(0,0,-1)
 let sys=scenario==='launch'?731:Number(localStorageSafe('rw-system'))||731
 function localStorageSafe(k){try{return localStorage.getItem(k)}catch{}}
 seed=sys
 const bodies=[],stars=[],scenery=group(s)
 for(let i=0;i<5200;i++){let v=vec(rand()-.5,rand()-.5,rand()-.5).normalize().multiplyScalar(5500);stars.push(...v.toArray())}
 const haze=group(s)
 for(let i=0;i<24;i++){
 let a=rand()*6.28,h=18+rand()*12
 for(let j=0;j<6;j++){
 let cloud=mesh(haze,rock,0xfff7de,Math.sin(a)*104+j*3,h+rand()*2,Math.cos(a)*104,5+rand()*5,1.5+rand()*2,4)
 cloud.castShadow=false
 }}
 batch(haze);haze.children[0].material=new T.MeshBasicMaterial({color:0xfff6df,transparent:true,opacity:.18,depthWrite:false});haze.children[0].castShadow=false
 let stargeo=new T.BufferGeometry();stargeo.setAttribute('position',new T.Float32BufferAttribute(stars,3))
 const sky=new T.Points(stargeo,new T.PointsMaterial({color:0xf3f9ff,size:1.6,sizeAttenuation:false}));s.add(sky)
 const dome=new T.Mesh(new T.SphereGeometry(4600,40,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{zenith:{value:up.clone()},air:{value:1}},vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 v;uniform vec3 zenith;uniform float air;void main(){vec3 p=normalize(v);float h=max(0.,dot(p,zenith));vec3 c=mix(vec3(.61,.84,.92),vec3(.055,.19,.39),pow(h,.45));vec3 base=mix(vec3(.013,.025,.085),vec3(.18,.095,.26),pow(1.-abs(dot(p,normalize(vec3(.4,.85,-.3)))),9.));gl_FragColor=vec4(mix(base,c,air),1.);}' }))
 dome.renderOrder=-10;s.add(dome)
 function planet(name,p,r,palette,rate=0){
 let geo=new T.SphereGeometry(r,48,28).toNonIndexed(),a=geo.attributes.position,cl=[],phase=rand()*8
 for(let i=0;i<a.count;i+=3){
 let q=vec().fromBufferAttribute(a,i).normalize(),n=Math.sin(q.x*9+phase)+Math.cos(q.z*7+q.y*6)+Math.sin(q.y*19+q.x*5)*.48+Math.cos(q.z*26)*.21
 let c=new T.Color(palette[n<-.6?0:n<-.36?1:n<.65?2:3]).multiplyScalar(.89+rand()*.16)
 for(let k=0;k<3;k++)cl.push(c.r,c.g,c.b)}
 geo.setAttribute('color',new T.Float32BufferAttribute(cl,3))
 let g=group(s);g.position.copy(p)
 let m=new T.Mesh(geo,mergedMaterial);m.receiveShadow=true;g.add(m)
 let b=new C.Body({type:rate?C.Body.KINEMATIC:C.Body.STATIC,shape:new C.Sphere(r),position:cv(p)});sim.addBody(b)
 let obj={name,g,b,r,rate,base:p,palette};bodies.push(obj)
 let props=group(g)
 for(let i=0;i<165;i++){
 let n=vec(rand()-.5,rand()-.5,rand()-.5).normalize();if(n.y>.98)continue
 let root=group(props);root.position.copy(n.multiplyScalar(r-.3));root.quaternion.setFromUnitVectors(up,n.normalize())
 let size=r*(.006+rand()*.029)
 cyl(root,pick(palette.slice(1)),0,size*.4,0,size,size*(1+rand()),.25,6)}
 batch(props);props.children[0].castShadow=false
 return obj
 }
 // Coordinates rotate with Juniper so the launch pad and island save stay fixed.
 const star=vec(650,-145,0),planets=[]
 const sunDisc=new T.Mesh(new T.SphereGeometry(184,36,24),new T.MeshBasicMaterial({color:0xffe9a0}))
 sunDisc.position.copy(star);s.add(sunDisc)
 for(let j=1;j<=4;j++)sunDisc.add(new T.Mesh(new T.SphereGeometry(184+j*13,32,16),new T.MeshBasicMaterial({color:0xffab36,transparent:true,opacity:.17/j,depthWrite:false})))
 let home=planet('Juniper',vec(0,-145,0),145,[0x36869d,0xe8bb70,0x91b94b,0x6ba74d])
 planets.push(home)
 const layout=systemLayout(sys)
 for(const [index,w] of layout.entries()){
 const hue=(index*.38+.035)%1
 const palette=[.24,.71,.48,.6].map((l,i)=>new T.Color().setHSL((hue+i*.026)%1,.55,l).getHex())
 let a=planet(w.name,vec(w.x,w.y,w.z),w.r,palette,w.rate)
 a.focus=star;planets.push(a)
 }
 const veins=scenario==='launch'?surfaceSites(layout):[]
 for(const [i,r] of veins.entries()){
 const body=planets[r.world+1],g=group(body.g,r.dx,r.dy,r.dz)
 g.quaternion.setFromUnitVectors(up,g.position.clone().normalize())
 // A low apron of scree follows the spherical surface around each vein.
 // Use a separate deterministic sequence so dressing never moves the belt.
 const apron=group(g),ore=group(g),rig=group(g)
 const mineralColor=[0,0x9eb9c5,0xff8345,0xb4a0f7,0x42ffcf][r.kind]
 for(let j=0;j<46;j++){
 const phase=j*2.39996+body.base.z+i,spread=Math.sin(phase*9.3)*.5+.5
 const d=1.2+spread*(j<20?3:10),x=d*Math.sin(phase),z=d*Math.cos(phase)
 const y=Math.sqrt(body.r*body.r-d*d)-body.r,size=.08+.34*(1+Math.cos(phase*4.4))*.5
 const stone=mesh(apron,rock,j%5?body.palette[1+j%3]:mineralColor,x,y,z,size*1.6,size*.55,size)
 stone.rotation.y=phase
 }
 batch(apron)
 apron.children[0].castShadow=false
 cyl(ore,0x574839,0,.025,0,1.48,.26,.78,9)
 for(let j=0;j<3;j++){
 const a=j*2.095+r.dx
 cyl(ore,mineralColor,Math.sin(a)*.38,1.22,Math.cos(a)*.38,.42,2.75-j*.38,.39,6).rotation.z=.16*(j-1)
 }
 for(let j=0;j<7;j++){
 const a=j*2.4
 cyl(ore,mineralColor,Math.sin(a)*.82,.58,Math.cos(a)*.82,.45,1.5+Math.cos(j)*.7,.13,5).rotation.z=.35*Math.sin(a)
 }
 cyl(rig,dark,0,.38,0,1.55,.8)
 for(let side of [-1,1])box(rig,yellow,side*.86,1.9,0,.28,3,.32)
 box(rig,iron,0,3.25,0,2.2,.65,1)
 cyl(rig,cyan,0,1.85,0,.29,2.5)
 batch(ore);batch(rig);rig.visible=false
 Object.assign(r,{g,ore,rig,i,body})
 }
 function closestVein(at){
 let best,d=Infinity
 for(const r of veins){
 const range=tv(r.body.b.position).add(r.g.position).distanceTo(at)
 if(range<d){d=range;best=r}}
 return {best,d}
 }
 const terra=planets[1],ice=planets[2]
 for(let i=0;i<5;i++){let ring=new T.Mesh(new T.RingGeometry(213+i*14,223+i*14,110),new T.MeshBasicMaterial({color:i%2?0xffbb77:0xffdead,transparent:true,opacity:.5-i*.04,side:T.DoubleSide}));ring.rotation.set(1.25,.21,-.23);terra.g.add(ring)}
 for(let i=0;i<61;i++){
 let a=rand()*pi*2,r=720+rand()*450,p=vec(r*Math.sin(a),180+rand()*290,r*Math.cos(a)),rad=4+rand()*24
 let g=mesh(s,rock,pick([0x76636b,0x84778d,0xb59786]),...p.toArray(),rad,rad,rad)
 let b=new C.Body({type:C.Body.KINEMATIC,position:cv(p),shape:new C.Sphere(rad*.9)});sim.addBody(b)
 b.angularVelocity.set(.03,rand()*.18,0);bodies.push({name:'Asteroid',g,b,r:rad*.9,rate:.0015,base:p})}
 let pad=group(s)
 for(let x=-7;x<=7;x++)for(let z=-7;z<=7;z++){
 box(pad,(x+z)%2?0x64737b:0x6e8085,x,-.05,z,.989,.1,.989)
 if(Math.abs(x)===7||Math.abs(z)===7)box(pad,yellow,x,.005,z,.77,.01,.11).rotation.y=Math.abs(x)===7?pi/2:0
 if(Math.abs(x)===3&&Math.abs(z)<4)box(pad,white,x,.006,z,.09,.012,.84)}
 batch(pad)
 sim.addBody(new C.Body({shape:new C.Box(new C.Vec3(7.5,.35,7.5)),position:new C.Vec3(0,-.35,0)}))
 for(let i=0;i<130;i++){
 let a=rand()*2*pi,r=11+rand()*41,x=r*Math.cos(a),z=r*Math.sin(a),y=Math.sqrt(home.r**2-r*r)-home.r,h=1.3+rand()*5
 if(i%3){cyl(scenery,0x71422a,x,y+h*.25,z,.22,h*.55)
 for(let j=0;j<3;j++)cyl(scenery,[0x16634e,0x26835e,0x55a562][j],x,y+h*(.48+.24*j),z,h*(.33-j*.047),h*.63,.035,7)}
 else stone(scenery,x,y,z,h*.4,0x758190)}
 batch(scenery)
 const labels=['Hull','Core','Engine','Motor','Wheel','Anchor','Belt','Feeder','Sensor','Cannon','Cargo','Ball','Glass','Weight','Hinge','Spring','Switch','Clock','AND','OR','NOT','XOR','Latch','Delay']
 const axes=[vec(0,0,-1),vec(1),vec(0,0,1),vec(-1),up,vec(0,-1)]
 const springModes=['Free','Soft','Trail','Heavy','Industrial']
 let springMode=2,hingeMode=0
 // Channels 0..7 on old hinges were ignored. Keep those bearings passive.
 const hingeAngles=[0,30,60,90,120]
 const servoAngle=p=>p.k===14&&hingeAngles[p.ch-8]||0
 const hingeLabel=angle=>angle?'Servo '+angle+'°':'Free hinge'
 // Five constrained degrees of freedom. Re-enable the axial equation only
 // against a travel stop, so the shock can rebound without sticking.
 class Slide extends C.LockConstraint{
 constructor(base,end,p,n,a){
 super(base,end)
 this.collideConnected=false
 this.axis=cv(a);this.normal=new C.Vec3()
 this.mount=cv(p.offset);this.pivotB.copy(cv(n.offset))
 this.travel=1
 }
 update(){
 const A=this.bodyA,B=this.bodyB
 A.vectorToWorldFrame(this.axis,this.normal)
 const delta=B.pointToWorldFrame(this.pivotB).vsub(A.pointToWorldFrame(this.mount))
 this.travel=delta.dot(this.normal)
 const length=Math.max(.58,Math.min(1.35,this.travel))
 this.mount.addScaledVector(length,this.axis,this.pivotA)
 super.update()
 this.normal.tangents(this.equationX.ni,this.equationY.ni)
 const stop=this.equationZ
 stop.ni.copy(this.normal)
 stop.minForce=this.travel>1.35?-2e5:0
 stop.maxForce=this.travel<.58?2e5:0
 }
 }
 const signals=['Always','Switch G','Sensor','Pulse','Forward ↑','Reverse ↓','Left ←','Right →']
 const activeKinds=[2,3,6,7,9],loose=[10,11],mass=[5,8,6,4,3,20,5,7,2,6,4,3,2,26,3,2,1,1,1,1,1,1,1,1]
 function part(k){
 let g=new T.Group()
 if(k>=16){
 let base=[0xfd9241,0x568afb,0x1eaca6,0x3c8fbc,0xdf4957,0xa36fd5,0x4bb875,0xffb847][k-16]
 box(g,dark,0,0,0,.96,.92,.96);box(g,base,0,0,0,1,.64,1)
 for(let i of [-1,1])for(let j of [-1,1])cyl(g,yellow,.29*i,.46,.29*j,.062,.09)
 box(g,black,0,.5,0,.53,.06,.53);box(g,cyan,0,.55,0,.36,.042,.12)
 box(g,white,0,0,-.51,.5,.13,.04)
 }else if(k===4||k===3||k===14){
 if(k===4)g.scale.set(1.25,1.25,1)
 cyl(g,k===4?black:iron,0,0,0,.49,.73,1,20).rotation.x=pi/2
 for(let j of [-1,1]){
 cyl(g,k===4?rim:orange,0,0,j*.38,.33,.11).rotation.x=pi/2
 cyl(g,dark,0,0,j*.44,.16,.1,1,6).rotation.x=pi/2}
 for(let i=0;i<12;i++){let t=group(g);t.rotation.z=i*pi/6;box(t,k===4?dark:yellow,0,.46,0,.13,.08,.76)}
 }else if(k===11)mesh(g,new T.IcosahedronGeometry(.44,1),orange,0,0,0,1,1,1)
 else if(k===6){let belt=copy(0);belt.scale.set(.5,1.4,.58);belt.rotation.y=pi/2;belt.position.y=-.39;return belt}
 else if(k===9){let gun=copy(4);gun.scale.setScalar(.49);gun.rotation.y=pi/2;gun.position.y=-.5;return gun}
 else if(k===15){for(let i=0;i<7;i++)cyl(g,yellow,0,0,i*.14-.42,.31,.065).rotation.x=pi/2}
 else{
 let c=[white,orange,iron,0,0,dark,0,yellow,0x2ab6a4,0,0xba6632,0,0x59cedc,iron][k]
 box(g,dark,0,0,0,.97,.97,.97)
 box(g,c,0,0,0,1,.85,.91);box(g,c,0,0,0,.87,1,.88)
 for(let i of [-1,1])box(g,c,0,0,i*.461,.86,.84,.076)
 if(k===1||k===12){
 box(g,0x184059,0,.12,0,1.025,.52,1.018);box(g,cyan,0,.27,-.52,.69,.072,.04);box(g,white,0,.45,0,.94,.12,.94)}
 if(k===2||k===7||k===8){
 cyl(g,black,0,0,-.47,.44,.23,.8,10).rotation.x=pi/2
 cyl(g,k===7?yellow:cyan,0,0,-.59,.31,.045).rotation.x=pi/2
 for(let j of [-1,1])box(g,orange,j*.5,0,0,.05,.68,.24)}
 if(k===5||k===10||k===13)for(let j of [-1,1])box(g,k===5?yellow:dark,j*.31,0,0,.1,1.01,1.01)
 }
 batch(g);return g
 }
 const parts=labels.map((_,k)=>part(k)),map=new Map(),history=[],items=[],hinges=[],flying=[],links=[]
 const fleet=[],crew=[],plots=[],bits=[],dock=vec(-9,3,-4),sheds=group(s)
let stock=110,deliveredOre=0,food=3,hunger=95,autofarm=true,autoeat=scenario==='launch',autoBuild=true,orders=[2,2],route=1,building=null,losses=0,chosen=0,library=[],fleetPlan,slotActive=false
try{library=JSON.parse(localStorageSafe('rw-plans'))||[]}catch{}
const dockPad=box(sheds,iron,-9,.02,-4,6,.32,6)
for(let x of [-11.6,-6.4])for(let z of [-6.6,-1.4]){
 box(sheds,dark,x,1.45,z,.33,3,.33);box(sheds,yellow,x,2.55,z,.38,.5,.38);box(sheds,cyan,x,3,z,.27,.35,.27)}
for(let i=0;i<3;i++){
 let g=group(s)
 box(g,i===2?orange:white,0,0,0,.68,.47,.5);box(g,black,0,.06,.24,.55,.23,.12);box(g,cyan,0,.08,.318,.3,.087,.05)
 for(let j of [-1,1]){if(i===2){box(g,black,j*.35,-.2,0,.22,.31,.75);box(g,yellow,j*.44,.09,0,.15,.5,.2)}
 else{cyl(g,dark,j*.43,.1,0,.235,.12);cyl(g,orange,j*.43,.19,0,.18,.09)}}
 batch(g);g.position.copy(dock);crew.push(g)
}
const beams=crew.map(()=>{let l=new T.Line(new T.BufferGeometry().setFromPoints([vec(),vec()]),new T.LineBasicMaterial({color:0x6effff}));s.add(l);l.frustumCulled=false;return l})
 for(let i=0;i<6;i++){
 let x=6+(i%2)*1.25,z=-3+Math.floor(i/2)*1.4
 box(sheds,0x99582d,x,.16,z,1.2,.39,1.28);box(sheds,0x503037,x,.37,z,1.11,.09,1.16)
 let g=group(s,x,.38,z)
 for(let j=-1;j<=1;j++){
 cyl(g,0x76ad35,j*.29,.39,0,.051,.8)
 for(let k of [-1,1]){let leaf=mesh(g,rock,0x8dd347,j*.29,.45,k*.13,.088,.24,.074);leaf.rotation.x=k*.72}
 mesh(g,rock,0xffab26,j*.29,.83,0,.15,.2,.16)}
 batch(g);plots.push({g,growth:.14*i,planted:true})}
batch(sheds)
function harvest(){
 let n=0;for(let p of plots)if(p.growth>=1){n++;p.growth=0;p.planted=false}
 food+=n;if(n&&scenario!=='launch')toast('Harvested '+n+(n===1?' meal':' meals'))
}
function eat(){if(food>0&&hunger<100){food--;hunger=Math.min(100,hunger+30);toast('Meal consumed')}else toast(food?'Already full':'No food in storage')}
function seedPlot(){for(let p of plots)p.planted=true}
function blueprint(){
 let plan=fleetPlan||JSON.parse(stamp())
 return plan.filter(a=>![5,10,11].includes(a[3]))
}
function order(){
 let role=[0,1].find(k=>fleet.filter(f=>f.role===k).length<orders[k])
 if(role===undefined)return
 let plan=blueprint(),price=Math.max(8,Math.ceil(plan.length*.72))
 if(stock<price||!plan.some(a=>a[3]===1)||!plan.some(a=>a[3]===2))return
 let root=group(s);root.position.copy(dock);let c=vec()
 for(let p of plan)c.add(vec(...p.slice(0,3)))
 c.divideScalar(plan.length)
 root.scale.setScalar(.68)
 stock-=price;building={root,plan,price,c,role,index:0,at:0}
}
function scrap(m){
 let center=m.position.clone()
 for(let i=0;i<11;i++){
 let o=mesh(s,rock,i%2?orange:dark,...center.toArray(),.27,.27,.27)
 bits.push({o,v:vec(rand()-.5,rand()-.3,rand()-.5).multiplyScalar(12),t:1.6})}
 s.remove(m)
}
function finishShip(){
 let {root,plan,role}=building
 const groupMass=plan.reduce((n,p)=>n+mass[p[3]],0)
 fleet.push({m:root,role,life:3+Math.ceil(plan.length/9),load:0,until:0,vel:vec(),guns:plan.filter(p=>p[3]===9).length,capacity:12+2*plan.filter(p=>p[3]===0).length,speed:T.MathUtils.clamp(3000*plan.filter(p=>p[3]===2).length/groupMass,34,165)})
 building=null
}
function resetFleet(){
 for(let f of [...fleet,...bits])s.remove(f.m||f.o)
 if(building)s.remove(building.root)
 building=null;fleet.length=bits.length=0;stock=110;food=3;hunger=95;losses=0;deliveredOre=0
 for(let [i,p] of plots.entries()){p.planted=true;p.growth=i*.14}
}
function colony(dt){
 if(running){
 hunger=Math.max(0,hunger-dt*.42)
 if(autoeat&&hunger<58&&food)eat()
 if(!hunger)life-=dt*6
 if(autoBuild&&!building&&scenario!=='launch')order()
 if(building&&crew[2].position.distanceTo(dock)<5&&(building.at-=dt)<=0){
 let b=building,[x,y,z,k,d]=b.plan[b.index],o=parts[k].clone()
 o.position.set(x,y,z).sub(b.c);o.quaternion.setFromUnitVectors(front,axes[d]);b.root.add(o)
 b.index++;b.at=Math.max(.035,5/b.plan.length)
 if(b.index>=b.plan.length)finishShip()
 }
 }
 for(let p of plots){
 if(running&&p.planted)p.growth=Math.min(1,p.growth+dt/32)
 p.g.scale.y=.05+p.growth*.95;p.g.visible=p.planted}
 let ready=plots.find(p=>p.growth>=1)
 for(let [i,g] of crew.entries()){
 let a=planetTime*(1+i*.2)+i*pi,goal=dock.clone().add(vec(Math.cos(a)*2.35,Math.sin(a*2)*.5,Math.sin(a)*2.35))
 if(i===2){goal.set(-6,.49,2+Math.sin(a*.42)*1.6)
 if(running&&autofarm&&ready){goal.copy(ready.g.position).add(vec(0,.2,.7));if(g.position.distanceTo(goal)<.8){harvest();seedPlot()}}
 else if(building)goal.set(-7,.54,-3+Math.sin(a)*1.4)}
 else if(building)goal.y=2.6+building.index/building.plan.length*1.35
 g.position.lerp(goal,Math.min(1,dt*(i===2?1.1:3)));g.lookAt(i===2?goal:dock)
 let ray=beams[i],weld=building?.root.children.at(-1);ray.visible=!!weld
 if(weld){let v=weld.position.clone().multiplyScalar(.68).add(dock);ray.geometry.setFromPoints([g.position,v]);g.lookAt(v)}
 }
 for(let f of fleet.slice()){
 let p=f.m.position
 if(f.life<=0){scrap(f.m);fleet.splice(fleet.indexOf(f),1);losses++;continue}
 let enemy=invaders.reduce((best,e)=>!best||e.m.position.distanceTo(p)<best.m.position.distanceTo(p)?e:best,null)
 let goal=dock.clone().add(vec(0,7,0)),dest=bodies[route]
 let mine=tv(dest.b.position).add(home.base.clone().sub(tv(dest.b.position)).normalize().multiplyScalar(dest.r+46))
 if(!f.role){
 if(!f.load){goal=mine;if(p.distanceTo(goal)<16)f.load=f.capacity}
 else if(p.distanceTo(goal)<17){stock+=f.load;deliveredOre+=f.load;f.load=0}
 }else{
 let leader=fleet.find(x=>!x.role)
 goal=leader?leader.m.position.clone().add(vec(7,4,8)):mine
 if(enemy&&enemy.m.position.distanceTo(p)<300)goal=enemy.m.position.clone().add(vec(0,8,18))}
 if(enemy&&f.guns&&enemy.m.position.distanceTo(p)<135&&simTime>f.until){
 let lead=enemy.m.position.clone().addScaledVector(enemy.vel,enemy.m.position.distanceTo(p)/196)
 firePulse(p,lead.sub(p).normalize(),false,f);f.until=simTime+1.12/Math.min(4,f.guns)}
 let delta=goal.sub(p),dv=delta.clone().multiplyScalar(1.5).clampLength(0,f.speed*(f.role?1.22:1))
 f.vel.lerp(dv,Math.min(1,dt*2.6))
 if(f.vel.length()>1)f.m.lookAt(p.clone().sub(f.vel))
 p.addScaledVector(f.vel,dt)
 for(let a of bodies){let q=tv(a.b.position),v=p.clone().sub(q);if(v.length()<a.r+3)p.copy(q).add(v.normalize().multiplyScalar(a.r+3))}
 }
 for(let b of bits.slice()){b.o.position.addScaledVector(b.v,dt);b.o.rotation.x+=dt*7;if((b.t-=dt)<0){s.remove(b.o);bits.splice(bits.indexOf(b),1)}}
}
function colonyPanel(){
 let el=$('colony')
 el.innerHTML='<b>COLONY / DOCK 01</b><h2>Shipyard</h2><p>Run starts construction. Haulers return ore and escorts engage nearby patrols. New orders replace losses up to the fleet targets.</p>'
 let line=document.createElement('p');line.id='resources';el.append(line)
 function btn(label,act){
 let b=document.createElement('button');b.textContent=label;b.onclick=()=>{act();colonyPanel()};el.append(b)}
 if(scenario==='launch'){
 el.querySelector('b').textContent='SHARED ORBIT'
 el.querySelector('p').textContent='Copy the ship you are piloting. Your crew supplies iron, steel and a CPU. Haulers return ore to the islands. Install drills with U beside a vein. Escorts defend this route.'
 line.id='sharedResources'
 if(!orbitActive){line.textContent='Waiting for the orbital link…';btn('Close · K',()=>el.hidden=true);return}
 el.refreshFreight=freightBoard(el,spaceID,m=>spaceSend({op:'freight',...m}),kind=>{
 if(!piloting)return toast('Board your ship with F first')
 const here=tv(ship.position)
 const targets=kind===4?oreBodies.filter(r=>r.left).map(crystalTarget):veins.filter(r=>r.kind===kind&&r.left&&r.owner<0).map(r=>({b:r.body.b,r:r.body.r,name:r.body.name+' · '+minerals[kind],vein:r}))
 const nearest=targets.sort((a,b)=>here.distanceTo(a.b.position)-here.distanceTo(b.b.position))[0]
 if(!nearest)return toast('No open deposits · check drill routes')
 el.hidden=true;navigate(nearest,kind===4)
 })
 el.refreshFreight(sharedYard?.freight)
 let cells=[...map.values()].filter(p=>piloting&&p.b===ship)
 let cost=document.createElement('p');cost.textContent=cells.length?'Each ship · '+Math.ceil(dryMass/36)+' iron · '+Math.ceil(cells.length/32)+' steel · 1 CPU':'F · Pilot a build first';el.append(cost)
 for(const r of veins)if(r.owner===myCrew){
 btn('',()=>freightNode=r.i+oreBodies.length)
 el.lastElementChild.id='mine-'+r.i
 el.lastElementChild.textContent=r.body.name+' · '+minerals[r.kind]}

 btn(freightNode>=oreBodies.length?'Switch to asteroid':('Rock '+(freightNode+1)+' · '+(oreBodies[freightNode]?.g.visible?'ready':'empty')),()=>freightNode=freightNode>=oreBodies.length?0:(freightNode+1)%oreBodies.length)
 btn('Nearest deposit',()=>{let here=piloting?core.m.position:eye
 let first=oreBodies.filter(o=>o.g.visible).sort((a,b)=>a.g.position.distanceTo(here)-b.g.position.distanceTo(here))[0]
 const drill=veins.filter(r=>r.owner===myCrew).map(r=>({r,d:tv(r.body.b.position).add(r.g.position).distanceTo(here)})).sort((a,b)=>a.d-b.d)[0]
 if(drill&&(!first||drill.d<first.g.position.distanceTo(here)))freightNode=oreBodies.length+drill.r.i
 else if(first)freightNode=oreBodies.indexOf(first)})
 const destination=node=>{
 const vein=veins[node-oreBodies.length]
 return vein?vein.body.name+' · '+minerals[vein.kind]:'Crystal '+(node+1)}
 const target=document.createElement('h3');target.textContent='Route to '+destination(freightNode);el.append(target)
 for(const [id,node,load] of sharedYard?.haulers||[])if(node!==freightNode){
 const label='Reassign #'+(-id)+' from '+destination(node)
 btn(label+(load?' after delivery':''),()=>spaceSend({op:'reroute',id,node:freightNode}))
 el.lastElementChild.id='assign'+id;el.lastElementChild.dataset.label=label
 }
 for(let role of ['cargo','guard'])btn(role==='cargo'?'Build hauler':'Build escort',()=>orderShip(role))
 el.refreshShipOrders=shipOrders(el,spaceID,m=>{
 if(m.cancel)return spaceSend(m)
 if(!piloting||confirmedHull!==publication||published!==ship)return toast('Wait for the current ship to connect')
 spaceSend({...m,node:freightNode,version:confirmedHull})
 },cells.length?{cost:Math.ceil(dryMass/36),steel:Math.ceil(cells.length/32),guns:cells.some(p=>p.k===9)}:null)
 el.refreshShipOrders(sharedYard?.schedule)
 btn('Toggle automatic replacement',()=>spaceSend({op:'replace',enabled:!sharedYard?.replace}))
 el.lastElementChild.id='replaceFleet'
 btn('Auto-prospect '+(sharedYard?.belt?.auto?'ON':'OFF'),()=>spaceSend({op:'prospect',enabled:!sharedYard?.belt?.auto}))
 el.lastElementChild.id='prospect'
 const hint=document.createElement('p')
 hint.textContent='When a rock runs dry, send free haulers to unassigned crystals. Escorts follow the last hauler.'
 el.append(hint)
 const report=document.createElement('div');report.id='beltReport';el.append(report)
 beltReport(report,sharedYard?.belt)
 }else{
 btn('Auto-build '+(autoBuild?'on':'off'),()=>autoBuild=!autoBuild)
 btn('Route · '+bodies[route].name,()=>route=route%(planets.length-1)+1)
 for(let i of [0,1]){btn((i?'Escorts ':'Haulers ')+orders[i]+'  +',()=>orders[i]=Math.min(8,orders[i]+1));btn('−',()=>orders[i]=Math.max(0,orders[i]-1))}
 }
 btn('Harvest',harvest);btn('Plant',seedPlot);btn('Robot farm '+(autofarm?'on':'off'),()=>autofarm=!autofarm);btn('Auto-eat '+(autoeat?'on':'off'),()=>autoeat=!autoeat);btn('Eat · N',eat)
 btn(raid?'Stop raids':scenario==='launch'?'Local raid practice':'Start raid',()=>{if(!running)start();raid=!raid;raidDelay=1})
 el.insertAdjacentHTML('beforeend','<h2>Blueprints</h2><p>Save the pad, load it for editing, or send a design to the shipyard. Loading resets the simulation. Z undoes the load.</p>')
 for(let i=0;i<3;i++){
 let plan=library[i]
 btn('Save '+(i+1),()=>{if(!plan||confirm('Replace slot '+(i+1)+'?')){library[i]=JSON.parse(stamp());try{localStorage.setItem('rw-plans',JSON.stringify(library))}catch{toast('Storage unavailable')}}})
 if(plan){btn('Load · '+plan.length,()=>{if(running)stop();record();loadPlan(JSON.stringify(plan));homeView();el.hidden=true});if(scenario!=='launch')btn('Build '+(i+1),()=>{fleetPlan=plan;chosen=i+1;autoBuild=true})}}
 if(scenario!=='launch')btn('Use current pad',()=>{fleetPlan=null;chosen=0});btn('Close · K',()=>el.hidden=true)
}
function openColony(){document.exitPointerLock?.();$('colony').hidden=!$('colony').hidden;keys.clear();colonyPanel()}

let wiring=false,wireFrom=null,netTime=0,wireLines=[],life=100,score=0,nextShot=0,raid=false,raidDelay=12,hitAt=-10
const invaders=[],bolts=[]
function wireView(){
 for(let l of wireLines){s.remove(l);l.geometry.dispose();l.material.dispose()}
 wireLines=[]
 for(let p of map.values())for(let id of p.inputs||[]){
 let src=map.get(id);if(!src)continue
 let l=new T.Line(new T.BufferGeometry().setFromPoints([src.m.position,p.m.position]),new T.LineBasicMaterial({color:cyan,depthTest:false,transparent:true}))
 l.renderOrder=90;l.from=src;l.to=p;s.add(l);wireLines.push(l)}
}
function logic(){
 for(let p of map.values()){
 if(p.k===16)p.aux=aux
 p.state=evaluateGate(p,p.inputs.map(id=>!!map.get(id)?.out),sw,simTime,enabled(p))
 }
 for(let p of map.values())p.out=!!p.state
}
function alienShape(m,r){
 mesh(m,rock,0x46264d,0,0,0,1,.74,.78)
 mesh(m,rock,0xdc4462,0,.37,0,.94,.42,.76)
 box(m,0xffe75b,0,.1,.7,1.12,.2,.16)
 for(let j of [-1,1]){
 box(m,0x392948,j*1.11,0,0,.55,.5,1.7)
 box(m,0xff4c59,j*1.11,.06,.87,.42,.3,.08)
 box(m,0xd261bb,j*.85,.62,0,.18,1,.14).rotation.z=-j*.6}
 batch(m);m.scale.setScalar(r)
}
function alien(a,i,attack=false){
 let m=group(s);alienShape(m,attack?1.4:1.9)
 let offset=attack?vec(i*7-7,9,-59):home.base.clone().sub(a.base).normalize().multiplyScalar(a.r+40).add(vec((i-2)*19,18*Math.sin(i),0))
 m.position.copy(a.b.position).add(offset)
 invaders.push({a,i,m,attack,life:attack?2:3,until:simTime+1,offset,vel:vec()})
}
function resetCombat(){
 for(let q of [...bolts,...invaders])s.remove(q.m)
 invaders.length=bolts.length=0;life=100;score=0;raid=false;raidDelay=12;nextShot=0;hitAt=-10
 if(scenario!=='launch')for(let a of planets.slice(1))for(let i=0;i<5;i++)alien(a,i)
}
function firePulse(origin,dir,hostile=false,owner=null){
 let m=mesh(s,rock,hostile?0xff3655:0x31ffff,...origin.toArray(),.135,.135,.93)
 m.quaternion.setFromUnitVectors(front,dir)
 bolts.push({m,hostile,owner,vel:dir.clone().multiplyScalar(hostile?32:196),t:hostile?4:2.2})
}
function clearShot(center,m){
 const body=planets[m.world+1]
 return !body||!hitSegment(center,m.to,tv(body.b.position),body.r-.5)
}
function closePatrol(center){
 if(tracked){
 if(tracked.to.distanceToSquared(center)<295**2&&clearShot(center,tracked))return tracked
 releaseCamera()
 }
 let nearest=null,range=295
 for(const m of remoteShips.values())if(m.patrol){
 const d=m.to.distanceTo(center)
 if(d<range&&clearShot(center,m)){range=d;nearest=m}}
 return nearest
}
function shoot(target=null,auto=false){
 if(!running||simTime<nextShot||!$('menu').hidden)return
 const center=piloting?core.m.position:eye
 if(overhead&&!target&&auto)target=closePatrol(center)
 if(overhead&&!target)return
 const dir=target?target.to.clone().sub(center).normalize():aim
 if(orbitActive)sendPosition(center)
 let guns=piloting?[...map.values()].filter(p=>p.k===9&&p.b===ship):[]
 if(piloting&&!guns.length){toast('Mount a Cannon on your ship');return}
 spaceSend({op:'salvo',patrol:target?.idTag,dx:dir.x,dy:dir.y,dz:dir.z});nextShot=simTime+(piloting?.23:.26)
 if(piloting)for(let p of guns){
 let origin=p.m.position.clone().addScaledVector(dir,1)
 firePulse(origin,(target?target.to.clone():eye.clone().addScaledVector(dir,85)).sub(origin).normalize(),false,ship)
 ship.applyImpulse(cv(dir.clone().multiplyScalar(-8)),cv(origin.sub(tv(ship.position))))}
 else firePulse(eye.clone().addScaledVector(dir,.52),dir)
}
function hitSegment(a,b,p,r){
 let ab=b.clone().sub(a),d=p.clone().sub(a).dot(ab)/Math.max(1e-8,ab.lengthSq())
 return a.clone().addScaledVector(ab,T.MathUtils.clamp(d,0,1)).distanceToSquared(p)<r*r
}
function battle(dt){
 if(raid&&(raidDelay-=dt)<=0){for(let i=0;i<3;i++)alien(home,i,true);raidDelay=24}
 let player=piloting?core.m.position:eye
 if(simTime-hitAt>6)life=Math.min(100,life+dt*3)
 for(let a of invaders){
 let p=a.m.position,prey=player
 for(let f of fleet)if(p.distanceTo(f.m.position)<p.distanceTo(prey))prey=f.m.position
 let d=prey.distanceTo(p),v=prey.clone().sub(p).normalize(),goal=tv(a.a.b.position).add(a.offset)
 if(d<390||a.attack){
 let side=v.clone().cross(normal).normalize().multiplyScalar(Math.sin(simTime*1.2+a.i)*6)
 a.vel.lerp(v.clone().multiplyScalar(T.MathUtils.clamp((d-31)*.8,-10,18)).add(side),dt*2)
 if(d<90&&a.until<simTime){a.until=simTime+2.3+rand()*.98;firePulse(p.clone(),v,true)}
 }else a.vel.lerp(goal.sub(p).clampLength(0,22),dt*3)
 p.addScaledVector(a.vel,dt)
 let q=tv(a.a.b.position),n=p.clone().sub(q)
 if(n.length()<a.a.r+4)p.copy(q).add(n.normalize().multiplyScalar(a.a.r+4))
 a.m.lookAt(prey)
 }
 for(let b of bolts.slice()){
 let p=b.m.position,start=p.clone(),end=p.clone().addScaledVector(b.vel,dt),gone=false
 b.vel.addScaledVector(gravity(p),dt*.12)
 for(let x of map.values()){
 if(x.b===b.owner||!hitSegment(start,end,x.m.position,.6))continue
 if(b.hostile&&piloting&&x.b===ship){life-=9;hitAt=simTime}
 if(x.b.mass)x.b.applyImpulse(cv(b.vel.clone().multiplyScalar(.1)),cv(end.clone().sub(tv(x.b.position))))
 gone=true;break}
 if(!gone&&b.hostile)for(let f of fleet)if(hitSegment(start,end,f.m.position,2.25)){f.life--;gone=true;break}
 if(!gone&&b.hostile&&hitSegment(start,end,player,piloting?1.65:1)){life-=9;hitAt=simTime;gone=true}
 if(!gone&&!b.hostile)for(let a of invaders)if(hitSegment(start,end,a.m.position,2.45)){
 gone=true;if(--a.life<=0){scrap(a.m);invaders.splice(invaders.indexOf(a),1);score++;toast('Interceptor down · '+score)}break}
 if(!gone)for(let a of bodies)if(end.distanceTo(a.b.position)<a.r){gone=true;break}
 p.copy(end)
 if(gone||(b.t-=dt)<0){s.remove(b.m);bolts.splice(bolts.indexOf(b),1)}
 }
 if(life<=0){stop();toast('Hull breached · Blueprint restored')}
}

 let running=false,piloting=false,jet=false,overhead=false,tool=0,dir=0,channel=0,auxSelect=false,aux=false,reverse=false,sw=false,seen=false,brake=false,simTime=0
 const eye=vec(5.7,2.25,6.9),vel=vec(),normal=up.clone(),aim=vec(-.73,-.056,-1).normalize(),target=vec(0,1,0)
 let tracked=null,leveling=false,shoulder=vec(),lean=vec(),followDistance=14
 let az=.53,elev=.75,zoom=14,down=null,pointer=new T.Vector2(),previewBlock,mark,core,ship,rootGroup,planetTime=0
 const hand=group(cam)
 s.add(cam)
 box(hand,black,0,-.065,0,.108,.17,.14)
 box(hand,orange,0,0,-.064,.15,.128,.36)
 box(hand,iron,0,0,-.23,.11,.105,.3)
 box(hand,cyan,0,.072,-.09,.055,.025,.163)
 cyl(hand,dark,0,0,-.38,.066,.12).rotation.x=pi/2
 batch(hand);hand.children[0].castShadow=false;hand.position.set(.32,-.245,-.46)
 const saveKey='ridge-workshop-'+sys+(scenario==='trail'||scenario==='diagnostics'||scenario==='defense'||scenario==='launch'?'_'+scenario:'')
 function stamp(){return JSON.stringify([...map.values()].map(p=>[p.x,p.y,p.z,p.k,p.d,p.ch,p.rev,p.inputs]))}
 function record(){history.push(stamp());if(history.length>70)history.shift()}
 function persist(){wireView();try{localStorage.setItem(saveKey,stamp())}catch{}}
 function put(x,y,z,k,d=0,ch=0,rev=false,inputs=[]){
 let id=[x,y,z].join();if(map.has(id))return
 let m=parts[k].clone();m.position.set(x,y+.5,z);m.quaternion.setFromUnitVectors(front,axes[d]);s.add(m)
 let p={x,y,z,k,d,ch,rev,m,id,inputs,out:false,buffer:[]};map.set(id,p);m.traverse(o=>o.userData.cell=id);return p}
 function loadPlan(text){wireFrom=null;
 for(let p of map.values())s.remove(p.m);map.clear()
 for(let a of JSON.parse(text))put(...a)
 persist()
 }
 function example(n){
 loadPlan('[]')
 if(n===0){
 for(let z=-2;z<=2;z++)for(let x=-1;x<=1;x++)if(Math.abs(x)+Math.max(-z,0)<3)put(x,1,z,z===2?2:0,z===2?2:0,z===2?4:0)
 put(0,2,-1,1);put(0,2,0,12);put(0,2,1,0)
 for(let j of [-1,1]){
 for(let z=0;z<=2;z++)put(j*2,1,z,z===2?2:0,2,z===2?4:0)
 put(j*2,2,2,0);put(j,2,-1,9,0,2);put(j,0,1,2,5,1);put(j,0,-1,2,5,1)}
 }else if(n===1){
 for(let z=-1;z<=1;z++)put(0,0,z,0)
 put(0,1,0,1)
 for(let x of [-1,1])for(let z of [-1,1])put(x,0,z,4,x>0?1:3,4,x<0)
 }else if(n===2){
 for(let x=-4;x<=3;x++)put(x,0,0,6,1)
 put(-4,0,1,5);put(-4,1,1,7,0);put(2,1,1,8,0)
 put(4,0,1,5);put(4,1,1,9,0,2,false,['2,1,1'])
 }else if(n>=5&&n<=12){
 for(const row of n===12?combinePlan():n===11?tipperPlan():n===10?twinPlan():n===9?reaperPlan():n===8?switchPlan():trailPlan(n-3))put(...row)
 }else if(n===13){
 for(const row of cranePlan())put(...row)
 }else if(n===3){
 put(0,0,0,5);put(0,1,0,3,4);for(let x=-3;x<=3;x++)put(x,2,0,x===3?13:0)
 }
 persist()
 }
 try{let old=localStorageSafe(saveKey);if(old!==null)loadPlan(old);else example(scenario==='trail'?5:0)}catch{example(scenario==='trail'?5:0)}
const xyz=p=>vec(p.x,p.y+.5,p.z),axis=p=>axes[p.d],neighbor=(p,v)=>map.get([p.x+v.x,p.y+v.y,p.z+v.z].join())
 const rotor=p=>[3,4,14,15].includes(p.k)
 function blocked(p,a){return loose.includes(p.k)||p.k===4||rotor(p)&&axis(p).equals(a)}
 function start(){
 if(!map.size)return toast('Place a block first')
 running=true;wiring=false;wireFrom=null;simTime=0;netTime=0;resetCombat();resetFleet();sw=false;aux=false;seen=false;core=null;ship=null;hideGhost()
 const hoist=[...map.values()].some(p=>p.k===14)?roverSpec(JSON.parse(stamp()))?.bed:null
 for(let p of map.values()){p.hoist=hoist?.key===p.id;p.servo=servoAngle(p);p.angle=p.goal=p.stall=0;p.b=null;p.out=false;p.buffer=[];p.next=0;p.joint=null;p.wheelSpeed=0;p.slide=null;if(p.k===1&&!core)core=p}
 for(let p of map.values()){
 if(p.b)continue
 let list=[p],sum=0,c=vec(),fixed=false;p.b=true
 for(let t of list){
 sum+=mass[t.k];c.addScaledVector(xyz(t),mass[t.k]);fixed||=t.k===5
 for(let a of axes){
 let n=neighbor(t,a);if(!n||n.b||blocked(t,a)||blocked(n,a.clone().negate()))continue
 n.b=true;list.push(n)}}
 c.divideScalar(sum)
 let b=new C.Body({mass:fixed?0:sum,position:cv(c.clone().addScaledVector(up,[...map.values()].some(t=>t.k===4&&t.y===0)&&!fixed?.14:0)),linearDamping:.055,angularDamping:.32})
 for(let t of list){
 let off=xyz(t).sub(c),shape=new C.Box(new C.Vec3(.49,.49,.49))
 if(t.k===4)shape=new C.Cylinder(.62,.62,.72,20)
 if(t.k===11)shape=new C.Sphere(.44)
 if(t.k===6){shape=new C.Box(new C.Vec3(.49,.36,.49));off.y-=.13}
 if(t.k===15)shape=new C.Box(new C.Vec3(.24,.24,.24))
 let q=new C.Quaternion()
 if(t.k===4)q.setFromVectors(cv(up),cv(axis(t)))
 b.addShape(shape,cv(off),q)
 t.b=b;t.offset=xyz(t).sub(c);t.rest=t.m.quaternion.clone()
 }
 sim.addBody(b);items.push(b)
 }
 if(core){ship=core.b;dryMass=ship.mass;setLoad(payload)}
 for(let p of map.values())if(rotor(p)){
 let a=axis(p),wheel=p.k===4
 let n=neighbor(p,a.clone().multiplyScalar(wheel?-1:1))
 if(!n||p.b===n.b||(!p.b.mass&&!n.b.mass))continue
 let base=wheel?n.b:p.b,end=wheel?p.b:n.b,loc=tv(p.b.position).add(p.offset).addScaledVector(a,wheel?-.5:.5)
 if(p.k===15){
 const mode=springModes[p.ch]?p.ch:0
 if(mode){
 p.slide=new Slide(base,end,p,n,a)
 sim.addConstraint(p.slide);hinges.push(p.slide)}
 let sp=new C.Spring(base,end,{restLength:1,stiffness:[185,300,580,1100,2400][mode],damping:[11,53,76,105,210][mode],localAnchorA:cv(p.offset),localAnchorB:cv(n.offset)})
 links.push(sp);continue}
 let h=new C.HingeConstraint(base,end,{pivotA:cv(loc.clone().sub(tv(base.position))),pivotB:cv(loc.clone().sub(tv(end.position))),axisA:cv(a),axisB:cv(a),collideConnected:!!p.servo,maxForce:2e5})
 if(p.k!==14||p.servo){h.enableMotor();h.setMotorMaxForce(p.servo?1400:wheel?40:145)}
 p.joint=h;sim.addConstraint(h);hinges.push(h)
 }
 ui()
 }
 function stop(){
 if(orbitActive)spaceSend({op:'abandon'})
 releaseCamera(true)
 hold=null;trip=null;flightMode='assist';running=false;piloting=false;ship=null;resetCombat();resetFleet();core=null
 for(let h of hinges)sim.removeConstraint(h)
 for(let b of items)sim.removeBody(b)
 for(let f of flying){sim.removeBody(f.b);s.remove(f.m)}
 hinges.length=items.length=flying.length=links.length=0
 for(let p of map.values()){p.b=null;p.slide=null;p.m.scale.z=1;p.m.position.copy(xyz(p));p.m.quaternion.setFromUnitVectors(front,axis(p))}
 homeView();ui()
 }
 function homeView(){eye.set(5.7,2.25,6.9);vel.set(0,0,0);normal.copy(up);aim.set(-.73,-.056,-1).normalize();target.set(0,1,0);jet=false;az=.53;elev=.75;zoom=14}
 function pos(p){return p.offset.clone().applyQuaternion(p.b.quaternion).add(tv(p.b.position))}
 function direction(p){return axis(p).clone().applyQuaternion(p.b.quaternion)}
 // The same time law moves the visible planet, collider and preview.
 function trackAt(a,seconds){
 if(!a.rate)return a.base.clone()
 let angle=a.rate*seconds,c=Math.cos(angle),s=Math.sin(angle)
 let x=a.focus?.x||0
 return vec(x+(a.base.x-x)*c+a.base.z*s,a.base.y,a.base.z*c-(a.base.x-x)*s)}
 function field(r,seconds){
 // Blend into a planet-relative two-body orbit near the surface. Include
 // the planet's translation acceleration so satellites follow their primary.
 const g=vec(),local=vec()
 let blend=0
 for(let a of planets){
 let center=trackAt(a,seconds),d=center.clone().sub(r),radius=Math.max(a.r,d.length())
 d.normalize().multiplyScalar(9.81*(a.r/radius)**2);g.add(d)
 let influence=1-T.MathUtils.smoothstep(radius/a.r,1.65,2.25)
 if(influence>blend){
 blend=influence;local.copy(d)
 local.x-=(center.x-(a.focus?.x||0))*a.rate*a.rate;local.z-=center.z*a.rate*a.rate}}
 return g.lerp(local,blend)}
 function orbitalState(r,v){
 let planet=planets.reduce((a,b)=>r.distanceToSquared(a.b.position)/a.r**2<r.distanceToSquared(b.b.position)/b.r**2?a:b)
 let axis=r.clone().sub(tv(planet.b.position)),radius=axis.length()
 axis.normalize()
 let relative=v.clone().sub(tv(planet.b.velocity)),climb=relative.dot(axis)
 let side=relative.addScaledVector(axis,-climb)
 let circular=Math.sqrt(9.81*planet.r**2/Math.max(1,radius))
 return {planet,axis,side,climb,circular,height:radius-planet.r}}
 function forecast(r,v,time,period){
 let points=[r.clone()],dt=Math.min(.5,period/180),impact=null
 for(let i=1;i<=180;i++){
 v.addScaledVector(field(r,time),dt*.5);r.addScaledVector(v,dt);time+=dt
 v.addScaledVector(field(r,time),dt*.5);points.push(r.clone())
 let ground=planets.find(a=>trackAt(a,time).distanceTo(r)<a.r+1)
 if(ground){impact=ground.name;break}}
 return {points,impact}}
 function gravity(r){
 return field(r,planetTime)
 }
 function nearest(r){
 let near=home,d=Infinity
 for(let a of bodies){let z=r.distanceTo(a.b.position)-a.r;if(z<d){near=a;d=z}}
 for(const a of oreBodies)if(a.g.visible){
 const gap=r.distanceTo(a.b.position)-a.r.r
 if(gap<60&&gap<d){near=a.reference;d=gap}
 }
 return [near,d]
 }
 function emitPart(p){
 if(flying.length>=90)return
 let gun=p.k===9,a=direction(p),r=pos(p).addScaledVector(a,gun?1.36:1.03)
 if(!gun&&flying.some(f=>r.distanceTo(f.b.position)<.74))return
 let b=new C.Body({mass:gun?.8:2,position:cv(r),shape:new C.Sphere(gun?.16:.34)})
 b.velocity.copy(p.b.velocity);let impulse=a.clone().multiplyScalar(gun?29:1.5)
 b.applyImpulse(cv(impulse));if(p.b.mass)p.b.applyImpulse(cv(impulse.negate()),cv(r.sub(tv(p.b.position))))
 let m=mesh(s,rock,gun?yellow:orange,0,0,0,gun?.17:.36,gun?.17:.36,gun?.17:.36)
 sim.addBody(b);flying.push({m,b,t:gun?5:18})
 }
 function enabled(p){if(p.servo)return sw;return [true,sw,seen,simTime%2<.65,keys.has('arrowup'),keys.has('arrowdown'),keys.has('arrowleft'),keys.has('arrowright')][p.ch]}
 let flightMode='assist',traceAt=0,traceInfo=''
 const trace=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:cyan,transparent:true,opacity:.92}))
 trace.visible=false;trace.frustumCulled=false;s.add(trace)
 function flightSetting(mode){
 if(!piloting)return
 if(mode==='circle'&&orbitalState(tv(ship.position),tv(ship.velocity)).height<25)return toast('Climb at least 25 m above the planet')
 flightMode=mode;traceAt=0;ui()}
 function plotFlight(t){
 trace.visible=piloting&&flightMode!=='assist'
 if(!trace.visible||t<traceAt)return
 traceAt=t+250
 let r=tv(ship.position),v=tv(ship.velocity),a=orbitalState(r,v)
 let prediction=forecast(r,v,planetTime,2*pi*(a.height+a.planet.r)/a.circular)
 let path=prediction.points
 trace.geometry.dispose();trace.geometry=new T.BufferGeometry().setFromPoints(path)
 trace.material.color.set(prediction.impact?orange:cyan)
 traceInfo=a.planet.name+' · sideways '+a.side.length().toFixed(1)+' / '+a.circular.toFixed(1)+' m/s · climb '+a.climb.toFixed(1)+' m/s'
 if(prediction.impact)traceInfo+=' · path meets '+prediction.impact
 }
 function alignClock(seconds){
 // Carry nearby objects along with their primary after a hidden tab or network pause.
 for(let a of planets.slice(1)){
 const old=tv(a.b.position),next=trackAt(a,seconds),move=next.clone().sub(old)
 const deltaV=vec(a.rate*move.z,0,-a.rate*move.x)
 for(let b of [...items,...flying.map(f=>f.b)])if(b.mass&&old.distanceTo(b.position)<a.r*1.65){
 b.position.vadd(cv(move),b.position);b.velocity.vadd(cv(deltaV),b.velocity);b.aabbNeedsUpdate=true}
 if(eye.distanceTo(old)<a.r*1.65){eye.add(move);vel.add(deltaV)}
 a.b.position.copy(next);a.b.aabbNeedsUpdate=true;a.g.position.copy(next)
 }
 planetTime=seconds;positionBelt(seconds)
 }
 let trip=null,hold=null
 function thrustBudget(units){
 const engines=[...map.values()].filter(p=>p.b===ship&&p.k===2).length
 return engines*500/(dryMass+6*units)
 }
 function crystalTarget(deposit){
 return {name:'Crystal '+(oreBodies.indexOf(deposit)+1),b:deposit.b,r:deposit.r.r,crystal:true,deposit}
 }
 function navigate(body,sortie=false){
 if(!piloting)return toast('Pilot a ship with F first')
 releaseCamera()
 flightSetting('assist');keys.clear()
 if(sortie&&(!orbitActive||!body.deposit?.left))return toast('Deposit unavailable · reopen the chart')
 if(sortie&&(!confirmedHull||published!==ship||confirmedHull!==publication))return toast('Wait for a shared hull · check Core, engines and 384-part limit')
 if(sortie&&payload>=capacity)return toast('Hold full · choose Juniper first')
 if(sortie&&thrustBudget(Math.min(capacity,payload+body.deposit.left))<=9.81)
 return toast('Too heavy to hover on return · fit more engines or remove weight')
 if(body===home&&payload&&thrustBudget(payload)<=9.81)return toast('Too heavy to hover · refit at the workshop')
 trip={body,stage:0,sortie,delivery:body===home&&payload>0}
 if(!overhead)changeView()
 toast('Heading to '+body.name+' · steer to cancel')
 }
 function formUp(id,m,name){
 const r=tv(ship.position)
 if(remoteShips.get(id)!==m||!m.ready||m.crew!==myCrew||m.to.distanceTo(r)>260)return toast('Ship out of formation range')
 const own=1+Math.max(0,...[...map.values()].filter(p=>p.b===ship).map(p=>Math.hypot(p.x-core.x,p.y-core.y,p.z-core.z)))
 const spacing=Math.max(24,own+m.radius+10)
 const offset=r.sub(m.to)
 offset.y=0
 if(offset.lengthSq()<1)offset.x=1
 offset.setLength(spacing);offset.y=9
 releaseCamera();flightSetting('assist');keys.clear()
 trip={body:{name},wing:m,id,offset}
 if(!overhead)changeView()
 }
 function guidance(r,limit){
 if(trip.wing){
 const {wing,id,offset}=trip
 if(remoteShips.get(id)!==wing||!wing.ready||wing.crew!==myCrew||performance.now()-wing.received>1200||r.distanceTo(wing.to)>340){
 trip=null;toast('Formation lost · manual control');return vec()
 }
 const correction=wing.to.clone().add(offset).sub(r)
 const cap=Math.min(54,Math.sqrt(Math.max(0,limit)*correction.length()))
 const desired=correction.clampLength(0,cap).add(wing.speed)
 // Keep a clearance above the curved ground, including on descent.
 const [near,height]=nearest(r)
 if(height<18){
 const axis=r.clone().sub(tv(near.b.position)).normalize()
 const inward=desired.clone().sub(tv(near.b.velocity)).dot(axis)
 desired.addScaledVector(axis,Math.max(0,8-height-inward))
 }
 return desired.clampLength(0,cruiseLimit)
 }
 const {body,stage,sortie}=trip
 if(sortie&&(!confirmedHull||confirmedHull!==publication||published!==ship)){trip=null;toast('Hull changed · mining trip stopped');return vec()}
 if(!sortie&&body.deposit&&!body.deposit.left){trip=null;toast('Deposit depleted');return vec()}
 if(sortie&&body.deposit&&(payload>=capacity||!body.deposit.left)){
 if(!payload){trip=null;toast('Deposit empty · choose another crystal');return vec()}
 trip={body:home,stage:0,sortie:true}
 toast('Returning to Juniper · '+contents)
 return guidance(r,limit)
 }
 const center=tv(body.b.position),velocity=tv(body.b.velocity)
 const goal=body.vein?center.clone().add(body.vein.g.position).addScaledVector(up,6):center.clone().addScaledVector(up,body.r+(body.crystal?15:6))
 // Travel above the asteroid belt. Match the destination velocity on approach.
 if(stage===0){goal.copy(r);goal.y=680;velocity.set(0,0,0);if(r.y>660)trip.stage++}
 else if(stage===1){goal.y=680;velocity.y=0;if(r.distanceTo(goal)<16)trip.stage++}
 const delta=goal.sub(r),distance=delta.length()
 if(stage>=2&&distance<1.5&&tv(ship.velocity).sub(velocity).length()<2){
 if(body.deposit)trip.stage=sortie?3:5
 else if((sortie||trip.delivery)&&payload)trip.stage=4
 else{
 const delivered=sortie||trip.delivery
 trip=null;if(!delivered)toast(body.name+(body.crystal?' · Y to mine':' · F to step outside'))
 }}
 // Reserve some thrust for course corrections and local gravity.
 const braking=Math.min(10.5,limit*.72)
 const speed=Math.min(distance*1.2,Math.sqrt(2*braking*distance),180)
 return delta.setLength(speed).add(velocity)
 }
 function destinations(){
 const el=$('atlas')
 if(!el.hidden){el.hidden=true;return}
 document.exitPointerLock?.();keys.clear()
 el.hidden=false;el.innerHTML='<b>SOLAR CHART</b><h2>Choose a destination</h2><p>Fly on engine power. WASD takes back control.</p>'
 const origin=piloting?tv(ship.position):eye
 if(payload){
 const receipt=document.createElement('p')
 receipt.textContent='Cargo · '+contents+' · '+payload*6+' kg · '+(piloting?'Choose Juniper to unload':'Board with F to carry this home')
 el.append(receipt)}
 el.updateWing=null
 if(piloting&&orbitActive){
 const list=document.createElement('div'),line=document.createElement('p'),buttons=new Map()
 line.textContent='Fly in formation · match speed and hold a side position. Steer to leave.'
 list.append(line);el.append(list)
 // A newly launched hauler may fly through the chart while it is open.
 // Keep each button in place while the distance changes.
 el.updateWing=()=>{
 const here=piloting?tv(ship.position):eye
 for(const [id,m] of remoteShips){
 if(!piloting||!m.ready||m.crew!==myCrew||m.to.distanceToSquared(here)>260**2)continue
 const name=(m.role==='cargo'?'Hauler':m.role==='guard'?'Escort':'Pilot')+' '+Math.abs(id)
 let b=buttons.get(m)
 if(!b){
 b=document.createElement('button')
 b.onclick=()=>{el.hidden=true;if(piloting)formUp(id,m,name)}
 buttons.set(m,b);list.append(b)
 }
 const label='Form up · '+name+' · '+Math.round(m.to.distanceTo(here))+' m'
 if(b.textContent!==label)b.textContent=label
 }
 for(const [m,b] of buttons)if(!piloting||!m.parent||!m.ready||m.crew!==myCrew||m.to.distanceToSquared(here)>260**2){b.remove();buttons.delete(m)}
 list.hidden=!buttons.size
 }
 el.updateWing()
 }
 const deposits=oreBodies.filter(a=>a.g.visible).map(crystalTarget)
 deposits.sort((a,b)=>origin.distanceTo(a.b.position)-a.r-origin.distanceTo(b.b.position)+b.r)
 const options=[...planets,...deposits]
 let automatic=false
 for(const body of options){
 if(body===deposits[0]){
 const line=document.createElement('p')
 line.textContent='Crystal belt · '+payload+'/'+capacity+' loaded · nearest first'
 if(piloting)line.textContent+=' · '+thrustBudget(capacity).toFixed(1)+' m/s² at full load'
 el.append(line)
 const label=document.createElement('label')
 label.className='sortie'
 label.innerHTML='<input type="checkbox" id="sortie"> Mine &amp; return to Juniper <small>One trip · WASD cancels</small>'
 label.firstElementChild.onchange=e=>{automatic=e.target.checked}
 el.append(label)
 }
 const button=document.createElement('button')
 button.textContent=body.name+(body===home&&payload?' · Deliver cargo':'')+(body.deposit?' · '+body.deposit.left+' left · '+body.b.velocity.length().toFixed(1)+' m/s':'')+(scenario==='launch'&&planets.indexOf(body)>1?' · Guarded':'')+(planets.indexOf(body)>0&&veins.length?' · '+minerals[veins[(planets.indexOf(body)-1)*3].kind]:'')+' · '+(Math.max(0,origin.distanceTo(body.b.position)-body.r)/1000).toFixed(2)+' km'
 button.onclick=()=>{el.hidden=true;navigate(body,automatic&&!!body.deposit)}
 el.append(button)}
 }
 function positionBelt(seconds){
 for(const {b,r,g} of oreBodies)if(r.path){
 placeRock(r,seconds)
 b.position.set(r.x,r.y,r.z);b.velocity.set(r.vx,r.vy,r.vz)
 b.aabbNeedsUpdate=true;g.position.copy(b.position)
 }
 }
 function tick(dt){
 positionBelt(planetTime)
 planetTime+=dt
 let trim=0
 if(clockTarget!==null){clockTarget+=dt;trim=T.MathUtils.clamp((clockTarget-planetTime)*dt*4,-.1*dt,.1*dt);planetTime+=trim}
 for(let a of bodies)if(a.rate){
 a.b.position.copy(trackAt(a,planetTime))
 let q=tv(a.b.position).sub(a.focus||home.base);a.b.velocity.set(a.rate*q.z,0,-a.rate*q.x)}
 simTime+=dt
 let vehicle=piloting&&ship,ref=vehicle?tv(ship.position):eye
 let [near,h]=nearest(ref),outward=ref.clone().sub(tv(near.b.position)).normalize()
 if(h<90&&near.r>40){
 let prev=normal.clone()
 normal.lerp(outward,Math.min(dt*4,1)).normalize()
 aim.applyQuaternion(new T.Quaternion().setFromUnitVectors(prev,normal)).normalize()}
 let right=aim.clone().cross(normal).normalize(),forward=normal.clone().cross(right).normalize()
 let walk=forward.clone().multiplyScalar(+keys.has('w')-keys.has('s')).addScaledVector(right,+keys.has('d')-keys.has('a'))
 let vertical=+keys.has(' ')-keys.has('c')
 if(!vehicle){
 // The jetpack cancels ordinary orbital velocity. Clock corrections are
 // extra planet displacement, independent of the player's velocity.
 if(trim&&near.rate&&near.r>40&&h<90)eye.addScaledVector(tv(near.b.velocity),trim)
 if(jet){
 let speed=keys.has('shift')?115:15
 if(speed===15&&scenario==='launch'&&h<22&&near!==home){
 const {d}=closestVein(eye)
 if(d<12)speed=Math.max(3,(d-3)*1.65)
 }
 let input=aim.clone().multiplyScalar(+keys.has('w')-keys.has('s')).addScaledVector(right,+keys.has('d')-keys.has('a')).addScaledVector(normal,vertical)
 vel.lerp(input.normalize().multiplyScalar(speed).add(tv(near.b.velocity)),1-Math.exp(-dt*4))
 }else{
 let fall=vel.dot(normal)
 vel.lerp(walk.normalize().multiplyScalar(keys.has('shift')?9:4.4).addScaledVector(normal,fall).add(tv(near.b.velocity)),1-Math.exp(-dt*13))
 vel.addScaledVector(gravity(eye),dt)
 if(h<1.85&&vertical>0)vel.addScaledVector(normal,5.7)
 }
 eye.addScaledVector(vel,dt)
 let height=eye.distanceTo(near.b.position)-near.r
 if(height<1.68){eye.addScaledVector(outward,1.68-height);vel.addScaledVector(outward,-Math.min(0,vel.dot(outward)))}
 if(Math.abs(eye.x)<7.6&&Math.abs(eye.z)<7.6&&eye.y<1.68&&eye.y>-.5){eye.y=1.68;vel.y=Math.max(vel.y,0)}
 for(let p of map.values()){
 let d=eye.clone().addScaledVector(normal,-.68).sub(p.m.position)
 if(d.lengthSq()>2.4)continue
 let q=p.m.quaternion.clone();d.applyQuaternion(q.clone().invert())
 let delta=d.clone().sub(d.clone().clampScalar(-.49,.49))
 if(delta.length()<.37&&delta.length()>.0001)eye.addScaledVector(delta.clone().normalize().applyQuaternion(q),.37-delta.length())
 }
 }
 if(running){
 for(let b of [...items,...flying.map(f=>f.b)])if(b.mass)b.force.vadd(cv(gravity(tv(b.position)).multiplyScalar(b.mass)),b.force)
 for(let link of links)link.applyForce()
 let movable=[...items.filter(b=>b.mass),...flying.map(f=>f.b)]
 seen=false
 for(let p of map.values())if(p.k===8){
 let r=pos(p).addScaledVector(direction(p),1.15)
 p.detect=movable.some(b=>b!==p.b&&r.distanceTo(b.position)<1.08)||invaders.some(a=>a.m.position.distanceTo(r)<12);if(p.detect)seen=true}
 if(simTime+1e-9>=netTime){logic();netTime+=.05}
 for(let p of map.values()){
 const interlock=p.k===4&&p.inputs.length&&p.ch===4
 let active=interlock?enabled(p):p.inputs.length?p.out:enabled(p)
 if(p.joint&&(p.k!==14||p.servo)){
 let speed=p.k===4?12:2.6
 if(p.k===4&&keys.has('arrowdown')){active=true;speed=-speed}
 if(p.k===4&&(keys.has('arrowleft')||keys.has('arrowright'))){active=true;speed=(keys.has('arrowleft')?1:-1)*axis(p).x*8}
 if(interlock&&!p.out)active=false
 let desired=active?(p.rev?-1:1)*speed:0
 if(p.k===4){
 // Limit motor acceleration so the tyres grip before reaching full speed.
 let step=(desired===0?12:6)*dt
 p.wheelSpeed+=T.MathUtils.clamp(desired-p.wheelSpeed,-step,step)
 desired=p.wheelSpeed}
 if(p.servo){
 // Project relative rotation onto the bearing in its parent's local frame.
 // A bounded motor leaves gravity, collisions and the reaction torque intact.
 const local=quat(p.joint.bodyA.quaternion).invert().multiply(quat(p.joint.bodyB.quaternion))
 const a=axis(p),twist=2*Math.atan2(local.x*a.x+local.y*a.y+local.z*a.z,local.w)
 const last=p.angle
 p.angle=Math.atan2(Math.sin(twist),Math.cos(twist))
 p.goal=active?(p.rev?-1:1)*p.servo:0
 const error=p.goal*pi/180-p.angle
 p.stall=Math.abs(error)>.08&&Math.abs(p.angle-last)<dt*.1?p.stall+dt:0
 desired=-T.MathUtils.clamp(6*error,-1.25,1.25)
 }
 if(p.hoist){
 const local=new T.Quaternion().copy(p.joint.bodyA.quaternion).invert().multiply(new T.Quaternion().copy(p.joint.bodyB.quaternion))
 const angle=Math.atan2(2*local.w*local.x,1-2*local.x*local.x)
 p.angle=angle
 desired=-axis(p).x*T.MathUtils.clamp(6*((active?pi/3:0)-angle),-1.15,1.15)
 p.joint.setMotorMaxForce(800)
 }
 p.joint.setMotorSpeed(desired)}
 if(p.k===6&&active){
 let r=pos(p),d=direction(p).multiplyScalar(p.rev?-1:1),u=up.clone().applyQuaternion(p.b.quaternion)
 for(let b of movable)if(b!==p.b){
 let z=tv(b.position).sub(r),y=z.dot(u)
 if(y<.34||y>1.07||z.addScaledVector(u,-y).length()>.76)continue
 let dv=d.clone().multiplyScalar(3).add(tv(p.b.velocity)).sub(tv(b.velocity))
 dv.addScaledVector(u,-dv.dot(u));b.applyImpulse(cv(dv.multiplyScalar(Math.min(.32,dt*19)*b.mass)))}
 }
 if(p.k===9&&!(piloting&&p.b===ship)&&active&&simTime>p.next){let origin=pos(p),a=invaders.filter(a=>a.m.position.distanceTo(origin)<100).sort((a,b)=>a.m.position.distanceTo(origin)-b.m.position.distanceTo(origin))[0];if(a){firePulse(origin,a.m.position.clone().sub(origin).normalize(),false,p.b);p.next=simTime+.41}}
 if((p.k===7||p.k===9&&!(piloting&&p.b===ship))&&active&&simTime>p.next){emitPart(p);p.next=simTime+(p.k===9?.58:1.48)}
 if(p.k===2&&p.b.mass&&active&&!((vehicle||hold)&&p.b===ship)){
 let a=direction(p).multiplyScalar(p.rev?125:-125)
 p.b.applyForce(cv(a),cv(pos(p).sub(tv(p.b.position))))}
 }
 if(hold&&ship){
 const delta=tv(hold.body.b.position).add(hold.offset).sub(tv(ship.position))
 const accel=delta.multiplyScalar(4).addScaledVector(tv(hold.body.b.velocity).sub(tv(ship.velocity)),4).sub(gravity(tv(ship.position))).clampLength(0,hold.limit)
 ship.force.vadd(cv(accel.multiplyScalar(ship.mass)),ship.force)
 ship.angularVelocity.scale(.9,ship.angularVelocity)
 }
 if(vehicle){
 let engines=[...map.values()].filter(p=>p.b===ship&&p.k===2)
 let desired=walk.clone().normalize().addScaledVector(normal,vertical).normalize().multiplyScalar(keys.has('shift')?190:36)
 if(keys.has('w')||keys.has('s'))desired.addScaledVector(normal,aim.dot(normal)*(keys.has('w')?1:-1)*(keys.has('shift')?170:30))
 desired.add(tv(near.b.velocity))
 if(trip&&(walk.lengthSq()||vertical||flightMode!=='assist'))trip=null
 let limit=engines.length*500/ship.mass,accel
 if(trip)desired=guidance(ref,limit)
 ship.linearDamping=flightMode==='assist'?.055:0
 if(flightMode==='assist')accel=desired.sub(tv(ship.velocity)).multiplyScalar(2).sub(gravity(tv(ship.position))).clampLength(0,limit)
 else if(flightMode==='circle'){
 let a=orbitalState(tv(ship.position),tv(ship.velocity))
 let tangent=a.side.length()>.5?a.side.clone().normalize():aim.clone().projectOnPlane(a.axis).normalize()
 if(!tangent.lengthSq())tangent=right.clone().projectOnPlane(a.axis).normalize()
 let error=tangent.multiplyScalar(a.circular).sub(a.side).addScaledVector(a.axis,-a.climb)
 let fraction=Math.min(1,a.side.length()/a.circular)
 accel=error.clone().multiplyScalar(3).addScaledVector(a.axis,9.81*(a.planet.r/(a.height+a.planet.r))**2*(1-fraction*fraction)).clampLength(0,limit)
 if(error.length()<.06){flightSetting('coast');toast('On course · engines idle')}
 }else{
 let throttle=keys.has('shift')?1:.25
 accel=aim.clone().multiplyScalar(+keys.has('w')-keys.has('s')).addScaledVector(right,+keys.has('d')-keys.has('a')).addScaledVector(normal,vertical).clampLength(0,1).multiplyScalar(limit*throttle)
 }
 ship.force.vadd(cv(accel.multiplyScalar(ship.mass)),ship.force)
 let goal=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(vec(),aim,normal))
 let dq=goal.multiply(quat(ship.quaternion).invert())
 ship.angularVelocity.lerp(cv(vec(dq.x,dq.y,dq.z).multiplyScalar(Math.sign(dq.w)*5)),1-Math.exp(-14.6*dt),ship.angularVelocity)
 }
 }
 colony(dt);if(running){battle(dt);if(keys.has('e'))shoot(null,true)}
 sim.step(dt)
 positionBelt(planetTime)
 if(vehicle&&ship&&scenario==='launch'&&ship.velocity.length()>cruiseLimit)ship.velocity.scale(cruiseLimit/ship.velocity.length(),ship.velocity)
 for(let a of bodies)if(a.rate){a.g.position.copy(a.b.position);a.g.quaternion.copy(a.b.quaternion)}
 if(running){
 for(let p of map.values()){p.m.position.copy(pos(p));p.m.quaternion.copy(p.b.quaternion).multiply(p.rest)
 if(p.slide){
 const length=T.MathUtils.clamp(p.slide.travel,.5,1.45)
 p.m.scale.z=length
 p.m.position.addScaledVector(direction(p),(length-1)/2)}}
 for(let f of flying.slice()){f.m.position.copy(f.b.position);f.m.quaternion.copy(f.b.quaternion);if((f.t-=dt)<0){sim.removeBody(f.b);s.remove(f.m);flying.splice(flying.indexOf(f),1)}}
 if(vehicle)eye.copy(core.m.position).addScaledVector(normal,.62).addScaledVector(aim,.62)
 }
 }
document.querySelector('header').innerHTML='<h1>'+document.querySelector('h1').innerHTML+'</h1><button id="buildmode">Build</button><button id="launch">▶ Run</button><button id="bird">V · Orbit</button><button id="fleetbtn">K · Colony</button><button id="atlasbtn">T · Travel</button><button id="islebtn">Islands</button><button id="manual">?</button>'
 $('menu').innerHTML='<b>RIDGEWORKS / FREE BUILD</b><h2>Orbital workshop</h2><p>B toggles wiring. Click a source and then an input. Repeat to disconnect. Gates evaluate at 20 Hz. Latch uses set then reset. Delay stores 10 ticks. P starts raids. Click or hold E to fire while running. Click a face to attach a part. Right-click to remove. Drag to look or press L for mouse look. Scroll through parts. R turns the output, T changes its trigger, X reverses it. The arrow points out of the part.</p><p>Adjacent blocks weld together. Anchor fixes a structure. Motor and hinge connect to a separate assembly on their arrow side. T on Hinge selects a free bearing or a servo angle. G drives unwired servos. A wire overrides G. X reverses the angle. Try the Crane with G and Shift+G. Wheels attach by their back face. For suspension, point a Spring at the axle block. T selects Free, Soft, Trail or Heavy before placement. Leave room for the axle to move. Try adding Weight above the Trail rover core. Cargo and balls stay loose.</p><p>Enter runs or resets. G toggles the switch. Sensors activate every part set to Sensor. Use arrow keys for wheels. F pilots the first free Core with engines. Flight assist allocates engine power by mass. Space climbs, C descends, Shift boosts. O cuts flight assist. In free orbit, hold W to thrust along your sight line and S to brake against it. Above 25 m, R aims for circular speed. V and zoom out to see the predicted coast. Orange means a planet is in your path. J toggles jetpack. H returns home.</p><b>Load a design · Z undoes</b><div id="designs"></div><button id="valley">Foundry Valley · Production & defense</button><button id="back">Back to workshop</button>'
 let style=document.createElement('style');style.textContent=`
 header button{width:auto;padding:0 10px;font-size:17px}
 #atlas button{display:inline-flex;width:calc(33.33% - 8px);margin:4px;justify-content:center;padding:10px 3px;font:17px C}
 #atlas button:nth-of-type(-n+12){background:#24565a;color:#aef7dc}
 #atlas .sortie{display:flex;gap:10px;align-items:center;padding:12px;background:#204949;color:#d5fff0;font:19px C;cursor:pointer;border-radius:9px;margin:6px 4px}
 #atlas .sortie input{width:20px;height:20px;accent-color:#33daad}
 #atlas .sortie small{margin-left:auto;color:#a9d5cc}
 #atlasbtn{background:#347775}#launch{background:#ffba42;color:#162527}#manual{width:44px}
 #reticle{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:9px;height:9px;border:2px solid white;box-shadow:0 0 3px #122;border-radius:50%;pointer-events:none}
 #designs{display:grid;grid-template-columns:1fr 1fr;gap:0 6px}#designs button,#menu button{font-size:17px}
 #panel{position:fixed;right:23px;top:82px;text-align:right;text-shadow:0 1px 3px #000;font:17px C;line-height:1.6;pointer-events:none}
 #panel.instrument{background:#102932ea;border:1px solid #68978f;border-radius:12px;padding:12px 16px;text-shadow:none;text-align:left;font-size:16px;line-height:1.55}
 #panel.instrument .joint{display:flex;align-items:center;justify-content:space-between;gap:14px;color:#aaf6df;border-top:1px solid #456263;margin-top:7px;padding-top:7px}
 #panel.instrument .joint b{font-size:18px;color:#ffce76}
 #menu{z-index:6;width:min(480px,96vw)}#info{pointer-events:auto;display:flex;gap:13px;align-items:center}#info button{font:14px B;box-shadow:none;padding:4px 8px}
 #info button:hover{color:var(--gold)}#info strong{font-size:16px}nav button{width:clamp(63px,6.7vw,90px)}
 #keys{pointer-events:none}.beacon{position:fixed;transform:translate(-50%,-50%);font:16px C;color:#fff9e9;text-shadow:0 2px 4px #112;pointer-events:none}
 @media(max-width:800px){nav button{width:10.5vw}header button{font-size:15px;padding:0 6px}#panel{display:none}#info{gap:4px}}
 `;document.head.append(style)
 document.body.insertAdjacentHTML('beforeend','<div id="reticle"></div><div id="panel"></div>')
 for(let a of planets){a.label=document.createElement('div');a.label.className='beacon';document.body.append(a.label)}
 let nav=document.querySelector('nav'),thumbs=[]
 renderer.setSize(130,130,false)
 for(let part of parts){
 let sc=new T.Scene(),c=new T.OrthographicCamera(-.94,.94,.94,-.94,.05,20)
 lights(sc);sc.add(part.clone());c.position.set(-3,2.4,-4);c.lookAt(0,0,0);renderer.render(sc,c);thumbs.push(canvas.toDataURL())}
 document.body.insertAdjacentHTML('beforeend','<div id="colony" hidden></div>')
 style.textContent+='#colony{position:fixed;top:77px;right:14px;width:min(365px,96vw);max-height:calc(100vh - 90px);overflow:auto;padding:18px;background:#132226f5;border:1px solid #ffffff50;border-radius:12px;z-index:5}#colony button{display:inline-flex;margin:4px 4px 1px 0;padding:6px 10px;font:16px C}#colony h2{margin-top:9px}#resources{color:#ffd06a;margin:10px 0}#colony p{font-size:14px}#panel{color:#fff;text-shadow:0 1px 5px #000,0 0 3px #000}'
 $('fleetbtn').onclick=openColony
 let page=0,icons=''
 function ui(){
 $('buildmode').textContent=piloting?'F · Exit ship':jet?'J · Jetpack':'J · Walk'
 $('launch').textContent=running?'↺ Reset':'▶ Run'
 $('bird').textContent=overhead?'V · First person':'V · Bird’s eye'
 $('reticle').hidden=overhead
 let sig=tool+'/'+page+'/'+running
 if(icons!==sig){
 icons=sig;nav.innerHTML='';nav.style.display=running?'none':'flex'
 for(let j=page*8;j<page*8+8;j++){
 let b=document.createElement('button');b.innerHTML='<i>'+(j%8+1)+'</i><img draggable=false src="'+thumbs[j]+'">'+labels[j]
 b.classList.toggle('active',j===tool);b.onclick=()=>choose(j);nav.append(b)}}
 $('info').style.bottom=running?'31px':'115px'
 $('info').innerHTML=running?'<strong>'+(piloting?'Pilot':'Simulating')+'</strong><button id="fly">'+(piloting?'F · Exit':'F · Pilot')+'</button><button id="toggle">G · Switch '+(sw?'on':'off')+'</button>':'<strong>'+labels[tool]+'</strong><button id="turn">R · '+['North','East','South','West','Up','Down'][dir]+'</button><button id="signal">T · '+(tool===14?hingeLabel(hingeAngles[hingeMode]):tool===15?springModes[springMode]:tool===16?auxSelect?'Aux Shift+G':'Switch G':signals[channel])+'</button><button id="more">Q · '+(page+1)+'/3</button>'
 if(piloting){
 let b=document.createElement('button');b.textContent=flightMode==='assist'?'O · Coast':'O · Assist'
 b.onclick=()=>flightSetting(flightMode==='assist'?'coast':'assist');$('info').append(b)
 let r=document.createElement('button');r.textContent='R · Orbit';r.onclick=()=>flightSetting('circle');$('info').append(r)}
 if(running&&[...map.values()].some(p=>p.k===16&&p.ch===8)){
 let b=document.createElement('button')
 b.textContent='Shift+G · Aux '+(aux?'on':'off')
 b.onclick=()=>{aux=!aux;ui()};$('info').append(b)}
 if(!running&&(tool===4||tool===14&&hingeMode)){
 let b=document.createElement('button')
 b.textContent=reverse?'X · Reversed':'X · Normal';b.onclick=reverseWheel;$('info').append(b)}
 if(!running){let b=document.createElement('button');b.textContent=wiring?(wireFrom?'B · Select input':'B · Select source'):'B · Wire';b.onclick=toggleWire;$('info').append(b)}
 if(running){$('fly').onclick=pilot;$('toggle').onclick=()=>{sw=!sw;ui()}}
 else{$('turn').onclick=turn;$('signal').onclick=trigger;$('more').onclick=()=>choose((tool+8)%24)}
 $('keys').innerHTML=running?'<kbd>Click / E</kbd> Fire <kbd>P</kbd> Raid <kbd>Space / C</kbd> Up / down <kbd>Shift</kbd> Boost <kbd>V</kbd> View <kbd>Enter</kbd> Reset':'<kbd>Click</kbd> Attach <kbd>Right click</kbd> Remove <kbd>Drag</kbd> Look <kbd>WASD</kbd> Move <kbd>Z</kbd> Undo <kbd>F</kbd> Pilot <kbd>?</kbd> Designs'
 }
 function reverseWheel(){reverse=!reverse;toast(reverse?'Direction reversed':'Normal direction');ui()}
 function choose(k){wiring=false;wireFrom=null;tool=k;page=Math.floor(k/8);hideGhost();ui()}
 function turn(){dir=(dir+1)%6;hideGhost();ui()}
 function trigger(){if(tool===14)hingeMode=(hingeMode+1)%hingeAngles.length;else if(tool===16)auxSelect=!auxSelect;else if(tool===15)springMode=(springMode+1)%springModes.length;else channel=(channel+1)%signals.length;ui()}
 function pilot(){
 releaseCamera(true)
 if(piloting){
 const [body,h]=nearest(tv(ship.position))
 if(h<65&&(body.r>40||body.ore)){
 hold={body,offset:tv(ship.position).sub(tv(body.b.position)),limit:[...map.values()].filter(p=>p.b===ship&&p.k===2).length*500/ship.mass}
 const {best,d}=closestVein(eye)
 if(d<55)aim.copy(tv(best.body.b.position).add(best.g.position).addScaledVector(up,1.2).sub(eye).addScaledVector(normal,-2)).normalize()
 }
 trip=null;flightMode='assist';ship.linearDamping=.055;piloting=false;overhead=false;jet=true;eye.addScaledVector(normal,2);vel.copy(ship.velocity);ui();return}
 let planCore=[...map.values()].find(p=>p.k===1)
 if(!planCore)return toast('Add a Core to pilot')
 if(!running)start()
 if(!ship?.mass||![...map.values()].some(p=>p.b===ship&&p.k===2))return toast('Connect engines to a Core and remove anchors')
 hold=null;piloting=true;overhead=false;jet=false;aim.copy(front).applyQuaternion(ship.quaternion);normal.copy(up).applyQuaternion(ship.quaternion);ui()
 }
 function changeView(){releaseCamera(true);overhead=!overhead;document.exitPointerLock?.();if(overhead){target.copy(piloting?core.m.position:eye.length()<16?vec(0,1,0):eye);zoom=14}hideGhost();ui()}
 function guide(){document.exitPointerLock?.();keys.clear();$('menu').hidden=!$('menu').hidden}
 function toggleJet(){if(piloting)return pilot();jet=!jet;ui();toast(jet?'Jetpack • Space lifts, Shift boosts':'Walking')}
 $('manual').onclick=$('back').onclick=guide;$('bird').onclick=changeView;$('launch').onclick=()=>running?stop():start();$('buildmode').onclick=toggleJet
 $('valley').onclick=()=>{location.hash='valley';location.reload()}
 for(let [i,name] of ['Starling ship','Scout rover','Sorting line','Rotary arm','Empty pad','Trail rover','Six-wheel hauler','Eight-wheel hauler','Switchback · wired hauler','Reaper · rotary harvester','Twinfin · paired cutters','Tipper · hinged bed','Combine · linked tools','Crane · swing and lift'].entries()){
 let b=document.createElement('button');b.textContent=name;b.onclick=()=>{if(running)stop();record();example(i);homeView();if(i===13){overhead=true;target.set(0,3,-1);zoom=12;az=-.42;elev=.36}hideGhost();guide();ui()};$('designs').append(b)}
 const aimRay=new T.Raycaster(),padPlane=new T.Plane(up,0)
 let arrow=new T.ArrowHelper(front,vec(),1.05,0xffb432,.22,.17);s.add(arrow)
 let highlight=new T.Box3Helper(new T.Box3(),0xffcf48);s.add(highlight)
 function hideGhost(){if(previewBlock)s.remove(previewBlock);previewBlock=null;arrow.visible=highlight.visible=false;mark=null}
 function pickFace(){
 if(running||!$('menu').hidden||down?.moved){hideGhost();return}
 aimRay.setFromCamera(overhead?pointer:new T.Vector2(),cam)
 let hit=aimRay.intersectObjects([...map.values()].map(p=>p.m),true)[0],v,p
 if(hit){
 p=map.get(hit.object.userData.cell)
 let n=hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
 let a=axes.reduce((u,w)=>w.dot(n)>u.dot(n)?w:u)
 v=vec(p.x,p.y,p.z).add(a)
 }else{
 let f=aimRay.ray.intersectPlane(padPlane,new V());if(!f){hideGhost();return}v=f.round()
 }
 if(!overhead&&cam.position.distanceTo(v)>15||Math.abs(v.x)>32||Math.abs(v.z)>32||v.y<0||v.y>48){hideGhost();if(p)mark={p};return}
 let id=v.toArray().join()
 mark={p,v,id}
 if(!previewBlock){
 previewBlock=parts[tool].clone()
 previewBlock.traverse(m=>{if(m.isMesh){m.material=previewMat;m.castShadow=false}})
 s.add(previewBlock)}
 previewBlock.visible=!wiring&&!map.has(id);previewBlock.position.copy(v).addScaledVector(up,.5);previewBlock.quaternion.setFromUnitVectors(front,axes[dir])
 highlight.visible=!!p;if(p)highlight.box.setFromCenterAndSize(p.m.position,vec(1.04,1.04,1.04))
 arrow.visible=previewBlock.visible&&(activeKinds.includes(tool)||[4,8,14,15].includes(tool))
 arrow.position.copy(previewBlock.position);arrow.setDirection(axes[dir])
 }
 function toggleWire(){wiring=!wiring;wireFrom=null;hideGhost();ui()}
 function edit(remove){
 if(running)return toast('Reset to edit your blueprint')
 pickFace()
 if(wiring){
 let p=mark?.p
 if(!p)return toast('Select a part')
 if(!wireFrom){wireFrom=p;ui();return}
 if(wireFrom.id===p.id){wireFrom=null;ui();return}
 record();let i=p.inputs.indexOf(wireFrom.id)
 if(i<0)p.inputs.push(wireFrom.id);else p.inputs.splice(i,1)
 toast(i<0?'Connected':'Disconnected');wireFrom=null;persist();ui();return}
 if(remove&&mark?.p){record();map.delete(mark.p.id);for(let p of map.values())p.inputs=p.inputs.filter(x=>x!==mark.p.id);s.remove(mark.p.m)}
 else if(!remove&&mark?.v&&!map.has(mark.id)){record();put(...mark.v.toArray(),tool,dir,tool===14?hingeMode?8+hingeMode:0:tool===15?springMode:tool===16?auxSelect?8:0:channel,reverse)}
 else return toast('Aim at a block face or the building pad')
 persist();hideGhost()
 }
 function releaseCamera(reset=false){
 if(tracked){zoom=followDistance;tracked=null}
 if(reset){lean.set(0,0,0);leveling=false}
 }
 function toggleTracking(){
 if(tracked){releaseCamera();return}
 if(!piloting||!orbitActive)return
 const foe=closePatrol(core.m.position)
 if(!foe)return toast('No visible patrol within 295 m')
 if(!overhead)changeView()
 tracked=foe;leveling=true
 followDistance=zoom;zoom=T.MathUtils.clamp(zoom,12,48)
 shoulder.copy(up)
 }
 function orbitCamera(center,dt){
 const boom=vec(Math.sin(az)*Math.cos(elev),Math.sin(elev),Math.cos(az)*Math.cos(elev))
 if(tracked)closePatrol(center)
 const foe=tracked
 const blend=1-Math.exp(-dt*10)
 const [planet,height]=nearest(center)
 const radial=center.clone().sub(tv(planet.b.position)).normalize()
 let distance=zoom
 // Limit the downward component of the camera arm to keep its entire
 // length above the planet's tangent plane, including during a drag.
 function clearSurface(v,length){
 const floor=T.MathUtils.clamp((1.2-height)/length,-1,.95)
 if(v.dot(radial)>=floor)return
 v.projectOnPlane(radial)
 if(v.lengthSq()<1e-6)v.copy(Math.abs(radial.x)<.9?vec(1):up).projectOnPlane(radial)
 v.setLength(Math.sqrt(1-floor*floor)).addScaledVector(radial,floor)
 }
 const shift=vec()
 if(foe){
 const line=foe.position.clone().sub(center),range=line.length()
 if(range<.1){releaseCamera();return orbitCamera(center,dt)}
 line.normalize()
 // Transport the previous shoulder across vertical passes so looking
 // straight down at an interceptor does not flip the orbit by 180 degrees.
 shoulder.projectOnPlane(line)
 if(shoulder.lengthSq()<.01)shoulder.copy(Math.abs(line.z)<.9?front:vec(1)).projectOnPlane(line)
 shoulder.normalize()
 const desired=line.clone().multiplyScalar(-.84).addScaledVector(shoulder,.54).normalize()
 // Increasing the distance also changes the angle allowed by the ground.
 // Find a length that fits both sightlines after applying that constraint.
 const half=Math.atan(Math.tan(cam.fov*Math.PI/360)*Math.min(1,cam.aspect))
 const slope=Math.tan(half*1.25),probe=vec()
 function fits(length){
 probe.copy(desired);clearSurface(probe,length)
 const cosine=T.MathUtils.clamp(-probe.dot(line),-1,1)
 return length>=range*(Math.sqrt(1-cosine*cosine)/slope-cosine)
 }
 let fit=zoom
 if(!fits(zoom)){
 let lo=zoom;fit=range*(1+1/slope)
 for(let i=0;i<10;i++){
 const mid=(lo+fit)*.5
 if(fits(mid))fit=mid;else lo=mid
 }}
 followDistance+=(fit-followDistance)*blend
 distance=followDistance
 clearSurface(desired,distance)
 const swing=new T.Quaternion().setFromUnitVectors(boom,desired)
 boom.applyQuaternion(new T.Quaternion().slerp(swing,blend))
 }
 if(piloting)clearSurface(boom,distance)
 az=Math.atan2(boom.x,boom.z);elev=Math.asin(T.MathUtils.clamp(boom.y,-1,1))
 cam.position.copy(center).addScaledVector(boom,distance)
 if(foe){
 const toward=foe.position.clone().sub(cam.position).normalize()
 if(toward.dot(boom)<0)shift.copy(toward).add(boom).multiplyScalar(.5)
 }
 lean.lerp(shift,blend)
 const focus=center.clone().addScaledVector(lean,distance)
 cam.up.copy(up)
 if(leveling){
 // Carry the current screen vertical through the pole, then ease back
 // toward the horizon when it becomes well defined again.
 const view=focus.clone().sub(cam.position).normalize()
 const vertical=up.clone().projectOnPlane(view)
 cam.up.applyQuaternion(cam.quaternion).projectOnPlane(view)
 if(cam.up.lengthSq()<1e-6)cam.up.copy(Math.abs(view.x)<.9?vec(1):up).projectOnPlane(view)
 cam.up.normalize()
 if(vertical.lengthSq()>.02){
 const roll=Math.atan2(cam.up.clone().cross(vertical).dot(view),cam.up.dot(vertical))
 cam.up.applyAxisAngle(view,T.MathUtils.clamp(roll,-dt*2.4,dt*2.4))
 if(!foe&&Math.abs(roll)<.001)leveling=false
 }
 }
 cam.lookAt(focus)
 }
 function look(dx,dy){
 if(overhead){releaseCamera();az-=dx*.006;elev=T.MathUtils.clamp(elev+dy*.006,piloting?-1.54:.16,1.54)}
 else{aim.applyAxisAngle(normal,-dx*.003)
 let pitch=Math.asin(T.MathUtils.clamp(aim.dot(normal),-1,1))
 aim.applyAxisAngle(aim.clone().cross(normal).normalize(),T.MathUtils.clamp(pitch-dy*.003,-1.52,1.52)-pitch).normalize()}
 }
 function point(e){pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)}
 canvas.onpointerdown=e=>{if(!$('menu').hidden)return;point(e);down={x:e.clientX,y:e.clientY,b:e.button};if(!document.pointerLockElement)canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{
 point(e)
 if(document.pointerLockElement){look(e.movementX,e.movementY);return}
 if(!down)return
 let dx=e.clientX-down.x,dy=e.clientY-down.y
 if(!down.moved&&Math.hypot(dx,dy)<4)return
 down.moved=true;down.x=e.clientX;down.y=e.clientY
 if(overhead&&down.b!==0&&!piloting)target.addScaledVector(vec(Math.cos(az),0,-Math.sin(az)),-dx*zoom*.0014).addScaledVector(vec(Math.sin(az),0,Math.cos(az)),-dy*zoom*.0014)
 else look(dx,dy)
 }
 canvas.onpointerup=e=>{let old=down;down=null;if(old&&!old.moved){if(running){if(old.b===0&&!mineSpace(e))shoot()}else edit(old.b===2)}}
 canvas.onpointerleave=()=>{};canvas.onpointercancel=()=>down=null;canvas.ondblclick=null
 canvas.onwheel=e=>{e.preventDefault();if(!overhead&&!e.ctrlKey){look(e.deltaX,e.deltaY);return}if(overhead)zoom=T.MathUtils.clamp(zoom*Math.exp(e.deltaY*.001),tracked?10:4,tracked?60:piloting?1800:95);else if(!running)choose((tool+24+Math.sign(e.deltaY))%24)}
 onkeydown=e=>{
 let k=e.key.toLowerCase();if([' ','enter','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault()
 if(e.repeat)return
 if(k==='t'&&running||k==='escape'&&!$('atlas').hidden){destinations();return}
 if(!$('atlas').hidden)return
 if(k==='k'||k==='escape'&&!$('colony').hidden){openColony();return}
 if(k==='n')eat()
 if(k==='escape'||k==='?'||k==='m'){guide();return}
 if(!$('menu').hidden)return
 keys.add(k)
 if(k==='p'){if(!running)start();raid=!raid;raidDelay=1;toast(raid?'Raid active':'Reinforcements stopped')}
 if(k==='b'&&!running)toggleWire()
 if(k==='o'&&piloting)flightSetting(flightMode==='assist'?'coast':'assist')
 if(k==='r'&&piloting)flightSetting('circle')
 if(k==='y'||k==='u'){
 const {best,d}=closestVein(piloting?core.m.position:eye)
 if(d<50)useVein(best.i,k==='u')
 else if(k==='y'){
 sendPosition(piloting?core.m.position:eye)
 spaceSend({op:'mine',shipVersion:piloting?publication:undefined});mineAt=performance.now()+750}}
 if(k==='x'&&piloting&&scenario==='launch'){toggleTracking();return}
 if(k==='v')changeView()
 if(k==='j')toggleJet()
 if(k==='f')pilot()
 if(k==='g'){if(e.shiftKey)aux=!aux;else sw=!sw;ui()}
 if(k==='enter')running?stop():start()
 if(k==='h'){if(piloting)pilot();homeView();overhead=false;ui()}
 if(k==='l'&&!overhead)document.pointerLockElement?document.exitPointerLock():canvas.requestPointerLock()
 if(running)return
 if(k==='z'&&history.length){wireFrom=null;loadPlan(history.pop());hideGhost();ui()}
 if(k==='q')choose((tool+8)%24)
 if(k==='t')trigger()
 if(k==='r')turn()
 if(k==='x')reverseWheel()
 if(/^[1-8]$/.test(k))choose(page*8+(+k)-1)
 }
 onblur=()=>{keys.clear();down=null};onfocus=()=>{if($('menu').hidden)canvas.focus({preventScroll:true})}
 onresize=()=>{resize();cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
 document.body.insertAdjacentHTML('beforeend','<section id="atlas" hidden style="position:fixed;top:14%;left:50%;transform:translateX(-50%);width:min(610px,94vw);max-height:74vh;padding:22px;overflow:auto;background:#112833f7;border:1px solid #70cabd66;border-radius:16px;z-index:10"></section>')
 $('atlas').hidden=true
 $('atlasbtn').onclick=destinations
 $('islebtn').hidden=location.protocol==='file:'||!['launch','trail'].includes(scenario)
 $('islebtn').onclick=()=>goScenario('islands')
 onresize();ui();hideGhost()
 let previous=performance.now(),lag=0,hudTime=0
 if(scenario==='trail'){changeView();zoom=9;start()}
 if(scenario==='defense'){example(0);pilot();raid=true;raidDelay=1}
 if(scenario==='launch'){document.body.insertAdjacentHTML('beforeend','<div hidden class="beacon" style="background:#123a3ce8;color:#96ffe4;padding:4px 9px;border-radius:6px" id="wing-guide"></div><div class="beacon" id="ore-guide">◆ Crystal</div><div hidden class="beacon" style="background:#592942e8;color:#fff2ca;padding:4px 9px;border-radius:6px" id="patrol-guide"></div>');connectedSpace();pilot();if(piloting)changeView()}
 if(location.hash==='#diagnostics'){
 let report=document.createElement('output');report.id='report';document.body.append(report)
 let original=stamp()
 try{
 function check(x,label){report.textContent+=(x?'':'FAIL:')+label+' '}
 function run(n){for(let i=0;i<Math.round(n*120/90);i++)tick(1/120)}
 example(0);check(map.size>=28,'ship');pilot();keys.add(' ');run(100);keys.clear();check(piloting&&ship.position.y>4,'lift')
 shoot();check(bolts.length===2,'guns');stop()
 example(1);start();check(hinges.length===4,'axles');keys.add('arrowup');run(270);keys.clear();check(Math.abs(ship.position.z)>1,'drive:'+ship.position.z.toFixed(1));stop()
 example(5);start();run(150);check(hinges.filter(j=>j instanceof Slide&&j.travel<.99&&j.travel>.58).length===4,'suspension');stop()
 example(2);start();run(110);check(flying.length>0,'feeder');run(230);check(flying.some(f=>f.b.position.x>0),'conveyor');stop()
 example(3);start();let tip=map.get('3,2,0');run(100);check(Math.abs(tip.m.position.z)>.05,'motor');stop()
 example(4);put(0,0,0,16);let gate=put(1,0,0,20,0,0,false,['0,0,0']);start();run(8);check(gate.out,'inverter');sw=true;run(12);check(!gate.out,'wire');raid=true;raidDelay=0;run(2);check(planets.slice(1).every(a=>invaders.filter(e=>e.a===a&&!e.attack).length===5)&&invaders.filter(e=>e.a===home&&e.attack).length===3,'patrol');stop()
 changeView();check(overhead,'bird');changeView();toggleJet();keys.add(' ');run(60);keys.clear();check(eye.y>5,'jet');example(0);start();run(765);check(fleet.length===1,'construction')
 let f=fleet[0];if(f){f.m.position.copy(terra.b.position).add(home.base.clone().sub(tv(terra.b.position)).normalize().multiplyScalar(terra.r+46));run(1);check(f.load>0,'ore');f.m.position.copy(dock);run(1);check(deliveredOre>0,'return');f.life=0;run(1);check(losses===1,'loss')}
 hunger=60;eat();check(hunger===90,'meal');plots[0].growth=1;harvest();check(food>=3,'harvest');stop()
 example(0);let copyTest=stamp();record();example(4);loadPlan(history.pop());check(stamp()===copyTest,'blueprint')
 start();run(90*48);check(deliveredOre>0,'route:'+deliveredOre);check(fleet.length>1,'fleet:'+fleet.length);check(food>3,'robotFarm')
 let foe=invaders[0];if(!foe){alien(home,0,true);foe=invaders[0]}
 foe.m.position.copy(eye).addScaledVector(aim,-7);foe.life=1
 let kills=score;firePulse(eye,aim.clone().negate());run(6);check(score>kills,'hit');stop()
 if(!report.textContent.includes('FAIL'))report.textContent+='PASS'
 }catch(e){report.textContent+='FAIL '+e.message+' '+e.stack.slice(0,160)}
 finally{if(running)stop();loadPlan(original);homeView();ui()}
 }
 function render(t){
 let dt=Math.min(.12,(t-previous)*.001);previous=t
 if(($('menu').hidden||orbitActive)&&!document.hidden){lag+=dt;while(lag>=1/120){tick(1/120);lag-=1/120}}
 const following=piloting||(overhead&&running&&ship&&(scenario==='trail'||hinges.some(h=>h instanceof Slide)))
 let center=following?core.m.position:eye
 glidePeers(dt,center)
 if(overhead){
 if(following)target.copy(center)
 orbitCamera(target,dt)
 }else{cam.position.copy(eye);cam.up.copy(normal);cam.lookAt(eye.clone().add(aim))}
 cam.updateMatrixWorld();pickFace()
 let [near,h]=nearest(center)
 dome.position.copy(cam.position);sky.position.copy(cam.position);dome.material.uniforms.zenith.value.copy(normal)
 let air=near.r>40?T.MathUtils.clamp(1-h/135,0,1):0
 dome.material.uniforms.air.value=air;sky.material.opacity=1-air*.8;sky.material.transparent=true
 lamp.position.copy(center).add(vec(-13,24,12));lamp.target.position.copy(center)
 for(let l of wireLines){l.visible=wiring||running;if(l.visible){l.geometry.setFromPoints([l.from.m.position,l.to.m.position]);l.material.color.set(wiring?yellow:l.from.out?cyan:iron);l.frustumCulled=false}}
 hand.visible=running&&!piloting&&!overhead
 hand.position.z=-.46+Math.max(0,nextShot-simTime)*.32
 haze.rotation.y=planetTime*.0015
 plotFlight(t)
 if(t>hudTime){
 hudTime=t+100
 $('phase').textContent=near.name.toUpperCase()+'  /  '+(running?'LIVE':'BUILD')
 $('goal').textContent=piloting?({assist:'Flight assist',coast:'Free orbit',circle:'Matching orbital speed'})[flightMode]:running?'Simulation':map.size+' parts'
 $('desc').textContent=piloting?'WASD moves. Drag to steer. Space climbs. C descends. Shift boosts.':running?'Enter resets the design. G toggles motors and engines on Switch.':jet?'Fly with WASD. Hold Shift to boost. Space climbs and C descends.':'F pilots the ship. J enables jetpack. V changes view. M opens designs.'
 $('progress').innerHTML='<span>'+Math.max(0,Math.round(h))+' m altitude</span><span>'+Math.round(following?ship.velocity.length():vel.length())+' m/s</span>'
 $('bar').style.width=Math.min(100,Math.max(h,0)/2)+'%'
 $('panel').innerHTML=running?(piloting?'FLIGHT':'SIMULATION')+'　'+simTime.toFixed(1)+' s<br>'+items.length+' rigid bodies　'+hinges.length+' joints<br>Sensor '+(seen?'ON':'OFF'):'<span style="color:#ffca62">WORKSHOP</span>　'+sys+'<br>'+(mark?.p?labels[mark.p.k]+' · '+(mark.p.k===14?hingeLabel(servoAngle(mark.p))+(mark.p.rev&&servoAngle(mark.p)?' reversed':''):mark.p.k===15?springModes[mark.p.ch]||'Free':mark.p.k===16?(mark.p.ch===8?'Aux Shift+G':'Switch G'):signals[mark.p.ch]):'L · Mouse look')
 if(running&&!piloting){
 const slides=hinges.filter(j=>j instanceof Slide)
 if(slides.length){
 const compression=Math.max(0,...slides.map(j=>1-j.travel))
 $('panel').innerHTML+='<br>Max compression '+Math.round(compression*100)+' cm'+(compression>=.415?' · BOTTOMED OUT':'')
 const lift=[...map.values()].find(p=>p.hoist&&p.joint)
 $('desc').textContent=lift?'Bed '+Math.round((lift.angle||0)*180/pi)+'° · '+([...map.values()].some(p=>p.k===16&&p.ch===8)?'G primary · Shift+G auxiliary':'G toggles switch')+' · Enter resets':[...map.values()].some(p=>p.k===16)?'G · Switch '+(sw?'ON':'OFF')+' · Arrows drive · Enter resets':'Arrow keys drive and steer wheels. Enter resets. Add weight to test the suspension.'}}
 if(!running&&scenario==='trail'){
 const feedback={},spec=roverSpec([...map.values()].map(p=>[p.x,p.y,p.z,p.k,p.d,p.ch,p.rev,p.inputs]),feedback)
 $('goal').textContent=spec?spec.contacts.length+' wheels · '+spec.mass+' kg':'Campaign design'
 $('desc').textContent=spec?(spec.auxiliary?'G primary · Shift+G auxiliary. ':spec.bed?(spec.bed.wired?'Wired hoist. ':'G raises the bed. '):spec.drum?(spec.drums.length>1?spec.drums.length+' independent drums. ':spec.drum.wired?'Wired drum. ':spec.drum.channel?'G tests the drum. ':'Always-on drum. '):'')+spec.wood+' wood + '+spec.iron+' iron · '+spec.capacity+' cargo. K saves a slot. Build under Vehicles on the islands.':feedback.reason
 }
 const servos=piloting?[]:[...map.values()].filter(p=>servoAngle(p))
 const instrument=servos.length>0&&!raid&&scenario!=='launch'
 $('panel').classList.toggle('instrument',instrument)
 if(!piloting){
 if(servos.length){
 const auxInput=[...map.values()].some(p=>p.k===16&&p.ch===8)
 $('goal').textContent='Powered hinges · '+servos.length
 $('desc').textContent=running?(auxInput?'G primary · Shift+G auxiliary':'G toggles unwired hinges')+' · Enter resets':'Enter to run · B wires a hinge · T sets angle before placement'
 $('panel').innerHTML+=servos.slice(0,4).map((p,i)=>{
 const label='H'+(i+1)+' '
 const angle=running&&p.joint?Math.round(p.angle*180/pi)+'° → '+p.goal+'°':(running?'unlinked · ':'')+(p.rev?-1:1)*servoAngle(p)+'°'
 return '<div class="joint"><span>'+label+angle+'</span><b>'+(running&&p.stall>.4?'STALLED':['N','E','S','W','Up','Down'][p.d])+'</b></div>'
 }).join('')
 }}
 if(trip?.wing){
 const gap=center.distanceTo(trip.wing.to),error=trip.wing.to.clone().add(trip.offset).distanceTo(center)
 $('goal').textContent='Formation · '+trip.body.name
 $('desc').textContent=Math.round(gap)+' m apart · '+Math.round(error)+' m off station · WASD cancels'
 }else if(trip){$('goal').textContent=trip.body.name+' · '+['Climbing','Cruising','Approach','Mining','Unloading','Matched · Y to mine'][trip.stage]
 $('desc').textContent=trip.stage===3?'Loading '+payload+'/'+capacity+' · automatic return · WASD cancels':(trip.sortie?'Mine & return · ':'')+Math.round(center.distanceTo(trip.body.b.position)-trip.body.r)+' m to surface · WASD cancels'}
 if(scenario==='launch'&&payload){
 $('panel').innerHTML+='<br>'+contents+' · '+payload*6+' kg cargo'
 if(!piloting)$('desc').textContent='F to board · T → Juniper to deliver. Reset returns cargo to its source.'
 }
 if(piloting&&scenario==='launch'){
 $('panel').innerHTML+='<br>Hold '+payload+'/'+capacity+' · '+ship.mass+' kg'
 if(payload&&!trip)$('desc').textContent='T → Juniper · slow below 12 m/s near the pad to unload.'
 }
 if(piloting&&flightMode!=='assist')$('desc').textContent=traceInfo+(scenario==='launch'&&ship.velocity.length()>cruiseLimit-.1?' · speed limit':'')
 if(running&&!instrument){$('panel').innerHTML+='<br>Hull '+Math.ceil(life)+'%　Kills '+score+(raid?'<br>Raid active':'');$('bar').style.width=life+'%';$('bar').style.background=life<35?'#ff504c':'#52ffce'}
 else{$('bar').style.background='';if(wiring)$('desc').textContent=wireFrom?'Click the destination part. Repeat a connection to remove it.':'Click a source, then a destination. B returns to building.'}
 let summary='Ore '+stock+'　Food '+food+'　Hunger '+Math.round(100-hunger)+'%'
 if(orbitActive){
 const threat=closePatrol(center)
 const locked=[...remoteShips.values()].some(m=>m.patrol&&m.lock===spaceID)
 $('panel').innerHTML+=miningStatus+'<br>Shield '+Math.ceil(shield)+'%'+(threat?'<br>Patrol · '+Math.round(threat.to.distanceTo(center))+' m · '+threat.hp+' HP<br>Click to fire · '+(overhead?'Hold E to target':'E shoots forward'):'')
 if(locked){$('goal').textContent='Dodge the beam!';$('desc').textContent='Move 5 m away from the amber line.'}
 }
 if(scenario==='launch'){
 const tag=$('wing-guide')
 tag.hidden=!trip?.wing
 if(trip?.wing){
 const m=trip.wing,pt=m.position.clone().project(cam)
 const off=pt.z>1||Math.abs(pt.x)>.78||Math.abs(pt.y)>.68
 const right=pt.x*(pt.z>1?-1:1)>0
 tag.textContent=(off?(right?'→ ':'← '):'')+trip.body.name+' · '+Math.ceil(m.hp)+(m.role?' HP':' shield')+(m.role==='cargo'?' · '+m.load+' ore':'')
 tag.style.left=(off?(right?84:16):50+pt.x*50)+'%'
 tag.style.top=(off?63:Math.max(16,50-pt.y*50-6))+'%'
 }
 const marker=$('patrol-guide'),foe=orbitActive&&running&&closePatrol(center)
 marker.hidden=!foe
 if(foe){
 const pt=foe.position.clone().project(cam)
 const off=pt.z>1||Math.abs(pt.x)>.85||Math.abs(pt.y)>.75
 marker.dataset.onscreen=String(!off)
 marker.dataset.focus=tracked?'locked':'free'
 marker.textContent=(off?(pt.x*(pt.z>1?-1:1)>0?'→ ':'← '):'')+(tracked?'Tracking':'Patrol')+' · '+Math.round(foe.to.distanceTo(center))+' m'+(piloting?(tracked?' · X release':' · X track'):'')
 marker.style.left=(off?(pt.x*(pt.z>1?-1:1)>0?90:10):50+pt.x*50)+'%'
 marker.style.top=(off?50:Math.max(14,50-pt.y*50-6))+'%'
 }
 }
 if(scenario==='launch'&&!orbitActive)$('panel').innerHTML+='<br>Orbital link offline · waiting for crew'
 else if(sharedYard){
 let y=sharedYard
 if(!$('colony').hidden&&$('prospect')){
 $('replaceFleet').disabled=y.schedule?.leader!==spaceID
 $('prospect').textContent='Auto-prospect '+(y.belt?.auto?'ON':'OFF')
 beltReport($('beltReport'),y.belt)
 for(const [id,,load] of y.haulers||[]){
 const button=$('assign'+id)
 if(button)button.textContent=button.dataset.label+(load?' after delivery':'')
 }
 }
 if(!$('colony').hidden)for(const op of y.operations||[]){
 const button=$('mine-'+op.node)
 if(button)button.textContent=(freightNode===op.node+oreBodies.length?'✓ ':'')+op.planet+' · '+minerals[op.kind]+' · '+op.bin+'/16 stored · '+op.inTransit+' flying · '+op.delivered+' delivered'
 }
 if($('sharedResources'))$('sharedResources').textContent=y.iron+' iron · '+y.steel+' steel · '+y.cpu+' CPUs · '+y.count+'/8 ships · '+y.delivered+' delivered · '+y.lost+' lost · Rebuild '+(y.replace?'on':'off')
 $('panel').innerHTML+='<br>'+y.count+' crew ships · '+y.delivered+' ore delivered'
 }else if(running&&!instrument)$('panel').innerHTML+='<br>'+summary+'<br>'+fleet.length+' ships　'+losses+' lost'+(building?'<br>Building '+Math.round(100*building.index/building.plan.length)+'%':'')
 if($('resources'))$('resources').textContent=summary+' · '+fleet.length+' ships · '+deliveredOre+' ore delivered · '+(chosen?'Slot '+chosen:'Current pad')+' · '+(blueprint().some(p=>p[3]===1)&&blueprint().some(p=>p[3]===2)?Math.max(8,Math.ceil(blueprint().length*.72))+' ore per ship':'Needs Core and Engine')
 canvas.style.filter=simTime-hitAt<.19?'sepia(.65) saturate(2.5)':''
 for(let a of planets){
 let p=tv(a.b.position),d=p.distanceTo(center)-a.r;p.project(cam)
 a.label.hidden=instrument||p.z>1||p.z< -1||Math.abs(p.x)>.92||Math.abs(p.y)>.8||d<100
 a.label.style.left=(p.x+1)*50+'%';a.label.style.top=(1-p.y)*50+'%';a.label.textContent=a.name+'  ·  '+(d/1000).toFixed(2)+' km'}
 }
 orbitalFrame(t,center);renderer.render(s,cam);requestAnimationFrame(render)
 }
 requestAnimationFrame(render)
}

