'use strict';

const main = document.querySelector('main');
const compact = matchMedia('(max-width:520px)');
const PAGE = 30;
const entities = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => entities[ch]);
const list = value => Array.isArray(value) ? value : [];
const time = seconds => {
  const s = Math.floor(Math.max(0, Number(seconds) || 0));
  const pad = n => String(n).padStart(2,'0');
  return s >= 3600 ? Math.floor(s / 3600) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60) : Math.floor(s / 60) + ':' + pad(s % 60);
};
const plural = (n, unit) => n + ' ' + unit + (n === 1 ? '' : 's');
const searchIcon = '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.75" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg>';
const conceptHash = id => '#concept/' + encodeURIComponent(id);
const chaptersHash = id => '#chapters/' + encodeURIComponent(id);
const videoHash = (id, start) => '#video/' + encodeURIComponent(id) + (start == null ? '' : '?t=' + Math.max(0, Number(start) || 0));
let concepts = [], videos = [], edges = [], conceptById, videoById, momentById;
let graphSelection, routed = false;
const transcriptLoads = new Map();
async function loadTranscript(video) {
  if (Array.isArray(video.segments)) return video.segments;
  if (!transcriptLoads.has(video.id)) {
    const load = fetch('./' + video.transcript).then(async response => {
      if (!response.ok) throw new Error('Transcript request failed');
      const segments = await response.json();
      if (!Array.isArray(segments)) throw new Error('Invalid transcript');
      video.segments = segments;
      return segments;
    }).catch(error => { transcriptLoads.delete(video.id); throw error; });
    transcriptLoads.set(video.id, load);
  }
  return transcriptLoads.get(video.id);
}

function safeURL(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url : null;
  } catch { return null; }
}
function youtubeURL(video, start) {
  const url = safeURL(video.url);
  if (!url || !/^(?:[a-z0-9-]+\.)*(?:youtube\.com|youtu\.be)$/i.test(url.hostname)) return '';
  if (start != null) {
    url.searchParams.delete('start');
    url.searchParams.set('t', String(Math.max(0, Math.floor(Number(start) || 0))) + 's');
    url.hash = '';
  }
  return esc(url.href);
}
function clockLink(video, start) {
  if (!Number.isFinite(Number(start)) || start == null) return '';
  const url = youtubeURL(video, start);
  const stamp = time(start);
  return url ? '<a class="time" href="' + url + '" target="_blank" rel="noopener" aria-label="Watch at ' + stamp + ' on YouTube"><span aria-hidden="true">▸</span> ' + stamp + '</a>' : '<span class="time">' + stamp + '</span>';
}
function relatedConcepts(id) {
  const ids = new Set();
  for (const edge of edges) {
    if (String(edge.source) === id) ids.add(String(edge.target));
    if (String(edge.target) === id) ids.add(String(edge.source));
  }
  ids.delete(id);
  return Array.from(ids, key => conceptById.get(key)).filter(Boolean);
}
const titleOf = item => String(item?.title || 'Untitled');
const chip = c => '<a class="chip" href="' + conceptHash(c.id) + '">' + esc(titleOf(c)) + '</a>';
function graphLabels(title, width, lines) {
  const words = title.trim().split(/\s+/), result = [];
  let line = '', overflow = false;
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (line && (line + ' ' + word).length > width) {
      result.push(line); line = '';
      if (result.length === lines) { overflow = true; break; }
    }
    line = line ? line + ' ' + word : word;
    if (line.length > width) line = line.slice(0, width - 1) + '…';
  }
  if (line && result.length < lines) result.push(line);
  if (overflow) result[result.length - 1] = result.at(-1).replace(/…$/, '').slice(0,width - 1) + '…';
  return result;
}
function renderGraph(c) {
  const mobile = compact.matches;
  const w = mobile ? 350 : 640, h = mobile ? 294 : 348;
  const cx = w / 2, cy = h * .45;
  const neighbors = relatedConcepts(String(c.id));
  const moments = list(c.moments).filter(m => videoById.has(String(m.videoId)));
  const uniqueVideos = [...new Set(moments.map(m => String(m.videoId)))].map(k => videoById.get(k));
  const nodes = neighbors.slice(0, 4).map(item => ({item, type:'concept'}));
  nodes.push(...uniqueVideos.slice(0, 6 - nodes.length).map(item => ({item,type:'video'})));
  const coords = [
    [[.5,.14]], [[.21,.48],[.79,.48]], [[.24,.22],[.76,.22],[.5,.79]],
    [[.23,.19],[.77,.19],[.77,.72],[.23,.72]],
    [[.21,.17],[.79,.17],[.83,.61],[.5,.8],[.17,.61]],
    [[.22,.12],[.78,.12],[.85,.45],[.77,.76],[.23,.76],[.15,.45]]
  ];
  const pts = coords[nodes.length - 1] || [];
  const linkNode = (item, type, x, y) => {
    const center = type === 'current';
    const label = graphLabels(titleOf(item), mobile ? (center ? 15 : 13) : (center ? 24 : 23),2);
    const href = type === 'video' ? videoHash(item.id) : conceptHash(item.id);
    const marker = center ? '<circle r="19" fill="none" stroke="#d7ed88" opacity=".25"/><circle r="12" fill="none" stroke="#d7ed88" opacity=".65"/><circle r="6.5" fill="#d7ed88"/>' : type === 'video' ? '<rect class="video-marker" x="-5" y="-5" width="10" height="10" rx="1" transform="rotate(45)"/>' : '<circle class="node-marker" r="6"/>';
    return '<a class="node ' + (center ? 'current' : '') + '" href="' + href + '" aria-label="' + esc((type === 'video' ? 'Video, ' : 'Concept, ') + titleOf(item)) + '" transform="translate(' + x + ' ' + y + ')"><title>' + esc(titleOf(item)) + '</title><rect class="hit" x="-' + (mobile ? 43 : 63) + '" y="-15" width="' + (mobile ? '86' : '126') + '" height="65"/>' + marker + '<text text-anchor="middle" y="' + (center ? 33 : 22) + '" ' + (mobile ? 'style="font-size:11px"' : '') + '>' + label.map((s,i) => '<tspan x="0" dy="' + (i ? (mobile ? 13 : 16) : 0) + '">' + esc(s) + '</tspan>').join('') + '</text></a>';
  };
  return '<svg viewBox="0 0 ' + w + ' ' + h + '" aria-label="Connections for ' + esc(titleOf(c)) + '" role="group"><g aria-hidden="true">' + [.19,.33,.48].map(r => '<circle class="guide" cx="' + cx + '" cy="' + cy + '" r="' + w*r + '"/>').join('') + nodes.map((node,i) => '<path class="graph-line ' + node.type + '" d="M' + cx + ' ' + cy + ' L' + w*pts[i][0] + ' ' + h*pts[i][1] + '"/>').join('') + '</g>' + nodes.map((node,i) => linkNode(node.item,node.type,w*pts[i][0],h*pts[i][1])).join('') + linkNode(c,'current',cx,cy) + '</svg>';
}
function momentMarkup(m) {
  const video = videoById.get(String(m.videoId));
  if (!video) return '';
  return '<div class="moment"><div class="moment-head">' + clockLink(video,m.start) + '<a href="' + videoHash(video.id,m.start) + '">' + esc(titleOf(video)) + '</a></div>' + (m.note ? '<p>' + esc(m.note) + '</p>' : '') + '</div>';
}
function connectionList(c,neighbors) {
  return '<ul class="connection-list">' + neighbors.map(item => {
    const edge = edges.find(e => (String(e.source) === String(c.id) && String(e.target) === String(item.id)) || (String(e.target) === String(c.id) && String(e.source) === String(item.id)));
    const evidence = list(edge?.passages).map(key => momentById.get(String(key))).filter(Boolean);
    const sources = evidence.flatMap(m => {
      const v = videoById.get(String(m.videoId));
      if (!v) return [];
      return ['<a href="' + videoHash(v.id,m.start) + '">' + esc(titleOf(v)) + ' · ' + time(m.start) + '</a>'];
    });
    const detail = sources.length ? '<p class="edge-source">Source ' + sources.join(' / ') + '</p>' : '';
    return '<li><a href="' + conceptHash(item.id) + '">' + esc(titleOf(item)) + ' →</a>' + (edge?.reason ? '<p>' + esc(edge.reason) + '</p>' : '') + detail + '</li>';
  }).join('') + '</ul>';
}
function renderConcept(c) {
  graphSelection = c;
  const neighbors = relatedConcepts(String(c.id));
  const resources = list(c.resources).filter(r => safeURL(r.url));
  const moments = list(c.moments).filter(m => videoById.has(String(m.videoId)));
  main.innerHTML = '<div class="intro"><h1>Dr. Jack Kruse Video Atlas</h1><p>Follow an idea from Jack Kruse’s channel into his podcast conversations, then open the exact moment it comes up.</p></div><div class="layout"><div class="map-column"><div class="map-card"><div class="map-top"><h2>Concept map</h2><span>' + plural(concepts.length,'concept') + ' · ' + plural(videos.length,'video') + '</span></div><div class="graph-wrap" id="graph">' + renderGraph(c) + '</div><div class="map-key"><span><i class="symbol focus"></i>Selected</span><span><i class="symbol"></i>Related concept</span><span><i class="symbol vid"></i>Video</span></div></div><div class="picker"><label for="concept-picker">Go to concept</label><select id="concept-picker">' + [...concepts].sort((a,b) => titleOf(a).localeCompare(titleOf(b))).map(item => '<option value="' + esc(item.id) + '"' + (item.id === c.id ? ' selected' : '') + '>' + esc(titleOf(item)) + '</option>').join('') + '</select></div></div><article class="article"><p class="eyebrow">' + esc(c.group || 'Concept entry') + '</p><h2>' + esc(titleOf(c)) + '</h2>' + (c.definition ? '<p class="definition">' + esc(c.definition) + '</p>' : '') + '<section><div class="section-title"><h3>Video passages</h3><span class="count">' + moments.length + '</span></div><div id="moments"></div></section>' + (neighbors.length ? '<section><h3>Connected concepts</h3>' + connectionList(c,neighbors) + '</section>' : '') + (resources.length ? '<section><h3>Further reading</h3><ul class="resources">' + resources.map(r => '<li><a href="' + esc(safeURL(r.url).href) + '" target="_blank" rel="noopener">' + esc(r.title || safeURL(r.url).hostname) + ' ↗</a></li>').join('') + '</ul></section>' : '') + '</article></div>';
  renderPaged(document.querySelector('#moments'), moments, momentMarkup, 6, 'Show more passages', 'No linked passages yet.');
  document.querySelector('#concept-picker').addEventListener('change', e => {location.hash = conceptHash(e.target.value);});
}
function renderPaged(target, items, renderItem, pageSize, label, empty) {
  target.innerHTML = '';
  let shown = 0;
  const button = document.createElement('button');
  button.className = 'more'; button.type = 'button'; button.textContent = label;
  const show = () => {
    button.remove();
    const firstNew = target.lastElementChild;
    target.insertAdjacentHTML('beforeend', items.slice(shown,shown+pageSize).map(renderItem).join(''));
    shown += pageSize;
    if (shown < items.length) target.append(button);
    if (firstNew) {
      const nextLink = firstNew.nextElementSibling?.querySelector('a');
      if (nextLink) nextLink.focus({preventScroll:true});
    }
  };
  button.addEventListener('click',show);
  if (items.length) show(); else target.innerHTML = '<p class="empty">' + esc(empty) + '</p>';
}
function searchBox(label,value) {
  return '<label class="search-field">' + searchIcon + '<span class="sr-only">' + esc(label) + '</span><input id="search" type="search" autocomplete="off" placeholder="' + esc(label) + '" value="' + esc(value) + '"></label>';
}
function marked(text,q) {
  const raw = String(text || '');
  if (!q) return esc(raw);
  const idx = raw.toLowerCase().indexOf(q.toLowerCase());
  return idx < 0 ? esc(raw) : esc(raw.slice(0,idx)) + '<mark>' + esc(raw.slice(idx,idx+q.length)) + '</mark>' + esc(raw.slice(idx+q.length));
}
function excerpt(text,q) {
  const raw = String(text || '');
  const idx = raw.toLowerCase().indexOf(q.toLowerCase());
  const start = Math.max(0,idx - 45), end = Math.min(raw.length, Math.max(start + 170, idx + q.length));
  return (start ? '…' : '') + marked(raw.slice(start,end),q) + (end < raw.length ? '…' : '');
}
function metadata(v) {
  const ranking = v.interviewRank && Number.isFinite(v.viewCount)
    ? '#' + v.interviewRank + ' in interview selection · ' + v.viewCount.toLocaleString('en-US') + ' views on ' + v.viewsAsOf : '';
  return [v.speaker,v.channel,Number(v.duration) > 0 ? time(v.duration) : '',ranking].filter(Boolean).map(esc).join(' · ');
}
function bindSearch(initial, onInput) {
  const input = document.querySelector('#search');
  input.addEventListener('input', () => {
    const [path,params] = routeParts();
    if (input.value) params.set('q',input.value); else params.delete('q');
    history.replaceState(null,'','#' + path + (params.size ? '?' + params.toString() : ''));
    onInput(input.value.trim());
  });
  onInput(initial.trim());
}
function renderLibrary(q) {
  main.innerHTML = '<div class="library"><div class="intro"><h1>Video index</h1><p>Search participants, chapters, captions, or study notes. Interviews are ordered by observed views.</p></div>' + searchBox('Search videos, captions and study notes',q) + '<p class="count" id="hits" role="status"></p><div id="results"></div></div>';
  const listRoot = document.querySelector('#results');
  let generation = 0;
  bindSearch(q, async query => {
    const request = ++generation;
    const term = query.toLowerCase(), matches = [];
    let incomplete = false;
    if (term) {
      document.querySelector('#hits').textContent = 'Searching transcripts…';
      const loads = await Promise.allSettled(videos.map(loadTranscript));
      if (!listRoot.isConnected || request !== generation) return;
      incomplete = loads.some(result => result.status === 'rejected');
    }
    for (const v of videos) {
      const passage = term && list(v.segments).find(s => String(s.text || '').toLowerCase().includes(term));
      const chapter = term && list(v.chapters).find(c => c.title.toLowerCase().includes(term));
      if (!term || [titleOf(v),v.channel,v.speaker].join(' ').toLowerCase().includes(term) || passage || chapter) matches.push({v,passage,chapter});
    }
    matches.sort((a,b) => (a.v.interviewRank || 100) - (b.v.interviewRank || 100));
    document.querySelector('#hits').textContent = plural(matches.length,'video') + (incomplete ? ' · Some transcripts could not be searched.' : '');
    renderPaged(document.querySelector('#results'), matches, ({v,passage,chapter}) => {
      const href = passage ? videoHash(v.id,passage.start) + '&amp;q=' + encodeURIComponent(query)
        : chapter ? chaptersHash(v.id) + '?q=' + encodeURIComponent(query) : videoHash(v.id);
      return '<article class="result"><h2><a href="' + href + '">' + marked(titleOf(v),query) + '</a></h2><p class="metadata">' + metadata(v) + '</p>' + (v.description ? '<p class="recording-note">' + esc(v.description) + '</p>' : '') + (passage ? '<p class="snippet">' + clockLink(v,passage.start) + excerpt(passage.text,query) + '</p>' : chapter ? '<p class="snippet">' + clockLink(v,chapter.start) + marked(chapter.title,query) + '</p>' : '') + '</article>';
    },PAGE,'Show more videos','No videos found.');
  });
}
function renderChapters(v, params) {
  const query = params.get('q') || '';
  main.innerHTML = '<div class="video-main"><p class="subnav"><a href="' + videoHash(v.id) + '">← Recording</a></p><h1 class="video-heading">Episode chapters</h1><p class="recording-note">' + esc(v.title) + '</p>' + searchBox('Search chapter titles', query) + '<p class="count" id="hits" role="status"></p><div id="chapter-lines"></div></div>';
  bindSearch(query, term => {
    const chapters = list(v.chapters).filter(c => c.title.toLowerCase().includes(term.toLowerCase()));
    document.querySelector('#hits').textContent = plural(chapters.length,'chapter') + ' · From the YouTube recording';
    renderPaged(document.querySelector('#chapter-lines'), chapters, c => '<div class="line">' + clockLink(v,c.start) + '<p>' + marked(c.title,term) + '</p></div>', PAGE, 'More chapters', 'No matching chapters.');
  });
}
async function renderVideo(v,params) {
  if (!Array.isArray(v.segments)) {
    main.innerHTML = '<p class="placeholder" role="status">Loading transcript…</p>';
    const pending = main.firstElementChild;
    try { await loadTranscript(v); }
    catch {
      if (pending.isConnected) pending.textContent = 'The transcript could not be loaded. Reload to try again.';
      return;
    }
    if (!pending.isConnected) return;
  }
  const q = params.get('q') || '', t = params.has('t') ? Number(params.get('t')) : null;
  const related = concepts.filter(c => list(c.moments).some(m => String(m.videoId) === String(v.id)));
  const url = youtubeURL(v,t), segments = list(v.segments);
  const studyNotes = v.transcriptKind === 'study-notes';
  const sectionTitle = studyNotes ? 'Timestamped study notes' : 'Transcript';
  main.innerHTML = '<div class="video-main"><p class="subnav"><a href="#videos">← Video index</a></p><h1 class="video-heading">' + esc(titleOf(v)) + '</h1><p class="metadata">' + metadata(v) + '</p>' + (v.description ? '<p class="recording-note">' + esc(v.description) + '</p>' : '') + (url ? '<a class="source-link" href="' + url + '" target="_blank" rel="noopener">Watch on YouTube ↗</a>' : '') + (v.chapters?.length ? '<a class="source-link chapter-nav" href="' + chaptersHash(v.id) + '">Browse ' + v.chapters.length + ' chapters →</a>' : '') + (related.length ? '<section class="related"><h2>Concepts in this video</h2><div class="links">' + related.map(chip).join('') + '</div></section>' : '') + '<section class="transcript"><h2>' + sectionTitle + '</h2>' + (studyNotes ? '<p class="recording-note">Each note summarizes the conversation at the linked time. Open the recording to hear the original wording.</p>' : '') + (segments.length ? searchBox(studyNotes ? 'Search these notes' : 'Search this transcript',q) : '') + '<p class="count" id="hits" role="status"></p><div id="lines"></div></section></div>';
  if (!segments.length) { document.querySelector('#lines').innerHTML = '<p class="empty">A transcript is unavailable for this video.</p>'; return; }
  const focused = t == null || !Number.isFinite(t) ? null : segments.find(s => Number(s.start) === t) || segments.find(s => Number(s.start) <= t && Number(s.end) > t);
  bindSearch(q, query => {
    const term = query.toLowerCase();
    const matches = segments.filter(s => !term || String(s.text || '').toLowerCase().includes(term));
    document.querySelector('#hits').textContent = plural(matches.length,'passage') + (v.method ? ' · ' + String(v.method) : '');
    const idx = matches.indexOf(focused);
    const target = document.querySelector('#lines');
    const from = Math.max(0, idx - 4);
    document.querySelector('#earlier-lines')?.remove();
    if (from > 0) {
      const earlier = document.createElement('a');
      earlier.className = 'source-link';
      earlier.id = 'earlier-lines';
      earlier.href = videoHash(v.id);
      earlier.textContent = 'Read from the beginning';
      document.querySelector('#hits').after(earlier);
    }
    renderPaged(target,matches.slice(from),s => '<div class="line' + (s === focused ? ' selected' : '') + '">' + clockLink(v,s.start) + '<p>' + marked(s.text,query) + '</p></div>',PAGE,'Show more passages','No passages match your search.');
  });
  if (focused) requestAnimationFrame(() => document.querySelector('.line.selected')?.scrollIntoView({block:'center'}));
}
function routeParts() {
  const raw = location.hash.slice(1), index = raw.indexOf('?');
  return index < 0 ? [raw,new URLSearchParams()] : [raw.slice(0,index),new URLSearchParams(raw.slice(index+1))];
}
function render() {
  const [path,params] = routeParts(), [kind,rawId] = path.split('/');
  let id;
  try { id = decodeURIComponent(rawId || ''); } catch { id = ''; }
  graphSelection = null;
  const isVideo = kind === 'videos' || kind === 'video' || kind === 'chapters';
  const mapNav = document.querySelector('#mapNav'),videoNav = document.querySelector('#videoNav');
  (isVideo ? videoNav : mapNav).setAttribute('aria-current','page');
  (isVideo ? mapNav : videoNav).removeAttribute('aria-current');
  const c = kind === 'concept' ? conceptById.get(id) : (conceptById.get('learning-routes') || concepts[0]), v = videoById.get(id);
  if (kind === 'videos') renderLibrary(params.get('q') || '');
  else if (kind === 'chapters' && v) renderChapters(v,params);
  else if (kind === 'video' && v) renderVideo(v,params);
  else if ((!kind || kind === 'map' || kind === 'concept') && c) renderConcept(c);
  else if (!concepts.length && (!kind || kind === 'map')) main.innerHTML = '<div class="intro"><h1>Dr. Jack Kruse Video Atlas</h1><p>No concept entries have been published yet.</p></div><a href="#videos">Browse the videos →</a>';
  else main.innerHTML = '<div class="intro"><h1>Entry unavailable</h1><p>This entry could not be found in the atlas.</p></div><a href="#map">Return to the concept map →</a>';
  document.title = (kind === 'video' && v ? titleOf(v) + ' · ' : kind === 'concept' && c ? titleOf(c) + ' · ' : kind === 'videos' ? 'Video index · ' : '') + 'Dr. Jack Kruse Video Atlas';
  if (routed) main.focus({preventScroll:true});
  routed = true; window.scrollTo(0,0);
}
async function start() {
  try {
    const embedded = document.getElementById('atlas-data');
    let data;
    if (embedded) data = JSON.parse(embedded.textContent);
    else {
      const response = await fetch('./data.json');
      if (!response.ok) throw Error('Missing atlas');
      data = await response.json();
    }
    videos = list(data.videos); concepts = list(data.concepts); edges = list(data.edges);
    conceptById = new Map(concepts.map(c => [String(c.id),c]));
    videoById = new Map(videos.map(v => [String(v.id),v]));
    momentById = new Map(concepts.flatMap(c => list(c.moments)).filter(m => m.id).map(m => [String(m.id),m]));
    window.addEventListener('hashchange',render);
    compact.addEventListener('change',() => {if (graphSelection) document.querySelector('#graph').innerHTML = renderGraph(graphSelection);});
    render();
  } catch {
    main.innerHTML = '<div class="intro"><h1>Dr. Jack Kruse Video Atlas</h1><p role="alert">The atlas data could not be loaded. Reload this page to try again.</p></div>';
  }
}
document.querySelector('.skip').addEventListener('click', e => {e.preventDefault();main.focus();});
start();
