export default {
 async fetch(request, env) {
  const u=new URL(request.url), path=u.pathname, admin=path==='/admin'||path==='/admin/';
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
  const json=(x,status=200)=>Response.json(x,{status,headers});
  if(path==='/'||admin)return new Response(page,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','X-Robots-Tag':'noindex'}});
  const own=path==='/api/manage';
  if(!own&&path!=='/api/posts')return json({},404);
  if(own){
   if(!env.ADMIN_KEY||env.ADMIN_KEY.length<24)return json({error:'请先在 Cloudflare 设置至少 24 位的 ADMIN_KEY 密钥。'},503);
   const supplied=request.headers.get('Authorization')||'';
   const bytes=s=>new TextEncoder().encode(s), a=bytes(supplied), b=bytes('Bearer '+env.ADMIN_KEY);
   if(a.length!==b.length||!crypto.subtle.timingSafeEqual(a,b))return json({error:'管理密钥不正确'},401);
  }
  if(request.method!=='GET'&&!(own&&request.method==='POST'))return json({},405);
  const db=env.DB;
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
@media(max-width:760px){.cover{grid-template-rows:68px 1fr 74px;min-height:680px}.brand{gap:8px;font-size:14px}.brand svg{width:32px}.menu{gap:14px;font-size:13px}.site .menu button:last-child{padding:4px 11px}.hero{align-self:start;margin-top:4vh}.site h1{font-size:min(23vw,13vh);margin:14px 0}.hero p{font-size:13px}.site .view{margin-top:20px;padding:9px 17px;font-size:13px;gap:13px}.art{right:0;top:auto;bottom:10%;width:100%;height:46%;transform:none;display:grid;place-items:center}.art canvas{width:min(95vw,46svh);height:min(95vw,46svh);max-height:100%}.foot>small{font-size:10px}.controls small{font-size:10px;margin-right:2px}.site .controls button{width:34px;height:34px}.archive{padding-top:40px}.site .archive nav button{padding:6px 9px}.site .line{grid-template-columns:1fr auto}.site .line b{grid-row:2;grid-column:1/-1}.archive h2{font-size:42px}}</style>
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
 reset();key='';document.querySelector('#mark').textContent='STUDIO / 01';let f=el('form');el('h2','编辑室',f);let a=el('input','',f);a.type='password';a.placeholder='管理员密钥';a.autocomplete='current-password';el('button','进入后台 →',f).className='on';f.onsubmit=e=>{e.preventDefault();key=a.value.trim();list()}
}
let figure=0
function sculpture(canvas,mode){
 const {sin,cos,sqrt,PI,min,max,ceil,floor}=Math,N=canvas.width=canvas.height=innerWidth<700?620:880,ctx=canvas.getContext('2d'),img=ctx.createImageData(N,N),buf=img.data,z=new Float32Array(N*N),pts=[]
 let x0=10,x1=-10,y0=10,y1=-10,r=[.69,.64,.52][mode]
 for(let i=0;i<N*3;i++){
  const a=2*PI*i/(N*3),s=2+.8*cos(3*a)
  let x=s*cos(2*a),y=s*sin(2*a),h=1.12*sin(3*a)
  if(mode===1){x=2.05*sin(a);y=1.54*sin(2*a);h=1.06*cos(a)}
  if(mode===2){x=(2+.6*sin(5*a))*cos(a);y=(2+.6*sin(5*a))*sin(a);h=1.17*cos(5*a)}
  const t=[-.36,-.63,.19][mode],u=x*cos(t)-y*sin(t),v=x*sin(t)+y*cos(t)
  x=u;y=v*.89-h*.456;h=v*.456+h*.89
  pts.push([x,y,h]);x0=min(x0,x);x1=max(x1,x);y0=min(y0,y);y1=max(y1,y)
 }
 let k=N*.89/(max(x1-x0,y1-y0)+2*r),radius=k*r
 for(let [x,y,h] of pts){
  let X=N/2+k*(x-(x0+x1)/2),Y=N/2+k*(y-(y0+y1)/2),base=N+h*k
  for(let j=ceil(Y-radius);j<=Y+radius;j++){
   let q=radius*radius-(j-Y)**2,d=sqrt(q),end=X+d
   for(let i=ceil(X-d),idx=j*N+i;i<=end;i++,idx++){
    let val=base+sqrt(q-(i-X)**2);if(val>z[idx])z[idx]=val
   }
  }
 }
 const stops=[[0,4,10,40],[.11,7,27,109],[.27,23,65,230],[.43,68,123,255],[.51,161,205,255],[.535,250,254,255],[.55,79,134,254],[.68,10,45,208],[.78,3,11,63],[.81,131,169,255],[.86,235,252,255],[1,42,74,223]]
 for(let n=N;n<N*N-N;n++)if(z[n]){
  let a=(z[n-1]-z[n+1])*.5,b=(z[n-N]-z[n+N])*.5,c=1/sqrt(1+a*a+b*b);a*=c;b*=c
  let X=2*a*c,Y=2*b*c,Z=2*c*c-1,v=max(0,min(1,.46-.31*Y+.14*X+.18*Z+.09*sin(5*X+3*Y+Z)))
  let j=1;while(stops[j][0]<v)j++
  let A=stops[j-1],B=stops[j],f=(v-A[0])/(B[0]-A[0]),ao=1
  for(let step of [6,22,53,96])if(z[n-step*N]-z[n]>step*1.6)ao*=.83
  let rim=70*(1-c)**4,lit=.81+.17*c-.1*b+.12*(z[n]-N)/N
  for(let l=0;l<3;l++)buf[4*n+l]=((A[l+1]*(1-f)+B[l+1]*f)*lit+rim)*ao
  buf[4*n+3]=255
 }
 ctx.putImageData(img,0,0)
}
function landing(){
 document.body.classList.add('site')
 let shell=el('section');shell.className='cover'
 shell.innerHTML='<div class="top"><div class="brand"><svg viewBox="0 0 48 40" fill="currentColor"><path fill-rule="evenodd" d="M2 3H18C32 3 32 17 25 19C35 23 29 37 18 37H2ZM10 10V16H17Q23 13 17 10ZM10 23V30H18Q25 26 18 23Z"/><path d="M29 8Q46 7 46 22Q45 32 40 33L46 39H36L29 30Q42 24 32 16Z"/></svg>何滨锜</div><div class="menu"></div></div><div class="hero"><small>PERSONAL ARCHIVE　/　2026 —</small><h1>Binqi <i>He</i></h1><p>随笔、作品与生活碎片</p><button class="view">浏览目录 <b>↓</b></button></div><div class="art"><canvas aria-label="蓝色立体雕塑，点击切换"></canvas></div><div class="foot"><small>HEBINQI.COM</small><div class="controls"><small></small></div></div>'
 const find=s=>shell.querySelector(s),cv=find('canvas'),controls=find('.controls')
 function change(d){
 figure=(figure+d+3)%3;sculpture(cv,figure)
 find('.controls small').textContent='0'+(figure+1)+' / 03　'+['KNOT','LOOP','BLOOM'][figure]
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)cv.animate([{opacity:.45,scale:'.94',rotate:'-6deg'},{opacity:1,scale:'1',rotate:'0deg'}],{duration:580,easing:'ease-out'})
 }
 btn('←',()=>change(-1),controls).setAttribute('aria-label','上一个造型');btn('→',()=>change(1),controls).setAttribute('aria-label','下一个造型');cv.onclick=()=>change(1);change(0)
 if(matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches){
 shell.onpointermove=e=>cv.style.transform='perspective(900px) rotateY('+((e.clientX/innerWidth-.5)*24)+'deg) rotateX('+((.5-e.clientY/innerHeight)*18)+'deg)'
 shell.onpointerleave=()=>cv.style.transform=''
 }
 let area=el('section');area.className='archive';el('h2','Index',area)
 function jump(t){let a=[...area.querySelectorAll('nav button')].find(b=>b.textContent===t);if(a)a.click();area.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
 find('.view').onclick=()=>jump('全部')
 for(let t of ['随笔','作品','关于'])btn(t,()=>jump(t),find('.menu'))
 return area
}
async function list(){
 let rows=await api();reset()
 if(own){let bar=flex();el('h2','内容管理',bar);btn('退出',login,bar);btn('＋ 新建',()=>edit(),bar,'hot')}
 const target=own?root:landing()
 let nav=el('nav','',target),search=own?el('input'):null,area=el('div','',target)
 function draw(){
 area.replaceChildren();nav.replaceChildren()
 for(let t of ['全部',...(own?['草稿','公开','私密','回收站']:kinds)])btn(t,()=>{filter=t;draw()},nav,t===filter?'on':'')
 let shown=rows.filter(x=>(filter==='全部'?x.state!=='回收站':x[own?'state':'kind']===filter)&&(!search||x.title.includes(search.value)))
 if(!shown.length)el('p',own?'这里还没有内容。点击「新建」开始写。':(filter==='全部'?'第一期 · 形态研究　／　点击首页的箭头，浏览三件数字雕塑。':'这个栏目还没有公开记录。'),area).className='empty'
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
own?login():list()
</script></html>`;

