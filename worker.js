export default {
 async fetch(request, env) {
  const u=new URL(request.url), path=u.pathname, admin=path==='/admin'||path==='/admin/';
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
  const json=(x,status=200)=>Response.json(x,{status,headers});
  if(path==='/'||admin)return new Response(page,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','X-Robots-Tag':'noindex'}});
  const styleRoute=path==='/api/style'||path==='/api/manage/style';
  const own=path==='/api/manage'||path==='/api/manage/style';
  if(!own&&!styleRoute&&path!=='/api/posts')return json({},404);
  if(own){
   if(!env.ADMIN_KEY||env.ADMIN_KEY.length<24)return json({error:'请先在 Cloudflare 设置至少 24 位的 ADMIN_KEY 密钥。'},503);
   const supplied=request.headers.get('Authorization')||'';
   const bytes=s=>new TextEncoder().encode(s), a=bytes(supplied), b=bytes('Bearer '+env.ADMIN_KEY);
   if(a.length!==b.length||!crypto.subtle.timingSafeEqual(a,b))return json({error:'管理密钥不正确'},401);
  }
  if(request.method!=='GET'&&!(own&&request.method==='POST'))return json({},405);
  const db=env.DB;
  if(styleRoute){
   await db.prepare("CREATE TABLE IF NOT EXISTS appearance (slot INTEGER PRIMARY KEY, config TEXT, rev TEXT)").run();
   const current=await db.prepare("SELECT config,rev FROM appearance WHERE slot=1").first();
   if(request.method==='GET')return json(current?{...JSON.parse(current.config),rev:current.rev}:{rev:''});
   if(request.headers.get('Origin')!==u.origin||request.headers.get('Content-Type')!=='application/json')return json({},403);
   const v=await request.json().catch(()=>null);
   if(!v)return json({},400);
   let data={};
   for(const [name,length] of Object.entries({brand:12,name:25,tag:50,desc:50})){
    if(typeof v[name]!=='string'||v[name].length>length)return json({error:'请检查文字长度'},400);
    data[name]=v[name]
   }
   if(!v.name.trim()||!['classic','sans','book'].includes(v.font)||!['fog','sand','paper','rose'].includes(v.paper)||!/^#[0-9a-f]{6}$/i.test(v.ink)||![0,1,2].includes(v.shape)||![70,85,100].includes(v.size)||![16,18,20].includes(v.readSize))return json({error:'外观选项无效'},400);
   for(const name of ['font','paper','ink','shape','size','readSize'])data[name]=v[name];
   for(const name of ['logo','image']){
    const pic=v[name];
    if(typeof pic!=='string'||pic.length>(name==='logo'?180000:1000000)||(pic&&!/^data:image\/(webp|png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(pic)))return json({error:'图片过大或格式不支持'},400);
    data[name]=pic
   }
   const rev=crypto.randomUUID();
   if(typeof v.rev!=='string'||v.rev!==(current?.rev||''))return json({error:'其他设备已更新外观，请刷新页面'},409);
   const result=current?await db.prepare("UPDATE appearance SET config=?,rev=? WHERE slot=1 AND rev=?").bind(JSON.stringify(data),rev,v.rev).run():await db.prepare("INSERT OR IGNORE INTO appearance VALUES (1,?,?)").bind(JSON.stringify(data),rev).run();
   return result.meta.changes?json({rev}):json({error:'请刷新后重试'},409);
  }
  await db.prepare("CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY, kind TEXT, title TEXT, body TEXT, photo TEXT, state TEXT, modified TEXT)").run();
  if(request.method==='POST'){
   if(request.headers.get('Origin')!==u.origin||request.headers.get('Content-Type')!=='application/json')return json({},403);
   const x=await request.json().catch(()=>null);
   if(!x||!['随笔','作品','碎片','关于','相册','轨迹'].includes(x.kind)||!['草稿','公开','私密','回收站'].includes(x.state)||typeof x.title!=='string'||!x.title.trim()||x.title.length>150||typeof x.body!=='string'||x.body.length>60000||typeof x.photo!=='string'||x.photo.length>850000||(x.photo&&!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(x.photo)))return json({error:'请检查标题、正文和图片大小'},400);
   const now=new Date().toISOString(),id=x.id||crypto.randomUUID();
   if(x.id){
    const r=await db.prepare("UPDATE entries SET kind=?,title=?,body=?,photo=?,state=?,modified=? WHERE id=? AND modified=?").bind(x.kind,x.title,x.body,x.photo,x.state,now,id,x.modified).run();
    if(!r.meta.changes)return json({error:'此记录已在别处修改，请先复制正文，再刷新。'},409);
   }else await db.prepare("INSERT INTO entries VALUES (?,?,?,?,?,?,?)").bind(id,x.kind,x.title,x.body,x.photo,x.state,now).run();
   return json({id,modified:now});
  }
  const filter=own?'1=1':"state='公开'";
  if(u.searchParams.has('id')){
   const row=await db.prepare("SELECT * FROM entries WHERE "+filter+" AND id=?").bind(u.searchParams.get('id')).first();
   return row?json(row):json({},404);
  }
  return json((await db.prepare("SELECT id,title,kind,state,modified FROM entries WHERE "+filter+" ORDER BY modified DESC").all()).results);
 }
};
const page = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Binqi He</title>
<style>
*{box-sizing:border-box}body{background:#f8f8f4;color:#191917;margin:auto;width:min(90%,1080px);font:16px/1.65 Arial,"PingFang SC",sans-serif;padding:4vh 0}header,nav,.flex,.line{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}header{border-bottom:1px solid;padding-bottom:16px}small,time{font:12px monospace;letter-spacing:.05em;color:#69696a}h1{font:bold clamp(64px,17vw,200px)/1 Arial;letter-spacing:-.095em;margin:8vh 0 10vh}h1 span{display:inline-block;color:#ff5128;font-size:.84em;margin-left:.16em;transition:transform .7s}h1 span:hover{transform:rotate(105deg)}button,input,textarea,select{color:inherit;font:inherit;padding:9px 14px;border:1px solid #dbdbd6;background:transparent;border-radius:9px}button{cursor:pointer}button:hover,.on{background:#191917;color:white}button:disabled{opacity:.4}.hot{background:#ff572b;color:#fff;border-color:transparent}nav{justify-content:flex-start;gap:6px;margin:22px 0}nav button{border:0;padding:6px 12px;font-size:14px}input,textarea{width:100%;background:white;margin:8px 0}textarea{min-height:32vh;resize:vertical}main{margin:30px 0}.line{width:100%;display:grid;grid-template-columns:95px 1fr auto;border:none;border-top:1px solid #ccc;border-radius:0;padding:21px 0;text-align:left}.line:hover{background:none;color:#e03e18}.line b{font-size:21px;font-weight:500;overflow-wrap:anywhere}article{max-width:720px;margin:6vh auto}h2{font-size:clamp(28px,5vw,54px);letter-spacing:-.04em;line-height:1.15;overflow-wrap:anywhere}article p{font-size:18px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:2}img{width:100%;max-height:75vh;object-fit:contain;margin:18px auto}#msg{color:#b73517;position:sticky;top:0;background:#f8f8f4}label{cursor:pointer}footer{border-top:1px solid #bbb;padding-top:16px;margin-top:50px}form{max-width:440px;margin:12vh auto}@media(max-width:600px){.line{grid-template-columns:1fr auto;gap:3px}.line b{grid-row:2;grid-column:1/-1;font-size:18px}.flex{gap:6px}nav{gap:0}nav button{padding:6px 9px}}
body.site{width:auto;max-width:none;margin:0;padding:0;background:#f5f6f8;color:#101116;--ink:#1846ed;--pad:5.3vw}
.site header,.site footer{display:none}.site main{margin:0}.site button{border:0;border-radius:0;padding:0;background:none;color:inherit}.site button:hover,.site .active{color:var(--ink)}.site #msg{position:absolute;top:12%;left:5%;z-index:4}.site small{font:11px/1.4 'Courier New',monospace;letter-spacing:.08em;color:#484b53}
.cover{height:100vh;height:100svh;min-height:560px;display:grid;grid-template-rows:86px 1fr 95px;padding:0 var(--pad);position:relative;overflow:hidden;background:radial-gradient(ellipse at 77% 57%,#e1e7f5,transparent 49%),#f5f6f8}
.top,.foot,.brand,.menu,.controls,.view{display:flex;align-items:center;gap:18px}.top,.foot{justify-content:space-between;z-index:2}.brand{font-size:16px;font-weight:bold;letter-spacing:.1em}.brand svg{width:42px;height:36px;color:var(--ink)}.menu{gap:32px;font-size:14px}.site .menu button:last-child{border:1px solid #aeb3c0;padding:6px 17px;border-radius:30px}
.hero{align-self:center;z-index:1;pointer-events:none;margin-top:-2vh}.hero>*{width:fit-content;pointer-events:auto}.site h1{font:500 min(12.3vw,22vh)/1.04 Arial,sans-serif;letter-spacing:-.093em;margin:24px 0 30px -.062em}.site h1 i{font:italic 1.03em/1 Georgia,'Times New Roman',serif;letter-spacing:-.085em}.hero small{display:flex;align-items:center;gap:12px}.hero small:before{content:'';width:27px;height:2px;background:var(--ink)}.hero p{font-size:15px;letter-spacing:.15em;margin:0;color:#343844}.site .view{margin-top:42px;gap:24px;background:#17181d;color:white;padding:13px 23px;border-radius:40px;font-size:14px}.site .view:hover{background:var(--ink)}.view b{font:20px Arial}
.art{position:absolute;right:1%;top:49%;width:min(53vw,85vh);aspect-ratio:1;transform:translateY(-50%);isolation:isolate}.art:after{position:absolute;content:'';bottom:0;left:17%;width:70%;height:10%;background:radial-gradient(ellipse,#27347742,transparent 69%);filter:blur(8px);z-index:-1}.art canvas{width:100%;height:100%;cursor:pointer;transition:transform .5s;display:block}.foot{border-top:1px solid #2223}.foot small b{color:var(--ink)}.site .controls button{width:41px;height:41px;border-radius:50%;border:1px solid #a5abba;font-size:21px}.site .controls button:hover{background:white;border-color:var(--ink)}.controls{gap:8px}.controls small{margin-right:12px}
.archive{padding:62px var(--pad);min-height:70vh;background:#fff}.archive h2{margin:0 0 25px;font:normal 54px Georgia;letter-spacing:-.05em}.site .archive nav button{padding:6px 12px;border-radius:30px;font-size:14px}.site .archive nav button.on{color:white;background:#151823}.site button.line{border-top:1px solid #ddd;padding:22px 0}.site article{padding:0 6vw 80px;max-width:900px}.site main>button{margin:40px 6vw}.site .empty{border-top:1px solid #ddd;padding:30px 0;color:#676c74;font-size:15px}
@media(max-width:760px){.cover{grid-template-rows:68px 1fr 74px;min-height:680px}.brand{gap:8px;font-size:14px}.brand svg{width:32px}.menu{gap:14px;font-size:13px}.site .menu button:last-child{padding:4px 11px}.hero{align-self:start;margin-top:4vh}.site h1{font-size:min(23vw,13vh);margin:14px 0}.hero p{font-size:13px}.site .view{margin-top:20px;padding:9px 17px;font-size:13px;gap:13px}.art{right:0;top:auto;bottom:10%;width:100%;height:46%;transform:none;display:grid;place-items:center}.art canvas{width:min(95vw,46svh);height:min(95vw,46svh);max-height:100%}.foot>small{font-size:10px}.controls small{font-size:10px;margin-right:2px}.site .controls button{width:34px;height:34px}.archive{padding-top:40px}.site .archive nav button{padding:6px 9px}.site .line{grid-template-columns:1fr auto}.site .line b{grid-row:2;grid-column:1/-1}.archive h2{font-size:42px}}.site .cover{background:radial-gradient(ellipse at 77% 57%,var(--wash,#e1e7f5),transparent 49%),var(--bg,#f5f6f8)}
.site .brand img{width:52px;height:42px;margin:0;object-fit:contain}.site .brand{gap:10px}.brand span{font-size:clamp(12px,1.2vw,16px)}
.site .art img{width:100%;height:100%;margin:0;object-fit:contain;display:block}.art.custom:after{display:none}
.site .hero h1{max-width:49vw;overflow-wrap:anywhere;line-height:1.04}
.site .hero p,.site .hero small{max-width:42vw;overflow-wrap:anywhere}
.site article p{font-size:var(--reading,18px)}.site.book article,.site.book .line b{font-family:Georgia,"Songti SC",serif}
.site.book h1{font-family:Georgia,"Songti SC",serif;letter-spacing:-.065em}
.site.sans h1 i{font:inherit}.site .menu button:hover,.site .brand svg{color:var(--ink)}
.site.design .cover{height:100svh}.design #msg{position:fixed;z-index:21;left:12px;top:8px}
.site .tools{position:fixed;z-index:10;right:16px;top:16px;bottom:16px;width:min(345px,93vw);background:#fff;overflow:auto;border:1px solid #dfe2ec;border-radius:20px;box-shadow:0 15px 55px #151d3930;font:14px/1.5 Arial,sans-serif;padding:0 20px;color:#222}
.site .tools h3{margin:18px 0 6px;font-size:16px}.site .tools label{display:block;margin:10px 0 4px;color:#555}
.site .tools input,.site .tools select{border-radius:7px;padding:8px;margin:3px 0;width:100%;font-size:14px}.site .tools input[type=color]{height:42px;padding:3px}
.site .tools button,.site .restore{border:1px solid #d9dce6;background:white;border-radius:8px;padding:8px 12px;font-size:13px}
.site .tools button.hot,.site .restore{background:#173ee8;color:white;border:none}.site .tools button:hover{color:#fff;background:#121522}
.site .tools .flex{position:sticky;top:0;background:white;padding:14px 0;border-bottom:1px solid #ddd;gap:4px}.site .tools .flex:last-child{bottom:0;top:auto;border-top:1px solid #ddd;border-bottom:0}
.site .restore{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:5;box-shadow:0 5px 18px #1112}
.site .tools small{display:block;font:12px/1.6 Arial;color:#666;margin:6px 0}
.site .tools hr{border:0;border-top:1px solid #eee;margin:18px 0}.site .tools .note{color:#1742c6}
.site .tools[hidden],.site .restore[hidden],.site .art [hidden],.site .controls[hidden]{display:none}
@media(min-width:1050px){.design.open .cover,.design.open .archive{width:calc(100% - 375px);--pad:3vw}.design.open .art{width:min(37vw,75vh)}.design.open .hero h1{max-width:32vw}.design.open .hero p,.design.open .hero small{max-width:30vw}}
@media(max-width:760px){.site .hero h1,.site .hero p,.site .hero small{max-width:88vw}.site .art img{height:100%;max-height:45svh;width:86vw}.site .brand img{width:36px;height:32px}.site .brand span{max-width:24vw;line-height:1.25}.site .menu{gap:10px}.site .hero{margin-top:2vh}.site .hero p{line-height:1.4}.site .hero small{font-size:10px}.site .tools{right:3.5vw}.site .art.custom{bottom:11%}}
body.site{background:white;color:#1d1d1f;font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,"PingFang SC",sans-serif;-webkit-font-smoothing:antialiased}
.site .cover{height:94svh;min-height:600px;max-height:1100px;display:block;padding:0;background:linear-gradient(180deg,white,color-mix(in srgb,var(--bg) 44%,white));isolation:isolate}
.site .top{position:fixed;top:0;left:0;right:0;padding:0 max(6vw,calc((100vw - 1080px)/2));height:58px;backdrop-filter:blur(22px) saturate(160%);-webkit-backdrop-filter:blur(22px);background:#f7f7f9d9;z-index:6;border-bottom:1px solid #08080808}
.site .brand{font-size:14px;letter-spacing:0;gap:9px}.site .brand svg{width:29px;height:28px;color:#19191c}.site .brand span{font-size:14px;font-weight:550}.site .menu{font-size:14px;gap:38px}.site .menu button:last-child{border:0;padding:0}
.site .hero{position:absolute;top:calc(58px + 9%);left:0;width:100%;display:flex;flex-direction:column;align-items:center;text-align:center;z-index:2;margin:0}
.site .hero h1{margin:0 auto 14px;max-width:90%;font-size:min(11vw,16vh,158px);font-weight:600;letter-spacing:-.074em;line-height:1.06}
.site .hero h1 i{font:inherit;letter-spacing:inherit}.site .hero small{font:500 13px/1.4 inherit;letter-spacing:.08em;margin:0 0 15px}.site .hero small:before,.site .hero small:empty,.site .foot{display:none}
.site .hero p{color:#737377;font-size:clamp(19px,2.05vw,34px);letter-spacing:.02em;line-height:1.45;font-weight:450;max-width:85%}
.site .view,.site .view:hover{background:transparent;color:#06c;padding:7px 12px;margin:12px 0 0;gap:8px;font-size:18px}.site .view:hover{text-decoration:underline}.site .view b{font-size:26px}
.site .art,.design.open .art{width:100%;height:47%;position:absolute;inset:auto 0 0;transform:none;display:flex;justify-content:center;align-items:end;pointer-events:none}
.site .art:after{display:none}.site .art canvas{margin:0;width:100%;height:100%;display:block;transform-origin:bottom;transition:transform .9s ease-out}
.site .art.custom{bottom:1%;height:44%}.site .art img{max-height:100%;width:95%;height:100%;object-fit:contain}
.gallery4,.site .archive{width:min(94%,1300px);margin:0 auto}.gallery4{display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:26px 0 0}
.site .story{position:relative;min-height:370px;overflow:hidden;text-align:center;isolation:isolate;background:#f6f5f2;border-radius:26px;padding:40px 4%;display:flex;flex-direction:column;align-items:center;color:#1d1d1f}
.site .story:first-child{grid-column:1/-1;text-align:left;justify-content:center;align-items:start;padding-left:7%;min-height:clamp(350px,32vw,525px)}
.visual{position:absolute;inset:auto 0 0;height:55%;z-index:-1;transition:transform .75s}.story:first-child .visual{inset:auto -3% 0 auto;width:70%;height:83%;mask-image:linear-gradient(90deg,transparent,#000 28%)}
.story .visual canvas,.story .visual img{display:block;width:100%;height:100%;object-fit:cover;margin:0}.story:hover .visual{transform:scale(1.035)}.story:first-child .intro{max-width:43%}.story:first-child.pictured .visual{height:100%;width:59%;right:0}
.intro strong{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;font-size:clamp(30px,3.8vw,64px);line-height:1.25;letter-spacing:-.04em;margin:16px 0}.intro span{color:#06c;font-size:17px}
.site .archive{padding:72px 4% 40px;min-height:55vh;scroll-margin-top:56px}.site .archive h2{font:600 40px/1.2 inherit;letter-spacing:-.04em;font-family:inherit;font-weight:600;font-size:40px}.site .archive nav{gap:8px}.site .archive nav button{background:#f5f5f7}.site .archive nav button.on{background:#1d1d1f}
.site .line b{font-weight:500}.site button.line{border-color:#e8e8ed}.site main>button{font-size:17px;color:#06c}.site article{padding:0 5vw 12vh}.site article p{line-height:1.94;color:#303033}
.base4{border-top:1px solid #ddd;padding:30px 0;display:flex;justify-content:space-between;align-items:center;margin:0 auto;width:86%;font-size:14px}
.design.open .top{position:absolute;padding:0 5%}.design .cover{min-height:620px}.design .tools{z-index:12}
@media(max-width:760px){.site .top{height:52px;padding:0 5%}.site .menu{gap:16px;font-size:13px}.site .brand{gap:5px}.site .brand span{font-size:12px}.site .cover{height:83svh;min-height:540px}.site .hero{top:24%}.site .hero h1{font-size:min(19vw,11vh)}.site .hero p{font-size:18px}.site .view{font-size:16px}.site .art{height:40%}.site .art.custom{height:37%}.site .art canvas{width:133%;max-width:none;flex-shrink:0}.gallery4{display:block;padding-top:14px}.site .story,.site .story:first-child{width:100%;min-height:345px;margin-bottom:12px;border-radius:19px;align-items:center;justify-content:start;text-align:center;padding:28px 4%}.story:first-child .visual,.story:first-child.pictured .visual{width:100%;height:50%;right:0;mask-image:none}.story:first-child .intro{max-width:100%}.site .archive{padding:34px 3%}.site .archive h2{font-size:32px}.site .archive nav{gap:5px}.site .archive nav button{font-size:13px;padding:5px 10px}.intro strong{margin:7px 0;font-size:28px}}
.site .pair .story{grid-column:1/-1}</style>
<header><strong>何滨锜</strong><small id="mark">HEBINQI.COM</small></header><div id="msg" role="status"></div><main></main><footer><small>© BINQI HE</small></footer>
<script>
const own=location.pathname.startsWith('/admin'),root=document.querySelector('main'),msg=document.querySelector('#msg'),kinds=['随笔','作品','碎片','相册','轨迹','关于']
let key='',filter='全部',dirty=false
function el(tag,text='',p=root){let e=document.createElement(tag);e.textContent=text;p.append(e);return e}
function btn(t,f,p=root,c=''){let b=el('button',t,p);b.onclick=f;b.className=c;return b}
function reset(){root.replaceChildren();msg.textContent='';scrollTo(0,0)}
function flex(){let d=el('div');d.className='flex';return d}
async function api(id='',item){
 const h=own?{Authorization:'Bearer '+key}:{}
 const opt={headers:h}
 if(item){h['Content-Type']='application/json';opt.method='POST';opt.body=JSON.stringify(item)}
 let r=await fetch((own?'/api/manage':'/api/posts')+(id?'?id='+encodeURIComponent(id):''),opt)
 let data=await r.json().catch(()=>({}))
 if(!r.ok)throw Error(data.error||'未能读取或保存，请稍后重试')
 return data
}
window.onunhandledrejection=e=>msg.textContent=e.reason.message
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}}
function login(){
 reset();key='';document.querySelector('#mark').textContent='STUDIO / 01';let f=el('form');el('h2','编辑室',f);let a=el('input','',f);a.type='password';a.placeholder='管理员密钥';a.autocomplete='current-password';el('button','进入后台 →',f).className='on';btn('试用外观编辑器',()=>designer(true));f.onsubmit=e=>{e.preventDefault();key=a.value.trim();list()}
}
let figure=0
function glass(cv,mode){
 const W=cv.width=innerWidth<720?1050:2250,H=cv.height=710,ctx=cv.getContext('2d'),{sin,cos,exp,PI}=Math
 const img=ctx.createImageData(W,H),data=img.data
 let seed=137,rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
 for(let i=0;i<W;i++){
 let x=i/W,u=mode===1?1-x:x, a=.58-.19*cos(5.9*u-1.34)-.075*u,
 b=.63-.47*u+.17*sin(5.6*u-.9),c=.91-.55*u+.078*sin(6.8*u+.85),d=.94-.36*u-.12*sin(7*u-.25)
 const arcs=mode===2?[a,b+.07,c-.16]:[a,b,d,c]
 for(let l=0;l<arcs.length;l++){
 let top=arcs[l],cross=arcs[(l+arcs.length-1)%arcs.length]-top
 let tone=x*8+1.7*l,glow=.5+.5*cos(tone),width=.018+.055*glow
 for(let j=Math.max(0,Math.floor(top*H));j<H;j++){
 let y=j/H-top;if(y<0)continue
 let p=y/width,light=exp(-p*1.9),shine=exp(-((p-.37)**2)*22),rim=exp(-((p-.095)**2)*200)
 let streak=exp(-(((y-cross)*11)**2)),t=cos(tone+5*y),n=rand()*4
 let v=232+9*sin(10*y+tone*.62)-40*light+48*rim+26*shine-14*streak+11*cos(p*13)*light+n
 let warm=(9+21*shine+15*light)*t,blue=6+13*sin(10*u+2*l+6*p)*light
 let idx=4*(j*W+i),alpha=.86-.21*Math.min(1,y*3),old=data[idx+3]/255*(1-alpha)
 if(y<.0025)v+=22
 data[idx]=(old*data[idx]+alpha*(v+warm))/(alpha+old)
 data[idx+1]=(old*data[idx+1]+alpha*(v+2+3*sin(tone+12*p)*light))/(alpha+old)
 data[idx+2]=(old*data[idx+2]+alpha*(v+blue-warm*.55))/(alpha+old)
 data[idx+3]=255*(alpha+old)
 }
 }
 }
 ctx.putImageData(img,0,0)
}
function paper(panel){
 const canvas=el('canvas','',panel),g=canvas.getContext('2d')
 canvas.width=1400;canvas.height=680
 for(let j=0;j<56;j++){
 let v=j/55,y=170+v*320
 g.beginPath();g.moveTo(0,y+118);g.bezierCurveTo(520,y+70+v*140,580,y-280+v*350,1000,y-65-v*140);g.bezierCurveTo(1200,y+44-v*300,1330,y+30-v*235,1450,y+26-v*215);g.lineTo(1450,750);g.lineTo(0,750);g.closePath()
 let fill=g.createLinearGradient(0,0,1400,0);['#d5cfc6','#fffdf7','#e7e3db','#b6ada0','#faf9f6','#f6f5f0','#c5bfb6'].forEach((c,i)=>fill.addColorStop(i/6,c))
 g.shadowColor='#493a2a55';g.shadowBlur=10;g.shadowOffsetY=-3;g.fillStyle=fill;g.fill();g.shadowBlur=0;g.strokeStyle='#ffffffdf';g.lineWidth=2;g.stroke()
 }
}
function highlights(rows,target){
 if(!rows.length)return
 let group=document.createElement('div');group.className='gallery4';target.before(group)
 let selected=[];for(let r of rows)if(!selected.some(a=>a.kind===r.kind)&&selected.length<3)selected.push(r)
 if(selected.length===2)group.classList.add('pair')
 for(let x of selected){
 let card=btn('',async()=>read(await api(x.id)),group,'story')
 let art=el('div','',card);art.className='visual';paper(art)
 let info=el('div','',card);info.className='intro'
 el('small',x.kind+'　/　'+x.modified.slice(0,10),info)
 el('strong',x.title,info);el('span','阅读全文  ›',info)
 api(x.id).then(n=>{if(n.photo){art.replaceChildren();el('img','',art).src=n.photo;card.classList.add('pictured')}}).catch(()=>{})
 }
}
const defaults={brand:'何滨锜',name:'Binqi He',tag:'PERSONAL ARCHIVE　/　2026 —',desc:'随笔、作品与生活碎片',ink:'#1846ed',font:'classic',paper:'fog',logo:'',image:'',shape:0,size:100,readSize:18,rev:''}
async function appearance(data){
 const r=await fetch(data?'/api/manage/style':'/api/style',data?{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
 const a=await r.json()
 if(!r.ok)throw Error(a.error||'无法保存')
 return data?a:{...defaults,...a}
}
function applyStyle(s,shell){
 const get=q=>shell.querySelector(q),brand=get('.brand'),h=get('h1'),art=get('.art')
 let emblem=brand.querySelector('img')||el('img','',brand),caption=brand.querySelector('span')||el('span','',brand)
 caption.textContent=s.brand;emblem.hidden=!s.logo;brand.querySelector('svg').style.display=s.logo?'none':''
 if(s.logo&&emblem.getAttribute('src')!==s.logo)emblem.src=s.logo
 if(!s.logo)emblem.style.display='none';else emblem.style.display='block'
 let image=art.querySelector('img')||el('img','',art)
 image.hidden=!s.image;get('canvas').hidden=!!s.image;get('.controls').hidden=!!s.image;art.classList.toggle('custom',!!s.image)
 if(s.image&&image.getAttribute('src')!==s.image)image.src=s.image
 image.style.transform='scale('+s.size/100+')'
 get('.hero small').textContent=s.tag===defaults.tag?'':s.tag;get('.hero p').textContent=s.desc
 let split=s.name.lastIndexOf(' ')
 h.textContent=split>0?s.name.slice(0,split+1):s.name
 if(split>0)el('i',s.name.slice(split+1),h)
 let b=document.body;b.classList.toggle('book',s.font==='book');b.classList.toggle('sans',s.font==='sans')
 let palette={fog:['#f5f6f8','#e1e7f5'],paper:['#ffffff','#f9f9f9'],sand:['#faf6ee','#ecdcc2'],rose:['#fff6f6','#f6dedd']}[s.paper]
 for(let [k,v] of Object.entries({ink:s.ink,bg:palette[0],wash:palette[1],reading:s.readSize+'px'}))b.style.setProperty('--'+k,v)
 const fit=()=>{if(!h.isConnected)return;h.style.fontSize='';let limit=innerWidth<761?innerHeight*.135:innerHeight*.28
 let px=parseFloat(getComputedStyle(h).fontSize)
 while((h.scrollHeight>limit||h.scrollWidth>h.clientWidth+2)&&px>18){px*=.93;h.style.fontSize=px+'px'}}
 fit();window.onresize=fit
}
async function designer(trial=false){
 let saved=await appearance(),s={...saved},busy=false
 function build(){
 reset();document.body.className='site design open'
 const archive=landing(s),shell=root.querySelector('.cover')
 el('p','外观预览 · 这里不会显示私人内容',archive)
 let sample=el('article','',archive);el('h2','正文预览',sample);el('p','在这里查看字号与字体的效果。每个段落都保留你写下的换行。',sample)
 let panel=el('aside');panel.className='tools'
 const redraw=()=>applyStyle(s,shell)
 function toggle(hide){panel.hidden=hide;restore.hidden=!hide;document.body.classList.toggle('open',!hide);redraw();scrollTo(0,0)}
 let restore=btn('返回外观编辑',()=>toggle(false),root,'restore');restore.hidden=true
 let bar=el('div','',panel);bar.className='flex';el('b',trial?'外观试用':'网站外观',bar)
 btn('全屏预览',()=>toggle(true),bar)
 btn('退出',()=>{if(busy||dirty&&!confirm('放弃未发布的外观修改？'))return;dirty=false;document.body.className='';window.onresize=null;trial?login():list()},bar)
 el('small',trial?'试用只在本页显示。请先登录再制作正式版本。':'修改仅在预览中显示。发布后所有访客可见。',panel)
 function update(k,v){s[k]=v;dirty=true;redraw()}
 function field(k,label,opts,max){
 let l=el('label',label,panel),e=el(opts?'select':'input','',l)
 if(opts)for(let [v,t] of Object.entries(opts))el('option',t,e).value=v
 else if(k==='ink')e.type='color';else e.maxLength=max
 e.value=s[k];e.oninput=()=>{update(k,typeof s[k]==='number'?Number(e.value):e.value);if(k==='shape')shell.changeShape(s.shape)}
 }
 function upload(k,label,tip){
 el('h3',label,panel);el('small',tip,panel)
 let f=el('input','',panel);f.type='file';f.accept='image/png,image/webp,image/jpeg';f.setAttribute('aria-label',label)
 let note=el('small','',panel);note.className='note'
 f.onchange=async()=>{
 const file=f.files[0];if(!file||busy)return
 busy=true;note.textContent='处理图片中…'
 try{
 if(file.size>16000000)throw Error('请选择小于 16 MB 的图片')
 const img=await createImageBitmap(file),c=document.createElement('canvas')
 let ratio=Math.min(1,(k==='logo'?360:1400)/Math.max(img.width,img.height)),url
 for(let j=0;j<6;j++){
 c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio));c.getContext('2d').drawImage(img,0,0,c.width,c.height)
 url=c.toDataURL('image/webp',.92)
 if(url.length<(k==='logo'?180000:1000000))break
 ratio*=.75
 }
 img.close()
 if(url.length>(k==='logo'?180000:1000000))throw Error('请换一张更小的图片')
 update(k,url);note.textContent='已载入预览'
 }catch(err){note.textContent=err.message}finally{busy=false;f.value=''}
 }
 btn(k==='logo'?'恢复 BQ 标识':'恢复玻璃光影',()=>{update(k,'');note.textContent=''},panel)
 }
 upload('logo','左上角 Logo','建议用透明底方形 PNG。支持 PNG、JPEG、WebP。')
 upload('image','首页主视觉','可以再上传同一个 Logo 放大展示，也可换成照片。图片会压缩。')
 btn('用左上角 Logo 作主视觉',()=>s.logo?update('image',s.logo):alert('请先上传 Logo'),panel)
 field('size','主图大小',{70:'小',85:'中',100:'大'})
 field('shape','玻璃曲线（无主图时）',{0:'晨光',1:'镜像',2:'薄雾'})
 el('hr','',panel);el('h3','文字与版式',panel)
 field('brand','标识旁文字',null,12);field('name','首页大标题',null,25);field('tag','上方小标题',null,50);field('desc','一句介绍',null,50)
 field('font','字体',{classic:'经典混排',sans:'现代无衬线',book:'书刊衬线'})
 field('readSize','文章字号',{16:'16 px',18:'18 px',20:'20 px'})
 field('paper','背景',{fog:'雾蓝',paper:'纸白',sand:'暖沙',rose:'浅粉'})
 field('ink','强调色（标识与线条）')
 btn('撤销本次修改',()=>{if(!busy){s={...saved};dirty=false;build()}},panel)
 let end=el('div','',panel);end.className='flex'
 btn('预览正文',()=>{toggle(true);sample.scrollIntoView()},end)
 if(!trial)btn('发布外观',async()=>{
 if(busy)return
 if(!s.name.trim())return alert('请填写首页大标题')
 if(!confirm('将当前文字、样式和图片公开到 hebinqi.com？'))return
 busy=true
 try{let result=await appearance(s);dirty=false;location.href='/'}catch(e){alert(e.message);busy=false}
 },end,'hot')
 else el('small','试用不会保存',end)
 }
 build()
}
function landing(s){
 document.body.classList.add('site')
 let shell=el('section');shell.className='cover'
 shell.innerHTML='<div class="top"><div class="brand"><svg viewBox="0 0 48 40" fill="currentColor"><path fill-rule="evenodd" d="M2 3H18C32 3 32 17 25 19C35 23 29 37 18 37H2ZM10 10V16H17Q23 13 17 10ZM10 23V30H18Q25 26 18 23Z"/><path d="M29 8Q46 7 46 22Q45 32 40 33L46 39H36L29 30Q42 24 32 16Z"/></svg></div><div class="menu"></div></div><div class="hero"><small>PERSONAL ARCHIVE　/　2026 —</small><h1>Binqi <i>He</i></h1><p>随笔、作品与生活碎片</p><button class="view">浏览目录 <b>›</b></button></div><div class="art"><canvas aria-label="柔光玻璃"></canvas></div><div class="foot"><small>HEBINQI.COM</small><div class="controls"><small></small></div></div>'
 const find=s=>shell.querySelector(s),cv=find('canvas'),controls=find('.controls')
 shell.changeShape=i=>glass(cv,i);shell.changeShape(s.shape);applyStyle(s,shell)
 if(matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches){
 shell.onpointermove=e=>cv.style.transform='scale(1.04) translateX('+((e.clientX/innerWidth-.5)*3)+'%)'
 shell.onpointerleave=()=>cv.style.transform=''
 }
 let area=el('section');area.className='archive';el('h2','全部记录',area)
 function jump(t){let a=[...area.querySelectorAll('nav button')].find(b=>b.textContent===t);if(a)a.click();area.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
 find('.view').onclick=()=>jump('全部')
 for(let t of ['随笔','作品','相册','关于'])btn(t,()=>jump(t),find('.menu'))
 return area
}
async function list(){
 let rows=await api();reset()
 if(own){let bar=flex();el('h2','内容管理',bar);btn('外观',()=>designer(false),bar,'on');btn('退出',login,bar);btn('＋ 新建',()=>edit(),bar,'hot')}
 const target=own?root:landing(await appearance())
 if(!own){highlights(rows,target);let f=el('div');f.className='base4';el('small','© HEBINQI.COM',f);btn('回到顶部 ↑',()=>scrollTo(0,0),f)}
 let nav=el('nav','',target),search=own?el('input'):null,area=el('div','',target)
 function draw(){
 area.replaceChildren();nav.replaceChildren()
 for(let t of ['全部',...(own?['草稿','公开','私密','回收站']:kinds)])btn(t,()=>{filter=t;draw()},nav,t===filter?'on':'')
 let shown=rows.filter(x=>(filter==='全部'?x.state!=='回收站':x[own?'state':'kind']===filter)&&(!search||x.title.includes(search.value)))
 if(!shown.length)el('p',own?'这里还没有内容。点击「新建」开始写。':(filter==='全部'?(document.querySelector('.art.custom')?'暂无公开记录':'暂无公开记录'):'这个栏目还没有公开记录。'),area).className='empty'
 for(let x of shown){
 let b=btn('',async()=>{let n=await api(x.id);own?edit(n):read(n)},area,'line')
 el('time',x.modified.slice(0,10),b);el('b',x.title,b);el('small',x.kind+(own?' · '+x.state:' ↗'),b)
 }}
 if(search){search.placeholder='搜索标题';search.oninput=draw}
 draw()
}
function read(n,back=list){reset();btn('← 返回',back);let a=el('article');el('small',n.kind,a);el('h2',n.title,a);if(n.photo)el('img','',a).src=n.photo;el('p',n.body,a)}
function edit(n={kind:'随笔',title:'',body:'',photo:'',state:'草稿'}){
 reset();let bar=flex();btn('← 目录',()=>{if(!dirty||confirm('放弃未保存的编辑？')){dirty=false;list()}},bar)
 let sel=el('select','',bar);for(let k of kinds)el('option',k,sel);sel.value=n.kind
 let title=el('input');title.value=n.title;title.placeholder='标题';title.maxLength=150
 let body=el('textarea');body.value=n.body;body.placeholder='写正文…';body.maxLength=60000
 for(let e of [sel,title,body])e.oninput=()=>dirty=true
 let photo=n.photo,preview=el('img');preview.hidden=!photo;if(photo)preview.src=photo
 let file=el('input');file.type='file';file.accept='image/*'
 let actions=flex(),busy=false
 file.onchange=async()=>{let f=file.files[0];if(!f)return;busy=true;try{
 let im=await createImageBitmap(f),c=document.createElement('canvas'),s=Math.min(1,1024/Math.max(im.width,im.height));c.width=im.width*s;c.height=im.height*s;c.getContext('2d').drawImage(im,0,0,c.width,c.height);im.close();let data=c.toDataURL('image/jpeg',.73);if(data.length>850000)throw Error('请换一张更小的图片');photo=preview.src=data;preview.hidden=false;dirty=true
 }finally{busy=false}}
 btn('移除图片',()=>{photo='';preview.hidden=true;file.value='';dirty=true},actions)
 const record=()=>({...n,kind:sel.value,title:title.value.trim(),body:body.value,photo})
 btn('预览',()=>{if(busy)return;let v=record();read(v,()=>edit(v))},actions)
 el('p','当前状态 · '+n.state+'　保存为草稿或私密后，原公开版本也会下线。')
 let row=flex()
 for(let state of ['草稿','私密','公开',...(n.id?['回收站']:[])])btn(({草稿:'存草稿',私密:'仅自己',公开:'发布',回收站:'移入回收站'})[state],async()=>{
 if(busy)return;if(!title.value.trim())return title.focus()
 if((state==='公开'||state==='回收站'||n.state==='公开')&&!confirm('确认将此条内容设为「'+state+'」？'))return
 busy=true;try{await api('',{...record(),state});dirty=false;filter=state;await list();msg.textContent='已保存 · '+state}finally{busy=false}
 },row,state==='公开'?'hot':'')
}
own?(location.hash==='#try'?designer(true):login()):list()
</script></html>`;


