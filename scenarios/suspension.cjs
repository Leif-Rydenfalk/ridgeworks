const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')
async function check(){
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader']})
 try{
 const page=await browser.newPage({viewport:{width:1200,height:760}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const url=pathToFileURL(resolve('play/index.html')).href
 await page.goto(url+'#trail',{timeout:90000})
 await page.waitForFunction(()=>/compression 1[1-5] cm/.test(document.querySelector('#panel')?.textContent),null,{timeout:60000})
 console.log('PASS rover under load',await page.locator('#panel').innerText())
 await page.keyboard.down('ArrowUp')
 await page.waitForFunction(()=>/[1-9] m\/s/.test(document.querySelector('#progress')?.textContent),null,{timeout:30000})
 await page.keyboard.up('ArrowUp')
 await page.keyboard.press('Enter')
 await page.locator('#launch').filter({hasText:'Run'}).waitFor()
 for(const k of ['q','8','t'])await page.keyboard.press(k)
 assert.match(await page.locator('#info').innerText(),/Heavy/)
 await page.goto('about:blank')
 await page.goto(url+'#diagnostics',{timeout:90000})
 const report=await page.locator('#report').textContent()
 console.log(report)
 assert.match(report,/suspension.*patrol.*PASS/)
 assert.doesNotMatch(report,/FAIL/)
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
check().catch(err=>{console.error(err);process.exitCode=1})
