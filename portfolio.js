import {rpc,inspect,SOL} from './receipt.js';
export const receiptKey=sig=>'basket:receipt:'+sig;
export const read=key=>JSON.parse(localStorage.getItem(key)||'null');
export const store=(key,data)=>localStorage.setItem(key,JSON.stringify(data));
export function receipts(owner){
 return Object.keys(localStorage).filter(k=>k.startsWith('basket:receipt:')).map(read).filter(r=>r?.owner===owner).sort((a,b)=>b.created-a.created);
}
export function startPortfolio({getOwner,draft,catalog,valid,node,money}){
 const box=document.getElementById('portfolio'),rule=document.getElementById('rebalance');
 let positions=null,revision=0;
 function renderRule(){
  if(!positions?.length||!valid()){rule.textContent='A verified basket balance and valid target weights are required to evaluate drift.';return}
  const threshold=Number(draft.threshold);if(!(threshold>=.1&&threshold<=100)){rule.textContent='Choose a threshold between 0.1 and 100 percentage points.';return}
  const total=positions.reduce((s,p)=>s+p.value,0);if(!total){rule.textContent='No positive basket value to rebalance.';return}
  const proposals=[];
  for(const id of new Set([...Object.keys(draft.weights),...positions.map(p=>p.id)])){
   const value=positions.find(p=>p.id===id)?.value||0;
   const target=Number(draft.weights[id]||0),drift=value/total*100-target;
   if(Math.abs(drift)>=threshold)proposals.push((drift<0?'Add ':'Reduce ')+money(Math.abs(total*target/100-value))+' of '+catalog.get(id).name+' ('+Math.abs(drift).toFixed(1)+' points from target)');
  }
  rule.textContent=proposals.length?proposals.join(' · ')+'. Proposed adjustments require your review.':'All basket positions are within your drift threshold.';
 }
 function clear(){revision++;positions=null;box.replaceChildren(node('p',getOwner()?'Refresh to verify your wallet holdings.':'Connect your wallet to view basket receipts.'));renderRule()}
 async function refresh(){
  const owner=getOwner();if(!owner)throw Error('Connect Phantom to refresh your portfolio.');
  const version=++revision;positions=null;renderRule();box.replaceChildren(node('p','Reading finalized Solana records…'));
  const fragment=document.createDocumentFragment(),amounts=new Map(),records=receipts(owner);
  if(!records.length)fragment.append(node('p','No basket purchases recorded for this wallet in this browser.'));
  let incomplete=false; for(const r of records){
   const asset=catalog.get(r.id),line=node('div','','line');const link=node('a','Inspect transaction ↗');link.href='https://explorer.solana.com/tx/'+encodeURIComponent(r.signature);line.append(link);const share=node('a',' · Share receipt');share.href='?receipt='+encodeURIComponent(r.signature)+'#shared';line.append(share);
   try{
    const checked=await inspect(r);
    if(!checked){
     const validHash=await rpc('isBlockhashValid',[r.blockhash,{commitment:'finalized'}]);
     const history=validHash.value?null:await rpc('getSignatureStatuses',[[r.signature],{searchTransactionHistory:true}]);
     if(history&&!history.value[0]&&Date.now()-r.created>180000){r.status='expired';store(receiptKey(r.signature),r)}
     line.append(node('p',r.status==='expired'?'Expired without settlement.':'Awaiting finalized receipt.'));
    }else{
     Object.assign(r,checked);store(receiptKey(r.signature),r);
     if(r.status==='verified'){
      amounts.set(r.id,(amounts.get(r.id)||0n)+BigInt(r.raw));
      line.append(node('p','Finalized · '+r.goal+' · '+Number(r.inputRaw)/1e6+' USDC paid · '+Number(r.raw)/10**r.decimals+' '+asset.symbol.toUpperCase()+' received · network fee '+r.fee+' lamports · slot '+r.slot));
     }else line.append(node('p','Transaction failed onchain.'));
    }
   }catch(e){incomplete=true;line.append(node('p','Receipt verification unavailable · '+e.message))}
   fragment.append(line);
  }
  const current=[];
  for(const [id,raw] of amounts){
   const a=catalog.get(id);let held;
   if(a.mint===SOL)held=BigInt((await rpc('getBalance',[owner,{commitment:'finalized'}])).value);
   else{
    const result=await rpc('getTokenAccountsByOwner',[owner,{mint:a.mint},{encoding:'jsonParsed',commitment:'finalized'}]);
    held=result.value.reduce((s,x)=>s+BigInt(x.account.data.parsed.info.tokenAmount.amount),0n);
   }
   const divisor=10**a.decimals,qty=Number(held<raw?held:raw)/divisor,value=qty*a.current_price;
   current.push({id,value});fragment.append(node('p',a.name+' · wallet balance '+Number(held)/divisor+' · basket units '+qty+' · '+money(value),'line'));
  }
  if(version!==revision||owner!==getOwner())return;
  positions=incomplete?null:current;box.replaceChildren(fragment);
  if(current.length){
   box.prepend(node('h3',(incomplete?'Verified subtotal · ':'Basket value · ')+money(current.reduce((s,x)=>s+x.value,0))));
   box.append(node('p','Basket units are capped at verified acquisitions and the current wallet balance. Transfers of identical tokens cannot be assigned to a particular basket. Prices use the CoinGecko snapshot shown above.','note'));
  }
  renderRule();
 }
 clear();return {refresh,clear,renderRule};
}
