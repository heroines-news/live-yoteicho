// 保存はこれまでと同じ場所。試作品で選んだ推しなどは、まだ何も保存していない項目だけ引き継ぐ
const LS={getItem:k=>{try{const v=localStorage.getItem(k);return v!==null?v:localStorage.getItem("proto:"+k);}catch(e){return null;}},setItem:(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}},removeItem:k=>{try{localStorage.removeItem(k);}catch(e){}}};

const DATA = window.__DATA__;
// 販売の「開始」は別の欄（ks）で届く。締切と取りちがえないよう印（s）を付けて一緒に並べ、「から」「まで」を分けて出す（2026-12-28）
DATA.events.forEach(e=>{ if(e.ks) e.k=(e.k||[]).concat(e.ks.map(t=>({...t,s:1}))).sort((x,y)=>x.u<y.u?-1:1); });
const kma=t=>t.s?"から":"まで";
// 終わったライブ（past.json）を前につなげる。e.past=1 の印つき（2026-12-20 そうたさんの指示：全グループの過去の予定も見られるように）
if(window.__PAST__&&Array.isArray(window.__PAST__.events)){ const have=new Set(DATA.events.map(e=>e.g+"|"+e.d+"|"+e.t));
  DATA.events=window.__PAST__.events.filter(e=>!have.has(e.g+"|"+e.d+"|"+e.t)).map(e=>Object.assign(e,{past:1})).concat(DATA.events); }
// 今日の日付は、開いたときの日本の日付にする（データの日付に固定しない）
const TODAY = (()=>{ try{ return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()); }
  catch(e){ const d=new Date(Date.now()+9*3600e3); return d.toISOString().slice(0,10); } })();
const WD = ["日","月","火","水","木","金","土"];
const SHORT = {"のんふぃく！":"のんふぃく","アキシブproject":"アキシブ","ヒロインズ研究生大阪":"研究生大阪","ヒロインズ研究生":"研究生","Pastel Closet":"パスクロ","夜光性アミューズ":"よるあみ","ナナコロビヤオキ":"ナナコロ","テンシンランマン":"テンラン","パラレルサイダー":"パラサイ","ポンコツコンポ":"ポンコツ","なう♡すとれーじ":"なうすと","ZUTTOMOTTO":"ずっとも","ハルカエコー":"ハルカ","ラストシーン":"ラスシ","ドレスコード":"ドレコ","GILTY×GILTY":"ギルギル","AdamLilith":"アダムス","CAL&RES":"コーレス","パラディーク":"パラディ","ウメコマチ":"ウメコ","フルコース":"フルコ","HEROINES":"主催"};
const short = g => SHORT[g] || g;
const PALETTE = ["#ff2aa0","#9b3cf0","#ff8a00","#0096c7","#1a9e5c","#e8436b","#4f5bd5","#c2410c","#0e8f8a","#b43fd1","#d4a000","#6b7280"];
const COLORS = {}; DATA.groups.forEach((g,i)=>COLORS[g]=PALETTE[i%PALETTE.length]);
const color = g => COLORS[g] || "#6b7280";

// 日付は文字列（YYYY-MM-DD）のまま計算する（時差でずれないように）
const parse = s => { const [y,m,d] = s.split("-").map(Number); return {y,m,d}; };
const fmt = (y,m,d) => `${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
const addDays = (s,n) => { const p=parse(s); const t=new Date(Date.UTC(p.y,p.m-1,p.d+n)); return fmt(t.getUTCFullYear(),t.getUTCMonth()+1,t.getUTCDate()); };
const dow = s => { const p=parse(s); return new Date(Date.UTC(p.y,p.m-1,p.d)).getUTCDay(); };
const md = s => { const p=parse(s); return `${p.m}/${p.d}`; };
const guard = s => String(s).replace(/カード番号/g,"カードの番号").replace(/暗証番号/g,"暗証の番号").replace(/パスワード/g,"パス・ワード");
const esc = s => guard(String(s)).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

let view="today", tab="my", sel=TODAY;
let selGo=TODAY, curGo=(()=>{const t=parse(TODAY);return {y:t.y,m:t.m};})();  // 行く予定のカレンダー
let mapSpan="month", mapCity="";
const MAP_Z=[1,1.6,2.4,3.4,4.6]; let mapZ=0, mapScroll=null;  // 地図だけの拡大（ボタンと2本指で）  // 地図: 期間と選んだ都市
let fmode="all", pick=new Set();  // 表示するグループ: all=すべて / oshi=推しだけ / pick=選んだグループ
try{ pick=new Set(JSON.parse(LS.getItem("pick")||"[]")); }catch(e){}
const ZOOMS=[1,1.3,1.6,2]; let zi=0; try{ zi=Math.min(ZOOMS.length-1,Math.max(0,+(LS.getItem("zoom")||0))); }catch(e){}
let cur=(()=>{const t=parse(TODAY);return {y:t.y,m:t.m};})();  // 「1か月」で表示中の月
let oshi=new Set(), notify={day:true,prev:true,ticket:true,newev:true,detail:true}, going=new Set(), watch=new Set();
try{ oshi=new Set(JSON.parse(LS.getItem("oshi")||"[]")); notify=Object.assign(notify, JSON.parse(LS.getItem("notify")||"{}"));
     going=new Set(JSON.parse(LS.getItem("going")||"[]")); watch=new Set(JSON.parse(LS.getItem("watch")||"[]")); }catch(e){}
const save=()=>{ try{ LS.setItem("oshi",JSON.stringify([...oshi])); LS.setItem("notify",JSON.stringify(notify));
     LS.setItem("going",JSON.stringify([...going])); LS.setItem("watch",JSON.stringify([...watch])); }catch(e){} queueCloud(); };
const key = e => `${e.g}|${e.d}|${e.t}`;

const pool = () => DATA.events.filter(e => fmode==="all" || (fmode==="oshi" ? oshi.has(e.g) : pick.has(e.g)));
const between = (lo,hi) => pool().filter(e => e.d>=lo && e.d<=hi);

function evCard(e){
  const t=e.tm[0]||""; const [s,en]=t.split("-");
  return `<button type="button" class="ev" data-i="${DATA.events.indexOf(e)}"><div class="bar" style="background:${color(e.g)}"></div>
    <div class="tm">${s?esc(s):"時間<br>未定"}${en?`<small>〜${esc(en)}</small>`:""}</div>
    <div class="info"><div class="g" style="color:${color(e.g)}">${esc(e.g)}${e.u?'<span class="tent">未確定</span>':''}${going.has(key(e))?'<span class="mk go">✓ 行く</span>':''}${watch.has(key(e))?'<span class="mk wt">★ 注目</span>':''}${e.k.length?'<span class="mk tk">🎫 申込情報あり</span>':''}</div><div class="t">${esc(e.t)}</div>${e.v?`<div class="v">📍 ${esc(e.v)}</div>`:""}${(e.up||[]).length?`<div class="upd">📝 ${e.up[e.up.length-1].from?`「${esc(e.up[e.up.length-1].from)}」から`:""}詳細が出ました</div>`:""}</div></button>`;
}
function dayBlocks(evs){
  if(!evs.length) return `<div class="empty">${fmode==="oshi"&&!oshi.size?"マイページから推しグループを選んでください":fmode==="pick"&&!pick.size?"「グループを選ぶ」から見たいグループを選んでください":"この期間の予定はありません"}</div>`;
  const by={}; evs.forEach(e=>(by[e.d]=by[e.d]||[]).push(e));
  return Object.keys(by).sort().map(d=>`<section class="day"><div class="dayh"><b>${md(d)}(${WD[dow(d)]})</b>${d===TODAY?'<span class="badge">今日</span>':''}<span>${by[d].length}件</span></div>${by[d].map(evCard).join("")}</section>`).join("");
}
function monthCal(y,m,nav,evsIn,kind){
  const first=fmt(y,m,1); const start=dow(first);
  const days=new Date(Date.UTC(y,m,0)).getUTCDate();
  const go=kind==="go"; const selD=go?selGo:sel;
  const evs=evsIn?evsIn.filter(e=>e.d>=fmt(y,m,1)&&e.d<=fmt(y,m,days)):between(fmt(y,m,1),fmt(y,m,days));
  const by={}; evs.forEach(e=>{ (by[e.d]=by[e.d]||[]); if(!by[e.d].some(x=>x.g===e.g)) by[e.d].push(e); });
  let cells="";
  for(let i=0;i<start;i++) cells+=`<div class="cell blank"></div>`;
  for(let d=1; d<=days; d++){
    const ds=fmt(y,m,d); const list=by[ds]||[];
    const labs=list.slice(0,3).map(e=>`<span class="lab ${e.u?'u':''}${labLat(e.g)}" style="background:${color(e.g)}${labFit(e.g)}">${going.has(key(e))&&!go?"✓":""}${esc(short(e.g))}</span>`).join("");
    const more=list.length>3?`<span class="more">+${list.length-3}</span>`:"";
    cells+=`<button type="button" class="cell ${ds===TODAY?'today':''} ${ds<TODAY?'past':''} ${ds===selD?'sel':''}" ${go?'data-gd':'data-d'}="${ds}"><span class="num">${d}</span>${labs}${more}</button>`;
  }
  const gs=[...new Set(evs.map(e=>e.g))];
  return `<div class="month"><div class="mh">${nav?`<button type="button" class="mv" ${go?'data-gmv':'data-mv'}="-1" aria-label="前の月">‹</button>`:''}<div class="mt"><b>${y}年${m}月</b><span>${evs.length}件・${gs.length}グループ</span></div>${nav?`<button type="button" class="mv" ${go?'data-gmv':'data-mv'}="1" aria-label="次の月">›</button>`:''}</div>
    ${nav&&!go?`<div class="zm">表示の大きさ <button type="button" data-z="-1" aria-label="小さく">－</button><button type="button" data-z="1" aria-label="大きく">＋</button></div>`:""}
    <div class="calwrap" style="--z:${ZOOMS[zi]}"><div class="wk">${WD.map(w=>`<div>${w}</div>`).join("")}</div><div class="grid">${cells}</div></div>
    <div class="legend">${gs.map(g=>`<span style="background:${color(g)}">${esc(short(g))}＝${esc(g)}</span>`).join("")}</div></div>`;
}
function renderMain(){
  const main=document.getElementById("main");
  if(view==="map"){ main.innerHTML=renderMap(); const sc=document.getElementById("mscroll"); scaleMarks(); if(sc&&mapScroll){ sc.scrollLeft=mapScroll[0]; sc.scrollTop=mapScroll[1]; } if(sc) sc.addEventListener("scroll",()=>{ mapScroll=[sc.scrollLeft,sc.scrollTop]; },{passive:true}); }
  else if(view==="today"){ main.innerHTML=dayBlocks(between(TODAY,TODAY)); }
  else if(view==="week"){ main.innerHTML=dayBlocks(between(TODAY,addDays(TODAY,6))); }
  else {
    const t=parse(TODAY); let months=[[cur.y,cur.m]];
    if(view==="all"){ months=[[t.y,t.m]];
      const last=DATA.events.reduce((a,e)=>e.d>a?e.d:a,TODAY); const l=parse(last);
      let y=t.y,m=t.m; while(y<l.y||(y===l.y&&m<l.m)){ m++; if(m>12){m=1;y++;} months.push([y,m]); }
    }
    const selEvs=between(sel,sel);
    main.innerHTML = months.map(([y,m])=>monthCal(y,m,view==="month")).join("") +
      `<div class="daylist"><h3>${md(sel)}(${WD[dow(sel)]})の予定</h3>${selEvs.length?selEvs.map(evCard).join(""):'<div class="empty">この日の予定はありません</div>'}</div>`;
  }
  main.innerHTML += `<p class="note">各グループの公式カレンダー・公式Xの情報をもとに毎日自動で更新します。<br>予定のデータ: ${DATA.asof} 時点</p>`;
}
function renderFilter(){
  document.getElementById("filter").innerHTML =
    `<button type="button" class="chip ${fmode==="all"?'on':''}" data-f="all">すべて</button><button type="button" class="chip ${fmode==="oshi"?'on':''}" data-f="oshi">推しだけ（${oshi.size}）</button><button type="button" class="chip ${fmode==="pick"?'on':''}" data-f="pick">グループを選ぶ${pick.size?`（${pick.size}）`:""}</button>`;
}
function renderSettings(){
  document.getElementById("settings").innerHTML=`<h2 class="mp">マイページ</h2><h3>推しグループ（タップで選ぶ）</h3><div class="gs">${DATA.groups.filter(g=>g!=="HEROINES").map(g=>`<button type="button" class="chip ${oshi.has(g)?'on':''}" data-g="${esc(g)}">${esc(g)}</button>`).join("")}</div>
  <h3>お知らせの設定</h3><p class="note" style="margin-top:-4px">アプリを開いたときに、ホームの🔔「推しのお知らせ」に出すものを選べます</p>
  <div class="sw">推しのライブの前日<button type="button" class="tog ${notify.prev?'on':''}" data-n="prev"></button></div>
  <div class="sw">推しのライブの当日<button type="button" class="tog ${notify.day?'on':''}" data-n="day"></button></div>
  <div class="sw">注目ライブの申込情報が出たとき<button type="button" class="tog ${notify.ticket?'on':''}" data-n="ticket"></button></div>
  <div class="sw">推しの新しい予定が追加されたとき<button type="button" class="tog ${notify.newev?'on':''}" data-n="newev"></button></div>
  <div class="sw">未確定の予定（「HEROINES主催@都内」など）の詳細が出たとき<button type="button" class="tog ${notify.detail?'on':''}" data-n="detail"></button></div>
  <p class="note">スマホへの通知はありません。アプリを開いたときにお知らせします。<br>新しい予定は、公式カレンダー・公式Xで見つけたその日のうちに反映します。</p>
  <h3>データの引き継ぎ</h3>
  <div class="bk card"><p class="note" style="text-align:left;margin:0 0 8px">推し・行く予定・注目は、この端末に保存しています。iPhoneがアプリを閉じたときに消すことがあるので、コードをメモ帳などに保存しておくと、消えても戻せます。</p>
    <div class="btns"><button type="button" class="btn sub" data-a="bkcopy">引き継ぎコードをコピー</button></div>
    <textarea id="bkout" readonly style="display:none" aria-label="引き継ぎコード"></textarea>
    <p class="note" style="text-align:left;margin:12px 0 6px">消えてしまったときは、保存したコードを下に貼り付けてください。</p>
    <textarea id="bkin" placeholder="LYT1. から始まるコード" aria-label="戻すコード"></textarea>
    <div class="btns"><button type="button" class="btn" data-a="bkrestore">コードから戻す</button></div></div>`;
}
function renderMy(){
  const up = e => e.d>=TODAY;
  const g = DATA.events.filter(e=>going.has(key(e))&&up(e));
  const w = DATA.events.filter(e=>watch.has(key(e))&&up(e));
  const tk = w.filter(e=>e.k.length);
  const gAll = DATA.events.filter(e=>going.has(key(e)));
  const gSel = gAll.filter(e=>e.d===selGo);
  document.getElementById("my").innerHTML =
    `<h3>📅 行く予定のカレンダー</h3>${monthCal(curGo.y,curGo.m,true,gAll,"go")}
     <div class="daylist"><h3>${md(selGo)}(${WD[dow(selGo)]})に行く予定</h3>${gSel.length?gSel.map(evCard).join(""):'<div class="empty small">この日に行く予定はありません</div>'}</div>
     <h3>✓ 行く予定のライブ（${g.length}）</h3>${g.length?g.map(evCard).join(""):'<div class="empty small">予定をタップして「このライブに行く」を押すと、ここに並びます</div>'}
     <h3>★ 注目しているライブ（${w.length}）</h3>${w.length?w.map(evCard).join(""):'<div class="empty small">予定をタップして「注目する」を押すと、ここに並びます。チケットや申込の情報が出たら、アプリを開いたときにお知らせします</div>'}
     ${tk.length?`<h3>🎫 注目ライブの申込情報</h3>${tk.flatMap(e=>e.k.map(k=>`<div class="tkr card"><b>${esc(e.g)}｜${esc(e.t)}</b><span>${esc(k.w)}：${md(k.u.slice(0,10))}(${WD[dow(k.u.slice(0,10))]}) ${esc(k.u.slice(11))}${kma(k)}</span>${k.src?`<a href="${esc(k.src)}" target="_blank" rel="noopener">公式の投稿を見る</a>`:""}</div>`)).join("")}`:""}`;
}
function render(){
  const L=tab==="list", M=tab==="my", S=tab==="settings";
  document.getElementById("main").style.display=L?"block":"none";
  document.getElementById("filter").style.display=L?"flex":"none";
  document.getElementById("settings").style.display=S?"block":"none";
  document.getElementById("my").style.display=M?"block":"none";
  document.getElementById("seg").style.visibility=L?"visible":"hidden";
  if(L){ renderFilter(); renderMain(); } else if(M) renderMy(); else renderSettings();
  document.getElementById("bell").style.visibility=L?"visible":"hidden";
  updateDot();
}
// 公式の投稿・公式カレンダーへのリンク（写真などは公式で見てもらう）
function officialLink(e){
  if(e.l2&&e.lf) e={...e,l:e.l2,lk:"post"}; // 自分の告知に画像がないときは、同じイベントのほかのグループの告知へ
  if(!e.l||!/^https:\/\/(x\.com|twitter\.com|timetreeapp\.com)\//.test(e.l)) return "";
  const label=e.lk==="post"?(e.lf?"イベント詳細を見る":"公式の投稿を見る（写真・詳細）"):e.lk==="cal"?"公式カレンダーを見る":"公式Xを見る";
  return `<a class="olink" href="${esc(e.l)}" target="_blank" rel="noopener"><span>${label}</span><span aria-hidden="true">↗</span></a>`;
}
// チケットサイトへのボタン（公式の投稿に貼られていたリンクから。サイト名つき）
// 新しいタブではなく同じ画面で開く：iPhoneにTicketDiveやTIGETなどのアプリが入っていれば、アプリで開かれやすくなる（入っていなければサイトが開く）
function ticketLinks(e){
  return ""; // 詳しい画面のチケットボタンは出さない（2026-12-03 そうたさんの判断）
  return (e.tx||[]).filter(t=>/^https:\/\//.test(t.u)).map(t=>`<a class="olink tklink" href="${esc(t.u)}" rel="noopener"><span>${esc(t.n)}で申し込む・チケットを見る</span><span aria-hidden="true">↗</span></a>`).join("");
}
function openSheet(e){
  const t=e.tm[0]||""; const sh=document.getElementById("sheet");
  sh.innerHTML=`<div class="grab"></div><div class="g" style="color:${color(e.g)};font-size:13px">${esc(e.g)}</div><h2>${esc(e.t)}</h2>
   <div class="row"><span>日付</span><span>${md(e.d)}(${WD[dow(e.d)]})</span></div>
   <div class="row"><span>時間</span><span>${t?esc(t.replace("-","〜")):"未定"}</span></div>
   <div class="row"><span>会場</span><span>${e.v?esc(e.v):"—"}</span></div>
   <div class="row"><span>情報元</span><span>${esc(e.s)}</span></div>${ticketLinks(e)}${officialLink(e)}${e.u?'<div class="row"><span>状態</span><span>未確定（詳細が出たらお知らせします）</span></div>':''}
   ${e.k.length?`<div class="tks"><div class="tkh">🎫 チケット・申込</div>${e.k.map(k=>`<div class="tkr"><b>${esc(k.w)}</b><span>${md(k.u.slice(0,10))}(${WD[dow(k.u.slice(0,10))]}) ${esc(k.u.slice(11))}${kma(k)}</span>${k.src?`<a href="${esc(k.src)}" target="_blank" rel="noopener">公式の投稿を見る</a>`:""}</div>`).join("")}</div>`:`<div class="tks none">チケット・申込の情報はまだありません。${watch.has(key(e))?"出たらお知らせします。":"「注目する」にすると、出たときにお知らせします。"}</div>`}
   <div class="btns">
     <button type="button" class="btn ${going.has(key(e))?'sub':''}" data-a="go" data-i="${DATA.events.indexOf(e)}">${e.d<TODAY?(going.has(key(e))?"✓ 行った（タップで外す）":"このライブに行った"):(going.has(key(e))?"✓ 行く予定（タップで外す）":"このライブに行く")}</button>
     <button type="button" class="btn ${watch.has(key(e))?'sub':''}" data-a="watch" data-i="${DATA.events.indexOf(e)}">${watch.has(key(e))?"★ 注目中（タップで外す）":"★ 注目する（申込情報が出たらお知らせ）"}</button></div>`; // 「iPhoneのカレンダーに追加」は一旦外した（2026-12-17、そうたさんの指示）
  sh.style.display="block"; document.getElementById("bg").style.display="block";
}
function inboxItems(){
  const items=[]; const tom=addDays(TODAY,1);
  DATA.events.forEach(e=>{
    const k=key(e);
    const mark = going.has(k) ? "行く予定" : watch.has(k) ? "注目" : "";
    if(mark&&notify.ticket) e.k.forEach(t=>{ if(t.u.slice(0,10)>=TODAY) items.push({id:"tk|"+k+"|"+t.w, ic:"🎫", t:`【${mark}】${e.g}「${e.t}」の${t.w}が出ています`, sub:`${md(t.u.slice(0,10))}(${WD[dow(t.u.slice(0,10))]}) ${t.u.slice(11)}${kma(t)}`, i:DATA.events.indexOf(e), sort:t.u, mine:true}); });
    if(e.d>=TODAY && (mark||oshi.has(e.g)) && notify.detail) (e.up||[]).forEach(u=>items.push({id:"up|"+k+"|"+u.from, ic:"📝", t:`${mark?`【${mark}】`:""}${e.g}の${md(e.d)}${u.from?`「${u.from}」`:"の予定"}の詳細が出ました`, sub:`「${e.t}」${e.v?` 📍 ${e.v}`:""}${e.tm[0]?` ${e.tm[0].replace("-","〜")}`:""}`, i:DATA.events.indexOf(e), sort:"1"+u.at, mine:true}));
    if(e.d>=TODAY && oshi.has(e.g) && notify.newev && e.n && e.n>=addDays(TODAY,-7)) items.push({id:"nw|"+k, ic:"🆕", t:`${e.g}の新しい予定：${md(e.d)}「${e.t}」`, sub:(e.v?`📍 ${e.v}`:"会場未定")+`（${md(e.n)}に追加）`, i:DATA.events.indexOf(e), sort:"2"+e.n, mine:true});
    const mine = going.has(k) || oshi.has(e.g);
    if(mine && notify.prev && e.d===tom) items.push({mine:true, id:"pv|"+k, ic:"📅", t:`明日は${e.g}「${e.t}」`, sub:e.v?`📍 ${e.v}`:"会場はまだ出ていません", i:DATA.events.indexOf(e), sort:"0"+e.d});
    if(mine && notify.day && e.d===TODAY) items.push({mine:true, id:"dy|"+k, ic:"🎤", t:`今日は${e.g}「${e.t}」`, sub:(e.tm[0]?e.tm[0].replace("-","〜"):"時間未定")+(e.v?` 📍 ${e.v}`:""), i:DATA.events.indexOf(e), sort:"0"+e.d});
  });
  return items.sort((a,b)=>a.sort<b.sort?-1:1);
}
let readIds=new Set(); try{ readIds=new Set(JSON.parse(LS.getItem("read")||"[]")); }catch(e){}
function updateDot(){ const n=inboxItems().filter(x=>!readIds.has(x.id)).length; const d=document.getElementById("dot"); d.textContent=n>99?"99+":n; d.style.display=n?"flex":"none"; }
function openInbox(){
  const items=inboxItems(); const sh=document.getElementById("sheet");
  sh.innerHTML=`<div class="grab"></div><div class="ibh"><b>お知らせ</b>${items.length?'<button type="button" data-a="readall">すべて既読</button>':''}</div>
   ${items.length?items.map(x=>`<button type="button" class="ib ${readIds.has(x.id)?'':'newi'}" data-i="${x.i}" data-rid="${esc(x.id)}" style="width:100%;text-align:left;border:0;background:${readIds.has(x.id)?'none':'#fff8fd'}"><span class="ic">${x.ic}</span><span>${esc(x.t)}<small>${esc(x.sub)}</small></span></button>`).join(""):'<div class="empty small">お知らせはまだありません。<br>推しを選んだり、ライブに「行く」「注目」を付けると、ここに届きます。</div>'}
   <p class="note">新しい予定・未確定の予定の詳細・申込情報も、アプリを開いたときにここでお知らせします。</p>`;
  sh.style.display="block"; document.getElementById("bg").style.display="block";
}
const saveRead=()=>{ try{ LS.setItem("read",JSON.stringify([...readIds])); }catch(e){} queueCloud(); };
function openPicker(){
  const sh=document.getElementById("sheet");
  sh.innerHTML=`<div class="grab"></div><div class="ibh"><b>見たいグループを選ぶ</b>${pick.size?'<button type="button" data-a="pickclear">選択をリセット</button>':''}</div>
   <p class="note" style="text-align:left;margin:0 0 10px">いくつでも選べます。推しとは別に、今だけ見たいグループで絞り込めます。</p>
   <div class="gs">${DATA.groups.filter(g=>g!=="HEROINES").map(g=>`<button type="button" class="chip ${pick.has(g)?'on':''}" data-pg="${esc(g)}">${esc(g)}</button>`).join("")}</div>
   <div class="btns"><button type="button" class="btn" data-a="pickok">${pick.size?`${pick.size}グループの予定を見る`:"すべてのグループを見る"}</button></div>`;
  sh.style.display="block"; document.getElementById("bg").style.display="block";
}
function closeSheet(){ document.getElementById("sheet").style.display="none"; document.getElementById("bg").style.display="none"; }
function toast(m){ const t=document.getElementById("toast"); t.textContent=m; t.style.display="block"; clearTimeout(t._h); t._h=setTimeout(()=>t.style.display="none",2600); }


/* ---------- 地図 ---------- */
const CITY_POS={"札幌":[141.35,43.06],"仙台":[140.87,38.27],"新潟":[139.02,37.9],"金沢":[136.65,36.56],"長野":[138.19,36.65],"さいたま":[139.5,36.15],"千葉":[140.45,35.5],"東京":[139.69,35.69],"横浜":[139.35,35.15],"静岡":[138.38,34.98],"名古屋":[136.9,35.18],"京都":[135.77,35.1],"大阪":[135.5,34.69],"神戸":[135.05,34.62],"岡山":[133.93,34.66],"広島":[132.46,34.39],"福岡":[130.4,33.59],"熊本":[130.7,32.8],"鹿児島":[130.56,31.6],"那覇":[127.68,26.21]};
const LAND=[
 [[141.6,45.4],[142.5,44.8],[143.6,44.2],[144.8,43.9],[145.6,43.4],[145.2,43.0],[143.9,42.9],[143.2,42.0],[141.8,42.6],[141.0,42.3],[140.0,41.4],[139.9,42.2],[140.5,43.0],[141.4,43.4],[141.6,44.3]],
 [[141.5,41.4],[141.6,40.4],[142.0,39.6],[141.6,38.3],[141.0,37.9],[141.0,36.9],[140.7,36.0],[140.8,35.7],[139.9,34.9],[139.8,35.3],[139.1,35.1],[138.8,34.6],[138.2,34.6],[137.0,34.6],[136.8,34.3],[136.0,33.5],[135.1,33.9],[135.4,34.5],[134.2,34.6],[133.0,34.4],[132.2,33.9],[130.9,34.0],[131.4,34.4],[132.6,35.4],[133.4,35.5],[134.4,35.6],[135.7,35.5],[136.0,35.9],[136.7,36.9],[137.0,37.4],[137.3,36.8],[138.5,37.4],[139.4,38.1],[139.7,38.9],[140.0,39.9],[139.9,40.6],[140.3,41.2],[141.0,41.2],[140.9,41.5]],
 [[132.4,33.4],[133.0,32.7],[133.3,33.4],[134.2,33.2],[134.7,33.8],[134.6,34.2],[133.9,34.4],[133.0,34.0],[132.6,33.9]],
 [[129.6,33.3],[130.4,33.9],[131.0,33.9],[131.7,33.3],[131.9,32.6],[131.4,31.4],[130.7,31.0],[130.2,31.3],[130.3,32.2],[129.7,32.6]]];
const PX=([lo,la])=>[((lo-129)*22).toFixed(1),((45.9-la)*23.5).toFixed(1)];
function mapPool(){
  const hi = mapSpan==="week"?addDays(TODAY,6):mapSpan==="month"?addDays(TODAY,30):"9999-12-31";
  return pool().filter(e=>e.d>=TODAY&&e.d<=hi);
}
// 地図の拡大率（1〜4.6倍の間をなめらかに変える）
let mapS=1, mapAnim=0, mapRaf=0, mapPend=null;
function setMapScale(s, cx, cy){
  s=Math.max(MAP_Z[0],Math.min(MAP_Z[MAP_Z.length-1],s)); const sc=document.getElementById("mscroll"); if(!sc){ mapS=s; return; }
  const px=(cx??sc.clientWidth/2), py=(cy??sc.clientHeight/2);
  const fx=(sc.scrollLeft+px)/mapS, fy=(sc.scrollTop+py)/mapS;   // 拡大の中心を保つ
  mapS=s; sc.style.setProperty("--mz",s); scaleMarks();
  sc.scrollLeft=fx*s-px; sc.scrollTop=fy*s-py; mapScroll=[sc.scrollLeft,sc.scrollTop];
  mapZ=MAP_Z.reduce((b,v,i)=>Math.abs(v-s)<Math.abs(MAP_Z[b]-s)?i:b,0);
}
// 指の動きに合わせて、画面の書き換えは1コマに1回だけ
function queueMapScale(s,cx,cy){ mapPend=[s,cx,cy]; if(!mapRaf) mapRaf=requestAnimationFrame(()=>{ mapRaf=0; const p=mapPend; mapPend=null; if(p) setMapScale(p[0],p[1],p[2]); }); }
// ボタンのときは0.25秒かけてなめらかに
function animateMapScale(to, cx, cy){
  cancelAnimationFrame(mapAnim); const from=mapS, t0=performance.now(), D=250;
  const step=now=>{ const t=Math.min(1,(now-t0)/D), e=1-Math.pow(1-t,3); setMapScale(from+(to-from)*e,cx,cy); if(t<1) mapAnim=requestAnimationFrame(step); };
  mapAnim=requestAnimationFrame(step);
}
function zoomMap(z, cx, cy){
  // z: 0=元の大きさ、それ以外は今の大きさから1段階ずつ
  let to;
  if(z===0) to=MAP_Z[0];
  else if(z>mapZ||z===mapZ+1){ to=MAP_Z.find(v=>v>mapS+0.01)??MAP_Z[MAP_Z.length-1]; }
  else { to=[...MAP_Z].reverse().find(v=>v<mapS-0.01)??MAP_Z[0]; }
  animateMapScale(to,cx,cy);
}
// 拡大しても丸と文字は大きくしない（重なっていた都市が離れて見えるように）
function scaleMarks(){
  const k=1/Math.sqrt(mapS);
  document.querySelectorAll("#mscroll g.mdot").forEach(g=>{
    const x=+g.dataset.x, y=+g.dataset.y, r=(+g.dataset.r)*k;
    const c=g.querySelector("circle"), n=g.querySelector("text.n"), l=g.querySelector("text.l");
    c.setAttribute("r",r.toFixed(1)); c.setAttribute("stroke-width",(2*k).toFixed(2));
    n.style.fontSize=(10*k).toFixed(1)+"px"; n.setAttribute("y",(y+4*k).toFixed(1));
    l.style.fontSize=(11*k).toFixed(1)+"px"; l.style.strokeWidth=(3*k).toFixed(2)+"px";
  });
  placeLabels(k);
}
// 都市の名前が、丸やほかの名前と重ならないように置く（右→左→上→下の順で空いている所）。どこも重なるときは出さない（下のボタンに都市名がある）
function placeLabels(k){
  const gs=[...document.querySelectorAll("#mscroll g.mdot[data-x]")];
  const boxes=gs.map(g=>{ const x=+g.dataset.x,y=+g.dataset.y,r=(+g.dataset.r)*k; return [x-r,y-r,x+r,y+r]; });
  const hit=b=>boxes.some(p=>!(b[2]<=p[0]||b[0]>=p[2]||b[3]<=p[1]||b[1]>=p[3]));
  gs.forEach(g=>{ const l=g.querySelector("text.l"); if(!l) return; const x=+g.dataset.x,y=+g.dataset.y,r=(+g.dataset.r)*k;
    const w=(g.dataset.city.length*11.5+2)*k, h=7*k, gap=3*k;
    const cand=[[x+r+gap,y+4*k,"start",[x+r+gap,y-h,x+r+gap+w,y+h]],[x-r-gap,y+4*k,"end",[x-r-gap-w,y-h,x-r-gap,y+h]],
      [x,y-r-gap-2*k,"middle",[x-w/2,y-r-gap-2*h,x+w/2,y-r-gap]],[x,y+r+gap+10*k,"middle",[x-w/2,y+r+gap,x+w/2,y+r+gap+2*h]],
      [x+r*0.6,y-r-gap-2*k,"start",[x+r*0.6,y-r-gap-2*h,x+r*0.6+w,y-r-gap]],[x-r*0.6,y-r-gap-2*k,"end",[x-r*0.6-w,y-r-gap-2*h,x-r*0.6,y-r-gap]],
      [x+r*0.6,y+r+gap+10*k,"start",[x+r*0.6,y+r+gap,x+r*0.6+w,y+r+gap+2*h]],[x-r*0.6,y+r+gap+10*k,"end",[x-r*0.6-w,y+r+gap,x-r*0.6,y+r+gap+2*h]]];
    const ok=cand.find(c=>!hit(c[3]));
    if(!ok){ l.style.display="none"; return; }
    l.style.display=""; l.setAttribute("x",ok[0].toFixed(1)); l.setAttribute("y",ok[1].toFixed(1)); l.setAttribute("text-anchor",ok[2]); boxes.push(ok[3]); });
}
// 2本指で地図だけを拡大・縮小する（ページ全体は拡大しない）
// iPhoneのSafariは、指を置いた瞬間（touchstart）と、ジェスチャー（gesturestart/gesturechange）を
// 止めないとページごと拡大するので、地図の上で始まった2本指の操作はすべて止めて、地図だけを拡大する
(function(){
  // 地図の上の指の操作は、ブラウザに任せずすべてここで処理する（iPhoneがページごと拡大しないように）
  // 1本指：地図を動かす（離したあとも少しすべる）／2本指：地図だけ拡大・縮小（指に合わせて連続で）
  let d0=0, s0=1, inMap=false, pan=null, vx=0, vy=0, lt=0, glide=0;
  const onMap=t=>!!(t&&t.closest&&t.closest("#mscroll"));
  const dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
  const moveBy=(sc,dx,dy)=>{ const t0=sc.scrollTop; sc.scrollLeft+=dx; sc.scrollTop+=dy; const rest=dy-(sc.scrollTop-t0); if(Math.abs(rest)>0.5) window.scrollBy(0,rest); mapScroll=[sc.scrollLeft,sc.scrollTop]; };
  document.addEventListener("touchstart",e=>{
    if(![...e.touches].some(t=>onMap(t.target))) return;
    inMap=true; cancelAnimationFrame(glide); cancelAnimationFrame(mapAnim);
    if(e.touches.length>=2){ e.preventDefault(); d0=dist(e.touches); s0=mapS; pan=null; }
    else { pan={x:e.touches[0].clientX,y:e.touches[0].clientY}; vx=vy=0; lt=performance.now(); }
  },{passive:false});
  document.addEventListener("touchmove",e=>{
    if(!inMap) return;
    e.preventDefault();
    const sc=document.getElementById("mscroll"); if(!sc) return;
    if(e.touches.length===1&&pan){
      const x=e.touches[0].clientX, y=e.touches[0].clientY, dx=pan.x-x, dy=pan.y-y, now=performance.now(), dt=Math.max(1,now-lt);
      pan={x,y}; lt=now; vx=0.8*(dx/dt)+0.2*vx; vy=0.8*(dy/dt)+0.2*vy;
      moveBy(sc,dx,dy); return;
    }
    if(e.touches.length!==2||!d0) return;
    const r=sc.getBoundingClientRect(), cx=(e.touches[0].clientX+e.touches[1].clientX)/2-r.left, cy=(e.touches[0].clientY+e.touches[1].clientY)/2-r.top;
    queueMapScale(s0*dist(e.touches)/d0,cx,cy);
  },{passive:false});
  const end=e=>{
    if(e.touches.length===0){
      const sc=document.getElementById("mscroll");
      if(inMap&&pan&&sc&&performance.now()-lt<80&&Math.hypot(vx,vy)>0.15){  // 指を離したあと、すこしすべらせる
        let px=vx*16, py=vy*16;
        const step=()=>{ px*=0.92; py*=0.92; moveBy(sc,px,py); if(Math.hypot(px,py)>0.5) glide=requestAnimationFrame(step); };
        glide=requestAnimationFrame(step);
      }
      inMap=false; d0=0; pan=null;
    } else if(e.touches.length===1&&inMap){ d0=0; pan={x:e.touches[0].clientX,y:e.touches[0].clientY}; vx=vy=0; lt=performance.now(); }
  };
  document.addEventListener("touchend",end,{passive:true}); document.addEventListener("touchcancel",end,{passive:true});
  ["gesturestart","gesturechange","gestureend"].forEach(n=>document.addEventListener(n,e=>{ if(inMap||onMap(e.target)) e.preventDefault(); },{passive:false}));
  // 地図の上でのダブルタップ拡大も止める
  let lastTap=0; document.addEventListener("touchend",e=>{ if(!onMap(e.target)) return; const n=Date.now(); if(n-lastTap<320) e.preventDefault(); lastTap=n; },{passive:false});
})();
// 都市の予定を、日にちを選んで1日ずつ見る
let mapDay="";
function cityDays(list){
  const days=[...new Set(list.map(e=>e.d))].sort();
  if(!days.includes(mapDay)) mapDay=days[0]||"";
  const cnt=d=>list.filter(e=>e.d===d).length;
  const name=mapCity==="不明"?"会場未定・不明":mapCity;
  return `<div class="daylist" id="citylist"><h3>${name}の予定（${days.length}日・${list.length}件）</h3>
    <div class="mdays">${days.map(d=>`<button type="button" class="chip ${d===mapDay?'on':''}" data-md="${d}">${md(d)}(${WD[dow(d)]})<b>${cnt(d)}</b></button>`).join("")}</div>
    ${mapDay?dayBlocks(list.filter(e=>e.d===mapDay)):""}</div>`;
}
function renderMap(){
  const evs=mapPool(); const by={};
  evs.forEach(e=>{ const c=e.c||"不明"; (by[c]=by[c]||[]).push(e); });
  const land=LAND.map(poly=>`<polygon class="land" points="${poly.map(p=>PX(p).join(",")).join(" ")}"/>`).join("");
  const cs=Object.keys(CITY_POS).filter(c=>c!=="那覇"&&(by[c]||[]).length).sort((a,b)=>by[b].length-by[a].length);
  // 丸どうしが重なって数字が読めないときは、小さいほうの丸を少しずらす（大きい順に置いていく）
  const pos={}; const put=[];
  cs.forEach(c=>{ let [x,y]=PX(CITY_POS[c]).map(Number); const r=Math.min(18,7+Math.sqrt(by[c].length)*2.2);
    for(let t=0;t<6;t++){ const o=put.find(q=>Math.hypot(q.x-x,q.y-y)<q.r+r+1); if(!o) break; let dx=x-o.x, dy=y-o.y, dd=Math.hypot(dx,dy)||1; if(dd<0.5){ dx=1; dy=0; dd=1; }
      const need=o.r+r+1.5; x=o.x+dx/dd*need; y=o.y+dy/dd*need; }
    put.push({x,y,r}); pos[c]=[+x.toFixed(1),+y.toFixed(1)]; });
  const dots=cs.map(c=>{ const [x,y]=pos[c]; const n=by[c].length; const r=Math.min(18,7+Math.sqrt(n)*2.2);
    return `<g class="mdot" data-city="${c}" data-x="${x}" data-y="${y}" data-r="${r}"><circle cx="${x}" cy="${y}" r="${r}" fill="${c===mapCity?'#e0157a':'#ff2aa0'}" fill-opacity=".85" stroke="#fff" stroke-width="2"/><text class="n" x="${x}" y="${(y+4)}" text-anchor="middle" style="fill:#fff;stroke:none;font-size:10px">${n}</text><text class="l" x="${x+r+3}" y="${y+4}">${c}</text></g>`; }).join("");
  const naha=(by["那覇"]||[]).length;
  const inset=`<rect x="8" y="10" width="86" height="40" rx="8" fill="#fff" stroke="#b8c7d9"/><text x="14" y="26" style="font-size:10px">沖縄</text>${naha?`<g class="mdot" data-city="那覇"><circle cx="60" cy="35" r="9" fill="${mapCity==='那覇'?'#e0157a':'#ff2aa0'}" stroke="#fff" stroke-width="2"/><text x="60" y="39" text-anchor="middle" style="fill:#fff;stroke:none;font-size:10px">${naha}</text></g>`:""}`;
  const order=[...Object.keys(CITY_POS),"オンライン","不明"].filter(c=>by[c]);
  const list=mapCity?(by[mapCity]||[]):[];
  return `<div class="span">${[["week","1週間"],["month","1か月"],["all","すべて"]].map(([k,l])=>`<button type="button" class="chip ${mapSpan===k?'on':''}" data-ms="${k}">${l}</button>`).join("")}</div>
   <div class="jmap"><div class="mzoom"><button type="button" data-mz="1" aria-label="地図を拡大">＋</button><button type="button" data-mz="-1" aria-label="地図を縮小">−</button><button type="button" class="rs" data-mz="0" aria-label="地図を元の大きさに">元に</button></div>
   <div class="mscroll" id="mscroll" style="--mz:${mapS}"><svg viewBox="0 0 380 350" role="img" aria-label="日本地図（都市ごとの予定の数）">${land}${dots}${inset}</svg></div></div>
   <p class="note" style="margin:0 0 6px">丸の数字はその都市の予定の数。丸か下のボタンをタップすると一覧が出ます。</p>
   <div class="cities">${order.map(c=>`<button type="button" class="${c===mapCity?'on':''}" data-city="${c}">${c==="不明"?"会場未定・不明":c}<b>${by[c].length}</b></button>`).join("")||'<span class="note">この期間の予定はありません</span>'}</div>
   ${mapCity?cityDays(list):""}`;
}

/* ---------- 予定の名前が変わったとき（未確定→詳細）に、行く予定・注目の印を引き継ぐ ---------- */
function migrateKeys(){
  const alias={}; DATA.events.forEach(e=>(e.up||[]).forEach(u=>alias[`${e.g}|${e.d}|${u.from}`]=key(e)));
  let changed=false;
  [going,watch].forEach(set=>[...set].forEach(k=>{ if(alias[k]&&!set.has(alias[k])){ set.delete(k); set.add(alias[k]); changed=true; } }));
  if(changed) save();
}

/* ---------- 起動時の大きなお知らせ（推し・行く予定・注目） ---------- */
let popShown=false;
function showPop(force){
  if(popShown&&!force) return;
  const items=inboxItems().filter(x=>x.mine&&!readIds.has(x.id));
  if(!items.length) return;
  popShown=true;
  const pop=document.getElementById("pop");
  pop.innerHTML=`<button type="button" class="x" data-a="popclose" aria-label="閉じる">×</button><h2>推しのお知らせ</h2><p class="sub">${items.length}件の新しいお知らせがあります</p>
    ${items.map(x=>`<button type="button" class="ib" data-i="${x.i}" data-rid="${esc(x.id)}" data-pop="1" style="width:100%;text-align:left;border:0"><span class="ic">${x.ic}</span><span>${esc(x.t)}<small>${esc(x.sub)}</small></span></button>`).join("")}`;
  pop.style.display="block"; document.getElementById("popbg").style.display="block";
}
function closePop(markRead){
  if(markRead){ inboxItems().filter(x=>x.mine).forEach(x=>readIds.add(x.id)); saveRead(); updateDot(); }
  document.getElementById("pop").style.display="none"; document.getElementById("popbg").style.display="none";
}

/* ---------- 引き継ぎコード（データが消えたときに戻す） ---------- */
function backupCode(){
  const st={o:[...oshi],g:[...going],w:[...watch],p:[...pick],n:notify,z:zi};
  return "LYT1."+btoa(unescape(encodeURIComponent(JSON.stringify(st))));
}
function restoreCode(code){
  const m=String(code||"").trim().match(/^LYT1\.([A-Za-z0-9+/=]+)$/); if(!m) return false;
  try{ const st=JSON.parse(decodeURIComponent(escape(atob(m[1]))));
    applyState({oshi:st.o,going:st.g,watch:st.w,pick:st.p,notify:st.n,zoom:st.z}); migrateKeys(); save(); queueCloud(); return true; }catch(e){ return false; }
}

// ボタンは1か所でまとめて受け取る（どの画面でも確実に反応するように）
document.addEventListener("click", ev=>{
  const dot=ev.target.closest&&ev.target.closest("g.mdot"); if(dot&&dot.tagName&&dot.tagName.toLowerCase()==="g"){ mapDay=""; mapCity=dot.dataset.city===mapCity?"":dot.dataset.city; renderMain(); document.getElementById("citylist")?.scrollIntoView({behavior:"smooth",block:"start"}); return; }
  const b=ev.target.closest("button"); if(!b){ if(ev.target.id==="bg") closeSheet(); if(ev.target.id==="popbg") closePop(false); return; }
  if(b.dataset.a==="popclose"){ closePop(true); return; }
  if(b.dataset.pop){ readIds.add(b.dataset.rid); saveRead(); updateDot(); closePop(false); openSheet(DATA.events[+b.dataset.i]); return; }
  if(b.dataset.mz!==undefined){ zoomMap(b.dataset.mz==="0"?0:mapZ+Number(b.dataset.mz)); return; }
  if(b.dataset.md){ mapDay=b.dataset.md; renderMain(); const el=document.querySelector(`[data-md="${mapDay}"]`); el&&el.scrollIntoView({block:"nearest",inline:"center"}); return; }
  if(b.dataset.ms){ mapSpan=b.dataset.ms; renderMain(); return; }
  if(b.dataset.city){ mapDay=""; mapCity=b.dataset.city===mapCity?"":b.dataset.city; renderMain(); document.getElementById("citylist")?.scrollIntoView({behavior:"smooth",block:"start"}); return; }
  if(b.dataset.gd){ selGo=b.dataset.gd; renderMy(); return; }
  if(b.dataset.gmv){ let m=curGo.m+Number(b.dataset.gmv), y=curGo.y; if(m<1){m=12;y--;} if(m>12){m=1;y++;} curGo={y,m}; const t=parse(TODAY); selGo=(y===t.y&&m===t.m)?TODAY:fmt(y,m,1); renderMy(); return; }
  if(b.dataset.a==="bkcopy"){ const c=backupCode(); const box=document.getElementById("bkout"); if(box){ box.value=c; box.style.display="block"; }
    try{ navigator.clipboard.writeText(c).then(()=>toast("引き継ぎコードをコピーしました。メモ帳などに保存してください"),()=>toast("下に表示したコードを長押しでコピーしてください")); }catch(e){ toast("下に表示したコードを長押しでコピーしてください"); } return; }
  if(b.dataset.a==="bkrestore"){ const v=document.getElementById("bkin")?.value; if(restoreCode(v)){ toast("データを戻しました"); renderSettings(); updateDot(); } else toast("コードが読み取れませんでした。もう一度貼り付けてください"); return; }
  if(b.dataset.v){ view=b.dataset.v; mapCity=""; sel=TODAY; cur=(()=>{const t=parse(TODAY);return {y:t.y,m:t.m};})(); document.querySelectorAll("#seg button").forEach(x=>x.classList.toggle("on",x===b)); render(); window.scrollTo(0,0); return; }
  if(b.dataset.f==="pick"){ openPicker(); return; }
  if(b.dataset.f){ fmode=b.dataset.f; render(); return; }
  if(b.dataset.pg){ const g=b.dataset.pg; pick.has(g)?pick.delete(g):pick.add(g); try{ LS.setItem("pick",JSON.stringify([...pick])); }catch(e){} queueCloud(); openPicker(); return; }
  if(b.dataset.a==="pickclear"){ pick.clear(); try{ LS.setItem("pick","[]"); }catch(e){} queueCloud(); openPicker(); return; }
  if(b.dataset.a==="pickok"){ fmode=pick.size?"pick":"all"; closeSheet(); render(); return; }
  if(b.dataset.z){ zi=Math.min(ZOOMS.length-1,Math.max(0,zi+Number(b.dataset.z))); try{ LS.setItem("zoom",zi); }catch(e){} queueCloud(); renderMain(); return; }
  if(b.dataset.mv){ let m=cur.m+Number(b.dataset.mv), y=cur.y; if(m<1){m=12;y--;} if(m>12){m=1;y++;} cur={y,m};
    const t=parse(TODAY); sel=(y===t.y&&m===t.m)?TODAY:fmt(y,m,1); renderMain(); return; }
  if(b.dataset.d){ sel=b.dataset.d; renderMain(); document.querySelector(".daylist")?.scrollIntoView({behavior:"smooth",block:"start"}); return; }
  if(b.dataset.a==="go"||b.dataset.a==="watch"){ const e=DATA.events[+b.dataset.i]; const set=b.dataset.a==="go"?going:watch; const k=key(e);
    set.has(k)?set.delete(k):set.add(k); save(); updateDot(); openSheet(e); if(tab==="list") renderMain(); else renderMy();
    toast(b.dataset.a==="go"?(going.has(k)?(e.d<TODAY?"行ったライブに入れました":"行く予定に入れました"):(e.d<TODAY?"行ったライブから外しました":"行く予定から外しました")):(watch.has(k)?"注目に入れました。申込情報が出たらお知らせします":"注目を外しました")); return; }
  if(b.dataset.a==="inbox"){ openInbox(); return; }
  if(b.dataset.a==="readall"){ inboxItems().forEach(x=>readIds.add(x.id)); saveRead(); openInbox(); updateDot(); return; }
  if(b.dataset.rid){ readIds.add(b.dataset.rid); saveRead(); updateDot(); }
  if(b.dataset.i){ openSheet(DATA.events[+b.dataset.i]); return; }
  if(b.dataset.g){ const g=b.dataset.g; oshi.has(g)?oshi.delete(g):oshi.add(g); save(); renderSettings(); updateDot(); return; }
  if(b.dataset.n){ notify[b.dataset.n]=!notify[b.dataset.n]; save(); renderSettings(); return; }
  if(b.dataset.tab){ tab=b.dataset.tab; document.querySelectorAll("#nav button").forEach(x=>x.classList.toggle("on",x===b)); render(); window.scrollTo(0,0); return; }
  if(b.dataset.a==="cal"){ toast("この機能は今お休みしています"); return; }
});

/* 選んだ内容をClaudeのアカウントにも保存する（ログイン中で保存できる人だけ。できなければこの端末だけに保存） */
var cloudRef=null, cloudBusy=false, cloudAgain=false, cloudTimer=null;
function cloudState(){ return {oshi:[...oshi], notify:Object.assign({},notify), going:[...going], watch:[...watch], pick:[...pick], zoom:zi, read:[...readIds].slice(-500)}; }
async function pushCloud(){
  if(!cloudRef) return;
  if(cloudBusy){ cloudAgain=true; return; }
  cloudBusy=true;
  try{ await cloudRef.set(cloudState()); }
  catch(e){ if(e&&(e.code==="invalid_argument"||e.code==="revoked"||e.code==="not_granted")) cloudRef=null; }
  cloudBusy=false;
  if(cloudAgain){ cloudAgain=false; pushCloud(); }
}
function queueCloud(){ if(!cloudRef) return; clearTimeout(cloudTimer); cloudTimer=setTimeout(pushCloud,700); }
function applyState(d){
  if(!d||typeof d!=="object") return;
  const fill=(set,arr)=>{ if(Array.isArray(arr)){ set.clear(); arr.forEach(x=>typeof x==="string"&&set.add(x)); } };
  fill(oshi,d.oshi); fill(going,d.going); fill(watch,d.watch); fill(pick,d.pick); fill(readIds,d.read);
  if(d.notify&&typeof d.notify==="object") Object.keys(notify).forEach(k=>{ if(typeof d.notify[k]==="boolean") notify[k]=d.notify[k]; });
  if(typeof d.zoom==="number") zi=Math.min(ZOOMS.length-1,Math.max(0,d.zoom|0));
  try{ LS.setItem("oshi",JSON.stringify([...oshi])); LS.setItem("notify",JSON.stringify(notify));
       LS.setItem("going",JSON.stringify([...going])); LS.setItem("watch",JSON.stringify([...watch]));
       LS.setItem("pick",JSON.stringify([...pick])); LS.setItem("zoom",zi); LS.setItem("read",JSON.stringify([...readIds])); }catch(e){}
}
(async()=>{
  try{
    if(!window.claude||typeof claude.use!=="function") return;
    const [db,user]=await Promise.all([claude.use("db"),claude.use("user")]);
    if(!db||!user) return;
    const id=await user.id(); if(!id) return;
    const ref=db.doc("data/users/"+id+"/prefs");
    const snap=await ref.get();
    cloudRef=ref;
    if(snap.exists){ applyState(snap.data()); migrateKeys(); render(); updateDot(); if(!popShown) showPop(false); }
    else if(oshi.size||going.size||watch.size||pick.size) pushCloud();
  }catch(e){}
})();
/* ===== 新しいデザイン：見た目を作る部分 ===== */
let dayView=TODAY;  // 「日」で選んでいる日
const PIN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
const CLOCK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const nowMin=()=>{ try{ const p=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Tokyo",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date()).split(":"); return (+p[0])*60+(+p[1]); }catch(e){ return -1; } };
const toMin=s=>{ const m=/^(\d{1,2}):(\d{2})/.exec(s||""); return m?(+m[1])*60+(+m[2]):null; };
const span=e=>{ const [s,en]=(e.tm[0]||"").split("-"); return [s||"",en||""]; };
// 開催中・終了（今日の予定だけ）
function state(e){ if(e.d!==TODAY) return ""; const [s,en]=span(e).map(toMin); const n=nowMin(); if(s==null||n<0) return "";
  const end=en!=null?en:s+30; if(n>end) return "done"; if(n>=s) return "live"; return ""; }
// タイトルから日付や「@会場」の重なりを外す
function cleanTitle(t){ let s=String(t||"").trim();
  s=s.replace(/^(20\d\d\s*[.\/\-年]\s*)?\d{1,2}\s*[.\/\-月]\s*\d{1,2}\s*日?\s*(\((?:[日月火水木金土]|Sun|Mon|Tue|Wed|Thu|Fri|Sat)\.?\)|(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat)(?:day)?\.?|[日月火水木金土]曜?日?)?\s*/,"");
  if(/^.{3,}[@＠]/.test(s)) s=s.replace(/\s*[@＠][^@＠]*$/,"");
  s=s.replace(/^[\p{Extended_Pictographic}\u200d\ufe0f\s]+/u,""); // 頭の絵文字（🐙など。地域は別に表示する）
  s=s.replace(/^『([^』]+)』$/,"$1").replace(/^「([^」]+)」$/,"$1");
  return s.trim()||String(t||""); }
// 比べるための形。絵文字（🐙🗼🍤🚄など）も外す（同じイベントが「🐙 〜」と「〜」に分かれないように。2026-12-11）
const nk=s=>String(s||"").toLowerCase().normalize("NFKC").replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu,"").replace(/[\s~〜\-－_・!！?？。、.,'"『』「」()（）\[\]【】]/g,"");
// 同じ日の同じ会場・同じイベントを1つにまとめる
function clusters(evs){
  const out=[];
  for(const e of evs){ const vk=nk(e.v), tk=nk(cleanTitle(e.t));
    // 同じ会場なら同じイベント。名前が同じでも、会場がはっきり違うものは別のイベント（同じ日の東京と大阪など）
    let c=out.find(c=>vk&&c.vks.has(vk)) || out.find(c=>tk.length>=4&&c.tks.has(tk)&&(!vk||!c.vks.size));
    if(!c){ c={vks:new Set(),tks:new Set(),evs:[]}; out.push(c); }
    c.evs.push(e); if(tk) c.tks.add(tk); if(vk) c.vks.add(vk); }
  // 会場が書かれていない告知（「七転八騒」だけなど）は、同じ日に名前を含むイベントがあればそちらにまとめる（2026-12-16）
  for(let i=out.length-1;i>=0;i--){ const c=out[i]; if(c.vks.size) continue;
    const t=[...c.tks].find(t=>t.length>=4); if(!t) continue;
    const to=out.find(o=>o!==c&&[...o.tks].some(x=>x!==t&&x.includes(t))); if(!to) continue;
    c.evs.forEach(e=>to.evs.push(e)); c.tks.forEach(x=>to.tks.add(x)); out.splice(i,1); }
  const st=e=>toMin(span(e)[0])??9999;
  out.forEach(c=>c.evs.sort((a,b)=>st(a)-st(b)));
  return out.sort((a,b)=>st(a.evs[0])-st(b.evs[0]));
}
function clusterTitle(c){ const cnt={}; c.evs.forEach(e=>{ const t=cleanTitle(e.t); cnt[t]=(cnt[t]||0)+1; });
  return Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]||a.length-b.length)[0]; }
function marks(e){ return `${e.u?'<span class="tent">未確定</span>':''}${going.has(key(e))?'<span class="mk go">✓ 行く</span>':''}${watch.has(key(e))?'<span class="mk wt">★ 注目</span>':''}${e.k.length?'<span class="mk tk">🎫 申込</span>':''}`; }
const gpill=g=>g==="HEROINES"?`<span class="gp org" style="--c:${color(g)}">HEROINES主催</span>`:`<span class="gp" style="--c:${color(g)}">${esc(g)}</span>`;
function evCard(e){
  const [s,en]=span(e), st=state(e);
  return `<button type="button" class="ev tk ${st} ${going.has(key(e))?'go':''}" data-i="${DATA.events.indexOf(e)}">
    <div class="tm ${s?'':'no'}">${s?esc(s):"時間<br>未定"}${en?`<small>〜${esc(en)}</small>`:""}</div>
    <div class="info"><div>${gpill(e.g)}${st==="live"?'<span class="now">開催中</span>':''}${marks(e)}</div><div class="t">${esc(cleanTitle(e.t))}</div>${e.v||e.c?`<div class="v">${PIN}<span>${esc(e.v||"会場未定")}</span>${e.c&&e.c!=="不明"&&!(e.v||"").includes(e.c)?`<span class="city">${esc(e.c)}</span>`:""}</div>`:""}${(e.up||[]).length?`<div class="upd">📝 「${esc(e.up[e.up.length-1].from)}」の詳しい内容が出ました</div>`:""}</div></button>`;
}
// 開場・開演の時間（分かっているものだけ）
const doorsOf=evs=>{ const o=evs.find(e=>e.op)?.op||"", st=evs.find(e=>e.st)?.st||""; return [o,st]; };
const doorsText=evs=>{ const [o,st]=doorsOf(evs); return [o&&`開場 ${o}`, st&&`開演 ${st}`].filter(Boolean).join("／"); };
function clusterCard(c){
  const gs=[...new Set(c.evs.map(e=>e.g))];
  if(gs.length<2) return c.evs.map(evCard).join("");
  const s=span(c.evs[0])[0]; const ends=c.evs.map(e=>span(e)[1]||span(e)[0]).filter(Boolean).sort(); const en=ends[ends.length-1]||"";
  const v=c.evs.find(e=>e.v)?.v||""; const city=c.evs.find(e=>e.c&&e.c!=="不明")?.c||"";
  const alldone=c.evs.every(e=>state(e)==="done"); const live=c.evs.some(e=>state(e)==="live");
  const row=e=>{ const [a,b]=span(e); const st=state(e);
    return `<button type="button" class="ttr ${st} ${going.has(key(e))?'mine':''}" data-i="${DATA.events.indexOf(e)}"><span class="tm2">${a?esc(a):"未定"}${b?`<small>〜${esc(b)}</small>`:""}</span>${gpill(e.g)}<span class="mks">${st==="live"?'<span class="now">出演中</span>':''}${marks(e)}</span></button>`; };
  const SHOW=5; const head=c.evs.slice(0,SHOW).map(row).join(""), rest=c.evs.slice(SHOW);
  return `<div class="evc ${alldone?'done':''}"><div class="evh"><div class="evk">${gs.length}組が出演${live?' <span class="now">開催中</span>':''}</div><div class="evt">${esc(clusterTitle(c))}</div>
    <div class="evm">${s?`<span>${CLOCK}${esc(s)}${en&&en!==s?`〜${esc(en)}`:""}</span>`:""}${doorsText(c.evs)?`<span class="drs">${esc(doorsText(c.evs))}</span>`:""}${v?`<span>${PIN}${esc(v)}</span>`:""}${city&&!v.includes(city)?`<span class="city">${esc(city)}</span>`:""}</div></div>
    <div class="tt">${head}${rest.length?`<details><summary>ほか${rest.length}組を見る<span class="chev">▾</span></summary>${rest.map(row).join("")}</details>`:""}</div></div>`;
}
function emptyMsg(){ return `<div class="empty">${fmode==="oshi"&&!oshi.size?"マイページから推しグループを選んでください":fmode==="pick"&&!pick.size?"「グループを選ぶ」から見たいグループを選んでください":"この日の予定はありません"}</div>`; }
function dayBlocks(evs, sticky=true){
  if(!evs.length) return emptyMsg();
  const by={}; evs.forEach(e=>(by[e.d]=by[e.d]||[]).push(e));
  return Object.keys(by).sort().map(d=>{ const cs=clusters(by[d]);
    return `<section class="day"><div class="dayh">${datePlate(d)}${d===TODAY?'<span class="badge">今日</span>':''}<span class="dsum">${cs.length}公演・${new Set(by[d].map(e=>e.g)).size}組</span></div>${cs.map(clusterCard).join("")}</section>`; }).join("");
}
function dateStrip(){
  let h=""; for(let i=0;i<21;i++){ const d=addDays(TODAY,i); const n=new Set(between(d,d).map(e=>e.g)).size; const w=dow(d);
    h+=`<button type="button" class="sd ${d===dayView?'on':''} ${d===TODAY?'tdy':''} ${w===0?'sun':w===6?'sat':''} ${n?'':'none'}" data-sd="${d}"><small>${i===0?"今日":i===1?"明日":WD[w]}</small><b>${parse(d).d}</b><i>${n?n+"組":""}</i></button>`; }
  return `<div class="strip" id="strip">${h}</div>`;
}
const _renderMain=renderMain;
renderMain=function(){
  const main=document.getElementById("main");
  if(view==="today"){ main.innerHTML=dateStrip()+dayBlocks(between(dayView,dayView));
    main.innerHTML += `<p class="note">各グループの公式カレンダー・公式Xの情報をもとに毎日自動で更新します。<br>予定のデータ: ${DATA.asof} 時点</p>`;
    const on=document.querySelector(".sd.on"); on&&on.scrollIntoView({block:"nearest",inline:"center"}); }
  else _renderMain();
  const h=document.querySelector("header"); h&&document.documentElement.style.setProperty("--hh",h.offsetHeight+"px");
};
const _renderMy=renderMy;
renderMy=function(){
  const up=e=>e.d>=TODAY;
  const gAll=DATA.events.filter(e=>going.has(key(e)));
  const next=gAll.filter(up).sort((a,b)=>(a.d+(span(a)[0]||"99")).localeCompare(b.d+(span(b)[0]||"99")))[0];
  const w=DATA.events.filter(e=>watch.has(key(e))&&up(e));
  const gSel=gAll.filter(e=>e.d===selGo);
  const days=next?Math.round((Date.UTC(parse(next.d).y,parse(next.d).m-1,parse(next.d).d)-Date.UTC(parse(TODAY).y,parse(TODAY).m-1,parse(TODAY).d))/864e5):0;
  const hero=next?`<div class="hero"><div class="cd"><b>${days===0?"今日":days}</b><small>${days===0?"":"日後"}</small></div><small>次に行くライブ</small><b>${esc(cleanTitle(next.t))}</b><div class="hm">${md(next.d)}(${WD[dow(next.d)]}) ${esc(span(next)[0]||"時間未定")}・${esc(next.g)}${next.v?`・${esc(next.v)}`:""}</div></div>`
   :`<div class="emptyc"><div class="ei"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg></div><b>まだ行く予定がありません</b><p>「さがす」でライブを開いて「このライブに行く」を押すと、<br>ここにカウントダウンとチケットが並びます</p><button type="button" class="btn" data-tab="list">ライブをさがす</button></div>`;
  document.getElementById("my").innerHTML = hero +
    `<h3>行く予定のカレンダー</h3><div class="${gAll.length?'':'compact'}">${monthCal(curGo.y,curGo.m,true,gAll,"go")}</div>
     ${gAll.length?`<div class="daylist"><h3>${md(selGo)}(${WD[dow(selGo)]})に行く予定</h3>${gSel.length?gSel.map(evCard).join(""):'<div class="empty small">この日に行く予定はありません</div>'}</div>`:""}
     <h3>★ 注目しているライブ <span class="cnt">${w.length}</span></h3>${w.length?w.map(evCard).join(""):'<div class="empty small">予定をタップして「注目する」を押すと、ここに並びます。申込の情報が出たらお知らせします</div>'}`;
};
document.addEventListener("click", ev=>{ const b=ev.target.closest&&ev.target.closest("button[data-sd]"); if(!b) return;
  ev.stopImmediatePropagation(); dayView=b.dataset.sd; renderMain(); }, true);
document.addEventListener("click", ev=>{ const b=ev.target.closest&&ev.target.closest("button[data-v]"); if(b&&b.dataset.v==="today") dayView=TODAY; }, true);
document.addEventListener("click", ev=>{ const b=ev.target.closest&&ev.target.closest(".emptyc button[data-tab]"); if(!b) return;
  ev.stopImmediatePropagation(); tab="list"; document.querySelectorAll("#nav button").forEach(x=>x.classList.toggle("on",x.dataset.tab==="list")); render(); window.scrollTo(0,0); }, true);
// 月のカレンダー：ふだんは「色の点＋組数」ですっきり。＋で拡大すると名前を出す
function monthCal(y,m,nav,evsIn,kind){
  const first=fmt(y,m,1); const start=dow(first);
  const days=new Date(Date.UTC(y,m,0)).getUTCDate();
  const go=kind==="go"; const selD=go?selGo:sel; const names=true;
  const evs=evsIn?evsIn.filter(e=>e.d>=fmt(y,m,1)&&e.d<=fmt(y,m,days)):between(fmt(y,m,1),fmt(y,m,days));
  const by={}; evs.forEach(e=>{ (by[e.d]=by[e.d]||[]); if(!by[e.d].some(x=>x.g===e.g)) by[e.d].push(e); });
  // 推しグループを先に、次に行く予定・注目、そのあとは時間の順
  const rank=e=>(oshi.has(e.g)?0:4)+(going.has(key(e))?0:2)+(watch.has(key(e))?0:1);
  Object.values(by).forEach(l=>l.sort((a,b)=>rank(a)-rank(b)));
  let cells="";
  for(let i=0;i<start;i++) cells+=`<div class="cell blank"></div>`;
  for(let d=1; d<=days; d++){
    const ds=fmt(y,m,d); const list=by[ds]||[]; const w=dow(ds);
    let inner;
    if(names){ inner=list.slice(0,3).map(e=>`<span class="lab ${e.u?'u':''}${labLat(e.g)}" style="background:${color(e.g)}${labFit(e.g)}">${oshi.has(e.g)?"♥":""}${going.has(key(e))&&!go?"✓":""}${esc(short(e.g))}</span>`).join("")+(list.length>3?`<span class="more">+${list.length-3}</span>`:""); }
    else { inner=list.length?`<span class="dots">${list.slice(0,6).map(e=>`<i style="background:${color(e.g)}"></i>`).join("")}</span><span class="cnum">${list.length}組</span>`:""; }
    cells+=`<button type="button" class="cell ${names?'':'dotmode'} ${ds===TODAY?'today':''} ${ds<TODAY?'past':''} ${ds===selD?'sel':''} ${w===0?'sun':w===6?'sat':''}" ${go?'data-gd':'data-d'}="${ds}"><span class="num">${d}</span>${inner}</button>`;
  }
  const gs=[...new Set(evs.map(e=>e.g))];
  return `<div class="month"><div class="mh">${nav?`<button type="button" class="mv" ${go?'data-gmv':'data-mv'}="-1" aria-label="前の月">‹</button>`:''}<div class="mt"><b>${y}年${m}月</b><span>${evs.length}件・${gs.length}グループ</span></div>${nav?`<button type="button" class="mv" ${go?'data-gmv':'data-mv'}="1" aria-label="次の月">›</button>`:''}</div>
    ${nav&&!go?`<div class="zm">表示の大きさ <button type="button" data-z="-1" aria-label="小さく">－</button><button type="button" data-z="1" aria-label="大きく">＋</button></div>`:""}
    <div class="calwrap" style="--z:${ZOOMS[zi]}"><div class="wk">${WD.map(w=>`<div>${w}</div>`).join("")}</div><div class="grid">${cells}</div></div>
    ${names&&!go?`<div class="legend">${gs.map(g=>`<span style="background:${color(g)}">${esc(short(g))}＝${esc(g)}</span>`).join("")}</div>`:""}</div>`;
}
const _render=render;
render=function(){ _render(); document.querySelector("header").classList.toggle("nolist",tab!=="list"); };

/* ===== ライブの記録（チェキの枚数・メモ・写真） ===== */
// 文字の記録はこの端末のブラウザ（memo）に、写真は容量の大きい別の保存場所（IndexedDB）に入れる
let memos={}; try{ memos=JSON.parse(LS.getItem("memo")||"{}"); }catch(e){}
const saveMemos=()=>{ try{ LS.setItem("memo",JSON.stringify(memos)); }catch(e){ toast("保存できませんでした（端末の空きが足りない可能性があります）"); } };
const memoOf=k=>memos[k];
const hasMemo=k=>{ const m=memos[k]; return !!(m&&(m.c>0||(m.m||"").trim()||m.p>0)); };
function memoEnsure(k,e){ if(!memos[k]) memos[k]={d:e.d,g:e.g,t:e.t,v:e.v||"",c:0,m:"",p:0}; return memos[k]; }
function memoClean(k){ const m=memos[k]; if(m&&!m.c&&!(m.m||"").trim()&&!m.p) delete memos[k]; }
// 予定の名前が変わったとき（未確定→詳細）も記録を引き継ぐ
(function(){ const alias={}; DATA.events.forEach(e=>(e.up||[]).forEach(u=>alias[`${e.g}|${e.d}|${u.from}`]=key(e)));
  let ch=false; Object.keys(memos).forEach(k=>{ if(alias[k]&&!memos[alias[k]]){ memos[alias[k]]=memos[k]; delete memos[k]; ch=true; } }); if(ch) saveMemos(); })();

const PDB=(()=>{ let p; return ()=>p||(p=new Promise((res,rej)=>{ try{ const r=indexedDB.open("yoteicho",1);
  r.onupgradeneeded=()=>{ const s=r.result.createObjectStore("photos",{keyPath:"id"}); s.createIndex("k","k"); };
  r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }catch(e){ rej(e); } })); })();
async function photoList(k){ try{ const db=await PDB(); return await new Promise(res=>{ const out=[]; const rq=db.transaction("photos").objectStore("photos").index("k").openCursor(IDBKeyRange.only(k));
  rq.onsuccess=()=>{ const c=rq.result; if(c){ out.push(c.value); c.continue(); } else res(out.sort((a,b)=>a.at-b.at)); }; rq.onerror=()=>res(out); }); }catch(e){ return []; } }
async function photoPut(rec){ const db=await PDB(); await new Promise((res,rej)=>{ const t=db.transaction("photos","readwrite"); t.objectStore("photos").put(rec); t.oncomplete=res; t.onerror=()=>rej(t.error); }); }
async function photoDel(id){ const db=await PDB(); await new Promise(res=>{ const t=db.transaction("photos","readwrite"); t.objectStore("photos").delete(id); t.oncomplete=res; t.onerror=res; }); }
// 写真は長い辺1280pxまで小さくしてから保存する（端末の容量を使いすぎないように）
function shrink(file){ return new Promise((res,rej)=>{ const u=URL.createObjectURL(file); const im=new Image();
  im.onload=()=>{ const s=Math.min(1,1280/Math.max(im.width,im.height)); const c=document.createElement("canvas"); c.width=Math.round(im.width*s); c.height=Math.round(im.height*s);
    c.getContext("2d").drawImage(im,0,0,c.width,c.height); URL.revokeObjectURL(u); c.toBlob(b=>b?res(b):rej(new Error("画像を読めませんでした")),"image/jpeg",0.82); };
  im.onerror=()=>{ URL.revokeObjectURL(u); rej(new Error("画像を読めませんでした")); }; im.src=u; }); }

let memoKey="", memoEv=null, memoTimer=0, photoUrls=[];
function memoHtml(k){
  const m=memoOf(k)||{c:0,m:""};
  return `<div class="memo" id="memo"><div class="memoh">📝 ライブの記録 <small>この端末にだけ保存</small></div>
    <div class="chk"><span>撮ったチェキ</span><div class="ctr"><button type="button" data-mc="-1" aria-label="1枚減らす">−</button><b id="mcnt">${m.c||0}</b><span>枚</span><button type="button" data-mc="1" aria-label="1枚増やす">＋</button></div></div>
    <label class="mlab" for="mtext">話したこと・メモ</label>
    <textarea id="mtext" rows="4" autocomplete="off" autocorrect="on" data-form-type="other" name="chat-note" placeholder="例：新曲の話をした、髪型をほめてもらった">${esc(m.m||"")}</textarea>
    <div class="phs" id="phs"></div>
    <label class="addph"><input type="file" id="phin" accept="image/*" multiple hidden>＋ 写真を追加（チェキの写真など）</label></div>`;
}
async function drawPhotos(){
  const box=document.getElementById("phs"); if(!box) return;
  photoUrls.forEach(u=>URL.revokeObjectURL(u)); photoUrls=[];
  const list=await photoList(memoKey);
  box.innerHTML=list.map(p=>{ const u=URL.createObjectURL(p.blob); photoUrls.push(u);
    return `<div class="ph"><img src="${u}" alt="記録した写真" data-view="${u}"><button type="button" class="phx" data-pdel="${esc(p.id)}" aria-label="この写真を消す">×</button></div>`; }).join("");
  const m=memoOf(memoKey); if(m&&m.p!==list.length){ m.p=list.length; memoClean(memoKey); saveMemos(); }
}
function attachMemo(e,k){
  memoKey=k; memoEv=e;
  const sh=document.getElementById("sheet"); if(!sh) return;
  sh.insertAdjacentHTML("beforeend", memoHtml(k));
  drawPhotos();
}
// 予定の詳しい画面の下に「ライブの記録」を付ける
const _openSheetM=openSheet;
openSheet=function(e){ _openSheetM(e); attachMemo(e,key(e)); };
// 一覧から消えた昔の予定は、記録だけの画面で開く
function openRecord(k){
  const m=memoOf(k); if(!m) return; const ev=DATA.events.find(x=>key(x)===k); if(ev){ openSheet(ev); return; }
  const sh=document.getElementById("sheet");
  sh.innerHTML=`<div class="grab"></div><div class="g" style="color:${color(m.g)};font-size:13px">${esc(m.g)}</div><h2>${esc(cleanTitle(m.t))}</h2>
    <div class="row"><span>日付</span><span>${md(m.d)}(${WD[dow(m.d)]})</span></div><div class="row"><span>会場</span><span>${m.v?esc(m.v):"—"}</span></div>`;
  attachMemo({d:m.d,g:m.g,t:m.t,v:m.v},k);
  sh.style.display="block"; document.getElementById("bg").style.display="block";
}
document.addEventListener("click", async ev=>{
  const t=ev.target;
  const mc=t.closest&&t.closest("button[data-mc]");
  if(mc){ ev.stopImmediatePropagation(); const m=memoEnsure(memoKey,memoEv); m.c=Math.max(0,(m.c||0)+Number(mc.dataset.mc)); m.at=Date.now();
    document.getElementById("mcnt").textContent=m.c; memoClean(memoKey); saveMemos(); return; }
  const pd=t.closest&&t.closest("button[data-pdel]");
  if(pd){ ev.stopImmediatePropagation(); if(!confirm("この写真を消しますか？（元に戻せません）")) return; await photoDel(pd.dataset.pdel); await drawPhotos(); toast("写真を消しました"); return; }
  const im=t.closest&&t.closest("img[data-view]");
  if(im){ ev.stopImmediatePropagation(); const v=document.getElementById("phview"); v.innerHTML=`<img src="${im.dataset.view}" alt="記録した写真"><button type="button" class="x" data-a="phclose" aria-label="閉じる">×</button>`; v.style.display="flex"; return; }
  const rc=t.closest&&t.closest("button[data-rec]");
  if(rc){ ev.stopImmediatePropagation(); openRecord(rc.dataset.rec); return; }
  if(t.closest&&(t.closest("[data-a=phclose]")||t.id==="phview")){ ev.stopImmediatePropagation(); document.getElementById("phview").style.display="none"; return; }
}, true);
document.addEventListener("input", ev=>{
  if(ev.target.id!=="mtext") return;
  clearTimeout(memoTimer); const val=ev.target.value;
  memoTimer=setTimeout(()=>{ const m=memoEnsure(memoKey,memoEv); m.m=guard(val).slice(0,3000); m.at=Date.now(); memoClean(memoKey); saveMemos(); },400);
});
document.addEventListener("change", async ev=>{
  if(ev.target.id!=="phin") return;
  const files=[...ev.target.files].slice(0,10); ev.target.value="";
  if(!files.length) return;
  toast("写真を保存しています…");
  let ok=0;
  for(const f of files){ try{ const b=await shrink(f); await photoPut({id:`${memoKey}|${Date.now()}|${Math.random().toString(36).slice(2,7)}`,k:memoKey,blob:b,at:Date.now()}); ok++; }catch(e){} }
  const m=memoEnsure(memoKey,memoEv); m.at=Date.now(); await drawPhotos(); saveMemos();
  toast(ok?`写真を${ok}枚保存しました`:"写真を保存できませんでした");
});
// 一覧のカードに📝を出す
const _marksM=marks;
marks=function(e){ return _marksM(e)+(hasMemo(key(e))?'<span class="mk mm">📝 記録</span>':''); };
// マイライブに「ライブの記録」を足す
function recordsHtml(){
  const list=Object.entries(memos).filter(([k,m])=>hasMemo(k)).sort((a,b)=>b[1].d.localeCompare(a[1].d));
  const tc=list.reduce((s,[,m])=>s+(m.c||0),0);
  return `<h3>📝 ライブの記録 <span class="cnt">${list.length}</span>${tc?`<span class="cnt">チェキ ${tc}枚</span>`:""}</h3>`+
    (list.length?list.map(([k,m])=>`<button type="button" class="rec" data-rec="${esc(k)}"><span class="rd">${md(m.d)}<small>${WD[dow(m.d)]}</small></span><span class="ri"><span class="gp" style="--c:${color(m.g)}">${esc(m.g)}</span><b>${esc(cleanTitle(m.t))}</b><small>${m.c?`チェキ${m.c}枚`:""}${m.c&&m.p?"・":""}${m.p?`写真${m.p}枚`:""}${(m.m||"").trim()?`${m.c||m.p?"・":""}${esc((m.m||"").trim().slice(0,30))}${(m.m||"").trim().length>30?"…":""}`:""}</small></span></button>`).join("")
     :'<div class="empty small">予定を開いて、いちばん下の「ライブの記録」にチェキの枚数やメモ・写真を残せます</div>');
}
const _renderMyM=renderMy;
renderMy=function(){ _renderMyM(); document.getElementById("my").insertAdjacentHTML("beforeend",recordsHtml()); };
// 引き継ぎコードに文字の記録も入れる（写真は入りません）
const _backupM=backupCode;
backupCode=function(){ const c=_backupM(); try{ const st=JSON.parse(decodeURIComponent(escape(atob(c.slice(5))))); st.mm=memos; return "LYT1."+btoa(unescape(encodeURIComponent(JSON.stringify(st)))); }catch(e){ return c; } };
const _restoreM=restoreCode;
restoreCode=function(code){ const ok=_restoreM(code); if(ok){ try{ const st=JSON.parse(decodeURIComponent(escape(atob(String(code).trim().slice(5))))); if(st.mm){ memos=Object.assign({},st.mm,memos); saveMemos(); } }catch(e){} } return ok; };

/* ===== テーマの色（推しの色） ===== */
// 明るい色（黄・水色・白など）は、文字やボタンの字が読めるように「濃い色」と「ボタンの字の色」を別に決めている
const THEMES=[
 {n:"ピンク",  g:["#FF3299","#FF3299"],a:"#DB006E",on:"#fff",   bg:"#f8f4f6",ch:"#ffeaf4",ln:"#f1e4ea"},  // HEROINES公式サイトのピンク（#FF3299）。小さい文字だけ、読みやすいように同じ色合いで少し濃く
 {n:"薄ピンク",g:["#ffc6de","#ff94c0"],a:"#d23f80",on:"#4a1530",bg:"#faf5f7",ch:"#ffeef5",ln:"#f2e6ec"},
 {n:"赤",      g:["#ff6a6f","#e5193b"],a:"#cc1234",on:"#fff",   bg:"#f9f4f4",ch:"#fde9ea",ln:"#f0e4e4"},
 {n:"オレンジ",g:["#ffab5e","#ff7a00"],a:"#c85a00",on:"#fff",   bg:"#faf6f1",ch:"#fff0e0",ln:"#f1e8de"},
 {n:"黄色",    g:["#ffe680","#ffc800"],a:"#8f6800",on:"#2a2200",bg:"#faf8ef",ch:"#fff6cc",ln:"#efe9d2"},
 {n:"黄緑",    g:["#cdf06a","#94d42a"],a:"#4f7f00",on:"#1f2b00",bg:"#f6f9ef",ch:"#eef8d8",ln:"#e4ecd2"},
 {n:"緑",      g:["#45d283","#12a454"],a:"#0a7f40",on:"#fff",   bg:"#f3f8f4",ch:"#e2f5e9",ln:"#dfece3"},
 {n:"ミント",  g:["#9df2d6","#45d3aa"],a:"#0f8a69",on:"#0b2e25",bg:"#f2f9f6",ch:"#dcf6ec",ln:"#d9ece4"},
 {n:"水色",    g:["#9adcff","#40b8f5"],a:"#0874ad",on:"#062a3d",bg:"#f2f8fb",ch:"#def2fc",ln:"#d9e9f1"},
 {n:"青",      g:["#6a96ff","#2756e8"],a:"#1f45c2",on:"#fff",   bg:"#f3f5fb",ch:"#e3eafc",ln:"#dfe4f1"},
 {n:"紺",      g:["#4a5ca8","#1d2a6b"],a:"#233483",on:"#fff",   bg:"#f3f4f8",ch:"#e4e7f2",ln:"#e0e2ec"},
 {n:"紫",      g:["#bb82ff","#8b3cf0"],a:"#7429d0",on:"#fff",   bg:"#f6f3fb",ch:"#efe6fc",ln:"#e7e1f2"},
 {n:"ラベンダー",g:["#ddcbff","#b79ff5"],a:"#6f55c0",on:"#2a1f45",bg:"#f7f5fc",ch:"#efe9fd",ln:"#e7e3f3"},
 {n:"白",      g:["#ffffff","#e8e8ee"],a:"#4d4d57",on:"#1c1b19",bg:"#f6f6f7",ch:"#ececef",ln:"#e4e4e8",edge:1},
 {n:"黒",      g:["#45454b","#111113"],a:"#1c1b19",on:"#fff",   bg:"#f5f5f4",ch:"#e9e8e6",ln:"#e2e1de"},
 {n:"金",      g:["#f2da92","#c9a227"],a:"#86690c",on:"#2b2200",bg:"#faf7ef",ch:"#f6eccb",ln:"#ece5cf"},
 {n:"銀",      g:["#eceef2","#b3b9c3"],a:"#535a66",on:"#1c1b19",bg:"#f5f6f7",ch:"#e8eaee",ln:"#e1e3e8",edge:1},
];
const rgbOf=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)).join(",");
// テーマの選択はいったん止めている（見にくいため・2026-12-02）。色はピンクで固定
const THEME_PICK=false;
let themeName="ピンク"; if(THEME_PICK){ try{ themeName=LS.getItem("theme")||"ピンク"; }catch(e){} }
function applyTheme(){
  const t=THEMES.find(x=>x.n===themeName)||THEMES[0];
  const r=document.documentElement.style;
  r.setProperty("--a1",t.g[1]); r.setProperty("--a2",t.a); r.setProperty("--on",t.on);
  r.setProperty("--grad",`linear-gradient(135deg,${t.g[0]},${t.g[1]})`);
  r.setProperty("--bg",t.bg); r.setProperty("--chip",t.ch); r.setProperty("--line",t.ln);
  r.setProperty("--glow",`rgba(${rgbOf(t.g[1])},.28)`); r.setProperty("--edge",t.edge?"inset 0 0 0 1px rgba(0,0,0,.12)":"none");
  const m=document.querySelector('meta[name="theme-color"]'); m&&m.setAttribute("content",t.bg);
}
applyTheme();
function themeHtml(){
  return `<h3>テーマの色（推しの色）</h3><p class="note" style="margin:0 0 8px;text-align:left">推しのメンバーカラーを選ぶと、アプリ全体の色が変わります</p>
  <div class="thm">${THEMES.map(t=>`<button type="button" class="th ${t.n===themeName?'on':''}" data-theme="${t.n}" aria-label="${t.n}"><i style="background:linear-gradient(135deg,${t.g[0]},${t.g[1]});${t.edge?'box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)':''}"></i><span>${t.n}</span></button>`).join("")}</div>`;
}
const _renderSettingsT=renderSettings;
renderSettings=function(){ _renderSettingsT(); if(!THEME_PICK) return; const el=document.getElementById("settings"); const h=el.querySelector("h3"); h?h.insertAdjacentHTML("beforebegin",themeHtml()):el.insertAdjacentHTML("beforeend",themeHtml()); };
document.addEventListener("click",ev=>{ const b=ev.target.closest&&ev.target.closest("button[data-theme]"); if(!b) return;
  ev.stopImmediatePropagation(); themeName=b.dataset.theme; try{ LS.setItem("theme",themeName); }catch(e){} applyTheme(); renderSettings(); toast(`テーマを「${themeName}」にしました`); },true);


/* ===== A案：チケット風の見た目 ===== */
// カレンダーの小さい名前：英語の名前は途中で切れて2行にならないよう、1行に収まる大きさに縮める（2026-12-22）
const labLat=g=>/^[\x20-\x7E]+$/.test(short(g))?" lat":"";
const labFit=g=>{ const n=short(g).length; return labLat(g)&&n>5?`;--lf:${Math.max(.56,4.8/n).toFixed(2)}`:""; };
function datePlate(d){ const p=parse(d); return `<span class="dp"><b>${p.d}</b><span>${p.m}月<br>${WD[dow(d)]}曜</span></span>`; }
const _openSheetTk=openSheet;
openSheet=function(e){ _openSheetTk(e); const sh=document.getElementById("sheet"); const g=sh&&sh.querySelector(".grab");
  if(g) g.insertAdjacentHTML("afterend",`<div class="tkhead">${datePlate(e.d)}<div>${going.has(key(e))?'<div class="tkn">MY TICKET</div>':''}<div style="font-size:13px;color:var(--sub);font-weight:700">${esc(span(e)[0]||"時間未定")}${e.v?`・${esc(e.v)}`:""}</div></div></div>`); };


// ホーム：「次に行くライブ」と行く予定のチケットを1つにまとめる（いちばん近いチケットを大きく、カウントダウン付きで）
function daysTo(d){ return Math.round((Date.UTC(parse(d).y,parse(d).m-1,parse(d).d)-Date.UTC(parse(TODAY).y,parse(TODAY).m-1,parse(TODAY).d))/864e5); }
function ticketCard(e,isNext){
  let h=evCard(e); if(!isNext) return h;
  const n=daysTo(e.d); const lab=n<=0?"今日":n===1?"明日":`${n}<small>日後</small>`;
  h=h.replace('class="ev tk','class="ev tk next');
  return h.replace(/<div class="tm[^"]*">[\s\S]*?<\/div>/, `<div class="tm cdn"><span class="nx">NEXT</span><b>${lab}</b><small>${esc(span(e)[0]||"時間未定")}</small></div>`);
}
const _renderMyTk=renderMy;
renderMy=function(){ _renderMyTk(); const my=document.getElementById("my"); const up=DATA.events.filter(e=>going.has(key(e))&&e.d>=TODAY).sort((a,b)=>(a.d+(span(a)[0]||"99")).localeCompare(b.d+(span(b)[0]||"99")));
  const hero=my.querySelector(".hero"); if(!up.length) return;
  const html=`<div class="tix"><h3>行く予定のチケット <span class="cnt">${up.length}枚</span></h3>${up.slice(0,10).map((e,i)=>`<div style="margin-bottom:6px"><div class="tdl">${md(e.d)}(${WD[dow(e.d)]})${i===0?'<span>次に行くライブ</span>':''}</div>${ticketCard(e,i===0)}</div>`).join("")}</div>`;
  if(hero){ hero.insertAdjacentHTML("afterend",html); hero.remove(); } else my.insertAdjacentHTML("afterbegin",html); };

// ホーム：締切が近い申込など、大事なことを上にまとめる（注目・行く予定・推しのグループ）
function importantItems(){
  const n=nowMin(); const hh=String(Math.floor(Math.max(n,0)/60)).padStart(2,"0"), mm=String(Math.max(n,0)%60).padStart(2,"0");
  const now=`${TODAY} ${hh}:${mm}`; const out=[];
  DATA.events.forEach(e=>{ const k=key(e); const mine=going.has(k)?"行く予定":watch.has(k)?"注目":oshi.has(e.g)?"推し":"";
    if(!mine) return;
    e.k.forEach(t=>{ if(t.u>=now) out.push({kind:"dl",e,t,mine,sort:"0"+t.u}); });
    if((going.has(k)||watch.has(k))&&e.d>=TODAY) (e.up||[]).forEach(u=>{ if(u.at>=addDays(TODAY,-7)) out.push({kind:"up",e,u,mine,sort:"1"+e.d}); });
  });
  // 同じイベントの同じ締切（グループごとに告知が出ているもの）は1件にまとめる（2026-12-10）
  const merged=[], seenKey={};
  out.sort((a,b)=>a.sort<b.sort?-1:1).forEach(x=>{
    if(x.kind!=="dl"){ merged.push(x); return; }
    // 締切の種類（FC先行・一般販売など）が同じものだけまとめる。「チケット」「受付」などの言い方の違いは同じとみなす
    const w=String(x.t.w||"").replace(/チケット|受付|の締切|締切|応募|[（(][^）)]*[）)]|[^\p{L}\p{N}]/gu,"").toLowerCase();
    const k=(x.t.s?"s|":"")+x.e.d+"|"+cleanTitle(x.e.t).replace(/[^\p{L}\p{N}]/gu,"").toLowerCase()+"|"+x.t.u+"|"+w;
    const m=seenKey[k];
    if(m){ if(!m.gs.includes(x.e.g)) m.gs.push(x.e.g); const rank={"行く予定":3,"注目":2,"推し":1}; if(rank[x.mine]>rank[m.mine]) m.mine=x.mine; return; }
    x.gs=[x.e.g]; seenKey[k]=x; merged.push(x);
  });
  return merged;
}
function dueLabel(u,s){ const d=u.slice(0,10); const diff=Math.round((Date.UTC(parse(d).y,parse(d).m-1,parse(d).d)-Date.UTC(parse(TODAY).y,parse(TODAY).m-1,parse(TODAY).d))/864e5);
  if(s) return diff<=0?["今日から","hot"]:diff===1?["明日から","warm"]:[`${diff}日後から`,""];
  return diff<=0?["今日まで","hot"]:diff===1?["明日まで","hot"]:diff<=3?[`あと${diff}日`,"warm"]:[`あと${diff}日`,""]; }
function importantHtml(){
  const items=importantItems(); if(!items.length) return "";
  const row=x=>{ const i=DATA.events.indexOf(x.e);
    if(x.kind==="dl"){ const [lab,cls]=dueLabel(x.t.u,x.t.s);
      return `<button type="button" class="imp" data-i="${i}"><span class="due ${cls}">${lab}</span><span class="it"><b>${esc(cleanTitle(x.e.t))}</b><small class="ev2">${md(x.e.d)}(${WD[dow(x.e.d)]})・${esc((x.gs||[x.e.g]).join("・"))}${x.e.v?`・${esc(x.e.v)}`:""}</small><small>${esc(x.t.w)}：${md(x.t.u.slice(0,10))}(${WD[dow(x.t.u.slice(0,10))]}) ${esc(x.t.u.slice(11))}${kma(x.t)}${(x.e.tx||[]).length?`（${esc(x.e.tx[0].n)}）`:""}</small></span><span class="who">${x.mine}</span></button>`; }
    return `<button type="button" class="imp" data-i="${i}"><span class="due info">詳細</span><span class="it"><b>${esc(cleanTitle(x.e.t))}</b><small class="ev2">${md(x.e.d)}(${WD[dow(x.e.d)]})・${esc(x.e.g)}</small><small>「${esc(x.u.from)}」の詳しい内容が出ました</small></span><span class="who">${x.mine}</span></button>`; };
  const SHOW=4;
  return `<div class="imps"><h3>締切・大事なお知らせ <span class="cnt">${items.length}件</span></h3>${items.slice(0,SHOW).map(row).join("")}${items.length>SHOW?`<details><summary>ほか${items.length-SHOW}件を見る</summary>${items.slice(SHOW).map(row).join("")}</details>`:""}</div>`;
}
const _renderMyImp=renderMy;
renderMy=function(){ _renderMyImp(); const my=document.getElementById("my"); const h=importantHtml(); if(!h) return;
  const first=my.firstElementChild; first?first.insertAdjacentHTML("beforebegin",h):my.insertAdjacentHTML("afterbegin",h); };

// 詳しい画面（下から出る画面）を、指で下にスライドして閉じる。上の取っ手（─）をタップしても閉じる
// いちばん上までスクロールしている状態で下に引くと、画面ごと下がって閉じる（少しだけなら元に戻る）
(function(){
  const sh=document.getElementById("sheet"); if(!sh) return;
  let y0=null, dy=0;
  const reset=()=>{ sh.style.transition=""; sh.style.transform=""; };
  sh.addEventListener("touchstart",e=>{
    if(e.touches.length!==1||sh.scrollTop>0){ y0=null; return; }
    y0=e.touches[0].clientY; dy=0; sh.style.transition="none";
  },{passive:true});
  sh.addEventListener("touchmove",e=>{
    if(y0===null) return;
    if(e.touches.length!==1){ y0=null; reset(); return; }
    dy=e.touches[0].clientY-y0;
    if(dy<=0||sh.scrollTop>0){ sh.style.transform=""; if(dy<-8){ y0=null; reset(); } return; }
    e.preventDefault();
    sh.style.transform=`translate(-50%,${dy}px)`;
  },{passive:false});
  const end=()=>{ if(y0===null) return; y0=null; sh.style.transition="transform .2s ease";
    if(dy>70){ sh.style.transform="translate(-50%,100vh)"; setTimeout(()=>{ closeSheet(); reset(); },190); }
    else { sh.style.transform=""; setTimeout(reset,210); }
    dy=0; };
  sh.addEventListener("touchend",end); sh.addEventListener("touchcancel",end);
  sh.addEventListener("click",e=>{ if(e.target.closest&&e.target.closest(".grab")) closeSheet(); });
})();

/* ===== 予定の詳しい画面に「出演グループ」（同じ日の同じイベントに出るHEROINESのグループ） ===== */
function lineupOf(e){ const c=clusters(DATA.events.filter(x=>x.d===e.d)).find(c=>c.evs.includes(e)); return c?c.evs:[e]; }
function lineupHtml(e){
  const evs=lineupOf(e); const gs=[...new Set(evs.map(x=>x.g))]; if(gs.length<2) return "";
  const rows=evs.filter((x,i)=>evs.findIndex(y=>y.g===x.g)===i).map(x=>{ const [s,en]=span(x); const me=x===e;
    return `<button type="button" class="lu${me?" me":""}" data-lu="${DATA.events.indexOf(x)}"><span class="lut">${s?esc(s)+(en?"〜"+esc(en):""):"時間未定"}</span>${gpill(x.g)}${going.has(key(x))?'<span class="mk go">✓ 行く</span>':''}${oshi.has(x.g)?'<span class="lus">推し</span>':''}${me?'<span class="lun">この予定</span>':'<span class="lua">›</span>'}</button>`; }).join("");
  return `<div class="lubox"><div class="luh">🎤 出演グループ <small>${gs.length}組（HEROINESのグループのみ）</small></div>${rows}</div>`;
}
const _openSheetLU=openSheet;
openSheet=function(e){ _openSheetLU(e); const sh=document.getElementById("sheet"); const h=lineupHtml(e); if(!h) return;
  const at=sh.querySelector(".btns")||sh.querySelector(".mbox"); if(at) at.insertAdjacentHTML("beforebegin",h); else sh.insertAdjacentHTML("beforeend",h); };
// 公式の画像（フライヤーなど）を予定の詳しい画面に出す。タップで大きく見られる
function officialImgs(e){ const im=(e.im||[]).filter(u=>/^https:\/\/pbs\.twimg\.com\//.test(u)); if(!im.length) return "";
  const q=(u,n)=>u+(u.includes("?")?"&":"?")+"name="+n;
  const from=e.imf&&e.imf.length?`<small>（${e.imf.map(esc).join("・")}の告知より）</small>`:"";
  return `<div class="oimbox"><div class="luh">🖼 公式の画像 ${from}<small>タップで大きく見られます</small></div><div class="oims">${im.map(u=>`<img src="${esc(q(u,"small"))}" data-view="${esc(q(u,"large"))}" alt="公式の画像" loading="lazy">`).join("")}</div></div>`; }
const _openSheetIM=openSheet;
openSheet=function(e){ _openSheetIM(e); const sh=document.getElementById("sheet"); const h=officialImgs(e); if(!h) return;
  const at=sh.querySelector(".tks")||sh.querySelector(".lubox")||sh.querySelector(".btns"); if(at) at.insertAdjacentHTML("beforebegin",h); else sh.insertAdjacentHTML("beforeend",h); };
document.addEventListener("click", ev=>{ const b=ev.target.closest&&ev.target.closest("button[data-lu]"); if(!b) return; ev.stopImmediatePropagation();
  const x=DATA.events[+b.dataset.lu]; if(x&&!b.classList.contains("me")){ openSheet(x); document.getElementById("sheet").scrollTop=0; } }, true);

/* ===== ともだち（共有） ===== */
// 友達・グループの「行く」予定は、ネット上の保存場所（Firebase）でやりとりする
// FB_CONFIG が空のあいだは「準備中」と表示する。架空の友達は入れない（2026-12-06）
// 見せない設定はこの端末に保存し、見せない予定は最初から送らない（相手には届かない）
// Firebase の公開用の設定（プロジェクト live-yoteicho。アプリの中に書く前提の値で、秘密の鍵ではない）
const FB_CONFIG={apiKey:"AIzaSyCXHJxyQp_d-DKhKGvxpmEZtE3YuBiXZeA",authDomain:"live-yoteicho.firebaseapp.com",projectId:"live-yoteicho",
  storageBucket:"live-yoteicho.firebasestorage.app",messagingSenderId:"1028880394462",appId:"1:1028880394462:web:8baea5b8bd0aaeb0b0ba4f"};
const FB_VER="10.12.2";
const SH_COLORS=["#3B82F6","#10B981","#F59E0B","#8B5CF6","#EF4444","#06B6D4","#84CC16","#EC4899"];
let shSt={}; try{ shSt=JSON.parse(LS.getItem("sharemock")||"{}"); }catch(e){}
shSt.hide=shSt.hide||{}; shSt.nick=shSt.nick||""; shSt.pushed=shSt.pushed||{}; delete shSt.tog;
const shSave=()=>{ try{ LS.setItem("sharemock",JSON.stringify(shSt)); }catch(e){} };
const SH={state:FB_CONFIG?"idle":"off", err:"", uid:"", spaces:[], going:{}, tog:{}, subs:{}};
let shBE=null, shSpace="", shMon=TODAY.slice(0,7), shDay="";
function shFail(e){ console.warn("share",e); SH.err=String(e&&e.message||e||""); SH.state="error"; if(tab==="share") renderShare(); }
function shDocId(k){ return btoa(unescape(encodeURIComponent(k))).replace(/\//g,"_").replace(/\+/g,"-").replace(/=+$/,""); }
function shCode(){ const a=new Uint8Array(15); crypto.getRandomValues(a); return [...a].map(b=>b.toString(36).padStart(2,"0")).join("").slice(0,24); }
async function shFirebase(){
  const base=`https://www.gstatic.com/firebasejs/${FB_VER}/`;
  const [A,U,F]=await Promise.all([import(base+"firebase-app.js"),import(base+"firebase-auth.js"),import(base+"firebase-firestore.js")]);
  const app=A.initializeApp(FB_CONFIG), auth=U.getAuth(app);
  // 端末に控えを残して、次に開いたときはすぐ表示する（使えないブラウザでは控えなしで動く）
  let db; try{ db=F.initializeFirestore(app,{localCache:F.persistentLocalCache({tabManager:F.persistentMultipleTabManager()})}); }catch(e){ db=F.getFirestore(app); }
  const uid=await new Promise((res,rej)=>{ const off=U.onAuthStateChanged(auth,u=>{ if(u){ off(); res(u.uid); } }); U.signInAnonymously(auth).catch(rej); });
  window.__fb={F,db,uid};
  const {collection,doc,query,where,onSnapshot,setDoc,updateDoc,deleteDoc,arrayUnion,arrayRemove,serverTimestamp,deleteField}=F;
  return { uid,
    watchSpaces:cb=>onSnapshot(query(collection(db,"spaces"),where("members","array-contains",uid)),s=>cb(s.docs.map(d=>({id:d.id,...d.data()}))),shFail),
    watchSub:(sid,name,cb,onErr)=>onSnapshot(collection(db,"spaces",sid,name),s=>{ const o={}; s.docs.forEach(d=>o[d.id]=d.data()); cb(o); },e=>{ console.warn("share sub",e); onErr&&onErr(e); }),
    // 招待リンクはすぐ出す（保存場所への書き込みは後ろで続ける。done で書き終わりを待てる）
    create:(type,name,code)=>{ const r=doc(collection(db,"spaces")); const done=setDoc(r,{type,name,owner:uid,members:[uid],names:{[uid]:shSt.nick},invite:code,at:serverTimestamp()}); return {id:r.id,done}; },
    join:(sid,code)=>updateDoc(doc(db,"spaces",sid),{members:arrayUnion(uid),["names."+uid]:shSt.nick,joinCode:code}),
    leave:sid=>updateDoc(doc(db,"spaces",sid),{members:arrayRemove(uid),["names."+uid]:deleteField()}),
    rename:sid=>updateDoc(doc(db,"spaces",sid),{["names."+uid]:shSt.nick}),
    setGoing:(sid,keys)=>setDoc(doc(db,"spaces",sid,"going",uid),{keys,at:serverTimestamp()}),
    setTog:(sid,k,v)=>v?setDoc(doc(db,"spaces",sid,"tog",shDocId(k)),{...v,k,by:uid,at:serverTimestamp()}):deleteDoc(doc(db,"spaces",sid,"tog",shDocId(k))),
  };
}
// 保存場所とのやりとりを始める（試験では、同じ形の作り物を渡せる）
async function shUseBackend(be){
  shBE=be; SH.uid=be.uid; SH.state="ready"; SH.err="";
  be.watchSpaces(list=>{
    SH.spaces=list.filter(s=>(s.members||[]).includes(SH.uid));
    const ids=new Set(SH.spaces.map(s=>s.id));
    Object.keys(SH.subs).forEach(id=>{ if(!ids.has(id)){ SH.subs[id].forEach(f=>{ try{ f&&f(); }catch(e){} }); delete SH.subs[id]; } });
    SH.spaces.forEach(s=>{ if(!SH.subs[s.id]) shAttach(s.id,0); });
    if(!SH.spaces.find(s=>s.id===shSpace)) shSpace=SH.spaces[0]?SH.spaces[0].id:"";
    shPushSoon(); if(tab==="share") renderShare();
  });
  await shJoinFromLink();
}
// グループの中身（行く・一緒に行く）を読み始める。作った直後は保存場所への反映が間に合わず断られることがあるので、少し待ってやり直す
function shAttach(id,tries){
  let failed=false;
  const retry=()=>{ if(failed) return; failed=true; (SH.subs[id]||[]).forEach(f=>{ try{ f&&f(); }catch(e){} }); delete SH.subs[id];
    if(tries<6&&SH.spaces.find(x=>x.id===id)) setTimeout(()=>{ if(!SH.subs[id]&&SH.spaces.find(x=>x.id===id)) shAttach(id,tries+1); },600*(tries+1)); };
  SH.subs[id]=[shBE.watchSub(id,"going",o=>{ SH.going[id]=o; if(tab==="share") renderShare(); },retry),
               shBE.watchSub(id,"tog",o=>{ SH.tog[id]=o; if(tab==="share") renderShare(); },retry)];
}
let shStarting=null;
function shStart(){
  if(!FB_CONFIG||SH.state==="ready") return Promise.resolve();
  if(shStarting&&SH.state==="connecting") return shStarting;
  SH.state="connecting"; if(tab==="share") renderShare();
  shStarting=(async()=>{ try{ await shUseBackend(await shFirebase()); }catch(e){ shFail(e); } })();
  return shStarting;
}
// 友達に送る「行く」：今日以降の予定だけ。見せない設定にしたものは送らない
function shVisible(sid){ const hide=new Set(shSt.hide[sid]||[]); return [...going].filter(k=>{ const d=k.split("|")[1]||""; return d>=TODAY&&!hide.has(k); }).sort(); }
let shPushT=0;
function shPushSoon(){ if(!shBE) return; clearTimeout(shPushT); shPushT=setTimeout(()=>{
  SH.spaces.forEach(s=>{ const keys=shVisible(s.id), j=JSON.stringify(keys); if(shSt.pushed[s.id]===j) return;
    shSt.pushed[s.id]=j; shSave(); shBE.setGoing(s.id,keys).catch(e=>{ console.warn("share push",e); delete shSt.pushed[s.id]; shSave(); }); }); },250); }
// 名前などを入れる小さな画面（iPhoneの標準の入力窓 prompt はホーム画面のアプリで出ないことがあるので、アプリの中で出す。2026-12-22）
function askText(title,desc,value,max){ return new Promise(res=>{ document.getElementById("askbox")?.remove();
  const w=document.createElement("div"); w.id="askbox"; w.className="askd"; w.innerHTML=`<div class="unbg"></div><div class="unc" role="dialog" aria-label="${esc(title)}"><h3>${esc(title)}</h3><p>${esc(desc)}</p><input id="askin" type="text" maxlength="${max}" autocomplete="off" aria-label="${esc(title)}"><div class="unb"><button type="button" data-ak="no">やめる</button><button type="button" data-ak="ok" class="on">決める</button></div></div>`;
  document.body.appendChild(w); const inp=w.querySelector("#askin"); inp.value=value||""; setTimeout(()=>inp.focus(),50);
  const end=v=>{ w.remove(); res(v); };
  w.addEventListener("click",ev=>{ ev.stopPropagation(); const b=ev.target.closest("[data-ak]"); if(ev.target.classList.contains("unbg")||(b&&b.dataset.ak==="no")) end(null); else if(b) end(inp.value); });
  inp.addEventListener("keydown",ev=>{ if(ev.key==="Enter"&&!ev.isComposing) end(inp.value); }); }); }
async function shAskNick(){ if(shSt.nick) return true; const v=await askText("あなたの名前","友達に見える名前を決めてください（10文字まで）","",10); if(v===null) return false;
  const n=guard(v.trim()).slice(0,10); if(!n){ toast("名前を入れてください"); return false; } shSt.nick=n; shSave(); return true; }
async function shJoinFromLink(){
  const m=/[?&]join=([A-Za-z0-9_-]+)\.([a-z0-9]+)/.exec(location.search); if(!m||!shBE) return;
  history.replaceState(null,"",location.pathname);
  if(!(await shAskNick())) return;
  try{ await shBE.join(m[1],m[2]); shSt.on=1; shSave(); shSpace=m[1]; tab="share";
    document.querySelectorAll("#nav button").forEach(x=>x.classList.toggle("on",x.dataset.tab==="share")); render(); toast("参加しました"); }
  catch(e){ console.warn(e); toast("参加できませんでした。招待リンクが古いか、人数がいっぱいの可能性があります"); }
}
function shLink(sp){ return location.origin+location.pathname+"?join="+sp.id+"."+sp.invite; }
function shColor(sp,u){ if(u===SH.uid) return "var(--a1)"; const i=(sp.members||[]).filter(x=>x!==SH.uid).indexOf(u); return SH_COLORS[(i<0?0:i)%SH_COLORS.length]; }
function shName(sp,u){ return u===SH.uid?(shSt.nick||"自分"):((sp.names||{})[u]||"名前なし"); }
function shTitle(sp){ if(sp.type==="group") return sp.name||"グループ"; const o=(sp.members||[]).find(u=>u!==SH.uid); return o?shName(sp,o):"招待中"; }
function shGoingOf(sp,u){ if(u===SH.uid) return going; const d=(SH.going[sp.id]||{})[u]; return new Set(d&&d.keys||[]); }
function shTogOf(sp,k){ return Object.values(SH.tog[sp.id]||{}).find(t=>t.k===k); }
function shItems(sp){
  const fut=DATA.events.filter(e=>e.d>=TODAY), hide=new Set(shSt.hide[sp.id]||[]);
  return fut.map(e=>{ const k=key(e), who=[]; (sp.members||[]).forEach(u=>{ if(shGoingOf(sp,u).has(k)) who.push(u); });
    return {e,k,who,hidden:hide.has(k)}; }).filter(x=>x.who.length);
}
function shAv(sp,u){ const n=shName(sp,u); return `<span class="av" style="--c:${shColor(sp,u)}" title="${esc(n)}">${esc(n.slice(0,1))}</span>`; }
function renderShare(){
  const el=document.getElementById("share"); if(!el) return;
  const top=`<div class="shtop"><div><small>あなたの名前（友達に見える名前）</small><b>${shSt.nick?esc(shSt.nick):"未設定"}</b> <button type="button" class="shnm" data-shnick="1">${shSt.nick?"変える":"決める"}</button></div><button type="button" class="btn sub" data-shinv="1">＋ 招待する</button></div>`;
  const mineList=()=>{ const mine=DATA.events.filter(e=>e.d>=TODAY&&going.has(key(e))).sort((a,b)=>a.d.localeCompare(b.d));
    return `<div class="rmon">友達に共有される予定（あなたの「行く」・${mine.length}件）</div>`+(mine.length?mine.map(e=>`<button type="button" class="shrow" data-open="${esc(key(e))}">${datePlate(e.d)}<span class="sb"><span class="gp" style="--c:${color(e.g)}">${esc(e.g)}</span><b>${esc(cleanTitle(e.t))}</b>${e.v?`<small>${esc(e.v)}</small>`:""}</span></button>`).join(""):'<div class="empty small">「行く」を付けたライブが、ここに自動で入ります</div>'); };
  if(SH.state==="connecting"&&!SH.spaces.length&&shSt.on){ el.innerHTML=top+'<div class="empty small">読み込んでいます…</div>'; return; }
  if(SH.state==="error"){ el.innerHTML=top+`<div class="emptyc"><div class="ei">⚠️</div><b>友達の予定を読み込めませんでした</b><p>電波のよいところで、もう一度ためしてください</p><button type="button" class="btn" data-shretry="1">もう一度つなぐ</button></div>`; return; }
  if(!SH.spaces.length){
    el.innerHTML=top+`<div class="emptyc"><div class="ei">👥</div><b>まだ友達・グループがいません</b><p>${FB_CONFIG?"「＋ 招待する」から招待リンクを作って、友達に送ってください。":"友達とつながる仕組みは準備中です。"}<br>つながると、ここに共有カレンダーが出ます</p></div>`+mineList()
      +`<p class="shnote">友達やグループのカレンダーの中でだけ、予定を見せないようにもできます（自分の「行く」はそのままです）</p>`;
    return;
  }
  const sp=SH.spaces.find(x=>x.id===shSpace)||SH.spaces[0]; shSpace=sp.id;
  const alone=(sp.members||[]).length<2;
  const items=shItems(sp), myHidden=items.filter(x=>x.hidden&&x.who.includes(SH.uid));
  const shown=x=>x.who.filter(u=>!(u===SH.uid&&x.hidden));
  const [Y,M]=shMon.split("-").map(Number); const first=new Date(Date.UTC(Y,M-1,1)).getUTCDay(), nd=new Date(Date.UTC(Y,M,0)).getUTCDate();
  const byDay={}; items.forEach(x=>{ if(x.e.d.slice(0,7)!==shMon) return; const w=shown(x); if(!w.length) return; (byDay[x.e.d]=byDay[x.e.d]||new Set()); w.forEach(u=>byDay[x.e.d].add(u)); });
  let cal=""; for(let i=0;i<first;i++) cal+="<span></span>";
  for(let d=1;d<=nd;d++){ const ds=`${shMon}-${String(d).padStart(2,"0")}`; const w=[...(byDay[ds]||[])];
    cal+=`<button type="button" class="scd${ds===TODAY?" td":""}${ds===shDay?" on":""}${ds<TODAY?" past":""}" data-shday="${ds}" ${w.length?"":"disabled"}><b>${d}</b><span class="shdots">${w.slice(0,4).map(u=>`<i style="--c:${shColor(sp,u)}"></i>`).join("")}</span></button>`; }
  const list=items.filter(x=>shDay?x.e.d===shDay:x.e.d.slice(0,7)===shMon).filter(x=>shown(x).length);
  el.innerHTML=top+`<div class="shsp">${SH.spaces.map(x=>`<button type="button" class="chip ${x.id===sp.id?"on":""}" data-shsp="${esc(x.id)}">${x.type==="group"?"👥 ":""}${esc(shTitle(x))}</button>`).join("")}</div>
   ${alone?`<div class="shwait"><b>${sp.type==="group"?"メンバーを招待しましょう":"友達の参加を待っています"}</b><p>招待リンクを送ると、相手が開いたときに参加できます</p><button type="button" class="btn sub" data-shlink="${esc(sp.id)}">招待リンクを送る</button></div>`:""}
   <div class="shmem">${(sp.members||[]).map(u=>`<span class="shmm">${shAv(sp,u)}${esc(shName(sp,u))}</span>`).join("")}${sp.type==="group"&&!alone?`<button type="button" class="shnm" data-shlink="${esc(sp.id)}">＋ 招待</button>`:""}</div>
   <div class="shcal"><div class="shch"><button type="button" data-shmon="-1" ${shMon<=TODAY.slice(0,7)?"disabled":""} aria-label="前の月">‹</button><b>${Y}年${M}月</b><button type="button" data-shmon="1" aria-label="次の月">›</button></div>
    <div class="scw">${WD.map(w=>`<span>${w}</span>`).join("")}</div><div class="scg">${cal}</div></div>
   ${shDay?`<div class="shday"><b>${md(shDay)}(${WD[dow(shDay)]})の予定</b><button type="button" data-shday="">月の一覧に戻る</button></div>`:""}
   <div class="shlist">${list.map(x=>{ const t=shTogOf(sp,x.k); const w=shown(x);
     return `<button type="button" class="shrow" data-shk="${esc(x.k)}">${datePlate(x.e.d)}<span class="sb"><span class="gp" style="--c:${color(x.e.g)}">${esc(x.e.g)}</span><b>${esc(cleanTitle(x.e.t))}</b>
       <span class="shwa">${w.map(u=>shAv(sp,u)).join("")}<small>${w.map(u=>esc(shName(sp,u))).join("・")}</small></span>
       ${t?`<span class="shtog">🤝 一緒に行く：${[t.by,...(t.with||[]).filter(u=>u!==t.by)].map(u=>esc(shName(sp,u))).join("・")}${t.note?`<br><small>📝 ${esc(String(t.note).split("\n")[0].slice(0,40))}</small>`:""}</span>`:""}</span></button>`; }).join("")
     ||`<div class="empty small">${shDay?"この日の予定はありません":"この月に共有されている予定はありません"}</div>`}</div>
   ${myHidden.length?`<details class="shhid"><summary>このカレンダーで見せていない自分の予定（${myHidden.length}件）</summary>${myHidden.map(x=>`<div class="hr"><span>${md(x.e.d)} ${esc(SHORT[x.e.g]||x.e.g)}・${esc(cleanTitle(x.e.t))}</span><button type="button" data-shshow="${esc(x.k)}">見せる</button></div>`).join("")}</details>`:""}
   <p class="shnote">自分の「行く」は自動でここに入ります。このカレンダーで外しても、自分の「行く」はそのままです。</p>
   <button type="button" class="shleave" data-shleave="${esc(sp.id)}">${sp.type==="group"?"このグループから抜ける":"この友達との共有をやめる"}</button>`;
}
function shOpen(k){ const sp=SH.spaces.find(x=>x.id===shSpace); if(!sp) return; const x=shItems(sp).find(i=>i.k===k); if(!x) return;
  const t=shTogOf(sp,k), iGo=going.has(k), others=(sp.members||[]).filter(u=>u!==SH.uid);
  const sel=new Set(t?(t.with||[]):(sp.type==="friend"?others:x.who.filter(u=>u!==SH.uid)));
  const sh=document.getElementById("sheet");
  sh.innerHTML=`<div class="grab"></div><div class="tkhead">${datePlate(x.e.d)}<div><div style="font-size:13px;color:var(--sub);font-weight:700">${x.e.tm&&x.e.tm[0]?esc(String(x.e.tm[0]).replace("-","〜")):"時間未定"}${x.e.v?"・"+esc(x.e.v):""}</div></div></div>
   <div class="g" style="color:${color(x.e.g)};font-size:13px">${esc(x.e.g)}</div><h2>${esc(cleanTitle(x.e.t))}</h2>
   <div class="shwho">${x.who.filter(u=>!(u===SH.uid&&x.hidden)).map(u=>`<span class="shmm">${shAv(sp,u)}${esc(shName(sp,u))}</span>`).join("")}</div>
   ${others.length?`<div class="togbox"><div class="tgh">🤝 一緒に行く</div>
    ${t&&t.by!==SH.uid?`<p class="tgs">${esc(shName(sp,t.by))}さんが決めた予定です</p>`:""}
    ${sp.type==="group"?`<p class="tgs">誰と行くか選んでください</p><div class="tgm">${others.map(u=>`<label class="tgc"><input type="checkbox" data-tgw="${esc(u)}" ${sel.has(u)?"checked":""}>${shAv(sp,u)}${esc(shName(sp,u))}${x.who.includes(u)?"":"<small>（まだ行くにしていない）</small>"}</label>`).join("")}</div>`
      :`<p class="tgs">${esc(shTitle(sp))}さんと一緒に行く予定にします</p>`}
    <label class="mlab" for="tgnote">備考（集合時間・場所、移動や宿など）</label>
    <textarea id="tgnote" rows="3" placeholder="例：17時に渋谷駅ハチ公前で集合。終わったらごはん">${t?esc(t.note||""):""}</textarea>
    ${iGo?"":`<p class="tgs warn">「一緒に行く」にすると、自分の予定にも「行く」が付きます</p>`}
    <div class="btns"><button type="button" class="btn" data-tgsave="${esc(k)}">${t?"保存する":"一緒に行く"}</button>${t?`<button type="button" class="btn sub" data-tgdel="${esc(k)}">一緒に行くをやめる</button>`:""}</div></div>`:""}
   ${iGo?`<button type="button" class="shhide" data-shhide="${esc(k)}">${x.hidden?"このカレンダーで見せる":"このカレンダーでは自分の予定を見せない"}</button><p class="tgs">見せない設定は、このカレンダーの中だけです。自分の「行く」は変わりません</p>`:""}`;
  sh.style.display="block"; document.getElementById("bg").style.display="block"; }
function shInviteSheet(sp){ const link=shLink(sp); const sh=document.getElementById("sheet");
  sh.innerHTML=`<div class="grab"></div><h2>招待リンク</h2><p class="tgs">${sp.type==="group"?`「${esc(sp.name)}」に`:""}このリンクを友達に送ってください。開くと${sp.type==="group"?"グループに参加":"あなたと予定を共有"}できます。リンクを知っている人は誰でも参加できるので、送る相手に気をつけてください</p>
   <div class="shlinkbox">${esc(link)}</div><div class="btns">${navigator.share?`<button type="button" class="btn" data-shshare="${esc(sp.id)}">リンクを送る</button>`:""}<button type="button" class="btn sub" data-shcopy="${esc(sp.id)}">コピーする</button></div>`;
  sh.style.display="block"; document.getElementById("bg").style.display="block"; }
function shNewSheet(){ const sh=document.getElementById("sheet");
  sh.innerHTML=`<div class="grab"></div><h2>招待する</h2><div class="btns"><button type="button" class="btn" data-shnew="friend">👤 友達と共有する</button><button type="button" class="btn sub" data-shnew="group">👥 グループを作る</button></div><p class="tgs">グループは何人でも入れます（30人まで）。友達は1対1の共有です</p>`;
  sh.style.display="block"; document.getElementById("bg").style.display="block"; }
const SH_INTRO=[["👥","友達・グループと予定を共有","招待リンクを送ると、友達やグループのみんなと「行く」ライブを1つのカレンダーで見られます"],
 ["✨","自分の予定は自動で入る","「行く」を付けたライブは、共有カレンダーに自動で入ります。あとから付けた分も自動で追加されます"],
 ["🙈","見せたくない予定は外せる","共有カレンダーの中でだけ外せます。自分の「行く」はそのまま残ります"],
 ["🤝","一緒に行くライブを決める","カレンダーからライブを選んで「一緒に行く」。グループでは誰と行くかも選べます。集合時間などは備考に書けます"]];
let shIntroI=0;
function shIntro(){ const v=document.getElementById("shintro")||Object.assign(document.body.appendChild(document.createElement("div")),{id:"shintro"});
  const [ic,t,d]=SH_INTRO[shIntroI]; const last=shIntroI===SH_INTRO.length-1;
  v.className="shintro"; v.innerHTML=`<div class="sic"><div class="sii">${ic}</div><h3>${esc(t)}</h3><p>${esc(d)}</p><div class="sidots">${SH_INTRO.map((_,i)=>`<i class="${i===shIntroI?"on":""}"></i>`).join("")}</div>
   <div class="btns"><button type="button" class="btn" data-shi="next">${last?"はじめる":"次へ"}</button>${last?"":`<button type="button" class="btn sub" data-shi="skip">スキップ</button>`}</div></div>`; v.style.display="flex"; }
const _renderS=render;
render=function(){ _renderS(); const S=tab==="share", el=document.getElementById("share"); if(el) el.style.display=S?"block":"none";
  if(S){ document.getElementById("settings").style.display="none"; renderShare(); if(!shSt.intro){ shIntroI=0; shIntro(); }
    if(FB_CONFIG&&SH.state==="idle") shStart(); } // ともだちを開いたら、先につないでおく（招待リンクを早く作れるように）
  shPushSoon(); };
const _closeSheetS=closeSheet; closeSheet=function(){ _closeSheetS(); if(tab==="share") renderShare(); };
document.addEventListener("click", async ev=>{ const t=ev.target; if(!t.closest) return; const sp=SH.spaces.find(x=>x.id===shSpace);
  let b; const st=()=>ev.stopImmediatePropagation();
  if(t.id==="shintro"){ st(); shSt.intro=1; shSave(); t.style.display="none"; return; } // 外側を押しても閉じる
  if(b=t.closest("[data-shi]")){ st(); if(b.dataset.shi==="next"&&shIntroI<SH_INTRO.length-1){ shIntroI++; shIntro(); return; } shSt.intro=1; shSave(); document.getElementById("shintro").style.display="none"; return; }
  if(b=t.closest("button[data-shsp]")){ st(); shSpace=b.dataset.shsp; shDay=""; renderShare(); return; }
  if(b=t.closest("button[data-shmon]")){ st(); const [y,m]=shMon.split("-").map(Number); shMon=new Date(Date.UTC(y,m-1+Number(b.dataset.shmon),1)).toISOString().slice(0,7); shDay=""; renderShare(); return; }
  if(b=t.closest("button[data-shday]")){ st(); shDay=b.dataset.shday===shDay?"":b.dataset.shday; renderShare(); return; }
  if(b=t.closest("button[data-shk]")){ st(); shOpen(b.dataset.shk); return; }
  if(b=t.closest("button[data-open]")){ st(); const e=DATA.events.find(x=>key(x)===b.dataset.open); if(e) openSheet(e); return; }
  if(b=t.closest("button[data-shretry]")){ st(); SH.state="idle"; shStart(); return; }
  if(b=t.closest("button[data-shnick]")){ st(); const v=await askText("あなたの名前","友達に見える名前（10文字まで）",shSt.nick||"",10); if(v===null) return; const n=guard(v.trim()).slice(0,10); if(!n) return;
    shSt.nick=n; shSave(); renderShare(); if(shBE) SH.spaces.forEach(s=>shBE.rename(s.id).catch(e=>console.warn(e))); return; }
  if(b=t.closest("button[data-shinv]")){ st(); if(!FB_CONFIG&&!shBE){ toast("友達とつながる仕組みは準備中です。使えるようになったらお知らせします"); return; }
    if(!(await shAskNick())) return; shNewSheet(); if(!shBE) shStart(); return; }
  if(b=t.closest("button[data-shnew]")){ st(); const type=b.dataset.shnew; let name="";
    if(type==="group"){ const v=await askText("グループの名前","友達グループの名前（20文字まで）","",20); if(v===null) return; name=guard(v.trim()).slice(0,20); if(!name){ toast("グループの名前を入れてください"); return; } }
    if(!shBE){ b.disabled=true; b.textContent="つないでいます…"; await shStart(); if(!shBE){ toast("つながりませんでした。電波のよいところで、もう一度ためしてください"); closeSheet(); return; } }
    try{ const code=shCode(); const {id,done}=shBE.create(type,name,code); shSt.on=1; shSave(); shSpace=id;
      shInviteSheet({id,type,name,invite:code});
      done.catch(e=>{ console.warn(e); toast("作れませんでした。電波のよいところで、もう一度ためしてください"); }); }catch(e){ console.warn(e); toast("作れませんでした。電波のよいところで、もう一度ためしてください"); } return; }
  if(b=t.closest("button[data-shlink]")){ st(); const s=SH.spaces.find(x=>x.id===b.dataset.shlink); if(s) shInviteSheet(s); return; }
  if(b=t.closest("button[data-shshare]")){ st(); const s=SH.spaces.find(x=>x.id===b.dataset.shshare)||{id:b.dataset.shshare,invite:(SH.spaces.find(x=>x.id===b.dataset.shshare)||{}).invite};
    const link=document.querySelector(".shlinkbox")?.textContent||shLink(s); try{ await navigator.share({title:"ヒロナビ",text:"ヒロナビで、行くライブを共有しよう",url:link}); }catch(e){} return; }
  if(b=t.closest("button[data-shcopy]")){ st(); const link=document.querySelector(".shlinkbox")?.textContent||""; try{ await navigator.clipboard.writeText(link); toast("コピーしました"); }catch(e){ toast("コピーできませんでした。リンクを長押ししてコピーしてください"); } return; }
  if(b=t.closest("button[data-shleave]")){ st(); if(!confirm("共有をやめますか？（相手のカレンダーから、あなたの予定が消えます）")) return;
    try{ await shBE.leave(b.dataset.shleave); delete shSt.pushed[b.dataset.shleave]; shSave(); toast("共有をやめました"); }catch(e){ toast("できませんでした。もう一度ためしてください"); } return; }
  if(!sp) return;
  if(b=t.closest("button[data-shshow]")){ st(); shSt.hide[sp.id]=(shSt.hide[sp.id]||[]).filter(k=>k!==b.dataset.shshow); shSave(); shPushSoon(); renderShare(); toast("このカレンダーで見せるようにしました"); return; }
  if(b=t.closest("button[data-shhide]")){ st(); const k=b.dataset.shhide; const h=new Set(shSt.hide[sp.id]||[]); h.has(k)?h.delete(k):h.add(k); shSt.hide[sp.id]=[...h]; shSave(); shPushSoon(); toast(h.has(k)?"このカレンダーでは見せないようにしました":"このカレンダーで見せるようにしました"); closeSheet(); return; }
  if(b=t.closest("button[data-tgsave]")){ st(); const k=b.dataset.tgsave; const others=(sp.members||[]).filter(u=>u!==SH.uid);
    const w=sp.type==="group"?[...document.querySelectorAll("[data-tgw]")].filter(c=>c.checked).map(c=>c.dataset.tgw):others;
    if(!w.length){ toast("一緒に行く人を選んでください"); return; }
    const note=guard((document.getElementById("tgnote").value||"").slice(0,500));
    if(!going.has(k)){ going.add(k); save(); }
    const h=new Set(shSt.hide[sp.id]||[]); h.delete(k); shSt.hide[sp.id]=[...h]; shSave(); shPushSoon();
    try{ await shBE.setTog(sp.id,k,{with:w,note}); toast("一緒に行く予定にしました"); closeSheet(); }catch(e){ toast("保存できませんでした。もう一度ためしてください"); } return; }
  if(b=t.closest("button[data-tgdel]")){ st(); try{ await shBE.setTog(sp.id,b.dataset.tgdel,null); toast("一緒に行くをやめました（自分の「行く」はそのままです）"); closeSheet(); }catch(e){ toast("できませんでした。もう一度ためしてください"); } return; }
}, true);
// 共有を使ったことがある端末と、招待リンクから開いたときだけ、保存場所につなぐ
if(FB_CONFIG&&(shSt.on||/[?&]join=/.test(location.search))) setTimeout(shStart,300);

/* ===== チェキを「誰と撮ったか」で残す ===== */
// 記録の形：memos[k].ck = {メンバーの名前: 枚数}。合計は c にも入れる（前の記録・引き継ぎコードと合わせるため）
// 名前を付けずに数えていた前の枚数は「名前なし」として残す（あとで−で減らして、名前を付け直せる）
const NONAME="名前なし";
function ckOf(m){ if(!m) return {}; if(m.ck&&typeof m.ck==="object") return Object.assign({},m.ck); return m.c?{[NONAME]:m.c}:{}; }
function ckSet(m,ck){ Object.keys(ck).forEach(n=>{ if(!(ck[n]>0)) delete ck[n]; }); m.ck=ck; m.c=Object.values(ck).reduce((a,b)=>a+b,0); }
function ckText(ck){ return Object.entries(ck).sort((a,b)=>(a[0]===NONAME)-(b[0]===NONAME)||b[1]-a[1]).map(([n,v])=>`${n}×${v}`).join("・"); }
function ckNames(g){ const c={}; Object.values(memos).forEach(m=>{ if(!m||m.g!==g) return; Object.entries(ckOf(m)).forEach(([n,v])=>{ if(n!==NONAME) c[n]=(c[n]||0)+v; }); });
  return Object.keys(c).sort((a,b)=>c[b]-c[a]); }
function ckHtml(){ const m=memoOf(memoKey)||{}; const ck=ckOf(m); const names=Object.keys(ck).sort((a,b)=>(a===NONAME)-(b===NONAME)||ck[b]-ck[a]);
  const sug=ckNames(memoEv?memoEv.g:"").filter(n=>!(n in ck)).slice(0,12);
  return `<div class="ckbox" id="ckbox"><div class="ckh"><span>撮ったチェキ</span><b>${m.c||0}枚</b></div>
   ${names.map(n=>`<div class="ckr"><span class="ckn${n===NONAME?" nn":""}">${esc(n)}</span><div class="ctr"><button type="button" data-ck="${esc(n)}" data-d="-1" aria-label="1枚減らす">−</button><b>${ck[n]}</b><span>枚</span><button type="button" data-ck="${esc(n)}" data-d="1" aria-label="1枚増やす">＋</button></div></div>`).join("")}
   ${sug.length?`<div class="cks"><small>前に撮ったメンバー</small>${sug.map(n=>`<button type="button" class="chip" data-ck="${esc(n)}" data-d="1">＋ ${esc(n)}</button>`).join("")}</div>`:""}
   <div class="cka"><input type="text" id="ckin" maxlength="20" placeholder="一緒に撮ったメンバー" autocomplete="off" autocorrect="off" data-form-type="other" enterkeyhint="done"><button type="button" data-ckadd="1">追加</button></div></div>`; }
const _memoHtmlCk=memoHtml;
memoHtml=function(k){ const h=_memoHtmlCk(k); const i=h.indexOf('<div class="chk">'), j=h.indexOf('<label class="mlab"'); return i<0||j<0?h:h.slice(0,i)+ckHtml()+h.slice(j); };
function ckBump(n,d){ n=guard(String(n||"").trim()).slice(0,20); if(!n){ toast("メンバーの名前を入れてください"); return; }
  const m=memoEnsure(memoKey,memoEv); const ck=ckOf(m); ck[n]=Math.max(0,(ck[n]||0)+d); ckSet(m,ck); m.at=Date.now(); memoClean(memoKey); saveMemos();
  const box=document.getElementById("ckbox"); if(box) box.outerHTML=ckHtml(); }
document.addEventListener("click", ev=>{ const t=ev.target; if(!t.closest) return;
  const b=t.closest("button[data-ck]"); if(b){ ev.stopImmediatePropagation(); ckBump(b.dataset.ck,Number(b.dataset.d)); return; }
  if(t.closest("button[data-ckadd]")){ ev.stopImmediatePropagation(); const inp=document.getElementById("ckin"); ckBump(inp&&inp.value,1); return; }
}, true);
document.addEventListener("keydown", ev=>{ if(ev.target.id!=="ckin"||ev.key!=="Enter"||ev.isComposing) return; ev.preventDefault(); ckBump(ev.target.value,1); });

/* ===== きろく：行ったライブ・チェキ・写真・会話のメモをまとめて見る ===== */
// 行く予定にしたライブは、一覧から消えても後で見られるように、日付・グループ・タイトル・会場をこの端末に控えておく
let gone={}; try{ gone=JSON.parse(LS.getItem("gonelog")||"{}"); }catch(e){}
function syncGone(){ let ch=false;
  DATA.events.forEach(e=>{ const k=key(e); if(!going.has(k)) return; const s={d:e.d,g:e.g,t:e.t,v:e.v||"",tm:(e.tm&&e.tm[0])||""};
    if(JSON.stringify(gone[k])!==JSON.stringify(s)){ gone[k]=s; ch=true; } });
  if(ch) try{ LS.setItem("gonelog",JSON.stringify(gone)); }catch(e){} }
function infoOf(k){ const ev=DATA.events.find(x=>key(x)===k); if(ev) return {d:ev.d,g:ev.g,t:ev.t,v:ev.v||""};
  if(gone[k]) return gone[k]; if(memos[k]) return memos[k];
  const a=k.split("|"); return {g:a[0]||"",d:a[1]||"",t:a.slice(2).join("|"),v:""}; }
function recItems(){ const ks=new Set();
  going.forEach(k=>{ const i=infoOf(k); if(i.d&&i.d<=TODAY) ks.add(k); });
  Object.keys(memos).forEach(k=>{ if(hasMemo(k)) ks.add(k); });
  return [...ks].map(k=>{ const i=infoOf(k), m=memos[k]||{}; return {k,d:i.d,g:i.g,t:i.t,v:i.v||"",c:m.c||0,p:m.p||0,m:(m.m||"").trim(),ck:ckOf(m),went:going.has(k)}; })
    .filter(x=>/^\d{4}-\d\d-\d\d$/.test(x.d)).sort((a,b)=>b.d.localeCompare(a.d)||a.g.localeCompare(b.g)); }
async function photoAll(){ try{ const db=await PDB(); return await new Promise(res=>{ const rq=db.transaction("photos").objectStore("photos").getAll(); rq.onsuccess=()=>res((rq.result||[]).sort((a,b)=>b.at-a.at)); rq.onerror=()=>res([]); }); }catch(e){ return []; } }
let recView="live", recG="", recQ="", recMem=null, recUrls=[];
const recFree=()=>{ recUrls.forEach(u=>URL.revokeObjectURL(u)); recUrls=[]; };
function renderRec(){
  const el=document.getElementById("rec"); if(!el) return; syncGone(); recFree();
  const all=recItems(), items=(recG?all.filter(x=>x.g===recG):all).filter(x=>!recMem||(x.g===recMem.g&&x.ck[recMem.n]>0));
  const went=all.filter(x=>x.d<=TODAY).length, ch=all.reduce((a,x)=>a+x.c,0), ph=all.reduce((a,x)=>a+x.p,0), mm=all.filter(x=>x.m).length;
  const groups=[...new Set(all.map(x=>x.g))].filter(g=>g!=="HEROINES");
  let h=`<div class="rstats"><div><b>${went}</b><span>行ったライブ</span></div><div><b>${ch}</b><span>チェキ</span></div><div><b>${ph}</b><span>写真</span></div><div><b>${mm}</b><span>メモ</span></div></div>
   <div class="rseg">${[["live","ライブ"],["cheki","チェキ"],["photo","写真"],["memo","メモ"]].map(([v,n])=>`<button type="button" data-rv="${v}" class="${recView===v?"on":""}">${n}</button>`).join("")}</div>`;
  if(groups.length>1) h+=`<div class="rgs"><button type="button" class="chip ${recG?"":"on"}" data-rg="">すべて</button>${groups.map(g=>`<button type="button" class="chip ${recG===g?"on":""}" data-rg="${esc(g)}">${esc(g)}</button>`).join("")}</div>`;
  if(!all.length){ el.innerHTML=h+`<div class="emptyc"><div class="ei">📝</div><b>まだ記録がありません</b><p>ライブに「行く」を付けておくと、終わったあとここに並びます。<br>予定を開いて、いちばん下の「ライブの記録」にチェキの枚数・会話のメモ・写真を残せます</p></div>`; return; }
  if(recMem&&recView==="live") h+=`<div class="rmem"><span><b>${esc(recMem.n)}</b>（${esc(recMem.g)}）とチェキを撮ったライブ</span><button type="button" data-rmclear="1">すべて表示</button></div>`;
  if(recView==="cheki"){
    const agg={}; items.forEach(x=>Object.entries(x.ck).forEach(([n,v])=>{ const id=x.g+"|"+n; const a=agg[id]||(agg[id]={g:x.g,n,c:0,l:0,last:""}); a.c+=v; a.l++; if(x.d>a.last) a.last=x.d; }));
    const rows=Object.values(agg).sort((a,b)=>(a.n===NONAME)-(b.n===NONAME)||b.c-a.c||b.last.localeCompare(a.last));
    el.innerHTML=h+(rows.length?`<div class="ckrank">${rows.map((a,i)=>`<button type="button" class="ckm" data-rmg="${esc(a.g)}" data-rmn="${esc(a.n)}"><span class="no">${i+1}</span><span class="nm"><b>${esc(a.n)}</b><span class="gp" style="--c:${color(a.g)}">${esc(a.g)}</span></span><span class="ct"><b>${a.c}</b>枚<small>${a.l}ライブ・最後 ${md(a.last)}</small></span></button>`).join("")}</div>`
      :'<div class="empty small">チェキの記録はまだありません。予定の「ライブの記録」で、一緒に撮ったメンバーと枚数を残せます</div>');
    return;
  }
  if(recView==="live"){
    let mon="";
    h+=items.map(x=>{ const ym=x.d.slice(0,7); const hd=ym!==mon?`<div class="rmon">${+ym.slice(0,4)}年${+ym.slice(5,7)}月</div>`:""; mon=ym;
      const fut=x.d>TODAY;
      return hd+`<button type="button" class="stub" data-rec="${esc(x.k)}">${datePlate(x.d)}<span class="sb"><span class="gp" style="--c:${color(x.g)}">${esc(x.g)}</span><b>${esc(cleanTitle(x.t))}</b>${x.v?`<small>${esc(x.v)}</small>`:""}
        <span class="bd">${fut?'<i class="fu">これから</i>':""}${x.c?`<i>チェキ ${esc(ckText(x.ck))}</i>`:""}${x.p?`<i>写真 ${x.p}枚</i>`:""}${x.m?"<i>メモあり</i>":""}${!x.c&&!x.p&&!x.m?'<i class="no">記録を書く ›</i>':""}</span>
        ${x.m?`<span class="sm">${esc(x.m.slice(0,60))}${x.m.length>60?"…":""}</span>`:""}</span><span class="rth" data-thk="${esc(x.k)}"></span></button>`; }).join("")||'<div class="empty small">このグループの記録はまだありません</div>';
    el.innerHTML=h;
    photoAll().then(ps=>{ if(tab!=="rec"||recView!=="live") return; const first={}; ps.slice().reverse().forEach(p=>{ if(!first[p.k]) first[p.k]=p; });
      el.querySelectorAll("[data-thk]").forEach(t=>{ const p=first[t.dataset.thk]; if(!p) return; const u=URL.createObjectURL(p.blob); recUrls.push(u); t.innerHTML=`<img src="${u}" alt="">`; t.classList.add("rton"); }); });
  } else if(recView==="photo"){
    el.innerHTML=h+`<div class="rph" id="rph"><div class="empty small">読み込み中…</div></div>`;
    photoAll().then(ps=>{ const box=document.getElementById("rph"); if(!box) return; const keep=new Set(items.map(x=>x.k)); ps=ps.filter(p=>keep.has(p.k));
      if(!ps.length){ box.innerHTML='<div class="empty small">写真はまだありません。予定の「ライブの記録」から追加できます</div>'; return; }
      box.innerHTML=ps.map(p=>{ const u=URL.createObjectURL(p.blob); recUrls.push(u); const i=infoOf(p.k);
        return `<button type="button" class="rp" data-rview="${u}" data-rk="${esc(p.k)}"><img src="${u}" alt="記録した写真"><span>${md(i.d)} ${esc(SHORT[i.g]||i.g)}</span></button>`; }).join(""); });
  } else {
    const q=recQ.trim().toLowerCase(); const ms=items.filter(x=>x.m&&(!q||(x.m+x.t+x.g+(x.v||"")+Object.keys(x.ck).join(" ")).toLowerCase().includes(q)));
    h+=`<input type="search" id="rq" class="rq" placeholder="メモの中をさがす（会話・グループ名など）" value="${esc(recQ)}" autocomplete="off">`;
    h+=ms.map(x=>`<div class="rmemo"><button type="button" class="rmh" data-rec="${esc(x.k)}"><span>${md(x.d)}(${WD[dow(x.d)]})</span><span class="gp" style="--c:${color(x.g)}">${esc(x.g)}</span><b>${esc(cleanTitle(x.t))}</b><i>開く ›</i></button><p>${esc(x.m)}</p>${x.c?`<small>チェキ ${esc(ckText(x.ck))}</small>`:""}</div>`).join("")
      ||`<div class="empty small">${q?"見つかりませんでした":"メモはまだありません。予定の「ライブの記録」に、その日の会話などを書いておけます"}</div>`;
    el.innerHTML=h;
  }
}
// 一覧から消えた昔のライブも、控えた情報で記録の画面を開く
openRecord=function(k){ const ev=DATA.events.find(x=>key(x)===k); if(ev){ openSheet(ev); return; }
  const i=infoOf(k); const sh=document.getElementById("sheet");
  sh.innerHTML=`<div class="grab"></div><div class="tkhead">${datePlate(i.d)}<div>${going.has(k)?'<div class="tkn">MY TICKET</div>':""}<div style="font-size:13px;color:var(--sub);font-weight:700">${i.tm?esc(i.tm.replace("-","〜")):""}${i.v?`${i.tm?"・":""}${esc(i.v)}`:""}</div></div></div>
    <div class="g" style="color:${color(i.g)};font-size:13px">${esc(i.g)}</div><h2>${esc(cleanTitle(i.t))}</h2>
    <div class="row"><span>日付</span><span>${md(i.d)}(${WD[dow(i.d)]})</span></div><div class="row"><span>会場</span><span>${i.v?esc(i.v):"—"}</span></div>
    ${going.has(k)?`<div class="btns"><button type="button" class="btn sub" data-ungo="${esc(k)}">行ったライブから外す</button></div>`:""}`;
  attachMemo({d:i.d,g:i.g,t:i.t,v:i.v||""},k);
  sh.style.display="block"; document.getElementById("bg").style.display="block"; };
// ホームの「ライブの記録」は、きろくへの入り口にする
recordsHtml=function(){ const all=recItems(); if(!all.length) return "";
  const ch=all.reduce((a,x)=>a+x.c,0), ph=all.reduce((a,x)=>a+x.p,0);
  return `<button type="button" class="recgo" data-gorec="1"><span class="ri2">📝</span><span><b>きろく</b><small>行ったライブ ${all.filter(x=>x.d<=TODAY).length}本・チェキ ${ch}枚・写真 ${ph}枚</small></span><span class="ar">›</span></button>`; };
const _closeSheetR=closeSheet;
closeSheet=function(){ _closeSheetR(); if(tab==="rec") renderRec(); };
const _renderR=render;
render=function(){ syncGone(); _renderR(); const R=tab==="rec", el=document.getElementById("rec"); if(el) el.style.display=R?"block":"none"; if(R){ document.getElementById("settings").style.display="none"; renderRec(); } else recFree(); };
document.addEventListener("click", ev=>{ const t=ev.target; if(!t.closest) return;
  const go=t.closest("[data-gorec]"); if(go){ ev.stopImmediatePropagation(); tab="rec"; document.querySelectorAll("#nav button").forEach(x=>x.classList.toggle("on",x.dataset.tab==="rec")); render(); window.scrollTo(0,0); return; }
  const rv=t.closest("button[data-rv]"); if(rv){ ev.stopImmediatePropagation(); recView=rv.dataset.rv; recMem=null; renderRec(); return; }
  const rg=t.closest("button[data-rg]"); if(rg){ ev.stopImmediatePropagation(); recG=rg.dataset.rg; recMem=null; renderRec(); return; }
  const rm=t.closest("button[data-rmn]"); if(rm){ ev.stopImmediatePropagation(); recMem={g:rm.dataset.rmg,n:rm.dataset.rmn}; recView="live"; renderRec(); window.scrollTo(0,0); return; }
  if(t.closest("[data-rmclear]")){ ev.stopImmediatePropagation(); recMem=null; renderRec(); return; }
  const rp=t.closest("button[data-rview]"); if(rp){ ev.stopImmediatePropagation(); const i=infoOf(rp.dataset.rk); const v=document.getElementById("phview");
    v.innerHTML=`<img src="${rp.dataset.rview}" alt="記録した写真"><div class="phcap">${md(i.d)}(${WD[dow(i.d)]}) ${esc(i.g)}<br>${esc(cleanTitle(i.t))}</div><button type="button" class="x" data-a="phclose" aria-label="閉じる">×</button>`; v.style.display="flex"; return; }
  const ug=t.closest("button[data-ungo]"); if(ug){ ev.stopImmediatePropagation(); if(!confirm("このライブを「行ったライブ」から外しますか？（メモ・写真は残ります）")) return; going.delete(ug.dataset.ungo); save(); closeSheet(); toast("外しました"); return; }
}, true);
const recSearch=t=>{ recQ=t.value; const pos=t.selectionStart; renderRec(); const n=document.getElementById("rq"); if(n){ n.focus(); try{ n.setSelectionRange(pos,pos); }catch(e){} } };
document.addEventListener("compositionend", ev=>{ if(ev.target.id==="rq") recSearch(ev.target); });
document.addEventListener("input", ev=>{ if(ev.target.id!=="rq"||ev.isComposing) return; recQ=ev.target.value; const pos=ev.target.selectionStart; renderRec(); const n=document.getElementById("rq"); if(n){ n.focus(); try{ n.setSelectionRange(pos,pos); }catch(e){} } });

// 写真を大きく見ている画面も、下にスライドで閉じる
(function(){ const v=document.getElementById("phview"); if(!v) return; let y0=null, dy=0;
  v.addEventListener("touchstart",e=>{ if(e.touches.length!==1){ y0=null; return; } y0=e.touches[0].clientY; dy=0; },{passive:true});
  v.addEventListener("touchmove",e=>{ if(y0===null) return; if(e.touches.length!==1){ y0=null; v.style.transform=""; return; } dy=e.touches[0].clientY-y0; if(dy>0){ e.preventDefault(); v.style.transform=`translateY(${dy}px)`; v.style.opacity=String(Math.max(.3,1-dy/400)); } },{passive:false});
  const end=()=>{ if(y0===null) return; y0=null; if(dy>90){ v.style.display="none"; } v.style.transform=""; v.style.opacity=""; dy=0; };
  v.addEventListener("touchend",end); v.addEventListener("touchcancel",end); })();

migrateKeys();
// HEROINESは事務所の名前で、グループではない（2026-12-16 そうたさんの指摘）。
// 事務所の公式アカウントの告知から作った行は、同じイベントに出るグループの行があれば、そちらにまとめて「出演グループ」には出さない。
// 時間・開場開演・申込・画像・リンクは出演グループの行に引き継ぐ。行く・注目の印も、そのイベントの出演グループに付け直す（消さない）
const ORG="HEROINES";
(function foldOrg(){ const byD={}; DATA.events.forEach(e=>(byD[e.d]=byD[e.d]||[]).push(e)); const drop=new Set();
  Object.values(byD).forEach(evs=>clusters(evs).forEach(c=>{ const org=c.evs.filter(e=>e.g===ORG), real=c.evs.filter(e=>e.g!==ORG); if(!org.length||!real.length) return;
    org.forEach(o=>{ real.forEach(r=>{ if(!r.op&&o.op) r.op=o.op; if(!r.st&&o.st) r.st=o.st; if(!r.pr&&o.pr) r.pr=o.pr; if(!(r.im||[]).length&&(o.im||[]).length) r.im=o.im; if(!r.l&&o.l){ r.l=o.l; r.lk=o.lk; } });
      const r0=real[0]; (o.k||[]).forEach(t=>{ if(!r0.k.some(x=>x.w===t.w&&x.u===t.u)) r0.k.push(t); });
      [going,watch].forEach(set=>{ if(set.has(key(o))) real.forEach(r=>set.add(key(r))); });
      drop.add(o); }); }));
  if(!drop.size) return; for(let i=DATA.events.length-1;i>=0;i--) if(drop.has(DATA.events[i])) DATA.events.splice(i,1);
  try{ LS.setItem("going",JSON.stringify([...going])); LS.setItem("watch",JSON.stringify([...watch])); }catch(e){} })();
// 同じグループ・同じ日で、会場が書かれていない短い告知（「『七転八騒』@梅田クラブクアトロ」など）が、ほかの行と同じイベントなら1つにまとめる（2026-12-16）
(function foldDup(){ const drop=new Set(); const byD={}; DATA.events.forEach(e=>(byD[e.d]=byD[e.d]||[]).push(e));
  Object.values(byD).forEach(evs=>clusters(evs).forEach(c=>{ const byG={}; c.evs.forEach(e=>(byG[e.g]=byG[e.g]||[]).push(e));
    Object.values(byG).forEach(L=>{ if(L.length<2) return; const main=L.find(e=>e.v)||L[0];
      L.filter(e=>{ if(e===main||e.v) return false; const a=nk(cleanTitle(e.t)).replace(nk(main.v),""), b=nk(cleanTitle(main.t)); return a.length>=4&&(b.includes(a)||a.includes(b)); }).forEach(o=>{ if(!main.tm.length&&o.tm.length) main.tm=o.tm; if(!main.op&&o.op) main.op=o.op; if(!main.st&&o.st) main.st=o.st;
        if(!(main.im||[]).length&&(o.im||[]).length) main.im=o.im; (o.k||[]).forEach(t=>{ if(!main.k.some(x=>x.w===t.w&&x.u===t.u)) main.k.push(t); });
        [going,watch].forEach(set=>{ if(set.has(key(o))) set.add(key(main)); }); drop.add(o); }); }); }));
  if(!drop.size) return; for(let i=DATA.events.length-1;i>=0;i--) if(drop.has(DATA.events[i])) DATA.events.splice(i,1);
  try{ LS.setItem("going",JSON.stringify([...going])); LS.setItem("watch",JSON.stringify([...watch])); }catch(e){} })();
// 同じグループ・同じ日・同じ題名・同じ出番の時間なのに、会場の読み方だけ違う行（「新宿住友ホール」と「新宿三井住友ホール」など）は1つにまとめる（2026-12-20）
(function foldSameSlot(){ const by={}; DATA.events.forEach(e=>{ if(!e.tm[0]) return; const k=e.g+"|"+e.d+"|"+nk(cleanTitle(e.t))+"|"+e.tm[0]; (by[k]=by[k]||[]).push(e); });
  const drop=new Set(); Object.values(by).forEach(L=>{ if(L.length<2) return; L.sort((a,b)=>(b.v||"").length-(a.v||"").length); const main=L[0];
    L.slice(1).forEach(o=>{ [going,watch].forEach(set=>{ if(set.has(key(o))) set.add(key(main)); }); (o.k||[]).forEach(t=>{ if(!main.k.some(x=>x.w===t.w&&x.u===t.u)) main.k.push(t); }); drop.add(o); }); });
  if(!drop.size) return; for(let i=DATA.events.length-1;i>=0;i--) if(drop.has(DATA.events[i])) DATA.events.splice(i,1);
  try{ LS.setItem("going",JSON.stringify([...going])); LS.setItem("watch",JSON.stringify([...watch])); }catch(e){} })();
// 出演グループが未発表で、事務所の告知だけがあるイベントは「HEROINES主催」と出す（グループのページは開かない）
render();
setTimeout(()=>showPop(false),400);

/* ===== 特典会の時間と「1日のプラン」（2026-12-12） =====
   ・予定データの gt（特典会の時間）があれば、出演グループの一覧・詳しい画面に出す
   ・複数のグループが出るイベントでは「1日のプラン」を作れる（TIFナビのプランのように、見るライブと行く特典会を選び、メモを残す）
   ・プランはこの端末の中だけに保存する */
const gspan=t=>{ const [s,en]=String(t||"").split("-"); return [s||"",en||""]; };
// 「終演後」の特典会は、その日の最後のライブが終わった時間から始まる
const lastLiveEnd=e=>{ let m=null; lineupOf(e).forEach(x=>(x.tm||[]).forEach(t=>{ const [s,en]=gspan(t); const v=toMin(en)??(toMin(s)!=null?toMin(s)+20:null); if(v!=null&&(m==null||v>m)) m=v; })); return m; };
const hhmm=m=>`${Math.floor(m/60)}:${String(m%60).padStart(2,"0")}`;
const gtText=e=>(e.gt||[]).map(t=>{ if(t==="終演後"){ const m=lastLiveEnd(e); return m!=null?`終演後（${hhmm(m)}〜）`:"終演後"; } const [s,en]=gspan(t); return s+(en?"〜"+en:"〜"); }).join("・");
let PLANS={}; try{ PLANS=JSON.parse(LS.getItem("plans")||"{}")||{}; }catch(e){ PLANS={}; }
const savePlans=()=>LS.setItem("plans",JSON.stringify(PLANS));
const planKey=e=>{ const evs=lineupOf(e); const v=(evs.find(x=>x.v)||e).v||cleanTitle(e.t); return e.d+"|"+nk(v); };
let planEv=null, planTab="tt";

// 出演グループの一覧に特典会の時間を足す
const _lineupHtmlGT=lineupHtml;
lineupHtml=function(e){ let h=_lineupHtmlGT(e); if(!h) return h;
  lineupOf(e).forEach(x=>{ if(!(x.gt||[]).length) return; const i=DATA.events.indexOf(x);
    h=h.replace(new RegExp(`class="lu([^"]*)" (data-lu="${i}"[^>]*>[\\s\\S]*?)(</button>)`),`class="lu$1 hasgt" $2<span class="lug">🎁 特典会 ${esc(gtText(x))}</span>$3`); });
  return h; };

const _openSheetPL=openSheet;
openSheet=function(e){ _openSheetPL(e); const sh=document.getElementById("sheet");
  // 1組だけの予定でも、特典会の時間が分かっていれば出す
  if((e.gt||[]).length && !sh.querySelector(".lubox")){ const at=sh.querySelector(".btns"); const h=`<div class="gtline">🎁 特典会 ${esc(gtText(e))}</div>`; at?at.insertAdjacentHTML("beforebegin",h):sh.insertAdjacentHTML("beforeend",h); }
  const gs=new Set(lineupOf(e).map(x=>x.g)); if(gs.size<2) return;
  const p=PLANS[planKey(e)]; const n=p?(p.items||[]).length:0;
  const b=`<button type="button" class="planbtn" data-plan="${DATA.events.indexOf(e)}"><span class="pbt">🗓 この日のプラン<small>${n?`${n}件を予定中`:"見るライブ・行く特典会を選んでメモ"}</small></span><span>›</span></button>`;
  const at=sh.querySelector(".lubox")||sh.querySelector(".btns"); at?at.insertAdjacentHTML("beforebegin",b):sh.insertAdjacentHTML("beforeend",b); };

function planSlots(e){ // そのイベントの「ライブ」と「特典会」の枠を時間順に並べる
  const out=[]; const seen=new Set();
  lineupOf(e).forEach(x=>{
    (x.tm||[]).forEach(t=>{ const [s,en]=gspan(t); const id=`live:${x.g}:${s}`; if(seen.has(id)) return; seen.add(id); out.push({id,kind:"live",g:x.g,s,en}); });
    (x.gt||[]).forEach(t=>{ let [s,en]=gspan(t), after=false; if(t==="終演後"){ const m=lastLiveEnd(e); after=true; s=m!=null?hhmm(m):""; en=""; }
      const id=`greet:${x.g}:${after?"after":s}`; if(seen.has(id)) return; seen.add(id); out.push({id,kind:"greet",g:x.g,s,en,after}); });
  });
  const p=PLANS[planKey(e)]||{}; (p.custom||[]).forEach(c=>out.push({...c,kind:"custom"}));
  return out.sort((a,b)=>(toMin(a.s)??9999)-(toMin(b.s)??9999)||(a.kind==="live"?-1:1));
}
const slotEnd=x=>toMin(x.en)??((toMin(x.s)??0)+(x.kind==="greet"?60:20));
function overlaps(list){ // かぶっている枠の組
  const m={}; for(let i=0;i<list.length;i++) for(let j=i+1;j<list.length;j++){ const a=list[i],b=list[j]; const as=toMin(a.s),bs=toMin(b.s); if(as==null||bs==null) continue;
    if(as<slotEnd(b)&&bs<slotEnd(a)){ (m[a.id]=m[a.id]||[]).push(b); (m[b.id]=m[b.id]||[]).push(a); } } return m; }
const KIND={live:"ライブ",greet:"特典会",custom:"自分の予定"};
const hm=m=>`${Math.floor(m/60)}:${String(m%60).padStart(2,"0")}`;
const rng=x=>x.en?`${x.s}〜${x.en}`:(x.after?`終演後 ${x.s}〜`:`${x.s}〜`);
// かぶっている相手ごとに「相手の名前（相手の時間）と、かぶっている時間」を書く
const warnHtml=(w,x)=>w?w.map(y=>{ const s=Math.max(toMin(x.s),toMin(y.s)); const ends=[x,y].map(z=>toMin(z.en)).filter(v=>v!=null);
  const span=ends.length?`${hm(s)}〜${hm(Math.min(...ends))}`:`${hm(s)}〜`; // 終わりの時間が分からないときは作らない
  return `<div class="pwarn">⚠ ${esc(y.g||y.label||"")}の${KIND[y.kind]}<span class="nw">（${esc(rng(y))}）</span>と <b>${span}</b> がかぶっています</div>`; }).join(""):"";
const tmCell=x=>x.s?`${esc(x.s)}${x.en?`<small>〜${esc(x.en)}</small>`:x.after?"<small>終演後〜</small>":""}`:(x.after?"終演後":"時間<br>未定");
function slotRow(x,on,w){
  const tm=tmCell(x);
  return `<div class="pslot ${x.kind}${on?" on":""}${on&&w?" ov":""}"><div class="pt">${tm}</div><div class="pi"><div class="pb"><span class="pk ${x.kind}">${KIND[x.kind]}</span>${x.g?gpill(x.g):`<b>${esc(x.label||"")}</b>`}</div>${on?warnHtml(w,x):""}</div>
    <button type="button" class="padd${on?" del":""}" data-pslot="${esc(x.id)}">${on?"削除":"＋ 追加"}</button></div>`;
}
function renderPlan(){
  const e=planEv; if(!e) return; const k=planKey(e); const p=PLANS[k]||{items:[],memo:{},note:"",custom:[]};
  const slots=planSlots(e); const picked=slots.filter(x=>p.items.includes(x.id)); const ov=overlaps(picked);
  const evs=lineupOf(e); const title=clusterTitle({evs}); const v=(evs.find(x=>x.v)||e).v||"";
  const noGt=[...new Set(evs.filter(x=>!(x.gt||[]).length).map(x=>x.g))];
  let body="";
  if(planTab==="tt"){
    body=`<p class="phint">見たいライブ・行きたい特典会を「＋ 追加」で選ぶと「マイプラン」に並びます。</p>`+
      slots.map(x=>slotRow(x,p.items.includes(x.id),ov[x.id])).join("")+
      (noGt.length?`<p class="pnote">特典会の時間がまだ分からないグループ：${noGt.map(esc).join("、")}。下の「自分で予定を足す」で入れられます。</p>`:"")+
      `<div class="pcustom"><div class="luh">✏️ 自分で予定を足す <small>特典会・物販・移動など</small></div>
        <div class="pcrow"><input id="pcs" type="time" aria-label="始まり"><span>〜</span><input id="pce" type="time" aria-label="終わり"></div>
        <input id="pcl" type="text" maxlength="40" placeholder="例：〇〇の特典会、物販に並ぶ" aria-label="予定の内容"><button type="button" class="btn sub" data-pcadd="1">この予定を足す</button></div>`;
  }else{
    body=picked.length?picked.map(x=>{ const w=ov[x.id]; return `<div class="pitem ${x.kind}"><div class="pt">${tmCell(x)}</div>
      <div class="pi"><div><span class="pk ${x.kind}">${KIND[x.kind]}</span>${x.g?gpill(x.g):`<b>${esc(x.label||"")}</b>`}<button type="button" class="pdel" data-pslot="${esc(x.id)}" aria-label="プランから外す">×</button></div>
      ${warnHtml(w,x)}
      <textarea class="pmemo" data-pmemo="${esc(x.id)}" rows="1" maxlength="200" placeholder="メモ（例：16:30に移動）">${esc((p.memo||{})[x.id]||"")}</textarea></div></div>`; }).join("")
      :`<div class="empty">まだ予定がありません。「タイムテーブル」で見るライブ・行く特典会を選んでください。</div>`;
    body+=`<div class="pcustom"><div class="luh">📝 この日のメモ</div><textarea id="pnote" rows="3" maxlength="1000" placeholder="集合場所・持ち物・物販で買うものなど">${esc(p.note||"")}</textarea></div>`;
  }
  document.getElementById("plan").innerHTML=`<div class="phead"><button type="button" class="pback" data-pclose="1" aria-label="戻る">‹</button>
    <div><b>${md(e.d)}(${WD[dow(e.d)]}) ${esc(title)}</b><small>${esc(v)}</small></div></div>
    <div class="ptabs"><button type="button" data-ptab="tt" class="${planTab==="tt"?"on":""}">タイムテーブル</button><button type="button" data-ptab="my" class="${planTab==="my"?"on":""}">マイプラン（${picked.length}）</button></div>
    <div class="pbody">${body}</div>`;
}
function openPlan(e){ planEv=e; planTab=(PLANS[planKey(e)]||{}).items?.length?"my":"tt"; renderPlan(); const el=document.getElementById("plan"); el.style.display="block"; el.scrollTop=0; }
(function(){ const d=document.createElement("div"); d.id="plan"; d.setAttribute("role","dialog"); document.body.appendChild(d);
  document.addEventListener("click",ev=>{ const t=ev.target; if(!t.closest) return;
    const pb=t.closest("button[data-plan]"); if(pb){ ev.stopImmediatePropagation(); const e=DATA.events[+pb.dataset.plan]; if(e){ closeSheet(); openPlan(e); } return; }
    if(!t.closest("#plan")) return;
    const k=planEv&&planKey(planEv); const p=k&&(PLANS[k]=PLANS[k]||{items:[],memo:{},note:"",custom:[]});
    if(t.closest("[data-pclose]")){ document.getElementById("plan").style.display="none"; openSheet(planEv); return; }
    const tb=t.closest("[data-ptab]"); if(tb){ planTab=tb.dataset.ptab; renderPlan(); return; }
    const sl=t.closest("[data-pslot]"); if(sl){ const id=sl.dataset.pslot; const i=p.items.indexOf(id);
      if(i>=0){ p.items.splice(i,1); if(id.startsWith("custom:")) p.custom=(p.custom||[]).filter(c=>c.id!==id); } else p.items.push(id);
      savePlans(); const y=document.getElementById("plan").scrollTop; renderPlan(); document.getElementById("plan").scrollTop=y; return; }
    if(t.closest("[data-pcadd]")){ const s=document.getElementById("pcs").value, en=document.getElementById("pce").value, l=document.getElementById("pcl").value.trim();
      if(!s||!l){ toast("始まりの時間と内容を入れてください"); return; }
      const id="custom:"+Date.now(); (p.custom=p.custom||[]).push({id,s,en,label:l}); p.items.push(id); savePlans(); renderPlan(); toast("マイプランに足しました"); }
  },true);
  document.addEventListener("input",ev=>{ const t=ev.target; if(!t.closest||!t.closest("#plan")||!planEv) return;
    const k=planKey(planEv); const p=PLANS[k]=PLANS[k]||{items:[],memo:{},note:"",custom:[]};
    if(t.dataset.pmemo){ (p.memo=p.memo||{})[t.dataset.pmemo]=t.value; savePlans(); }
    if(t.id==="pnote"){ p.note=t.value; savePlans(); } });
})();

/* ===== 開場・開演の時間（2026-12-13） ===== */
const _openSheetDR=openSheet;
openSheet=function(e){ _openSheetDR(e); const sh=document.getElementById("sheet"); const L=lineupOf(e).length?lineupOf(e):[e]; const [o,st]=doorsOf(L); const pr=(L.find(x=>x.pr)||{}).pr||""; // 料金（2026-12-20）
  if(!o&&!st&&!pr) return; const rows=[...sh.querySelectorAll(".row")]; const tr=rows.find(r=>r.firstElementChild&&r.firstElementChild.textContent==="時間");
  const h=(o?`<div class="row"><span>開場</span><span>${esc(o)}</span></div>`:"")+(st?`<div class="row"><span>開演</span><span>${esc(st)}</span></div>`:"")+(pr?`<div class="row"><span>料金</span><span>${esc(pr)}</span></div>`:""); tr?tr.insertAdjacentHTML("afterend",h):sh.querySelector("h2")?.insertAdjacentHTML("afterend",h); };
const _evCardDR=evCard;
evCard=function(e){ const h=_evCardDR(e); const d=doorsText([e]); if(!d) return h;
  return h.replace(/(<div class="t">[\s\S]*?<\/div>)/,`$1<div class="drs1">${esc(d)}</div>`); };
const _renderPlanDR=renderPlan;
renderPlan=function(){ _renderPlanDR(); if(!planEv) return; const d=doorsText(lineupOf(planEv)); if(!d) return;
  const sm=document.querySelector("#plan .phead small"); if(sm) sm.insertAdjacentHTML("afterend",`<small class="pdr">${esc(d)}</small>`);
  requestAnimationFrame(()=>{ const hd=document.querySelector("#plan .phead"), tb=document.querySelector("#plan .ptabs"); if(hd&&tb&&hd.offsetHeight) tb.style.top=hd.offsetHeight+"px"; }); };

/* ===== 文字を打つ欄を、iPhoneの自動入力（連絡先など）の対象外にする（2026-12-13） =====
   自動入力の欄と判断されると、キーボードの上の変換候補が自動入力の候補に変わって、変換できなくなることがある */
document.addEventListener("focusin", ev=>{ const t=ev.target;
  if(!t||!t.matches||!t.matches("textarea,input[type=text],input[type=search],input:not([type])")) return;
  if(!t.getAttribute("autocomplete")) t.setAttribute("autocomplete","off");
  t.setAttribute("data-form-type","other"); }, true);

/* =====================================================================
   2026-12-14 そうたさんの指摘への対応
   ① 日から探すで、イベントの見出しを押しても開かない → 見出しを押せるようにする
   ② 複数グループのイベントは、行く・注目をイベントごとに付ける
   ③ 行ったライブはイベント単位で数える
   ④ 予定に結びつかない締切（リーグ投票など）も締切のお知らせに出す
   ⑤ きろくは「日付・イベント・グループ・誰と＋チェキの内容」だけにする
   ⑥ チェキのメモは会話の形（推しは担当色のハート、自分は👦）
   ===================================================================== */

/* ---- メンバーと担当色（members.json。自分で色を直した分はこの端末に保存） ---- */
let MEMB={groups:{}}; let mcolor={}; try{ mcolor=JSON.parse(LS.getItem("mcolor")||"{}")||{}; }catch(e){}
(async()=>{ try{ const r=await fetch((location.pathname.includes("/proto/")?"../":"")+"members.json?_="+Date.now(),{cache:"no-store"}); MEMB=await r.json(); if(typeof render==="function") render(); }catch(e){} })();
const membersOf=g=>(((MEMB.groups||{})[g]||{}).m||[]).filter(m=>!m.until||m.until>=TODAY); // 卒業・脱退の日を過ぎた子は選ぶ一覧に出さない
function memColor(g,n){ return mcolor[g+"|"+n] || (membersOf(g).find(m=>m.n===n)||{}).c || color(g); }
const heart=(g,n)=>`<span class="mh" style="color:${memColor(g,n)}">♥</span>`;
const MPAL=["#e5363d","#f380b7","#f39a2b","#f5c400","#1fae5b","#5fd3b4","#5bc0eb","#2f6fd6","#9b59d0","#b9b9c6","#333333"];

/* ---- ① 日から探す：イベントの見出し（グループ名の上）を押すと、その予定を開く ---- */
const _clusterCardH=clusterCard;
clusterCard=function(c){ const h=_clusterCardH(c); const gs=new Set(c.evs.map(e=>e.g)); if(gs.size<2) return h;
  const pick=c.evs.find(e=>going.has(key(e)))||c.evs[0];
  return h.replace('<div class="evh">',`<div class="evh" role="button" tabindex="0" data-ch="${DATA.events.indexOf(pick)}">`); };
document.addEventListener("click",ev=>{ const t=ev.target; if(!t.closest) return; const h=t.closest("[data-ch]"); if(!h||t.closest("button")) return;
  ev.stopImmediatePropagation(); const e=DATA.events[+h.dataset.ch]; if(e) openSheet(e); },true);

/* ---- ② 行く・注目は、同じイベントに出る全グループにまとめて付ける ---- */
const clusterKeys=e=>{ const evs=lineupOf(e); return [...new Set(evs.map(key))]; };
(function migrate(){ let ch=false; [going,watch].forEach(set=>{ [...set].forEach(k=>{ const e=DATA.events.find(x=>key(x)===k); if(!e) return;
  clusterKeys(e).forEach(k2=>{ if(!set.has(k2)){ set.add(k2); ch=true; } }); }); }); if(ch) save(); })();
document.addEventListener("click",ev=>{ const b=ev.target.closest&&ev.target.closest('button[data-a="go"],button[data-a="watch"]'); if(!b||!b.dataset.i) return;
  const e=DATA.events[+b.dataset.i]; if(!e) return; const ks=clusterKeys(e); if(ks.length<2) return; // 1組だけのライブは今までどおり
  ev.stopImmediatePropagation(); const go=b.dataset.a==="go"; const set=go?going:watch; const on=!set.has(key(e));
  ks.forEach(k=>on?set.add(k):set.delete(k)); save(); updateDot(); openSheet(e); if(tab==="list") renderMain(); else if(tab==="my") renderMy();
  const past=e.d<TODAY; toast(go?(on?(past?"行ったライブに入れました":"出演グループごと行く予定に入れました"):(past?"行ったライブから外しました":"行く予定から外しました")):(on?"出演グループごと注目に入れました":"注目を外しました")); },true);
// マイページの一覧も、イベントごとに1枚のカードで出す
const _renderMyCl=renderMy;
renderMy=function(){ _renderMyCl(); const my=document.getElementById("my"); if(!my) return;
  const gSel=DATA.events.filter(e=>going.has(key(e))&&e.d===selGo); const dl=my.querySelector(".daylist");
  if(dl&&gSel.length){ const h3=dl.querySelector("h3"); dl.innerHTML=(h3?h3.outerHTML:"")+clusters(gSel).map(clusterCard).join(""); }
  const w=DATA.events.filter(e=>watch.has(key(e))&&e.d>=TODAY);
  [...my.querySelectorAll("h3")].forEach(h=>{ if(!/注目しているライブ/.test(h.textContent)) return;
    let n=h.nextElementSibling; while(n&&n.tagName!=="H3"&&!n.classList.contains("imps")){ const x=n; n=n.nextElementSibling; x.remove(); }
    const cs=clusters(w); const cnt=h.querySelector(".cnt"); if(cnt) cnt.textContent=cs.length;
    h.insertAdjacentHTML("afterend", cs.length?cs.map(clusterCard).join(""):'<div class="empty small">予定をタップして「注目する」を押すと、ここに並びます</div>'); });
};

/* ---- ④ 予定に結びつかない締切（リーグ投票など） ---- */
const freeDl=()=>(DATA.dl||[]).concat((DATA.dls||[]).map(x=>({...x,s:1}))).filter(d=>{ const n=nowMin(); const now=`${TODAY} ${String(Math.floor(Math.max(n,0)/60)).padStart(2,"0")}:${String(Math.max(n,0)%60).padStart(2,"0")}`;
  if(d.u<now) return false; if(oshi.has(d.g)) return true;
  const mine=DATA.events.some(e=>(going.has(key(e))||watch.has(key(e)))&&e.g===d.g&&e.d>=TODAY&&e.d<=addDays(TODAY,30)); if(mine) return true;
  return !oshi.size&&/投票/.test(d.w); });
const _importantHtmlF=importantHtml;
importantHtml=function(){ let h=_importantHtmlF(); const fs=freeDl(); if(!fs.length) return h;
  const rows=fs.map(d=>{ const [lab,cls]=dueLabel(d.u,d.s); return `<a class="imp" href="${esc(d.src)}" target="_blank" rel="noopener"><span class="due ${cls}">${lab}</span><span class="it"><b>${esc(d.w)}</b><small class="ev2">${esc(d.g)}${d.ev?`・${esc(cleanTitle(d.ev))}`:""}</small><small>${md(d.u.slice(0,10))}(${WD[dow(d.u.slice(0,10))]}) ${esc(d.u.slice(11))}${kma(d)}（公式の投稿を開く）</small></span><span class="who">${/投票/.test(d.w)?"投票":d.s?"発売":"締切"}</span></a>`; }).join("");
  if(!h) return `<div class="imps"><h3>締切・大事なお知らせ <span class="cnt">${fs.length}件</span></h3>${rows}</div>`;
  return h.replace(/(<h3>締切・大事なお知らせ <span class="cnt">)(\d+)件/,(m,a,n)=>a+(+n+fs.length)+"件").replace("</h3>","</h3>"+rows); };
const _inboxItemsF=inboxItems;
inboxItems=function(){ const items=_inboxItemsF(); if(!notify.ticket) return items;
  freeDl().forEach(d=>items.push({id:"fd|"+d.g+"|"+d.w+"|"+d.u, ic:/投票/.test(d.w)?"🗳":"🎫", t:`${d.g}の${d.w}`, sub:`${md(d.u.slice(0,10))}(${WD[dow(d.u.slice(0,10))]}) ${d.u.slice(11)}${kma(d)}`, sort:d.u, mine:true, url:d.src}));
  return items.sort((a,b)=>a.sort<b.sort?-1:1); };

/* ---- ③⑤ きろく：イベント単位にまとめる ---- */
function visitsOf(items){ const vs=[];
  items.forEach(x=>{ const ev=DATA.events.find(e=>key(e)===x.k); const evs=ev?lineupOf(ev):null;
    const vkey=nk(x.v||""), tkey=nk(cleanTitle(x.t||""));
    let v=vs.find(v=>v.d===x.d&&((evs&&v.ks.some(k=>evs.some(e=>key(e)===k)))||(vkey&&v.vk===vkey)||(tkey.length>=4&&v.tk===tkey)));
    if(!v){ v={d:x.d,t:x.t,v:x.v,vk:vkey,tk:tkey,ks:[],items:[]}; vs.push(v); }
    v.ks.push(x.k); v.items.push(x); if(evs&&evs.length>1) v.t=clusterTitle({evs}); });
  return vs.sort((a,b)=>b.d.localeCompare(a.d)); }
const talkOf=(m,n)=>((m&&m.talk)||{})[n]||[];
function chekiView(x){ // 1グループ分のチェキの中身（誰と・枚数・会話）
  return Object.entries(x.ck).filter(([n])=>n!==NONAME).map(([n,c])=>{ const tk=talkOf(memos[x.k],n).filter(l=>(l.t||"").trim());
    return `<div class="rck"><div class="rckh">${heart(x.g,n)}<b>${esc(n)}</b><small>${esc(short(x.g))}</small><i>${c}枚</i></div>${tk.length?`<div class="talk">${tk.map(l=>`<div class="tl ${l.w==="m"?"me":"idol"}"><span class="sp">${l.w==="m"?"👦":heart(x.g,n)}</span><span class="bb">${esc(l.t)}</span></div>`).join("")}</div>`:""}</div>`; }).join("")
    +(x.ck[NONAME]?`<div class="rck"><div class="rckh"><span class="mh">♡</span><b>名前なし</b><i>${x.ck[NONAME]}枚</i></div></div>`:""); }
const _renderRecV=renderRec;
renderRec=function(){ _renderRecV(); const el=document.getElementById("rec"); if(!el) return;
  const all=recItems(); const vs=visitsOf(all); const done=vs.filter(v=>v.d<=TODAY).length;
  const st=el.querySelector(".rstats>div b"); if(st) st.textContent=done; // 行ったライブはイベント単位で数える
  if(recView!=="live"||!all.length) return; // 記録が1つもないときは上の案内だけにする（2つ並ばないように）
  const sel=(recG?vs.filter(v=>v.items.some(x=>x.g===recG)):vs).filter(v=>!recMem||v.items.some(x=>x.g===recMem.g&&x.ck[recMem.n]>0));
  // ライブの一覧を作り直す（日付・イベント名・グループ・誰と＋チェキの内容だけ）
  [...el.querySelectorAll(".rmon,.stub,.empty.small")].forEach(n=>n.remove());
  let mon="", h="";
  sel.forEach(v=>{ const ym=v.d.slice(0,7); if(ym!==mon){ h+=`<div class="rmon">${+ym.slice(0,4)}年${+ym.slice(5,7)}月</div>`; mon=ym; }
    const recd=v.items.filter(x=>Object.keys(x.ck).length||x.m||x.p); const gs=[...new Set((recd.length?recd:v.items).map(x=>x.g))];
    const ch=v.items.reduce((a,x)=>a+x.c,0); const memo=v.items.map(x=>x.m).filter(Boolean).join(" / ");
    h+=`<div class="visit"><button type="button" class="vh" data-visit="${esc(v.ks.join("\n"))}">${datePlate(v.d)}<span class="vt"><b>${esc(cleanTitle(v.t))}</b>
      ${recd.length||gs.length<=3?`<span class="vg">${gs.map(g=>gpill(g)).join("")}</span>`:`<span class="vg"><span class="vgs">${gs.length}組が出演</span></span>`}
      ${v.items.some(x=>Object.keys(x.ck).length)?"":(v.d>TODAY?'<span class="vw no">これから</span>':'<span class="vw no">チェキの記録を書く ›</span>')}</span><span class="ar">›</span></button>
      ${v.items.some(x=>Object.keys(x.ck).length)?`<div class="vck"><div class="vwho">誰と</div>${v.items.map(chekiView).join("")}</div>`:""}${memo?`<p class="vmemo">${esc(memo.slice(0,80))}${memo.length>80?"…":""}</p>`:""}</div>`; });
  el.insertAdjacentHTML("beforeend", h||'<div class="empty small">このグループの記録はまだありません</div>');
};
recordsHtml=function(){ const all=recItems(); if(!all.length) return ""; const ch=all.reduce((a,x)=>a+x.c,0), ph=all.reduce((a,x)=>a+x.p,0);
  return `<button type="button" class="recgo" data-gorec="1"><span class="ri2">📝</span><span><b>きろく</b><small>行ったライブ ${visitsOf(all).filter(v=>v.d<=TODAY).length}本・チェキ ${ch}枚・写真 ${ph}枚</small></span><span class="ar">›</span></button>`; };

/* ---- ⑤ 記録の画面：日付・イベント・グループ・誰と と、チェキの記録だけ（公式の画像やタイムテーブルは出さない） ---- */
let visitKs=[], visitIdx=0;
function openVisit(ks,idx){ ks=ks.slice().sort((a,b)=>(hasMemo(b)?1:0)-(hasMemo(a)?1:0)); if(idx==null) idx=0; visitKs=ks; visitIdx=idx||0; const k=ks[visitIdx]; const i=infoOf(k); const sh=document.getElementById("sheet");
  const infos=ks.map(infoOf); const ev=DATA.events.find(e=>key(e)===k); const title=ev&&lineupOf(ev).length>1?clusterTitle({evs:lineupOf(ev)}):i.t;
  sh.innerHTML=`<div class="grab"></div><div class="vhead">${datePlate(i.d)}<div><h2>${esc(cleanTitle(title))}</h2></div></div>
    ${ks.length>1?`<div class="vtabs">${infos.map((x,j)=>`<button type="button" class="chip ${j===visitIdx?"on":""}" data-vtab="${j}">${esc(x.g)}</button>`).join("")}</div><p class="vnote">グループを選んで、チェキの記録を書けます</p>`:`<div class="vtabs one">${gpill(i.g)}</div>`}`;
  attachMemo({d:i.d,g:i.g,t:i.t,v:i.v||""},k);
  if(going.has(k)) sh.insertAdjacentHTML("beforeend",`<div class="btns"><button type="button" class="btn sub" data-ungo="${esc(k)}">行ったライブから外す</button></div>`);
  sh.style.display="block"; sh.scrollTop=0; document.getElementById("bg").style.display="block"; }
document.addEventListener("click",ev=>{ const t=ev.target; if(!t.closest) return;
  const v=t.closest("button[data-visit]"); if(v){ ev.stopImmediatePropagation(); openVisit(v.dataset.visit.split("\n"),0); return; }
  const vt=t.closest("button[data-vtab]"); if(vt){ ev.stopImmediatePropagation(); openVisit(visitKs,+vt.dataset.vtab); return; }
},true);

/* ---- ⑥ チェキの記録：メンバーを選ぶ → 会話の形に発言を書くだけ ---- */
function talkEnsure(n){ const m=memoEnsure(memoKey,memoEv); m.talk=m.talk||{}; if(!m.talk[n]) m.talk[n]=[{w:"i",t:""},{w:"m",t:""}]; return m.talk[n]; }
ckHtml=function(){ const m=memoOf(memoKey)||{}; const ck=ckOf(m); const g=memoEv?memoEv.g:"";
  const names=Object.keys(ck).sort((a,b)=>(a===NONAME)-(b===NONAME));
  const mem=membersOf(g).map(x=>x.n).filter(n=>!(n in ck)); const prev=ckNames(g).filter(n=>!(n in ck)&&!mem.includes(n));
  const row=n=>{ if(n===NONAME) return `<div class="ckr"><span class="ckn nn">名前なし</span><div class="ctr"><button type="button" data-ck="${esc(n)}" data-d="-1" aria-label="1枚減らす">−</button><b>${ck[n]}</b><span>枚</span><button type="button" data-ck="${esc(n)}" data-d="1" aria-label="1枚増やす">＋</button></div></div>`;
    const tk=talkOf(m,n).length?talkOf(m,n):[{w:"i",t:""},{w:"m",t:""}];
    return `<div class="ckm2"><div class="ckr"><span class="ckn"><button type="button" class="hbtn" data-mcol="${esc(n)}" aria-label="色を変える">${heart(g,n)}</button>${esc(n)}</span><div class="ctr"><button type="button" data-ck="${esc(n)}" data-d="-1" aria-label="1枚減らす">−</button><b>${ck[n]}</b><span>枚</span><button type="button" data-ck="${esc(n)}" data-d="1" aria-label="1枚増やす">＋</button></div></div>
      <div class="talk edit" data-tn="${esc(n)}">${tk.map((l,i)=>`<div class="tl ${l.w==="m"?"me":"idol"}"><button type="button" class="sp" data-tsw="${i}" aria-label="話した人を入れかえる">${l.w==="m"?"👦":heart(g,n)}</button><textarea rows="1" class="tt" data-ti="${i}" autocomplete="off" data-form-type="other" maxlength="300" placeholder="${l.w==="m"?"自分が話したこと":esc(n)+"が話したこと"}">${esc(l.t||"")}</textarea>${tk.length>2?`<button type="button" class="tx" data-tdel="${i}" aria-label="この行を消す">×</button>`:""}</div>`).join("")}
        <div class="tadd"><button type="button" data-tadd="i">＋ ${heart(g,n)}の発言</button><button type="button" data-tadd="m">＋ 👦の発言</button></div></div></div>`; };
  return `<div class="ckbox" id="ckbox"><div class="ckh"><span>撮ったチェキ</span><b>${m.c||0}枚</b></div>
    ${names.map(row).join("")}
    ${mem.length||prev.length?`<div class="cks"><small>一緒に撮ったメンバーを選ぶ</small>${mem.concat(prev).map(n=>`<button type="button" class="chip mchip" data-ck="${esc(n)}" data-d="1">${heart(g,n)}${esc(n)}</button>`).join("")}</div>`:""}
    ${(MEMB.groups||{})[g]&&MEMB.groups[g].note?`<p class="cknote">${esc(MEMB.groups[g].note)}。ハートを押すと色を変えられます</p>`:""}
    <div class="cka"><input type="text" id="ckin" maxlength="20" placeholder="一覧にいないメンバー" autocomplete="off" autocorrect="off" data-form-type="other" enterkeyhint="done"><button type="button" data-ckadd="1">追加</button></div></div>`; };
// 会話の行の操作（足す・消す・話した人の入れかえ）。文字を打っている間は画面を作り直さない
const redrawCk=(focusN,focusI)=>{ const box=document.getElementById("ckbox"); if(!box) return; box.outerHTML=ckHtml();
  if(focusN!=null){ const t=document.querySelector(`.talk[data-tn="${CSS.escape(focusN)}"] textarea[data-ti="${focusI}"]`); if(t){ t.focus(); } } autoGrow(); };
const autoGrow=()=>document.querySelectorAll(".talk.edit textarea").forEach(t=>{ t.style.height="auto"; t.style.height=t.scrollHeight+"px"; });
document.addEventListener("click",ev=>{ const t=ev.target; if(!t.closest) return; const tb=t.closest(".talk.edit"); 
  const mc=t.closest("button[data-mcol]"); if(mc){ ev.stopImmediatePropagation(); const n=mc.dataset.mcol, g=memoEv?memoEv.g:""; const cur=memColor(g,n);
    const box=document.getElementById("ckbox"); box.querySelectorAll(".colpick").forEach(x=>x.remove());
    mc.closest(".ckm2").insertAdjacentHTML("afterbegin",`<div class="colpick"><small>${esc(n)}の色</small>${MPAL.map(c=>`<button type="button" data-setcol="${c}" data-cn="${esc(n)}" style="background:${c}" class="${c===cur?"on":""}" aria-label="この色にする"></button>`).join("")}</div>`); return; }
  const sc=t.closest("button[data-setcol]"); if(sc){ ev.stopImmediatePropagation(); const g=memoEv?memoEv.g:""; mcolor[g+"|"+sc.dataset.cn]=sc.dataset.setcol; try{ LS.setItem("mcolor",JSON.stringify(mcolor)); }catch(e){} redrawCk(); toast("色を変えました"); return; }
  if(!tb) return; const n=tb.dataset.tn;
  const sw=t.closest("button[data-tsw]"); if(sw){ ev.stopImmediatePropagation(); const L=talkEnsure(n); const l=L[+sw.dataset.tsw]; l.w=l.w==="m"?"i":"m"; saveMemos(); redrawCk(); return; }
  const ad=t.closest("button[data-tadd]"); if(ad){ ev.stopImmediatePropagation(); const L=talkEnsure(n); L.push({w:ad.dataset.tadd,t:""}); saveMemos(); redrawCk(n,L.length-1); return; }
  const dl=t.closest("button[data-tdel]"); if(dl){ ev.stopImmediatePropagation(); const L=talkEnsure(n); L.splice(+dl.dataset.tdel,1); const m=memoOf(memoKey); m.at=Date.now(); saveMemos(); redrawCk(); return; }
},true);
let talkTimer=0;
document.addEventListener("input",ev=>{ const t=ev.target; if(!t.matches||!t.matches(".talk.edit textarea")) return;
  t.style.height="auto"; t.style.height=t.scrollHeight+"px";
  const n=t.closest(".talk").dataset.tn, i=+t.dataset.ti, val=t.value; clearTimeout(talkTimer);
  talkTimer=setTimeout(()=>{ const L=talkEnsure(n); while(L.length<=i) L.push({w:L.length%2?"m":"i",t:""}); L[i].t=guard(val).slice(0,300); const m=memoOf(memoKey); m.at=Date.now(); saveMemos(); },300); });
// ＋−で枚数を変えたとき、会話のひな形を用意する
const _ckBumpT=ckBump;
ckBump=function(n,d){ _ckBumpT(n,d); const nm=guard(String(n||"").trim()).slice(0,20); const m=memoOf(memoKey); if(m&&nm&&nm!==NONAME&&(ckOf(m)[nm]||0)>0){ talkEnsure(nm); saveMemos(); redrawCk(); } };
// 記録が空かどうかに、会話の中身も入れる
const _memoCleanT=memoClean;
memoClean=function(k){ const m=memos[k]; if(m&&m.talk&&Object.values(m.talk).some(L=>L.some(l=>(l.t||"").trim()))) return; _memoCleanT(k); };
const _openSheetAG=openSheet; openSheet=function(e){ _openSheetAG(e); autoGrow(); };
// 予定に結びつかない締切のお知らせを押したら、公式の投稿を開く
document.addEventListener("click",ev=>{ const b=ev.target.closest&&ev.target.closest('button[data-rid^="fd|"]'); if(!b) return; ev.stopImmediatePropagation();
  const it=inboxItems().find(x=>x.id===b.dataset.rid); readIds.add(b.dataset.rid); saveRead(); updateDot(); if(it&&it.url) window.open(it.url,"_blank","noopener"); },true);
// ホームの「行く予定のチケット」も、複数グループのイベントは1枚にまとめる
const _renderMyTix=renderMy;
renderMy=function(){ _renderMyTix(); const my=document.getElementById("my"); const tix=my&&my.querySelector(".tix"); if(!tix) return;
  const up=DATA.events.filter(e=>going.has(key(e))&&e.d>=TODAY);
  const byD={}; up.forEach(e=>(byD[e.d]=byD[e.d]||[]).push(e));
  const cs=Object.keys(byD).sort().flatMap(d=>clusters(byD[d])).map(c=>({c,e:c.evs.slice().sort((a,b)=>(span(a)[0]||"99").localeCompare(span(b)[0]||"99"))[0]}))
    .sort((a,b)=>(a.e.d+(span(a.e)[0]||"99")).localeCompare(b.e.d+(span(b.e)[0]||"99")));
  const card=(x,i)=>{ let h=ticketCard(x.e,i===0); const gs=[...new Set(x.c.evs.map(e=>e.g))];
    if(gs.length>1){ if(i!==0) h=h.replace(/<div class="tm[^"]*">[\s\S]*?<\/div>/,`<div class="tm">${esc(span(x.e)[0]||"未定")}<small>から</small></div>`);
      h=h.replace(/<span class="gp"[^>]*>[^<]*<\/span>/,`<span class="gp multi" style="--c:#6b7280">${gs.length}組が出演</span>`).replace(/(<div class="t">)[^<]*(<\/div>)/,`$1${esc(clusterTitle(x.c))}$2`); }
    return `<div style="margin-bottom:6px"><div class="tdl">${md(x.e.d)}(${WD[dow(x.e.d)]})${i===0?'<span>次に行くライブ</span>':''}</div>${h}</div>`; };
  tix.innerHTML=`<h3>行く予定のチケット <span class="cnt">${cs.length}枚</span></h3>${cs.slice(0,10).map(card).join("")}`; };

/* ===== 12/14夜 チェキ記録の見直し：入力は「きろく」から・メンバーごとに写真・完了ボタン・誰の発言か分かる見た目 ===== */
// 誰の発言か：メンバーは色つきの丸に名前の1文字目＋吹き出しの上に名前、自分は右側に「じぶん」
const ava=(g,n)=>`<span class="av" style="--mc:${memColor(g,n)}">${esc(Array.from(n)[0]||"?")}</span>`;
const meAva=()=>`<span class="av me">👦</span>`;
const who=(g,n,w)=>w==="m"?`<span class="who me">じぶん</span>`:`<span class="who" style="color:${memColor(g,n)}">${esc(n)}</span>`;
let phCache=[];
const phGrid=n=>phCache.filter(p=>(p.n||"")===n).map(p=>`<div class="ph"><img src="${p.u}" alt="記録した写真" data-view="${p.u}"><button type="button" class="phx" data-pdel="${esc(p.id)}" aria-label="この写真を消す">×</button></div>`).join("");
ckHtml=function(){ const m=memoOf(memoKey)||{}; const ck=ckOf(m); const g=memoEv?memoEv.g:"";
  const names=Object.keys(ck).sort((a,b)=>(a===NONAME)-(b===NONAME));
  const mem=membersOf(g).map(x=>x.n).filter(n=>!(n in ck)); const prev=ckNames(g).filter(n=>!(n in ck)&&!mem.includes(n));
  const cnt=n=>`<div class="ctr"><button type="button" data-ck="${esc(n)}" data-d="-1" aria-label="1枚減らす">−</button><b>${ck[n]}</b><span>枚</span><button type="button" data-ck="${esc(n)}" data-d="1" aria-label="1枚増やす">＋</button></div>`;
  const row=n=>{ if(n===NONAME) return `<div class="ckr"><span class="ckn nn">名前なし</span>${cnt(n)}</div>`;
    const tk=talkOf(m,n).length?talkOf(m,n):[{w:"i",t:""},{w:"m",t:""}];
    return `<div class="ckm2" style="--mc:${memColor(g,n)}"><div class="ckr"><span class="ckn"><button type="button" class="hbtn" data-mcol="${esc(n)}" aria-label="色を変える">${ava(g,n)}</button>${esc(n)}</span>${cnt(n)}</div>
      <div class="talk edit" data-tn="${esc(n)}">${tk.map((l,i)=>`<div class="tl ${l.w==="m"?"me":"idol"}"><button type="button" class="sp" data-tsw="${i}" aria-label="話した人を入れかえる">${l.w==="m"?meAva():ava(g,n)}</button><div class="tw">${who(g,n,l.w)}<textarea rows="1" class="tt" data-ti="${i}" autocomplete="off" data-form-type="other" maxlength="300" placeholder="${l.w==="m"?"自分が言ったこと":esc(n)+"が言ったこと"}">${esc(l.t||"")}</textarea></div>${tk.length>2?`<button type="button" class="tx" data-tdel="${i}" aria-label="この行を消す">×</button>`:""}</div>`).join("")}
        <div class="tadd"><button type="button" data-tadd="i">＋ ${esc(n)}</button><button type="button" data-tadd="m">＋ じぶん</button></div></div>
      <div class="phs" data-pn="${esc(n)}">${phGrid(n)}</div>
      <label class="addph sm"><input type="file" class="phin2" data-pn="${esc(n)}" accept="image/*" multiple hidden>＋ ${esc(n)}との写真を追加</label></div>`; };
  return `<div class="ckbox" id="ckbox"><div class="ckh"><span>撮ったチェキ</span><b>${m.c||0}枚</b></div>
    ${names.map(row).join("")}
    ${mem.length||prev.length?`<div class="cks"><small>一緒に撮ったメンバーを選ぶ</small>${mem.concat(prev).map(n=>`<button type="button" class="chip mchip" data-ck="${esc(n)}" data-d="1">${heart(g,n)}${esc(n)}</button>`).join("")}</div>`:""}
    ${(MEMB.groups||{})[g]&&MEMB.groups[g].note?`<p class="cknote">${esc(MEMB.groups[g].note)}。丸を押すと色を変えられます</p>`:""}
    ${membersOf(g).length?"":`<div class="cka"><input type="text" id="ckin" maxlength="20" placeholder="一緒に撮ったメンバー" autocomplete="off" autocorrect="off" data-form-type="other" enterkeyhint="done"><button type="button" data-ckadd="1">追加</button></div>`}</div>`; }; // メンバー一覧があるグループは選ぶだけ（2026-12-16 確認済み）
memoHtml=function(k){ const m=memoOf(k)||{}; const other=phCache.some(p=>!p.n);
  return `<div class="memo" id="memo"><div class="memoh">📝 チェキの記録 <small>この端末にだけ保存</small></div>${ckHtml()}
    <label class="mlab" for="mtext">メモ</label>
    <textarea id="mtext" rows="3" autocomplete="off" autocorrect="on" data-form-type="other" name="chat-note" placeholder="例：セトリ、会場の様子、次に行きたいライブ">${esc(m.m||"")}</textarea>
    <div class="phs" id="phs" data-pn="">${phGrid("")}</div>
    <label class="addph sm"><input type="file" class="phin2" data-pn="" accept="image/*" multiple hidden>＋ ${other?"そのほかの写真":"会場などの写真"}を追加</label>
    <button type="button" class="btn done" data-memodone="1">完了</button></div>`; };
drawPhotos=async function(){ const list=await photoList(memoKey); photoUrls.forEach(u=>URL.revokeObjectURL(u)); photoUrls=[];
  phCache=list.map(p=>{ const u=URL.createObjectURL(p.blob); photoUrls.push(u); return {id:p.id,n:p.n||"",u}; });
  document.querySelectorAll("#memo .phs[data-pn]").forEach(b=>{ b.innerHTML=phGrid(b.dataset.pn); });
  const m=memoOf(memoKey); if(m&&m.p!==list.length){ m.p=list.length; memoClean(memoKey); saveMemos(); } };
document.addEventListener("change", async ev=>{ const t=ev.target; if(!t.classList||!t.classList.contains("phin2")) return;
  const files=[...t.files].slice(0,10), n=t.dataset.pn||""; t.value=""; if(!files.length) return; toast("写真を保存しています…"); let ok=0;
  for(const f of files){ try{ const b=await shrink(f); await photoPut({id:`${memoKey}|${Date.now()}|${Math.random().toString(36).slice(2,7)}`,k:memoKey,n,blob:b,at:Date.now()}); ok++; }catch(e){} }
  const m=memoEnsure(memoKey,memoEv); m.at=Date.now(); await drawPhotos(); saveMemos(); toast(ok?`写真を${ok}枚保存しました`:"写真を保存できませんでした"); });
// 完了：打ちかけの文字もその場で保存して閉じる
document.addEventListener("click",ev=>{ const b=ev.target.closest&&ev.target.closest("button[data-memodone]"); if(!b) return; ev.stopImmediatePropagation();
  clearTimeout(memoTimer); clearTimeout(talkTimer); const m=memoEnsure(memoKey,memoEv);
  const mt=document.getElementById("mtext"); if(mt) m.m=guard(mt.value).slice(0,3000);
  document.querySelectorAll(".talk.edit").forEach(tb=>{ const n=tb.dataset.tn; const L=talkEnsure(n); tb.querySelectorAll("textarea[data-ti]").forEach(x=>{ const i=+x.dataset.ti; if(L[i]) L[i].t=guard(x.value).slice(0,300); }); });
  m.at=Date.now(); memoClean(memoKey); saveMemos(); closeSheet(); toast("きろくに保存しました"); },true);
// チェキの記録は「きろく」の行ったライブからだけ書く。予定の画面には入り口だけ出す
let memoHere=false;
const _attachMemoV=attachMemo;
attachMemo=function(e,k){ if(memoHere){ _attachMemoV(e,k); return; }
  const sh=document.getElementById("sheet"); if(!sh||!e||!e.d||e.d>TODAY) return;
  sh.insertAdjacentHTML("beforeend",`<button type="button" class="btn sub torec" data-torec="${esc(k)}">📝 ${hasMemo(k)?"きろくを見る":"行ったライブとして、きろくにチェキを書く"} ›</button>`); };
const _openVisitV=openVisit;
openVisit=function(ks,idx){ memoHere=true; phCache=[]; try{ _openVisitV(ks,idx); } finally{ memoHere=false; } autoGrow(); };
function visitFor(k){ const v=visitsOf(recItems()).find(v=>v.ks.includes(k)); return v?[v.ks,Math.max(0,v.ks.slice().sort((a,b)=>(hasMemo(b)?1:0)-(hasMemo(a)?1:0)).indexOf(k))]:[[k],0]; }
openRecord=function(k){ const [ks,i]=visitFor(k); openVisit(ks,i); };
document.addEventListener("click",ev=>{ const b=ev.target.closest&&ev.target.closest("button[data-torec]"); if(!b) return; ev.stopImmediatePropagation();
  const k=b.dataset.torec; const e=DATA.events.find(x=>key(x)===k);
  if(e&&!hasMemo(k)){ (typeof clusterKeys==="function"?clusterKeys(e):[k]).forEach(x=>going.add(x)); save(); syncGone(); }
  closeSheet(); tab="rec"; recView="live"; document.querySelectorAll("#nav button").forEach(x=>x.classList.toggle("on",x.dataset.tab==="rec")); render(); window.scrollTo(0,0); openRecord(k); },true);
// きろくの一覧の会話も同じ見た目にする
chekiView=function(x){ return Object.entries(x.ck).filter(([n])=>n!==NONAME).map(([n,c])=>{ const tk=talkOf(memos[x.k],n).filter(l=>(l.t||"").trim());
    return `<div class="rck" style="--mc:${memColor(x.g,n)}"><div class="rckh">${ava(x.g,n)}<b>${esc(n)}</b><small>${esc(short(x.g))}</small><i>${c}枚</i></div>${tk.length?`<div class="talk">${tk.map(l=>`<div class="tl ${l.w==="m"?"me":"idol"}">${l.w==="m"?meAva():ava(x.g,n)}<div class="tw">${who(x.g,n,l.w)}<span class="bb">${esc(l.t)}</span></div></div>`).join("")}</div>`:""}</div>`; }).join("")
    +(x.ck[NONAME]?`<div class="rck"><div class="rckh"><span class="mh">♡</span><b>名前なし</b><i>${x.ck[NONAME]}枚</i></div></div>`:""); };

/* ===== きろく：上の数字を押すと一覧が見られる ===== */
const _renderRecS=renderRec;
renderRec=function(){ _renderRecS(); const el=document.getElementById("rec"); if(!el) return;
  [...el.querySelectorAll(".rstats>div")].forEach((d,i)=>{ d.setAttribute("role","button"); d.tabIndex=0; d.dataset.stl=["live","cheki","photo","memo"][i]; d.classList.add("stb"); }); };
function openStatList(kind){ const sh=document.getElementById("sheet"); const all=recItems(); let h="";
  if(kind==="live"){ const vs=visitsOf(all).filter(v=>v.d<=TODAY);
    h=`<h2>行ったライブ <span class="cnt">${vs.length}本</span></h2>`+(vs.map(v=>{ const rd=v.items.filter(x=>Object.keys(x.ck).length||x.m||x.p); const gs=[...new Set((rd.length?rd:v.items).map(x=>x.g))]; const c=v.items.reduce((a,x)=>a+x.c,0);
      return `<button type="button" class="slr" data-visit="${esc(v.ks.join("\n"))}"><span class="sd">${md(v.d)}<small>${WD[dow(v.d)]}</small></span><span class="si"><b>${esc(cleanTitle(v.t))}</b><small>${gs.length>3?`${gs.length}組が出演`:gs.map(esc).join("・")}${c?`・チェキ${c}枚`:""}</small></span><span class="ar">›</span></button>`; }).join("")||'<div class="empty small">まだありません</div>');
  } else { const by={}; all.forEach(x=>Object.entries(x.ck).forEach(([n,c])=>{ const k=x.g+"|"+n; const r=by[k]=by[k]||{g:x.g,n,c:0,times:0,last:""}; r.c+=c; r.times++; if(x.d>r.last) r.last=x.d; }));
    const rs=Object.values(by).sort((a,b)=>b.c-a.c||b.last.localeCompare(a.last)); const tot=rs.reduce((a,r)=>a+r.c,0);
    h=`<h2>チェキ <span class="cnt">${tot}枚</span></h2>`+(rs.map(r=>`<button type="button" class="slr" data-stmem="${esc(r.g+"|"+r.n)}">${r.n===NONAME?'<span class="av" style="--mc:#bbb">？</span>':ava(r.g,r.n)}<span class="si"><b>${esc(r.n)}</b><small>${esc(r.g)}・${r.times}回・最後 ${md(r.last)}</small></span><b class="sc">${r.c}枚</b><span class="ar">›</span></button>`).join("")||'<div class="empty small">まだありません</div>'); }
  sh.innerHTML=`<div class="grab"></div>${h}`; sh.style.display="block"; sh.scrollTop=0; document.getElementById("bg").style.display="block"; }
document.addEventListener("click",ev=>{ const t=ev.target; if(!t.closest) return;
  const s=t.closest("[data-stl]"); if(s){ ev.stopImmediatePropagation(); const k=s.dataset.stl;
    if(k==="live"||k==="cheki") openStatList(k); else { recView=k; recMem=null; renderRec(); } return; }
  const m=t.closest("button[data-stmem]"); if(m){ ev.stopImmediatePropagation(); const [g,...n]=m.dataset.stmem.split("|"); closeSheet(); recView="live"; recMem={g,n:n.join("|")}; renderRec(); window.scrollTo(0,0); return; }
},true);

/* ===== 仕様が変わったとき、入力済みの内容も新しい仕様に合わせる仕組み（2026-12-15 そうたさんの指示） =====
   ・変える前に、入力済みの内容を端末の中に丸ごと控える（直近3回分）
   ・変えた後に「行く・注目・チェキの記録・メモ・会話」が1つも減っていないか確かめ、減っていたら控えから元に戻す
   ・数字（行ったライブの数など）は保存せず、毎回その時の仕様で数え直すので、仕様が変わると自動で合う */
const SPEC_STEPS=[]; // {v:番号, name:"何を変えたか", run(){…}}  ※消す処理は書かない。足す・置きかえるだけ
function specSnapshot(){ return {going:[...going],watch:[...watch],memo:JSON.parse(JSON.stringify(memos||{}))}; }
function specAmount(s){ let ck=0, txt=0, talk=0; Object.values(s.memo||{}).forEach(m=>{ if(!m) return; ck+=+m.c||0; txt+=(m.m||"").length;
  Object.values(m.talk||{}).forEach(L=>(L||[]).forEach(l=>{ talk+=(l.t||"").length; })); });
  return {going:s.going.length,watch:s.watch.length,memos:Object.keys(s.memo||{}).length,ck,txt,talk}; }
function specBackup(tag){ try{ const list=JSON.parse(LS.getItem("spec_bk")||"[]"); list.push({tag,at:new Date().toISOString(),data:specSnapshot()});
  LS.setItem("spec_bk",JSON.stringify(list.slice(-3))); }catch(e){} }
function runSpec(all){ const cur=+(LS.getItem("spec")||0); const todo=SPEC_STEPS.filter(s=>all||s.v>cur).sort((a,b)=>a.v-b.v); if(!todo.length) return;
  const before=specSnapshot(), b=specAmount(before); specBackup("仕様"+cur+"の時点");
  for(const s of todo){ try{ s.run(); }catch(e){ console.warn("仕様の切りかえで失敗",s.name,e); } }
  const a=specAmount(specSnapshot()); const lost=Object.keys(b).filter(k=>a[k]<b[k]);
  if(lost.length){ // 1つでも減っていたら元に戻す（消えたり変わったりしないように）
    going.clear(); before.going.forEach(k=>going.add(k)); watch.clear(); before.watch.forEach(k=>watch.add(k)); memos=before.memo; save(); saveMemos();
    console.warn("入力済みの内容が減るので、仕様の切りかえを取り消しました",lost); return; }
  save(); saveMemos(); LS.setItem("spec",String(todo[todo.length-1].v)); }
/* 仕様1：行ったライブは「イベント単位」で数える（4組とチェキを撮ったFESも1本）。数え直すだけなので、入力済みの内容は変えない */
SPEC_STEPS.push({v:1,name:"行ったライブをイベント単位で数える",run(){}});
/* 仕様2：複数グループのイベントは、行く・注目をイベントごとにまとめる（入力済みの「行く」にも同じイベントの他グループを足す。外すことはしない） */
SPEC_STEPS.push({v:2,name:"行く・注目をイベントごとにまとめる",run(){ [going,watch].forEach(set=>{ [...set].forEach(k=>{ const e=DATA.events.find(x=>key(x)===k); if(e) clusterKeys(e).forEach(k2=>set.add(k2)); }); }); }});
runSpec();
if(typeof migrateKeys==="function"){ const _mkS=migrateKeys; migrateKeys=function(){ _mkS(); runSpec(true); }; }

/* ===== 12/16 アイドルナビを参考に：グループのページ・会場の地図・共有・ホームを真ん中に ===== */
const daysBetween=(a,b)=>Math.round((new Date(b+"T00:00:00")-new Date(a+"T00:00:00"))/864e5);
const mapUrl=v=>"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(v);
const appUrl=h=>location.origin+location.pathname+"#"+h;
async function shareIt(title,text,url){ try{ if(navigator.share){ await navigator.share({title,text,url}); return; } }catch(e){ return; }
  try{ await navigator.clipboard.writeText(`${text}\n${url}`); toast("リンクをコピーしました"); }catch(e){ toast("共有できませんでした"); } }
let gpTab="base";
function openGroup(g){ const sh=document.getElementById("sheet"); const info=(MEMB.groups||{})[g]||{}; const col=color(g);
  const up=DATA.events.filter(e=>e.g===g&&e.d>=TODAY).sort((a,b)=>(a.d+(a.tm[0]||"99")).localeCompare(b.d+(b.tm[0]||"99")));
  const photo=info.banner||info.icon?`<div class="gpphoto">${info.banner?`<img class="gpban" src="${esc(info.banner)}" alt="${esc(g)}の公式の画像" loading="lazy">`:""}${info.icon?`<img class="gpicon" src="${esc(info.icon)}" alt="" loading="lazy">`:""}</div>`:"";
  const base=`<div class="gpsec"><h3>メンバー</h3>${membersOf(g).length?`<div class="gpmem">${membersOf(g).map(m=>`<span class="gpm"><i style="background:${memColor(g,m.n)}"></i>${esc(m.n)}<small>${esc(m.cn||"")}</small></span>`).join("")}</div>`:'<p class="note" style="text-align:left">メンバーの情報はまだありません</p>'}</div>
    ${info.x?`<div class="gpsec"><h3>公式</h3><a class="gplink" href="https://x.com/${esc(info.x)}" target="_blank" rel="noopener">𝕏 @${esc(info.x)}</a></div>`:""}`;
  const sched=up.length?up.slice(0,30).map(e=>`<button type="button" class="slr" data-gpe="${DATA.events.indexOf(e)}"><span class="sd">${md(e.d)}<small>${WD[dow(e.d)]}</small></span><span class="si"><b>${esc(cleanTitle(e.t))}</b><small>${e.tm[0]?esc(e.tm[0].replace("-","〜"))+"・":""}${esc(e.v||"会場未定")}</small></span><span class="ar">›</span></button>`).join(""):'<div class="empty small">今後の予定はまだありません</div>';
  sh.innerHTML=`<div class="gphead" style="--gc:${col}"><div class="grab"></div><div class="gptitle"><h2>${esc(g)}</h2><button type="button" class="pill" data-gpshare="${esc(g)}">共有</button></div></div>
   ${photo}
   <div class="gptabs">${[["base","基本"],["sched",`予定 ${up.length}`]].map(([k,l])=>`<button type="button" class="${gpTab===k?'on':''}" data-gptab="${k}" style="--gc:${col}">${l}</button>`).join("")}</div>
   <div class="gpbody">${gpTab==="base"?base:sched}</div>`;
  sh.style.display="block"; sh.scrollTop=0; document.getElementById("bg").style.display="block"; sh.dataset.gpcur=g; }
document.addEventListener("click",ev=>{ const t=ev.target; if(!t.closest) return;
  const gp=t.closest("[data-gp]"); if(gp){ ev.stopImmediatePropagation(); gpTab="base"; openGroup(gp.dataset.gp); return; }
  const tb=t.closest("[data-gptab]"); if(tb){ ev.stopImmediatePropagation(); gpTab=tb.dataset.gptab; openGroup(document.getElementById("sheet").dataset.gpcur); return; }
  const ge=t.closest("[data-gpe]"); if(ge){ ev.stopImmediatePropagation(); openSheet(DATA.events[+ge.dataset.gpe]); return; }
  const gs=t.closest("[data-gpshare]"); if(gs){ ev.stopImmediatePropagation(); const g=gs.dataset.gpshare; shareIt(`${g}の予定`,`${g}のライブ予定（ヒロナビ）`,appUrl("g="+encodeURIComponent(g))); return; }
  const es=t.closest("[data-evshare]"); if(es){ ev.stopImmediatePropagation(); const e=DATA.events[+es.dataset.evshare]; shareIt(e.t,`${md(e.d)}(${WD[dow(e.d)]}) ${e.g}「${cleanTitle(e.t)}」${e.v?" @"+e.v:""}`,appUrl("e="+encodeURIComponent(key(e)))); return; }
},true);
// ライブ詳細：グループ名を押すとグループのページ／会場に地図・共有ボタン
const _openSheetGP=openSheet;
openSheet=function(e){ _openSheetGP(e); const sh=document.getElementById("sheet"); if(!sh) return; delete sh.dataset.gpcur;
  const gEl=sh.querySelector(".g"); if(gEl&&!gEl.querySelector("button")){ gEl.innerHTML=`<button type="button" class="gplink2" data-gp="${esc(e.g)}" style="color:${color(e.g)}">${esc(e.g)} ›</button>`; }
  sh.querySelectorAll(".row").forEach(r=>{ const s=r.children; if(s.length===2&&s[0].textContent.trim()==="会場"&&e.v&&!r.querySelector(".maplink")) s[1].insertAdjacentHTML("beforeend",` <a class="maplink" href="${mapUrl(e.v)}" target="_blank" rel="noopener">地図で開く</a>`); });
  const btns=sh.querySelector(".btns"); if(btns&&!sh.querySelector("[data-evshare]")) btns.insertAdjacentHTML("beforeend",`<button type="button" class="btn sub" data-evshare="${DATA.events.indexOf(e)}">友だちに共有</button>`);
};
// 共有されたリンクから開いたとき
window.addEventListener("load",()=>{ setTimeout(()=>{ const h=decodeURIComponent(location.hash.slice(1)); if(h.startsWith("g=")){ const g=h.slice(2); if(DATA.groups.includes(g)) openGroup(g); }
  else if(h.startsWith("e=")){ const e=DATA.events.find(x=>key(x)===h.slice(2)); if(e) openSheet(e); } },600); });

/* ===== 12/16夜 ホームは自分のカレンダーを最初に。お知らせは上の細い帯にまとめ、押すと全部見られる ===== */
const _renderMyCal=renderMy;
renderMy=function(){ _renderMyCal(); const my=document.getElementById("my"); if(!my) return;
  const imps=my.querySelector(".imps"); let list="", n=0, hot=0, first="";
  if(imps){ list=imps.innerHTML.replace(/<details>|<\/details>|<summary>[^<]*<\/summary>/g,""); const rows=imps.querySelectorAll(".imp"); n=rows.length; hot=imps.querySelectorAll(".due.hot").length;
    const r0=rows[0]; first=r0?(r0.querySelector(".it b")||r0).textContent.trim():""; imps.remove(); }
  window.__impList=list;
  // 自分のカレンダー（行く予定）を一番上に、チケット（行く予定の一覧）はその下へ
  const calH=[...my.querySelectorAll("h3")].find(h=>h.textContent.includes("行く予定のカレンダー"));
  const tix=my.querySelector(".tix"), dl=my.querySelector(".daylist");
  if(calH){ const parts=[calH]; let x=calH.nextElementSibling; while(x&&x!==dl){ parts.push(x); x=x.nextElementSibling; } if(dl) parts.push(dl);
    const frag=document.createDocumentFragment(); parts.forEach(p=>frag.appendChild(p)); my.insertBefore(frag,my.firstChild);
    if(tix&&dl) dl.after(tix); }
  if(n) my.insertAdjacentHTML("afterbegin",`<button type="button" class="alertbar ${hot?"hot":""}" data-impall="1"><span class="abi">🔔</span><span class="abt"><span class="abl"><b>締切・お知らせ ${n}件</b>${hot?`<em>今日・明日まで ${hot}件</em>`:""}</span><small>${esc(first)}</small></span><span class="ar">›</span></button>`); };
document.addEventListener("click",ev=>{ const b=ev.target.closest&&ev.target.closest("[data-impall]"); if(!b) return; ev.stopImmediatePropagation();
  const sh=document.getElementById("sheet"); sh.innerHTML=`<div class="grab"></div><div class="imps imps-all">${window.__impList||""}</div>`; sh.style.display="block"; sh.scrollTop=0; document.getElementById("bg").style.display="block"; },true);

/* ===== アプリに出るグループ名は、どこを押してもグループのページが開く ===== */
const GNAMES=new Map(); DATA.groups.filter(g=>g!=="HEROINES").forEach(g=>{ GNAMES.set(g,g); const s=short(g); if(s&&s!==g&&!GNAMES.has(s)) GNAMES.set(s,g); });
// 意図せず触れて飛ばないように（2026-12-20）：カレンダー・日付の帯と、行やカードそのものを押すと別の画面が開くところでは、グループ名を押せる文字にしない。
// グループのページへは、ライブの詳しい画面（出演グループ・この日の流れ・上のグループ名）から行く
const GSKIP='[data-pg],[data-oshi],[data-ck],[data-rg],[data-f],[data-gp],.chip,nav,input,textarea,select,label,.gphead,.ckbox,.colpick,.protobar,h2,.month,.calwrap,.cell,.strip,.ev,.ttr,.evc,.visit,.tix,.imp,.imps,.alertbar,.slr,.daylist,.stage';
function linkGroups(root){ if(!root||root.nodeType!==1) return;
  const els=root.matches&&root.matches("span,small,b,div,em,strong,i,p,a")?[root,...root.querySelectorAll("span,small,b,div,em,strong,i,p")]:[...root.querySelectorAll("span,small,b,div,em,strong,i,p")];
  els.forEach(el=>{ if(el.childElementCount||el.closest(GSKIP)) return; const t=el.textContent.trim(); if(!t) return;
    if(GNAMES.has(t)){ el.dataset.gp=GNAMES.get(t); el.classList.add("gpl"); return; }
    const parts=t.split("・"); if(parts.length>1&&parts.every(p=>GNAMES.has(p.trim()))) el.innerHTML=parts.map(p=>`<span class="gpl" data-gp="${esc(GNAMES.get(p.trim()))}">${esc(p.trim())}</span>`).join("・"); }); }
new MutationObserver(ms=>{ ms.forEach(m=>m.addedNodes.forEach(n=>{ if(n.nodeType===1) linkGroups(n); })); }).observe(document.body,{childList:true,subtree:true});
linkGroups(document.body);
// 予定の行（押すとライブが開く）の中のグループ名を押したときも、グループのページを先に開く
window.addEventListener("click",ev=>{ const t=ev.target; if(!t.closest) return; const gp=t.closest("[data-gp]"); if(!gp||gp.closest(GSKIP.replace("[data-gp],",""))) return;
  ev.preventDefault(); ev.stopImmediatePropagation(); gpTab="base"; openGroup(gp.dataset.gp); },true);


/* ===== 12/17 公開の準備：運営への問い合わせ・利用者数・電波がなくても開ける・ホーム画面に追加の案内 ===== */
async function fbReady(){ if(!FB_CONFIG) return null; await shStart(); return window.__fb||null; }
const INQ={msgs:[],admin:false,list:[],stats:null,unsub:null,sending:false,adminView:null};
// 問い合わせ：送った人と運営だけが読める。運営はそうたさんのスマホ（運営コードを1回入れた端末）
async function inqListen(){ const fb=await fbReady(); if(!fb||INQ.unsub) return; const {F,db,uid}=fb;
  INQ.unsub=F.onSnapshot(F.query(F.collection(db,"inquiries",uid,"msgs"),F.orderBy("at")),s=>{ INQ.msgs=s.docs.map(d=>d.data()); if(tab==="settings") renderSettings(); },e=>console.warn("inq",e));
  F.onSnapshot(F.doc(db,"inquiries",uid),d=>{ const x=d.data(); INQ.unreadUser=!!(x&&x.unreadUser); inqDot(); },()=>{});
  try{ const a=await F.getDoc(F.doc(db,"admins",uid)); INQ.admin=a.exists(); }catch(e){ INQ.admin=false; }
  if(INQ.admin) adminListen(); }
function inqDot(){ const b=document.querySelector('nav [data-tab="settings"]'); if(!b) return; b.classList.toggle("hasdot",!!(INQ.unreadUser||INQ.adminNew)); }
async function inqSend(text){ const fb=await fbReady(); if(!fb) throw new Error("off"); const {F,db,uid}=fb;
  await F.setDoc(F.doc(db,"inquiries",uid),{last:F.serverTimestamp(),lastFrom:"user",unreadAdmin:true,unreadUser:false},{merge:true});
  const prev=INQ.msgs.length?INQ.msgs[INQ.msgs.length-1]:null;
  await F.addDoc(F.collection(db,"inquiries",uid,"msgs"),{from:"user",text,at:F.serverTimestamp()});
  // すぐに受け付けの自動返信（続けて送ったときは重ねない）。内容への返事は、あとで運営から届く
  if(!prev||prev.from!=="user") await F.addDoc(F.collection(db,"inquiries",uid,"msgs"),{from:"auto",text:AUTO_REPLY,at:F.serverTimestamp()});
  try{ LS.setItem("inq","1"); }catch(e){} }
const AUTO_REPLY="お問い合わせありがとうございます。受け付けました。内容を確認して、運営からこちらにお返事します。";
const whoOf=m=>m.from==="user"?"あなた":m.from==="auto"?"自動返信":"運営";
async function inqRead(){ const fb=await fbReady(); if(!fb||!INQ.unreadUser) return; const {F,db,uid}=fb; INQ.unreadUser=false; inqDot(); F.setDoc(F.doc(db,"inquiries",uid),{unreadUser:false},{merge:true}).catch(()=>{}); }
function fmtAt(t){ const d=t&&t.toDate?t.toDate():null; if(!d) return "送信中"; const j=new Date(d.getTime()+9*3600e3); return `${j.getUTCMonth()+1}/${j.getUTCDate()} ${String(j.getUTCHours()).padStart(2,"0")}:${String(j.getUTCMinutes()).padStart(2,"0")}`; }
function inqHtml(){
  const ms=INQ.msgs.map(m=>`<div class="bub ${m.from==="user"?"me":"them"}"><div class="bt">${esc(m.text).replace(/\n/g,"<br>")}</div><small>${whoOf(m)}・${fmtAt(m.at)}</small></div>`).join("");
  return `<section class="inq" id="inq"><h3>運営に問い合わせ</h3>
  <p class="inqnote">アプリの不具合、予定の間違い、ほしい機能などを送れます。返事はここに届きます。</p>
  ${ms?`<div class="bubs">${ms}</div>`:""}
  <div class="inqform"><textarea id="inqtext" rows="3" maxlength="2000" aria-label="運営へのメッセージ" placeholder="例：12/20のライブの開演時間がちがうみたいです"></textarea>
  <button type="button" class="inqsend" data-inqsend="1">送る</button></div></section>`; }
// 運営の画面（運営の端末だけに出る）
function adminListen(){ const {F,db}=window.__fb; F.onSnapshot(F.query(F.collection(db,"inquiries"),F.orderBy("last","desc")),s=>{ INQ.list=s.docs.map(d=>({id:d.id,...d.data()})); INQ.adminNew=INQ.list.filter(x=>x.unreadAdmin).length; inqDot(); if(tab==="settings") renderSettings(); },e=>console.warn("admin",e));
  adminStats(); }
async function adminStats(){ const {F,db}=window.__fb; const days=[...Array(7)].map((_,i)=>{ const d=new Date(Date.now()+9*3600e3-i*864e5); return d.toISOString().slice(0,10); });
  try{ const n=await Promise.all(days.map(d=>F.getCountFromServer(F.collection(db,"stats",d,"u")).then(r=>r.data().count).catch(()=>0)));
    const ap=await Promise.all(days.map(d=>F.getCountFromServer(F.query(F.collection(db,"stats",d,"u"),F.where("app","==",true))).then(r=>r.data().count).catch(()=>0)));
    INQ.stats=days.map((d,i)=>({d,n:n[i],a:ap[i]})); if(tab==="settings") renderSettings(); }catch(e){}
  // ホーム画面に追加した端末の数（直近30日に一度でもアプリから開いた端末を、重ならないように数える）
  try{ const d30=[...Array(30)].map((_,i)=>new Date(Date.now()+9*3600e3-i*864e5).toISOString().slice(0,10)); const ids=new Set();
    const ss=await Promise.all(d30.map(d=>F.getDocs(F.query(F.collection(db,"stats",d,"u"),F.where("app","==",true))).catch(()=>null)));
    ss.forEach(s=>s&&s.docs.forEach(x=>ids.add(x.id))); INQ.installs=ids.size; if(tab==="settings") renderSettings(); }catch(e){} }
function adminHtml(){ if(!INQ.admin) return "";
  const st=INQ.stats?`<div class="adstat">${INQ.stats.slice().reverse().map(x=>`<span><b>${x.n}</b><i>📱${x.a||0}</i><small>${+x.d.slice(5,7)}/${+x.d.slice(8)}</small></span>`).join("")}</div>`:`<p class="inqnote">利用者数を数えています…</p>`;
  const li=INQ.list.map(x=>`<button type="button" class="adrow${x.unreadAdmin?" new":""}" data-adopen="${esc(x.id)}"><span>${x.unreadAdmin?"● ":""}問い合わせ ${esc(x.id.slice(0,6))}</span><small>${fmtAt(x.last)}・${x.lastFrom==="admin"?"返信済み":"未返信"}</small></button>`).join("")||`<p class="inqnote">問い合わせはまだありません</p>`;
  return `<section class="adm"><h3>運営の画面</h3><div class="adinst"><b>${INQ.installs==null?"…":INQ.installs}</b><span>ホーム画面に追加した人<small>直近30日にアプリから開いた端末の数</small></span></div><p class="inqnote">1日に開いた人の数（端末の数・直近7日）。📱はそのうちアプリから開いた数</p>${st}<h4>問い合わせ${INQ.adminNew?`（新着 ${INQ.adminNew}）`:""}</h4>${li}</section>`; }
async function adminOpen(id){ const {F,db}=window.__fb; const s=await F.getDocs(F.query(F.collection(db,"inquiries",id,"msgs"),F.orderBy("at"))); const ms=s.docs.map(d=>d.data());
  F.setDoc(F.doc(db,"inquiries",id),{unreadAdmin:false},{merge:true}).catch(()=>{});
  const sh=document.getElementById("sheet"); sh.innerHTML=`<div class="grab"></div><h3>問い合わせ ${esc(id.slice(0,6))}</h3><div class="bubs">${ms.map(m=>`<div class="bub ${m.from==="user"?"them":"me"}"><div class="bt">${esc(m.text).replace(/\n/g,"<br>")}</div><small>${m.from==="user"?"利用者":m.from==="auto"?"自動返信":(m.by==="tata"?"タタ":"運営")}・${fmtAt(m.at)}</small></div>`).join("")}</div>
  <div class="inqform"><textarea id="adtext" rows="3" maxlength="2000" aria-label="返信"></textarea><button type="button" class="inqsend" data-adsend="${esc(id)}">返信する</button></div>`;
  sh.style.display="block"; document.getElementById("bg").style.display="block"; sh.scrollTop=sh.scrollHeight; }
async function adminSend(id,text){ const {F,db}=window.__fb; await F.addDoc(F.collection(db,"inquiries",id,"msgs"),{from:"admin",by:"sota",text,at:F.serverTimestamp()});
  await F.setDoc(F.doc(db,"inquiries",id),{last:F.serverTimestamp(),lastFrom:"admin",unreadUser:true,unreadAdmin:false},{merge:true}); }
// 運営コード：アドレスの最後に #unei を付けて開くと入れる画面が出る（1回だけ）
async function adminClaim(){ // iPhoneのホーム画面のアプリでも確実に入れられるよう、prompt ではなくアプリの中の入力画面を使う（2026-12-21）
  if(document.getElementById("unbox")) return;
  const w=document.createElement("div"); w.id="unbox"; w.className="askd"; w.innerHTML=`<div class="unbg"></div><div class="unc" role="dialog" aria-label="運営として入る"><h3>運営として入る</h3><p>運営の合言葉を入れてください</p><input id="unin" type="text" inputmode="latin" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="運営の合言葉"><div class="unb"><button type="button" data-un="no">やめる</button><button type="button" data-un="ok" class="on">入る</button></div><p class="unmsg" id="unmsg"></p></div>`;
  document.body.appendChild(w); const inp=w.querySelector("#unin"); setTimeout(()=>inp.focus(),50);
  const close=()=>w.remove(); const msg=t=>{ w.querySelector("#unmsg").textContent=t; };
  const go=async()=>{ const code=inp.value.trim(); if(!code) return msg("入れてください"); msg("確かめています…");
    const fb=await fbReady(); if(!fb) return msg("つながりませんでした。電波を確かめて、もう一度押してください");
    try{ const ref=fb.F.doc(fb.db,"admins",fb.uid); const now=await fb.F.getDoc(ref).catch(()=>null);
      if(!(now&&now.exists())) await fb.F.setDoc(ref,{code,at:fb.F.serverTimestamp()});
      INQ.admin=true; adminListen(); close(); toast("この端末を運営にしました"); if(location.hash) history.replaceState(null,"",location.pathname); document.querySelector('#nav [data-tab="settings"]').click(); }
    catch(e){ msg(e&&e.code==="permission-denied"?"合言葉がちがいます":"つながりませんでした。もう一度押してください"); } };
  w.addEventListener("click",ev=>{ const b=ev.target.closest("[data-un]"); if(ev.target.classList.contains("unbg")||(b&&b.dataset.un==="no")) close(); else if(b) go(); });
  inp.addEventListener("keydown",ev=>{ if(ev.key==="Enter") go(); }); }
const _renderSettingsInq=renderSettings;
renderSettings=function(){ _renderSettingsInq(); const el=document.getElementById("settings"); if(!el) return;
  const keep=document.getElementById("inqtext"); const draft=keep?keep.value:"";
  el.insertAdjacentHTML("afterbegin",adminHtml()); el.insertAdjacentHTML("beforeend",installHtml()+inqHtml());
  if(draft){ const t=document.getElementById("inqtext"); t&&(t.value=draft); }
  if(INQ.msgs.length||!INQ.unsub) inqListen(); if(INQ.unreadUser) inqRead(); };
document.addEventListener("click",async ev=>{ const t=ev.target; if(!t.closest) return; let b;
  if(b=t.closest("[data-inqsend]")){ const ta=document.getElementById("inqtext"); const v=(ta.value||"").trim(); if(!v) return toast("送る内容を書いてください"); if(INQ.sending) return;
    INQ.sending=true; b.disabled=true; b.textContent="送っています…";
    try{ await inqSend(v); ta.value=""; toast("送りました。返事はここに届きます"); inqListen(); }catch(e){ toast("送れませんでした。電波のよいところで、もう一度ためしてください"); }
    INQ.sending=false; b.disabled=false; b.textContent="送る"; return; }
  if(b=t.closest("[data-adopen]")){ adminOpen(b.dataset.adopen); return; }
  if(b=t.closest("[data-adsend]")){ const ta=document.getElementById("adtext"); const v=(ta.value||"").trim(); if(!v) return; b.disabled=true;
    try{ await adminSend(b.dataset.adsend,v); toast("返信しました"); adminOpen(b.dataset.adsend); }catch(e){ toast("返信できませんでした"); b.disabled=false; } return; }
  if(b=t.closest("[data-install]")){ installShow(true); return; }
});
// 利用者数：1日1回、この端末が開いたことだけを記録する（名前などは送らない）
(async()=>{ try{ if(!FB_CONFIG||LS.getItem("stat_day")===TODAY) { if(LS.getItem("inq")) inqListen(); return; }
  setTimeout(async()=>{ const fb=await fbReady(); if(!fb) return; await fb.F.setDoc(fb.F.doc(fb.db,"stats",TODAY,"u",fb.uid),STANDALONE?{at:fb.F.serverTimestamp(),app:true}:{at:fb.F.serverTimestamp()},{merge:true}); LS.setItem("stat_day",TODAY); if(LS.getItem("inq")) inqListen(); else { try{ const a=await fb.F.getDoc(fb.F.doc(fb.db,"admins",fb.uid)); if(a.exists()) inqListen(); }catch(e){} } },1500);
}catch(e){} })();
if(location.hash==="#unei") setTimeout(adminClaim,800);
// 電波がなくても、前に開いた予定を見られるようにする
if("serviceWorker" in navigator && location.protocol==="https:") navigator.serviceWorker.register("sw.js").catch(()=>{});
// ホーム画面に追加の案内（iPhoneのSafariで、まだ追加していない人に1回だけ）
const IS_IOS=/iPhone|iPad|iPod/.test(navigator.userAgent), STANDALONE=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
let INSTALL_EV=null; addEventListener("beforeinstallprompt",e=>{ e.preventDefault(); INSTALL_EV=e; if(tab==="settings") renderSettings(); });
function installHtml(){ if(STANDALONE) return ""; if(!IS_IOS&&!INSTALL_EV) return "";
  return `<section class="inst"><h3>ホーム画面に追加</h3><p class="inqnote">アプリのようにすぐ開けて、電波が弱いところでも前に見た予定を見られます。</p><button type="button" class="instbtn" data-install="1">追加のしかた</button></section>`; }
function installShow(force){ if(STANDALONE) return; if(!force){ try{ if(LS.getItem("inst_seen")) return; LS.setItem("inst_seen","1"); }catch(e){ return; } }
  if(!IS_IOS&&INSTALL_EV){ INSTALL_EV.prompt(); return; } if(!IS_IOS) return;
  const sh=document.getElementById("sheet"); sh.innerHTML=`<div class="grab"></div><h3>ホーム画面に追加すると便利です</h3>
  <ol class="inststeps"><li>画面の下（または上）の <b>共有ボタン</b>（四角から矢印が出ているマーク）を押す</li><li>出てきた一覧を下にずらして <b>「ホーム画面に追加」</b> を押す</li><li>右上の <b>「追加」</b> を押す</li></ol>
  <p class="inqnote">Safariで開いているときにできます。追加したら、ホーム画面のアイコンから開いてください。</p><button type="button" class="instbtn" onclick="closeSheet()">わかった</button>`;
  sh.style.display="block"; document.getElementById("bg").style.display="block"; }
// 最初の案内や他の画面が開いているときは待って、閉じてから出す（1分まで）
if(IS_IOS&&!STANDALONE){ let n=0; const iv=setInterval(()=>{ n++; const busy=[...document.querySelectorAll("#sheet,#bg,.pop,.modal,[role=dialog]")].some(x=>x.offsetParent||getComputedStyle(x).display==="block");
  if(!busy){ clearInterval(iv); installShow(false); } else if(n>20) clearInterval(iv); },3000); }
// ホーム画面に追加したアプリはアドレスを打てないので、マイページの見出しを7回続けて押しても運営コードの画面を出せるようにする
// iPhoneでは、押せる見た目（cursor:pointer）でない文字を押しても click が届かないことがあるので、見出しに付けておく（CSS）
{ let n=0,t=0; document.addEventListener("click",ev=>{ if(!ev.target.closest||!ev.target.closest("#settings h2.mp")) return; const now=Date.now(); n=(now-t<1500)?n+1:1; t=now; if(n>=7){ n=0; if(!INQ.admin) adminClaim(); else toast("この端末は運営になっています"); } }); }

/* ===== 12/20 人気アプリのよい点を取り入れる ===== */
// ① Structured（1日の予定を1本の時間の線で見せる）：ライブの詳しい画面に「この日の流れ」を出す。今の時刻の線つき
const toM=t=>{ const m=/^(\d{1,2}):(\d{2})/.exec(t||""); return m?(+m[1])*60+(+m[2]):null; };
const nowM=()=>{ const j=new Date(Date.now()+9*3600e3); return j.getUTCHours()*60+j.getUTCMinutes(); };
function dayFlow(e){
  const evs=lineupOf(e); const seen=new Set(); const rows=[];
  const [op,st]=doorsOf(evs);
  if(op) rows.push({m:toM(op),t:op,label:"開場",kind:"door"});
  if(st) rows.push({m:toM(st),t:st,label:"開演",kind:"door"});
  evs.forEach(x=>{ if(seen.has(x.g)) return; seen.add(x.g); const [s,en]=span(x); const m=toM(s); if(m==null) return;
    rows.push({m,t:s,en,label:x.g,kind:"g",me:x===e||x.g===e.g,c:color(x.g)}); });
  const timed=rows.filter(r=>r.m!=null); if(timed.filter(r=>r.kind==="g").length<1||timed.length<2) return "";
  timed.sort((a,b)=>a.m-b.m||(a.kind==="door"?-1:1));
  const today=e.d===TODAY, n=nowM();
  let marked=false;
  const html=timed.map((r,i)=>{ const next=timed[i+1]; const end=r.en?toM(r.en):(next?next.m:r.m+30);
    const past=today&&end<=n, cur=today&&!past&&r.m<=n;
    let now=""; if(today&&!marked&&r.m>n){ now=`<div class="fl-now"><span>いま ${String(Math.floor(n/60)).padStart(2,"0")}:${String(n%60).padStart(2,"0")}</span></div>`; marked=true; }
    const dur=r.kind==="g"&&r.en?Math.max(0,toM(r.en)-r.m):0;
    return now+`<div class="fl-row ${r.kind}${r.me?" me":""}${past?" past":""}${cur?" cur":""}" style="--c:${r.c||"var(--a2)"};${dur?`--h:${Math.min(64,Math.max(30,dur*1.3))}px`:""}">
      <span class="fl-t">${esc(r.t)}</span><span class="fl-dot"></span>
      <span class="fl-b">${r.kind==="g"?`<span class="gpl" data-gp="${esc(r.label)}">${esc(r.label)}</span>${r.en?`<small>〜${esc(r.en)}</small>`:""}`:`<b>${esc(r.label)}</b>`}${cur?'<em>いまここ</em>':""}</span></div>`; }).join("");
  return `<div class="flow"><div class="luh">🕒 この日の流れ <small>${today?"今の時刻の線つき":"出演の時間の順"}</small></div>${html}</div>`;
}
const _openSheetFL=openSheet;
openSheet=function(e){ _openSheetFL(e); const sh=document.getElementById("sheet"); const h=dayFlow(e); if(!h) return;
  const at=sh.querySelector(".lubox")||sh.querySelector(".oimbox")||sh.querySelector(".btns"); if(at) at.insertAdjacentHTML("beforebegin",h); else sh.insertAdjacentHTML("beforeend",h); };

// ② CapWords（押したときの小さなよろこび）：「このライブに行く」を押すと、チケットにスタンプが押される
window.addEventListener("click",ev=>{ const b=ev.target.closest&&ev.target.closest('button[data-a="go"]'); if(!b) return; // 「行く」の処理より先に、押す前の状態を見る
  const x=DATA.events[+b.dataset.i]; if(!x||going.has(key(x))) return; // 外すときは出さない
  setTimeout(()=>{ if(![x,...lineupOf(x)].some(y=>going.has(key(y)))) return; // 本当に「行く」になったときだけ
    document.querySelector("body > .stamp")?.remove();
    document.body.insertAdjacentHTML("beforeend",`<div class="stamp" aria-hidden="true"><span${x.d<TODAY?' class="l"':""}>${x.d<TODAY?"行った！":"行く！"}</span><small>${md(x.d)}</small></div>`);
    try{ navigator.vibrate&&navigator.vibrate(18); }catch(e){}
    setTimeout(()=>document.querySelector("body > .stamp")?.remove(),1500); },150); },true);

// ③（上のロゴを押すと今日に戻る）は、そうたさんの判断で入れない（2026-12-20）

/* ===== 12/20 終わったライブも見られる（全グループ） ===== */
// さがすの日付の帯：30日前から並べる（今日の位置から始まる）。終わった日はうすく
dateStrip=function(){
  let h=""; for(let i=-30;i<21;i++){ const d=addDays(TODAY,i); const n=new Set(between(d,d).map(e=>e.g)).size; const w=dow(d);
    h+=`<button type="button" class="sd ${d===dayView?'on':''} ${d===TODAY?'tdy':''} ${i<0?'pastd':''} ${w===0?'sun':w===6?'sat':''} ${n?'':'none'}" data-sd="${d}"><small>${i===0?"今日":i===1?"明日":i===-1?"昨日":WD[w]}</small><b>${parse(d).d}</b><i>${n?n+"組":""}</i></button>`; }
  return `<div class="strip" id="strip">${h}</div>`;
};
// グループのページ：「これまで」のタブで、終わったライブを新しい順に
const _openGroupPast=openGroup;
openGroup=function(g){
  const past=DATA.events.filter(e=>e.g===g&&e.d<TODAY).sort((a,b)=>(b.d+(b.tm[0]||"")).localeCompare(a.d+(a.tm[0]||"")));
  const want=gpTab; if(want==="past") gpTab="sched"; _openGroupPast(g); gpTab=want;
  const sh=document.getElementById("sheet"); const tabs=sh.querySelector(".gptabs"); if(!tabs) return;
  const col=color(g);
  tabs.insertAdjacentHTML("beforeend",`<button type="button" class="${want==="past"?'on':''}" data-gptab="past" style="--gc:${col}">これまで ${past.length}</button>`);
  if(want==="past"){ tabs.querySelectorAll("button").forEach(b=>b.classList.toggle("on",b.dataset.gptab==="past"));
    sh.querySelector(".gpbody").innerHTML=past.length?past.slice(0,80).map(e=>`<button type="button" class="slr past" data-gpe="${DATA.events.indexOf(e)}"><span class="sd">${md(e.d)}<small>${WD[dow(e.d)]}</small></span><span class="si"><b>${esc(cleanTitle(e.t))}</b><small>${e.tm[0]?esc(e.tm[0].replace("-","〜")):""}${e.v?` ${esc(e.v)}`:""}</small></span>${going.has(key(e))?'<span class="mk go">✓ 行った</span>':''}</button>`).join("")+(past.length>80?`<p class="note">古い${past.length-80}件は省いています</p>`:""):'<p class="note">記録している終わったライブはまだありません（2026年11月19日から記録しています）</p>'; }
};
// 終わったライブの詳しい画面には「終わったライブ」の印
const _openSheetPast=openSheet;
openSheet=function(e){ _openSheetPast(e); if(!e||e.d>=TODAY) return; const sh=document.getElementById("sheet");
  const h2=sh.querySelector("h2"); if(h2&&!sh.querySelector(".pastbadge")) h2.insertAdjacentHTML("beforebegin",'<div class="pastbadge">終わったライブ</div>'); };

/* ===== 2026-12-24 新しいデザイン「開演前のフロア」 ===== */
// ペンライトの列：渡した色の数だけ光る（揺れ方は並び順で決め、毎回同じ見た目にする）
function crowdHtml(cols,big){ return `<div class="crowd" aria-hidden="true">${cols.map((c,i)=>`<i style="--c:${c};--h:${(big?15:12)+((i*7)%5)*(big?3:2)}px;--t:${((i*37)%17)-8}deg;--dl:-${((i*53)%19)/10}s"></i>`).join("")}</div>`; }
// 自分の次のライブ：「行く」を押したライブだけ。まだ無ければ、今日（次）のいちばん大きいライブと案内を出す（推しでは選ばない。2026-12-25 そうたさんの依頼）
function stagePick(){ const n=nowM();
  const ahead=e=>{ if(e.d>TODAY) return true; if(e.d<TODAY) return false; const [s,en]=span(e); const m=toM(en||s); return m==null||m+(en?0:30)>n; };
  const ord=(a,b)=>(a.d+(span(a)[0]||"99").padStart(5,"0")).localeCompare(b.d+(span(b)[0]||"99").padStart(5,"0"));
  const up=DATA.events.filter(e=>e.d>=TODAY&&ahead(e)&&!e.n.includes("仮")).sort(ord);
  const g=up.find(e=>going.has(key(e))); if(g){ const ln=lineupOf(g), mine=ln.filter(x=>going.has(key(x))); // イベントごと「行く」のときは、推しの出番→いなければイベント全体
    if(mine.length>1){ const os=mine.filter(x=>oshi.has(x.g)&&ahead(x)).sort(ord)[0]; return os?{e:os,why:"自分の次のライブ"}:{e:g,why:"自分の次のライブ",all:ln}; } return {e:g,why:"自分の次のライブ"}; }
  if(!up.length) return null; const d=up[0].d; const c=clusters(up.filter(e=>e.d===d)).sort((a,b)=>b.evs.length-a.evs.length)[0];
  return c?{e:c.evs[0],none:1,why:d===TODAY?"今日のライブ":"次のライブ",all:lineupOf(c.evs[0]).length>1?lineupOf(c.evs[0]):null}:null; }
// 出番の時間が分からない組は「出演中」と書かず「開催中」にする
function stageLeft(e,all){ const s=toM((all?(doorsOf(all)[1]||span(all[0])[0]):span(e)[0])||e.st||""); const days=Math.round((Date.parse(e.d)-Date.parse(TODAY))/864e5);
  if(days>0) return days===1?"明日":`あと${days}日`; if(s==null) return "今日"; const r=s-nowM(); if(r<=0) return span(e)[0]&&!all?"出演中":"開催中"; return r>=60?`<span>あと${Math.floor(r/60)}時間</span>${r%60?`<span>${r%60}分</span>`:""}`:`あと${r}分`; }
function stageHtml(){ const p=stagePick(); if(!p) return ""; const e=p.e, i=DATA.events.indexOf(e); const line=lineupOf(e); const [s,en]=span(e); const [op,st]=doorsOf(line);
  const facts=[]; if(!p.all&&s) facts.push(["出番",s+(en?"〜"+en:"")]); if(!p.all&&(e.gt||[]).length&&e.gt[0]!=="終演後"){ const [a,b]=gspan(e.gt[0]); facts.push(["特典会",a+(b?"〜"+b:"")]); }
  if(facts.length<2&&op) facts.push(["開場",op]); if(facts.length<2&&st) facts.push(["開演",st]);
  const gs=p.all?`<span class="gp" style="--c:#db006e">${new Set(p.all.map(x=>x.g)).size}組が出演</span>`:`<span class="gp" style="--c:${color(e.g)}">${esc(e.g)}</span>`;
  const cols=[...new Set(line.map(x=>x.g))].map(color); while(cols.length<16) cols.push(...cols.slice(0,16-cols.length));
  // いまステージに出ている組と、次の組（今日・時間が分かるときだけ）
  let air=""; if(e.d===TODAY){ const n=nowM(); const t=line.map(x=>({g:x.g,a:toM(span(x)[0]),b:toM(span(x)[1]),s:span(x)[0]})).filter(x=>x.a!=null).sort((a,b)=>a.a-b.a);
    const cur=t.filter(x=>x.b!=null&&x.a<=n&&n<x.b).pop(), nx=t.find(x=>x.a>n);
    if(cur||nx) air=`<button type="button" class="onair" data-i="${i}">${cur?`<span class="pulse"></span><span class="oa"><small>いま</small><b>${esc(cur.g)}</b></span>`:""}${cur&&nx?'<span class="sep"></span>':""}${nx?`<span class="oa"><small>つぎ ${esc(nx.s)}</small><b>${esc(nx.g)}</b></span>`:""}</button>`; }
  return `<section class="stage"><span class="beam"></span><span class="beam"></span><span class="beam"></span>
   <div class="stk">${p.why}</div>
   <button type="button" class="hero2" data-i="${i}" style="--c:${p.all?"#e0218a":color(e.g)}"><span class="h2in"><span class="h2m"><span class="h2g">${gs}</span><span class="h2t" style="display:block">${esc(cleanTitle(e.t))}</span>
     <span class="h2f">${facts.map(([a,b])=>`<div><small>${a}</small><b>${esc(b)}</b></div>`).join("")}</span>${e.v?`<span class="h2v" style="display:block">${esc(e.v)}</span>`:""}</span>
     <span class="h2s"><small>${parse(e.d).m}月</small><b>${parse(e.d).d}</b><small>${WD[dow(e.d)]}曜日</small><span class="cdw">${stageLeft(e,p.all)}</span></span></span></button>
   ${p.none?'<div class="stg-tip">「行く！」を押すと、ここに自分の次のライブが出ます</div>':""}${air}${crowdHtml(cols.slice(0,34),true)}</section>`; }
const _renderMyStage=renderMy;
renderMy=function(){ _renderMyStage(); const my=document.getElementById("my"); if(!my) return; const h=stageHtml(); if(h) my.insertAdjacentHTML("afterbegin",h); paintTickets(my); };
// 半券の色と、出演する組の数だけのペンライト
function paintTickets(root){ root.querySelectorAll(".ev.tk[data-i]").forEach(b=>{ const e=DATA.events[+b.dataset.i]; if(e) b.style.setProperty("--gc",color(e.g)); });
  root.querySelectorAll(".evh[data-ch]").forEach(h=>{ if(h.querySelector(".crowd")) return; const e=DATA.events[+h.dataset.ch]; if(!e) return; const cols=[...new Set(lineupOf(e).map(x=>x.g))].map(color); h.insertAdjacentHTML("beforeend",crowdHtml(cols.slice(0,34))); }); }
const _renderMainStage=renderMain;
renderMain=function(){ _renderMainStage.apply(this,arguments); const m=document.getElementById("main"); if(m) paintTickets(m); };
setInterval(()=>{ if(tab!=="my"||document.hidden) return; const old=document.querySelector("#my .stage"); const h=stageHtml(); if(old&&h){ const d=document.createElement("div"); d.innerHTML=h; old.querySelector(".hero2").replaceWith(d.querySelector(".hero2")); const a=old.querySelector(".onair"), b=d.querySelector(".onair"); if(a&&b) a.replaceWith(b); else if(a) a.remove(); } },60000);
render();
