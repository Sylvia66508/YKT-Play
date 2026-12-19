const COURSE = "https://__YKT_HOST__/pro/lms/__COURSE_CODE__/__CLASSROOM_ID__/";
const LIST = COURSE + "unfinished";
const GRAPH = "https://__YKT_HOST__/ai-workspace/lms-graph/__CLASSROOM_ID__/";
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
