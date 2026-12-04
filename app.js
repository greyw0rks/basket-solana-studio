const canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d');
function draw(){
 canvas.width=1000;canvas.height=760;ctx.clearRect(0,0,1000,760);
 function point(a,t){const r=165+130*t;return [500+r*Math.cos(a)+26*(t-.5),535-290*t+r*.31*Math.sin(a)+40*Math.cos(a)]}
 function line(points,color,width){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
 for(const [start,end] of [[Math.PI,2*Math.PI],[0,Math.PI]]){
 for(let i=0;i<=80;i++){const a=start+(end-start)*i/80;line(Array.from({length:55},(_,k)=>point(a+.15*Math.sin(k/54*Math.PI),k/54)),start?'#78955a':'#c6cc75',2.4)}
 for(let i=0;i<=27;i++){line(Array.from({length:121},(_,k)=>point(start+(end-start)*k/120,i/27)),start?'#829660':'#d2da8c',i===27?7:2.6)}
 }}
draw();
const cards=document.querySelector('#cards'),goal=document.querySelector('#goal'),selection=document.querySelector('#selection');
let draft={goal:'',assets:[]};try{const saved=JSON.parse(localStorage.getItem('basket-v1'));if(saved&&Array.isArray(saved.assets))draft=saved}catch{}
goal.value=draft.goal;function save(){try{localStorage.setItem('basket-v1',JSON.stringify(draft))}catch{}}
goal.oninput=()=>{draft.goal=goal.value;save()};
function render(){selection.textContent=draft.assets.length?draft.assets.map(a=>a.name).join('  ·  '):'Your basket is empty.';cards.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',draft.assets.some(a=>a.id===b.dataset.id)))}
render();
fetch('markets.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(rows=>{
 for(const row of rows){const b=document.createElement('button');b.className='asset';b.dataset.id=row.id;
 for(const [tag,value] of [['small',row.symbol.toUpperCase()],['strong',row.name],['span',row.current_price==null?'Price unavailable':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumSignificantDigits:6}).format(row.current_price)]]){const el=document.createElement(tag);el.textContent=value;b.append(el)}
 b.onclick=()=>{draft.assets=draft.assets.some(a=>a.id===row.id)?draft.assets.filter(a=>a.id!==row.id):[...draft.assets,{id:row.id,name:row.name}];save();render()};cards.append(b)}
 document.querySelector('#status').textContent='CoinGecko snapshot · Oldest quote '+new Date(Math.min(...rows.map(r=>Date.parse(r.last_updated)))).toLocaleString();render()
}).catch(()=>document.querySelector('#status').textContent='Market data is temporarily unavailable.');
