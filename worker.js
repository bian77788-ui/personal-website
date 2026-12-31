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
</style>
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
async function list(){
 let rows=await api();reset()
 if(own){let bar=flex();el('h2','内容管理',bar);btn('退出',login,bar);btn('＋ 新建',()=>edit(),bar,'hot')}
 else el('h1').innerHTML='Binqi He<span>✳</span>'
 let nav=el('nav'),search=own?el('input'):null,area=el('div')
 function draw(){
 area.replaceChildren();nav.replaceChildren()
 for(let t of ['全部',...(own?['草稿','公开','私密','回收站']:kinds)])btn(t,()=>{filter=t;draw()},nav,t===filter?'on':'')
 let shown=rows.filter(x=>(filter==='全部'?x.state!=='回收站':x[own?'state':'kind']===filter)&&(!search||x.title.includes(search.value)))
 if(!shown.length)el('small',own?'这里还没有内容。点击「新建」开始写。':'暂无公开内容',area)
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
