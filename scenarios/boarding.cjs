const {chromium}=require('playwright-core')
const {fork}=require('node:child_process')
const {once}=require('node:events')
const {resolve,join}=require('node:path')
const {mkdtempSync}=require('node:fs')
const assert=require('node:assert/strict')
const dir=mkdtempSync('/tmp/ridge-board-')
const host=fork(resolve('host.mjs'),[],{cwd:dir,env:{...process.env,RIDGE_SCENARIO:'midgame',RIDGE_PORT:'0',RIDGE_SAVE:join(dir,'test.json')}})
async function main(){
 const [{port}]=await once(host,'message')
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader']})
 const page=await browser.newPage({deviceScaleFactor:process.env.RIDGE_PATROL||process.env.RIDGE_SORTIE ? .48 : process.env.RIDGE_CHASSIS||process.env.RIDGE_BELT ? .55 : 1,viewport:{width:1152,height:720}})
 const errors=[]
 page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
 const shot=name=>page.screenshot({path:join(dir,name+'.jpg'),quality:80})
 const info=text=>page.locator('#info').filter({hasText:text}).waitFor({timeout:16000})
 const press=k=>page.keyboard.press(k)
 try{
 console.log('Evidence',dir)
 if(process.env.RIDGE_SORTIE){
 page.setDefaultTimeout(90000)
 const {isOrbitFrame,unpackOrbit}=await import('../rules/snapshot.mjs')
 const cargo=[]
 let pilotID,hullReady,belt
 const waitForFlight=async (test,timeout=90000)=>{
 const until=Date.now()+timeout
 while(!test()){assert.ok(Date.now()<until,'flight data timed out');await page.waitForTimeout(80)}
 }
 page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
 const data=typeof payload==='string'?payload:payload.buffer.slice(payload.byteOffset,payload.byteOffset+payload.byteLength)
 const d=typeof data==='string'?JSON.parse(data):isOrbitFrame(data)?unpackOrbit(data):{}
 if(Number.isInteger(d.payload))cargo.push(d.payload)
 if(d.id)pilotID=d.id
 if(d.fleet)hullReady=!!d.fleet.find(row=>row[0]===pilotID)?.[8]
 if(d.remaining)belt=[d.crystal,d.remaining[0]]
 }))
 await page.goto('http://127.0.0.1:'+port+'/#launch')
 await waitForFlight(()=>hullReady&&belt?.[1]===30)
 const start=belt[0]
 await page.locator('#atlasbtn').click()
 await page.locator('#sortie').check()
 await shot('chart')
 await page.locator('#atlas button').filter({hasText:/^Crystal 1 ·/}).click()
 await page.locator('#goal').filter({hasText:'Crystal 1'}).waitFor()
 await waitForFlight(()=>cargo.includes(4),360000)
 await shot('loaded')
 await waitForFlight(()=>cargo.at(-1)===0&&belt[0]===start+4&&belt[1]===26,360000)
 await page.locator('#goal').filter({hasText:'Flight assist'}).waitFor()
 await shot('home')
 assert.deepEqual(cargo.filter(Boolean),[3,4])
 assert.deepEqual(errors,[])
 console.log('PASS browser mine and return, 4 crystal debited from asteroid and banked at Juniper')
 return
 }
 if(process.env.RIDGE_CONTROLS){
 page.setDefaultTimeout(60000)
 await page.addInitScript(()=>{
 window.inputs=[]
 const send=WebSocket.prototype.send
 WebSocket.prototype.send=function(data){
 if(data instanceof Uint8Array&&data.length===4)window.inputs.push([...data])
 return send.call(this,data)
 }
 })
 await page.goto('http://127.0.0.1:'+port)
 await page.locator('#info').filter({hasText:'Board Motorboat'}).waitFor()
 await page.keyboard.down('w')
 await page.waitForFunction(()=>window.inputs.filter(p=>p[0]===1).length>=2)
 await page.mouse.move(410,320);await page.mouse.down();await page.mouse.move(530,340);await page.mouse.up()
 await page.waitForFunction(()=>new Set(window.inputs.filter(p=>p[0]===1).map(p=>p[2]+256*p[3])).size>=2)
 await page.keyboard.up('w')
 await page.waitForFunction(()=>window.inputs.at(-1)?.[0]===0)
 await shot('controls')
 assert.deepEqual(errors,[])
 console.log('PASS browser movement heartbeat, turn while held and release')
 return
 }
 if(process.env.RIDGE_PATROL){
 page.setDefaultTimeout(90000)
 await page.goto('http://127.0.0.1:'+port+'/#launch')
 await page.locator('#panel').filter({hasText:'crew ships'}).waitFor()
 await page.locator('#atlasbtn').click()
 await page.locator('#atlas button').filter({hasText:'Lumen · Guarded'}).click()
 await page.locator('#patrol-guide').waitFor({timeout:360000})
 await press('x')
 const framed=page.locator('#patrol-guide[data-focus="locked"][data-onscreen="true"]')
 await framed.waitFor()
 await page.mouse.move(515,345);await page.mouse.down()
 await page.mouse.move(565,355,{steps:3});await page.mouse.up()
 await page.locator('#patrol-guide[data-focus="free"]').waitFor()
 await press('x');await framed.waitFor()
 await page.waitForTimeout(650)
 await shot('patrol')
 await page.keyboard.down('e')
 try{await page.locator('#panel').filter({hasText:'Kills 1'}).waitFor({timeout:45000})}
 finally{await page.keyboard.up('e')}
 await page.locator('#patrol-guide').waitFor({state:'hidden'})
 await shot('victory')
 assert.deepEqual(errors,[])
 console.log('PASS guarded chart, orbit camera lock, drag takeover, reacquisition and shared patrol defense')
 return
 }
 if(process.env.RIDGE_BELT){
 page.setDefaultTimeout(90000)
 await page.goto('http://127.0.0.1:'+port+'/#launch')
 await page.locator('#panel').filter({hasText:'crew ships'}).waitFor()
 await press('k')
 await page.getByRole('button',{name:'Auto-prospect OFF'}).click()
 await page.getByRole('button',{name:'Auto-prospect ON'}).waitFor()
 await page.getByRole('button',{name:'Build hauler'}).click()
 await page.locator('#beltReport').filter({hasText:'Crystal 1'}).waitFor()
 const control=await page.locator('#prospect').elementHandle()
 await page.locator('#beltReport').filter({hasText:/[1-9]\d* crystal delivered/}).waitFor()
 assert.ok(await control.evaluate(el=>el.isConnected),'shipyard controls persist while loading')
 await shot('hauler')
 await press('k');await page.locator('#islebtn').click()
 await info('Board Motorboat')
 await press('b');await page.getByRole('button',{name:'Cargo routes',exact:true}).click()
 await page.locator('#freightReport').filter({hasText:'Auto-prospect on'}).waitFor()
 await shot('belt')
 assert.deepEqual(errors,[])
 console.log('PASS browser automated asteroid delivery and island freight report')
 return
 }
 if(['drum','twin'].includes(process.env.RIDGE_CHASSIS)){
 const twin=process.env.RIDGE_CHASSIS==='twin'
 page.setDefaultTimeout(60000)
 await page.goto('http://127.0.0.1:'+port+'/#trail')
 await page.locator('#launch').filter({hasText:'Reset'}).waitFor()
 await press('Enter');await press('m')
 await page.getByRole('button',{name:twin?'Twinfin · paired cutters':'Reaper · rotary harvester'}).click()
 await page.locator('#desc').filter({hasText:twin?'2 independent drums':'G tests the drum'}).waitFor()
 await shot(twin?'twinfin':'reaper')
 await page.locator('#islebtn').click()
 await page.locator('#info').filter({hasText:'Board Motorboat'}).waitFor()
 await page.getByRole('button',{name:'Vehicles',exact:true}).click()
 await page.getByRole('button',{name:/Build Trail rover/}).click()
 const info=page.locator('#info'),off=twin?'Cutters OFF / OFF':'Drum OFF'
 await info.filter({hasText:off}).waitFor()
 await press('q')
 await info.filter({hasText:twin?'Cutters ON / ON':'Drum ON'}).waitFor()
 await shot(twin?'cutters':'drum')
 await press('q')
 await info.filter({hasText:off}).waitFor()
 assert.deepEqual(errors,[])
 console.log('PASS lab design, imported powered drum and campaign switch')
 return
 }
 if(process.env.RIDGE_CHASSIS){
 page.setDefaultTimeout(60000)
 await page.goto('http://127.0.0.1:'+port+'/#trail')
 await page.locator('#launch').filter({hasText:'Reset'}).waitFor()
 await press('Enter');await press('m')
 await page.getByRole('button',{name:'Switchback · wired hauler'}).click()
 await page.locator('#goal').filter({hasText:'6 wheels'}).waitFor()
 await press('k')
 await page.getByRole('button',{name:'Save 1',exact:true}).click()
 await press('k')
 await press('m')
 await page.getByRole('button',{name:'Eight-wheel hauler'}).click()
 await page.locator('#goal').filter({hasText:'8 wheels'}).waitFor()
 await shot('axles')
 await page.locator('#islebtn').click()
 await page.locator('#info').filter({hasText:'Board Motorboat'}).waitFor()
 await page.getByRole('button',{name:'Vehicles',exact:true}).click()
 await page.locator('#menu').filter({hasText:'48 cargo'}).waitFor()
 await shot('blueprints')
 await page.getByRole('button',{name:/Build blueprint 1/}).click()
 await page.locator('#info').filter({hasText:'0/36'}).waitFor()
 await page.locator('#info').filter({hasText:'0 powered'}).waitFor()
 await press('q')
 await page.locator('#info').filter({hasText:'6 powered'}).waitFor()
 await shot('six')
 assert.deepEqual(errors,[])
 console.log('PASS lab design, saved slot, independent eight-wheel preview and six-wheel campaign build')
 return
 }
 await page.goto('http://127.0.0.1:'+port)
 await info('Board Motorboat')
 await press('b');await page.locator('.plans').waitFor();await shot('plans')
 await page.locator('.plans button').first().click()
 await press('r');await info('rotate');await press('Escape')
 await press('f');await info('throttle');await press('y')
 await page.locator('#route').filter({hasText:'Start'}).waitFor()
 await shot('buoys')
 await press('y');await press('f');await info('Board')
 console.log('PASS build selection, preview, motorboat')
 await page.getByRole('button',{name:'Vehicles',exact:true}).click()
 await page.locator('#menu button').filter({hasText:'Build Trail rover'}).click()
 await info('Trail rover · 0/24')
 await page.keyboard.down('w');await page.waitForTimeout(700);await page.keyboard.up('w')
 await page.waitForTimeout(1200);await shot('rover')
 await press('f');await info('Board')
 console.log('PASS construct, board, drive and park a campaign rover')
 await page.getByRole('button',{name:'Vehicles',exact:true}).click()
 await page.getByRole('button',{name:/Install controller and haul/}).click()
 await page.waitForTimeout(700)
 await page.getByRole('button',{name:'Vehicles',exact:true}).click()
 await page.getByRole('button',{name:/Pause hauling/}).waitFor()
 await shot('controller')
 await page.getByRole('button',{name:/Pause hauling/}).click()
 console.log('PASS install and pause campaign controller')
 await page.getByRole('button',{name:'Vehicles',exact:true}).click()
 await page.locator('#menu button').filter({hasText:'Plane'}).click()
 await info('Throttle');await shot('plane')
 await page.mouse.move(480,310);await page.mouse.down();await page.mouse.move(640,370);await page.mouse.up()
 await press('f');await info('Board')
 console.log('PASS walk to plane, orbit and exit')
 await press('o');await info('to launch');await shot('rocket')
 await press('Space');await page.waitForURL('**/#launch')
 await page.locator('#atlasbtn').click()
 assert.equal(await page.locator('#atlas button').filter({hasText:'Saffron'}).count(),1)
 await shot('atlas')
 await page.locator('#atlas button').filter({hasText:'Saffron'}).click()
 await page.locator('#goal').filter({hasText:'Saffron'}).waitFor()
 console.log('PASS rocket, transfer to space and guided departure')
 if(process.env.RIDGE_SURVEY){
 const panel=text=>page.locator('#panel').filter({hasText:text}).waitFor({timeout:30000})
 await page.locator('#goal').filter({hasText:'Flight assist'}).waitFor({timeout:300000})
 await panel('Exit to mine')
 await press('f')
 await page.keyboard.down('w')
 try{await panel('Y mine')}finally{await page.keyboard.up('w')}
 await press('y')
 await panel('45 left')
 await press('u')
 await panel('/16 stored')
 await shot('surface')
 await press('f');await press('k')
 await page.locator('#colony h3').filter({hasText:'Saffron'}).waitFor()
 await page.getByRole('button',{name:'Build hauler'}).click()
 await page.locator('#sharedResources').filter({hasText:'1/8 ships'}).waitFor()
 await shot('outpost')
 console.log('PASS browser landing, jetpack mining, drill and hauler order')
 }
 assert.deepEqual(errors,[])
 }catch(e){console.error(await page.locator('#info').textContent());await shot('failure');throw e}
 finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>host.kill())
