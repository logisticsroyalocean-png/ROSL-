const {chromium}=require('playwright');const fs=require('fs');
const D='/tmp/claude-0/s/482139498385/scratchpad/vid/';const mode=process.argv[2]||'frames';
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
const errs=[];p.on('pageerror',e=>errs.push(e.message));
const html=fs.readFileSync(D+'video.html','utf8').replace('__BOXES__',fs.readFileSync(D+'boxes.json','utf8'));fs.writeFileSync(D+'_build.html',html);
await p.goto('file://'+D+'_build.html');await p.evaluate(()=>window.ready);await p.waitForTimeout(300);
const durs=await p.evaluate(()=>DURS);
if(mode==='frames'){fs.mkdirSync(D+'frames',{recursive:true});
  for(let i=0;i<durs.length;i++){await p.evaluate(([i,t])=>seekScene(i,t),[i,durs[i]-.6]);await p.screenshot({path:D+`frames/${String(i+1).padStart(2,'0')}.png`});}
}else{const fps=30,total=await p.evaluate(()=>TOTAL),N=Math.round(total*fps);fs.mkdirSync(D+'seq',{recursive:true});
  for(let f=0;f<N;f++){await p.evaluate(t=>seek(t),f/fps);await p.screenshot({path:D+`seq/${String(f).padStart(5,'0')}.jpg`,type:'jpeg',quality:92});if(f%300===0)console.log('frame',f,'/',N);}
}
console.log('errors',errs);await b.close();})();
