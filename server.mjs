import http from 'node:http';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const dataDir = join(root, 'data');
const uploadDir = join(root, 'uploads');
const dbPath = join(dataDir, 'db.json');
const args = process.argv.slice(2);
const arg = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const port = Number(arg('--port', process.env.PORT || 7100));
const host = arg('--host', process.env.HOST || '0.0.0.0');
const MAX_JSON = 1024 * 1024;
const MAX_UPLOAD = 10 * 1024 * 1024;
const allowedExt = new Set(['.pdf','.doc','.docx','.ppt','.pptx','.xls','.xlsx','.txt','.md','.png','.jpg','.jpeg','.webp','.zip']);
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.md':'text/markdown; charset=utf-8'};

const seedResources = [
  {id:'seed-r1',title:'高等数学期末复习提纲',category:'考试复习',tags:['高数','期末'],description:'按章节整理核心公式、典型题型和易错点，适合考前快速过一遍。',author:'林同学',date:'今天',icon:'∑',url:''},
  {id:'seed-r2',title:'数据结构课程笔记（含例题）',category:'课程笔记',tags:['数据结构','编程'],description:'从线性表到图，配有个人理解和代码示例。',author:'阿哲',date:'昨天',icon:'⌘',url:''},
  {id:'seed-r3',title:'英语六级高频词汇记忆卡',category:'语言学习',tags:['英语','六级'],description:'按主题分类的高频词和例句，附复习节奏建议。',author:'Mia',date:'2 天前',icon:'文',url:''},
  {id:'seed-r4',title:'Python 入门练习题 30 道',category:'编程开发',tags:['Python','编程'],description:'覆盖变量、循环、函数和基础数据处理，适合入门练习。',author:'小周',date:'3 天前',icon:'</>',url:''},
  {id:'seed-r5',title:'线性代数思维导图',category:'课程笔记',tags:['线代','考研'],description:'矩阵、向量空间与特征值的概念串联，复习时查找方便。',author:'雨桐',date:'4 天前',icon:'◇',url:''}
];
const seedProfiles = [
  {id:'sample-u1',name:'周予安',school:'大二 · 计算机科学',bio:'喜欢把复杂概念拆成小例子，一起刷题也可以。',tags:['高数','Python','考研'],canHelpWith:['Python基础','高数题型'],wantsHelpWith:['线性代数','英语口语'],avatar:'予',tone:'green',isSample:true},
  {id:'sample-u2',name:'陈一禾',school:'大三 · 数学与应用数学',bio:'最近在准备考研数学，想找固定时间互相讲题。',tags:['高数','线代','考研'],canHelpWith:['高数','线性代数'],wantsHelpWith:['英语六级','Python'],avatar:'禾',tone:'orange',isSample:true},
  {id:'sample-u3',name:'Mia 林',school:'大二 · 英语',bio:'喜欢用轻松的方式练口语，也在自学数据分析。',tags:['英语','六级','数据分析'],canHelpWith:['英语口语','六级词汇'],wantsHelpWith:['Python','统计学'],avatar:'M',tone:'lilac',isSample:true},
  {id:'sample-u4',name:'赵可',school:'大三 · 软件工程',bio:'在做课程项目，愿意交流前端和项目协作经验。',tags:['Python','编程','考研'],canHelpWith:['前端入门','Python'],wantsHelpWith:['高数','英语口语'],avatar:'可',tone:'blue',isSample:true},
  {id:'sample-u5',name:'许知夏',school:'大一 · 电子信息',bio:'刚开始学编程，想和同学结伴坚持每周练习。',tags:['编程','高数','Python'],canHelpWith:['笔记整理','学习打卡'],wantsHelpWith:['Python基础','线性代数'],avatar:'夏',tone:'pink',isSample:true},
  {id:'sample-u6',name:'林深',school:'大四 · 自动化',bio:'正在准备升学面试，可以互相模拟提问和复盘。',tags:['考研','线代','英语'],canHelpWith:['考研规划','线代'],wantsHelpWith:['英语口语','高数'],avatar:'深',tone:'gold',isSample:true}
];
const hoursAgo = h => new Date(Date.now() - h * 3600e3).toISOString();
const postCategories = ['学习经验','日常交流'];
const seedPosts = [
  {id:'seed-post-1',category:'学习经验',title:'错题本别抄题了，试试「三栏复盘法」',authorId:'sample-u2',author:'陈一禾',authorSchool:'大三 · 数学与应用数学',avatar:'禾',createdAt:hoursAgo(3),content:`以前整理错题，就是把题目和答案抄一遍。抄完很有成就感，下次遇到同类题照样卡住。

后来改成三栏：左边写这道题当时错在哪（审题、概念、计算，还是思路没打开），中间写正确的第一步该怎么想，右边留空，过三天自己出两道同类题填进去。

变化最大的是第一栏。写清楚错因之后会发现，真正的问题往往只有三四类，而不是「我高数不好」这么笼统。复习时直接按错因翻，比按章节翻快很多。

坚持了一学期，期末前只翻了两遍错题本，比之前刷三套卷子踏实。`,comments:[
    {id:'seed-c-1-1',authorId:'sample-u1',author:'周予安',avatar:'予',content:'第一栏真的有用。我之前也是抄答案，抄完就忘，还安慰自己「整理过了」。',createdAt:hoursAgo(2)},
    {id:'seed-c-1-2',authorId:'sample-u5',author:'许知夏',avatar:'夏',content:'请问右边那两道同类题是自己找，还是让 AI 出？',createdAt:hoursAgo(1)},
    {id:'seed-c-1-3',authorId:'sample-u2',author:'陈一禾',avatar:'禾',content:'先自己出一遍，卡住了再让 AI 补两道。自己出题的过程其实比做题更接近考试。',createdAt:hoursAgo(1)}
  ]},
  {id:'seed-post-2',category:'日常交流',title:'图书馆四楼靠窗那一排，被我蹲成了固定据点',authorId:'sample-u5',author:'许知夏',authorSchool:'大一 · 电子信息',avatar:'夏',createdAt:hoursAgo(9),content:`早上七点半到，能抢到最里面那个位置，阳光刚好落在桌面右上角，不刺眼。

最近发现一个规律：只要先把手机放进包里拉上拉链，前四十分钟的效率会高得离谱；一旦中途拿出来看一眼消息，再进入状态就要二十分钟。

有没有同校的，想组个「上午不看手机」的小队，每天在评论区打卡就行。`,comments:[
    {id:'seed-c-2-1',authorId:'sample-u6',author:'林深',avatar:'深',content:'打卡 +1。今天上午只看了两次，比昨天少一半。',createdAt:hoursAgo(7)},
    {id:'seed-c-2-2',authorId:'sample-u3',author:'Mia 林',avatar:'M',content:'靠窗的位置确实有魔法。我那边下午三点会有光斑，特别适合发呆（不是）。',createdAt:hoursAgo(6)}
  ]},
  {id:'seed-post-3',category:'学习经验',title:'背单词别再从 A 开始了：我用了两个月的场景串记',authorId:'sample-u3',author:'Mia 林',authorSchool:'大二 · 英语',avatar:'M',createdAt:hoursAgo(26),content:`六级词汇书翻到 abandon 就放弃，大概是很多人的共同记忆。

我现在的做法是不按字母表，按场景串：把一组词放进同一个画面里。比如点单场景——menu、recommend、portion、refill、split the bill，一次记五个，还能顺便练口语。

每天只做两件事：早上花五分钟回忆昨天的画面，晚上花十分钟给今天这组词编一个新场景。两个月下来，阅读里遇到生词的第一反应不再是「没见过」，而是「好像在哪个场景里出现过」。

缺点是拼写还是容易错，所以我另外开了一列，只记拼写易错的词。`,comments:[
    {id:'seed-c-3-1',authorId:'sample-u2',author:'陈一禾',avatar:'禾',content:'这个思路对写作也有用——词是按场景调出来的，不是按字母回忆出来的。',createdAt:hoursAgo(20)},
    {id:'seed-c-3-2',authorId:'sample-u4',author:'赵可',avatar:'可',content:'求一个你常用的场景清单，想直接抄作业。',createdAt:hoursAgo(18)}
  ]},
  {id:'seed-post-4',category:'日常交流',title:'考研倒计时 40 天，说说我现在每天的节奏',authorId:'sample-u6',author:'林深',authorSchool:'大四 · 自动化',avatar:'深',createdAt:hoursAgo(50),content:`7:30 起床，8:00 到自习室，先做一套数学选择填空，限时 45 分钟。

上午剩下的时间全部给专业课，因为上午脑子最清醒。下午两点到四点英语，四点到六点政治。晚上七点半到十点复盘：只看错题和没弄懂的点，不碰新内容。

十点之后不回宿舍，在操场走两圈，把今天卡住的那道题在脑子里讲一遍。讲得通就过，讲不通记下来，第二天问人。

焦虑肯定有，但把它拆成「今天这一步有没有做完」，就没那么吓人了。`,comments:[
    {id:'seed-c-4-1',authorId:'sample-u1',author:'周予安',avatar:'予',content:'晚上走两圈讲题这个方法我收了，比躺着刷手机强。',createdAt:hoursAgo(40)},
    {id:'seed-c-4-2',authorId:'sample-u5',author:'许知夏',avatar:'夏',content:'看到这个节奏，突然没那么慌了。谢谢。',createdAt:hoursAgo(36)}
  ]}
];

await mkdir(dataDir, {recursive:true});
await mkdir(uploadDir, {recursive:true});
if (!existsSync(dbPath)) await writeFile(dbPath, JSON.stringify({users:[],sessions:{},resources:seedResources,requests:[],chats:{},posts:seedPosts}, null, 2));
let db = JSON.parse(await readFile(dbPath,'utf8'));
db = {users:[],sessions:{},resources:seedResources,requests:[],chats:{},posts:seedPosts,...db};
let saveQueue = Promise.resolve();
function persist() {
  saveQueue = saveQueue.then(async()=>{const temp = `${dbPath}.${process.pid}.tmp`;await writeFile(temp,JSON.stringify(db,null,2));await rename(temp,dbPath);});
  return saveQueue;
}
function json(res,status,payload) { res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(payload)); }
function fail(res,status,message) { json(res,status,{error:message}); }
async function bodyBuffer(req,limit=MAX_JSON) {
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>limit)throw Object.assign(new Error('上传内容过大。'),{status:413});chunks.push(chunk);}
  return Buffer.concat(chunks);
}
async function bodyJson(req) { const b=await bodyBuffer(req);try{return JSON.parse(b.toString('utf8'));}catch{throw Object.assign(new Error('请求数据格式不正确。'),{status:400});} }
const hashPassword=(password,salt)=>scryptSync(password,salt,64).toString('hex');
function publicUser(user) { return {id:user.id,username:user.username,name:user.name,profile:user.profile||{tags:[],goal:'',weakness:''}}; }
function auth(req) {
  const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');const session=db.sessions[token];
  if(!session||session.expiresAt<Date.now())return null;
  return db.users.find(u=>u.id===session.userId)||null;
}
function requireUser(req,res) { const user=auth(req);if(!user)fail(res,401,'请先登录。');return user; }
function cleanTags(value) { return Array.isArray(value)?[...new Set(value.map(String).map(v=>v.trim()).filter(Boolean).slice(0,8))]:[]; }
function parseMultipart(buffer,boundary) {
  const marker=Buffer.from(`--${boundary}`), parts=[];let pos=buffer.indexOf(marker);
  while(pos!==-1){pos+=marker.length;if(buffer[pos]===45&&buffer[pos+1]===45)break;if(buffer[pos]===13&&buffer[pos+1]===10)pos+=2;const end=buffer.indexOf(Buffer.from(`\r\n--${boundary}`),pos);if(end<0)break;const raw=buffer.subarray(pos,end),split=raw.indexOf(Buffer.from('\r\n\r\n'));if(split>=0){const headers=raw.subarray(0,split).toString('utf8'),value=raw.subarray(split+4);const name=headers.match(/name="([^"]*)"/i)?.[1];const filename=headers.match(/filename="([^"]*)"/i)?.[1];if(name)parts.push({name,filename,headers,value});}pos=end+2;}
  return parts;
}
function publicPost(post, withComments = false) {
  const { comments = [], ...rest } = post;
  return { ...rest, commentCount: comments.length, ...(withComments ? { comments } : {}) };
}
function matchProfiles(user) {
  const my=user.profile||{tags:[],goal:'',weakness:''};const others=[...seedProfiles,...db.users.filter(u=>u.id!==user.id).map(u=>({id:u.id,name:u.name,school:u.profile?.school||'学习伙伴',bio:u.profile?.bio||`正在学习：${(u.profile?.tags||[]).join('、')||'探索中'}`,tags:u.profile?.tags||[],canHelpWith:u.profile?.canHelpWith||[],wantsHelpWith:u.profile?.wantsHelpWith||[],avatar:u.name.slice(0,1),tone:'green',isSample:false}))];
  const contains=(a,b)=>String(a||'').toLowerCase().includes(String(b||'').toLowerCase())||String(b||'').toLowerCase().includes(String(a||'').toLowerCase());
  return others.map(p=>{const shared=(p.tags||[]).filter(t=>(my.tags||[]).includes(t));const canTeachMe=(p.canHelpWith||[]).filter(t=>(my.tags||[]).some(x=>contains(x,t))||(my.weakness&&contains(my.weakness,t)));const iCanTeach=(p.wantsHelpWith||[]).filter(t=>(my.tags||[]).some(x=>contains(x,t)));const score=shared.length*2+canTeachMe.length*3+iCanTeach.length*2;return {...p,score,shared,canTeachMe,iCanTeach};}).sort((a,b)=>b.score-a.score).map((p,i)=>({...p,pct:Math.min(96,58+p.score*6-i*3)}));
}

const server=http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');const pathname=decodeURIComponent(url.pathname);const method=req.method||'GET';
    if(pathname.startsWith('/api/')){
      if(method==='GET'&&pathname==='/api/health')return json(res,200,{ok:true,users:db.users.length,resources:db.resources.length});
      if(method==='POST'&&pathname==='/api/auth/register'){
        const data=await bodyJson(req);const username=String(data.username||'').trim();const password=String(data.password||'');
        if(username.length<2||username.length>32||password.length<4||password.length>128)return fail(res,400,'用户名需 2–32 个字符，密码需至少 4 位。');
        if(db.users.some(u=>u.username.toLowerCase()===username.toLowerCase()))return fail(res,409,'这个用户名已注册。');
        const salt=randomBytes(16).toString('hex');const user={id:randomUUID(),username,name:username,salt,passwordHash:hashPassword(password,salt),createdAt:new Date().toISOString(),profile:{tags:[],goal:'',weakness:'',school:'',bio:'',canHelpWith:[],wantsHelpWith:[]}};db.users.push(user);
        const token=randomBytes(32).toString('hex');db.sessions[token]={userId:user.id,expiresAt:Date.now()+7*86400000};await persist();return json(res,201,{token,user:publicUser(user)});
      }
      if(method==='POST'&&pathname==='/api/auth/login'){
        const data=await bodyJson(req);const username=String(data.username||'').trim();const password=String(data.password||'');const user=db.users.find(u=>u.username.toLowerCase()===username.toLowerCase());
        if(!user||!timingSafeEqual(Buffer.from(hashPassword(password,user.salt),'hex'),Buffer.from(user.passwordHash,'hex')))return fail(res,401,'用户名或密码不正确。');
        const token=randomBytes(32).toString('hex');db.sessions[token]={userId:user.id,expiresAt:Date.now()+7*86400000};await persist();return json(res,200,{token,user:publicUser(user)});
      }
      if(method==='POST'&&pathname==='/api/auth/logout'){const user=requireUser(req,res);if(!user)return;const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');delete db.sessions[token];await persist();return json(res,200,{ok:true});}
      if(method==='GET'&&pathname==='/api/me'){const user=requireUser(req,res);if(!user)return;return json(res,200,{user:publicUser(user)});}
      if(pathname==='/api/resources'&&method==='GET')return json(res,200,{resources:db.resources});
      if(pathname==='/api/resources'&&method==='POST'){
        const user=requireUser(req,res);if(!user)return;const contentType=req.headers['content-type']||'';let data={},file=null;
        if(contentType.includes('multipart/form-data')){const boundary=contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);if(!boundary)return fail(res,400,'缺少上传边界。');const raw=await bodyBuffer(req,MAX_UPLOAD+1024*1024);for(const p of parseMultipart(raw,boundary[1]||boundary[2])){if(p.filename){if(p.filename){const original=Buffer.from(p.filename,'latin1').toString('utf8');const ext=extname(original).toLowerCase();if(!allowedExt.has(ext))return fail(res,415,'暂不支持这种文件类型。');if(p.value.length>MAX_UPLOAD)return fail(res,413,'单个文件不能超过 10 MB。');file={original,ext,data:p.value};}}else data[p.name]=p.value.toString('utf8');}}
        else data=await bodyJson(req);
        const title=String(data.title||'').trim();if(!title||title.length>120)return fail(res,400,'资料名称必填且不能超过 120 个字符。');
        let fileUrl='';let fileName='';if(file){fileName=`${randomUUID()}${file.ext}`;await writeFile(join(uploadDir,fileName),file.data,{flag:'wx'});fileUrl=`/api/files/${fileName}`;}
        const item={id:randomUUID(),title,category:String(data.category||'其他').slice(0,40),tags:cleanTags(String(data.tags||'').split(/[,，]/)),description:String(data.description||'').slice(0,1000),author:user.name,date:new Date().toLocaleDateString('zh-CN'),icon:file?'▣':'▤',url:fileUrl||String(data.url||''),fileName:file?.original||'' ,ownerId:user.id,createdAt:new Date().toISOString()};db.resources.unshift(item);await persist();return json(res,201,{resource:item});
      }
      if(pathname.startsWith('/api/files/')&&method==='GET'){
        const name=pathname.slice('/api/files/'.length);if(!/^[a-f0-9-]+\.[a-z0-9]+$/i.test(name))return fail(res,400,'文件名无效。');const data=await readFile(join(uploadDir,name));const meta=db.resources.find(r=>r.url===`/api/files/${name}`);const downloadName=String(meta?.fileName||name).replace(/[\r\n"\\]/g,'_');res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':data.length,'Content-Disposition':`attachment; filename="${encodeURIComponent(downloadName)}"`,'X-Content-Type-Options':'nosniff'});return res.end(data);
      }
      if(pathname==='/api/profile'&&method==='GET'){const user=requireUser(req,res);if(!user)return;return json(res,200,{profile:user.profile||{tags:[],goal:'',weakness:''}});}
      if(pathname==='/api/profile'&&method==='PUT'){const user=requireUser(req,res);if(!user)return;const data=await bodyJson(req);user.profile={...user.profile,tags:cleanTags(data.tags),goal:String(data.goal||'').slice(0,200),weakness:String(data.weakness||'').slice(0,200),school:String(data.school||'').slice(0,100),bio:String(data.bio||'').slice(0,500),canHelpWith:cleanTags(data.canHelpWith),wantsHelpWith:cleanTags(data.wantsHelpWith)};await persist();return json(res,200,{profile:user.profile});}
      if(pathname==='/api/matches'&&method==='GET'){const user=requireUser(req,res);if(!user)return;return json(res,200,{matches:matchProfiles(user)});}
      if(pathname==='/api/requests'&&method==='GET'){const user=requireUser(req,res);if(!user)return;return json(res,200,{requests:db.requests.filter(r=>r.fromId===user.id||r.toId===user.id)});}
      if(pathname==='/api/requests'&&method==='POST'){const user=requireUser(req,res);if(!user)return;const data=await bodyJson(req);const to=db.users.find(u=>u.id===data.toId);const sample=seedProfiles.find(p=>p.id===data.toId);if(!to&&!sample)return fail(res,404,'没有找到这位学习伙伴。');const item={id:randomUUID(),fromId:user.id,from:user.name,toId:data.toId,to:to?.name||sample?.name,message:String(data.message||'').slice(0,1000),date:new Date().toISOString(),status:'pending'};db.requests.unshift(item);await persist();return json(res,201,{request:item});}
      if(pathname==='/api/chat'&&method==='GET'){const user=requireUser(req,res);if(!user)return;return json(res,200,{messages:db.chats[user.id]||[]});}
      if(pathname==='/api/chat'&&method==='PUT'){const user=requireUser(req,res);if(!user)return;const data=await bodyJson(req);if(!Array.isArray(data.messages)||data.messages.length>500)return fail(res,400,'聊天记录格式不正确。');db.chats[user.id]=data.messages.slice(-500).map(m=>({role:m.role==='user'?'user':'assistant',content:String(m.content||'').slice(0,12000),time:String(m.time||'')}));await persist();return json(res,200,{ok:true});}
      if(pathname==='/api/posts'&&method==='GET')return json(res,200,{posts:db.posts.slice().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).map(p=>publicPost(p))});
      if(pathname==='/api/posts'&&method==='POST'){const user=requireUser(req,res);if(!user)return;const data=await bodyJson(req);const title=String(data.title||'').trim(),content=String(data.content||'').trim(),category=postCategories.includes(data.category)?data.category:'学习经验';if(!title||title.length>80)return fail(res,400,'标题需在 1–80 个字符之间。');if(!content||content.length>5000)return fail(res,400,'正文需在 1–5000 个字符之间。');const item={id:randomUUID(),category,title,content,authorId:user.id,author:user.name,authorSchool:String(user.profile?.school||'').slice(0,100),avatar:user.name.slice(0,1),createdAt:new Date().toISOString(),comments:[]};db.posts.unshift(item);await persist();return json(res,201,{post:publicPost(item,true)});}
      const postPath=pathname.match(/^\/api\/posts\/([A-Za-z0-9-]{1,64})$/);
      if(postPath&&method==='GET'){const post=db.posts.find(p=>p.id===postPath[1]);if(!post)return fail(res,404,'这个帖子不存在或已被删除。');return json(res,200,{post:publicPost(post,true)});}
      if(postPath&&method==='DELETE'){const user=requireUser(req,res);if(!user)return;const post=db.posts.find(p=>p.id===postPath[1]);if(!post)return fail(res,404,'这个帖子不存在或已被删除。');if(post.authorId!==user.id)return fail(res,403,'只能删除自己发布的帖子。');db.posts=db.posts.filter(p=>p.id!==post.id);await persist();return json(res,200,{ok:true});}
      const commentsPath=pathname.match(/^\/api\/posts\/([A-Za-z0-9-]{1,64})\/comments$/);
      if(commentsPath&&method==='POST'){const user=requireUser(req,res);if(!user)return;const post=db.posts.find(p=>p.id===commentsPath[1]);if(!post)return fail(res,404,'这个帖子不存在或已被删除。');const data=await bodyJson(req);const content=String(data.content||'').trim();if(!content||content.length>800)return fail(res,400,'评论需在 1–800 个字符之间。');if((post.comments||[]).length>=300)return fail(res,400,'这个帖子的评论已经很多了，欢迎另开一帖继续聊。');const comment={id:randomUUID(),authorId:user.id,author:user.name,avatar:user.name.slice(0,1),content,createdAt:new Date().toISOString()};post.comments.push(comment);await persist();return json(res,201,{comment});}
      const commentPath=pathname.match(/^\/api\/posts\/([A-Za-z0-9-]{1,64})\/comments\/([A-Za-z0-9-]{1,64})$/);
      if(commentPath&&method==='DELETE'){const user=requireUser(req,res);if(!user)return;const post=db.posts.find(p=>p.id===commentPath[1]);if(!post)return fail(res,404,'这个帖子不存在或已被删除。');const comment=post.comments.find(c=>c.id===commentPath[2]);if(!comment)return fail(res,404,'这条评论已经被删除了。');if(comment.authorId!==user.id&&post.authorId!==user.id)return fail(res,403,'只能删除自己的评论。');post.comments=post.comments.filter(c=>c.id!==comment.id);await persist();return json(res,200,{ok:true});}
      return fail(res,404,'没有这个 API 路径。');
    }
    if(pathname==='/favicon.ico'){res.writeHead(204);return res.end();}
    if(pathname.startsWith('/data/')||pathname.includes('..'))return fail(res,404,'Not Found');
    const requestPath=pathname==='/'?'/index.html':pathname;const file=normalize(join(root,requestPath));if(!file.startsWith(root))return fail(res,403,'Forbidden');const content=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});return res.end(content);
  } catch(error) {
    const status=error.status|| (error.code==='ENOENT'?404:500);
    if(status===404)return fail(res,404,'找不到请求的内容。');
    if(!res.headersSent)return fail(res,status,status===413?'请求内容过大。':'服务器暂时无法处理请求。');
    res.destroy();
  }
});
server.listen(port,host,()=>console.log(`同学搭子共享服务运行于 http://${host}:${port}/`));
