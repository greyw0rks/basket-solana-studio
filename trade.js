import {USDC,signature58} from './receipt.js';
import {read,store,receiptKey,receipts,startPortfolio} from './portfolio.js';
const API='https://api.jup.ag/swap/v2/';
const byId=id=>document.getElementById(id);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function api(path,options={}){
 const r=await fetch(API+path,{...options,signal:AbortSignal.timeout(35000)});
 if(!r.ok)throw Error('Jupiter returned '+r.status+'. Request a fresh quote.');
 const data=await r.json();if(data.errorCode||data.errorMessage||data.error)throw Error(data.errorMessage||data.error||'Jupiter could not build this order.');return data;
}
function amounts(budget,legs){
 const str=String(budget);
 if(!/^\d{1,9}(\.\d{1,2})?$/.test(str)||Number(str)<=0)throw Error('Enter a positive USDC amount with up to two decimal places.');
 const total=BigInt(Math.round(Number(str)*100))*10000n;
 let used=0n;return legs.map(({asset,weight},i)=>{
  const raw=i===legs.length-1?total-used:total*BigInt(weight)/100n;used+=raw;
  if(!asset.executable)throw Error(asset.name+' is available for research only. Remove it to purchase this basket.');
  if(!raw)throw Error('Increase the purchase amount.');
  return {id:asset.id,mint:asset.mint,decimals:asset.decimals,inputRaw:String(raw),weight};
 });
}
async function quote(leg,owner){
 const query=new URLSearchParams({inputMint:USDC,outputMint:leg.mint,amount:leg.inputRaw,slippageBps:'50',excludeRouters:'jupiterz',maxSupportedTransactionVersion:'0'});
 if(owner)query.set('taker',owner);
 const q=await api('order?'+query);
 if(q.inputMint!==USDC||q.outputMint!==leg.mint||q.inAmount!==leg.inputRaw||!(BigInt(q.outAmount)>0n)||!(BigInt(q.otherAmountThreshold)>0n)||Number(q.slippageBps)>50)throw Error('Quote does not match this purchase.');
 return q;
}
export function startTrading({draft,catalog,legs,valid,node,money}){
 let owner=null,provider=null,version=0,busy=false;
 const order=byId('order'),status=byId('trade-status');
 const portfolio=startPortfolio({getOwner:()=>owner,draft,catalog,valid,node,money});
 const planKey=()=> 'basket:checkout:'+owner;
 const report=msg=>status.textContent=msg;
 function action(fn){return async()=>{if(busy)return;busy=true;try{await fn()}catch(e){report(e.message||'Request failed.')}finally{busy=false}}}
 function btn(text,handler){const b=node('button',text);b.onclick=action(handler);return b}
 function invalidate(){version++;if(owner&&read(planKey()))displayPlan();else order.replaceChildren()}
 function account(key){owner=key?.toString()||null;version++;byId('connect').textContent=owner?owner.slice(0,5)+'…'+owner.slice(-5)+' · disconnect':'Connect Phantom';portfolio.clear();displayPlan()}
 byId('connect').onclick=action(async()=>{
  if(owner){await provider.disconnect();account(null);return}
  provider=window.phantom?.solana||(window.solana?.isPhantom?window.solana:null);
  if(!provider)throw Error('Open this site in Phantom’s browser or install the Phantom browser extension.');
  if(!provider.__basketListeners){provider.on('accountChanged',account);provider.on('disconnect',()=>account(null));provider.__basketListeners=true}
  const connected=await provider.connect();account(connected.publicKey);report('Mainnet wallet connected.');await portfolio.refresh();displayPlan();
 });
 function details(q,leg){
  const symbol=catalog.get(leg.id).symbol.toUpperCase(),d=10**leg.decimals;
  return Number(leg.inputRaw)/1e6+' USDC → '+Number(q.outAmount)/d+' '+symbol+' · minimum '+Number(q.otherAmountThreshold)/d+' · swap fee '+Number(q.feeBps||0)/100+'% · '+(q.taker?'network '+((q.signatureFeeLamports||0)+(q.prioritizationFeeLamports||0))+' lamports · estimated rent '+(q.rentFeeLamports||0)+' lamports':'wallet-specific fees appear at signing review');
 }
 byId('begin').onclick=action(async()=>{
  if(owner&&read(planKey())){displayPlan();report('Finish or close the existing checkout first.');return}
  if(!valid())throw Error('Allocate 100% across your assets before requesting quotes.');
  const items=amounts(draft.budget,legs()),rev=++version,who=owner;order.replaceChildren();report('Fetching Jupiter routes…');
  const quotes=[];for(const item of items){if(quotes.length)await wait(2100);quotes.push(await quote(item,null));if(rev!==version)return}
  for(let i=0;i<items.length;i++)order.append(node('p',items[i].weight+'% · '+details(quotes[i],items[i]),'line'));
  if(!who){report('Indicative quotes ready. Connect Phantom and preview again for wallet approval.');return}
  order.append(btn('Start this checkout',async()=>{
   if(rev!==version||who!==owner)throw Error('Basket changed. Preview again.');
   await navigator.locks.request(planKey(),async()=>{
    if(!read(planKey()))store(planKey(),{id:crypto.randomUUID(),goal:draft.goal||'Personal basket',legs:items});
   });displayPlan();report('Choose an asset to review its executable quote.');
  }));report('Preview ready. Each leg is a separate purchase.');
 });
 function displayPlan(){
  order.replaceChildren();if(!owner)return;const plan=read(planKey());if(!plan)return;
  order.append(node('h3',plan.goal+' · active checkout'));
  const records=receipts(owner);
  for(const [i,leg] of plan.legs.entries()){
   const line=node('div','','line'),r=records.find(r=>r.plan===plan.id&&r.index===i&&!['failed','expired'].includes(r.status));
   line.append(node('p',catalog.get(leg.id).name+' · '+leg.weight+'% · '+Number(leg.inputRaw)/1e6+' USDC'));
   if(r){const a=node('a',r.status==='verified'?'Finalized receipt ↗':'Submitted · inspect on Solana ↗');a.href='https://explorer.solana.com/tx/'+r.signature;line.append(a)}
   else line.append(btn('Get signing quote',async()=>{
    const who=owner,rev=version;report('Requesting wallet-specific quote…');const q=await quote(leg,who);
    if(who!==owner||version!==rev)return;
    if(!q.transaction||q.taker!==who)throw Error('Jupiter could not prepare a signable transaction. Check the wallet’s USDC and SOL balances.');
    const tx=solanaWeb3.VersionedTransaction.deserialize(Uint8Array.from(atob(q.transaction),c=>c.charCodeAt(0)));
    if(tx.message.staticAccountKeys[0].toBase58()!==who)throw Error('This route requires a separate fee payer. Request another route.');
    const timestamp=Date.now();displayPlan();const panel=node('div','','line');panel.append(node('p',details(q,leg)),btn('Review '+catalog.get(leg.id).symbol.toUpperCase()+' in Phantom',()=>sign(plan,i,leg,q,tx,timestamp,who)));order.append(panel);report('Check the amounts, minimum received and fees before opening Phantom.');
   }));
   order.append(line);
  }
  order.append(btn('Close checkout',async()=>{await navigator.locks.request(planKey(),async()=>{if(read(planKey())?.id===plan.id)localStorage.removeItem(planKey())});invalidate();report('Checkout closed. Submitted receipts remain in Holdings.');}));
 }
 async function sign(plan,index,leg,q,tx,quotedAt,who){
  const key='basket:checkout:'+who;
  await navigator.locks.request(key,async()=>{
   if(owner!==who||provider.publicKey?.toString()!==who||read(key)?.id!==plan.id)throw Error('Wallet or checkout changed.');
   if(Date.now()-quotedAt>25000)throw Error('Quote expired. Get a fresh signing quote.');
   if(receipts(who).some(r=>r.mint===leg.mint&&(r.status==='pending'||(r.plan===plan.id&&r.index===index&&r.status==='verified'))))throw Error('A receipt already exists. Refresh holdings before retrying.');
   const original=tx.message.serialize(); const signed=await provider.signTransaction(tx); const returned=signed.message.serialize(); if(returned.length!==original.length||!original.every((v,i)=>v===returned[i]))throw Error("Wallet returned a different transaction.");
   if(owner!==who||signed.message.staticAccountKeys[0].toBase58()!==who||!signed.signatures[0].some(Boolean))throw Error('Wallet signature unavailable.');
   const signature=signature58(signed.signatures[0]);
   const receipt={...leg,minimumRaw:q.otherAmountThreshold,owner:who,goal:plan.goal,plan:plan.id,index,signature,blockhash:signed.message.recentBlockhash,created:Date.now(),status:'pending'};
   store(receiptKey(signature),receipt);displayPlan();report('Signed. Submitting and checking settlement…');
   const bytes=signed.serialize();const result=await api('execute',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:q.requestId,signedTransaction:btoa(String.fromCharCode(...bytes))})});
   if(result.signature&&result.signature!==signature)throw Error('Unexpected execution signature. Inspect the saved receipt.');
   await portfolio.refresh();displayPlan();
   report(result.status==='Success'?'Submitted. Refresh Holdings until the receipt is finalized.':'Execution response: '+(result.status||'unknown')+'. Refresh Holdings to reconcile.');
  });
 }
 byId('sync').onclick=action(async()=>{await portfolio.refresh();displayPlan();report('Wallet and receipt check complete.')});
 window.addEventListener('storage',e=>{if(owner&&(e.key===planKey()||e.key?.startsWith('basket:receipt:')))displayPlan()});
 return {invalidate,renderRule:portfolio.renderRule};
}
