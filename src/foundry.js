import * as T from 'three'
import * as C from 'cannon-es'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import font from '@fontsource/barlow/files/barlow-latin-600-normal.woff2'
import condensed from '@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2'
for(let [name,url] of [['B',font],['C',condensed]]){let face=new FontFace(name,'url('+url+')');document.fonts.add(face);face.load()}
const $=id=>document.getElementById(id),V=T.Vector3,pi=Math.PI
const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true}), canvas=renderer.domElement
document.body.prepend(canvas)
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,1,.2,155)
scene.background=new T.Color(0xaad9de);scene.fog=new T.FogExp2(0xb6d9db,.022)
function lights(s){
 s.add(new T.HemisphereLight(0xfffaff,0xb4c5db,1.68))
 let sun=new T.DirectionalLight(0xffedc4,2.16);sun.position.set(-12,21,8);s.add(sun);return sun
}
let sun=lights(scene);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:.1,far:75});sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.025;sun.shadow.bias=-.00025
const cube=new T.BoxGeometry(),rock=new T.DodecahedronGeometry(1),mats={},cyls={}
function group(p,x=0,y=0,z=0){let g=new T.Group();p.add(g);g.position.set(x,y,z);return g}
function mesh(p,geo,c,x,y,z,w,h,d){
 let m=new T.Mesh(geo,typeof c==='object'?c:mats[c]??=new T.MeshStandardMaterial({color:c,flatShading:true}))
 m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=m.receiveShadow=true;p.add(m);return m
}
const box=(p,c,x,y,z,w,h,d)=>mesh(p,cube,c,x,y,z,w,h,d)
function cyl(p,c,x,y,z,r,h,t=1,n=12){let k=t+'_'+n;return mesh(p,cyls[k]??=new T.CylinderGeometry(t,1,1,n),c,x,y,z,r,h,r)}
const dark=0x243039,iron=0x526374,rim=0x9baaae,white=0xf5efdb,orange=0xff780e,yellow=0xffbb20,black=0x13212a,cyan=0x4affde,red=0xdc4033
const mergedMaterial=new T.MeshStandardMaterial({vertexColors:true,flatShading:true})
function batch(g){
 g.updateWorldMatrix(true,true);let inv=g.matrixWorld.clone().invert(),geos=[]
 g.traverse(m=>{if(!m.isMesh)return
 let a=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone()
 a.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,m.matrixWorld))
 a.deleteAttribute('uv');let colors=new Float32Array(a.attributes.position.count*3)
 for(let i=0;i<colors.length;i+=3)m.material.color.toArray(colors,i)
 a.setAttribute('color',new T.BufferAttribute(colors,3));geos.push(a)})
 g.clear();if(geos.length)mesh(g,mergeGeometries(geos),mergedMaterial,0,0,0,1,1,1)
}
const names=['Conveyor','Drill','Smelter','Turbine','Cannon','Barrier','Salvage'],cost=[1,8,9,5,8,2,0],watts=[1,5,6,-20,4,0,0]
function machine(k){
 let root=new T.Group(),g=group(root)
 if(k!==6)for(let i of [-1,1])for(let j of [-1,1]){
 box(g,dark,.73*i,.16,.71*j,.32,.32,.36)
 box(g,rim,.73*i,.12,.71*j,.34,.07,.38)}
 if(k===0){
 box(g,black,0,.31,0,2,.23,1.55)
 for(let j of [-1,1]){
 box(g,iron,0,.41,j*.78,2,.21,.15)
 box(g,yellow,0,.53,j*.78,1.63,.05,.12)
 for(let i of [-1,1])box(g,dark,i*.86,.46,j*.79,.21,.23,.18)
 box(g,white,0,.515,j*.19,.14,.025,.52).rotation.y=j*.63}
 for(let i=-4;i<=4;i++)box(g,iron,i*.22,.46,0,.18,.067,1.37)
 }else if(k===1||k===2){
 box(g,dark,0,.36,0,1.96,.27,1.91)
 for(let i of [-1,1])for(let j of [-1,1]){
 box(g,iron,i*.77,.99,j*.74,.27,1.3,.29)
 box(g,orange,i*.77,1.53,j*.74,.31,.67,.33)
 box(g,white,i*.77,1.32,j*.74,.32,.1,.34)
 cyl(g,rim,i*.77,1.93,j*.74,.085,.12)}
 if(k===1){
 cyl(g,rim,0,1,0,.38,1.42)
 for(let i=0;i<6;i++)cyl(g,dark,0,.57+i*.15,0,.52,.1,.8)
 box(g,dark,0,1.82,0,1.91,.24,1.88)
 cyl(g,orange,0,2.11,0,.81,.47,1,8);cyl(g,yellow,0,2.37,0,.8,.09,1,8)
 let drill=group(root,0,2.5,0);root.spin=drill
 cyl(drill,iron,0,0,0,.51,.24,1,8)
 for(let i=0;i<4;i++)box(drill,dark,0,.12,0,.13,.1,1.05).rotation.y=i*pi/4
 cyl(drill,yellow,0,.2,0,.27,.14,1,8)
 }else{
 cyl(g,orange,0,1.26,0,.97,1.52,1,8)
 for(let y of [.68,1.69,2.03])cyl(g,dark,0,y,0,1,.14,1,8)
 cyl(g,iron,0,2.21,0,.91,.27,.63,8)
 for(let i of [-1,1]){
 let h=i===1?1.21:.77
 cyl(g,dark,i*.38,2.3+h/2,-.22,.25,h)
 cyl(g,orange,i*.38,2.13+h,-.22,.27,.32)
 cyl(g,white,i*.38,2.13+h,-.22,.275,.12)
 cyl(g,iron,i*.38,2.32+h,-.22,.31,.11)
 cyl(g,black,i*.38,2.38+h,-.22,.215,.03)}
 box(g,black,0,1.18,.92,1.15,.79,.19)
 for(let i=-2;i<=2;i++)box(g,0xffb221,i*.2,1.19,1.03,.12,.53,.04)
 }
 box(g,orange,0,.72,.94,1.2,.42,.23)
 for(let i=-2;i<=2;i++)box(g,black,i*.2,.72,1.065,.11,.3,.02).rotation.z=-.4
 box(g,black,.78,1.72,.94,.29,.28,.13);box(g,cyan,.78,1.72,1.02,.19,.11,.05)
 }else if(k===3){
 cyl(g,dark,0,.28,0,.84,.56,.8,8);cyl(g,orange,0,.76,0,.56,.51,.78)
 cyl(g,white,0,2.45,0,.36,3.2,.48);cyl(g,orange,0,1.3,0,.36,.31)
 box(g,dark,0,4,0,.63,.62,1.05);box(g,white,0,4.16,0,.69,.42,1.1)
 let rotor=group(root,0,4,.67);root.spin=rotor
 for(let i=0;i<3;i++){let arm=group(rotor);arm.rotation.z=i*2*pi/3
 box(arm,white,0,1.12,0,.23,2.1,.1).rotation.y=.36;box(arm,orange,0,2.08,0,.24,.31,.12)}
 cyl(rotor,orange,0,0,0,.37,.49,.7).rotation.x=pi/2
 }else if(k===4){
 cyl(g,dark,0,.47,0,.96,.46,.81,8);cyl(g,orange,0,.81,0,.68,.27)
 let head=group(root,0,1.2,0);root.spin=head
 box(head,iron,0,0,0,1.15,.71,1.07)
 for(let i of [-1,1]){box(head,orange,0,.06,.49*i,1.18,.77,.29)
 cyl(head,black,.81,.14,i*.26,.15,1.59).rotation.z=pi/2
 cyl(head,rim,1.44,.14,i*.26,.17,.22).rotation.z=pi/2}
 box(head,red,0,.42,0,.35,.16,.32)
 }else if(k===5){
 box(g,iron,0,.88,0,1.96,1.33,.67)
 for(let i of [-1,1])box(g,dark,i*.75,.81,0,.25,1.6,.83)
 box(g,yellow,0,1.56,0,2,.14,.8)
 }else{
 box(g,orange,0,0,0,.28,2,.28);box(g,iron,0,.87,0,1.51,.58,.56)
 box(g,dark,0,-.77,0,.35,.64,.35);g.rotation.z=-.72}
 batch(g);if(root.spin)batch(root.spin);return root
}
const templates=names.map((_,i)=>machine(i))
function copy(k){let o=templates[k].clone();o.spin=o.children[1];return o}
renderer.setSize(168,168,false)
names.forEach((name,k)=>{
 let s=new T.Scene(),c=new T.OrthographicCamera(-1,1,1,-1,.1,50),o=copy(k);lights(s);s.add(o)
 let bounds=new T.Box3().setFromObject(o),size=bounds.getSize(new V()),radius=Math.max(size.y*.56,size.x*.69)
 o.position.sub(bounds.getCenter(new V()));c.position.set(4,3.3,6);c.lookAt(0,0,0);c.zoom=1/radius;c.updateProjectionMatrix()
 renderer.setClearColor(0,0);renderer.render(s,c)
 let b=document.createElement('button');b.innerHTML='<i>'+(k+1)+'</i><img draggable=false src="'+canvas.toDataURL()+'">'+name;b.title=name+' • '+cost[k]+' steel';b.onclick=()=>select(k);document.querySelector('nav').append(b)
})
let seed=1983
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const pick=a=>a[Math.floor(rand()*a.length)]
let land=group(scene)
function river(x){return -7.8-.28*x+1.1*Math.sin(x*.46)}
function height(x,z){
 let d=z-river(x)
 if(d<0&&d>-4)return -1.6
 if(d<=-4)return Math.min(12,(-d-4)*(.37+.18*Math.cos(x*.38))+.5*Math.sin(x+z))
 return Math.max(0,Math.abs(x)-10,z-8)*.39
}
let plane=new T.PlaneGeometry(80,72,160,144).rotateX(-pi/2).toNonIndexed(),pos=plane.attributes.position,colors=[]
for(let i=0;i<pos.count;i+=3){
 let x=pos.getX(i),z=pos.getZ(i),d=z-river(x),v=.5+.25*Math.sin(x*1.5+z)+.15*Math.cos(2*z-x*.5)+rand()*.19
 let col=new T.Color(0x82ab49).lerp(new T.Color(0xc3cf66),v)
 if(Math.abs(z+.17*Math.sin(x))<1.8+rand()*.55&&Math.abs(x)<5.5+rand()||Math.abs(d)<.7||Math.abs(d+4)<.7)col.set(0xc59b63).lerp(new T.Color(0xebcf8c),rand()*.68)
 for(let j=i;j<i+3;j++){pos.setY(j,height(pos.getX(j),pos.getZ(j))-.025);colors.push(col.r,col.g,col.b)}
}
plane.setAttribute('color',new T.Float32BufferAttribute(colors,3));plane.computeVertexNormals()
let ground=new T.Mesh(plane,mergedMaterial);scene.add(ground);ground.receiveShadow=true
box(land,0x24bace,0,-.52,-10,80,.12,49)
function stone(g,x,y,z,s,c){let m=mesh(g,rock,c,x,y,z,s,s*(.61+rand()*.53),s*.92);m.rotation.set(rand(),rand(),rand());return m}
function pine(x,y,z,s){
 cyl(land,0x694635,x,y+s*.35,z,.085*s,.72*s,.68,6)
 let tint=pick([[0x155343,0x227456,0x419558],[0x184e46,0x226455,0x33806a],[0x205a39,0x388044,0x62a046]])
 for(let i=0;i<3;i++)cyl(land,tint[i],x,y+s*(.43+.22*i),z,s*(.32-i*.052),s*.55,.025,7).rotation.y=rand()*3
}
for(let i=0;i<240;i++){
 let x=rand()*66-33,z=river(x)-6-rand()*20,y=height(x,z),s=1+rand()*3,h=s*(1+rand()*2)
 cyl(land,pick([0x627783,0x82929a,0x576d79,0x98a4a4]),x,y+h*.29,z,s,h,.78,6)
 cyl(land,0x779457,x,y+h*.79,z,.79*s,.21,.96,6)
 if(i%2)pine(x,y+h*.79,z,s)
}
batch(land);land=group(scene)
for(let i=0;i<950;i++){
 let x=rand()*52-26,z=rand()*38-22,d=z-river(x),y=height(x,z)
 if(d<0&&d>-4){box(land,0x88e4e1,x,-.45,z,.13+rand()*.91,.012,.04).rotation.y=.27;continue}
 if(d>0&&Math.abs(x)<9.6&&z<7.8&&z>-5)continue
 if(rand()<.64)pine(x,y,z,1+rand()*4.3)
 else stone(land,x,y,z,.23+rand()*1.36,pick([0x586268,0x858781,0xa6a493]))
}
for(let i=0;i<180;i++){
 let x=rand()*40-20,z=river(x)+(i%2?-4:0)+rand()*.9-.45
 stone(land,x,-.43,z,rand()*.71+.25,pick([0x69777b,0x92958b,0x575e61]))
}
batch(land);land=group(scene)
const deposits=[[-4,0],[6,4],[-8,4],[2,-4]]
for(let [x,z] of deposits){
 for(let i=0;i<27;i++){let a=i*2.4,r=.55+rand()*.99;stone(land,x+r*Math.cos(a),.07,z+r*Math.sin(a),.19+rand()*.39,pick([0x89462f,0xde692c,0xed924a,0x5d5857]))}
}
for(let i=0;i<1900;i++){
 let x=rand()*25-12,z=rand()*19-8,y=height(x,z)
 if(y<0)continue
 if(Math.abs(z)<2&&Math.abs(x)<6){if(rand()<.25)stone(land,x,.005,z,rand()*.09,0xa17d54);continue}
 let c=pick([0x66933a,0x719c37,0xaac74f,0xdad95d])
 for(let j=-1;j<=1;j++)cyl(land,c,x+.06*j,y+.063,z,.046,rand()*.21+.09,0,3).rotation.z=-j*.39
 if(rand()<.15)stone(land,x,y+.18,z,.074,pick([0xfff8d4,0xffb321,0xff8323]))
}
batch(land)
const world=new C.World({gravity:new C.Vec3(0,-12,0)})
world.defaultContactMaterial.friction=.12
const floor=new C.Body({shape:new C.Plane()});floor.quaternion.setFromEuler(-pi/2,0,0);world.addBody(floor)
const cells=new Map(),ore=[],drones=[],shots=[],dust=[],dirs=[[1,0],[0,1],[-1,0],[0,-1]],snap=x=>Math.round(x/2)*2
const key=(x,z)=>x+','+z,at=(x,z)=>cells.get(key(snap(x),snap(z)))
let steel=20,delivered=0,wave=0,hp=100,waiting=0,spawn=0,kills=0,selected=-1,rot=0,demand,capacity,paused=false,over=false,clock=0
let toastTime
function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastTime);toastTime=setTimeout(()=>$('toast').hidden=true,2200)}
function add(k,x,z,r=0,locked=false){
 let o=copy(k);scene.add(o);o.position.set(x,0,z);o.rotation.y=-r*pi/2
 let m={k,x,z,r,locked,o,t:0,h:5};cells.set(key(x,z),m)
 if(k===0||k===5){
 m.body=new C.Body({shape:new C.Box(new C.Vec3(1,k?.8:.24,k?.42:.76)),position:new C.Vec3(x,k?.8:.24,z)})
 m.body.quaternion.setFromEuler(0,-r*pi/2,0);world.addBody(m.body)}
}
function remove(m){cells.delete(key(m.x,m.z));scene.remove(m.o);if(m.body)world.removeBody(m.body)}
function save(){
 if(over)return
 try{localStorage.setItem('ridge-v1',JSON.stringify({steel,delivered,wave,layout:[...cells.values()].map(({k,x,z,r,locked})=>[k,x,z,r,locked])}))}catch{}
}
let data
try{data=JSON.parse(localStorage.getItem('ridge-v1'))}catch{}
if(data){({steel,delivered,wave}=data);data.layout.forEach(a=>add(...a))}
else{add(1,-4,0,0,true);add(0,-2,0,0,true);add(2,4,0,0,true);add(3,-6,-2,0,true)}
function hud(){
 demand=capacity=0
 for(let {k} of cells.values()){if(watts[k]>0)demand+=watts[k];else capacity-=watts[k]}
 $('steel').textContent=steel+' steel';$('power').textContent=demand+' / '+capacity+' kW';$('power').style.color=demand>capacity?'#ff7358':''
 let stage=delivered<5?0:wave===0&&!waiting&&!spawn&&!drones.length?1:2
 let [phase,goal,desc,label,n,max]=[
 ['01  /  PRODUCTION','First steel','Place two conveyors in the marked gap to feed the smelter.','Ore delivered',delivered,5],
 ['02  /  FORTIFY','Secure the valley','Build a cannon near the smelter. A powered cannon starts the first raid.','Cannons',[...cells.values()].filter(m=>m.k===4).length,1],
 ['03  /  DEFENSE','Drone wave '+(wave+1),waiting?'Incoming in '+Math.ceil(waiting)+'s. Expand production and reinforce the smelter.':'Protect the smelter. '+(drones.length+spawn)+' drones remaining.','Smelter integrity',hp,100]][stage]
 if(stage===0&&at(0,0)&&at(2,0))desc='Check the arrows. Ore must travel from the drill to the smelter.'
 if(demand>capacity)desc='Overload! Add a turbine or salvage equipment to restore power.'
 $('phase').textContent=phase;$('goal').textContent=goal;$('desc').textContent=desc
 $('progress').innerHTML='<span>'+label+'</span><span>'+n+' / '+max+'</span>';$('bar').style.width=Math.min(100,n/max*100)+'%'
}
function select(k){
 if(selected===k&&k>=0)rot=(rot+1)%4
 else rot=0
 selected=k
 document.querySelectorAll('nav button').forEach((b,i)=>b.classList.toggle('active',i===k))
 $('info').innerHTML=k<0?'Select a part to build':k===6?'Salvage • Click a player-built part to refund it':'<strong>'+names[k]+'</strong>　'+cost[k]+' steel　'+(watts[k]<0?'+':'')+Math.abs(watts[k])+' kW　'+['E →','S ↓','W ←','N ↑'][rot]
 preview()
}
function valid(x,z,k){
 let m=at(x,z)
 if(k<0)return 'Choose a part first'
 if(k===6)return !m?'Select a machine':m.locked?'Starter equipment is fixed':''
 if(m)return 'Occupied • Use Salvage to remove'
 if(Math.abs(x)>8||z>6||z< -4||z<river(x)+1)return 'Outside the build area'
 if(k===1&&!deposits.some(([a,b])=>a===x&&b===z))return 'Drills need orange ore deposits'
 if(steel<cost[k])return 'Need more steel • Salvage a part'
 return ''
}
function build(x,z){
 let err=valid(x,z,selected)
 if(err)return toast(err)
 if(selected===6){let m=at(x,z);steel+=cost[m.k];remove(m)}
 else{steel-=cost[selected];add(selected,x,z,rot)}
 save();hud();preview()
}
const pellet=new T.IcosahedronGeometry(.31,0)
function emit(m){
 let [a,b]=dirs[m.r],x=m.x+a*1.27,z=m.z+b*1.27
 if(ore.length>=42||ore.some(q=>q.body.position.distanceTo(new C.Vec3(x,.85,z))<.71))return
 let body=new C.Body({mass:1,shape:new C.Sphere(.31),position:new C.Vec3(x,1.12,z)})
 body.velocity.set(a,0,b);world.addBody(body);ore.push({body,o:mesh(scene,pellet,0xb55629,x,1,z,1,1,1),life:16})
}
function puff(x,y,z,c,v){
 let o=mesh(scene,rock,c,x,y,z,.12,.12,.12);o.castShadow=false;dust.push({o,v,t:1})
}
const enemy=new T.Group()
box(enemy,dark,0,0,0,.96,.53,.77);box(enemy,red,0,.21,0,.89,.28,.7);box(enemy,0xff401d,0,0,.41,.66,.12,.08)
for(let i of [-1,1]){cyl(enemy,black,i*.62,0,0,.34,.23);cyl(enemy,red,i*.62,.13,0,.31,.05)}
batch(enemy)
function fire(m,target){
 if(!target||m.t>0||demand>capacity)return
 let p=new V(m.x,1.42,m.z),v=target.position.clone().sub(p),d=v.length()
 if(d>9)return
 m.o.spin.rotation.y=m.r*pi/2-Math.atan2(v.z,v.x);m.t=.66
 v.normalize().multiplyScalar(14);v.y+=d/14*2
 shots.push({o:mesh(scene,rock,0xffba27,p.x,p.y,p.z,.17,.17,.17),v,t:1})
}
function step(dt){
 clock+=dt
 let on=demand<=capacity,armed=false
 for(let m of cells.values()){
 m.t-=dt
 if(m.k===3)m.o.spin.rotation.z+=dt*1.23
 if(!on)continue
 if(m.k===1){m.o.spin.rotation.y+=dt*3;if(m.t<=0){emit(m);m.t=1.47}}
 if(m.k===2&&m.t<=0){puff(m.x+.38,3.95,m.z-.22,0xe4e7de,new V(.54,1.13,-.2));m.t=.24}
 if(m.k===4){armed=true;let p=m.o.position;fire(m,drones.slice().sort((a,b)=>a.position.distanceTo(p)-b.position.distanceTo(p))[0])}
 }
 for(let q of ore.slice()){
 let b=q.body,p=b.position,m=at(p.x,p.z)
 if(on&&m?.k===0&&p.y>.44){
 let [a,c]=dirs[m.r],v=b.velocity
 v.x+=dt*9*(a*2.4-(a?0:(p.x-m.x)*5)-v.x)
 v.z+=dt*9*(c*2.4-(c?0:(p.z-m.z)*5)-v.z)}
 let arrive=on&&m?.k===2&&p.y>.48
 if(arrive||(q.life-=dt)<0){
 if(arrive){delivered++;steel+=3;save();hud()}
 world.removeBody(b);scene.remove(q.o);ore.splice(ore.indexOf(q),1)
 }}
 world.step(dt)
 for(let q of ore){q.o.position.copy(q.body.position);q.o.quaternion.copy(q.body.quaternion)}
 if(delivered>=5&&(wave||armed)&&!waiting&&!spawn&&!drones.length){waiting=wave?25:10;hud()}
 if(waiting>0){let last=Math.ceil(waiting);waiting=Math.max(0,waiting-dt);if(!waiting)spawn=4+wave*2;if(last!==Math.ceil(waiting))hud()}
 if(spawn&&Math.floor(clock/1.65)!==Math.floor((clock-dt)/1.65)){
 let o=enemy.clone();o.position.set(Math.random()*14-6,1.53,-12);o.health=2+Math.floor(wave/2);o.hit=0;scene.add(o);drones.push(o);spawn--;hud()}
 for(let d of drones.slice()){
 let p=d.position,v=new V(4,1.5,0).sub(p);d.hit-=dt
 let wall=at(p.x,p.z)
 if(v.length()<1.27||wall?.k===5){
 if(d.hit<0){d.hit=.84;if(wall?.k===5){if(--wall.h<=0)remove(wall)}else{hp=Math.max(0,hp-10);hud();if(!hp){over=true;paused=true;$('paused').textContent='Smelter lost · Click to retry';$('paused').hidden=false;return}}}}
 else p.addScaledVector(v.normalize(),dt*Math.min(2.3,1+wave*.11))
 }
 for(let q of shots.slice()){
 q.v.y-=4*dt;q.o.position.addScaledVector(q.v,dt)
 let d=drones.find(d=>d.position.distanceTo(q.o.position)<.78)
 if(d&&--d.health<=0){
 for(let i=0;i<9;i++)puff(...d.position.toArray(),i%2?orange:dark,new V(Math.random()*3-1.5,Math.random()*2,Math.random()*3-1.5))
 scene.remove(d);drones.splice(drones.indexOf(d),1);steel++
 if(!spawn&&!drones.length){wave++;hp=100;steel+=10;toast('Wave cleared • +10 steel');save()}
 hud()}
 if(d||(q.t-=dt)<=0){scene.remove(q.o);shots.splice(shots.indexOf(q),1)}
 }
 for(let q of dust.slice()){
 q.o.position.addScaledVector(q.v,dt);q.t-=dt*.68;q.o.scale.setScalar(.09+.19*Math.sin(q.t*pi))
 if(q.t<=0){scene.remove(q.o);dust.splice(dust.indexOf(q),1)}}
}

let yaw=.47,pitch=.68,dist=21,focus=new V(),drag=null,hover=null,ghost,keys=new Set()
const ray=new T.Raycaster(),floorPlane=new T.Plane(new V(0,1,0),0)
function view(){
 let d=dist*Math.max(1,1.35/camera.aspect)
 camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(d).add(focus)
 camera.lookAt(focus);camera.updateMatrixWorld()
}
function resize(){
 renderer.setPixelRatio(Math.min(1.5,devicePixelRatio,1920/innerWidth))
 renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();view()
}
onresize=resize;resize()
function tile(e){
 ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),camera)
 let p=ray.ray.intersectPlane(floorPlane,new V())
 return p?[snap(p.x),snap(p.z)]:null
}
let guides=[0,2].map(x=>{
 let o=group(scene,x,.12,0)
 for(let a of [-1,1]){
 for(let i=-2;i<=2;i++){
 box(o,yellow,a*.9,0,i*.36,.066,.052,.25)
 box(o,yellow,i*.36,0,a*.9,.25,.052,.066)}
 box(o,white,0,.025,a*.19,.12,.055,.56).rotation.y=a*.69}
 batch(o);return o
})
let grid=new T.GridHelper(18,9,0xfff6c3,0xfff6c3);grid.position.y=.035;grid.material.transparent=true;grid.material.opacity=.24;scene.add(grid)
let previewMat=new T.MeshBasicMaterial({color:cyan,transparent:true,opacity:.48,depthWrite:false})
function preview(){
 if(ghost)scene.remove(ghost)
 grid.visible=!!hover&&selected>=0&&!drag
 if(!grid.visible||!hover)return
 let [x,z]=hover
 if(Math.abs(x)>8||z< -4||z>6)return
 ghost=selected===6||at(x,z)?new T.Mesh(cube,previewMat):copy(selected)
 if(ghost.isMesh)ghost.scale.set(1.94,.06,1.94)
 ghost.position.set(x,.09,z);ghost.rotation.y=-rot*pi/2
 previewMat.color.set(valid(x,z,selected)||selected===6?red:cyan)
 ghost.traverse(m=>{if(m.isMesh){m.material=previewMat;m.castShadow=false}})
 scene.add(ghost)
}
function pan(x,z){
 focus.x=T.MathUtils.clamp(focus.x+x*Math.cos(yaw)+z*Math.sin(yaw),-9,9)
 focus.z=T.MathUtils.clamp(focus.z+z*Math.cos(yaw)-x*Math.sin(yaw),-6,7)
}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,b:e.button,moved:false}}
canvas.onpointermove=e=>{
 if(drag){
 let dx=e.clientX-drag.x,dy=e.clientY-drag.y
 if(!drag.moved&&Math.hypot(dx,dy)<5)return
 drag.moved=true;drag.x=e.clientX;drag.y=e.clientY
 if(drag.b===0){yaw-=dx*.007;pitch=T.MathUtils.clamp(pitch+dy*.005,.32,1.42)}
 else pan(-dx*dist/950,-dy*dist/690)
 view();hover=null
 }else hover=tile(e)
 preview()
}
canvas.onpointerleave=()=>{hover=null;preview()}
canvas.onpointercancel=()=>{drag=null}
canvas.onpointerup=e=>{
 if(drag&&!drag.moved&&drag.b===0&&!over&&$('menu').hidden){let p=tile(e);if(p)build(...p)}
 drag=null
}
canvas.ondblclick=e=>{let p=tile(e),m=p&&at(...p);if(m?.k===4&&drones.length){m.t=0;fire(m,drones.slice().sort((a,b)=>a.position.distanceTo(m.o.position)-b.position.distanceTo(m.o.position))[0])}}
canvas.onwheel=e=>{dist=T.MathUtils.clamp(dist*Math.exp(e.deltaY*.001),8,35);view();hover=null;preview()}
$('center').onclick=()=>{yaw=.47;pitch=.68;dist=21;focus.set(0,0,0);view();$('menu').hidden=true}
$('quality').onclick=()=>{renderer.shadowMap.enabled=!renderer.shadowMap.enabled;$('quality').textContent='Shadows '+(renderer.shadowMap.enabled?'on':'off')}
$('pause').onclick=()=>{if(over)return;paused=!paused;$('paused').hidden=!paused;$('pause').textContent=paused?'▶':'Ⅱ'}
$('help').onclick=$('resume').onclick=()=>{$('menu').hidden=!$('menu').hidden}
$('restart').onclick=()=>{if(confirm('Reset this valley and all progress?')){try{localStorage.removeItem('ridge-v1')}catch{}location.reload()}}
$('paused').onclick=()=>over?location.reload():$('pause').click()
onkeydown=e=>{
 let k=e.key.toLowerCase();keys.add(k)
 if(e.repeat)return
 if(k==='escape'){$('menu').hidden?select(-1):$('menu').hidden=true;return}
 if(!$('menu').hidden)return
 if(k===' '){e.preventDefault();$('pause').click()}
 if(k==='r'&&selected>=0)select(selected)
 if(/^[1-7]$/.test(k)&&selected!==+k-1)select(+k-1)
}
onkeyup=e=>keys.delete(e.key.toLowerCase());onblur=()=>keys.clear()
hud();select(0)
let last=performance.now(),acc=0
function frame(t){
 let dt=Math.min(.1,(t-last)/1000);last=t
 if(!paused&&$('menu').hidden&&!document.hidden){
 acc+=dt;while(acc>=1/60&&!over){step(1/60);acc-=1/60}
 }
 let dx=keys.has('d')-keys.has('a'),dz=keys.has('s')-keys.has('w')
 if(dx||dz){pan(dx*dt*8,dz*dt*8);view();hover=null;preview()}
 for(let g of guides)g.visible=!at(g.position.x,0)&&delivered<5
 renderer.render(scene,camera);requestAnimationFrame(frame)
}
if(location.hash==='#test')window.ridge={project(x,z){let v=new V(x,0,z).project(camera);return [(v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2]},advance(n){for(let i=0;i<n*60&&!over;i++)step(1/60);return {steel,delivered,wave,hp,demand,capacity}}}

