(async()=>{
  if (!/^\/(?:pro\/lms\/__COURSE_CODE__|ai-workspace\/lms-graph)\/__CLASSROOM_ID__\/video\/\d+\/?$/.test(location.pathname)) return;
  const queue=(await chrome.runtime.sendMessage({type:"ready"}).catch(()=>null))?.data;
  if (!queue) return;
  if (globalThis.yktQueueToken===queue.token) return;
  globalThis.yktQueueToken=queue.token;
  const startPath=location.pathname;
  const send=(type,extra={})=>chrome.runtime.sendMessage({type,token:queue.token,...extra}).then(r=>r?.data).catch(()=>null);
  const bar=document.createElement("aside");
  const root=bar.attachShadow({mode:"open"});
  root.innerHTML='<style>:host{all:initial;position:fixed;right:18px;bottom:15px;z-index:9999}section{display:flex;gap:12px;align-items:center;border-radius:14px;background:#113b3c;color:#fff;padding:10px 14px;box-shadow:0 4px 24px #02182333;font:13px/1.5 "Microsoft YaHei",sans-serif}b{color:#91efcf;font-size:14px}span{max-width:48vw}button{border:0;background:#ffffff1c;color:white;font:inherit;padding:4px 10px;border-radius:7px;cursor:pointer}button:hover{background:#ffffff38}</style><section><b></b><span role="status"></span><button hidden id="play">继续</button><button id="off">结束连播</button></section>';
  document.body.append(bar);
  const $=s=>root.querySelector(s);
  $("b").textContent=(queue.index+1)+" / "+queue.total;
  let live=true, video, timer, last="", began=false, finishedAt=0, blocked=false, sent=false;
  const since=Date.now();
  function show(state,waiting=false,action=false) {
    $("#play").hidden=!action;
    if (last===state) return;
    last=state;
    $("span").textContent=state;
    if (live) send("report",{state,waiting,playing:state==="正在播放" || state.includes("秒后")});
  }
  function shutdown(text="") {
    live=false;
    clearInterval(timer);
    if (!text) {bar.remove();return;}
    show(text);
    $("#off").textContent="关闭";
  }
  $("#off").onclick=()=>{
    if (live) send("stop");
    shutdown();
  };
  chrome.runtime.onMessage.addListener(m=>{if(m.type==="off") shutdown();});
  const visible=el=>el.getClientRects().length && getComputedStyle(el).visibility!=="hidden" &&
    getComputedStyle(el).display!=="none" && el.offsetWidth>0 && el.offsetHeight>0;
  function dialog() {
    return [...document.querySelectorAll('dialog[open],[aria-modal="true"],[role="dialog"],.el-message-box__wrapper,.el-dialog__wrapper,.ant-modal-wrap,.v-modal,.xt_video_question,[class*="captcha" i] iframe,iframe[src*="captcha" i],.video-main [class*="quiz" i],.video-main [class*="question-panel" i]')].some(el=>visible(el) && el.offsetHeight>42);
  }
  function waitForUser() {
    blocked=true;
    show("请先处理页面提示，完成后点继续",true,true);
  }
  async function tryPlay(v) {
    if (!live || blocked || dialog() || v.ended || !v.paused) return;
    try {await v.play();}
    catch {
      if (live && v===video && !blocked && v.paused)
        show("请手动点击播放器开始",true,true);
    }
  }
  $("#play").onclick=()=>{
    if (!live || dialog()) {if(live) waitForUser();return;}
    blocked=false;
    if (finishedAt) finishedAt=Date.now();
    else if (video && !video.ended) tryPlay(video);
    tick();
  };
  function bind(v) {
    video=v;
    began=!v.paused && !v.ended;
    finishedAt=0;
    v.muted=true;
    v.addEventListener("volumechange",()=>{if (live && video===v && !v.muted) v.muted=true;});
    v.addEventListener("pause",()=>{if (live && v===video && !v.ended) tick();});
    v.addEventListener("playing",()=>{
      if (!live || v!==video) return;
      began=true;
      finishedAt=0;
      tick();
    });
    v.addEventListener("ended",event=>{
      if (!live || !event.isTrusted || v!==video || !began || !v.ended ||
          !Number.isFinite(v.duration) || v.duration<=0 || v.currentTime<v.duration-0.5) return;
      finishedAt=Date.now();
      tick();
    });
    if (v.paused && !v.ended && !blocked) tryPlay(v);
  }
  function findVideo() {
    const primary=document.querySelector(".video-main,.video-container");
    const videos=[...(primary||document).querySelectorAll("video")].filter(v=>visible(v) && v.offsetWidth>=160 && v.offsetHeight>=90 && (v.currentSrc || v.src || v.srcObject || v.querySelector("source[src]")));
    return videos.sort((a,b)=>b.offsetWidth*b.offsetHeight-a.offsetWidth*a.offsetHeight)[0];
  }
  function tick() {
    if (!live || sent) return;
    if (location.pathname!==startPath || !chrome.runtime?.id) {shutdown();return;}
    if (dialog()) {waitForUser();return;}
    if (blocked) {show("处理完提示后，点继续",true,true);return;}
    if (finishedAt && video?.ended && !video.error) {
      const seconds=Math.ceil((finishedAt+5000-Date.now())/1000);
      if (seconds>0) {
        show(seconds+" 秒后"+(queue.next?"播放下一条":"结束连播"));
        return;
      }
      sent=true;
      send("ended").then(result=>{
        if (result==="done") shutdown("队列已播完，请回「未完成」核对记录");
        else if (!result && live) shutdown("已停止，请回到列表核对记录");
      });
      return;
    }
    if (!video?.isConnected || !visible(video)) {
      const v=findVideo();
      if (v) bind(v);
      else {
        if (Date.now()-since>45000) show("未找到播放器，请检查页面",true);
        else show("等待播放器加载");
        return;
      }
    }
    if (video.error) show("视频加载失败，请检查后刷新",true);
    else if (video.ended) show("请手动播放当前视频",true);
    else if (video.paused) show("已暂停，点继续或使用播放器",true,true);
    else if (video.readyState<3) show("正在缓冲");
    else show("正在播放");
  }
  timer=setInterval(tick,750);
  tick();
  window.addEventListener("pagehide",()=>shutdown(),{once:true});
})();
