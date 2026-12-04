import {startTrading} from './trade.js';
const el=id=>document.getElementById(id);
function node(tag,text='',cls=''){const n=document.createElement(tag);n.textContent=text;n.className=cls;return n}
const money=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v);
let saved={};try{saved=JSON.parse(localStorage.getItem('basket-v2')||localStorage.getItem('basket-v1')||'{}')||{}}catch{}
const draft={goal:'',target:'',monthly:'',budget:'',threshold:5,weights:{},...saved};
const rows=await fetch('markets.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
const catalog=new Map(rows.map(a=>[a.id,a]));
function equal(ids){draft.weights=Object.fromEntries(ids.map((id,i)=>[id,Math.floor(100/ids.length)+(i<100%ids.length?1:0)]))}
if(draft.assets?.length&&!Object.keys(draft.weights).length)equal(draft.assets.map(a=>a.id).filter(id=>catalog.has(id)));
delete draft.assets;
const save=()=>localStorage.setItem('basket-v2',JSON.stringify(draft));
const legs=()=>Object.entries(draft.weights).map(([id,w])=>({asset:catalog.get(id),weight:Number(w)}));
const valid=()=>legs().length>0&&legs().every(x=>x.asset&&Number.isInteger(x.weight)&&x.weight>0)&&legs().reduce((s,x)=>s+x.weight,0)===100;
let trade;
for(const box of document.querySelectorAll('.credit')){
 box.append(node('span','Price data provided by'));const link=node('a');link.href='https://www.coingecko.com/en/api';const logo=node('img');logo.src='coingecko.svg';logo.alt='CoinGecko';link.append(logo);box.append(link);
}
for(const id of ['goal','target','monthly','budget','threshold']){
 const input=el(id);input.value=draft[id];input.oninput=()=>{draft[id]=input.value;save();if(id==='budget')trade?.invalidate();summary();trade?.renderRule()};
}
function choose(ids){equal(ids);save();render();trade?.invalidate();trade?.renderRule()}
const themes=[['Solana infrastructure',['solana','jito-governance-token','render-token']],['Trading venues',['jupiter-exchange-solana','raydium','drift-protocol']],['AI economy · research',['render-token','nvidia-xstock']]];
for(const [name,ids] of themes){if(ids.every(id=>catalog.has(id))){const b=node('button',name);b.onclick=()=>choose(ids);el('themes').append(b)}}
function render(){
 el('assetCount').textContent=rows.length;el('themeCount').textContent=el('themes').children.length;
 el('classCount').textContent=new Set(rows.map(a=>a.asset_class)).size;
 for(const button of el('themes').children){
  const ids=themes.find(([name])=>name===button.textContent)?.[1]||[];
  button.setAttribute('aria-pressed',String(ids.length===Object.keys(draft.weights).length&&ids.every(id=>id in draft.weights)));
  button.setAttribute('aria-label',button.textContent);button.dataset.symbols=ids.map(id=>catalog.get(id).symbol.toUpperCase()).join('  ·  ');
 }
 el('cards').replaceChildren();el('weights').replaceChildren();
 for(const a of rows){
 const active=a.id in draft.weights,b=node('button','','asset'+(active?' selected':''));b.setAttribute('aria-pressed',active);
 b.append(node('small',a.symbol.toUpperCase()),node('strong',a.name),node('span',money(a.current_price)),node('span',a.executable?'Solana crypto':'Research only · '+a.asset_class));
 b.onclick=()=>choose(active?Object.keys(draft.weights).filter(id=>id!==a.id):[...Object.keys(draft.weights),a.id]);el('cards').append(b);
 }
 for(const [id,weight] of Object.entries(draft.weights)){
 const a=catalog.get(id),line=node('div','','line'),label=node('label',(a?.name||id)+' · target %'),i=node('input');i.type='number';i.min='1';i.max='100';i.step='1';i.value=weight;
 i.oninput=()=>{draft.weights[id]=i.value;save();summary();trade?.invalidate();trade?.renderRule()};label.append(i);line.append(label);
 if(a?.eligibility_url&&!a.executable){const link=node('a','Issuer eligibility and restrictions ↗');link.href=a.eligibility_url;line.append(link)}
 const remove=node('button','Remove');remove.onclick=()=>choose(Object.keys(draft.weights).filter(k=>k!==id));line.append(remove);el('weights').append(line);
 }summary();
}
function summary(){
 el('selectedCount').textContent=Object.keys(draft.weights).length;
 el('goalTitle').textContent=draft.goal||'Investment goal';
 el('goalTarget').textContent=draft.target>0?money(draft.target):'—';
 el('goalMonthly').textContent=draft.monthly>0?money(draft.monthly):'—';
 const selected=legs(),total=selected.reduce((s,x)=>s+x.weight,0);
 el('sum').textContent=selected.length?'Allocation '+total+'%'+(valid()?'':' · Enter positive whole percentages totaling 100%.'):'Select assets to start your basket.';
 el('plan').textContent=draft.target>0&&draft.monthly>0?'Starting from zero, '+Math.ceil(draft.target/draft.monthly)+' monthly contributions reach '+money(draft.target)+' at zero growth.':'Set a target and monthly contribution to calculate a zero-growth plan.';
 const box=el('analysis');box.replaceChildren();if(!valid()){box.append(node('p','Set a valid allocation to calculate risk and historical performance.'));return}
 const grid=node('div','','metrics');box.append(grid);
 function metric(label,value){const c=node('div','','metric');c.append(node('small',label),node('strong',value));grid.append(c)}
 const sectors=new Map();for(const {asset,weight} of selected)sectors.set(asset.sector,(sectors.get(asset.sector)||0)+weight);
 const sector=[...sectors].sort((a,b)=>b[1]-a[1])[0];metric('Largest sector',sector[0]+' · '+sector[1]+'%');metric('Largest position',Math.max(...selected.map(x=>x.weight))+'%');
 const volumes=selected.map(x=>x.asset.total_volume);metric('Lowest 24h volume',volumes.every(v=>Number.isFinite(v))?money(Math.min(...volumes)):'Unavailable');
 const series=selected.map(x=>new Map(x.asset.history));const dates=[...series[0].keys()].filter(d=>series.every(s=>s.get(d)>0)).sort();
 if(dates.length<2){box.append(node('p','Insufficient overlapping history.'));return}
 const values=dates.map(d=>selected.reduce((s,x,i)=>s+x.weight*series[i].get(d)/series[i].get(dates[0]),0));
 let peak=values[0],dd=0;for(const v of values){peak=Math.max(v,peak);dd=Math.min(dd,v/peak-1)}
 metric('Historical return',(values.at(-1)-100).toFixed(2)+'%');metric('Maximum drawdown',(dd*100).toFixed(2)+'%');
 const graph=node('canvas','','chart');graph.width=680;graph.height=90;graph.setAttribute('aria-label','Historical basket value indexed to 100');box.append(graph);const ctx=graph.getContext('2d'),lo=Math.min(...values),hi=Math.max(...values);
 ctx.strokeStyle='#367550';ctx.lineWidth=3;ctx.beginPath();values.forEach((v,i)=>{const x=3+i/(values.length-1)*674,y=84-(v-lo)/(hi-lo||1)*78;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke();
 box.append(node('p',dates[0]+' to '+dates.at(-1)+' · Buy and hold from initial weights using daily prices. Excludes fees and contributions. Trading volume is a liquidity proxy.','note'));
}
el('status').textContent=rows.length?'Oldest market quote · '+new Date(Math.min(...rows.map(a=>Date.parse(a.last_updated)))).toLocaleString():'Market data unavailable.';
render();trade=startTrading({draft,catalog,legs,valid,node,money});
import {showSharedReceipt} from './verify.js'; showSharedReceipt(catalog,node,money);

const sol=catalog.get('solana');
if(sol){
 el('solPrice').textContent=money(sol.current_price);
 const points=sol.history.map(([,v])=>v),canvas=el('spark'),ctx=canvas.getContext('2d');
 canvas.width=400;canvas.height=116;const lo=Math.min(...points),hi=Math.max(...points);
 ctx.strokeStyle='#4d376b';ctx.lineWidth=3;ctx.beginPath();points.forEach((v,i)=>{const x=3+i*394/(points.length-1),y=106-(v-lo)*96/(hi-lo||1);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke();
 el('sparkRange').textContent=sol.history[0][0]+' — '+sol.history.at(-1)[0];
}
const tracked=[...document.querySelectorAll('.stream section[id]:not([hidden])')];
function highlight(){
 const current=tracked.filter(s=>s.getBoundingClientRect().top<150).at(-1)||tracked[0];
 for(const a of document.querySelectorAll('.tabs a,.rail nav a'))a.toggleAttribute('data-current',a.hash==='#'+current.id);
}
addEventListener('scroll',highlight,{passive:true});highlight();

