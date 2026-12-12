(()=>{"use strict";const $=id=>document.getElementById(id),C=window.SNC_CONFIG,Z=ethers.ZeroAddress;let c,signer,account,timer,busy=false,connected=false,pendingBuy=null;const fmt=x=>Number(ethers.formatUnits(x,18)).toLocaleString("en-US",{maximumFractionDigits:6}),say=x=>$("status").textContent=x,fail=e=>say(e.shortMessage||e.reason||e.message||String(e));async function connect(){try{let e=window.ethereum;if(!e)throw Error("Open with MetaMask or TokenPocket");let ps=e.providers||[e];e=ps.find(p=>p.isMetaMask)||ps.find(p=>p.isTokenPocket)||ps[0];await e.request({method:"eth_requestAccounts"});if((await e.request({method:"eth_chainId"})).toLowerCase()!=="0x38"){try{await e.request({method:"wallet_switchEthereumChain",params:[{chainId:"0x38"}]})}catch(x){if(x.code!==4902)throw x;await e.request({method:"wallet_addEthereumChain",params:[{chainId:"0x38",chainName:"BNB Smart Chain",rpcUrls:[C.rpc],nativeCurrency:{name:"BNB",symbol:"BNB",decimals:18},blockExplorerUrls:["https://bscscan.com"]}]})}}signer=await(new ethers.BrowserProvider(e)).getSigner();account=await signer.getAddress();c=new ethers.Contract(C.trading,window.A,signer);connected=true;$("wallet").textContent=account;await refresh();say("Connected — BSC wallet data updated");e.on?.("accountsChanged",()=>location.reload());e.on?.("chainChanged",()=>location.reload())}catch(e){fail(e)}}async function refresh(){try{const [rank,direct,earned,bought,locked,sponsor]=await Promise.all([c.rankOf(account),c.directCount(account),c.totalReferralUSDT(account),c.hasPurchased(account),c.sponsorLocked(account),c.sponsorOf(account)]);$("profile").textContent="Rank: "+["Member","Bronze","Silver","Gold"][Number(rank)]+" | Direct: "+direct+" | Referral: "+fmt(earned)+" USDT | Sponsor: "+sponsor;const url=new URL(location.href);url.search="";url.hash="";url.searchParams.set("ref",account);$("link").value=bought?url.toString():"Buy a package before sharing";$("copy").disabled=!bought;$("sponsor").readOnly=locked;$("sponsor").value=locked?(sponsor===Z?"":sponsor):(new URLSearchParams(location.search).get("ref")||"");await packages();await stakes()}catch(e){fail(e)}}async function packages(){const old=$("pkg").value;$("pkg").innerHTML="";for(let i=0;i<20;i++){const p=await c.packages(i);if(!p.enabled)continue;const o=document.createElement("option");o.value=i;o.textContent=({1:"Small",2:"Medium",3:"Large"}[i]||"Package "+i)+" • "+fmt(p.priceUSDT)+" USDT";$("pkg").append(o)}if([...$("pkg").options].some(o=>o.value===old))$("pkg").value=old;await quote()}async function quote(){if(!c||!$("pkg").value){$("buy").disabled=true;return}try{const id=Number($("pkg").value),[p,q,available,paused]=await Promise.all([c.packages(id),c.quote(id),c.availableSNC(),c.salesPaused()]);$("quote").textContent="Principal "+fmt(q.principal)+" SNC | Interest "+fmt(q.reward)+" SNC | Total "+fmt(q.totalSNC)+" SNC | Lock Period: "+(Number(p.durationSeconds)/86400).toLocaleString("en-US",{maximumFractionDigits:2})+" Days";$("reserve").textContent=paused?"Package Temporarily Unavailable":available>=q.totalSNC?"Package Available":"Package Temporarily Unavailable";$("buy").disabled=!connected||busy||paused||available<q.totalSNC;$("buy").textContent=paused?"Sales paused":pendingBuy?"Confirm Buy":"Approve & Buy"}catch(e){fail(e)}}async function buy(){
 const button=$("buy");
 if(!connected||!signer){say("กรุณาเชื่อมต่อ Wallet ก่อน");return}
 if(busy){say("กำลังดำเนินการ กรุณารอ");return}
 busy=true;button.disabled=true;
 const step=(msg)=>{say(msg);button.textContent=msg.length>36?"Processing...":msg};
 try{
  step("ขั้นที่ 1/5 ตรวจสอบ Sponsor");
  const id=Number($("pkg").value),raw=$("sponsor").value.trim(),sponsor=raw||Z;
  if(!ethers.isAddress(sponsor))throw Error("Sponsor address ไม่ถูกต้อง");
  if(sponsor.toLowerCase()===account.toLowerCase())throw Error("ไม่สามารถแนะนำตัวเอง");
  const locked=await c.sponsorLocked(account),saved=await c.sponsorOf(account);
  if(locked&&saved.toLowerCase()!==sponsor.toLowerCase())throw Error("Sponsor ถูกล็อกไว้แล้ว: "+saved);
  if(!locked&&sponsor!==Z&&!(await c.hasPurchased(sponsor)))throw Error("Sponsor ยังไม่เคยซื้อแพ็กเกจ");
  step("ขั้นที่ 2/5 ตรวจสอบแพ็กเกจและเงิน");
  const q=await c.quote(id),available=await c.availableSNC();
  if(available<q.totalSNC)throw Error("แพ็กเกจไม่พร้อมจำหน่ายชั่วคราว กรุณาลองใหม่ภายหลัง");
  if(await c.salesPaused())throw Error("ระบบหยุดการขาย");
  const token=new ethers.Contract(C.usdt,[...window.T,"function balanceOf(address) view returns(uint256)"],signer);
  const balance=await token.balanceOf(account);
  if(balance<q.price)throw Error("USDT ไม่พอ: มี "+fmt(balance)+" ต้องใช้ "+fmt(q.price));
  const bnb=await signer.provider.getBalance(account);
  if(bnb===0n)throw Error("ไม่มี BNB สำหรับค่า Gas");
  const allow=await token.allowance(account,C.trading);
  if(allow<q.price){
   step("ขั้นที่ 3/5 กรุณายืนยัน Approve ใน Wallet");
   const approval=await token.approve(C.trading,q.price);
   step("รอธุรกรรม Approve ยืนยัน: "+approval.hash);
   const receipt=await approval.wait();
   if(receipt.status!==1)throw Error("Approve ไม่สำเร็จ");
  }else step("ขั้นที่ 3/5 USDT ได้รับอนุญาตแล้ว");
  step("ขั้นที่ 4/5 กรุณายืนยัน Buy ใน Wallet");
  const tx=await c.buy(id,sponsor);
  step("ขั้นที่ 5/5 รอธุรกรรมซื้อ: "+tx.hash);
  const receipt=await tx.wait();
  if(receipt.status!==1)throw Error("ธุรกรรมซื้อไม่สำเร็จ");
  say("ซื้อสำเร็จ TX: "+tx.hash);
  await refresh();
 }catch(e){
  const msg=e?.shortMessage||e?.reason||e?.info?.error?.message||e?.message||String(e);
  say("ซื้อไม่สำเร็จ: "+msg);
 }finally{
  busy=false;button.textContent="Approve & Buy";
  await quote().catch(e=>say("Refresh error: "+(e.shortMessage||e.message)));
 }
}
function countdown(end){let n=Math.max(0,Number(end)-Math.floor(Date.now()/1000));return n?Math.floor(n/86400)+"d "+Math.floor(n%86400/3600)+"h "+Math.floor(n%3600/60)+"m "+n%60+"s":"Ready to claim"}async function stakes(){const ids=await c.getMemberStakeIds(account),rows=await Promise.all(ids.map(id=>c.stakes(id))),box=$("stakes");box.innerHTML="";if(!ids.length){box.textContent="No stakes yet";return}rows.forEach((st,i)=>{const d=document.createElement("div");d.className="stake";const p=document.createElement("p");p.textContent="Stake #"+ids[i]+" | Principal "+fmt(st.principal)+" SNC | Reward "+fmt(st.reward)+" SNC";d.append(p);const clock=document.createElement("span");clock.dataset.end=String(st.unlockAt);d.append(clock);if(st.claimed)d.append(" • Claimed ✓");else{const b=document.createElement("button");b.textContent="Claim SNC";b.dataset.end=String(st.unlockAt);b.onclick=async()=>{try{b.disabled=true;const tx=await c.claim(ids[i]);say("Waiting for claim: "+tx.hash);await tx.wait();say("Claim successful: "+tx.hash);await refresh()}catch(e){fail(e);b.disabled=false}};d.append(b)}box.append(d)});const tick=()=>{document.querySelectorAll("span[data-end]").forEach(x=>x.textContent=countdown(x.dataset.end));document.querySelectorAll("button[data-end]").forEach(x=>x.disabled=Number(x.dataset.end)>Date.now()/1000)};tick();clearInterval(timer);timer=setInterval(tick,1000)}$("connect").onclick=connect;$("pkg").onchange=()=>{pendingBuy=null;quote()};$("sponsor").oninput=()=>{pendingBuy=null;$("buy").textContent="Approve & Buy"};$("refresh").onclick=async()=>{if(!connected){say("Connect wallet first");return}say("Refreshing blockchain data...");await refresh();say("Updated from connected wallet")};$("buy").onclick=buy;$("copy").onclick=()=>navigator.clipboard.writeText($("link").value).then(()=>say("Link copied")).catch(fail);})();
