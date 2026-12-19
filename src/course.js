// A fixed build sets this to the canonical list URL. Releases detect the active course.
const FIXED_LIST = "";
function courseFrom(href) {
  let url;
  try { url = new URL(href); } catch { return null; }
  if (url.protocol !== "https:" || url.port || url.username || url.password ||
      !/^(?:[a-z0-9-]+\.)*yuketang\.cn$/i.test(url.hostname)) return null;
  const path = url.pathname.match(/^\/pro\/lms\/([A-Za-z0-9_-]+)\/(\d+)\/(?:unfinished|video\/\d+)\/?$/);
  if (!path) return null;
  const COURSE = url.origin + "/pro/lms/" + path[1] + "/" + path[2] + "/";
  const LIST = COURSE + "unfinished";
  if (FIXED_LIST && FIXED_LIST !== LIST) return null;
  const GRAPH = url.origin + "/ai-workspace/lms-graph/" + path[2] + "/";
  function pageKey(href) {
    try {
      const u = new URL(href);
      const key = u.origin + u.pathname.replace(/\/+$/, "");
      if (u.username || u.password) return "";
      if (key.startsWith(GRAPH) && /^video\/[0-9]+$/.test(key.slice(GRAPH.length))) return COURSE+key.slice(GRAPH.length);
      if (!key.startsWith(COURSE)) return "";
      const path = key.slice(COURSE.length);
      return path === "unfinished" || /^video\/[0-9]+$/.test(path) ? key : "";
    } catch { return ""; }
  }
  function videoKey(href) {
    const key = pageKey(href);
    return key === LIST ? "" : key;
  }
  function uniqueVideos(entries) {
    const seen = new Set();
    return entries.filter(item => {
      const key = videoKey(item.url);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).map(({title,url})=>({title:String(title || "课程视频").slice(0,160),url}));
  }
  return {COURSE, LIST, GRAPH, host:url.hostname, origin:url.origin, pageKey, videoKey, uniqueVideos};
}
