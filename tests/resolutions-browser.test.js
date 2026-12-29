import {test} from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
import {seed,firestore,auth,storage} from "./helpers/firebase-mock.js";
test("personal resolutions: input, monthly records, persistence and account separation",async()=>{
  const files=["index.html","events.js","gifts-model.js","gifts-ui.js","gifts-service.js","calendar.js","tasks.js","sync.js","ui.js","updates.js","organiser.css","invitation.js","sw.js","manifest.webmanifest","icon-192.png","icon-512.png","resolutions.js"];
  const server=createServer(async(req,res)=>{try{
    const path=new URL(req.url,"http://localhost").pathname,file=path==="/"? "index.html":path.slice(1);
    if(!files.includes(file)){res.writeHead(404).end();return;}
    res.setHeader("Content-Type",file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":file.endsWith(".png")?"image/png":"text/html");res.end(await readFile(file));
  }catch{res.writeHead(500).end()}});
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  let browser;
  try{
    browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:["--no-sandbox"]});
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",acceptDownloads:true});
    await context.route("**/*",route=>{
      const url=route.request().url();if(url.startsWith("http://127.0.0.1:"))return route.continue();
      const body={"firebase-app.js":"export const initializeApp=()=>({});","firebase-auth.js":auth,"firebase-firestore.js":firestore,"firebase-storage.js":storage}[url.split("/").pop()];
      return body?route.fulfill({contentType:"text/javascript",body}):route.abort();
    });
    const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    const open=async()=>{await page.locator("#householdApp").waitFor({state:"visible"});await page.locator("[data-view=more]").click();await page.locator("#openResolutions").click();await page.locator("#panelResolutions").waitFor({state:"visible"})};
    await page.goto("http://127.0.0.1:"+server.address().port);await open();
    const panel=page.locator("#panelResolutions");
    await panel.getByLabel("Review month").selectOption("2027-01");
    await panel.getByText("Starting balances & backups",{exact:true}).click();
    await panel.getByLabel(/Paste starting amounts/).fill("1200,300,50,150,200,800,1000");
    await panel.getByRole("button",{name:"Apply starting amounts"}).click();
    await panel.getByRole("button",{name:"Copy previous recorded balances"}).click();
    assert.equal(await panel.getByLabel("Current balance (£)",{exact:true}).inputValue(),"800");
    await panel.getByLabel("Current balance (£)",{exact:true}).fill("600");
    await panel.getByLabel("Planned monthly repayment (£)").fill("250");
    await panel.getByText("Estimated 3 months to clear",{exact:false}).waitFor();
    await panel.getByLabel("Makeup",{exact:true}).selectOption("yes");
    await panel.getByRole("button",{name:"Finish one Shower gels",exact:true}).click();
    await panel.getByLabel("Category",{exact:true}).selectOption("Makeup");
    await panel.getByLabel("Product name (optional)").fill("Test lipstick");
    await panel.getByLabel("Outcome").selectOption("donated");
    await panel.getByRole("button",{name:"Add to destash log"}).click();
    await panel.getByLabel("Review month").selectOption("2027-02");
    await panel.getByRole("button",{name:"Finish one Candles",exact:true}).click();
    assert.match(await panel.textContent(),/2 \/ 100/);
    await page.reload();await open();await panel.getByLabel("Review month").selectOption("2027-01");
    assert.equal(await panel.getByLabel("Current balance (£)",{exact:true}).inputValue(),"600");
    assert.equal(await panel.getByLabel("Makeup",{exact:true}).inputValue(),"yes");
    assert.match(await panel.textContent(),/2 \/ 100/);
    assert.deepEqual(await page.evaluate(()=>mockData),seed);
    await page.evaluate(()=>{ResolutionsUI.disconnect();ResolutionsUI.connect("shared:other-member")});
    assert.equal(await panel.getByLabel("Current balance (£)",{exact:true}).inputValue(),"");
    await page.evaluate(()=>{ResolutionsUI.disconnect();ResolutionsUI.connect("shared:gemma")});
    assert.equal(await panel.getByLabel("Current balance (£)",{exact:true}).inputValue(),"600");
    await page.setViewportSize({width:320,height:740});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
  } finally {await browser?.close();await new Promise(resolve=>server.close(resolve))}
});
