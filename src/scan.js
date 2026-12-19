// Runs once upon opening the popup. Use only links belonging to rendered rows.
function scanList(course,graph) {
  const rows=[...document.querySelectorAll(".unfinished-study__item")];
  const result={rows:rows.length,items:[],unreadable:0,skipped:0};
  if (!rows.length) return result;
  // This page renders list items instead of anchors. Its Vue view binds
  // each row to a link_url. Read that same displayed list without firing clicks.
  let view;
  for (let el=rows[0].parentElement;el;el=el.parentElement) {
    const vm=el.__vue__;
    const data=vm?._setupProxy?.pagedList ?? vm?._setupState?.pagedList ?? vm?.pagedList;
    const list=Array.isArray(data) ? data : data?.value;
    if (Array.isArray(list) && list.length===rows.length) {view=list;break;}
  }
  const clean=str=>String(str??"").replace(/\s+/g," ").trim();
  rows.forEach((row,i)=>{
    if (!row.getClientRects().length) return;
    const type=clean(row.querySelector(".unfinished-study__type-text")?.textContent);
    if (!/^(?:视频|视频课|视频学习|微视频|video)$/i.test(type)) return;
    const titleEl=row.querySelector(".unfinished-study__item-title");
    const title=clean(titleEl?.textContent);
    const data=view?.[i];
    const matches=data && clean(data.name||data.title)===title &&
      String(data.id||data.leaf_id||data.leafId||data.activity_id||data.name)===titleEl?.getAttribute("data-title-key");
    if (row.matches(".unfinished-study__item--locked,[aria-disabled=true]") ||
        row.querySelector(".unfinished-study__item-status--done,.unfinished-study__item-status--success") ||
        /^(?:100%|已完成|已锁定|未解锁|已过期)$/.test(clean(row.querySelector(".unfinished-study__item-status")?.textContent)) ||
        (matches && (data.locked || data.is_locked))) {
      result.skipped++;
      return;
    }
    const link=row.querySelector("a[href]")?.href || (matches && data.link_url);
    if (link) {
      try {
        const u=new URL(link,location.href);
        const base=u.origin+u.pathname;
        const route=[course,graph].find(prefix=>base.startsWith(prefix));
        if (route && /^video\/\d+\/?$/.test(base.slice(route.length)) && !u.username && !u.password) {
          result.items.push({url:u.href,title});
          return;
        }
      } catch {}
    }
    result.unreadable++;
  });
  return result;
}
