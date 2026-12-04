import {rpc,parseReceipt,USDC} from './receipt.js';
export async function showSharedReceipt(catalog,node,money){
 const signature=new URLSearchParams(location.search).get('receipt');
 if(!signature)return;
 const section=document.getElementById('shared');section.hidden=false;
 const result=document.getElementById('proof');
 try{
  if(!/^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(signature))throw Error('Invalid transaction signature.');
  const tx=await rpc('getTransaction',[signature,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:0}]);
  if(!tx||tx.meta?.err!==null||tx.transaction.signatures[0]!==signature)throw Error('A successful finalized mainnet transaction is required.');
  const owner=tx.transaction.message.accountKeys[0].pubkey,meta=tx.meta;
  const usdc=rows=>rows.filter(r=>r.owner===owner&&r.mint===USDC).reduce((s,r)=>s+BigInt(r.uiTokenAmount.amount),0n);
  const paid=usdc(meta.preTokenBalances)-usdc(meta.postTokenBalances);
  if(paid<=0n)throw Error('No USDC purchase found for the wallet.');
  const matches=[];
  for(const a of catalog.values()){
   if(!a.executable)continue;
   try{const settled=parseReceipt(tx,{owner,mint:a.mint,decimals:a.decimals,inputRaw:String(paid)});matches.push({a,settled})}catch{}
  }
  if(matches.length!==1)throw Error('The receipt could not be attributed to one supported output. Inspect the explorer record.');
  const {a,settled}=matches[0],qty=Number(settled.raw)/10**a.decimals;
  result.replaceChildren(node('h3','Finalized · '+a.name),node('p',Number(paid)/1e6+' USDC paid · '+qty+' '+a.symbol.toUpperCase()+' acquired · '+money(qty*a.current_price)+' at the latest market snapshot.'),node('p','Wallet '+owner+' · slot '+tx.slot+' · network fee '+settled.fee+' lamports','line'));
 }catch(e){result.textContent=e.message}
 const link=node('a','Verify in Solana Explorer ↗');link.href='https://explorer.solana.com/tx/'+encodeURIComponent(signature);result.append(link);
}
