// לדעת · a recording played after its signed address expired (Moshe 24.11.2026: "לפתוח את ההקלטות זה מאוד איטי"): the player is kept
// for the whole visit, and its address lasts an hour; one press plays it. The real build (sitepublic) on the fake server.
//   node site	ools	estsoice-expired.js   OLD=1: the code of HEAD   NOSHIFT=1: a fresh recording
// a recording played after its signed address expired: one press plays it (before: a refusal, then a second press needed)
const path=require("path"),fs=require("fs"),crypto=require("crypto"),{spawn}=require("child_process");
const ROOT=path.resolve(__dirname,"..","..","..");const {chromium}=require(path.join(ROOT,"site/tools/e2e/node_modules/playwright-core"));
const exe="C:/Program Files/Google/Chrome/Application/chrome.exe";const PORT=8100+(process.pid%97),U="http://127.0.0.1:"+PORT,wait=ms=>new Promise(r=>setTimeout(r,ms));
const CH="00000000-0000-4000-8000-0000000000ab",ME="00000000-0000-4000-8000-000000000001",OTHER="00000000-0000-4000-8000-000000000002";
const rest=(t,b)=>fetch(U+"/rest/v1/"+t,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)});
// a WAV of one second, a quiet tone, made here (8 kHz, 8 bit)
const WAV=(()=>{const n=8000,b=Buffer.alloc(44+n);b.write("RIFF",0);b.writeUInt32LE(36+n,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(8000,28);b.writeUInt16LE(1,32);b.writeUInt16LE(8,34);b.write("data",36);b.writeUInt32LE(n,40);for(let i=0;i<n;i++)b[44+i]=128+Math.round(20*Math.sin(i/4));return b;})();
(async()=>{const srv=spawn(process.execPath,[path.join(ROOT,"site/tools/tests/fake-server.js"),"--recent=90","--direct","--inplace","--partial","--search","--small"],{env:{...process.env,PORT},stdio:"ignore"});await wait(2500);
const last=crypto.randomUUID();await rest("posts",{id:last,space_id:CH,thread_id:null,author:OTHER,text:"🎤",files:[{name:"הקלטה קולית.wav",type:"audio/wav",size:WAV.length,path:"spaces/"+CH+"/"+OTHER+"/v.wav",voice:true,dur:2,peaks:[30,60,40]}],created_at:new Date().toISOString()});
const b=await chromium.launch({executablePath:exe,headless:true,args:["--autoplay-policy=no-user-gesture-required"]});const ctx=await b.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
if(process.env.OLD){const {execFileSync}=require("child_process");const {splitPage,padFor}=require(path.join(ROOT,"site/tools/page-split.js"));const k=execFileSync("git",["show","HEAD:kikar.html"],{cwd:ROOT,encoding:"utf8",maxBuffer:1<<28}),files=splitPage(k,padFor(k)).files;await ctx.route(/\/app\/kikar\.[0-9a-f]+\.js$/,r=>r.fulfill({contentType:"text/javascript",body:files[Object.keys(files).find(n=>n.endsWith(".js"))]}));await ctx.route(/\/app\/kikar\.[0-9a-f]+\.css$/,r=>r.fulfill({contentType:"text/css",body:files[Object.keys(files).find(n=>n.endsWith(".css"))]}));}
let gen=0,cut=0;const log=[];
await ctx.route(/\/storage\/v1\/object\/sign\//,async route=>{const r=route.request();if(r.method()==="POST"){gen++;let body={};try{body=JSON.parse(r.postData()||"{}")}catch(e){}const one=p=>({path:p,signedURL:"/object/sign/files/"+p+"?token=g"+gen,signedUrl:U+"/storage/v1/object/sign/files/"+p+"?token=g"+gen,error:null});log.push("sign g"+gen);return route.fulfill({contentType:"application/json",body:JSON.stringify((body.paths||[]).map(one))});}
const tok=new URL(r.url()).searchParams.get("token");log.push("file "+tok);if(+tok.slice(1)<=cut)return route.fulfill({status:400,contentType:"application/json",body:'{"error":"InvalidJWT","message":"exp claim timestamp check failed"}'});route.fulfill({contentType:"audio/wav",body:WAV});});
await ctx.addInitScript(()=>{window.__play=[];const o=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){const p=o.call(this);window.__play.push("call");p.then(()=>window.__play.push("ok"),e=>window.__play.push("no:"+e.name+" "+String(e.message).slice(0,80)));this.addEventListener("error",()=>window.__play.push("err "+(this.error&&this.error.code)),{once:true});return p;};});const pg=await ctx.newPage();await pg.goto(U+"/");await wait(3000);
for(let i=0;i<4&&await pg.$("#overlay");i++){await pg.evaluate(()=>{const b=[...document.querySelectorAll("#overlay button")].find(x=>/^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim())||x.getAttribute("aria-label")==="סגירה");if(b)b.click()});await wait(300);}
await pg.evaluate(id=>{location.hash="#m-"+id},last);for(let i=0;i<100&&!(await pg.$(".vp-btn"));i++)await wait(100);await wait(1500);
// an hour and a quarter later
if(!process.env.NOSHIFT){cut=gen;}if(!process.env.NOSHIFT)await pg.evaluate(()=>{const r=Date.now.bind(Date);Date.now=()=>r()+75*60000;});
await pg.click(".vp-btn");
let playing=false;for(let i=0;i<40&&!playing;i++){await wait(100);playing=await pg.evaluate(()=>window.__play.includes("ok"));}console.log("play",await pg.evaluate(()=>window.__play.join(" | ")));
console.log((playing?"✓ ":"✗ ")+"one press plays an old recording · "+log.join(", "));
process.exitCode=playing?0:1;await b.close();srv.kill();})();
