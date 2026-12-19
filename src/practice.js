// Read displayed practice items and navigate the selected chapter.
function inspectPractice(root, target) {
  if(!location.href.startsWith(root)) return {error:"请切回本课学习空间。"};
  const clean=s=>(s||"").trim().replace(/[ \t]+/g," ").replace(/\n{3,}/g,"\n\n");
  const list=[...document.querySelectorAll(".leaf-item")].filter(el=>el.querySelector(".leaf-item-tag")?.textContent.trim()==="自测");
  const names=list.map(el=>clean(el.querySelector(".leaf-item-title")?.textContent));
  const selfTest=/^self-test\/\d+\/?$/.test(location.pathname.slice(new URL(root).pathname.length));
  const heading=selfTest?document.body.innerText.match(/([^\n]+)\n\s*自测\s*\n\s*\d+\s*\/\s*\d+\s*题/):null;
  const current=names.findIndex((n,i)=>n===clean(heading?.[1]) || (selfTest&&list[i].matches(".active,.is-active,[aria-current=true]")));
  if (target) {
    const el=list[target.i];
    if(!el || names[target.i]!==target.name || el.closest('[disabled],[aria-disabled="true"],.locked,.is-locked')) return {error:"目录有变化或未解锁，请重新读取。"};
    el.scrollIntoView({block:"center"});
    el.click();
    return {ok:true};
  }
  const text=el=>clean(el.innerText);
  const show=el=>el.getClientRects().length && getComputedStyle(el).visibility!=="hidden";
  const selected=clean(window.getSelection()?.toString());
  const qs=[],seen=new Set();
  const add=(value,source)=>{
    let q=clean(value);
    if(q.length<4||q.length>3500||seen.has(q.replace(/\s/g,"")))return;
    seen.add(q.replace(/\s/g,""));
    qs.push({q,source});
  };
  if(selected && selected.length<3501) add(selected,"页面选区");
  if(selfTest){
    const node=[...document.querySelectorAll(".training-partner__exercise-main")].find(show);
    const problem=node?.querySelector(".problem-common__main");
    if(problem&&show(problem)){
      const kind=text(node).match(/(?:单选题|多选题|判断题|填空题|简答题)/)?.[0]||"";
      const body=text(problem.querySelector(".problem-common__body")||problem);
      const options=[...problem.querySelectorAll(".problem-common__options > li")].filter(show).map(el=>text(el).replace(/^([A-H])\s+/,"$1. "));
      add([kind,body,...options].join("\n"),"章节自测");
    }
    return {names,qs,current};
  }
  const marker=/【?(单选题|多选题|判断题|填空题|简答题|单项选择题|多项选择题|单选|多选|判断)】?/;
  const selectors=".question-item,.problem-item,.exercise-item,.question-container,.question-box,.problem-box,.question-wrapper,.self-test-question,.question-card,.exam-question,.problem-container,.card-question,.chat-card-question,[data-question-id]";
  const all=[...document.querySelectorAll(selectors)].filter(show);
  const extract=el=>{
    const value=text(el).replace(/^(?:AI陪练\s*)?(?:基于所学知识点[^\n]*\n)?/,"").split(/\n(?:确认提交|下一题|上一题|提交答案|查看解析|参考答案|正确答案|答案解析|我的答案|提交|确认作答|重新作答)/)[0].trim();
    if(!marker.test(value)&&!/(?:^|\n)A[.、．\s][\s\S]*\nB[.、．\s]/.test(value))return;
    if((value.match(/【(?:单选题|多选题|判断题)】/g)||[]).length>1)return;
    add(value,el.closest(".chat-card-question,.card-question")?"AI 陪练":"自测题卡");
  };
  for(const el of all) if(!all.some(other=>other!==el&&el.contains(other))) extract(el);
  for(const el of document.querySelectorAll("span,b,strong,p,div")) {
    if(el.children.length || el.textContent.length>18 || !marker.test(el.textContent) || !show(el))continue;
    let parent=el.parentElement;
    for(let j=0;parent && j<7;j++,parent=parent.parentElement) {
      const t=text(parent);
      if(t.length>3500)break;
      if(/(?:^|\n)A[.、．\s][\s\S]*\nB[.、．\s]|正确\s+错误|对\s+错/.test(t)|| parent.querySelectorAll('input[type=radio],input[type=checkbox],[role=radio],.option-item').length>=2){extract(parent);break;}
    }
  }
  return {names,qs:qs.slice(-80),current};
}
