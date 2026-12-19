importScripts("course.js");
const db = chrome.storage.session;
const key = id => "queue-" + id;
async function read(id) { return (await db.get(key(id)))[key(id)]; }
async function badge(tabId,text) {
  await chrome.action.setBadgeBackgroundColor({tabId,color:text==="!"?"#B74818":"#09695F"});
  await chrome.action.setBadgeText({tabId,text});
}
async function syncPower() {
  const all=await db.get(null);
  const active=Object.entries(all).some(([k,q])=>k.startsWith("queue-") && q.awake);
  if (active) chrome.power.requestKeepAwake("system");
  else chrome.power.releaseKeepAwake();
}
async function protect(id) {
  const tab=await chrome.tabs.update(id,{muted:true,autoDiscardable:false});
  return tab.mutedInfo?.muted && !tab.autoDiscardable;
}
async function clear(id,closed=false) {
  const q=await read(id);
  if(!q) return;
  await db.remove(key(id));
  await syncPower();
  if (closed) return;
  const tab=await chrome.tabs.get(id).catch(()=>null);
  if (tab && q.origin) {
    const restore={autoDiscardable:q.origin.autoDiscardable};
    if(tab.mutedInfo?.extensionId===chrome.runtime.id) restore.muted=q.origin.muted;
    await chrome.tabs.update(id,restore).catch(()=>{});
  }
  await badge(id,"").catch(()=>{});
}
function summary(q) {
  if (!q) return null;
  return {index:q.index, total:q.items.length, title:q.items[q.index].title, token:q.token,
    next:q.items[q.index+1]?.title || "", muted:true, state:q.state, awake:!!q.awake};
}
async function go(id,q) {
  q.token = crypto.randomUUID();
  q.state = "正在打开视频";
  q.awake=false;
  await db.set({[key(id)]:q});
  try {
    await protect(id);
    await syncPower();
    await badge(id,String(q.index+1));
    await chrome.tabs.update(id,{url:q.items[q.index].url});
  } catch(err) { await clear(id); throw err; }
}
async function handle(m,sender,id) {
  const tab = await chrome.tabs.get(id);
  const q = await read(id);
  // Keep each queue bound to its original classroom.
  const course = courseFrom(q?.list || (!sender.tab && m.list));
  if (!course) return null;
  const {pageKey,videoKey,uniqueVideos,LIST} = course;
  const here = pageKey(tab.url);
  if (!sender.tab && m.type === "start") {
    if (q || !here || here!==m.from) throw Error("页面已变动，请重新打开插件。");
    const items = uniqueVideos(m.items);
    if (!items.length) throw Error("没有可播放的视频。");
    await go(id,{list:LIST,items,index:0,muted:true,origin:{muted:tab.mutedInfo.muted,autoDiscardable:tab.autoDiscardable}});
    return true;
  }
  if (!q) return null;
  if (m.type==="stop" && m.token===q.token) {
    await clear(id);
    if (!sender.tab) await chrome.tabs.sendMessage(id,{type:"off"}).catch(()=>{});
    return true;
  }
  if (!here || here!==videoKey(q.items[q.index].url)) return null;
  if (!sender.tab) return m.type==="status" ? {...summary(q),protectedTab:await protect(id)} : null;
  if (sender.frameId!==0 || videoKey(sender.url)!==here) return null;
  if (m.type==="ready") {
    await protect(id);
    return summary(q);
  }
  if (q.token!==m.token) return null;
  if (m.type==="report") {
    q.state=m.state;
    q.awake=!!m.playing && !m.waiting;
    await db.set({[key(id)]:q});
    await syncPower();
    await badge(id,m.waiting ? "!" : String(q.index+1));
    return true;
  }
  if (m.type==="ended") {
    if (q.index+1===q.items.length) {
      await clear(id);
      return "done";
    }
    q.index++;
    await go(id,q);
    return "next";
  }
}
// Serialize navigation and messages so a second event cannot skip an item.
let tail=Promise.resolve();
function run(fn) {
  const result=tail.then(fn);
  tail=result.catch(()=>{});
  return result;
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  const popup=sender.url===chrome.runtime.getURL("popup.html");
  const id=popup ? m.id : sender.tab?.id;
  if (!Number.isInteger(id)) return false;
  run(()=>handle(m,popup ? {} : sender,id)).then(data=>reply({data}),err=>reply({error:err.message}));
  return true;
});
chrome.tabs.onRemoved.addListener(id=>run(()=>clear(id,true)));
chrome.tabs.onUpdated.addListener((id,change)=>{
  if (!change.url && change.status!=="complete" && change.mutedInfo?.muted!==false && change.autoDiscardable!==true) return;
  run(async()=>{
    const q=await read(id);
    if (!q) return;
    const tab=await chrome.tabs.get(id);
    const course=courseFrom(q.list);
    const current=course?.videoKey(tab.url);
    if (!current || current!==course.videoKey(q.items[q.index].url)) {
      await clear(id);
      await chrome.tabs.sendMessage(id,{type:"off"}).catch(()=>{});
      return;
    }
    if (!tab.mutedInfo?.muted || tab.autoDiscardable) await protect(id);
    if (change.status==="complete") {
      // player.js requests its token through this same message queue.
      chrome.scripting.executeScript({target:{tabId:id}, files:["player.js"]})
        .catch(()=>run(async()=>{if ((await read(id))?.token===q.token) await clear(id);}));
    }
  });
});
