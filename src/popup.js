const $=id=>document.getElementById(id);
let tab,from,items=[];
const display=(title,hint)=>{
  $("title").textContent=title;
  $("hint").textContent=hint;
};
async function message(type,extra={}) {
  const response=await chrome.runtime.sendMessage({type,id:tab.id,...extra});
  if (response.error) throw Error(response.error);
  return response.data;
}
function preview(videos,hint) {
  items=uniqueVideos(videos);
  $("list").replaceChildren(...items.map(({title})=>{
    const li=document.createElement("li");
    li.title=li.textContent=title;
    return li;
  }));
  for (const id of ["list","setting","start"]) $(id).hidden=!items.length;
  if (items.length) {
    display(items.length+" 条视频",hint);
    $("open").hidden=true;
    $("start").textContent="开始连播";
  } else {
    display("暂未找到可播放的视频",hint);
  }
}
$("open").onclick=async()=>{await chrome.tabs.create({url:LIST});window.close();};
$("start").onclick=async()=>{
  $("start").disabled=true;
  try {
    await message("start",{items,from});
    window.close();
  } catch(err) {
    display("无法开始",err.message);
    $("start").disabled=false;
  }
};
async function init(){
  [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  from=pageKey(tab?.url);
  if(tab?.url?.startsWith(GRAPH)){
    $("practice").hidden=false;
    const [{result:practice}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:inspectPractice,args:[GRAPH]});
    $("practiceStatus").textContent=practice.names.length+" 个自测入口 · 识别到 "+practice.qs.length+" 道题"+(practice.current>=0?" · 第 "+(practice.current+1)+" 组":"");
    $("study").onclick=async()=>{
      await chrome.windows.create({url:chrome.runtime.getURL("study.html?tab="+tab.id),type:"popup",width:485,height:820,focused:true});
      window.close();
    };
    if(tab.url.startsWith(GRAPH+"self-test/")){
      display("章节练习","打开上方助手，选择自测范围，配置自己的 DeepSeek 密钥后即可启动。");
      return;
    }
  }
  if (!from) {
    display("从未完成列表开始","打开这门课，登录后等列表加载完，再点一次插件。");
    $("open").hidden=false;
    return;
  }
  const q=await message("status");
  if (q) {
    $("setting").hidden=false;
    $("setting").textContent=(q.protectedTab?"已静音 · 已防回收":"请检查标签状态")+(q.awake?" · 已请求防休眠":" · 等待播放");
    display("第 "+(q.index+1)+" / "+q.total+" 条 · "+q.state,q.title+(q.next?"\n下一条　"+q.next:"\n这是最后一条"));
    $("stop").hidden=false;
    $("stop").onclick=async()=>{await message("stop",{token:q.token});window.close();};
    return;
  }
  const tabs=(await chrome.tabs.query({currentWindow:true,url:["https://__YKT_HOST__/pro/lms/*","https://__YKT_HOST__/ai-workspace/lms-graph/*"]}))
    .filter(t=>videoKey(t.url)).sort((a,b)=>a.index-b.index);
  if (tabs.length) {
    $("tabs").hidden=false;
    $("tabs").textContent="使用已打开的视频标签页（"+tabs.length+"）";
    $("tabs").onclick=()=>{
      preview(tabs,"按标签从左到右，在当前页连播。请先暂停其他标签中的视频。");
      $("tabs").hidden=true;
    };
  }
  if (from!==LIST) {
    display("从未完成列表建立队列","也可以把本课视频逐个打开，再按标签页顺序播放。");
    $("open").hidden=false;
    return;
  }
  const [{result}]=await chrome.scripting.executeScript({
    target:{tabId:tab.id},world:"MAIN",func:scanList,args:[COURSE,GRAPH]
  });
  if (!result) throw Error("页面还没准备好，请刷新后重试。");
  let hint=result.items.length?"按当前列表顺序，在这个标签页播放。":"请检查筛选条件，等列表加载后重新打开插件。";
  if (result.skipped) hint+=" 已排除 "+result.skipped+" 条锁定或已完成的视频。";
  if (result.unreadable) hint+=" 有 "+result.unreadable+" 条链接无法确认，未加入。";
  if (!result.items.length) hint+=" 也可以先打开本课的视频页，再点插件选用标签页。";
  preview(result.items,hint);
}
init().catch(err=>{
  display("请刷新课程页后再试",err.message);
  $("open").hidden=false;
});
