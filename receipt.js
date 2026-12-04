export const USDC='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const SOL='So11111111111111111111111111111111111111112';
export async function rpc(method,params){
 const response=await fetch('https://solana-rpc.publicnode.com',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw Error('Solana RPC returned '+response.status+'. Retry the balance or receipt check.');
 const data=await response.json();if(data.error)throw Error(data.error.message);return data.result;
}
export function parseReceipt(tx,{owner,mint,decimals,inputRaw}){
 const meta=tx?.meta,keys=tx?.transaction?.message?.accountKeys||[];
 const index=keys.findIndex(k=>k.pubkey===owner&&k.signer);
 if(!meta||meta.err!==null||index<0)throw Error('Successful owner-signed transaction required.');
 function balance(rows,token,precision){
  if(!Array.isArray(rows))throw Error('Missing onchain token balances.');
  return rows.filter(b=>b.owner===owner&&b.mint===token).reduce((s,b)=>{
   if(b.uiTokenAmount.decimals!==precision)throw Error('Mint precision mismatch.');
   return s+BigInt(b.uiTokenAmount.amount);
  },0n);
 }
 const delta=(token,precision)=>balance(meta.postTokenBalances,token,precision)-balance(meta.preTokenBalances,token,precision);
 if(delta(USDC,6)!==-BigInt(inputRaw))throw Error('USDC paid differs from the saved order.');
 let raw=delta(mint,decimals);
 if(mint===SOL){
  if(raw!==0n||!Number.isSafeInteger(meta.preBalances[index])||!Number.isSafeInteger(meta.postBalances[index]))throw Error('Native SOL settlement requires manual inspection.');
  // A persistent account opening or closure can mix rent with native swap proceeds.
  if(meta.preBalances.some((v,i)=>(v===0)!==(meta.postBalances[i]===0)))throw Error('Rent movements require manual SOL receipt inspection.');
  raw=BigInt(meta.postBalances[index])-BigInt(meta.preBalances[index])+(index===0?BigInt(meta.fee):0n);
 }
 if(raw<=0n)throw Error('No positive wallet acquisition found.');
 return {raw:String(raw),fee:meta.fee};
}
export async function inspect(receipt){
 const tx=await rpc('getTransaction',[receipt.signature,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:0}]);
 if(!tx)return null;
 if(tx.transaction.signatures[0]!==receipt.signature)throw Error('Signature mismatch.');
 if(tx.meta?.err)return {status:'failed'};
 const settlement=parseReceipt(tx,receipt); if(receipt.minimumRaw && BigInt(settlement.raw)<BigInt(receipt.minimumRaw))throw Error('Received quantity falls below the reviewed minimum. Inspect the explorer receipt.'); return {...settlement,status:'verified',slot:tx.slot,time:tx.blockTime};
}
export function signature58(bytes){
 const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';let n=0n,s='';
 for(const b of bytes)n=n*256n+BigInt(b);
 while(n){s=alphabet[Number(n%58n)]+s;n/=58n}
 for(const b of bytes){if(b)break;s='1'+s}return s;
}
