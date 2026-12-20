// Keep controls focused while cargo and factory inventories change.
function shipOrders(parent,id,submit,blueprint,shore=false){
 const panel=document.createElement('section')
 panel.className='orders'
 panel.style.cssText='background:#0f3039;border-left:3px solid #ffcb66;border-radius:6px;padding:10px;margin:10px 0'
 panel.innerHTML='<b>FLEET ORDERS</b><p></p><div></div><p></p><small></small>'
 parent.append(panel)
 const [,title,controls,bill,note]=panel.children
 const fleet=document.createElement('p')
 fleet.style.whiteSpace='pre-line'
 panel.append(fleet)
 function button(label,action){
 const b=document.createElement('button')
 b.textContent=label;b.onclick=action;controls.append(b)
 return b
 }
 let last='',count=2,role='cargo'
 return view=>{
 panel.hidden=!view||!view.bill&&!view.ships&&!blueprint
 if(panel.hidden)return
 const {leader,revision,free,batch,needs,stock,status}=view
 const key=JSON.stringify([view,count,role])
 if(key===last)return
 last=key
 const vesselName=kind=>kind==='cargo'?'hauler':'escort'
 title.textContent=batch?batch.count-batch.left+' / '+batch.count+' started · '+vesselName(batch.role)+' · '+batch.blocks+' blocks · '+batch.to:free+' free berths'
 const admin=leader===id
 const roster=(view.ships||[]).map(([n,kind,hp,load,remaining,firing])=>{
 const activity=remaining?(100-remaining)+'% built':firing?'In combat':kind==='cargo'?load+' ore aboard':'On patrol'
 return '#'+n+' '+vesselName(kind)+' · '+hp+' HP · '+activity
 }).join('\n')
 fleet.hidden=!roster
 if(fleet.textContent!==roster)fleet.textContent=roster
 if(view.bill){
 const {iron,steel,cpu,rebuild}=view.bill
 bill.textContent='In stock / unpaid · '+stock[0]+'/'+iron+' iron · '+stock[1]+'/'+steel+' steel · '+stock[2]+'/'+cpu+' CPUs'
 note.textContent=(rebuild?rebuild+' to replace · ':'')+status+(needs.length?' · Short '+needs.join(', '):'')
 }else{
 note.textContent=blueprint?'Workers collect supplies. The yard charges each copy when it starts.':shore?'Open K in orbit to order ships.':'Pilot your ship to queue copies.'
 bill.textContent=''
 }
 const layout=[revision,leader,free,!!batch,view.replace].join()
 if(panel.layout!==layout){
 panel.layout=layout;controls.replaceChildren()
 if(batch&&admin)button('Cancel unstarted',()=>submit({op:'batchShips',revision,cancel:true}))
 if(!batch&&admin&&blueprint&&free>0){
 count=Math.min(count,free)
 const quantity=button('',()=>{count=count%free+1;preview()})
 const type=button('',()=>{role=role==='cargo'?'guard':'cargo';preview()})
 const order=button('Queue copies',()=>submit({op:'batchShips',revision,role,count}))
 function preview(){
 quantity.textContent='Copies · '+count
 type.textContent=role==='cargo'?'Hauler':'Escort'
 order.textContent='Queue '+count+' '+vesselName(role)+(count===1?'':'s')
 order.disabled=role==='guard'&&!blueprint.guns
 panel.quote=order.disabled?'Add a cannon for escorts':count*blueprint.cost+' iron · '+count*blueprint.steel+' steel · '+count+' CPUs'
 if(!view.bill)bill.textContent=panel.quote
 }
 preview()
 }
 if(!admin&&!batch)controls.textContent='Leader schedules copies'
 if(shore&&admin)button('Rebuild losses · '+(view.replace?'ON':'OFF'),()=>submit({op:'replace',enabled:!view.replace}))
 }
 if(!view.bill&&panel.quote&&admin&&free)bill.textContent=panel.quote
 }
}
function freightBoard(parent,id,submit,guide){
 const board=document.createElement('div'),text=document.createElement('p')
 board.className='freight';board.style.cssText='border-left:3px solid #55ddbf;padding:0 10px;margin:12px 0'
 board.append(text);parent.append(board)
 let kind=4,index=0,last='',goals=[3,6,12,24]
 function button(label,act){
 const b=document.createElement('button');b.textContent=label;b.onclick=act;board.append(b);return b
 }
 return order=>{
 board.hidden=!order
 if(!order)return
 const {revision,leader,done,goal,flying}=order
 const active=order.kind&&done<goal
 const label=order.kind?(active?'Requested':'Delivered')+' · '+done+'/'+goal+' '+minerals[order.kind]+' at Juniper · '+flying+' in transit':leader===id?'Orbital freight · Request a delivery to Juniper':'Orbital freight · No open request'
 if(text.textContent!==label)text.textContent=label
 const key=[leader,revision,!!active].join()
 if(key===last)return
 last=key;board.replaceChildren(text)
 if(active&&guide)button(order.kind===4?'Mine & return':'Find '+minerals[order.kind],()=>guide(order.kind))
 if(leader!==id)return
 if(!active){
 const material=button(minerals[kind],()=>{kind=kind%4+1;material.textContent=minerals[kind]})
 const amount=button(goals[index]+' units',()=>{index=(index+1)%goals.length;amount.textContent=goals[index]+' units'})
 button('Request ore',()=>submit({revision,kind,goal:goals[index]}))
 }
 if(order.kind)button(active?'Cancel request':'Clear receipt',()=>submit({revision,cancel:true}))
 }
}
function beltReport(el,belt){
 if(!el||!belt)return
 const key=JSON.stringify(belt)
 if(el.report===key)return
 el.report=key;el.replaceChildren()
 const title=document.createElement('strong')
 title.textContent='Asteroid freight · '+belt.delivered+' crystal delivered'
 el.append(title)
 for(const q of belt.ships){
 const row=document.createElement('p'),gauge=document.createElement('meter')
 row.textContent='#'+(-q.id)+' · Crystal '+(q.node+1)+' · '+q.left+' left · '+q.state+' '
 gauge.max=q.capacity;gauge.value=q.load;gauge.style.width='60px'
 gauge.setAttribute('aria-label','Crystal cargo')
 row.append(gauge,' '+q.load+'/'+q.capacity)
 el.append(row)
 }
}
// Reduce only the 3D drawing buffer. The HUD, pointer coordinates and host
// physics stay in their own coordinate and time systems.
function frameBudget(){
 let slow=0,fast=0,level=0,cooldown=0
 return (ms,active)=>{
 if(!active||ms<=0){slow=fast=0;return level}
 if(cooldown>0){cooldown--;return level}
 slow=ms>42?slow+1:Math.max(0,slow-2)
 fast=ms<20?fast+1:0
 if(level<2&&slow>=6){level++;slow=fast=0;cooldown=5}
 else if(level>0&&fast>=240){level--;slow=fast=0;cooldown=90}
 return level
 }
}
function islandRun(){
 const s=new T.Scene(),cam=new T.PerspectiveCamera(68,1,.06,3800),sun=lights(s)
 const v=(...a)=>new V(...a),X=Math.sin,Z=Math.cos,clamp=T.MathUtils.clamp
 s.background=new T.Color(0x8fd4ee);s.fog=new T.FogExp2(0xfcdab4,.0066)
 sun.color.set(0xffdaa8);sun.intensity=2.36;sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.018;sun.shadow.bias=-.0004
 Object.assign(sun.shadow.camera,{top:24,bottom:-24,left:-24,right:24,near:.1,far:100});sun.shadow.camera.updateProjectionMatrix();s.add(sun.target)
 function beachHeight(a,x,z){
 let dx=x-a.x,dz=z-a.z,r=Math.hypot(dx,dz),q=Math.atan2(dz,dx),u=r/a.radius
 let b=a.radius-r+Math.sin(q*3+a.id)*1.45+Math.cos(q*7)*.74+Math.sin(x*.87+z*.24)*.25
 return Math.min(1.7,b*.19)+Math.max(0,1-u*1.52)**1.6*(4.2+2*Math.sin(dx*.3)+2*Math.cos(dz*.35))
}
function gatherAt(a,i){
 if(i>=18){
 let n=i-18,q=n*2.4,r=a.radius*(.21+.48*(.5+.5*Math.sin(n*53+a.id*7)))
 return {x:a.x+Math.sin(q)*r,z:a.z+Math.cos(q)*r}}
 let q=i*2.39996,r=a.radius*(.7+.15*Math.sin(i*2))
 if(i===0)return {x:a.x+1.6,z:a.z-a.radius+4}
 if(i===1)return {x:a.x+4.9,z:a.z-a.radius+4.3}
 return {x:a.x+Math.sin(q)*r,z:a.z+Math.cos(q)*r}
}
const clouds=group(s),heavens=group(s)
 const skyDome=new T.Mesh(new T.SphereGeometry(1550,36,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`
 varying vec3 dir;
 void main(){
 vec3 w=normalize(dir);float h=max(w.y,0.);float d=max(0.,dot(w,normalize(vec3(.14,.196,-1.))));
 vec3 sky=mix(vec3(1.,.83,.65),vec3(.31,.72,.88),smoothstep(0.,.31,h));
 sky=mix(sky,vec3(.05,.285,.60),smoothstep(.2,.92,h));
 sky+=pow(d,26.)*vec3(.42,.25,.08)+pow(d,550.)*vec3(.4,.45,.35)+smoothstep(.998,.9982,d);
 gl_FragColor=vec4(sky,1.);}`}))
 s.add(skyDome);skyDome.renderOrder=-20
 const water=new T.ShaderMaterial({uniforms:{clock:{value:0},isle:{value:new T.Vector4()}},vertexShader:`
 varying vec3 p;uniform float clock;
 void main(){vec3 a=position;vec3 w=(modelMatrix*vec4(a,1.)).xyz;
 w.y=.13*sin(w.x*.36+clock*1.4)+.09*cos(w.z*.64+clock)+.038*sin(dot(w.xz,vec2(.94,.45))+clock*2.);
 p=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,fragmentShader:`
 varying vec3 p;uniform vec4 isle;uniform float clock;
 float noise(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
 void main(){
 vec2 a=p.xz-isle.xy;float r=length(a);float q=atan(a.y,a.x);
 float d=r-isle.z-1.45*sin(q*3.+isle.w)-.74*cos(q*7.)-.25*sin(p.x*.87+p.z*.24)+p.y*5.;
 float l=distance(cameraPosition,p);vec2 u=p.xz;
 float waves=sin(u.y*4.2+sin(u.x*1.8+clock)+clock*1.7)+cos(u.x*3.2+u.y*2.1+clock)+sin(u.y*12.+u.x*1.3+clock*3.);
 vec3 sea=mix(vec3(.44,.91,.84),vec3(.03,.67,.72),smoothstep(0.,11.,d+waves*.6));
 sea=mix(sea,vec3(.02,.28,.53),smoothstep(10.,88.,d+waves*2.));
 float foam=smoothstep(.55,-.25,d+waves*.2)+smoothstep(.91,1.,sin(d*2.6-clock*1.3+waves*.38))*smoothstep(6.,.6,d)*.72;
 vec3 look=normalize(p-cameraPosition);float shine=pow(max(dot(look,normalize(vec3(.14,-.15,-1.))),0.),22.);
 sea+=vec3(.07,.085,.08)*waves*.32+vec3(.96,.81,.54)*shine*(.24+smoothstep(1.31,2.2,waves));
 sea+=vec3(.29)*smoothstep(2.47,2.87,waves);
 sea=mix(sea,vec3(.9,1.,.97),clamp(foam,0.,1.));
 gl_FragColor=vec4(mix(sea,vec3(1.,.84,.69),smoothstep(62.,365.,l)),1.);}`})
 // One dynamic mesh for the visible wind. The ribbon tangent follows the host's local wind field.
 const threads=48,segments=14,windMesh=new T.BufferGeometry()
 const points=new T.BufferAttribute(new Float32Array(threads*(segments+1)*6),3).setUsage(T.DynamicDrawUsage)
 const faces=[]
 for(let j=0;j<threads;j++)for(let i=0;i<segments;i++){
 let n=2*(j*(segments+1)+i);faces.push(n,n+1,n+2,n+2,n+1,n+3)}
 windMesh.setAttribute('position',points);windMesh.setIndex(faces)
 const windTrails=new T.Mesh(windMesh,new T.MeshBasicMaterial({side:T.DoubleSide,color:0xe0fff4,transparent:true,opacity:.69,depthWrite:false}))
 windTrails.frustumCulled=false;s.add(windTrails)
 function drawWind(t,x,z){
 for(let j=0;j<threads;j++){
 const lane=Math.round(x/84)+Math.floor(j/16)-1
 const cx=lane*84+X(j*7.134)*20,cz=Math.round(z/38)*38+(j%8-3.5)*38+Z(j*3.22)*12
 const speed=-12*Z(cx*pi/84),phase=(t*.27+j*.618)%1
 const shore=world.islands.some(a=>(a.x-cx)**2+(a.z-cz)**2<(a.radius+14)**2)
 for(let i=0;i<=segments;i++){
 let f=i/segments,u=(phase-.5)*3.2+(f-.5)*1.4
 let width=shore?0:.115*X(pi*f)*X(pi*phase)
 let y=1.84+X(j*56)*.71+.26*X(f*5+j+t*.6)
 let n=(j*(segments+1)+i)*2
 points.setXYZ(n,cx+3*u,y-width,cz+speed*u)
 points.setXYZ(n+1,cx+3*u,y+width,cz+speed*u)
 }}
 points.needsUpdate=true}
 const sea=new T.Mesh(new T.PlaneGeometry(550,550,174,174).rotateX(-pi/2),water);s.add(sea)
 seed=731
 for(let i=0;i<25;i++){
 let a=i*2.4,y=15+rand()*26
 for(let j=-3;j<=3;j++)mesh(clouds,rock,white,X(a)*168+j*5,y+rand()*2,Z(a)*168,5+rand()*8,1.5+rand()*3,4)}
 batch(clouds);clouds.children[0].castShadow=false;clouds.children[0].material=new T.MeshBasicMaterial({color:0xfff0df,fog:false,transparent:true,opacity:.46,depthWrite:false})
 for(let [x,y,z,r,c] of [[142,54,-161,19,0xf5a276],[-71,39,-220,16,0x86a1e7],[155,38,50,22,0x9f78cb],[-125,82,155,27,0xc4d983]]){
 let o=group(heavens,x,y,z)
 let mat=new T.ShaderMaterial({transparent:true,uniforms:{tint:{value:new T.Color(c)}},vertexShader:'varying vec3 n;void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 n;uniform vec3 tint;void main(){vec3 v=normalize(n);float lit=smoothstep(-.35,.38,dot(v,normalize(vec3(-1.,.44,.27))));vec3 col=mix(vec3(.29,.32,.5),sqrt(tint),lit);col+=vec3(.07,.055,.04)*sin(v.y*34.+v.x*3.)*lit;col+=vec3(.42,.49,.5)*pow(1.-max(0.,v.z),3.);gl_FragColor=vec4(col,.84);}'})
 let m=mesh(o,new T.SphereGeometry(1,52,36),mat,0,0,0,r,r,r);m.castShadow=false
 if(c===0xf5a276)for(let j=0;j<4;j++){let ring=new T.Mesh(new T.RingGeometry(r*1.25+j*2,r*1.31+j*2,100),new T.MeshBasicMaterial({color:0xffe7bc,transparent:true,opacity:.85,side:T.DoubleSide,fog:false}));o.add(ring);ring.rotation.set(1.26,.13,-.38)}}
 const colors=[0x8c5735,0x718a9f,0xec8144,0x70758e,0x7c4fe4]
 const terrain=new Map(),drops=new Map()
 function palm(o,x,y,z,h){
 let p=group(o,x,y-.28,z);p.rotation.y=rand()*6.28
 for(let i=0;i<9;i++){
 let w=i/9
 let seg=cyl(p,i%2?0x91613a:0x83512f,w*w*h*.22,h*(w+.055),0,h*(.043-.021*w),h*.14,.83,8)
 seg.rotation.z=-w*.44}
 let crown=group(p,h*.22,h,0)
 for(let j=0;j<12;j++){
 let frond=group(crown);frond.rotation.y=j*2.4;frond.rotation.z=.22+rand()*.7
 let tint=pick([0x196442,0x368d43,0x79b840,0x4a9f39,0x9ac23b])
 for(let i=0;i<11;i++){
 let u=i/11,f=u*.56*h,w=(.055+.155*X(pi*u))*h
 let leaf=box(frond,tint,f,-u*u*.32*h,0,.061*h,.011*h,w);leaf.rotation.z=-Math.atan(1.22*u);leaf.rotation.x=rand()*.31-.14
 }}
 for(let i=0;i<5;i++)stone(crown,rand()*.6-.3,-.21,rand()*.55-.25,h*.041,0x774020)
 }
 let treeModel
 function island(a){
 seed=a.id*659+731
 let o=group(s,a.x,0,a.z),r=a.radius,detail=a.tier===0?76:48
 let surf=new T.PlaneGeometry(r*2.6,r*2.6,detail,detail).rotateX(-pi/2).toNonIndexed(),att=surf.attributes.position,cols=[]
 for(let i=0;i<att.count;i+=3){
 let h=0;for(let j=0;j<3;j++){let k=i+j,y=beachHeight(a,att.getX(k)+a.x,att.getZ(k)+a.z);att.setY(k,y);h+=y/3}
 let c=new T.Color(0xd9a76a).lerp(new T.Color(0xffdf9e),clamp(h*1.6,0,1)).lerp(new T.Color(0x87b448),clamp((h-1.41+rand()*.18)*3.3,0,1)).multiplyScalar(.907+.104*rand())
 for(let k=0;k<3;k++)cols.push(c.r,c.g,c.b)}
 surf.setAttribute('color',new T.Float32BufferAttribute(cols,3));surf.computeVertexNormals()
 let land=new T.Mesh(surf,mergedMaterial);land.receiveShadow=true;o.add(land)
 let props=group(o)
 for(let i=0;i<(a.tier?250:840);i++){
 let angle=rand()*pi*2,rad=(.28+rand()*.79)*r,x=X(angle)*rad,z=Z(angle)*rad,y=beachHeight(a,x+a.x,z+a.z)
 if(y<.04)continue
 if(y<1.5){
 if(i%3===0)stone(props,x,y,z,.026+rand()*.085,pick([0xffebcd,0xaf8761,0xd29068]))
 continue}
 let leaf=mesh(props,rock,pick([0x398440,0x70ad3e,0xcdce4e]),x,y+.18,z,.13,.19+rand()*.34,.097)
 leaf.rotation.z=rand()*1.8-.9
 if(i%14===0)stone(props,x,y+.38,z,.12,pick([0xff6a33,0xffc120,0xfff8dc]))}
 batch(props)
 let loot=[]
 for(let i=0;i<18;i++){
 let q=gatherAt(a,i),m=group(o,q.x-a.x,beachHeight(a,q.x,q.z)+.08,q.z-a.z)
 if(!a.tier){
 for(let j=-1;j<=1;j++){let branch=cyl(m,j?0x825438:0xa17240,0,.09,j*.16,.091,1.48+rand()*.49,.68,7)
 branch.rotation.z=pi/2;branch.rotation.y=rand()*.49}
 }else for(let j=-1;j<=1;j++)stone(m,j*.4,.21,0,.58,colors[a.tier])
 batch(m);m.userData={island:a.id,node:i};loot.push(m)}
 for(let i=0;i<(a.tier?18:35);i++){
 let q=gatherAt(a,i+18),m=group(o,q.x-a.x,beachHeight(a,q.x,q.z),q.z-a.z)
 if(i%4===0){
 let quartz=i%8===4
 stone(m,0,0,0,1.2,quartz?0xbacada:0x454453)
 for(let j=0;j<6;j++)stone(m,X(j*2.4)*.65,.55,Z(j*2.4)*.65,.48,quartz?0xf7fafa:0x1e2630)
 batch(m)
 }else{
 if(!treeModel){treeModel=new T.Group();palm(treeModel,0,0,0,6);batch(treeModel)}
 m.add(treeModel.children[0].clone());m.scale.setScalar(.68+rand()*.66);m.rotation.y=rand()*6.28}
 m.userData={island:a.id,node:i+18,resource:i%4?'wood':i%8?'quartz':'coal'};loot.push(m)}
 drops.set(a.id,loot)
 return o
 }

 const templates=[]
 function actor(k,seated=false){
 let o=new T.Group()
 if(k===0||k===5){
 if(k===5){
 box(o,yellow,0,.83,0,.56,.64,.49);box(o,black,0,1.36,0,.55,.4,.52);box(o,cyan,0,1.4,-.26,.35,.082,.06)
 for(let j of [-1,1])box(o,dark,j*.18,.34,0,.26,.67,.33)
 }else{
 const skin=0xa66848
 mesh(o,rock,skin,0,1.51,0,.196,.259,.197)
 mesh(o,rock,0x402421,0,1.65,.032,.218,.204,.225)
 cyl(o,0x286753,0,1.19,0,.22,.51,1.16,8)
 for(let i=0;i<12;i++){
 let a=i*pi/6,leaf=group(o);leaf.rotation.y=a
 mesh(leaf,rock,i%2?0x669f38:0x88be40,0,.84,.266,.107,.298,.051).rotation.x=-.32
 mesh(leaf,rock,i%2?0xa6cf45:0x66aa48,0,1.28,.208,.095,.168,.046).rotation.x=-.55}
 cyl(o,0xd9a255,0,1.035,0,.259,.082,.96,12)
 for(let j of [-1,1]){
 mesh(o,rock,0x2c2130,j*.071,1.515,-.179,.027,.035,.023)
 mesh(o,rock,skin,j*.29,.795,0,.113,.12,.124)
 cyl(o,0x729f32,j*.27,.946,0,.09,.085)}
 mesh(o,rock,0xa5d34a,.114,1.82,.01,.077,.177,.047).rotation.z=-.62
 cyl(o,0x405c50,0,.86,0,.29,.4,.8,8)
 for(let j of [-1,1]){
 cyl(o,skin,j*.255,1.1,0,.073,.59,1.17,7).rotation.z=j*.09
 if(seated){
 cyl(o,skin,j*.13,.77,-.18,.086,.4,1,7).rotation.x=pi/2
 cyl(o,skin,j*.13,.57,-.39,.08,.39,1,7)
 mesh(o,rock,0x734428,j*.13,.35,-.43,.096,.079,.15)
 box(o,orange,j*.115,1.19,-.18,.18,.39,.13)
 box(o,orange,j*.115,1.19,.18,.18,.39,.13)
 box(o,white,j*.115,1.22,.25,.17,.07,.015)
 }else{
 cyl(o,skin,j*.124,.42,0,.083,.71,1.19,7)
 mesh(o,rock,0x734428,j*.128,.082,-.068,.096,.079,.163)}}
 }
 }else if(k===1){
 for(let j=-2;j<=2;j++){
 cyl(o,j%2?0xac6030:0xc07b39,j*.53,.13,0,.29,4.1).rotation.x=pi/2
 for(const end of [-1,1]){
 cyl(o,0xf1b866,j*.53,.13,end*2.057,.227,.016).rotation.x=pi/2
 for(const shift of [-.03,.03])cyl(o,0x754529,j*.53,.13,end*1.8+shift,.298,.044).rotation.x=pi/2
 }}
 for(let i=-5;i<=5;i++){
 box(o,[0xda934b,0xe9a95f,0xc88043][(i+6)%3],0,.432,i*.284,2.51,.081,.268)
 for(const side of [-1,1])cyl(o,0x854528,side*1.05,.475,i*.284,.025,.009,1,6)
 }
 for(const side of [-1,1]){
 box(o,0x80472b,0,.406,side*1.65,2.73,.13,.22)
 for(const z of [-1.64,.48,1.65]){
 cyl(o,0x915129,side*1.18,.61,z,.063,.43,.92,8)
 for(let k=0;k<3;k++)cyl(o,0xffcd81,side*1.18,.71+k*.03,z,.071,.026)
 }
 cyl(o,0xe5a85e,side*1.18,.73,0,.026,3.31,1,6).rotation.x=pi/2
 }
 for(const x of [-.58,.54]){
 box(o,0x7f4828,x,.65,1.19,.42,.39,.26)
 box(o,0xf1b964,x,.849,1.19,.79,.098,.44)
 }
 cyl(o,0x753f23,0,1.7,-.83,.072,3.3,.82,10)
 for(const y of [.5,.76,2.04,3.19])for(let k=0;k<4;k++)cyl(o,0xf6c078,0,y+k*.032,-.83,.085,.029)
 cyl(o,0x895432,1.12,.87,-.56,.028,.94)
 cyl(o,orange,1.12,1.34,-.56,.045,.07)
 batch(o)
 for(const j of [1,-1]){
 const cloth=group(o);cloth.name=j===1?'main':'wing';cloth.visible=j===1
 // Lift the boom clear of both seated sightlines. The panels bow
 // forward between the two spars, leaving the bow and cargo in view.
 const tint=j===1?orange:0x18a398
 for(let i=0;i<6;i++){
 const y=2.12+i*.185
 const z=h=>-.83-.135*X((h-2.12)*pi/1.11)
 const panel=box(cloth,i===1?tint:i%2?white:0xffe5ac,j*.63,y+.0925,(z(y)+z(y+.185))*.5,1.22,.2,.036)
 panel.rotation.x=Math.atan2(z(y+.185)-z(y),.185)
 }
 for(const y of [2.10,3.24]){
 cyl(cloth,0x824122,j*.65,y,-.83,.041,1.36,.91,8).rotation.z=pi/2
 for(const x of [.14,1.16,1.21])cyl(cloth,0xffcc75,j*x,y,-.83,.05,.037).rotation.z=pi/2
 }
 }
 for(const side of [-1,1]){
 const rail=group(o);rail.name=side<0?'portRail':'starboardRail';rail.visible=false
 box(rail,0x8d542c,1.94*side,.34,0,.13,.14,3.92)
 for(const z of [-1.72,0,1.72])box(rail,0xe1a357,1.57*side,.35,z,.91,.12,.13)
 }
 for(const f of floats){
 const pod=group(o,f.x,0,-f.forward);pod.name='float'+f.bit;pod.visible=false
 const tint=f.side?0x27b6aa:0xf16a38
 cyl(pod,tint,0,-.075,0,.296,1.54,1,12).rotation.x=pi/2
 for(const sign of [-1,1]){
 cyl(pod,white,0,-.075,.66*sign,.3,.095,1,12).rotation.x=pi/2
 cyl(pod,dark,0,-.075,.774*sign,.24,.024,1,12).rotation.x=pi/2
 box(pod,0x87512b,0,.25,sign*.34,.65,.16,.14)
 }
 for(const offset of [-1,0,1])box(pod,0xeab266,offset*.2,.373,0,.19,.1,1.34)
 box(pod,tint,0,.433,0,.58,.028,.12)
 }
 const board=group(o);board.name='keel';board.visible=false
 for(const j of [-1,1]){
 box(board,dark,j*1.32,-.19,.06,.11,1.02,.64)
 box(board,0x18a398,j*1.32,.39,.06,.15,.18,.68)
 }
 const blade=group(o,0,0,1.98);blade.name='rudder';blade.visible=false
 box(blade,dark,0,.22,0,.11,1.28,.11)
 box(blade,orange,0,-.12,.23,.13,.88,.5)
 box(blade,0x995833,0,.83,-.37,.12,.12,.86)
 const vane=group(o,1.12,1.24,-.56);vane.name='vane';vane.visible=false;vane.rotation.order='YXZ'
 for(let i=0;i<4;i++)cyl(vane,i%2?orange:white,0,0,-.088-i*.135,.102-i*.014,.136,1-.014/(.102-i*.014),10).rotation.x=-pi/2
 cyl(vane,0x863510,0,0,-.013,.079,.023,1,10).rotation.x=-pi/2
 }else if(k===2){
 const hull=new T.Shape()
 hull.moveTo(-1.19,-2.05);hull.lineTo(-1.19,1.07)
 hull.quadraticCurveTo(-1.11,2.03,0,2.64)
 hull.quadraticCurveTo(1.11,2.03,1.19,1.07);hull.lineTo(1.19,-2.05);hull.closePath()
 const section=new T.ExtrudeGeometry(hull,{depth:1,bevelEnabled:false,curveSegments:5}).rotateX(-pi/2)
 for(let [y,h,w,col] of [[-.55,.42,.86,dark],[-.13,.39,.96,orange],[.26,.17,1,white],[.43,.07,1.025,dark],[.5,.13,1,orange],[.63,.03,.925,0xc88748]])
 mesh(o,section,col,0,y,0,w,h,w)
 box(o,dark,0,.53,2.17,.68,1.22,.58);box(o,orange,0,1.11,2.17,.7,.12,.6)
 for(let i=0;i<3;i++)box(o,rim,0,.73+i*.085,2.47,.49,.035,.03)
 box(o,white,0,.88,-.78,1.66,.55,.43)
 for(const x of [-.79,.79])box(o,iron,x,1.33,-.91,.046,.43,.06).rotation.x=.29
 box(o,iron,0,1.53,-.85,1.64,.04,.055)
 cyl(o,iron,0,1.25,-.45,.045,.21).rotation.x=pi/2
 for(let i=-3;i<=3;i++)box(o,0x92542b,i*.29,.665,.3,.012,.012,3.14)
 for(let j of [-1,1]){
 box(o,white,j*1.105,.76,.45,.15,.27,3.2)
 for(let z of [-.63,1.25]){
 cyl(o,dark,j*1.26,.44,z,.11,.72)
 cyl(o,white,j*1.26,.4,z,.12,.49)}
 mesh(o,new T.TorusGeometry(.284,.084,7,20),orange,j*1.265,.59,.35,1,1,1).rotation.y=pi/2
 for(let k of [-1,1])box(o,white,j*1.265,.59,.35+.284*k,.18,.106,.165)
 for(let z of [-1.54,-.94])cyl(o,white,j*.96,.93,z,.039,.57)
 box(o,white,j*.96,1.22,-1.24,.066,.066,.68)
 mesh(o,rock,j<0?0xff5244:0x40fbb4,j*.96,1.29,-1.54,.085,.085,.085)}
 box(o,dark,0,1.25,-.54,.86,.22,.15)
 for(const side of [-1,1]){
 const dial=group(o,side*.307,1.257,-.45)
 cyl(dial,rim,0,0,0,.1,.033,1,24).rotation.x=pi/2
 cyl(dial,0x13242d,0,0,.019,.09,.011,1,24).rotation.x=pi/2
 for(let i=0;i<(side<0?10:16);i++){
 const mark=group(dial)
 mark.rotation.z=side<0?2.35-i*4.7/9:i*pi/8
 box(mark,i===0?cyan:side<0&&i>=8?orange:white,0,.073,.026,.008,i%4?.014:.023,.004)
 }
 }
 cyl(o,0x127478,0,1.25,-.45,.075,.036).rotation.x=pi/2
 box(o,white,0,.87,1.45,1.96,.25,.58);box(o,0x16758a,0,1.02,1.74,1.96,.54,.15)
 }else if(k===3){
 cyl(o,orange,0,1,0,.71,6.4,.28).rotation.x=pi/2;box(o,white,0,1,0,9.1,.25,1.74)
 // Open flight deck. The raised coaming leaves a sight line over the nose.
 box(o,dark,0,1.44,-.74,1.08,.23,1.55)
 box(o,0x885333,0,1.67,-.06,.58,.52,.16)
 // Raised observation seat behind the pilot.
 box(o,dark,0,1.64,.82,1.04,.35,1.22)
 box(o,0x885333,0,1.85,.84,.7,.14,.72)
 box(o,0x885333,0,2.09,1.18,.7,.58,.15)
 for(const side of [-1,1])box(o,orange,.5*side,1.9,.82,.09,.24,1.22)
 box(o,iron,0,1.6,-1.55,1.05,.29,.14)
 box(o,dark,0,1.6,-1.46,1.01,.27,.07)
 for(const side of [-1,1]){
 box(o,orange,.51*side,1.54,-.72,.089,.24,1.62)
 box(o,white,.51*side,1.67,-.72,.091,.036,1.62)
 box(o,iron,.485*side,1.91,-1.54,.026,.41,.039).rotation.x=.32
 }
 for(let d=-1;d<=1;d++){
 const dial=group(o,d*.316,1.61,-1.418)
 cyl(dial,rim,0,0,0,.118,.018,1,28).rotation.x=pi/2
 cyl(dial,0x102531,0,0,.012,.108,.014,1,28).rotation.x=pi/2
 if(d){
 for(let i=0;i<=12;i++){
 const tick=group(dial)
 tick.rotation.z=2.4-i*.4
 box(tick,d<0&&i>=6&&i<=10?cyan:d>0&&i<5?red:white,0,.09,.022,.007,i%2?.012:.024,.004)
 }
 }else{
 for(const side of [-1,1])box(dial,orange,side*.06,0,.038,.054,.009,.004)
 box(dial,orange,0,0,.038,.014,.014,.004)
 }
 }
 for(const side of [-1,1]){
 box(o,orange,side*4.19,1,0,.74,.28,1.75)
 box(o,0x087c91,side*3.43,1,0,.27,.27,1.75)
 box(o,side<0?red:0x34df97,side*4.51,1,-.62,.16,.23,.35)
 box(o,dark,side*.96,.62,.34,.12,.86,.15).rotation.z=side*.34
 cyl(o,black,side*1.08,.28,.34,.28,.21).rotation.z=pi/2
 cyl(o,white,side*1.08,.28,.34,.13,.25).rotation.z=pi/2
 }
 for(const side of [-1,1]){
 box(o,0x087c91,side*1.09,.23,0,.47,.31,3.35)
 box(o,orange,side*1.09,.39,0,.49,.07,3.36)
 box(o,0x087c91,side*1.09,.34,-1.91,.47,.3,.67).rotation.x=.44
 }
 cyl(o,dark,0,.36,-2.32,.068,.47)
 cyl(o,black,0,.21,-2.32,.21,.18).rotation.z=pi/2
 box(o,0x087c91,0,2.21,2.75,.22,.27,1.02)
 box(o,orange,0,1.46,2.75,.2,1.86,1);box(o,white,0,1,2.61,3.6,.21,.82)
 }else{
 mesh(o,rock,0x733963,0,1.1,0,1.36,1.44,1.1)
 for(let j of [-1,1]){cyl(o,0xffc792,j*.74,2.48,0,.31,1.09,0).rotation.z=-.34*j;box(o,red,j*.37,1.57,.94,.44,.21,.23);box(o,black,j*.56,.43,0,.57,.66,1.38)}
 }
 if(k===1){for(const part of o.children)if(part.name)batch(part)}else batch(o)
 if(k===1)for(const sign of [-1,1]){
 const oar=group(o,sign*1.18,.73,.58)
 oar.name=sign<0?'portOar':'starboardOar';oar.visible=false
 box(oar,0x95562b,sign*.62,0,0,2.4,.062,.062)
 box(oar,0xf5b43a,sign*1.65,0,0,.58,.056,.22)
 box(oar,white,sign*1.82,0,0,.074,.063,.23)
 batch(oar)
 }
 if(k===3){
 const glass=box(o,new T.MeshBasicMaterial({color:0x85ecff,transparent:true,opacity:.12,depthWrite:false}),0,1.91,-1.54,.949,.4,.012)
 glass.rotation.x=.32;glass.castShadow=false
 for(const side of [-1,1]){
 const hand=group(o,side*.316,1.61,-1.387)
 hand.name=side<0?'groundSpeed':'verticalSpeed'
 box(hand,orange,0,.04,0,.009,.083,.005)
 cyl(hand,yellow,0,0,.005,.014,.01).rotation.x=pi/2
 batch(hand)
 }
 const horizon=group(o,0,1.61,-1.389);horizon.name='horizon'
 box(horizon,cyan,0,.006,0,.138,.009,.005)
 box(horizon,0xd39658,0,-.006,0,.138,.009,.005)
 batch(horizon)
 }
 if(k===2){
 const shaft=group(o,0,1.25,-.335);shaft.rotation.x=-.31
 const wheel=group(shaft);wheel.name='wheel'
 mesh(wheel,new T.TorusGeometry(.19,.026,8,24),black,0,0,0,1,1,1)
 for(let i=0;i<3;i++){
 const spoke=group(wheel);spoke.rotation.z=(i+.5)*2*pi/3
 box(spoke,rim,0,.092,0,.035,.18,.03)}
 cyl(wheel,dark,0,0,.01,.063,.06).rotation.x=pi/2
 cyl(wheel,orange,0,0,.044,.042,.012).rotation.x=pi/2
 box(wheel,orange,0,.19,0,.055,.055,.055)
 batch(wheel)
 for(const side of [-1,1]){
 const needle=group(o,side*.307,1.257,-.415)
 needle.name=side<0?'speed':'north'
 needle.rotation.z=side<0?2.35:0
 box(needle,orange,0,.031,0,.012,.062,.006)
 if(side>0)box(needle,white,0,-.031,0,.012,.062,.006)
 cyl(needle,yellow,0,0,.004,.013,.009).rotation.x=pi/2
 batch(needle)
 }
 const glass=box(o,new T.MeshBasicMaterial({color:0x72deec,transparent:true,opacity:.23,depthWrite:false}),0,1.33,-.91,1.54,.4,.038)
 glass.rotation.x=.29;glass.castShadow=false}
 return o
 }
 for(let i=0;i<=5;i++)templates.push(actor(i))
 for(let k=0;k<5;k++){
 let o=group(new T.Group())
 if(k===0){for(let j=0;j<8;j++)stone(o,X(j*.785)*.55,.13,Z(j*.785)*.55,.18,iron);cyl(o,orange,0,.36,0,.4,.91,0,7);cyl(o,yellow,0,.31,0,.46,.54,0,6)}
 if(k===1){for(let j of [-1,1])box(o,0xa27439,j*.81,.9,0,.15,2.52,2.88).rotation.z=j*.75}
 if(k===2){for(let j=0;j<8;j++){box(o,0xbd864b,0,.58,-j,2.5,.16,.94);for(let z of [-1,1])cyl(o,0x765232,z*1.1,-.63,-j,.13,2.61)}}
 if(k===3){box(o,0x6f482b,0,.14,0,2,.25,2);for(let j=-2;j<=2;j++)for(let h=-2;h<=2;h++)cyl(o,0x86ae37,j*.36,.47,h*.36,.082,.62,.44)}
 if(k===4){box(o,0x926033,0,.84,0,2,.16,1);for(let i of [-1,1])box(o,0x57311e,i*.78,.4,0,.22,.8,.8)}
 batch(o);templates.push(o)}
 
 let launchRig=new T.Group()
 cyl(launchRig,white,0,4.5,0,1.18,7.9);cyl(launchRig,orange,0,9.55,0,1.18,2.2,0)
 for(let j of [-1,1]){cyl(launchRig,dark,j*1.14,2.46,0,.54,4.9);cyl(launchRig,orange,j*1.14,5.31,0,.54,1,0)}
 cyl(launchRig,iron,0,.22,0,2.5,.44);box(launchRig,dark,0,6.9,1.05,1.24,1,.31)
 box(launchRig,0x63dede,0,6.95,1.22,.96,.64,.08)
 for(let i=0;i<14;i++)box(launchRig,yellow,0,.62+i*.4,1.24,.72,.08,.16)
 batch(launchRig);templates.push(launchRig)
 let plant=new T.Group()
 for(let j of [1,2,0,0]){let m=copy(j);m.position.x=plant.children.length*2-3;plant.add(m)}
 templates.push(plant)
 templates[13]=plant.clone()
 for(let i=8;i<=22;i++){
 let g=new T.Group(),c=[0x59848d,0x56a553,0xc99843,0x675952,orange,white,0x37afb6,0x328bca,0xc0c9cf,yellow,0xd97835,white,red,0x81b576,cyan][i-8]
 if(i===8){cyl(g,iron,0,.41,0,1,.85);cyl(g,0x40bad4,0,.86,0,.78,.06)
 for(let j of [-1,1])box(g,dark,j*.89,1.4,0,.15,2.2,.2)
 cyl(g,0x946446,0,2.68,0,1.52,.81,0)}
 else if(i===9){cyl(g,0x754335,0,1.1,0,.23,2.2);mesh(g,rock,c,0,2.57,0,1.69,1.59,1.63)
 for(let j=0;j<12;j++)stone(g,X(j*2)*1.4,2.12+X(j)*.66,Z(j*2)*1.39,.19,red)}
 else if([12,13,17,20].includes(i)){templates.push(copy(({12:2,13:3,17:1,20:4})[i]));continue}
 else{
 box(g,dark,0,.2,0,1.96,.4,1.95);box(g,c,0,.81,0,1.86,1.19,1.84);box(g,iron,0,1.48,0,2,.18,2)
 if(i===10||i===11){cyl(g,c,0,2,0,.85,1);cyl(g,dark,0,2.71,0,.97,.56,.23)}
 else if(i===19){box(g,red,0,.85,.94,.72,.22,.07);box(g,red,0,.85,.94,.22,.72,.07)}
 else if(i===15||i===18)cyl(g,rim,0,1.82,0,.65,.4).rotation.z=pi/2
 else for(let j of [-1,0,1]){box(g,black,j*.54,1.62,0,.31,.23,1.48);box(g,cyan,j*.54,1.76,0,.22,.1,1.31)}
 }
 batch(g);templates.push(g)}

 for(let k of [23,24,25,26]){
 let g=new T.Group()
 if(k===23){
 for(let side of [-1,1]){cyl(g,orange,side*1.1,.14,0,.31,3.35).rotation.x=pi/2;box(g,white,side*1.1,.48,0,.54,.19,2.64)}
 box(g,iron,0,.36,0,2.35,.16,.51)
 cyl(g,cyan,0,.68,0,.39,.52)
 for(let i=0;i<3;i++){let blade=group(g,0,-.81,0);blade.rotation.z=i*2.094;box(blade,orange,0,.48,0,.26,.96,.13)}
 }else if(k===24){
 cyl(g,dark,0,0,0,.93,.64);cyl(g,yellow,0,.38,0,.97,.36)
 cyl(g,white,0,1.04,0,.52,1.05,.53);cyl(g,cyan,0,1.67,0,.21,.32)
 }else if(k===25){
 for(let x of [-1,1])for(let z of [-1,1])cyl(g,orange,x,.86,z,.08,1.72)
 for(let i of [-1,1]){box(g,yellow,0,1.55,i,2.1,.14,.1);box(g,yellow,i,1.55,0,.1,.14,2.1)}
 }else{for(let j of [-1,0,1])cyl(g,0x975632,0,0,j*.21,.12,.91).rotation.z=pi/2}
 batch(g);templates.push(g)}
 for(let i=0;i<6;i++){
 let g=new T.Group(),accent=[orange,cyan,0x56dcb4,0x8fb9ff,0xc195f3,yellow][i]
 box(g,dark,0,.18,0,1.94,.36,1.83);box(g,white,0,.79,0,1.78,.92,1.61)
 box(g,iron,0,.82,.83,1.53,.54,.12);box(g,accent,0,.85,.91,1.22,.11,.08)
 cyl(g,accent,0,1.31,0,.77,.14)
 if(i===0)cyl(g,iron,0,1.93,0,.54,1.17,.74)
 if(i===1)for(let j of [-1,0,1])cyl(g,cyan,j*.39,1.87,0,.15,1.01)
 if(i===2)cyl(g,0x677999,0,1.99,0,.42,1.16)
 if(i===3)for(let j=0;j<4;j++)cyl(g,j%2?0x768ade:0x7acbe3,0,1.46+.14*j,0,.59,.08)
 if(i>=4){box(g,black,0,1.69,0,1.16,.51,1.16)
 for(let j=-2;j<=2;j++)box(g,yellow,j*.2,1.56,0,.086,.09,1.49)}
 batch(g);templates.push(g)}
 const seatedPerson=templates.push(actor(0,true))-1
 const oreBoxes=colors.map(color=>{
 const boxSet=new T.Group()
 box(boxSet,color,0,0,0,.44,.33,.45)
 for(const x of [-.15,.15])box(boxSet,dark,x,0,0,.045,.35,.46)
 box(boxSet,white,0,.172,0,.15,.016,.18)
 batch(boxSet)
 return boxSet
 })
 const lifter=new T.Group()
 box(lifter,orange,0,0,0,2,.76,1.35)
 box(lifter,dark,0,-.28,0,2.04,.32,1.4)
 box(lifter,cyan,0,.08,-.69,1.25,.18,.08)
 for(const i of [-1,1])for(const j of [-1,1]){
 box(lifter,white,i*1.31,0,j*.93,2.48,.22,.23).rotation.y=-i*j*.62
 cyl(lifter,dark,i*2.25,.13,j*1.62,.34,.55)
 cyl(lifter,orange,i*2.25,.4,j*1.62,.28,.12)
 }
 batch(lifter)
 for(const i of [-1,1])for(const j of [-1,1]){
 const blade=box(lifter,dark,i*2.25,.52,j*1.62,2.45,.06,.16)
 blade.name='blade'
 }
 const droneTemplate=templates.push(lifter)-1
 const lineModel=new T.Group()
 cyl(lineModel,0xffd064,0,0,0,.072,1)
 const slingTemplate=templates.push(lineModel)-1
 const models=new Map(),visible=new Set()
 function draw(id,k,x,y,z,angle,show=true){
 visible.add(id)
 let g=models.get(id)
 if(!g||g.k!==k){if(g)s.remove(g);g=templates[k].clone();g.k=k;s.add(g);models.set(id,g)}
 g.visible=show;g.position.set(x,y,z);g.rotation.y=angle;return g
 }
 function showRig(g,bits=0,raised=true){
 if(g.bits===bits&&g.raised===raised)return g
 g.bits=bits;g.raised=raised
 g.getObjectByName('main').visible=raised
 g.getObjectByName('wing').visible=raised&&!!(bits&1)
 g.getObjectByName('keel').visible=!!(bits&2)
 g.getObjectByName('portRail').visible=!!(bits&40)
 g.getObjectByName('starboardRail').visible=!!(bits&80)
 for(const f of floats)g.getObjectByName('float'+f.bit).visible=!!(bits&f.bit)
 g.getObjectByName('rudder').visible=!!(bits&4)
 return g
 }
 function showOars(g,rowing,time){
 const oars=g.oars??=[g.getObjectByName('portOar'),g.getObjectByName('starboardOar')]
 const phase=time*4.2
 for(let i=0;i<2;i++){
 const oar=oars[i],sign=i?1:-1
 oar.visible=!!rowing
 if(rowing)oar.rotation.set(0,-sign*.48*X(phase),-sign*(.57+.23*Z(phase)),'YXZ')
 }
 }
 function seatPitch(mode){return mode===3?-.08:mode===2?-.18:mode===1?-.11:-.14}
 function helmEye(row){
 // Same local origins as the seated crew meshes. The navigator's
 // replicated position already includes the offset from the hull.
 const offset=row[7]===1?v(.54,1.70,1.19):row[7]===2?v(0,1.825,.34):v(0,.785,0)
 return offset.applyEuler(new T.Euler(row[11],-row[13],row[12],'YXZ')).add(v(row[3],row[4],row[5]))
 }
 function cockpit(camera,row,yaw,tilt){
 // Rotate the pilot's head in the plane's frame, even looking across a wing.
 camera.quaternion.setFromEuler(new T.Euler(row[11],-row[13],-row[12],'YXZ'))
 camera.position.set(0,1.989,-.57).applyQuaternion(camera.quaternion).add(v(row[3],row[4],row[5]))
 camera.rotateY(row[13]-yaw);camera.rotateX(tilt)
 }
 function flightDials(g,pitch,roll,speed,climb){
 const d=g.instruments??={speed:g.getObjectByName('groundSpeed'),climb:g.getObjectByName('verticalSpeed'),line:g.getObjectByName('horizon')}
 d.speed.rotation.z=2.4-clamp(speed||0,0,60)*.08
 d.climb.rotation.z=-clamp(climb||0,-12,12)*.2
 d.line.rotation.z=roll
 const shift=clamp(pitch,-.52,.52)*.12
 d.line.position.set(shift*X(roll),1.61-shift*Z(roll),-1.389)
 }
 function showSteering(g,motor,heading,reading,dt){
 const parts=g.controls??={wheel:g.getObjectByName(motor?'wheel':'rudder'),vane:g.getObjectByName('vane'),speed:g.getObjectByName('speed'),north:g.getObjectByName('north')}
 const axis=motor?'z':'y',aim=(reading?.[1]||0)*.01*(motor?-1.92:.59)
 const gain=1-Math.exp(-dt*18)
 parts.wheel.rotation[axis]+=(aim-parts.wheel.rotation[axis])*gain
 if(motor){
 parts.north.rotation.z=heading
 const dial=2.35-clamp((reading?.[4]||0)/450,0,1)*4.7
 parts.speed.rotation.z+=(dial-parts.speed.rotation.z)*gain
 }
 if(parts.vane){
 const vane=parts.vane
 vane.visible=!!reading
 if(!reading)return
 const angle=heading-reading[2]*.001
 const diff=angle-vane.rotation.y
 vane.rotation.y=parts.live?vane.rotation.y+Math.atan2(X(diff),Z(diff))*gain:angle
 vane.rotation.x=-1.48/(1+reading[3]*.07)
 parts.live=true
 }
 }
 function showDeck(g,bays,motor){
 const key=bays?bays[0].join('')+'|'+bays[1].join('')+'|'+(g.bits||0):''
 if((g.deckKey||'')===key)return
 g.deckKey=key
 g.deckCrates??=group(g);g.deckCrates.clear()
 if(!bays)return
 for(const [side,stack] of bays.entries())for(const [i,kind] of stack.entries()){
 const crate=oreBoxes[kind].clone()
 const mount=i>=4&&floatLayout(g.bits).racks[side][i-4]
 if(mount)crate.position.set(mount.x,.613,-mount.forward)
 else crate.position.set((side?1:-1)*(motor?.56:.71),(motor?.84:.65)+Math.floor(i/2)*.356,(motor?-1.69:-1.32)+(i%2)*.54)
 g.deckCrates.add(crate)
 }
 }
 function drawCrane(q,dt,tide){
 const key='crane'+q.id
 visible.add(key)
 let g=models.get(key)
 if(!g){
 g=group(s,q.x,0,q.z);models.set(key,g)
 for(let x of [-1,1])for(let z of [-1,1])cyl(g,0x845333,x,-.3,z,.19,3)
 box(g,0xbf8448,0,.9,0,2.7,.36,2.7)
 cyl(g,dark,0,1.45,0,.83,.85)
 cyl(g,yellow,0,1.95,0,.77,.23)
 cyl(g,iron,0,2.87,0,.43,1.68)
 const turret=g.turret=group(g,0,3.62,0)
 box(turret,orange,0,0,0,1.13,.94,1.1)
 box(turret,cyan,0,.17,-.56,.88,.33,.07)
 box(turret,dark,0,0,1.2,1.22,.83,.91)
 const arm=g.arm=group(turret)
 box(arm,yellow,0,0,-2.25,.38,.38,4.5)
 for(let j=0;j<5;j++)box(arm,dark,0,0,-.91-j*.77,.41,.41,.15)
 g.rope=cyl(turret,black,0,0,0,.04,1)
 g.sling=group(turret)
 box(g.sling,orange,0,0,0,.69,.22,.48)
 g.pallet=group(g.sling)
 for(let j=0;j<6;j++)box(g.pallet,0xb9773d,j%2?.31:-.31,-.29-.34*Math.floor(j/2),0,.59,.31,.9)
 const fan=g.fan=group(g,1,3,1)
 cyl(g,dark,1,2,1,.07,2)
 for(let j=0;j<3;j++){const blade=group(fan);blade.rotation.z=j*2.094;box(blade,white,0,.48,0,.19,.94,.08)}
 }
 g.visible=true
 g.fan.rotation.z=tide*2.5
 // Smooth the ten world samples per second. The server owns the sling.
 if(g.phase==null||q.phase<g.phase-.5)g.phase=q.phase
 else g.phase+=(q.phase-g.phase)*(1-Math.exp(-dt*28))
 const u=.5-.5*Z(g.phase*2*Math.PI),angle=q.lift*Math.PI/180*X(g.phase*2*Math.PI)**2
 g.turret.rotation.y=-q.heading+(1-u)*q.swing*Math.PI/180
 g.arm.rotation.x=angle
 const length=4.5+(clamp(q.reach,.5,4.5)-4.5)*u
 g.arm.scale.z=length/4.5
 const z=-length*Z(angle),rise=length*X(angle)
 g.rope.scale.y=1.45+rise*.5
 g.rope.position.set(0,rise-g.rope.scale.y*.5,z)
 g.sling.position.set(0,rise-g.rope.scale.y,z)
 for(const [j,b] of g.pallet.children.entries())b.visible=j<q.hook
 }
 function hullName(type){return type===6?'Trail rover':world.tech[type]}
 function drawRover(id,b,x,y,z,r,pitch=0,roll=0){
 const signature=JSON.stringify(b.design.cells)
 let g=models.get(id)
 if(g?.k!==signature){
 if(g)s.remove(g)
 g=group(s);models.set(id,g);g.k=signature;g.axles=[]
 const frame=group(g)
 g.rotors=(b.design.drums||[]).map(d=>group(g,d.x*.7,1.13,d.z*.7))
 const [cx,base,cz]=b.design.origin
 const top=Math.max(...b.design.cells.map(row=>row[1]-base)),bed=b.design.bed
 if(bed)g.bed=group(g,bed.x*.7,bed.y*.7+.43,bed.z*.7)
 for(const [a,yCell,d,k,dir] of b.design.cells){
 const u=(a-cx)*.7,w=(d-cz)*.7,h=yCell-base
 const index=b.design.drums?.findIndex(drum=>d-cz===drum.z&&h===1&&(a-cx-drum.x)*drum.sign>0&&(a-cx-drum.x)*drum.sign<=drum.length)
 if(bed&&bed.x===a-cx&&bed.y===h&&bed.z>=d-cz&&bed.z-(d-cz)<bed.length){
 const offset=w-bed.z*.7
 box(g.bed,k===12?0x78d7df:k===13?0x4b5263:0xe69e27,0,0,offset,.68,.64,.69)
 for(const side of [-1,1]){
 box(g.bed,0xffbc4b,side*.33,.45,offset,.06,.39,.69)
 box(g.bed,0x283b44,side*.34,.13,offset,.04,.08,.69)
 box(g.bed,0xfff2b6,side*.36,.47,offset,.025,.085,.42)
 }
 }else if(k===3||k===14){
 box(frame,0x1b4053,u,h*.7+.43,w,.68,.65,.65)
 cyl(frame,k===14?0x94c7c5:0xffaf26,u,h*.7+.43,w,.21,.75).rotation.z=pi/2
 }else if(index>=0){
 const rotor=g.rotors[index],along=u-b.design.drums[index].x*.7
 box(rotor,k===13?0x565369:k===12?0x87dfe5:0xf2a623,along,0,0,.68,.65,.65)
 for(const side of [-1,1])box(rotor,0x233645,along,.335*side,0,.56,.07,.19)
 }else if(k===4){
 const axle=group(g,u,.43,w),wheel=group(axle)
 cyl(wheel,0x213042,0,0,0,.434,.54,1,18).rotation.z=pi/2
 cyl(wheel,0xff9a34,0,0,0,.27,.57).rotation.z=pi/2
 box(wheel,0x273c4b,0,0,0,.59,.11,.42)
 const spring=group(g,u+(dir===1?-.7:.7),.47,w)
 spring.visible=b.design.contacts.some(([x,z,mode])=>x===a-cx&&z===d-cz&&mode>0)
 for(let i=0;i<6;i++)cyl(spring,0xffc23f,0,i*.11,0,.2,.055)
 g.axles.push({axle,wheel,spring,u,w})
 }else if(k!==15){
 const color=k===8?0x31d5ff:k===16?0x39d28a:k>=17?0x8e77d9:k===1?0x15405b:k===13?0x4a5462:k===12?0x79c8d6:0xffac48
 box(frame,color,u,h*.7+.43,w,.67,.64,.68)
 if(bed&&k===12){
 box(frame,0x254858,u,h*.7+.13,w,.68,.12,.7)
 box(frame,0xffd25c,u,h*.7+.77,w,.7,.09,.71)}
 if(k===1){box(frame,0xfff1cf,u,h*.7+.76,w,.76,.09,.78);box(frame,0x6fe8ff,u,h*.7+.42,w-.345,.51,.35,.04)}
 }}
 batch(frame)
 g.beacon=group(g)
 cyl(g.beacon,0x2efcc3,0,top*.7+.91,-.8,.14,.23)
 g.cargo=group(g.bed||g)
 if(bed){
 g.beacon.position.set(bed.x*.7+.7,bed.y*.7+.98,bed.z*.7)
 for(let i=0;i<Math.ceil(b.design.capacity/6);i++)box(g.cargo,0xaa5d30,(Math.floor(i/bed.length)-.5)*.32,.51,-(i%bed.length)*.7,.31,.32,.61)
 }else for(let i=0;i<b.design.contacts.length;i++)box(g.cargo,0xab632b,(i%2-.5)*.32,(b.design.rack??top*.7+.94)+Math.floor(i/4)*.34,(Math.floor(i%4/2)-.5)*.58,.31,.31,.56)
 }
 const island=world.islands[b.island],dx=x-g.position.x,dz=z-g.position.z
 g.position.set(x,y,z);g.rotation.set(pitch,-r,roll,'YXZ')
 for(const {axle,wheel,spring,u,w} of g.axles){
 const h=b.atSea?y:beachHeight(island,x+u*Z(r)-w*X(r),z+u*X(r)+w*Z(r))
 axle.position.y=clamp(.43+h-y-(u-b.design.mx)*roll+(w-b.design.mz)*pitch,.18,.73)
 if(!b.atSea)wheel.rotation.x+=(dz*Z(r)-dx*X(r))/.434
 spring.position.y=axle.position.y;spring.scale.y=(1.13-axle.position.y)/.7}
 for(const [i,rotor] of g.rotors.entries()){
 const delta=((i?b.tools?.[i-1]:b)?.phase||0)-rotor.rotation.x
 rotor.rotation.x+=Math.atan2(Math.sin(delta),Math.cos(delta))*.55
 }
 if(g.bed)g.bed.rotation.x+=((b.tilt||0)-g.bed.rotation.x)*.45
 g.beacon.visible=!!b.hauling
 g.cargo.children.forEach((q,i)=>q.visible=loadSize(b)>i*6)
 visible.add(id);g.visible=true;return g
 }
 const mineRay=new T.Raycaster(),aimPoint=new T.Vector2(),oreBox=new T.Box3(),outline=new T.Box3Helper(oreBox,0xffe472)
 outline.visible=false;s.add(outline)
 let hovered=null
 function mineTarget(clientX,clientY){
 if(!me||!awake||dialog)return null
 if(document.pointerLockElement||!Number.isFinite(clientX))aimPoint.set(0,0)
 else aimPoint.set(clientX/innerWidth*2-1,1-clientY/innerHeight*2)
 mineRay.setFromCamera(aimPoint,cam);mineRay.far=first?24:zoom*1.2+24
 let objects=[]
 for(let [a,nodes] of drops){
 let island=world.islands[a]
 if(!terrain.get(a).visible||Math.hypot(island.x-cameraPos.x,island.z-cameraPos.z)>island.radius+24)continue
 for(let node of nodes)if(node.visible)objects.push(node)}
 let hit=mineRay.intersectObjects(objects,true)[0]
 if(!hit)return null
 if(hit.distance>0){
 let blockers=[...terrain.values()].filter(g=>g.visible).map(g=>g.children[0])
 for(let [id,g] of models)if(id.startsWith('base')&&g.visible)blockers.push(g)
 mineRay.far=hit.distance-.05
 if(mineRay.intersectObjects(blockers,true).length)return null}
 let m=hit.object.parent
 return {m,...m.userData,range:cameraPos.distanceTo(m.getWorldPosition(v()))}
 }
 function clickMine(x,y,assign=false){
 let h=mineTarget(x,y)
 if(!h)return false
 if(h.range>(me[7]===5?4.5:extra.kit.lens?20:12)+.15){toast('Move closer to gather');return true}
 send('gather',{island:h.island,node:h.node,...(assign?{assign:true}:{})});return true
 }
 let dockView=null
 let hints=false,snapshotAt=0,historyBuffer,lastBearing,locator=0,nextAction=0,awake=false,waitingLook=false,freeLook=false,prevPoint=null,ws,id,world,snap,me,first=true,dragging=null,yaw=.88,pitch=-.14,zoom=16,near,dialog='',nextInput=0,lastUI=0,cameraPos=new V(),last=0
 const actions=['Gather','Craft','Board','Throw','Eat','Orbit'],ops=['gather','research','vehicle','shoot','eat','orbit'],hot=['e','r','f',' ','n','o']
 let nextControls=controlStream()
 function moveInput(keys,now,force=false){
 if(ws?.readyState!==1)return
 if(world?.controls!==1)return send('move',{keys,yaw})
 const packet=nextControls(keys,yaw,now,force)
 if(packet)ws.send(packet)
 }
 function send(op,v={}){if(ws?.readyState===1)ws.send(JSON.stringify({op,...v}))}
 const head=document.querySelector('header'),nav=document.querySelector('nav')
 head.innerHTML='<h1>'+head.querySelector('h1').innerHTML+'</h1><button id="council">Tribe</button><button id="sc">Scenarios</button><button id="view">V · View</button><button id="wide">⛶</button>'
 const st=document.createElement('style')
 st.textContent=`body{overscroll-behavior:none}header button{width:auto;padding:0 14px;font:19px C}#wide{font-size:27px}#stock,#route,#cross{position:fixed;pointer-events:none}#stock{top:84px;right:24px;padding:10px 14px;background:#132226e8;border-radius:9px;font:16px/1.55 B;text-align:right}#route{transform:translate(-50%,-50%);font:19px C;text-shadow:0 2px 3px #123,0 0 5px #123}#cross{left:50%;top:50%;transform:translate(-50%,-50%);font-size:22px;text-shadow:0 1px 3px #123}nav button{height:60px;font:18px C;padding-bottom:8px;width:clamp(62px,8vw,115px)}nav button i{position:static;font-size:13px;color:#ffbf52}#info{bottom:83px;padding:6px 12px}#menu{z-index:7;width:min(550px,92vw)}#menu h2{margin-top:14px}#menu button{display:inline-flex;width:auto;margin:3px;font-size:17px}#menu input{font:16px B;width:130px;padding:7px;border-radius:5px}#menu p{margin:6px 0}#toast{z-index:9}canvas:focus{outline:none}#roster{max-height:25vh;overflow:auto} @media(max-width:760px){#stock{font-size:12px;top:55px;right:10px}header button{font-size:15px;padding:0 7px}#info{bottom:80px}#keys{display:none}}`
 st.textContent+=`
 .voyage [hidden]{display:none!important}
 body:has(#menu[data-page=deck]:not([hidden])) :is(#readout,#info,#cross,#route){visibility:hidden}
 #menu[data-page=deck]{left:auto;right:2vw;transform:translateY(-50%);width:min(420px,95vw);background:#112a2d;padding:16px}
 #menu[data-page=deck]>button{float:right}
 #menu[data-page=deck] h2{margin:12px 0}
 #manifest .bays{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}
 #manifest article{border:1px solid #51706f;border-radius:10px;background:#203b3d;padding:10px}
 #manifest article div{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:9px 0}
 #manifest span{text-align:center;font:13px B;background:#0c2123;border-radius:4px;line-height:26px}
 #manifest b{color:#85e4cd}
 #manifest p{font:15px/1.3 B;margin:8px 0}
 #menu #manifest button{font:16px C;padding:8px;margin:3px 2px}
 #menu #manifest article button{width:100%;margin:3px 0}
 #menu #manifest .load{background:#ffc05c;color:#10262a}
 #menu #manifest button:disabled{opacity:.42}
 #menu[data-page=rig]{left:auto;right:2vw;width:min(404px,94vw);transform:translateY(-50%);padding:18px;background:#10272af7;box-shadow:0 10px 30px #10262c4a}
 #menu[data-page=rig]>button{float:right}
 #menu[data-page=rig] h2{margin:16px 0 5px}
 body:has(#menu[data-page=rig]:not([hidden])) #toast{display:none}
 #rigging article{background:#ffffff0b;border:1px solid #ffffff18;border-radius:9px;padding:12px;margin-top:9px}
 #rigging article.active{border-color:#67d9b5;background:#67d9b513}
 #rigging span{color:#8ee5ca;font:16px C}
 #rigging p{font-size:14px;line-height:1.3;margin:7px 0}
 #menu #rigging button{font:16px C;margin:0;padding:7px 12px;background:#ffbc48;color:#142627}
 #menu #rigging button:disabled{opacity:.5}
 #menu[data-page=blueprints]{width:min(730px,95vw);background:#10262d;padding:18px 22px}
 #menu[data-page=blueprints]>button:first-of-type{float:right}
 #menu[data-page=blueprints] h2{margin:10px 0}
 #raftPlans h3{font:23px C;margin:12px 0 3px}
 #raftPlans .raftBench{display:grid;grid-template-columns:1.12fr 1fr;gap:15px;background:#153740;border:1px solid #3f646b;border-radius:12px;padding:10px;margin:10px 0}
 .deckStudy{display:flex;align-items:center;background:#102e37;border-radius:7px}
 .deckStudy svg{width:100%;height:auto;fill:none;stroke:none;font-family:B,sans-serif}
 .trimLab{align-self:center}
 .trimLab output{display:block;color:#91e4dc;margin-top:8px;font:17px C}
 .trimLab .racks>div{display:flex;align-items:center;gap:6px;margin:6px 0}
 .trimLab .racks span{flex:1}
 #menu .trimLab button{margin:0;min-width:36px;padding:6px 9px;background:#244a55}
 #menu .trimLab button:disabled{opacity:.46}
 #menu .trimLab .racks>div:last-child button{flex:1;white-space:nowrap}
 #menu #raftPlans .orderRaft{background:#ffbe56;color:#12262b}
 @media(max-width:620px){#raftPlans .raftBench{grid-template-columns:1fr}.deckStudy svg{max-height:160px}#menu[data-page=blueprints]{padding:12px}}
 #rigging .floats{display:grid;grid-template-columns:1fr 1fr;gap:6px}
 #menu #rigging .floats button{padding:9px 4px;background:#183739;color:#d8f8ed;border:1px dashed #78b6ab;justify-content:center}
 #menu #rigging .floats button[aria-pressed=true]{background:#85e3c4;color:#122d32;border:1px solid #a5ecce}
 #rigging output{display:block;color:#ffd985;font:16px C;line-height:1.4;margin:8px 0}
 #rigging h3{font:20px C;margin:13px 0 2px}
 #rigging .rigNote{color:#ffcc8a}
 #menu[data-page=lines]{width:min(570px,94vw);background:#102527;padding:22px}
 #menu[data-page=lines]>button:first-of-type{float:right}
 #menu[data-page=lines] h2{margin:14px 0 8px;font-size:28px}
 #logic{margin-top:12px;border:1px solid #406260;border-radius:12px;padding:16px;background:#193635}
 #logic label{display:flex;align-items:center;justify-content:space-between;gap:10px;font:20px C}
 #logic select,#menu #logic input{min-width:0;width:100%;border-radius:6px;border:1px solid #597675;color:white;background:#102727;padding:9px 6px;font:16px B}
 #logic #machine{width:60%;font:20px C;color:#ffca70}
 #logic .sense{display:grid;grid-template-columns:18px 1fr 54px 80px 95px;gap:8px;align-items:center;margin:9px 0}
 #logic .combine,#logic .buttons,#logic .preview{display:flex;align-items:center;gap:9px}
 #logic .combine{border-top:1px solid #456565;padding-top:12px;font:14px B;color:#d1e3df}
 #logic #gate{width:95px;flex-shrink:0}
 #logic .preview{justify-content:space-between;font:19px C;background:#0e2729;padding:11px 14px;margin:13px 0 9px;border-radius:7px}
 #logic output{font:18px C;text-align:right}
 #logic [data-lit=true]{color:#73f1c1}
 #logic [data-lit=false]{color:#ffbe71}
 #menu #logic button{margin:0;padding:8px 10px}
 #menu #applyLine{background:#ffbc48;color:#132527}
 #menu #logic button:disabled{opacity:.46;cursor:default}
 #logic #lineStatus,#logic #machineState{font-size:13px;margin:9px 0;color:#b7d4ce}
 #lineList button{color:#9de8d2}
 @media(max-width:520px){#menu[data-page=lines]{padding:12px}#logic{padding:10px}#logic .sense{grid-template-columns:14px 1fr 44px 55px 64px;gap:4px}#logic output{font-size:14px}#menu #logic button{padding:6px;font-size:15px}#logic select{font-size:14px}}
 #menu[data-page=trade]{width:min(520px,94vw)}
 #barter form,#barter article{border:1px solid #518581;border-radius:12px;padding:14px;margin-top:12px;background:#183638}
 #barter article strong{font:21px C;color:#ffcf71}#barter article span{color:#80e6cb;display:block;margin:6px 0}
 #barter progress{width:100%;display:block;accent-color:#7ce7c5;height:9px;margin:10px 0}
 #barter label{display:flex;align-items:center;gap:8px;color:#e4f6f3;font:18px C}
 #barter label select,#menu #barter input{border:1px solid #628682;color:white;background:#112728;font:17px C;border-radius:6px;padding:7px}
 #barter select{margin-left:auto;min-width:110px;text-transform:capitalize}
 #menu #barter input{width:65px}
 #barter .goods{display:grid;gap:6px;padding:12px 0;border-block:1px solid #3a585a;margin:12px 0}
 #barter form button{background:#ffca6c;color:#112728;width:100%;justify-content:center;margin:8px 0 0}
 #barter form button:disabled{opacity:.5}
 #menu[data-page=routes]{width:min(540px,94vw)}
 .voyage{background:#214044;border:1px solid #4c7375;border-radius:12px;padding:12px 14px;margin:10px 0}
 .voyage strong{font:22px C;text-transform:capitalize}
 .voyage small{display:block;margin:6px 0 10px;color:#cce3df;font-size:14px}
 .voyage div{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
 #menu .voyage button{width:auto;min-width:37px;margin:0;padding:6px 10px;font:17px C}
 #menu .voyage button[aria-pressed=true]{background:#ffc76a;color:#182e34}
 #menu .voyage button:last-child{margin-left:auto}
 .voyage form:not([hidden]){border-top:1px solid #426469;margin-top:10px;padding-top:9px;display:flex;flex-wrap:wrap;align-items:center;gap:9px;font:16px C}
 #menu .voyage form input{width:64px;background:#102d31;color:white;border:1px solid #547678;margin-left:4px}
 .voyage output{width:100%;color:#88edd1;font:15px B}
 .voyage progress{width:100%;height:9px;accent-color:#61dabe;display:block;margin:6px 0}
 #menu[data-page=build]{width:min(650px,94vw);background:linear-gradient(135deg,#193739,#102128);padding:26px}
 #menu[data-page=build]>button:first-of-type{float:right;margin-top:-7px}
 #menu[data-page=build] h2{font:29px C;margin:18px 0 4px}
 #menu[data-page=build] p{color:#b3d4ce}
 .plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(102px,1fr));gap:8px;margin:18px 0}
 #menu .plans button{display:grid;justify-items:center;gap:5px;background:#28484b;margin:0;padding:14px 4px;border-color:#82c7bf42}
 #menu .plans button:hover:enabled{background:#396260;border-color:#ffcc75}
 .plans button:disabled{opacity:.48;cursor:default}
 .plans svg{width:42px;stroke:#8be2cc;stroke-width:2;fill:none;stroke-linejoin:round}
 .plans strong{font:21px C}.plans small{font:13px B;color:#bed9d7}.plans b{font:17px C}
 #info{max-width:95vw;white-space:normal;text-align:center}
 `
 document.head.append(st)
 document.body.insertAdjacentHTML('beforeend','<div id="stock"></div><div id="route"></div><div id="cross">+</div>')
 nav.innerHTML=''
 document.querySelector('aside').hidden=true; $('route').hidden=true
 for(let [i,a] of actions.entries()){
 let b=document.createElement('button')
 b.innerHTML='<i>'+(i===3?'SPACE':hot[i].toUpperCase())+'</i><span>'+a+'</span>';b.onclick=()=>{if(i===0&&me?.[7]&&extra.deck)openPanel('deck');else if(i===1)openPanel('craft');else if(i===2&&!me?.[7]&&!b.dataset.ready)openPanel('vehicles');else send(ops[i]);focusGame()};nav.append(b)}
 $('keys').innerHTML='<kbd>WASD</kbd> Move <kbd>Drag / two fingers</kbd> Look <kbd>Tap</kbd> Gather <kbd>Tab</kbd> Tribe <kbd>H</kbd> Home <kbd>Esc</kbd> Menu'
 $('phase').textContent='ARCHIPELAGO';$('goal').textContent='Joining islands…';$('desc').textContent='';$('info').textContent='Connecting to the world'
 canvas.tabIndex=0
 function focusGame(){if(!dialog)canvas.focus({preventScroll:true})}
 document.body.insertAdjacentHTML('beforeend','<section id="wake"><span>DAY ONE　 /　 THE ARCHIPELAGO</span><h2>Cast ashore</h2><div id="crewStart"><label for="beachCrew">Choose a crew</label><select id="beachCrew" disabled></select><div id="crewHint">Connecting to the islands…</div><button id="rise" disabled>Wake up　 ↵</button></div></section>')
 document.body.classList.add('sleeping')
 st.textContent+=`
 body:after{content:"";position:fixed;inset:0;pointer-events:none;box-shadow:inset 0 0 105px #4828042e}
 body.sleeping header,body.sleeping aside,body.sleeping footer,body.sleeping #stock,body.sleeping #cross,body.sleeping #route{display:none}
 #menu[data-page=voyages]{background:#102e34;width:min(630px,95vw);padding:19px}
 #menu[data-page=voyages]>button{float:right}
 #menu[data-page=voyages] h2{margin:9px 0 13px}
 #voyage{display:grid;grid-template-columns:minmax(0,1.38fr) minmax(155px,1fr);gap:14px;align-items:center}
 #voyage canvas{width:100%;height:auto;display:block;position:static;cursor:pointer;border-radius:13px}
 #voyage>div{display:grid;gap:5px}
 #menu #voyage button{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;background:#193f45;color:#eff9f8;margin:0;padding:8px 12px;text-align:left;border:1px solid transparent;border-left:4px solid var(--ore)}
 #menu #voyage button[aria-pressed=true]{background:#24535a;border-color:var(--ore)}
 #voyage strong{font:20px C;color:var(--ore);text-transform:capitalize}
 #voyage span{font:15px C;color:#e0f0eb}
 #voyageDetails{margin-top:12px;border-top:1px solid #386367;padding-top:12px}
 #voyageDetails h3{margin:0;font:20px C;color:#ffce73}
 #menu #voyageDetails button{background:#ffce73;color:#142c32;margin:6px 0;width:100%;text-transform:capitalize}
 @media(max-width:530px){#voyage{grid-template-columns:1fr}#voyage canvas{width:min(55vw,230px);margin:auto}#voyage>div{grid-template-columns:1fr 1fr}#menu #voyage button{padding:4px 6px}#voyage span{font-size:13px}}
 #project{padding:15px;margin:12px 0;border:1px solid #ffffff28;border-radius:12px;background:#173639}
 #project b{color:#ffca70}#project h2{font-size:22px;margin:5px 0}
 #project .materials{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin:12px 0}
 #project .materials span{padding-bottom:7px;font:16px C;text-transform:capitalize;background:linear-gradient(90deg,#ffbc48 var(--filled),#112528 var(--filled)) left bottom / 100% 4px no-repeat}
 #project .materials .enough{color:#97edc2;background-image:linear-gradient(#70d9af,#70d9af)}
 #project button:first-of-type{background:#ffc66a;color:#152a2d}
 #wake{position:fixed;bottom:10vh;left:7vw;text-shadow:0 3px 12px #3e21199c;z-index:3}
 #wake span{font:18px C;letter-spacing:3px}#wake h2{font:clamp(54px,6vw,99px) C;letter-spacing:-.024em;line-height:1;margin:7px 0 24px}
 #crewStart{background:#102d38ef;padding:17px 20px;border-radius:16px;display:grid;gap:9px;width:min(330px,84vw);box-sizing:border-box;color:#fff;font:17px C;text-shadow:none}
 #beachCrew{font:21px C;background:#214a53;border:1px solid #719c98;color:white;padding:8px;border-radius:8px;width:100%}
 #crewHint{color:#b2ebdc;line-height:1.25}
 #wake{max-height:90vh;overflow:auto}
 #wake button{padding:12px 26px;color:#302921;background:#ffcc6b;font:23px C}
 body.sleeping:after{background:linear-gradient(0deg,#2c1a18aa,transparent 47%)}
 header h1{font-size:23px}header h1 svg{width:35px}
 aside{top:75px;background:linear-gradient(90deg,#122725b8,#12272565);box-shadow:none;border:0;border-left:3px solid #f6bd59;padding:12px 15px;border-radius:2px}
 #stock{top:75px;font:17px C;background:#122620b0}nav{background:#102421ab}nav button{height:50px;font:16px C;background:transparent}
 #route{background:#162725a1;font:16px C;padding:4px 10px;border-radius:5px}
 #info{bottom:116px;font:18px C;background:#102421e8;color:#ffe29a}
 @media(min-width:800px){
 .onDeck footer{left:22px;bottom:20px;transform:none}
 .onDeck nav{display:grid;grid-template-columns:repeat(3,1fr);background:#10292be8}
 .onDeck nav button{width:clamp(70px,7vw,88px);height:44px;padding-bottom:4px}
 .onDeck #info{left:auto;right:22px;bottom:20px;width:min(30vw,288px);transform:none;text-align:left;line-height:1.35}
 .onDeck #keys{display:none}
 }
 `
 function grab(){
 if(document.pointerLockElement||!awake||dialog)return
 freeLook=true;prevPoint=null
 try{let lock=canvas.requestPointerLock?.();lock?.catch(()=>{freeLook=true})}catch{freeLook=true}
 }
 let pickedCrew=null
 const invitation=new URLSearchParams(location.search).get('crew')
 function beachMenu(d){
 const select=$('beachCrew')
 if(pickedCrew===null){
 pickedCrew=/^[0-7]$/.test(invitation)?Number(invitation):d.crew.id
 select.onchange=()=>{pickedCrew=Number(select.value);if(snap)beachMenu(snap)}
 select.disabled=$('rise').disabled=false
 }
 d.ranking.forEach(([name,,,,,count],i)=>{
 const title=name+' · '+count+' awake'
 if(!select.options[i])select.add(new Option(title,i))
 else if(select.options[i].text!==title)select.options[i].text=title
 })
 if(select.selectedIndex!==pickedCrew)select.value=String(pickedCrew)
 const [name,,,,,count,project]=d.ranking[pickedCrew]
 const hint=(invitation===String(pickedCrew)?'Invited to '+name+' · ':'')+(project?'Help build '+world.tech[project]:count?'Join the crew on their beach':'Wake first to lead this crew')
 if($('crewHint').textContent!==hint)$('crewHint').textContent=hint
 }
 function wake(lock=true){
 if(awake||!world||ws?.readyState!==1||(!world.personal&&!world.awake&&pickedCrew===null))return
 if(!world.personal&&!world.awake&&pickedCrew!==null)send('join',{n:pickedCrew})
 awake=true;document.body.classList.remove('sleeping');$('wake').hidden=true;focusGame();send('wake');if(lock)grab()
 }
 $('rise').onclick=()=>wake()
 const fleetButton=document.createElement('button')
 fleetButton.textContent='Vehicles';fleetButton.onclick=()=>{if(me?.[7]===1)openPanel('rig');else if(me&&!me[7])openPanel('vehicles');else toast('Step out to change vehicles')}
 head.insertBefore(fleetButton,$('council'))
 let buildButton=document.createElement('button');buildButton.textContent='B · Build';buildButton.onclick=()=>openPanel('build');head.insertBefore(buildButton,$('council'))
 document.onpointerlockchange=()=>{prevPoint=null;freeLook=false;dragging=null;if(document.pointerLockElement)focusGame()}
 document.onpointerlockerror=()=>{freeLook=true}
 document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas&&!dialog&&awake)look(e.movementX,e.movementY)})
 $('keys').innerHTML='<kbd>WASD</kbd> Move <kbd>Mouse / trackpad</kbd> Look <kbd>Esc</kbd> Cursor <kbd>E</kbd> Gather <kbd>B</kbd> Build <kbd>M</kbd> Scenarios'
 
 function release(){keys.clear();dragging=null;moveInput('',performance.now(),true)}
 let extra={kit:{},speed:0,energy:100,water:0,rations:0,shield:0},tab='Fieldcraft'
 const workButton=document.createElement('button')
 workButton.textContent='Tools';workButton.title='Expedition tools · X';workButton.onclick=()=>openPanel('tools');head.insertBefore(workButton,$('council'))
 document.body.insertAdjacentHTML('beforeend','<div id="readout"></div><canvas hidden width="240" height="240" id="mapPane"></canvas>')
 st.textContent+='#mapPane{position:fixed;bottom:30px;left:24px;max-width:25vw;border-radius:50%;border:2px solid #e9f8ff7a;pointer-events:auto;z-index:4}#mapPane[hidden]{display:none}#readout:empty{display:none}#readout{position:fixed;right:24px;top:126px;background:#102421d9;padding:9px 13px;border-radius:8px;color:white;text-shadow:0 1px 3px #123;font:17px/1.45 C;white-space:pre-line;text-align:right;pointer-events:none}.tasks{display:grid;grid-template-columns:1fr 1fr;gap:7px}.tasks button{display:block!important;text-align:left;font-size:19px!important;margin:0!important;padding:10px!important}.tasks small{display:block;font:14px/1.28 B;color:#d1ddd9;margin-top:3px}.tasks em{font:13px B;color:#ffc264}#summary{font:14px/1.35 B;color:#ffdb9a}#menu button.on{border-color:#ffbb47;color:#ffbb47}#menu{width:min(700px,94vw)}@media(max-width:850px){header h1{font-size:0;gap:0}header button{font-size:14px;padding:0 6px}.tasks{grid-template-columns:1fr}}'
 const instruments=document.createElement('section')
 instruments.id='helm';instruments.hidden=true
 instruments.innerHTML='<div><svg viewBox="-50 -50 100 100" aria-label="Flow relative to bow"><circle r="44" stroke="#598782" fill="#0d2427"/><circle r="39" stroke="#accbc4" stroke-width="4" stroke-dasharray="1 9.21" fill="none"/><path d="M0 -17L8 -5L6 13H-6L-8 -5Z" fill="#fff7dc"/><path id="windNeedle" d="M-8 -31L0 -45L8 -31L0 -34Z" fill="#ffca63"/><path id="tideNeedle" d="M-7 -21L0 -31L7 -21L0 -24Z" fill="#6edaff"/></svg><div><b id="bearing"></b><strong id="waterSpeed"></strong><span id="displacement"></span></div></div><div class="flows"><span id="breeze"></span><span id="tide"></span></div><div id="impact" hidden></div>'
 document.body.append(instruments)
 st.textContent+='#helm{position:fixed;right:24px;top:126px;width:224px;padding:12px;background:#10292bf0;border:1px solid #83ada766;border-radius:12px;pointer-events:none;color:#edf6ec;font:16px C;font-variant-numeric:tabular-nums}#helm>div:not([hidden]){display:flex;align-items:center;justify-content:space-between}#helm svg{flex:none;width:90px;height:90px;stroke:none}#bearing{display:block;white-space:pre-line}#helm>div:first-child>div{min-width:94px;text-align:right}#helm strong{display:block;font:28px C}#helm b{color:#ffca63}#helm .flows{padding-top:8px;margin-top:8px;border-top:1px solid #56817e;color:#ffca63}#tide{color:#6edaff}#impact{margin-top:8px;color:#ffba83}body:has(#helm:not([hidden])) #readout{top:310px;max-width:235px;font-size:15px}@media(max-width:850px),(max-height:610px){#helm{right:10px;top:106px;transform:scale(.78);transform-origin:top right}body:has(#helm:not([hidden])) #readout{right:10px;top:253px;font-size:13px}}'
 function reportTools(){
 if(!snap)return
 let c=snap.crew,m=c.mill,g=c.gov,e=extra
 $('chain')?.refresh(c)
 if($('summary')){
 let leader=snap.members.find(a=>a[0]===g.deputy)
 let items=world.resources.map((r,i)=>r+' '+c.stock[i]).join(' · ')
 let vote=g.ballot?' · Vote '+['balanced','farm','industry'][g.ballot.votes[id]??9]:''
 let govt='Trust '+c.trust+' · Deputy '+(leader?.[1]||'none')+' · Partner '+(snap.ranking[e.partner]?.[0]||'choose')+' · Reputation '+(g.rep[e.partner]||0)+vote
 $('summary').textContent=items+' · meals '+c.food+' · water '+e.water+' · rations '+e.rations+' · shield '+e.shield+' · energy '+e.energy+'\nPower '+m.power+'/'+m.capacity+' · generation '+m.generation+' · draw '+m.used+' · coal '+m.coal+' · charcoal '+m.fuel+' · steel '+m.steel+' · circuits '+m.boards+' · planks '+m.planks+' · scrap '+m.scrap+' · compost '+m.compost+'\n'+govt
 for(let button of $('menu').querySelectorAll('[data-task]')){
 let k=button.dataset.task
 button.classList.toggle('on',!!e.kit[k]||g[k]===true||k==='workday'&&g.long||k==='market'&&g.market===e.partner||k==='embargo'&&g.embargo[e.partner])}}
 let k=e.kit,pos={x:me[3],z:me[5]},angle=r=>Math.round((r*180/Math.PI%360+360)%360)+'°'
 let lines=[]
 const sailing=me[7]===1||me[7]===2
 instruments.hidden=!sailing||!!dialog||!e.boat
 if(!instruments.hidden){
 const {wx,wz,cx,cz}=e.flow
 const relative=(x,z)=>'rotate('+((Math.atan2(x,-z)-me[13])*180/Math.PI)+')'
 $('windNeedle').setAttribute('transform',relative(wx,wz))
 $('tideNeedle').setAttribute('transform',relative(cx,cz))
 $('bearing').textContent=(k.anchor?'ANCHORED':k.autopilot?'AUTO':e.boat.tied?'HELM · MOORED\n':'HELM')+'  '+String((Math.round(me[13]*180/Math.PI)%360+360)%360).padStart(3,'0')+'°'
 $('waterSpeed').textContent=e.speed+' m/s'
 $('displacement').textContent=e.boat.kg+' kg'+(e.boat.rowing?' · Oars':k.sail?' · Sail up':'')
 $('breeze').textContent='Wind '+Math.hypot(wx,wz).toFixed(1)+' m/s'
 $('tide').textContent='Flow '+Math.hypot(cx,cz).toFixed(1)+' m/s'
 const hit=e.boat.impact
 $('impact').hidden=!hit
 if(hit)$('impact').textContent='Impact Δv '+hit.dv.toFixed(1)+' m/s · '+(hit.spin>0?'↻ ':hit.spin<0?'↺ ':'')+Math.round(Math.abs(hit.spin)*180/Math.PI)+'°/s'
 }
 if(e.deck?.kg)lines.push('Cargo · '+e.deck.kg+' kg · '+(e.deck.roll?Math.abs(e.deck.roll)+'° '+(e.deck.roll>0?'port':'starboard'):'level'))
 if(sailing){
 lines.push('T chart · P autopilot · J '+(k.anchor?'weigh':'drop')+' anchor')
 const mate=c.seats?.find(q=>q.pilot===id)?.navigator
 if(mate)lines.push('Navigator · '+(snap.members.find(q=>q[0]===mate)?.[1]||'Aboard'))
 }
 if(c.built.some(b=>b.lifted===id))lines.push('Carrying a machine · U to place')
 if(c.trade?.deals.some(d=>d.to===c.id&&d.phase==='offered'))lines.push('Trade offer · Tab → Trade by sail')
 if(c.sites.length)lines.push('Crew · '+c.sites.length+' projects · '+Math.round(c.sites[0].progress*100)+'%')
 if(c.harvests.length)lines.push('Crew · '+c.harvests.length+' gathering orders')
 if(k.compass)lines.push('Looking '+angle(yaw))
 if(k.meter)lines.push(e.speed+' m/s · '+Math.round(me[4])+' m altitude · '+Math.round(pos.x)+', '+Math.round(pos.z))
 if(k.weather&&e.flow){
 let {wx,wz,cx,cz,wave}=e.flow
 lines.push('Wind '+angle(Math.atan2(wx,-wz))+' '+Math.hypot(wx,wz).toFixed(1)+' m/s · '+(k.sail?'Sail up':'Sail down'))
 lines.push('Current '+angle(Math.atan2(cx,-cz))+' '+Math.hypot(cx,cz).toFixed(1)+' m/s · Wave power '+wave)}
 if(k.sonar)lines.push('Depth '+e.depth+' m')
 function point(label,x,z){lines.push(label+' · '+Math.round(Math.hypot(x-pos.x,z-pos.z))+' m · '+angle(Math.atan2(x-pos.x,pos.z-z)))}
 if(e.pin)point(world.resources[e.pin.tier]||'Waypoint',e.pin.x,e.pin.z)
 if(c.flare?.until>snap.t)point('Flare',c.flare.x,c.flare.z)
 if(k.threats&&snap.mobs.length){
 let d=q=>Math.hypot(q[1]-pos.x,q[2]-pos.z),q=snap.mobs.reduce((a,b)=>d(a)<d(b)?a:b)
 point('Threat',q[1],q[2])}
 if(e.energy<97)lines.push('Stamina '+e.energy)
 $('readout').textContent=lines.join('\n')
 let chart=$('mapPane');chart.hidden=!k.chart
 if(k.chart){
 let pen=chart.getContext('2d');pen.fillStyle='#10313b';pen.fillRect(0,0,240,240)
 function circle(q,size,col){pen.fillStyle=col;pen.beginPath();pen.arc(120+q.x*.15,120+q.z*.15,size,0,Math.PI*2);pen.fill()}
 for(let i=-8;i<=8;i++){
 let x=120+i*84*.15,d=i%2?1:-1
 pen.strokeStyle=d===1?'#89d7ef65':'#ffdc8c88'
 for(let y=16;y<238;y+=32){
 pen.beginPath();pen.moveTo(x,y-d*11);pen.lineTo(x,y+d*8);pen.lineTo(x-2,y+d*4);pen.stroke()}}
 if(e.course?.length&&k.autopilot){
 pen.strokeStyle='#ffcf57';pen.lineWidth=1.5;pen.beginPath()
 pen.moveTo(120+pos.x*.15,120+pos.z*.15)
 for(let q of e.course)pen.lineTo(120+q.x*.15,120+q.z*.15)
 pen.stroke()}
 for(let r of snap.ships)circle(r,r.merchant?3:2,r.merchant?'#74ffcf':'#f8af57')
 for(let a of world.islands)circle(a,a.radius*.15,['#b7cb70','#94aebb','#ec9751','#9985c4','#7cece7'][a.tier])
 if(e.pin)circle(e.pin,5,'#fbbc35')
 for(let p of snap.people)circle({x:p[3],z:p[5]},2,'#6de7ac')
 for(let b of snap.parked)if(b.crew===me[2]){circle(b,2,'#fbd19c');if(b.drone)circle(b.drone,4,'#75faff')}
 circle(pos,3,'#fff')
 }
 }
 const chartCanvas=$('mapPane')
 chartCanvas.style.cursor='crosshair'
 chartCanvas.title='Click an island to mark it. P starts navigation.'
 chartCanvas.onclick=event=>{
 if(!world||!me||dialog)return
 const box=chartCanvas.getBoundingClientRect()
 const x=((event.clientX-box.left)*240/box.width-120)/.15
 const z=((event.clientY-box.top)*240/box.height-120)/.15
 const distance=a=>Math.hypot(a.x-x,a.z-z)
 const a=world.islands.reduce((a,b)=>distance(a)<distance(b)?a:b)
 if(distance(a)<=a.radius+24)send('destination',{n:a.id})
 else toast('Click a colored island to mark it')
 focusGame()
 }
 let delegate=false
 function supplyNode(i,from){
 if(i<0)return
 const c=snap.crew
 let best=Infinity,point
 for(const a of world.islands){
 if(a.owner>=0&&a.owner!==c.id&&!c.treaties.includes(a.owner))continue
 const range=Math.hypot(from.x-a.x,from.z-a.z)
 if(range-a.radius-3>best)continue
 if(i>0&&i<5&&(a.tier!==i||!a.ore))continue
 for(let j=0;j<(a.tier?36:53);j++){
 if(a.empty[j]>snap.t)continue
 if(j<18?(!a.ore||a.tier!==i):i===5?(j-18)%8!==0:i!==0||(j-18)%4===0)continue
 const q=gatherAt(a,j),d=Math.hypot(q.x-from.x,q.z-from.z)
 if(d<best){best=d;point={...q,island:a.id,node:j}}
 }}
 return point
 }
 function projectBoard(box){
 const c=snap.crew,plan=projectPlan(world,c),names=[...world.resources,'fuel']
 const {next,steps,totals,missing,have,waiting,resource}=plan
 const title=c.project?'Tribe project':'Suggested next build'
 const action=!next?'Complete':waiting?'Under construction':resource>=0?'Gather '+plan.short+' '+names[resource]:steelCost[next]>c.mill.steel?'Forge '+(steelCost[next]-c.mill.steel)+' steel':'Ready to build'
 const signature=JSON.stringify([c.id,c.leader,c.project,c.autoBuild,c.dispatch,steps,have,plan.smelt,waiting,delegate])
 if(box.dataset.signature===signature)return
 box.dataset.signature=signature
 box.replaceChildren()
 function label(text,tag='p'){let el=document.createElement(tag);el.textContent=text;box.append(el);return el}
 function button(text,fn){let b=label(text,'button');b.onclick=fn;return b}
 label(title.toUpperCase(),'b')
 label((world.tech[plan.target]||'Orbital travel')+' · '+action,'h2')
 if(next){
 label(steps.map(i=>world.tech[i]).join('  →  '))
 const bars=label('','div');bars.className='materials'
 totals.forEach((n,k)=>{
 if(!n)return
 const row=document.createElement('span')
 row.textContent=names[k]+' '+have[k]+' / '+n
 row.style.setProperty('--filled',Math.min(100,have[k]*100/n)+'%')
 if(!missing[k])row.className='enough'
 bars.append(row)
 })
 if(plan.steel)label(plan.steel+' steel needed · '+c.mill.steel+' stored'+(plan.smelt?' · totals include '+plan.smelt+' iron and '+plan.smelt+' coal or charcoal for forging':''))
 if(c.autoBuild)label('Crew · '+c.dispatch)
 if(c.project&&c.leader===id){
 button(c.autoBuild?'Stop automatic work':'Automate project',()=>send('autoBuild',{n:c.project,enabled:!c.autoBuild}))
 label(c.autoBuild?'Paid jobs and cargo already on the way will finish.':'Workers gather, forge and build with shared stock. Claim ore islands or secure treaties first.')
 }
 if(resource>=0)button('Find '+names[resource],()=>{hints=true;openPanel('');toast('Follow the diamond · I hides hints')})
 if(!c.autoBuild&&!waiting&&resource<0){
 if(c.mill.steel<steelCost[next])button('Forge 1 steel',()=>send('refine',{n:6}))
 else button((delegate?'Assign ':'Build ')+world.tech[next],()=>{send('research',{n:next,delegate});openPanel('')})
 }}
 button('Ore voyages',()=>openPanel('voyages'))
 if(c.leader===id){
 label('Choose a shared goal. Everyone can still build freely.')
 world.tech.forEach((name,i)=>{
 if(i&&!c.known.includes(i)&&i!==c.project)button('Plan '+name,()=>send('project',{n:i}))
 })
 if(c.project)button('Clear project',()=>send('project',{n:0}))
 }else label('Your elected leader can choose the shared goal.')
 }
 function laborControls(btn,line,panel){
 let c=snap.crew
 if(!c.jobs.reduce((n,k)=>n+k,0)&&!c.robots){
 btn('Wake a helper · bring food',()=>{send('helper');openPanel('')})
 line('Q catches fish at the shore. Workers need meals to work.');return}
 btn(delegate?'Crew assigned · switch to hand building':'Assign construction to crew',()=>{delegate=!delegate;openPanel(panel)})
 line((delegate?'Workers build here using shared supplies.':'Switch to crew to assign construction.')+' • '+c.sites.length+' queued · '+c.completed+' finished')
 line('Shift-click a resource for a worker to collect. '+c.harvests.length+' pending.')
 }
 st.textContent+=`
 #chain{background:#12343b;padding:16px;border-radius:12px;margin:12px 0}
 #chain>b,#chain .dispatch{color:#79f2cf}
 #chain h2{margin:4px 0 10px}
 #chain .levels{display:flex;flex-wrap:wrap;gap:5px}
 #chain .levels button{font:15px B;margin:0;padding:8px}
 #chain button[aria-pressed=true]{background:#78efd0;color:#10282e;opacity:1}
 #chain .materials{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-bottom:12px}
 #chain .materials div{display:grid;gap:3px;background:#0c252c;padding:8px;border-radius:7px}
 #chain strong{font:22px B;color:#8eeed9}
 #chain small,#chain span{font:15px C}
 #chain .stations>div{display:grid;grid-template-columns:1.4fr 1fr 1fr;align-items:center;gap:6px;padding:7px 0;border-top:1px solid #ffffff21}
 #chain .stations b{font:16px B}
 #chain .stations small{text-align:right;color:#87edce}
 #chain .short small,#chain .short strong{color:#ffd083}
 #chain p{font:16px/1.3 C;margin:10px 0 4px}
 `
 function chipBoard(el){
 const board=document.createElement('section')
 board.id='chain'
 board.innerHTML='<b>ROCK TO CPU</b><h2></h2><div class="levels"></div><p class="dispatch"></p><div class="materials"></div><div class="stations"></div><p>Choose a stock level to send workers for missing inputs. An automated tribe project pauses targeted chip production. Machines stop at whole batches and restart when CPUs are used. Continuous runs without a target or automatic collection.</p>'
 el.append(board)
 const levels=board.querySelector('.levels'),materials=board.querySelector('.materials')
 const robot=document.createElement('button'),counts=document.createElement('small')
 robot.textContent='Build robot · 1 CPU + 1 board + 1 steel'
 robot.onclick=()=>send('action',{action:'processor'})
 board.append(robot,counts)
 const buttons=[0,...cpuTargets].map(target=>{
 const b=document.createElement('button')
 b.textContent=target?'Keep '+target:'Continuous'
 levels.append(b);return b
 })
 const supplies=['Quartz','Coal','Copper','Power'].map(label=>{
 const tile=document.createElement('div')
 tile.innerHTML='<small>'+label+'</small><strong></strong><span></span>'
 materials.append(tile);return tile
 })
 const stations=world.stages.map(([name,input,n,out,qty,power,lesson,extra],i)=>{
 const row=document.createElement('div')
 row.innerHTML='<b></b><span></span><small></small>'
 row.firstChild.textContent=(i+1)+' · '+name
 row.title=lesson
 board.querySelector('.stations').append(row);return row
 })
 let previous
 board.refresh=c=>{
 const {target=0,revision=0,status}=c.chips||{}
 const key=JSON.stringify([c.id,c.leader,c.chips,c.schedule?.bill,c.autoBuild,c.parts,c.robots,c.mill.steel,c.mill.boards,c.mill.power,c.mill.coal,c.stock[2],c.known,c.built.filter(b=>b.k>=27).map(b=>[b.k,b.off,b.wait,b.busy])])
 if(previous===key)return
 previous=key
 const order=c.schedule?.bill?.cpu||0
 const plan=chipPlan(c,Math.max(target,order)||c.parts.CPU+2)
 robot.disabled=!c.parts.CPU||!c.mill.boards||!c.mill.steel
 counts.textContent=' '+c.robots+' robots · '+c.mill.boards+' boards · '+c.mill.steel+' steel'
 board.querySelector('h2').textContent=c.parts.CPU+(target?' / '+target:'')+' CPUs in stock'
 buttons.forEach((b,i)=>{
 const n=cpuTargets[i-1]||0
 b.disabled=c.leader!==id||!c.known.includes(3)||target===n
 b.setAttribute('aria-pressed',String(n===target))
 b.onclick=()=>send('chips',{revision,target:n})
 })
 const note=target?(c.autoBuild?'Crew busy on tribe project':c.parts.CPU>=target?'Stock ready':!plan.missing.some(Boolean)?'Materials ready':status&&status!=='Stock ready'&&status!=='Materials ready'?status:'Checking supplies'):'Preview · next two CPUs'
 board.querySelector('.dispatch').textContent=(order?'Shipyard · '+order+' CPUs requested':note)+(!c.known.includes(3)?' · Build a workshop':c.leader!==id?' · Leader sets the target':'')
 supplies.forEach((tile,i)=>{
 const k=[6,5,2][i],gap=plan.missing[k]
 tile.children[1].textContent=i===3?plan.power:plan.have[k]+' / '+plan.immediate[k]
 tile.children[2].textContent=i===3?'total needed':gap?'need '+gap:'on hand'
 tile.classList.toggle('short',!!gap)
 })
 stations.forEach((row,i)=>{
 const [,input,n,out,,,,extra]=world.stages[i]
 const units=c.built.filter(b=>b.k===27+i),active=units.filter(b=>!b.off)
 const need=c.parts[input]<n?input:extra==='coal'&&!c.mill.coal?'coal':extra==='copper'&&!c.stock[2]?'copper':''
 const state=(target||order)&&!plan.batches[i]?'Supplied':!units.length?'Unbuilt':!active.length?'Paused':(target||order)&&c.autoBuild?'Project first':active.every(b=>b.wait==='controller')?'Rule hold':need?'Needs '+need:active.some(b=>b.busy)?'Running':active.some(b=>b.wait==='power')?'Needs power':'Ready'
 row.children[1].textContent=c.parts[out]+' '+out
 row.lastChild.textContent=state+((target||order)&&plan.batches[i]?' · '+plan.batches[i]+(plan.batches[i]===1?' batch':' batches'):'')
 row.classList.toggle('short',!!plan.batches[i]&&!['Ready','Running'].includes(state))
 })
 }
 }
 function toolMenu(btn,line,el){
 if(tab==='Chip factory')chipBoard(el)
 line('Expedition','h2');laborControls(btn,line,'tools')
 let info=document.createElement('div');info.id='summary';info.style.whiteSpace='pre-line';el.append(info)
 for(let name of new Set(world.actions.map(a=>a.page))){
 let b=document.createElement('button');b.textContent=name;b.classList.toggle('on',tab===name)
 b.onclick=()=>{tab=name;openPanel('tools');el.scrollTop=0};el.append(b)}
 if(tab==='Chip factory'){
 line('Super hands · instant batches','h2')
 line('In our world each step works on the first try. In real life pure silicon and tiny circuits take special tools and many steps.')
 for(let [i,[name,input,n,out,qty,,lesson,extra]] of world.stages.entries()){
 btn(n+' '+input+(extra?' + '+extra:'')+' → '+qty+' '+out,()=>send('refine',{n:i}))}
 line('White rocks give quartz. Dark rocks give coal. Hover over each station above to see how the material changes.')}
 let grid=document.createElement('div');grid.className='tasks';el.append(grid)
 for(let action of world.actions.filter(a=>a.page===tab)){
 let b=document.createElement('button');b.dataset.task=action.id;b.textContent=action.title
 let tip=document.createElement('small');tip.textContent=action.tip;b.append(tip)
 let cost=document.createElement('em');cost.textContent=action.cost.map((v,i)=>v?v+' '+(world.resources[i]||'food'):'').filter(Boolean).join(' · ')
 b.append(cost);b.onclick=()=>{send('action',{action:action.id,delegate});if(['Structures','Marine power','Chip factory'].includes(action.page)||['dash','volley','lash','decimate','autopilot','rest','parachute','smoke','lure','wards','embassy','reflect','rally'].includes(action.id))openPanel('')}
 grid.append(b)}
 reportTools()
 }

 const ghostMat=color=>new T.MeshBasicMaterial({transparent:true,opacity:.66,color,depthWrite:false})
 const validMat=ghostMat(0x67ffe0),invalidMat=ghostMat(0xff5658)
 const plans=[
 ['Campfire',3,'Mark camp','M9 32L31 27M9 27L31 32M20 25Q7 23 16 10L18 16L24 4Q34 23 20 25Z'],
 ['Shelter',6,'House workers','M3 30L18 7L34 30ZM18 7L28 7L39 25L34 30M12 30L18 20L24 30'],
 ['Pier',4,'Extend over water','M5 12H35V18H5ZM11 18V32M29 18V32M4 27Q9 22 15 27T26 27T37 27'],
 ['Garden',5,'Grow meals','M4 25H36L31 33H9ZM20 25V16Q6 18 8 7Q20 7 20 16Q22 5 33 6Q33 17 20 16'],
 ['Bench',8,'Work surface','M4 12H36V18H4ZM9 18V32H13V18M27 18V32H31V18M13 24H27']]
 function walkTo(b){if(b.transfer!=null||b.reserved)return toast('Reserved for a crossing');locator=b.id;send('vehicle',{id:b.id});openPanel('')}
 function clickVehicle(x,y){
 if(!me||me[7])return false
 aimPoint.set(document.pointerLockElement?0:x/innerWidth*2-1,document.pointerLockElement?0:1-y/innerHeight*2)
 mineRay.setFromCamera(aimPoint,cam);mineRay.far=90
 const hit=mineRay.intersectObjects([...models.values()].filter(g=>g.visible&&g.userData.vehicle),true)[0]
 if(!hit)return false
 let g=hit.object
 while(g&&!g.userData.vehicle)g=g.parent
 if(g?.userData.vehicle.crew!==me[2])return false
 walkTo(g.userData.vehicle);return true
 }
 function placePlan(){
 if(!placement.valid)return toast('Choose a clear patch nearby')
 send('place',{n:placement.n,turn:placement.turn,yaw:placement.yaw,delegate})
 }
 function showFreight(c,el){
 const id=JSON.stringify([c.belt,c.operations])
 if(el.lastReport===id)return
 el.lastReport=id;el.replaceChildren()
 if(c.belt){
 const div=document.createElement('div');el.append(div);beltReport(div,c.belt)
 const label=document.createElement('p')
 label.textContent=c.belt.ships.length?'Auto-prospect '+(c.belt.auto?'on':'off')+' · K in orbit to change':'Pilot a ship and press K in orbit to build a crystal hauler.'
 el.append(label)
 }
 for(const r of c.operations||[]){
 const row=document.createElement('p')
 const state=!r.ships?'Needs hauler':r.bin>=16?'Storage full':!r.left?'Regrowing':r.ships+' haulers'
 row.textContent=r.planet+' · '+world.resources[r.kind]+' · '+state+' · '+r.bin+'/16 stored · '+r.inTransit+' in transit · '+r.delivered+' delivered'
 el.append(row)}
 }
 function flightSeat(){
 return snap?.crew.seats?.find(s=>s.plane&&(s.pilot===id||s.navigator===id))
 }
 function crewSeat(){
 if(!me||!snap||dialog||!awake)return
 const seats=snap.crew.seats||[]
 if(me[7]){
 const crew=flightSeat()
 if(crew?.navigator===id)return crew.request?null:{label:'Request flight controls',op:'requestFlight',n:crew.pilot}
 if(crew?.request)return {label:'Give controls to '+(snap.members.find(m=>m[0]===crew.navigator)?.[1]||'navigator'),op:'giveFlight',n:crew.navigator,request:crew.request}
 const seat=seats.find(q=>q.pilot===id)
 if(seat?.suggestion!=null)return {label:'Mark '+world.resources[world.islands[seat.suggestion].tier]+' #'+seat.suggestion,op:'adopt',n:seat.suggestion}
 return
 }
 let best,range=Infinity
 for(const seat of seats){
 if(seat.navigator)continue
 const pilot=snap.people.find(p=>p[0]===seat.pilot)
 if(!pilot||Math.abs(pilot[4]-me[4])>2.2)continue
 const d=Math.hypot(pilot[3]-me[3],pilot[5]-me[5])
 if(d<range&&d<=(seat.plane?5.5:world.reach)){best={label:(seat.plane?'Fly with ':'Ride with ')+pilot[1],op:'ride',n:seat.pilot};range=d}
 }
 return best
 }
 function rideAction(key,action=rideButton.seat){
 const current=crewSeat()
 if(!current||current.op!==action?.op||current.n!==action.n||current.request!==action.request)return
 if(!action||key&&(key==='enter')!==(action.op==='giveFlight'))return
 send(action.op,{n:action.n,request:action.request});focusGame()
 }
 function flightMates(){
 if(me[7])return []
 return (snap.crew.seats||[]).filter(s=>s.plane&&!s.navigator)
 }
 function vehicleListKey(){
 return vehicleRoster().map(b=>b.id).join(',')+'|'+flightMates().map(s=>s.pilot).join(',')
 }
 function vehicleRoster(){
 return [...snap.parked,...snap.ships].filter(b=>b.crew===me[2]&&b.transfer==null&&!b.reserved)
 }
 function lineEditor(el){
 el.insertAdjacentHTML('beforeend',`<h2>Factory controls</h2>
 <p>One rule runs every machine of this type across your islands. Each machine checks the current stock before starting a batch.</p>
 <div id="lineList"></div>
 <section id="logic">
 <label>Production line<select id="machine" aria-label="Production line"></select></label>
 <p id="machineState"></p>
 <div id="meters"></div>
 <div class="combine"><select id="gate" aria-label="Logic gate"><option value="18">AND</option><option value="19">OR</option><option value="21">XOR</option><option value="22">Latch</option></select><span id="explain"></span></div>
 <div class="preview">Preview <strong id="preview"></strong></div>
 <div class="buttons"><button id="applyLine">Apply rule</button><button id="removeLine">Clear rule</button><button id="reloadLine">Reload</button></div>
 <p id="lineStatus" role="status"></p>
 </section>`)
 const machine=$('machine'),gate=$('gate'),meters=$('meters')
 const names={'mine alarms':'Mines under threat',fuel:'Charcoal',power:'Battery',boards:'Circuit boards',ashore:'Ore at wharves',aboard:'Ore on boats','on hook':'Ore on hooks'}
 const rows=['A','B'].map(letter=>{
 const row=document.createElement('div')
 row.className='sense'
 row.innerHTML='<b>'+letter+'</b><select aria-label="Sensor '+letter+'"></select><select aria-label="Comparison '+letter+'"><option value="&gt;=">≥</option><option value="&lt;">&lt;</option></select><input aria-label="Threshold '+letter+'" type="number" min="0" max="9999" step="1" required><output></output>'
 const [,key,op,n,out]=row.children
 for(const name of readings)key.add(new Option(names[name]||name[0].toUpperCase()+name.slice(1),name))
 meters.append(row)
 return {key,op,n,out}
 })
 const defaults={
 9:['food',80],11:['fuel',12,'wood',10],12:['steel',12,'iron',7],15:['food',80],16:['boards',10,'copper',5],
 17:['iron',60],18:['planks',24,'wood',11],19:['food',9999,'food',5],20:['power',9999],21:['scrap',9999],22:['iron',80]
 }
 const built=k=>snap.crew.built.filter(b=>b.k===+k)
 const kinds=Object.keys(machineNames).sort((a,b)=>Number(!!built(b).length)-Number(!!built(a).length))
 for(const k of kinds)machine.add(new Option(machineNames[k],k))
 if(built(12).length)machine.value='12'
 let revision,dirty=false,waiting=false,listing='',timer
 const pending=new Set()
 const signatureOf=rule=>rule?JSON.stringify([rule.gate,rule.inputs]):'clear'
 function read(){
 return {gate:+gate.value,inputs:rows.map(r=>[r.key.value,r.op.value,r.n.valueAsNumber])}
 }
 function load(){
 const c=snap.crew,k=machine.value
 const stage=world.stages[k-27]
 const [product,target,key='wood',floor=0]=defaults[k]||[stage?.[3],12,stage?.[1],stage?.[2]]
 const rule=c.lines?.[k]||{gate:18,inputs:[[product,'<',target],[key,'>=',floor]]}
 gate.value=rule.gate
 rows.forEach((r,i)=>{const [key,op,n]=rule.inputs[i];r.key.value=key;r.op.value=op;r.n.value=n})
 revision=c.lineRevision?.[k]||0;dirty=waiting=false;pending.clear();clearTimeout(timer)
 update()
 }
 function update(){
 const c=snap.crew,k=machine.value,rule=c.lines?.[k],current=c.lineRevision?.[k]||0
 const changed=revision!==current,allowed=c.leader===id&&c.known.includes(3)
 // Rendering can lag behind the network. Only acknowledge the revision and
 // exact settings submitted by this editor, even after a delayed reply.
 if(changed){
 clearTimeout(timer)
 if(!dirty&&!pending.size)return load()
 if(revision+1===current&&pending.has(signatureOf(rule))){
 if(signatureOf(rule)===signatureOf(read())||(!rule&&!dirty))return load()
 revision=current;pending.clear();waiting=false;dirty=true
 return update()
 }
 waiting=false
 }
 const line=built(k),paused=line.filter(b=>b.off).length,held=line.filter(b=>!b.off&&b.wait==='controller').length
 $('machineState').textContent=line.length?line.length+' built · '+line.filter(b=>!b.off&&b.busy).length+' active last turn · '+held+' held by rule · '+paused+' paused':'No machines built yet. You can plan this line in advance.'
 if(k==='9'&&line.length)$('machineState').textContent+=' · Growth '+line.map(b=>(b.charge||0)+'/4').join(', ')
 const saved=Object.keys(c.lines||{}),signature=saved.join(',')
 if(listing!==signature){
 listing=signature
 const list=$('lineList');list.replaceChildren()
 for(const type of saved){
 const b=document.createElement('button');b.textContent=machineNames[type];b.onclick=()=>{machine.value=type;load()};list.append(b)
 }}
 for(const field of el.querySelectorAll('#logic select,#logic input,#reloadLine,#lineList button')){
 if(field.disabled!==waiting)field.disabled=waiting
 }
 const draft=read(),valid=rows.every(r=>r.n.validity.valid)
 const {vals,out}=sampleRule(c,{...draft,out:!dirty&&rule?.out})
 rows.forEach((r,i)=>{
 r.out.textContent=readMeter(c,r.key.value)+' · '+(r.n.validity.valid?(vals[i]?'ON':'OFF'):'?')
 r.out.dataset.lit=!!(r.n.validity.valid&&vals[i])
 })
 $('explain').textContent=({18:'Run when both sensors are on.',19:'Run when either sensor is on.',21:'Run when exactly one is on.',22:'A starts the line. B stops it and wins a tie. Otherwise keep the previous state.'})[draft.gate]
 $('preview').textContent=!valid?'Check thresholds':out?'Allow batch':'Hold batch'
 $('preview').dataset.lit=!!(valid&&out)
 $('applyLine').disabled=!allowed||!valid||waiting||changed||!!rule&&!dirty
 $('removeLine').disabled=!allowed||!rule||waiting||changed
 $('lineStatus').textContent=!c.known.includes(3)?'Research Workshop to apply rules.':!allowed?'Only the elected leader can save rules.':changed?'Changed by another player. Reload to see the current rule.':waiting?'Saving…':!valid?'Enter whole numbers from 0 to 9999.':dirty?'Unsaved changes · applying resets latch memory.':rule?'Rule active · checked every 6 seconds.':'No rule installed · showing a suggested setting.'
 }
 function submit(rule){
 clearTimeout(timer);pending.add(signatureOf(rule));waiting=true
 if(!rule)dirty=false
 update()
 send('line',{n:+machine.value,revision,rule})
 timer=setTimeout(()=>{if(waiting&&dialog==='lines'&&el.refreshLines===update){waiting=false;update()}},4000)
 }
 $('applyLine').onclick=()=>submit(read())
 $('removeLine').onclick=()=>submit(null)
 $('reloadLine').onclick=machine.onchange=load
 gate.onchange=meters.oninput=()=>{dirty=true;update()}
 el.refreshLines=update
 load()
 }
 // Preview only. Simulated crates never leave the warehouse.
 function raftBench(parent,rig,load){
 const layout=floatLayout(rig),capacity=layout.capacity
 const part=document.createElement('section')
 part.className='raftBench'
 parent.append(part)
 part.innerHTML='<div class="deckStudy"></div><div class="trimLab"><b>Test cargo · calm water</b><div class="racks"></div><output aria-live="polite"></output></div>'
 const illustration=part.firstElementChild,rows=part.querySelector('.racks'),reading=part.querySelector('output')
 const choices=[]
 function control(row,label,caption,change,blocked){
 const button=document.createElement('button')
 button.textContent=caption;button.type='button';button.setAttribute('aria-label',label)
 button.onclick=()=>{change();render()}
 choices.push(()=>button.disabled=blocked())
 row.append(button)
 }
 for(const side of [0,1]){
 const name=side?'Starboard':'Port',row=document.createElement('div')
 const status=document.createElement('span')
 row.append(status);rows.append(row)
 choices.push(()=>status.textContent=name+'  '+load[side]+'/'+capacity[side])
 control(row,'Remove '+name.toLowerCase()+' crate','−',()=>load[side]--,()=>!load[side])
 control(row,'Add '+name.toLowerCase()+' crate','+',()=>load[side]++,()=>load[side]>=capacity[side])
 }
 const actions=document.createElement('div')
 rows.append(actions)
 for(const side of [0,1])control(actions,side?'Shift one to starboard':'Shift one to port',side?'Starboard →':'← Port',
 ()=>{load[1-side]--;load[side]++},()=>!load[1-side]||load[side]>=capacity[side])
 function render(){
 for(const update of choices)update()
 const raft={type:1,rig,bays:load.map(n=>Array(n).fill(1))}
 const angle=cargoRoll(raft)*180/pi,clearance=.34-sinkage(raft)
 const lean=Math.abs(angle)<.05?'Level':Math.abs(angle).toFixed(1)+'° to '+(angle>0?'port':'starboard')
 reading.textContent=lean+' · '+Math.round(clearance*100)+' cm at centre · '+24*(load[0]+load[1])+' kg cargo'
 // Stern view uses the same roll sign as the hull, with screen y down.
 let diagram='<svg viewBox="0 0 300 182" role="img" aria-label="Raft seen from above and behind. Floats fitted: ' + (floats.filter(f=>rig&f.bit).map(f=>f.label).join(", ")||"none") + '">'
 diagram+='<path d="M138 8v166" stroke="#39616a" stroke-width="1"/><g fill="#a8d6da" text-anchor="middle" font-size="12"><text x="68" y="17">BOW ↑</text><text x="218" y="17">STERN VIEW</text></g>'
 diagram+='<rect x="28" y="28" width="80" height="128" rx="9" fill="#825135"/>'
 for(let j=0;j<6;j++)diagram+='<rect x="'+(30+j*13)+'" y="30" width="11" height="124" rx="5" fill="'+(j%2?'#deac68':'#f1c688')+'"/>'
 diagram+='<path d="M28 56h80M28 128h80" stroke="#835334" stroke-width="4"/>'
 const crate=(x,y,count)=>'<g transform="translate('+x+' '+y+')"><rect x="-8" y="-8" width="16" height="16" rx="2" fill="'+(count?'#ffae43':'#102e3750')+'" stroke="'+(count?'#793d1b':'#fff6cd')+'" stroke-width="1.4"/>'+(count?'<text y="5" font-size="14" text-anchor="middle" fill="#462e1c">'+count+'</text>':'')+'</g>'
 for(const f of floats){
 const x=f.side?118:18,y=f.forward>0?56:128
 const fitted=rig&f.bit
 diagram+='<rect x="'+(x-10)+'" y="'+(y-21)+'" width="20" height="42" rx="9" fill="'+(fitted?'#67dec8':'none')+'" stroke="#7cdbcd" stroke-dasharray="'+(fitted?'none':'3 4')+'"/>'
 if(fitted)diagram+=crate(x,y,Number(load[f.side]>4+layout.racks[f.side].indexOf(f)))
 }
 for(const side of [0,1])for(let i=0;i<2;i++)diagram+=crate(side?89:47,48+i*20,Number(load[side]>i)+Number(load[side]>i+2))
 diagram+='<g transform="translate(0 37)"><path d="M40 78L68 48L97 78Z" fill="#fff4db"/><path d="M68 45v44" stroke="#67442f" stroke-width="4"/>'
 if(rig&1)diagram+='<path d="M39 89l20-10h37Z" fill="#d46437"/>'
 diagram+='</g>'
 if(rig&2)for(const x of [28,104])diagram+='<rect x="'+x+'" y="84" width="4" height="22" fill="#168e87"/>'
 if(rig&4)diagram+='<rect x="64" y="146" width="8" height="30" rx="3" fill="#95502e"/>'
 diagram+='<g transform="translate(219 '+(132-clearance*34)+') rotate('+(-angle)+')">'
 diagram+='<rect x="-46" width="92" height="13" fill="#cd9156" rx="5"/><path d="M0 0v-80" stroke="#bb834b" stroke-width="4"/><path d="M3 -77L31 -26H3Z" fill="#fff4db"/>'
 if(rig&1)diagram+='<path d="M-3 -73L-32 -30H-3Z" fill="#f6ab4e"/>'
 if(rig&2)for(const x of [-46,43])diagram+='<rect x="'+x+'" y="12" width="4" height="24" fill="#dca974"/>'
 for(const side of [0,1]){
 const sign=side?1:-1
 if(layout.racks[side].length)diagram+='<rect x="'+(sign*58-10)+'" y="-1" width="20" height="16" rx="8" fill="#67dec8"/>'
 for(let i=0;i<Math.min(2,Math.ceil(load[side]/2));i++)diagram+='<rect x="'+(sign*23-9)+'" y="'+(-16*(i+1))+'" width="18" height="15" rx="2" fill="#ffae43"/>'
 if(load[side]>4)diagram+='<rect x="'+(sign*58-8)+'" y="-16" width="16" height="15" rx="2" fill="#ffae43"/>'
 }
 illustration.innerHTML=diagram+'</g><path fill="#269cc1" fill-opacity=".55" d="M145 132h148v34H145Z"/><path stroke="#77d8e7" d="M145 132h148"/></svg>'
 }
 render()
 }
 function tradePanel(el,preselect){
 const c=snap.crew
 const panel=document.createElement('section')
 panel.id='barter'
 panel.innerHTML='<h2>Trade by sail</h2><p>Offer goods to another tribe. Your raft carries the exports out, then brings the payment home.</p><div id="agreements"></div><form><label>Partner<select id="ally"></select></label><p id="terms"></p><div class="goods"></div><label>Voyages<select id="trips"><option>1</option><option>3</option><option>5</option></select></label><p id="tradeHelp"></p><button>Send offer</button></form>'
 el.append(panel)
 const partner=$('ally'),form=panel.querySelector('form'),submit=form.querySelector('button')
 for(const [i,[name]] of snap.ranking.entries())if(i!==c.id)partner.add(new Option(name,i))
 if(c.trade.woodCamp!=null&&c.id!==c.trade.woodCamp)partner.value=c.trade.woodCamp
 else if(c.treaties.length)partner.value=c.treaties[0]
 const describe=rig=>{
 const parts=[...rigParts,...floats].filter(r=>rig&r.bit).map(r=>r.label)
 return (parts.join(', ')||'Standard rig')+' · '+(8+floatLayout(rig).parts.length)+' crates · '+raftWood(rig)+' wood to build'
 }
 const replies=new Map()
 function drawing(parent,title,initial,key){
 const label=document.createElement('label'),select=document.createElement('select'),note=document.createElement('p')
 label.textContent=title
 select.add(new Option('No drawing',''))
 for(const [i,rig] of (snap.crew.raftPlans||[]).entries())select.add(new Option('Raft '+(i+1),rig,false,initial===rig))
 label.append(select);parent.append(label,note)
 const detail=()=>note.textContent=select.value===''?'':describe(Number(select.value))
 select.onchange=()=>{detail();if(key)replies.set(key,select.value===''?undefined:Number(select.value))};detail()
 label.hidden=select.length===1
 return ()=>select.value===''?undefined:Number(select.value)
 }
 const parcel=document.createElement('div')
 form.insertBefore(parcel,$('tradeHelp'))
 let library='',attachment
 const [give,want]=['Send','Receive'].map((text,i)=>{
 const label=document.createElement('label')
 label.textContent=text
 const select=document.createElement('select'),qty=document.createElement('input')
 world.resources.forEach((name,j)=>select.add(new Option(name,j)))
 select.value=i?0:1;select.setAttribute('aria-label',text+' goods')
 qty.type='number';qty.min=1;qty.max=12;qty.required=true;qty.value=i?3:2;qty.setAttribute('aria-label',text+' units')
 label.append(select,qty);panel.querySelector('.goods').append(label)
 return {select,qty}
 })
 const values=()=>({n:+partner.value,plan:attachment(),give:+give.select.value,want:+want.select.value,send:give.qty.valueAsNumber,take:want.qty.valueAsNumber,trips:+$('trips').value})
 let prior
 function update(){
 const crew=snap.crew,trade=crew.trade,leader=crew.leader===id
 const version=JSON.stringify(crew.raftPlans||[])
 if(library!==version){
 const rig=attachment?attachment():preselect
 library=version;parcel.replaceChildren();attachment=drawing(parcel,'Send a copy',rig)
 }
 const m=values(),ally=crew.treaties.includes(m.n),camp=trade.woodCamp===m.n
 give.qty.max=want.qty.max=trade.slots||8
 const outgoing=trade.deals.some(d=>d.from===crew.id&&!d.closed)
 form.hidden=outgoing
 const help=!leader?'Only the elected leader can make offers.':!ally?crew.offers.includes(m.n)?'They offered a treaty. Accept it to trade.':'Agree on a treaty first.':trade.blocked.includes(m.n)?'Embargo active.':outgoing?'Finish or withdraw your current offer.':!trade.ready?'Unload a sailing raft and park it near home. Craft one first if needed.':!form.checkValidity()?'Choose 1–'+trade.slots+' units each way. Fit floats for more space.':m.give===m.want?'Choose two different goods.':crew.stock[m.give]<m.send?'Gather the first shipment.':camp&&(m.want!==0||m.send*3<m.take*2)?'Tide pays up to 3 wood for every 2 ore.':''
 $('terms').textContent=(trade.ready?'Largest raft at home · '+trade.slots+' slots. ':'')+(camp?'Tide trades up to 3 wood for 2 ore. '+(trade.campReady?'A four-float raft drawing will travel back with the first payment.':'Their crew is building a four-float raft. Trade after launch to learn the design.'):'Both leaders must agree. Each voyage reserves stock on both shores.')
 $('tradeHelp').textContent=help||'Total for '+m.trips+(m.trips===1?' voyage':' voyages')+' · Send '+m.send*m.trips+' '+world.resources[m.give]+' for '+m.take*m.trips+' '+world.resources[m.want]
 submit.textContent=!ally?(crew.offers.includes(m.n)?'Accept treaty':'Offer treaty'):'Send offer'
 submit.disabled=!leader||ally&&!!help
 const key=JSON.stringify([leader,library,trade.deals.map(({meters,...d})=>d)])
 const list=$('agreements')
 if(prior!==key){
 prior=key;list.replaceChildren()
 for(const d of trade.deals){
 const card=document.createElement('article'),title=document.createElement('strong'),detail=document.createElement('p'),state=document.createElement('span')
 card.dataset.from=d.from
 const ours=d.from===crew.id
 title.textContent=snap.ranking[d.from][0]+' → '+snap.ranking[d.to][0]
 detail.textContent=d.send+' '+world.resources[d.give]+' for '+d.take+' '+world.resources[d.want]+' · '+d.done+'/'+d.trips+' delivered'
 const progress=document.createElement('progress')
 progress.max=d.trips;progress.value=d.done;progress.setAttribute('aria-label','Voyages completed')
 card.append(title,detail,progress,state);list.append(card)
 for(const [rig,outbound] of [[d.outPlan,true],[d.backPlan,false]]){
 if(rig===undefined)continue
 const received=d.done>0||outbound&&d.phase==='returning'
 const note=document.createElement('p')
 note.textContent=(ours===outbound?'Sending':'Receiving')+' · '+describe(rig)+' · '+(received?'Delivered':d.closed||d.phase==='recalled'?'Cancelled':'Awaiting delivery')
 card.append(note)
 if(received&&ours!==outbound){
 const open=document.createElement('button')
 open.textContent='View in crew blueprints';open.onclick=()=>openPanel('blueprints',rig);card.append(open)
 }
 }
 if(d.closed||!leader)continue
 const offerKey=d.from+'-'+d.id
 const reply=!ours&&d.phase==='offered'?drawing(card,'Return a copy',replies.get(offerKey),offerKey):null
 function action(label,action){
 const b=document.createElement('button');b.textContent=label;b.onclick=()=>send('trade',{action,n:d.from,id:d.id,plan:action==='accept'?reply():undefined});card.append(b)
 }
 if(!ours&&d.phase==='offered')action('Accept offer','accept')
 if(!d.stop&&d.phase!=='recalled'&&(d.phase!=='returning'||d.done+1<d.trips))
 action(d.phase==='offered'?(ours?'Withdraw':'Decline'):d.phase==='outbound'?'Recall raft':'Stop repeats','stop')
 }
 }
 for(const [i,d] of trade.deals.entries()){
 const phase={offered:'Awaiting approval',waiting:d.wait||'Next voyage queued',outbound:'Exports sailing',returning:'Payment sailing home',recalled:'Returning unsold goods',complete:'Delivered',cancelled:'Cancelled',stopped:'Stopped'}[d.phase]
 list.children[i].querySelector('span').textContent=phase+(d.meters!=null?' · '+d.meters+' m to port':'')+(d.stop?' · final trip':'')+(d.last?' · last trip '+d.last+' s':'')
 }
 }
 form.oninput=update
 form.onsubmit=e=>{
 e.preventDefault()
 const m=values()
 if(!submit.disabled){
 if(!snap.crew.treaties.includes(m.n))send('treaty',{n:m.n,establish:true})
 else send('trade',{...m,action:'offer'})
 }
 }
 el.refreshTrade=update;update()
 }
 function voyageChart(el){
 const chart=document.createElement('section')
 chart.id='voyage'
 el.append(chart)
 const add=(node,tag,text)=>{const part=document.createElement(tag);part.textContent=text;node.append(part);return part}
 const canvas=add(chart,'canvas','Ore routes')
 canvas.width=canvas.height=640
 const routes=add(chart,'div','')
 const ink=['#b7dc89','#b0cfe3','#ff994e','#c1aeff','#67efe0']
 const ctx=canvas.getContext('2d')
 const controls=[]
 let selected=0
 const point=a=>[320+a.x*.405,320+a.z*.405]
 const details=add(el,'section','');details.id='voyageDetails'
 const summary=add(details,'h3',''),advice=add(details,'p','')
 const go=add(details,'button','')
 function ports(){
 const c=snap.crew
 return [[c.id,0,true],...(c.ports||[])]
 }
 for(let k=0;k<5;k++){
 const item=add(routes,'button','')
 const main=add(item,'strong',''),caption=add(item,'span','')
 item.style.setProperty('--ore',ink[k])
 item.onclick=()=>{selected=k;paint()}
 controls.push({item,main,caption})
 }
 function paint(){
 const c=snap.crew,list=ports(),pos={x:me[3],z:me[5]},plan=projectPlan(world,c)
 const pilot=me[7]===1||me[7]===2,mate=me[7]===6
 const unit=(k)=>k?world.resources[k]:'Home'
 const chosen=list[selected],port=chosen&&world.islands[chosen[0]]
 const distance=a=>Math.round(Math.hypot(pos.x-a.x,pos.z-a.z))
 const put=(field,text)=>{if(field.textContent!==text)field.textContent=text}
 for(const [k,{item,main,caption}] of controls.entries()){
 const ref=list[k],a=ref&&world.islands[ref[0]]
 item.disabled=!a
 item.setAttribute('aria-pressed',String(k===selected))
 put(main,unit(k)+(a?' #'+a.id:''))
 put(caption,a?distance(a)+' m  ·  '+(!k?'Camp':!ref[2]?'Waiting for ore':['Your port','Treaty','Unclaimed'][ref[1]]):'Treaty needed')
 }
 go.disabled=!port
 if(!port){put(summary,'No open port');put(advice,'Ask another tribe for a treaty.');put(go,'Unavailable');return}
 const near=distance(port)<=port.radius+10
 const need=plan.missing[selected]||0
 const tip=!selected?'Unload crates at home with U. Open R to build with the shared stock.':
 chosen[1]===0&&!chosen[2]?'No cargo ready. Check the mine, rover and reserve in Cargo routes.':
 chosen[1]===0?'Drop anchor with J if needed. Press U to load ore and balance the deck.':
 chosen[1]===1?'Treaty access lets you and your workers mine here. Cargo racks need a port your tribe owns.':
 'Land with F and build a campfire with B to claim this island. '+(c.stock[0]<3?'Gather '+(3-c.stock[0])+' more wood.':'Save 3 wood for the fire.')
 put(summary,(selected?unit(selected).toUpperCase()+'  ·  '+(need?need+' needed for '+world.tech[plan.target]:c.stock[selected]+' stored'):'HOME  ·  '+c.name)+(selected>1?'  ·  Monsters':''))
 put(advice,tip)
 put(go,mate?'Suggest to pilot':pilot?(near?'At this shore':'Sail to '+unit(selected)+' #'+port.id):'Mark on chart')
 go.disabled=pilot&&near
 go.onclick=()=>{
 send('destination',{n:port.id})
 if(pilot)send('action',{action:'autopilot'})
 else if(!mate&&!extra.kit.chart)send('action',{action:'chart'})
 openPanel('')
 }
 const pen=ctx
 pen.fillStyle='#092835';pen.fillRect(0,0,640,640)
 pen.strokeStyle='#21505c';pen.lineWidth=1.5
 for(let i=0;i<5;i++){pen.beginPath();pen.arc(320,320,(130+142*i)*.405,0,2*pi);pen.stroke()}
 function dot(q,size,col){pen.beginPath();pen.arc(...point(q),size,0,2*pi);pen.fillStyle=col;pen.fill()}
 for(const a of world.islands)dot(a,a.radius*.36,ink[a.tier]+'84')
 pen.strokeStyle='#ffe3a0';pen.lineWidth=3;pen.setLineDash([9,8]);pen.beginPath();pen.moveTo(...point(pos));pen.lineTo(...point(port));pen.stroke();pen.setLineDash([])
 for(const ref of list)if(ref){
 const a=world.islands[ref[0]]
 dot(a,a===port?21:14,a===port?'#ffcc5d':'#072329')
 dot(a,a===port?13:10,ink[a.tier])
 }
 dot(pos,12,'#082231');dot(pos,8,'#fff')
 pen.fillStyle='#c7ede8';pen.font='bold 24px sans-serif';pen.fillText('N ↑',24,39)
 pen.font='20px sans-serif';pen.fillText('●  You',24,615)
 pen.fillText('Direct distance',470,615)
 }
 canvas.onclick=e=>{
 const rect=canvas.getBoundingClientRect()
 let nearest=36
 ports().forEach((ref,k)=>{
 if(!ref)return
 const [x,z]=point(world.islands[ref[0]])
 const d=Math.hypot(x-(e.clientX-rect.left)*640/rect.width,z-(e.clientY-rect.top)*640/rect.height)
 if(d<nearest){nearest=d;selected=k}
 })
 paint()
 }
 const needed=projectPlan(world,snap.crew).missing
 selected=ports().findIndex((r,k)=>k&&r&&needed[k]>0)
 if(selected<0)selected=ports().findIndex((r,k)=>k&&r)
 if(selected<0)selected=0
 el.refreshVoyage=paint;paint()
 }
 function openPanel(which,pendingRig){
 dockView=null
 if(which)placement=null
 release();if(which)document.exitPointerLock?.();freeLook=false;dialog=which;let el=$('menu');el.refreshOutpost=null;el.refreshLift=null;el.refreshTrade=null;el.refreshBuild=null;el.refreshHauling=null;el.refreshLines=null;el.refreshFerries=null;el.hidden=!which;el.dataset.page=which
 if(!which){focusGame();return}
 el.refreshVoyage=null
 el.innerHTML='<b>RIDGEWORKS  /  '+which.toUpperCase()+'</b>'
 function btn(name,fn){let b=document.createElement('button');b.textContent=name;b.onclick=fn;el.append(b)}
 function line(text,type='p'){let p=document.createElement(type);p.textContent=text;el.append(p)}
 btn('Return · Esc',()=>openPanel(''))
 if(['tools','build'].includes(which)&&!snap)return line('Waiting for the server…')
 if(which==='voyages'){
 line('Ore voyages','h2')
 voyageChart(el);return
 }
 if(which==='deck'){
 line('Cargo deck','h2')
 btn('Ore voyages',()=>openPanel('voyages'))
 const panel=document.createElement('section');panel.id='manifest';el.append(panel)
 let last=''
 el.refreshDeck=()=>{
 const d=extra.deck
 if(!d){panel.textContent='Board a sailing raft or motorboat.';last='';return}
 const pilot=me[7]!==6,crew=snap.crew,tag=JSON.stringify([d,pilot,crew.owned])
 if(tag===last)return
 last=tag;panel.replaceChildren()
 const append=(parent,kind,txt)=>{
 const item=document.createElement(kind);item.textContent=txt;parent.append(item);return item
 }
 const action=(parent,label,fn,disabled=false,cls='')=>{
 const button=append(parent,'button',label);button.onclick=fn;button.disabled=disabled;button.className=cls
 }
 const transfer=(task,side)=>send('deck',{task,side,id:d.id,island:d.island,revision:d.revision})
 const n=d.kg/24,lean=d.roll?Math.abs(d.roll)+'° to '+(d.roll>0?'port':'starboard'):'Level'
 const capacity=d.capacity||[4,4]
 append(panel,'b',n+' / '+(capacity[0]+capacity[1])+' crates · '+d.kg+' kg · '+lean)
 const material=world.resources[d.tier]
 const at=d.home?'Home beach':d.port?material+' #'+d.island+' · '+d.stored+' available at wharf · '+(d.staffed?(d.supplier||'Rover')+' supplied':d.loose+' loose ore')+(d.reserve?' · '+d.reserve+' reserved':''):'Move within 10 m of a claimed ore island or home.'
 append(panel,'p',at)
 if(!d.anchored){
 if(pilot)action(panel,'Drop anchor',()=>send('action',{action:'anchor'}))
 else append(panel,'p','Wait for the pilot to drop anchor.')
 }
 const grid=append(panel,'section','');grid.className='bays'
 for(const [side,stack] of d.bays.entries()){
 const col=append(grid,'article','')
 append(col,'strong',(side?'Starboard':'Port')+' · '+stack.length*24+' kg')
 const slots=append(col,'div','')
 for(let i=0;i<capacity[side];i++){
 const kind=stack[i],slot=append(slots,'span',kind?world.resources[kind]:'—')
 if(kind)slot.style.borderBottom='3px solid #'+colors[kind].toString(16).padStart(6,'0')
 }
 const blocked=!d.anchored||stack.length>=capacity[side]
 if(d.port)action(col,'Load '+material,()=>transfer('load',side),blocked||!(d.stored+d.loose),'load')
 action(col,side?'Shift right →':'← Shift left',()=>transfer('shift',side),blocked||!d.bays[1-side].length)
 }
 if(d.home)action(panel,'Unload to stockpile',()=>transfer('unload'),!n||!d.anchored,'load')
 append(panel,'p',pilot?'Sail to a berth · steer to cancel':'Suggest a destination to your pilot')
 const sail=(target,label)=>action(panel,label,()=>{
 send('destination',{n:target})
 if(pilot)send('action',{action:'autopilot'})
 openPanel('')
 })
 if(!d.home)sail(crew.id,'Home')
 for(const i of crew.owned)if(!d.port||i!==d.island)sail(i,world.resources[world.islands[i].tier]+' #'+i)
 if(!crew.owned.length)append(panel,'p','Build on an ore island to claim it.')
 }
 el.refreshDeck();return
 }
 if(which==='blueprints'){
 line('Crew raft blueprints','h2')
 btn('Trade by sail',()=>openPanel('trade'))
 btn(me[7]===1?'Raft workshop':'Vehicles',()=>openPanel(me[7]===1?'rig':'vehicles'))
 const status=document.createElement('p'),plans=document.createElement('section')
 plans.id='raftPlans';el.append(status,plans)
 let last='',chosen=extra.boat?.rig,count=1
 const samples=new Map()
 el.refreshPlans=()=>{
 const c=snap.crew,q=c.raftOrder,list=c.raftPlans||[],leader=c.leader===id
 const site=c.sites.find(b=>b.tech===1),jobs=c.jobs[0]+c.jobs[2]+c.robots
 const stage=q?(c.autoBuild?'Tribe project first':c.raftStatus):c.raftStatus
 let summary=c.stock[0]+' wood · '+jobs+' helpers · '+c.raftBerths+' free berths'+(stage?' · '+stage:'')
 if(site&&q)summary+=' · '+Math.floor(site.progress*100)+'%'
 if(status.textContent!==summary)status.textContent=summary
 const key=[c.raftRevision,c.raftBerths,leader,!!site,chosen,count,...list].join()
 if(last===key)return
 last=key;plans.replaceChildren()
 function add(type,text,click){
 const node=document.createElement(type);node.textContent=text
 if(click)node.onclick=click
 plans.append(node);return node
 }
 if(pendingRig!==undefined){
 if(!list.includes(pendingRig))return add('p','Waiting for the crew to confirm this design…')
 chosen=pendingRig;pendingRig=undefined
 }
 if(!list.length)return add('p','Board a sailing raft, drop anchor and save its fitted parts in the raft workshop.')
 if(q)chosen=q.rig
 if(!list.includes(chosen))chosen=list.at(-1)
 const cost=raftWood(chosen),layout=floatLayout(chosen)
 if(!q&&list.length>1){
 const pick=add('select','');pick.setAttribute('aria-label','Raft design')
 for(const n of list)pick.add(new Option('Design '+(list.indexOf(n)+1)+' · '+raftWood(n)+' wood',n,false,n===chosen))
 pick.onchange=()=>{chosen=Number(pick.value);el.refreshPlans()}
 }
 add('h3','Design '+(list.indexOf(chosen)+1)+' · '+(8+layout.parts.length)+' crates · '+cost+' wood each')
 add('p',rigParts.filter(r=>chosen&r.bit).map(r=>r.label).join(' · ')||'Standard sailing rig')
 if(!samples.has(chosen))samples.set(chosen,[0,0])
 raftBench(plans,chosen,samples.get(chosen))
 add('p','Mint floats add one slot each. Shift test crates to level the deck. Copies launch empty.')
 if(leader)add('button','Trade this design',()=>openPanel('trade',chosen))
 const revision=c.raftRevision||0
 if(q){
 add('h3',(q.total-q.left)+' of '+q.total+' launched · '+q.left+' left')
 if(leader)add('button','Stop and reclaim unbuilt timber',()=>send('printRaft',{revision,n:0}))
 return
 }
 if(!leader)return add('p','The elected leader can order copies.')
 if(site||!c.raftBerths)return add('p',site?'Wait for the current raft to launch.':'All five raft berths are occupied.')
 count=Math.min(count,c.raftBerths)
 for(let n=1;n<=c.raftBerths;n++)add('button',n+'×',()=>{count=n;el.refreshPlans()}).disabled=n===count
 add('p','Workers gather missing timber and build one raft at a time.'+(jobs?'':' Recruit a helper or assign a robot to get started.'))
 add('button','Order '+count+' for '+cost*count+' wood',()=>send('printRaft',{revision,rig:chosen,n:count})).className='orderRaft'
 }
 el.refreshPlans();return
 }
 if(which==='rig'){
 line('Raft workshop','h2')
 btn('Save raft blueprint',()=>{
 const b=extra.boat
 if(!b||!extra.kit.anchor)return toast('Drop anchor before saving')
 send('saveRaft',{id:b.id,n:b.rig});openPanel('blueprints',b.rig)
 })
 btn('Crew blueprints',()=>openPanel('blueprints'))
 const panel=document.createElement('section');panel.id='rigging';el.append(panel)
 let previous=''
 el.refreshRig=()=>{
 const b=extra.boat
 if(!b){panel.textContent='Checking rig…';return}
 if(b.id<1){panel.textContent='Board a sailing raft to fit parts. Cargo boats use their own rig.';return}
 const anchor=!!extra.kit.anchor,wood=snap.crew.stock[0]
 const bays=extra.deck?.bays||[[],[]],ballast=!!extra.kit.ballast
 const passenger=snap.crew.seats?.find(s=>s.pilot===id)?.navigator
 // Timber deliveries must not destroy the hovered or focused controls.
 const key=[b.id,b.rig,b.kg,wood>=2,wood>=3,anchor,ballast,passenger,extra.deck?.revision].join()
 const stock=b.kg+' kg afloat · '+wood+' wood in stock'
 if(previous===key&&panel.firstElementChild){
 if(panel.firstElementChild.textContent!==stock)panel.firstElementChild.textContent=stock
 return
 }
 previous=key
 panel.innerHTML='<span>'+stock+'</span>'
 if(!anchor){
 const drop=document.createElement('button');drop.textContent='Drop anchor to fit parts'
 drop.onclick=()=>send('action',{action:'anchor'});panel.append(document.createElement('br'),drop)
 }
 const heading=document.createElement('h3');heading.textContent='Float layout · bow ↑'
 const help=document.createElement('p');help.textContent='Each float adds one crate slot and 12 kg. Fit opposite corners to keep the deck level.'
 const grid=document.createElement('div');grid.className='floats'
 const readout=document.createElement('output')
 const note=document.createElement('p');note.className='rigNote'
 panel.append(heading,help,grid,readout,note)
 function preview(rig){
 const raft={type:1,rig,bays,passenger}
 const trim=rig&120?raftTrim(raft,ballast):{rise:-sinkage(raft,ballast),roll:cargoRoll(raft,ballast),pitch:0}
 const deg=a=>Math.round(Math.abs(a)*180/pi)
 const lean=deg(trim.roll)?deg(trim.roll)+'° '+(trim.roll>0?'port':'starboard'):'level'
 const pitch=deg(trim.pitch)?' · bow '+(trim.pitch>0?'up ':'down ')+deg(trim.pitch)+'°':''
 const width=2.72+(rig&40?.68:0)+(rig&80?.68:0)
 readout.textContent=(rig!==b.rig?'Preview':'Calm water')+' · '+(8+floatLayout(rig).parts.length)+' crates · '+width.toFixed(2)+' m wide · '+Math.round(100*(.34+trim.rise))+' cm above water · '+lean+pitch
 }
 preview(b.rig)
 for(const f of floats){
 const button=document.createElement('button'),fitted=!!(b.rig&f.bit)
 const loaded=fitted&&bays[f.side].length>4
 button.textContent=f.label+' · '+(loaded?'Loaded':fitted?'+2 wood':'−2 wood')
 button.setAttribute('aria-pressed',String(fitted))
 button.setAttribute('aria-label',(fitted?'Remove ':'Fit ')+f.label+' float')
 button.disabled=!anchor||loaded||!fitted&&wood<f.wood
 button.onpointermove=button.onfocus=()=>{if(!button.disabled)preview(b.rig^f.bit)}
 button.onmouseleave=button.onblur=()=>preview(b.rig)
 button.onclick=()=>send('refit',{id:b.id,n:f.bit,before:b.rig})
 grid.append(button)
 if(loaded)note.textContent='Shift or unload the outer crates before removing floats.'
 }
 for(const part of rigParts){
 const on=!!(b.rig&part.bit),row=document.createElement('article')
 row.classList.toggle('active',on)
 row.innerHTML='<strong>'+part.label+'</strong> <span> · '+part.kg+' kg</span><p>'+part.help+'</p>'
 const toggle=document.createElement('button')
 toggle.textContent=(on?'Salvage · +':'Fit · −')+part.wood+' wood'
 toggle.disabled=!anchor||!on&&wood<part.wood
 toggle.onclick=()=>send('refit',{id:b.id,n:part.bit,before:b.rig})
 row.append(toggle);panel.append(row)
 }
 }
 el.refreshRig();return
 }
 if(which==='lines'){lineEditor(el);return}
 if(which==='trade'){tradePanel(el,pendingRig);return}
 if(which==='tools'){toolMenu(btn,line,el);return}
 function ferryPanel(){
 const panel=document.createElement('section');el.append(panel)
 let last=''
 el.refreshFerries=()=>{
 const c=snap.crew,trucks=snap.parked.filter(b=>b.type===6&&b.crew===c.id&&b.transfer==null)
 const active=c.routes.filter(w=>w.ferry)
 const key=JSON.stringify([c.routes,c.wharves,trucks.map(b=>[b.id,b.island,b.hauling,loadSize(b)])])
 if(last===key)return
 last=key;panel.replaceChildren()
 const add=(text,fn)=>{
 const item=document.createElement(fn?'button':'p');item.textContent=text
 if(fn)item.onclick=fn
 panel.append(item)}
 if(!trucks.length&&!active.length)return
 add('Rover ferry · Park empty within 9 m of camp. Pause hauling first. A controller starts automatically at the outpost.')
 if(!c.routes.length)add('Open a sailing route from Build → Cargo routes.')
 for(const r of c.routes){
 const f=r.ferry,label=world.resources[world.islands[r.target].tier]+' #'+r.target
 if(f){
 const state=f.blocked?'Clear the landing and resume':r.off?'Paused':f.aboard?'At sea':'Waiting for pickup'
 add('Rover '+f.id+' · '+label+' · '+state+' → '+(f.to===c.id?'Home':label))
 if(!f.returning)add(f.aboard?'Recall rover '+f.id:'Cancel booking '+f.id,()=>{send('ferry',{id:f.id,n:r.target,cancel:true});openPanel('')})
 }else for(const b of trucks){
 if(b.hauling||loadSize(b)||b.island!==c.id&&b.island!==r.target)continue
 add('Ship rover '+b.id+' → '+(b.island===c.id?label:'Home'),()=>{send('ferry',{id:b.id,n:r.target});openPanel('')})
 }}
 }}
 if(which==='vehicles'&&me){
 line('Board a vehicle','h2')
 btn('Crew blueprints',()=>openPanel('blueprints'))
 line('Choose a seat to walk there. Move to cancel.')
 const range=b=>Math.hypot(me[3]-b.x,me[5]-b.z)
 el.roster=vehicleListKey()
 for(const seat of flightMates()){
 const pilot=snap.people.find(q=>q[0]===seat.pilot)
 const name=snap.members.find(q=>q[0]===seat.pilot)?.[1]||'pilot'
 btn('Fly with '+name+(pilot?' · '+Math.ceil(range({x:pilot[3],z:pilot[5]}))+' m':''),()=>{
 send('ride',{n:seat.pilot,walk:true});openPanel('')
 })
 }
 for(const b of vehicleRoster().sort((a,b)=>range(a)-range(b)))
 btn((b.id<0?'Cargo raft · '+b.load+' ore':hullName(b.type))+' · '+Math.ceil(range(b))+' m',()=>walkTo(b))
 const planes=snap.parked.filter(b=>b.type===4&&b.crew===me[2]&&(b.drone||b.cost))
 if(planes.length){
 line('Aircraft recovery','h2')
 const dispatch=document.createElement('section');dispatch.id='recovery';el.append(dispatch)
 const detail=document.createElement('p');dispatch.append(detail)
 const jobs=planes.map(b=>{
 const button=document.createElement('button');dispatch.append(button)
 button.onclick=()=>{
 const q=snap.parked.find(q=>q.crew===me[2]&&q.id===b.id)
 if(q?.drone){openPanel('');dockView='lift'+b.id}
 else send('recover',{id:b.id})
 }
 return {id:b.id,button}
 })
 el.refreshLift=()=>{
 const c=snap.crew,mission=snap.parked.find(b=>b.crew===c.id&&b.drone)
 detail.textContent=mission?'Drone · '+mission.drone.phase+' · '+mission.drone.remaining+' m · '+(mission.drone.phase==='Holding'?'Clear space on the home beach':'Cyan dot on T chart'):
 c.leader!==id?'Ask the elected leader to dispatch a drone.':'One robot carries the plane home. Available · '+c.robots+' robots · '+c.mill.power+' battery power'
 for(const job of jobs){
 const q=snap.parked.find(q=>q.crew===c.id&&q.id===job.id)
 job.button.disabled=!q?.drone&&(!!mission||!q?.cost||!c.robots||c.mill.power<q.cost||c.leader!==id)
 job.button.textContent=q?.drone?'Watch recovery #'+job.id:q?.cost?'Recover #'+job.id+' · '+q.cost+' power':'Plane returned'
 }
 }
 el.refreshLift()
 }
 const trucks=snap.parked.filter(b=>b.type===6&&b.crew===me[2]&&b.transfer==null)
 if(trucks.length){
 line('Automatic hauling','h2')
 const costs=document.createElement('p');el.append(costs)
 el.refreshHauling=()=>{
 costs.textContent='Board to take over. Each controller needs one CPU and one circuit board. Available · '+snap.crew.parts.CPU+' CPUs · '+snap.crew.mill.boards+' boards'
 for(const b of trucks)$('haul'+b.id)?.update?.(snap.parked.find(q=>q.type===6&&q.id===b.id&&q.crew===b.crew))
 }
 for(const b of trucks){
 const label=document.createElement('p');label.id='haul'+b.id;el.append(label)
 function describe(q){return 'Rover '+q.id+' · '+(q.job||'Parked')+' · '+loadSize(q)+'/'+q.design.capacity+' · '+(q.delivered||0)+' delivered'}
 const control=document.createElement('button');el.append(control)
 const toggle=document.createElement('button')
 if(b.design.switchable)el.append(toggle)
 label.update=q=>{
 toggle.disabled=!q||q.transfer!=null
 toggle.textContent='Rover '+b.id+' · Switch '+(q?.switchOn?'ON':'OFF')
 toggle.onclick=q?()=>send('switch',{id:q.id}):null
 label.textContent=q?describe(q)+(q.design.circuit&&q.hauling?' · '+(q.powered??0)+' powered':''):'Rover '+b.id+' · In use'
 control.disabled=!q
 control.textContent=(!q?'Driver aboard':q.hauling?'Pause hauling':q.controller?'Resume hauling':'Install controller and haul')+' · Rover '+b.id
 control.onclick=q?()=>{send('haul',{id:q.id,enabled:!q.hauling});openPanel('')}:null
 }
 }
 el.refreshHauling()
 }
 ferryPanel();el.refreshFerries()
 line('Trail rover','h2')
 if(snap.crew.known.includes(3)){
 let plan=trailPlan()
 try{const saved=localStorage.getItem('ridge-workshop-'+(Number(localStorage.getItem('rw-system'))||731)+'_trail')
 if(saved)plan=JSON.parse(saved)}catch{}
 function designButton(data,name,explain=false){
 const feedback={},spec=roverSpec(data,feedback)
 if(!spec){if(explain)line(feedback.reason);return false}
 line(name+' · '+spec.contacts.length+' wheels · '+spec.mass+' kg · '+spec.capacity+' cargo')
 btn('Build '+name+' · '+spec.wood+' wood + '+spec.iron+' iron',()=>{send('rover',{plan:spec.cells});openPanel('')})
 return true}
 line('Build on your island. E loads timber and ore. Slow down by camp to unload.')
 if(!designButton(plan,'Trail rover',true))designButton(trailPlan(),'standard rover')
 let slots=[]
 try{slots=JSON.parse(localStorage.getItem('rw-plans'))||[]}catch{}
 for(let i=0;i<3;i++)if(slots[i])designButton(slots[i],'blueprint '+(i+1))
 designButton(combinePlan(),'Combine · Q cutters · J cargo bed')
 designButton(tipperPlan(),'Tipper · Q raises cargo bed')
 designButton(twinPlan(),'Twinfin · Q spins both cutters')
 designButton(reaperPlan(),'Reaper · Q harvests on contact')
 designButton(switchPlan(),'Switchback · Q toggles motors')
 line('M opens designs in the lab. K saves a blueprint slot.')
 btn('Edit in suspension lab',()=>goScenario('trail'))
 }else line('Research Workshop to build a rover.')
 btn('Craft a vehicle',()=>openPanel('craft'));return}
 if(which==='craft'){
 line('Craft','h2')
 if(!world||!snap)return line('Waiting for your tribe…')
 let c=snap.crew
 const board=document.createElement('section');board.id='project';el.append(board);projectBoard(board)
 laborControls(btn,line,'craft')
 line(world.resources.map((n,i)=>n+' '+c.stock[i]).join(' · '))
 btn('Forge steel · 1 iron + 1 coal',()=>send('refine',{n:6}))
 btn('Make chips by hand',()=>{tab='Chip factory';openPanel('tools')})
 for(let [i,n] of ['Axe','Fishing net','Spear'].entries())if(!c.tools.includes(i))btn(n+' · 2 wood',()=>{send('tool',{n:i});openPanel('')})
 for(let [i,n] of world.tech.entries()){
 if(!i)continue
 if(c.known.includes(i)){
 if(![1,2,4,5].includes(i))continue
 const free=snap.parked.filter(b=>b.crew===c.id&&b.type===i&&!b.reserved)
 if(free.length)btn('Find '+n+' · '+free.length+' parked',()=>{walkTo(free[0])})
 }
 const missing=world.prereq[i-1].filter(t=>!c.known.includes(t));if(missing.length){line(n+' needs '+missing.map(t=>world.tech[t]).join(' and '));continue}
 line(world.recipes[i-1].map((v,j)=>v+' '+world.resources[j]).join(' · ')+(steelCost[i]?' · '+steelCost[i]+' steel':''))
 if(c.sites.some(b=>b.tech===i))line('Crew crafting '+n)
 else btn((delegate?'Assign ':'Build ')+n,()=>{send('research',{n:i,delegate});openPanel('')})}
 btn('Construction',()=>openPanel('build'));return}
 if(which==='build'){
 if(me[7])return line('Step out to build on land.')
 line('Coastal structures','h2')
 const stockReport=document.createElement('p');el.append(stockReport)
 const grid=document.createElement('div');grid.className='plans';el.append(grid)
 for(const [n,[name,cost,detail,path]] of plans.entries()){
 const card=document.createElement('button')
 card.innerHTML='<svg viewBox="0 0 40 40"><path d="'+path+'"/></svg><strong>'+name+'</strong><small>'+detail+'</small><b>'+cost+' wood</b>'
 card.onclick=()=>{placement={n,name,turn:0};openPanel('')}
 grid.append(card)}
 const assign=document.createElement('button');el.append(assign)
 const staffed=()=>snap.crew.jobs[0]||snap.crew.jobs[2]||snap.crew.robots
 assign.onclick=()=>{
 if(!staffed()){send('helper');openPanel('');return}
 delegate=!delegate;el.refreshBuild()
 }
 el.refreshBuild=()=>{
 const c=snap.crew,wood=c.stock[0]
 stockReport.textContent=wood+' wood in storage   ·   '+c.sites.length+' jobs queued'
 for(const [i,plan] of plans.entries())grid.children[i].disabled=wood<plan[1]
 if(!staffed())delegate=false
 assign.textContent=!staffed()?'Wake a helper · bring food':delegate?'Crew building · switch to hand':'Hand building · assign to crew'
 }
 el.refreshBuild()
 btn('Vehicles & research',()=>openPanel('craft'))
 btn('Cargo routes',()=>openPanel('routes'))
 btn('Plan an outpost',()=>openPanel('outpost'))
 line('Production','h2')
 btn('Factory controls',()=>openPanel('lines'))
 btn('Rock to CPU',()=>{tab='Chip factory';openPanel('tools')})
 btn('Lift or place a machine · U',()=>{send('lift');openPanel('')})
 btn('Machines and marine generators',()=>{tab='Marine power';openPanel('tools')})
 return}
 if(which==='outpost'){
 line('Plan an outpost','h2')
 btn('Cargo routes',()=>openPanel('routes'))
 const add=tag=>el.appendChild(document.createElement(tag))
 const ports=add('select')
 ports.setAttribute('aria-label','Ore island')
 const map=add('canvas');map.width=map.height=300
 map.style.cssText='display:block;width:min(100%,240px);margin:12px auto;border-radius:20px;background:#12485b'
 const g=map.getContext('2d')
 let confirmCancel=false,mask=7,turn=0,target=snap.crew.owned.find(n=>!snap.crew.built.some(b=>b.source===n&&b.k===17)),key=''
 const controls=add('div')
 const names=outpostParts.map(([name])=>world.actions.find(v=>v.id===name))
 names.forEach((v,i)=>{
 const label=controls.appendChild(document.createElement('label'))
 label.style.cssText='display:block;padding:5px;cursor:pointer'
 const box=label.appendChild(document.createElement('input'))
 box.type='checkbox';box.checked=!!(mask&(1<<i))
 box.onchange=()=>{mask^=1<<i;refresh()}
 label.append(' '+(i+1)+'  '+v.title);label.title=v.tip
 })
 const rotate=controls.appendChild(document.createElement('button'))
 rotate.textContent='Rotate 30°';rotate.onclick=()=>{turn=(turn+1)%12;refresh()}
 const status=add('p'),details=add('p')
 let submit=add('button'),binding=''
 ports.onchange=()=>{confirmCancel=false;target=Number(ports.value);refresh()}
 function refresh(){
 const c=snap.crew,owned=c.owned
 if(key!==owned.join(',')||!ports.options.length){
 key=owned.join(',');ports.replaceChildren()
 for(const n of owned)ports.add(new Option(world.resources[world.islands[n].tier]+' · Island #'+n,n))
 }
 if(!owned.includes(target))target=owned[0]
 ports.value=String(target)
 const a=world.islands[target]
 map.style.display=a?'block':'none'
 ports.hidden=controls.hidden=submit.hidden=!a
 if(!a){status.textContent='Build on an ore island to claim it. Your crew can then sail there to expand it.';details.textContent='';return}
 const {sites,cost,generation,demand}=outpostPlan(a,mask,turn,world.actions)
 const pending=c.sites.filter(b=>b.outpost&&b.source===target),busy=pending.length>0
 controls.hidden=busy
 const existing=[...c.built,...c.sites].filter(b=>!pending.includes(b))
 const scale=125/(a.radius+9)
 g.clearRect(0,0,300,300)
 function dot(b,r,color,text){
 const x=150+(b.x-a.x)*scale,y=150+(b.z-a.z)*scale
 g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
 if(text){g.fillStyle='#092f3b';g.font='bold 15px sans-serif';g.textAlign='center';g.fillText(text,x,y+5)}
 }
 dot(a,a.radius*scale+6,'#eed093');dot(a,a.radius*scale,'#549982')
 for(const b of existing)dot(b,6,'#163546')
 let blocked=false
 for(const b of busy?pending:sites){
 const clash=existing.some(o=>Math.hypot(b.x-o.x,b.z-o.z)<(b.k>=23?3:2.1))
 blocked||=clash
 dot(b,12,clash?'#ff9183':'#fcf2be',1+outpostParts.findIndex(([,k])=>k===b.k))
 }
 const workers=c.robots+c.jobs[0]+c.jobs[2]
 const issue=!mask?'Select machines':blocked?'Occupied · rotate the layout':!c.known.includes(1)?'Research sailing':!workers?'Recruit a helper':cost.some((v,i)=>v>c.stock[i])?'Gather more materials':c.built.length+c.sites.length+sites.length>100?'Settlement full':''
 status.textContent=busy?pending.map(b=>names[outpostParts.findIndex(([,k])=>k===b.k)].title+' '+Math.floor(100*b.progress)+'%').join(' · '):cost.map((v,i)=>['Wood','Iron','Copper'][i]+' '+v+' of '+c.stock[i]).join(' · ')
 details.textContent=busy?(c.gov.strike>snap.t?'On strike. ':!workers?'Assign builders. ':!c.food&&!c.robots?'Bring food. ':'')+'Cancel to recover materials for unfinished machines.':('Grid +'+generation+' · peak draw '+demand+' per turn. Dark dots mark existing work. '+((mask&8)&&!c.robots?'The dock needs a robot. ':'')+'Open a cargo route to collect ore.')
 const admin=c.leader===id||c.gov.deputy===id
 const next=[target,c.outpostRevision||0,busy].join('/')
 if(binding!==next){
 binding=next;confirmCancel=false
 const old=submit;submit=add('button');old.remove()
 }
 submit.disabled=!admin||(!busy&&!!issue)
 if(!busy)confirmCancel=false
 submit.textContent=!admin?'Leader or deputy required':busy?(confirmCancel?'Confirm cancellation':'Cancel remaining work'):issue||'Send construction crew'
 submit.onclick=()=>{
 if(busy&&!confirmCancel){confirmCancel=true;refresh();return}
 confirmCancel=false
 send('outpost',{n:target,mask,turn,cancel:busy,revision:c.outpostRevision||0})
 }
 }
 el.refreshOutpost=refresh;refresh();return}
 if(which==='routes'){
 btn('Plan an outpost',()=>openPanel('outpost'))
 btn('Trade by sail',()=>openPanel('trade'))
 let c=snap.crew
 if(c.known.includes(1)){
 line('Sailing routes','h2')
 line('Claim an ore island by building there. A cargo boat costs six wood. Smaller loads sail faster. Full boats carry more per crossing.')
 if(me?.[7]===1)btn(extra.kit.sail?'Lower sail':'Raise sail',()=>{send('action',{action:'sail'});openPanel('')})
 const mines=document.createElement('section')
 mines.id='outpostMines';el.append(mines)
 const safety=document.createElement('button')
 safety.onclick=()=>send('action',{action:'sanctuary'})
 el.append(safety)
 let lastMines=''
 function refreshMines(crew){
 const reports=mineReports(crew,world.islands)
 const peace=Math.max(0,Math.ceil((crew.gov.peace||0)-snap.t))
 const alarm=reports.some(q=>q.owned&&q.waiting.includes('monster nearby'))
 safety.style.display=reports.length&&(alarm||peace)?'':'none'
 safety.disabled=!!peace||crew.leader!==id||crew.food<5
 safety.textContent=peace?'Sanctuary · '+peace+' s left':crew.leader!==id?'Ask the leader for sanctuary':'Sanctuary · 5 meals for 45 s ('+crew.food+' stored)'
 const key=JSON.stringify(reports)
 if(lastMines===key)return
 lastMines=key;mines.replaceChildren()
 for(const q of reports){
 const card=document.createElement('section');card.className='voyage'
 const heading=document.createElement('strong'),amount=document.createElement('small')
 const gauge=document.createElement('progress');gauge.max=mineLimit;gauge.value=q.total
 heading.textContent=world.resources[q.tier]+' mine #'+q.id+' · '+q.total+' ashore'
 gauge.setAttribute('aria-label','Wharf stock at island '+q.id)
 amount.textContent=q.mined+' mined last turn · '+q.available+' for pickup · '+q.machines+' machines'
 const action=document.createElement('small')
 if(!q.owned)action.textContent='Claim lost · extraction stopped'
 else{
 const notes=q.waiting.slice()
 if(notes.includes('monster nearby'))notes.push('Draw it 14 m away, build a powered tower or declare sanctuary')
 if(q.total>=mineLimit)notes.push('At '+mineLimit+' crates, extraction waits for pickup')
 if(!q.route)notes.push('Collect by hand with U or send a sailboat below')
 action.textContent=notes.join(' · ')||'Supplying the cargo route'
 }
 const mark=document.createElement('button');mark.textContent='Mark #'+q.id
 mark.onclick=()=>{send('destination',{n:q.id});openPanel('')}
 card.append(heading,gauge,amount,action,mark);mines.append(card)
 }
 }
 const offers=document.createElement('div');el.append(offers)
 let offered
 function charters(crew){
 const targets=crew.owned.filter(n=>!crew.routes.some(r=>r.target===n))
 const key=targets.join(',')
 if(key===offered)return
 offered=key;offers.replaceChildren()
 for(const n of targets){
 const b=document.createElement('button')
 b.textContent='Send sailboat · '+world.resources[world.islands[n].tier]+' #'+n
 b.onclick=()=>{send('charter',{n});openPanel('')}
 offers.append(b)
 }
 }
 const designs=[{name:'Standard crane',plan:cranePlan()}]
 try{
 const slots=JSON.parse(localStorage.getItem('rw-plans'))||[]
 for(let i=0;i<3;i++)if(craneSpec(slots[i]))designs.push({name:'Blueprint '+(i+1),plan:slots[i]})
 }catch{}
 if(c.known.includes(3))line('Wind cranes lift ore onto reinforced boats. Save the Crane in a workshop slot to use its hinge settings here.')
 const sailing=document.createElement('div');el.append(sailing)
 ferryPanel()
 const refresh=el.refreshFerries
 const cards=[]
 let prior=''
 el.refreshFerries=()=>{
 refresh()
 refreshMines(snap.crew)
 charters(snap.crew)
 const key=JSON.stringify([snap.crew.routes,snap.crew.wharves,snap.crew.known.includes(3),snap.crew.stock,snap.crew.leader])
 if(prior===key)return
 prior=key
 while(cards.length>snap.crew.routes.length)cards.pop().box.remove()
 for(const [i,r] of snap.crew.routes.entries()){
 let card=cards[i]
 if(!card){
 const box=document.createElement('section')
 box.className='voyage'
 box.innerHTML='<strong></strong><progress max="8" aria-label="Ore aboard"></progress><small></small><div>Trip limit</div>'
 const [title,bar,detail,controls]=box.children
 const button=(label,click)=>{
 const b=document.createElement('button');b.textContent=label;b.onclick=click;controls.append(b);return b}
 const choices=[1,4,8,16].map(size=>button(size,()=>send('batch',{n:i,size})))
 button('Map',()=>{send('destination',{n:snap.crew.routes[i].target});openPanel('')})
 const pause=button('Pause',()=>send('route',{n:i}))
 const rig=document.createElement('div');rig.style.marginTop='9px';box.append(rig)
 for(const d of designs){
 const b=document.createElement('button'),spec=craneSpec(d.plan)
 b.textContent=d.name+' · '+spec.capacity+' per lift · 6 wood + 2 steel'
 b.onclick=()=>send('crane',{n:i,plan:d.plan})
 rig.append(b)
 }
 const watch=button('Watch',()=>{
 const id=snap.crew.id+':'+(-1-snap.crew.routes[i].target)
 if(!snap.cranes?.some(q=>q.id===id))return toast('Sail closer to watch this crane')
 openPanel('');dockView=id
 })
 const form=document.createElement('form')
 form.innerHTML='<output></output><label>Home target<input type="number" min="0" max="9999" required></label><label>Keep ashore<input type="number" min="0" max="9999" required></label><button>Set limits</button>'
 box.append(form)
 const [target,reserve]=form.querySelectorAll('input'),save=form.querySelector('button')
 const changed=()=>{
 const now=snap.crew.routes[i]
 save.disabled=snap.crew.leader!==id||!form.checkValidity()||target.valueAsNumber===(now.targetStock||0)&&reserve.valueAsNumber===(now.reserve||0)
 }
 form.oninput=changed
 form.onsubmit=e=>{
 e.preventDefault()
 if(save.disabled)return
 const order={n:i,revision:card.rev,target:target.valueAsNumber,reserve:reserve.valueAsNumber}
 card.submitted.push(order)
 send('restock',order)
 }
 card=cards[i]={box,title,bar,detail,choices,pause,rig,watch,form,target,reserve,changed,submitted:[],status:form.querySelector('output')}
 sailing.append(box)}
 const label=world.resources[world.islands[r.target].tier]+' #'+r.target
 card.box.dataset.target=r.target
 card.title.textContent=label+' · '+r.state
 card.form.hidden=!snap.crew.known.includes(3)
 if(card.rev!==(r.revision||0)){
 const own=card.submitted.some(s=>s.revision+1===r.revision&&s.target===r.targetStock&&s.reserve===r.reserve)
 card.submitted=[]
 card.rev=r.revision||0
 // An acknowledgement may arrive after the leader has started a new draft.
 if(!own){card.target.value=r.targetStock||0;card.reserve.value=r.reserve||0}
 }
 const home=snap.crew.stock[world.islands[r.target].tier]
 card.status.textContent=home+' at home · '+(r.targetStock?'Target '+r.targetStock:'0 = unlimited')+' · '+(r.reserve||0)+' reserved'+(snap.crew.leader===id?'':' · Leader edits')
 card.target.disabled=card.reserve.disabled=snap.crew.leader!==id
 card.changed()
 card.bar.max=r.crane?16:8
 card.bar.value=r.load
 card.choices[3].hidden=!r.crane
 card.watch.hidden=!r.crane
 card.rig.hidden=!!r.crane||!snap.crew.known.includes(3)
 card.detail.textContent=(snap.crew.wharves?.[r.target]||0)+' ashore · '+(r.crane?r.crane.hook+' on hook · ':'')+r.load+' aboard · '+r.kg+' kg · '+r.deliveries+(r.deliveries===1?' trip':' trips')+(r.lastRun?' · '+(60*r.lastRun.units/r.lastRun.seconds).toFixed(1)+'/min last trip':'')
 if(r.crane)card.detail.textContent+=' · Wind crane '+r.crane.swing+'° / '+r.crane.lift+'° · '+r.crane.capacity+' per lift · '+r.crane.cycles+' lifts'
 for(const b of card.choices)b.setAttribute('aria-pressed',Number(b.textContent)===r.batch)
 card.pause.textContent=r.off?'Resume':'Pause'
 card.pause.disabled=r.state==='Manual helm'
 }
 }
 el.refreshFerries()}
 if(c.known.includes(5)){
 line('Planetary freight','h2')
 if(!c.operations?.length)line('Fly to a planet and step outside. U installs a drill near a vein. Pilot your ship and open K to send a hauler.')
 {
 const report=document.createElement('div');report.id='freightReport';el.append(report)
 showFreight(c,report)}
 }
 btn('Fish · Q',()=>{send('fish');openPanel('')});btn('Forage for food',()=>{send('forage');openPanel('')});return}
 if(which==='scenarios'){
 btn(hints?'Hide hints':'Show hints',()=>{hints=!hints;openPanel('')});line('Choose a scenario','h2')
 for(let a of scenarios){btn(a.name,()=>goScenario(a.id));line(a.desc)}
 return}
 if(!snap)return
 let c=snap.crew,l=c.leader===id
 line(c.name,'h2')
 const rosterTitle=el.lastElementChild
 let input=document.createElement('input');input.value=me[1];input.maxLength=18;el.append(input)
 btn('Set name',()=>{send('name',{name:input.value});openPanel('')})
 if(!world.personal){
 btn('Invite to '+c.name,async()=>{
 const link=new URL('/',location.origin)
 link.searchParams.set('crew',c.id)
 const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
 try{
 await navigator.clipboard.writeText(link.href)
 toast(local?'Copied · this device only':'Crew link copied')
 }catch{
 let box=$('crewLink')
 if(!box){box=document.createElement('input');box.id='crewLink';box.readOnly=true;box.setAttribute('aria-label','Crew link');input.before(box)}
 box.value=link.href;box.focus();box.select()
 }
 })
 line(['localhost','127.0.0.1','[::1]'].includes(location.hostname)?'This link works on this device only.':'Share with friends who can reach this server.')
 }
 if(!world.personal)line(world.saved?'Progress saves in this browser for up to 30 days. Use a separate browser profile for each student.':'Guest session · only shared progress will be saved.')
 line('Vote for a leader. A majority changes leadership immediately. Low trust can trigger a revolt.')
 let roster=document.createElement('div');roster.id='roster';el.append(roster)
 el.refreshRoster=()=>{
 const c=snap.crew
 rosterTitle.textContent=c.name+' · '+snap.members.length+(snap.members.length===1?' member':' members')
 roster.replaceChildren()
 for(let [n,name,work] of snap.members){
 let b=document.createElement('button');b.textContent=(n===c.leader?'★ ':'')+name+' · '+work+' work · '+Object.values(c.votes).filter(x=>x===n).length+' votes';b.onclick=()=>{send('vote',{n});openPanel('')};roster.append(b)}
 }
 el.refreshRoster()
 btn('Trade by sail',()=>openPanel('trade'))
 el.refreshShipOrders=shipOrders(el,id,m=>send(m.op,m),null,true)
 el.refreshShipOrders(c.schedule)
 el.refreshFreight=freightBoard(el,id,m=>send('freight',m))
 el.refreshFreight(c.freight)
 line('Labor · '+c.trust+'% trust','h2')
 let roles=['Miners','Farmers','Builders','Guards']
 line(roles.map((n,i)=>n+' '+c.jobs[i]).join(' · ')+' · Robots '+c.robots)
 line('Miners, builders and robots gather timber and construct queued projects. Farmers supply meals. Guards reduce damage.')
 if(l||c.gov.deputy===id){
 function action(label,op,n,from){btn(label,()=>{send(op,{n,from});setTimeout(()=>{if(dialog==='tribe')openPanel('tribe')},220)})}
 action('Hire · 4 meals','hire');if(l)action('Robot · 3 iron + 2 copper','bot')
 for(let i=0;i<4;i++)if(c.jobs[i])action(roles[i]+' → '+roles[(i+1)%4],'job',(i+1)%4,i)
 if(l)line('Tribal policy')
 if(l)for(let [i,name] of ['Balanced','Farm subsidy','Extraction'].entries())action((c.policy===i?'✓ ':'')+name,'policy',i)
 }
 line('Island council','h2')
 for(let [i,[name,score,leader,tech,trust]] of snap.ranking.entries()){
 line(name+' · '+world.tech[tech]+' · '+score+' influence · '+trust+'% trust')
 if(i!==c.id){btn('Join',()=>{send('join',{n:i});openPanel('')})
 if(l){let allied=c.treaties.includes(i)
 btn(allied?'End treaty':c.offers.includes(i)?'Accept treaty':'Offer treaty',()=>{send('treaty',{n:i,establish:!allied});openPanel('')})
 if(allied)btn('Trade with '+name,()=>{openPanel('trade');$('ally').value=i;el.refreshTrade()})}}
 }
 }
 $('council').onclick=()=>openPanel('tribe');$('sc').onclick=()=>openPanel('scenarios')
 $('wide').onclick=fullScreen
 let oldFirst=true,oldZoom=16,placement=null
 function switchCam(){first=!first;pitch=first?seatPitch(me?.[7]):me?.[7]===3?-.27:-.88;$('cross').hidden=!first;focusGame()}
 $('view').onclick=switchCam
 function look(x,y){yaw+=x*.0055;pitch=clamp(pitch-y*.0055,-1.47,1.47)}
 canvas.onpointerdown=e=>{if(dockView){dockView=null;return}if(dialog)return;if(!awake){wake();return}
 focusGame();if(!document.pointerLockElement){canvas.setPointerCapture(e.pointerId)}
 dragging={x:e.clientX,y:e.clientY,b:e.button,assign:e.shiftKey}}
 canvas.onpointermove=e=>{
 if(document.pointerLockElement||dialog||!awake)return
 if(!dragging){if(freeLook&&prevPoint)look(e.clientX-prevPoint.x,e.clientY-prevPoint.y);prevPoint={x:e.clientX,y:e.clientY};return}
 let dx=e.clientX-dragging.x,dy=e.clientY-dragging.y
 if(!dragging.moved&&Math.hypot(dx,dy)<3)return
 dragging.moved=true;look(dx,dy);dragging.x=e.clientX;dragging.y=e.clientY}
 canvas.onpointerup=()=>{if(dragging&&!dragging.moved){if(placement){if(dragging.b===2)placement=null;else placePlan()}
 else if(dragging.b===2)send('shoot')
 else if(!me?.[7]&&clickVehicle(dragging.x,dragging.y)){}
 else if((me?.[7]&&me[7]!==5||!clickMine(dragging.x,dragging.y,dragging.assign))&&!document.pointerLockElement)grab()}dragging=null}
 canvas.onpointerleave=null;canvas.onpointercancel=release;canvas.ondblclick=null
 canvas.addEventListener('wheel',e=>{if(dialog)return;e.preventDefault();let factor=e.deltaMode===1?12:1
 if(e.ctrlKey||!first&&!e.deltaX)zoom=clamp(zoom*Math.exp(e.deltaY*.005*factor),5,64)
 else look(e.deltaX*factor,e.deltaY*factor)},{passive:false});canvas.onwheel=null
 onblur=()=>{release();freeLook=false;prevPoint=null};onfocus=focusGame
 onkeydown=e=>{
 let k=e.key.toLowerCase()
 if(dockView){dockView=null;if(k==='escape')return}
 if((e.target instanceof HTMLInputElement||dialog==='lines')&&k!=='escape')return
 if(!awake&&!dialog){if(e.target===$('rise')||e.target===$('beachCrew')||k==='tab')return;if(k==='enter'||k===' '||['w','a','s','d'].includes(k)){e.preventDefault();wake()}return}
 if(k==='escape'&&freeLook){freeLook=false;return}
 if(k==='tab'||k===' ')e.preventDefault()
 if(e.repeat)return
 if(placement){
 if(k==='escape'){placement=null;return}
 if(k==='r'){placement.turn=(placement.turn+1)%4;placement.valid=false;return}
 if(k==='enter'){placePlan();return}}
 if(k==='escape'||k==='tab'){openPanel(dialog?'':k==='tab'?'tribe':'scenarios');return}
 if(dialog)return
 if('wasd'.includes(k)||k==='f')locator=0
 if(k==='k'||k==='enter'){rideAction(k);return}
 if(k==='y'){buoyRun();return}
 if(k==='v')switchCam()
 if(k==='z'&&me?.[7]){yaw=me[13];pitch=first?seatPitch(me[7]):-.27;return}
 if(k==='x'){openPanel('tools');return}
 if(k==='b'){openPanel('build');return}
 if(k==='r'){openPanel('craft');return}
 if(k==='t'){
 if(!extra.kit.chart){freeLook=false;document.exitPointerLock?.();toast(me?.[7]===6?'Click an island to suggest it to the pilot':'Click an island on the chart · P to navigate')}
 send('action',{action:'chart'});return}
 if(k==='p'){send('action',{action:'autopilot'});return}
 if(k==='j'&&me?.[7]===5){send('switch',{aux:true});return}
 if(k==='j'){send('action',{action:'anchor'});return}
 if(k==='q'&&me?.[7]===5){send('switch');return}
 if(k==='q'&&me?.[7]!==3)send('fish')
 if(k==='l')grab();if(k==='i'){hints=!hints;toast(hints?'Hints on':'Hints off')}
 if(k==='h')send('home')
 if(k==='u'){if(me?.[7]&&extra.deck)openPanel('deck');else send('lift');return}
 if(k==='m')openPanel('scenarios')
 if(k==='g')fullScreen()
 if(k===' '&&me?.[7]===4){send('orbit');return}
 if(hot.includes(k)&&k!=='e'&&!(k===' '&&me?.[7]===3))send(ops[hot.indexOf(k)])
 keys.add(k)}
 onkeyup=e=>keys.delete(e.key.toLowerCase())
 function conn(){
 ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/mp?patch=4&flow=1')
 let receipt
 ws.binaryType='arraybuffer'
 ws.onmessage=e=>{
 let d=typeof e.data==='string'?JSON.parse(e.data):unpackMotion(expandFleet(e.data,inflateFleet),snap)
 if(d.id&&d.flowControl)receipt=snapshotReceipt(ws)
 if(typeof e.data!=='string')receipt?.()
 if(d.islands){nextControls=controlStream();world=d;id=d.id;historyBuffer=motionBuffer(d.motionHz||10);if(d.personal){wake(false);yaw=1.8;pitch=-.42;$('phase').textContent='PRIVATE · MIDGAME';} if(d.resumed&&d.awake){wake(false);yaw=d.yaw;toast('Welcome back · crew and equipment restored')}
 if(awake){
 if(!world.personal&&!d.resumed&&me)send('join',{n:me[2]})
 send('wake')
 }
 return}
 if(d.private){extra=d.private;if(dialog==='rig')$('menu').refreshRig?.();if(dialog==='deck')$('menu').refreshDeck?.();return}
 if(d.notice){
 if(dialog==='blueprints'&&d.raftRejected)openPanel('rig')
 if(dialog==='rig'){
 const note=$('rigging')?.querySelector('.rigNote')
 if(note)note.textContent=d.notice
 }
 return toast(d.notice)
 }
 if(d.launch){
 history.replaceState({ridgeCrew:me?.[2]},'',location.pathname+location.search+'#launch')
 location.reload();return
 }
 const priorTime=snap?.t,priorMembers=snap?.members,before=me?.[7],priorCrew=snap?.crew,priorParked=snap?.parked;snap=d;snapshotAt=performance.now();me=d.people.find(p=>p[0]===id);if(!me)return
 if(!awake&&!world.personal)beachMenu(d)
 if(before!==me[7])fleetButton.textContent=me[7]===1?'Raft workshop':'Vehicles'
 if(dialog==='deck'&&![1,2,6].includes(me[7]))openPanel('')
 if(dialog==='rig'&&me[7]!==1)openPanel('')
 if(dialog==='rig'&&priorCrew?.stock[0]!==snap.crew.stock[0])$('menu').refreshRig?.()
 if(dialog==='tribe'){
 if(priorCrew?.leader!==snap.crew.leader||priorCrew?.id!==snap.crew.id)openPanel('tribe')
 else if(priorMembers!==snap.members||JSON.stringify(priorCrew.votes)!==JSON.stringify(snap.crew.votes))$('menu').refreshRoster?.()
 }
 if(dialog==='tribe'&&priorCrew!==snap.crew)$('menu').refreshShipOrders?.(snap.crew.schedule)
 if(dialog==='tribe'&&priorCrew!==snap.crew)$('menu').refreshFreight?.(snap.crew.freight)
 if(dialog==='blueprints'&&priorCrew!==snap.crew)$('menu').refreshPlans?.()
 if(dialog==='trade'&&priorCrew!==snap.crew)$('menu').refreshTrade?.()
 if(dialog==='build'&&priorCrew!==snap.crew)$('menu').refreshBuild?.()
 if(dialog==='outpost'&&priorCrew!==snap.crew)$('menu').refreshOutpost?.()
 if(dialog==='routes'&&(priorCrew!==snap.crew||priorParked!==snap.parked||Math.floor(snap.t)!==Math.floor(priorTime)))$('menu').refreshFerries?.()
 if(dialog==='lines'&&priorCrew!==snap.crew)$('menu').refreshLines?.()
 if(before&&!me[7]){first=oldFirst;zoom=oldZoom;pitch=-.18;$('cross').hidden=!first}
 if(before&&before!==me[7]&&[3,6].includes(before)&&[3,6].includes(me[7])){
 keys.clear();yaw=lastBearing=me[13];pitch=first?seatPitch(me[7]):-.27;zoom=13
 }
 if(me[7]&&!before){$('toast').hidden=true;oldFirst=first;oldZoom=zoom;placement=null;yaw=me[13];lastBearing=yaw;pitch=seatPitch(me[7]);locator=0
 if(me[7]>=3){first=false;zoom=me[7]===5?7:me[7]===6&&!flightSeat()?6:me[7]===3||me[7]===6?13:19;pitch=-.29;
 if(me[7]===5&&d.rovers?.find(q=>q.driver===id)?.design.bed){yaw-=.85;zoom=8;pitch=-.33}
 $('cross').hidden=true}}
 historyBuffer.push(d,snapshotAt)
 // Orbit can reload in a guest tab without a persistent profile.
 if(awake&&!world.personal&&me[10]&&world.lastCrew!==me[2]){
 world.lastCrew=me[2]
 try{sessionStorage.setItem('crew',String(me[2]))}catch{}
 }
 if(d.local!==world.lastLocal)for(let [i,n,c,empty] of d.local){world.islands[i].empty=empty;world.islands[i].ore=n;world.islands[i].owner=c}
 world.lastLocal=d.local
 }
 ws.onclose=e=>{release();if(e.code===4001){document.exitPointerLock?.();openPanel('');snap=null;awake=false;document.body.classList.add('sleeping');$('wake').hidden=false
 $('wake').querySelector('span').textContent='THE ARCHIPELAGO'
 $('wake').querySelector('h2').textContent='Playing in another tab'
 $('crewStart').querySelector('label').hidden=$('beachCrew').hidden=$('crewHint').hidden=true
 $('rise').disabled=false;$('rise').textContent='Resume here';$('rise').onclick=()=>location.reload();return}$('goal').textContent='Reconnecting…';snap=null;setTimeout(conn,2000)}
 }
 const qualityStep=frameBudget()
 let qualityLevel=0,nativeRatio=1,restoreShadows=true
 function scaleScene(){
 const ratio=Math.min(nativeRatio,Math.max(.44,nativeRatio*[1,.8,.6][qualityLevel]))
 if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio)
 if(qualityLevel===2){
 if(canvas.dataset.detail!=='2')restoreShadows=renderer.shadowMap.enabled
 renderer.shadowMap.enabled=false
 }else if(canvas.dataset.detail==='2')renderer.shadowMap.enabled=restoreShadows
 canvas.dataset.detail=String(qualityLevel)
 }
 function bounds(){resize();nativeRatio=renderer.getPixelRatio();scaleScene();cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
 onresize=bounds;bounds();focusGame();conn()
 // A timed practice course offshore. These visual markers never block normal shipping.
 const rideButton=document.createElement('button')
 rideButton.id='ride'
 let pressedSeat
 rideButton.onpointerdown=()=>{pressedSeat=rideButton.seat}
 rideButton.onclick=e=>rideAction(null,e.detail?pressedSeat:rideButton.seat)
 rideButton.style.cssText='display:none;position:fixed;left:20px;bottom:112px;background:#ffcb6d;color:#182c30;padding:11px 15px;max-width:45vw;z-index:2'
 document.body.append(rideButton)
 const trialButton=document.createElement('button')
 trialButton.textContent='Y · Buoy run';trialButton.style.cssText='position:fixed;right:22px;bottom:112px;padding:9px 14px;background:#176057;font:18px C'
 trialButton.style.display='none';document.body.append(trialButton)
 let trial=null
 const gates=group(s)
 for(const side of [-1,1]){
 const float=group(gates,side*9,0,0)
 cyl(float,orange,0,.42,0,1.08,1.4,.6)
 cyl(float,white,0,.85,0,.83,.25)
 cyl(float,dark,0,2.4,0,.09,3.7)
 box(float,yellow,side,3.7,0,2,1.05,.09)}
 batch(gates);gates.visible=false
 function buoyRun(){
 if(trial){trial=null;gates.visible=false;return}
 if(!me||![1,2].includes(me[7]))return
 const a=world.islands[me[2]],r=a.radius+16
 const course=Array.from({length:10},(_,j)=>{
 const angle=j*pi*2/9
 return {x:a.x+r*X(angle),z:a.z-r*Z(angle),angle}})
 trial={course,index:0,mode:me[7],key:'ridge-buoys-'+me[2]+'-'+me[7]}
 if(first){switchCam();pitch=-.38;zoom=12}
 toast('Pass between the flags to start · circle clockwise')
 }
 trialButton.onclick=()=>{buoyRun();focusGame()}
 // On slow renderers a single ocean frame can monopolize the UI thread.
 // Keep snapshots, controls and HUD live while editing over a still view.
 let painted=false
 addEventListener('resize',()=>{painted=false})
 canvas.addEventListener('webglcontextrestored',()=>{painted=false})
 function drawFrame(now){
 requestAnimationFrame(drawFrame)
 if(!snap||!me||document.hidden)return
 const tier=qualityStep(now-last,last>0&&!dialog)
 if(tier!==qualityLevel){qualityLevel=tier;scaleScene()}
 let dt=Math.min(.1,(now-last)/1000);last=now
 if(!dialog){
 let dx=+keys.has('arrowright')-keys.has('arrowleft'),dy=+keys.has('arrowdown')-keys.has('arrowup')
 if(dx||dy)look(dx*dt*390,me[7]===3?0:dy*dt*275)}
 if(now>nextInput){
 nextInput=Math.max(nextInput+1000/Math.min(60,world.motionHz),now)
 moveInput([...keys].filter(k=>['a','w','s','d','c'].includes(k)).join('')+(keys.has('shift')||me[7]===3&&keys.has('arrowdown')?'u':'')+(me[7]===3?(['q','e'].filter(k=>keys.has(k)).join('')+(keys.has(' ')?'b':'')+(keys.has('arrowup')?'c':'')):''),now)
 }
 if(now>nextAction){nextAction=now+90
 if(keys.has('e')&&(me[7]===5||!me[7]&&!clickMine()))send('gather');if((me[7]<3||me[7]===6)&&keys.has(' '))send('shoot')}
 if(dialog==='deck'&&extra.deck?.anchored&&painted&&now<=lastUI)return
 const editor=dialog==='tribe'||dialog==='outpost'||dialog==='blueprints'||dialog==='trade'||dialog==='routes'||dialog==='lines'||dialog==='build'
 if(editor&&painted&&now<=lastUI)return
 const sample=historyBuffer.sample(now),people=snap.people.map(sample)
 const rider=sample(me)
 let [,,crew,x,y,z,,mode,hp,hunger]=rider,c=snap.crew
 if(mode){
 const angle=rider[13]-lastBearing
 yaw+=Math.atan2(X(angle),Z(angle));lastBearing=rider[13]
 }
 cameraPos.set(x,y,z)
 let f=v(X(yaw)*Z(pitch),X(pitch),-Z(yaw)*Z(pitch))
 let anchor=cameraPos.clone().add(v(0,!awake?.69:mode?2.12:1.59,0))
 if(mode===6)anchor.y-=1.17
 const observer=mode===6&&flightSeat()
 const onDeck=first&&(mode===1||mode===2||mode===6&&!observer)
 if(onDeck)anchor.copy(helmEye(rider))
 const inset=onDeck||first&&(mode===3||!!observer)
 if(document.body.classList.contains('onDeck')!==inset)document.body.classList.toggle('onDeck',inset)
 if(first&&observer){
 cam.position.copy(helmEye(rider))
 cam.quaternion.setFromEuler(new T.Euler(rider[11],-rider[13],rider[12],'YXZ'))
 cam.rotateY(rider[13]-yaw);cam.rotateX(pitch)
 }
 else if(first&&mode===3)cockpit(cam,rider,yaw,pitch)
 else if(first){
 if(mode===4){anchor.y+=4.8;anchor.addScaledVector(f,1.45)}
 cam.position.copy(anchor);cam.lookAt(anchor.clone().add(f))}
 else{
 if(mode===4)anchor.y+=2.3
 cam.position.copy(anchor).addScaledVector(f,-zoom)
 cam.position.y=Math.max(.65,cam.position.y,near?beachHeight(near,cam.position.x,cam.position.z)+.45:0)
 cam.lookAt(anchor)}
 const dock=dockView&&snap.cranes?.find(q=>q.id===dockView)
 const lift=dockView&&snap.parked.find(b=>b.crew===crew&&b.drone&&dockView==='lift'+b.id)
 const target=lift&&snap.haulers?.find(q=>q[0]==='d'+crew+':'+lift.id)
 const pose=target&&sample(target)
 const watch=lift&&v(pose?.[3]??lift.drone.x,pose?.[4]??lift.drone.y,pose?.[5]??lift.drone.z)
 if(watch){
 cam.position.copy(watch).add(v(7,1.2,8))
 cam.lookAt(watch.clone().add(v(0,-1.7,0)))
 }else if(dock){
 cam.position.set(dock.x+9,7.8,dock.z+8)
 cam.lookAt(v(dock.x,2.65,dock.z))
 }else dockView=null
 const refitting=dialog==='rig'&&mode===1||dialog==='deck'&&[1,2,6].includes(mode)
 if(refitting){
 const cargo=dialog==='deck',angle=rider[13]-(cargo?0:.63)
 const center=mode===6?people.find(row=>row[0]===c.seats?.find(s=>s.navigator===id)?.pilot)||rider:rider
 const expanded=!cargo&&!!(extra.boat?.rig&120)
 const radius=cargo?1.95:expanded?6.4:4.95
 cam.position.set(center[3]-radius*X(angle),center[4]+(cargo?6.95:expanded?4.8:3.55),center[5]+radius*Z(angle))
 cam.lookAt(v(center[3],center[4]+(cargo?.72:1.32),center[5]))
 // Hold the deck in the visible part of the screen without changing the pilot's view.
 if(innerWidth>720)cam.translateX((cargo?6.53:expanded?7.28:5.45)*Math.tan(25*pi/180)*((cargo?420:404)+innerWidth*.04)/innerHeight)
 }
 cam.fov=refitting?50:dock?56:extra.kit.scope?29:68;cam.updateMatrixWorld();cam.updateProjectionMatrix()
 heavens.position.copy(cam.position);clouds.position.copy(cam.position);clouds.rotation.y=snap.t*.001
 const focus=watch||(dock?v(dock.x,1,dock.z):cameraPos)
 sun.position.copy(focus).add(v(9,14,-24));sun.target.position.copy(focus)
 trialButton.style.display=mode===1||mode===2?'flex':'none'
 if(trial&&trial.mode!==mode){trial=null;gates.visible=false}
 if(trial){
 const g=trial.course[trial.index]
 gates.visible=true;gates.position.set(g.x,.14*X(now*.002),g.z);gates.rotation.y=-g.angle
 const distance=Math.hypot(x-g.x,z-g.z)
 if(distance<9){
 if(!trial.index)trial.start=snap.t
 if(++trial.index===trial.course.length){
 const time=snap.t-trial.start
 let record=Infinity
 try{record=Number(localStorage.getItem(trial.key))||Infinity
 if(time<record)localStorage.setItem(trial.key,String(time))}catch{}
 toast('Finish · '+time.toFixed(2)+' s · '+(time<record?'Personal best!':'Best '+record.toFixed(2)+' s'))
 trial=null;gates.visible=false
 }}
 }
 const tide=snap.t+Math.min(.1,(now-snapshotAt)/1000)-2/world.motionHz
 const sceneX=watch?.x??x,sceneZ=watch?.z??z
 sea.position.set(Math.round(sceneX),0,Math.round(sceneZ));drawWind(tide,sceneX,sceneZ)
 skyDome.position.copy(cam.position);water.uniforms.clock.value=tide
 let dist=a=>Math.hypot(a.x-x,a.z-z)
 near=world.islands.reduce((a,b)=>dist(a)-a.radius<dist(b)-b.radius?a:b)
 const viewRange=watch?a=>Math.hypot(a.x-sceneX,a.z-sceneZ):dist
 const shore=watch?world.islands.reduce((a,b)=>viewRange(a)-a.radius<viewRange(b)-b.radius?a:b):near
 water.uniforms.isle.value.set(shore.x,shore.z,shore.radius,shore.id)
 for(let a of world.islands){
 if(viewRange(a)<215&&!terrain.has(a.id))terrain.set(a.id,island(a))
 if(terrain.has(a.id)&&viewRange(a)>285){
 let old=terrain.get(a.id);s.remove(old)
 old.traverse(m=>{if(m.geometry&&m.geometry!==treeModel.children[0].geometry)m.geometry.dispose()})
 terrain.delete(a.id);drops.delete(a.id)}
 if(terrain.has(a.id)){
 terrain.get(a.id).visible=viewRange(a)<215
 drops.get(a.id).forEach((g,i)=>{
 g.visible=(i>=18||a.ore>0)&&!(a.empty[i]>snap.t)
 if(!first&&g.visible&&i>=18&&dist(a)<a.radius+zoom+4){
 const dx=cam.position.x-x,dz=cam.position.z-z,bx=g.position.x+a.x-x,bz=g.position.z+a.z-z
 const u=clamp((dx*bx+dz*bz)/(dx*dx+dz*dz+.001),0,1)
 if(Math.hypot(bx-dx*u,bz-dz*u)<2.8&&anchor.y+(cam.position.y-anchor.y)*u<g.position.y+9)g.visible=false
 }
 })}}
 visible.clear()
 if(placement&&!mode){
 const {n,turn}=placement,px=x+X(yaw)*2.6,pz=z-Z(yaw)*2.6,h=beachHeight(near,px,pz)
 const boats=[...snap.parked,...snap.ships,...people.filter(row=>row[7]===1||row[7]===2||row[7]===3).map(row=>({type:row[7]===3?4:row[7],x:row[3],y:row[4],z:row[5],pitch:row[11],roll:row[12],r:row[13]}))]
 placement.yaw=yaw
 placement.valid=dist(near)<near.radius+4&&y<6&&(near.owner<0||near.owner===crew||c.treaties.includes(near.owner))&&
 (n!==2||!boats.some(b=>cutsPier({x:px,y:h,z:pz,r:yaw+turn*pi/2},b)))&&h>=(n===2?-1.1:.1)&&c.stock[0]>=plans[n][1]&&!([...snap.built,...snap.sites,...boats].some(b=>Math.hypot(b.x-px,b.z-pz)<2))
 const g=draw('preview',6+n,px,n===2?Math.max(.06,h):h,pz,-yaw-turn*pi/2)
 g.traverse(m=>{if(m.isMesh)m.material=placement.valid?validMat:invalidMat})
 }
 let closest=null,marked=null
 for(const b of snap.parked){
 if(b.drone&&viewRange(b.drone)<215){
 const key=b.crew+':'+b.id
 const pose=snap.haulers?.find(q=>q[0]==='d'+key)
 const row=pose&&sample(pose)
 const drone=draw('drone'+key,droneTemplate,row?.[3]??b.drone.x,row?.[4]??b.drone.y,row?.[5]??b.drone.z,0)
 for(const child of drone.children)if(child.name==='blade')child.rotation.y=tide*34
 if(b.drone.loaded){
 const load=snap.haulers?.find(q=>q[0]==='a'+key)
 const point=load&&sample(load)
 const plane=draw('load'+key,3,point?.[3]??b.x,point?.[4]??b.y,point?.[5]??b.z,-(point?.[6]??b.r))
 for(const sign of [-1,1]){
 const end=v(1.85*sign,1,0).applyQuaternion(plane.quaternion).add(plane.position)
 const axis=drone.position.clone().sub(end),mid=end.addScaledVector(axis,.5)
 const line=draw('sling'+key+':'+sign,slingTemplate,mid.x,mid.y,mid.z,0)
 line.scale.y=axis.length();line.quaternion.setFromUnitVectors(v(0,1,0),axis.normalize())
 }
 }
 }
 if(b.drone?.loaded)continue
 if(viewRange(b)<215){
 const y=b.type>=4?b.y:Math.max(b.y-.12,b.y+.1*X(b.x*.36+tide*1.4)+.07*Z(b.z*.64+tide))
 if(b.type===6){
 const pose=b.hauling&&snap.haulers?.find(q=>q[0]==='r'+b.crew+':'+b.id)
 const row=pose&&sample(pose)
 const g=row?drawRover('hull'+b.crew+'-'+b.id,b,row[3],row[4],row[5],row[6],row[11],row[12]):drawRover('hull'+b.crew+'-'+b.id,b,b.x,y,b.z,b.r)
 g.userData.vehicle=b}
 else {const hull=draw('hull'+b.crew+'-'+b.id,b.type===5?11:Math.min(3,b.type),b.x,y,b.z,-b.r);hull.userData.vehicle=b;if(b.type===1)showRig(hull,b.rig)
 if(b.type<=2){showDeck(hull,b.bays,b.type===2);hull.rotation.set(b.rig&120?raftTrim(b).pitch:0,-b.r,cargoRoll(b),'YXZ');hull.position.y-=sinkage(b)}}}
 if(b.crew!==crew||b.transfer!=null||b.reserved)continue
 if(Math.abs(b.y-y)<=2.2&&(!closest||dist(b)<dist(closest)))closest=b
 if(b.id===locator&&(!marked||dist(b)<dist(marked)))marked=b
 }
 for(let [n,name,team,px,py,pz,theta,k,hp,hn,asleep,hullPitch,hullRoll,heading] of people){
 if(k===6){
 const mate=draw('passenger'+n,seatedPerson,px,py,pz,-heading,n!==id||!first)
 mate.rotation.set(hullPitch,-heading,hullRoll,'YXZ')
 mate.position.add(v(0,-.73,0).applyQuaternion(mate.quaternion))
 continue
 }
 if(k===5){
 const rover=snap.rovers?.find(q=>q.driver===n)
 if(rover)drawRover('p'+n,{...rover,crew:team},px,py,pz,heading,hullPitch,hullRoll).visible=n!==id||!first
 continue}
 let g=draw('p'+n,k===4?11:k,px,py,pz,-theta,n!==id||!first||k>0);if(!k){g.rotation.z=asleep?0:1.54;g.position.y+=asleep?0:.22}
 if(k===1){
 const rig=snap.rigs?.find(row=>row[0]===n)
 showRig(g,rig?.[1],rig?.[2])
 showOars(g,rig?.[3],now*.001)
 }
 if(k===1||k===2){
 showSteering(g,k===2,heading,snap.helms?.find(row=>row[0]===n),dt)
 showDeck(g,snap.racks?.find(row=>row[0]===n)?.[1],k===2)
 const pilot=draw('pilot'+n,seatedPerson,px,py,pz,-heading,n!==id||!first||refitting)
 pilot.rotation.set(hullPitch,-heading,hullRoll,'YXZ')
 pilot.position.add((k===1?v(.54,.185,1.19):v(0,.31,.34)).applyQuaternion(pilot.quaternion))
 }
 if(k===3){
 const pilot=draw('pilot'+n,seatedPerson,px,py,pz,-heading,n!==id||!first)
 pilot.rotation.set(hullPitch,-heading,-hullRoll,'YXZ')
 pilot.position.add(v(0,.48,-.57).applyQuaternion(pilot.quaternion))
 if(n===id||observer?.pilot===n)flightDials(g,hullPitch,hullRoll,extra.speed,extra.climb)
 }
 if(k){g.rotation.order='YXZ';g.rotation.set(hullPitch,-heading,k===3?-hullRoll:hullRoll,'YXZ')}
 }
 for(let [n,mx,mz] of snap.mobs){
 const m=sample(['m'+n,null,0,mx,0,mz,0,0]);mx=m[3];mz=m[5]
 let a=world.islands[n];draw('m'+n,4,mx,Math.hypot(a.x-mx,a.z-mz)<a.radius?1.6:.18,mz,Math.atan2(x-mx,z-mz))}
 for(const current of snap.workers){
 const i=current.id,row=sample(['w'+i,null,0,current.x,current.y,current.z,current.r,0])
 const w={...current,x:row[3],y:row[4],z:row[5],r:row[6]}
 let h=w.y+.055*Math.abs(X(tide*9))
 if(w.boat)draw('ferry'+i,1,w.x,.28,w.z,-w.r)
 draw('w'+i,w.bot?5:0,w.x,h,w.z,-w.r)
 if(w.load)draw('log'+i,32,w.x,h+1.1,w.z,-w.r)}
 for(let [i,b] of snap.sites.entries())draw('site'+i,31,b.x,b.y,b.z,-b.r).scale.y=.32+b.progress
 for(const crane of snap.cranes||[])drawCrane(crane,dt,tide)
 for(const current of snap.ships){
 const i=current.crew+':'+current.id,row=sample(['s'+i,null,0,current.x,0,current.z,current.r,0])
 const r={...current,x:row[3],z:row[5],r:row[6]}
 const deckY=.29-(r.draft||0)+.12*X(tide*1.4+r.x*.36)
 showRig(draw('ship'+i,1,r.x,deckY,r.z,-r.r),r.rig).userData.vehicle=r
 if(r.deck){
 const b=snap.deckPlans?.find(q=>q.crew===r.crew&&q.id===r.deck)
 if(b)drawRover('deck'+i,b,r.x-X(r.r)*.61,deckY+.48,r.z+Z(r.r)*.61,r.r).scale.setScalar(Math.min(.72,1.29/b.design.radius))
 }
 for(let n=0;n<r.load;n++){
 const pod=n>=8&&r.merchant&&floatLayout(r.rig).parts[n-8]
 const side=pod?pod.x:n%2?.59:-.59,along=pod?-pod.forward:.64+Math.floor(n%4/2)*.67
 draw('cargo'+i+':'+n,32,r.x+side*Z(r.r)-along*X(r.r),deckY+(pod?.47:.38+Math.floor(n/4)*.23),r.z+side*X(r.r)+along*Z(r.r),-r.r).scale.setScalar(.94)
 }}
 for(let i=0;i<Math.min(24,c.jobs[1]+c.jobs[3]);i++){
 let a=world.islands[c.id],farm=c.built.find(b=>b.k===3)||a,guard=i>=c.jobs[1],q=i*2.4+snap.t*(guard?.19:.38),xx=(guard?a:farm).x+X(q)*(guard?18:2),zz=(guard?a:farm).z+Z(q)*(guard?18:2)
 if(dist(a)<120)draw('post'+i,0,xx,beachHeight(a,xx,zz),zz,-q)}
 let beach=world.islands[crew]
 for(let j=0;j<3;j++){
 let xx=beach.x+3+j*2.2,zz=beach.z-beach.radius+6.45+j*.22
 if(dist(beach)<90){
 if(j<c.jobs.reduce((a,b)=>a+b,0))continue;let sl=draw('s'+j,0,xx,beachHeight(beach,xx,zz)+.22,zz,.38+j*.51)
 sl.rotation.z=1.59;sl.rotation.x=.08*X(now*.0015+j)}}
 for(let [i,b] of snap.built.entries()){
 let carrier=b.lifted&&people.find(p=>p[0]===b.lifted)
 if(carrier)draw('base'+i,b.k+6,carrier[3],carrier[4]+2.24,carrier[5],-carrier[6])
 else if(!b.lifted)draw('base'+i,b.k+6,b.x,b.y+(b.k===24?.16*X(snap.t*1.4+b.x*.36):0),b.z,-b.r)}
 
 for(let [i,p] of snap.shots.entries()){
 let id='b'+i,g=models.get(id);if(!g){g=mesh(s,rock,yellow,0,0,0,.24,.24,.24);models.set(id,g)}
 visible.add(id);g.visible=true;g.position.set(...p)}
 for(let [i,g] of models)if(!visible.has(i))g.visible=false
 if(now>lastUI){
 hovered=mode&&mode!==5||placement?null:mineTarget(prevPoint?.x,prevPoint?.y)
 outline.visible=!!hovered
 if(hovered)oreBox.setFromObject(hovered.m).expandByScalar(.045)
 canvas.style.cursor=hovered?'pointer':'default'
 lastUI=now+120;reportTools()
 const seat=crewSeat()
 rideButton.seat=seat
 rideButton.style.display=seat?'block':'none'
 if(seat)rideButton.textContent=(seat.request?'Enter':'K')+' · '+seat.label
 if(dialog==='vehicles'&&$('menu').roster!==vehicleListKey()){
 const scroll=$('menu').scrollTop;openPanel('vehicles');$('menu').scrollTop=scroll}
 if(dialog==='vehicles')$('menu').refreshFerries?.()
 if(dialog==='vehicles'){$('menu').refreshHauling?.();$('menu').refreshLift?.()}
 if(dialog==='routes'&&$('freightReport'))showFreight(c,$('freightReport'))
 if(dialog==='voyages')$('menu').refreshVoyage?.()
 if(dialog==='craft'&&$('project'))projectBoard($('project'))
 const plan=projectPlan(world,c),i=plan.resource,material=i===5?'coal':world.resources[i]
 const dest=hints&&supplyNode(i,{x,z})
 document.querySelector('aside').hidden=!hints
 $('phase').textContent=c.name.toUpperCase()
 const finished=c.project&&!plan.next
 $('goal').textContent=finished?world.tech[c.project]+' complete':world.tech[plan.next]||'Orbital travel'
 $('desc').textContent=(finished?'Project finished. Choose another goal in Craft.':!plan.next?'Research complete. Explore or build a fleet.':plan.waiting?'Your crew is building this project.':i>=0?'Gather '+plan.short+' '+material+'. '+(dest?'Click the marked resource.':'Wait for deposits or trade with a tribe.'):steelCost[plan.next]>c.mill.steel?'Forge steel in Craft or use a blast furnace.':'Ready to build in Craft.')+' R for plans · I hides hints.'
 $('progress').innerHTML='<span>Health '+Math.round(hp)+'</span><span>Hunger '+Math.round(hunger)+'%</span>';$('bar').style.width=hp+'%'
 $('stock').innerHTML=world.resources.map((n,j)=>c.stock[j]?n+' '+c.stock[j]:'').filter(Boolean).concat(['Coal '+c.mill.coal,'Steel '+c.mill.steel,'Meals '+c.food,'HP '+Math.round(hp)]).join('　')
 $('info').textContent=mode===3?'Plane · W + Shift climb · C descend':mode?'F · Disembark':'Q · Fish　　 B · Build　　 I · Hints'
 
if(!mode&&hovered)$('info').textContent=hovered.range>(extra.kit.lens?20:12)?'Approach · '+Math.round(hovered.range)+' m':'Click · Gather '+(hovered.resource||world.resources[world.islands[hovered.island].tier])
 const ready=!mode&&closest&&dist(closest)<=(closest.type===4?5.5:world.reach)
 nav.children[2].querySelector('span').textContent=mode?'Exit':ready?hullName(closest.type):'Board'
 if(ready)$('info').textContent='F · Board '+hullName(closest.type)+'  ·  '+dist(closest).toFixed(1)+' m'
 if(mode&&extra.kit.anchor&&mode!==3)$('info').textContent='Anchored · J to sail · F to step out'
 else if(mode&&extra.kit.autopilot)$('info').textContent='Autopilot · P to take the helm'
 else if((mode===1||mode===2)&&extra.boat?.tied)$('info').textContent=world.tech[mode]+' · W throttle to cast off · A/D steer · F exit'
 else if(observer)$('info').textContent='Flight navigator · '+Math.round(y)+' m · '+extra.speed+' m/s · '+(observer.request?'Awaiting pilot · ':'')+'T suggest island · V view · F exit after landing'
 else if(mode===6)$('info').textContent='Navigator · T suggest island · Q fish · V view · F exit'
 else if(mode===5){
 const rover=snap.rovers?.find(q=>q.driver===id)
 $('info').textContent=(rover?.design.auxiliary&&rover.design.bed&&rover.design.drum?'Combine · ':rover?.design.bed?'Tipper · ':'Trail rover · ')+(rover?loadSize(rover):0)+'/'+(rover?.design.capacity||24)+(rover?.design.circuit?' · '+(rover.powered??0)+' powered'+(rover.design.switchable?' · Q switch '+(rover.switchOn?'ON':'OFF'):''):'')+(rover?.design.auxiliary?' · J Aux '+(rover.auxOn?'ON':'OFF'):'')+(rover?.design.drums?.length>1?' · Cutters '+rover.design.drums.map((_,i)=>{const d=i?rover.tools?.[i-1]:rover;return !d?.drumOn?'OFF':d.cut?Math.floor(d.cut/1.3*100)+'%':'ON'}).join(' / '):rover?.design.drum?' · Drum '+(rover.drumOn?(rover.cut?'cutting '+Math.floor(rover.cut/1.3*100)+'%':'ON · touch timber or ore'):'OFF'):'')+(rover?.design.bed?' · Bed '+Math.round((rover.tilt||0)*180/pi)+'° · '+(rover.stalled?'Hoist stalled':rover.design.bed.wired?'Wired hoist':rover.lifting?'Q lower':'Q tip at camp')+' · E load · F exit':' · WASD drive · E load · Slow at camp to unload · F exit')}
 else if(mode===3){
 const impact=extra.airHit,descent=extra.landingSpeed
 const notice=impact&&impact.part!=='Landing gear'?impact.part+' impact Δv '+impact.dv.toFixed(1)+' m/s · ':
 descent!=null?(descent>4?'Hard landing':'Touchdown')+' · '+descent.toFixed(1)+' m/s down · ':''
 $('info').textContent=notice+(flightSeat()?.navigator?'Two aboard · '+extra.flightKg+' kg · ':'')+(extra.afloat?'Floats · ':'')+'Throttle '+(extra.throttle||0)+'% · '+extra.speed+' m/s · '+Math.round(y)+' m · '+(extra.climb<0?'↓ ':'↑ ')+Math.abs(extra.climb||0)+' m/s · W/S power · A/D bank · ↓/↑ pitch · Q/E rudder · Space brake · Z center · V view · F exit'
 }
 else if(mode)$('info').textContent=(mode===4?'Rocket · Space or O to launch':world.tech[mode]+' · W throttle · A/D steer')+' · V view · F exit'
 if(placement)$('info').textContent=placement.name+(placement.valid?' · Click to place':' · Site blocked')+' · R rotate · Esc cancel'
 nav.children[2].dataset.ready=ready?'yes':''
 nav.children[2].querySelector('i').textContent=mode||ready?'F':'Fleet'
 let route=$('route');route.hidden=!hints||!dest
 const deposit=dest&&drops.get(dest.island)?.[dest.node]
 if(!hovered&&!trial&&!marked&&mode!==5&&deposit?.visible&&dist(dest)<24){
 outline.visible=true;oreBox.setFromObject(deposit).expandByScalar(.07)
 }

 const aboard=!!extra.deck&&[1,2,6].includes(mode)
 if(nav.children[0].dataset.cargo!==String(aboard)){
 nav.children[0].dataset.cargo=String(aboard)
 nav.children[0].querySelector('span').textContent=aboard?'Cargo':'Gather'
 nav.children[0].querySelector('i').textContent=aboard?'U':'E'
 }
 for(let [j,btn] of [...nav.children].entries())btn.style.display=[!mode||aboard,true,c.known.some(x=>[1,2,4,5].includes(x)),mode<3,c.food>0,c.tech===5&&(!mode||mode===4)][j]?'flex':'none'
 trialButton.textContent=trial?'Y · End run':'Y · Buoy run'
 if(trial){
 const point=trial.course[trial.index],a=Math.atan2(point.x-x,z-point.z)-yaw
 route.hidden=false;route.style.top='29%';route.style.left=clamp(50+X(a)*40,16,84)+'%'
 route.textContent=(Z(a)<0?'↶ ':'◆ ')+(trial.index?trial.index+'/9 · '+(snap.t-trial.start).toFixed(1)+' s':'Start')+' · '+Math.ceil(dist(point))+' m'
 }else if(mode===5){
 const rover=snap.rovers?.find(q=>q.driver===id)
 const camp=depot(near),node=rover&&!loadSize(rover)&&near.ore>0&&Array.from({length:18},(_,i)=>i).filter(i=>!(near.empty[i]>snap.t)).map(i=>gatherAt(near,i)).sort((a,b)=>dist(a)-dist(b))[0]
 const point=node||camp,a=Math.atan2(point.x-x,z-point.z)-yaw
 route.hidden=false;route.style.top='28%';route.style.left=clamp(50+X(a)*40,16,84)+'%'
 route.textContent=(Z(a)<0?'↶ ':'◆ ')+(node?world.resources[near.tier]+' · E':'Camp')+' · '+Math.ceil(dist(point))+' m'
 }else if(marked){
 route.hidden=false
 const a=Math.atan2(marked.x-x,z-marked.z)-yaw
 route.style.left=clamp(50+X(a)*42,14,86)+'%';route.style.top='38%'
 route.textContent=(Z(a)<0?'↶ ':'◆ ')+hullName(marked.type)+' · '+Math.ceil(dist(marked))+' m'
 }else if(dest&&hints){
 let a=Math.atan2(dest.x-x,z-dest.z)-yaw,d=dist(dest)
 route.style.left=clamp(50+X(a)*42,14,86)+'%';route.style.top=first?'34%':clamp(50-Z(a)*28,25,73)+'%'
 route.textContent=d<10?'◆ '+material+' · Click':(Z(a)<0?'↶ ':'◆ ')+material+' · '+Math.round(d)+' m'}
 }
 if(lift)$('info').textContent='Recovery #'+lift.id+' · '+lift.drone.phase+' · '+lift.drone.remaining+' m · Esc to return'
 if(dock){
 const trip=c.routes.find(r=>r.target===dock.target)
 $('info').textContent='Wind crane #'+dock.target+' · '+(trip?.state||'Idle')+' · '+(trip?.load||0)+' aboard · Esc to return'
 }
 if(!editor||!painted){
 renderer.render(s,cam)
 painted=true
 }
 }
 requestAnimationFrame(drawFrame)
 if(scenario==='sea-test'){
 let report=document.createElement('output');report.id='report';report.style.cssText='position:fixed;top:32%;left:25%;padding:22px;background:#142726;color:#ffd253;font:21px C';document.body.append(report)
 let checks=setInterval(()=>{
 if(!me)return
 clearInterval(checks)
 wake(false);let old=yaw
 canvas.dispatchEvent(new WheelEvent('wheel',{deltaX:30,deltaY:12,cancelable:true}))
 let ok=yaw!==old;old=yaw;keys.add('w')
 for(let [type,x] of [['pointerdown',20],['pointermove',200],['pointerup',200]]){if(type==='pointerdown'){dragging={x:20,y:0,b:0};continue}canvas.dispatchEvent(new PointerEvent(type,{clientX:x,clientY:0}))}
 ok=ok&&Math.abs(yaw-old)>.8&&keys.has('w');keys.add('w');release();ok=ok&&!keys.size
 openPanel('tribe');openPanel('');ok=ok&&document.activeElement===canvas
 switchCam();ok=ok&&!first;switchCam();yaw=.88
 report.textContent=ok?'PASS · connection, world, trackpad, focus, input release, camera':'FAIL · campaign controls'
 },200)}
}

