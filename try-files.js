/* What was dropped, turned into packs, songs and charts. Everything is read on the device; nothing is uploaded. */
window.DAN.files = (() => {
  'use strict';
  const CHART = /\.(osu|sm|ssc)$/i, ZIP = /\.(osz|zip)$/i, SOUND = /\.(mp3|ogg|oga|opus|wav|flac|m4a|aac)$/i, IMAGE = /\.(jpe?g|png|gif|bmp|webp)$/i;
  const MIME = { mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac', m4a: 'audio/mp4', aac: 'audio/aac', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' };
  const LIMIT = 600;
  const ext = p => p.slice(p.lastIndexOf('.') + 1).toLowerCase(), base = p => p.slice(p.lastIndexOf('/') + 1), dirOf = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
  const keep = p => CHART.test(p) || ZIP.test(p) || SOUND.test(p) || IMAGE.test(p);

  /* ---------- Where the files come from ---------- */
  // A file is { path, blob() }: from a folder, from a drop, or still compressed inside an .osz or a .zip
  const real = (file, path) => ({ path: (path || file.webkitRelativePath || file.name).replace(/^\/+/, ''), blob: async () => file });

  // Asked for at once: the list of dropped things is emptied as soon as the event ends
  function dropped(dt) {
    const items = [...dt.items].filter(i => i.kind === 'file');
    const tries = items.map(i => ({ handle: i.getAsFileSystemHandle?.().catch(() => null), entry: i.webkitGetAsEntry?.(), file: i.getAsFile() }));
    return (async () => {
      const out = [];
      for (const { handle, entry, file } of tries) {
        const h = await handle;
        if (h) await fromHandle(h, '', out); else if (entry) await fromEntry(entry, out); else if (file) out.push(real(file));
      }
      return out;
    })();
  }
  async function fromHandle(h, at, out) {
    const path = at ? at + '/' + h.name : h.name;
    if (h.kind === 'file') { if (keep(path)) out.push({ path, blob: () => h.getFile() }); return; }
    for await (const x of h.values()) await fromHandle(x, path, out);
  }
  async function fromEntry(e, out) {
    if (e.isFile) { if (keep(e.name)) out.push(real(await new Promise((ok, no) => e.file(ok, no)), e.fullPath)); return; }
    const r = e.createReader();
    for (; ;) { const part = await new Promise((ok, no) => r.readEntries(ok, no)); if (!part.length) break; for (const x of part) await fromEntry(x, out); }
  }

  async function unzip(f) {
    const b = await f.blob(), tail = new DataView(await b.slice(Math.max(0, b.size - 66000)).arrayBuffer());
    let k = tail.byteLength - 22;
    while (k >= 0 && tail.getUint32(k, true) !== 0x06054b50) k--;
    if (k < 0) throw new Error('not a zip');
    const size = tail.getUint32(k + 12, true), from = tail.getUint32(k + 16, true), d = new DataView(await b.slice(from, from + size).arrayBuffer()), out = [];
    for (let i = 0; i + 46 <= d.byteLength && d.getUint32(i, true) === 0x02014b50;) {
      const how = d.getUint16(i + 10, true), len = d.getUint32(i + 20, true), n = d.getUint16(i + 28, true), at = d.getUint32(i + 42, true);
      const path = new TextDecoder().decode(new Uint8Array(d.buffer, i + 46, n)).replace(/\\/g, '/');
      i += 46 + n + d.getUint16(i + 30, true) + d.getUint16(i + 32, true);
      if (path.endsWith('/') || !keep(path) || path.startsWith('__MACOSX')) continue;
      out.push({
        path, blob: async () => {
          const h = new DataView(await b.slice(at, at + 30).arrayBuffer()), s = at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
          const raw = b.slice(s, s + len), type = MIME[ext(path)] || '';
          if (!how) return new Blob([raw], { type });
          return new Blob([await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()], { type });
        }
      });
    }
    // A zipped pack brings its own folder; an .osz does not
    const tops = new Set(out.map(o => o.path.split('/')[0]));
    if (ZIP.test(f.path) && (tops.size > 1 || out.some(o => !o.path.includes('/')))) for (const o of out) o.path = base(f.path).replace(ZIP, '') + '/' + o.path;
    return out;
  }

  const text = async f => new TextDecoder().decode(await (await f.blob()).arrayBuffer()).replace(/^﻿/, '');
  const typed = async f => { const b = await f.blob(); return b.type ? b : new Blob([b], { type: MIME[ext(f.path)] || '' }); };

  /* ---------- .osu ---------- */
  function osu(t) {
    const h = {}, ev = [], tp = [], lines = t.split(/\r?\n/); let sec = '', first = -1;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim();
      if (l[0] === '[' && l.endsWith(']')) { sec = l; if (sec === '[HitObjects]') { first = i + 1; break; } continue; }
      if (!l || l.startsWith('//')) continue;
      if (sec === '[Events]') ev.push(l);
      else if (sec === '[TimingPoints]') tp.push(l.split(','));
      else if (l.includes(':')) h[l.slice(0, l.indexOf(':')).trim()] = l.slice(l.indexOf(':') + 1).trim();
    }
    const bg = ev.find(e => /^(0|Background),/i.test(e)), red = tp.filter(p => p.length < 7 || p[6] === '1');
    return { h, tp, bg: bg ? (bg.match(/"([^"]+)"/) || [, bg.split(',')[2] || ''])[1] : '', main: main(red.map(p => [+p[0], 60000 / +p[1]]).filter(p => p[1] > 0 && p[1] < 2000), first < 0 ? 0 : +(lines.slice(first).filter(l => l.trim()).at(-1) || '').split(',')[2] || 0), bpm: red.map(p => 60000 / +p[1]).filter(v => v > 0 && v < 2000), rows: first < 0 ? [] : lines.slice(first).filter(l => l.trim()) };
  }
  function osuNotes(o) {
    const keys = Math.round(+o.h.CircleSize) || 4, out = [];
    // What the beat needs: [time, beat length, beats per bar] of each red line, and the loud parts the mapper marked
    out.grid = o.tp.filter(p => (p.length < 7 || p[6] === '1') && +p[1] > 0).map(p => [+p[0], +p[1], +p[2] || 4]).sort((a, b) => a[0] - b[0]); out.kiai = [];
    let from = null; for (const p of o.tp.filter(p => p.length > 7).sort((a, b) => a[0] - b[0])) { if (+p[7] & 1) from ??= +p[0]; else if (from !== null) { out.kiai.push([from, +p[0]]); from = null; } }
    if (from !== null) out.kiai.push([from, 1e9]);
    for (const l of o.rows) {
      const p = l.split(','), k = Math.min(keys - 1, Math.max(0, Math.floor(+p[0] * keys / 512))), hold = +p[3] & 128;
      out.push({ t: +p[2], l: k, e: hold ? +p[5].split(':')[0] : 0, q: 0 });
    }
    return out.sort((a, b) => a.t - b.t || a.l - b.l);
  }

  /* ---------- .sm and .ssc ---------- */
  const tag = (t, k) => { const m = t.match(new RegExp(`#${k}\\s*:\\s*([\\s\\S]*?);`, 'i')); return m ? m[1].trim() : null; };
  const pairs = s => (s || '').split(',').map(x => x.split('=').map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite)).sort((a, b) => a[0] - b[0]);
  // Positions in this list are the ones the engine's own reader uses
  function charts(t, ssc) {
    if (!ssc) return [...t.matchAll(/#NOTES\s*:\s*([\s\S]*?);/gi)].map(m => m[1].split(':')).filter(p => p.length > 5).map(p => ({ type: p[0].trim(), desc: p[1].trim(), diff: p[2].trim(), meter: p[3].trim(), credit: '', data: p.slice(5).join(':').trim() }));
    const at = [...t.matchAll(/#NOTEDATA\s*:\s*;/gi)], out = [];
    at.forEach((m, i) => {
      const b = t.slice(m.index + m[0].length, at[i + 1]?.index), data = tag(b, 'NOTES');
      if (data != null) out.push({ type: tag(b, 'STEPSTYPE') || '', desc: tag(b, 'DESCRIPTION') || tag(b, 'CHARTNAME') || '', diff: tag(b, 'DIFFICULTY') || '', meter: tag(b, 'METER') || '', credit: tag(b, 'CREDIT') || '', data, own: b });
    });
    return out;
  }
  // The BPM the map spends most time at
  const main = (list, end) => { const s = {}; list.forEach(([at, v], i) => { const k = Math.round(v); s[k] = (s[k] || 0) + Math.max(0, (list[i + 1]?.[0] ?? end) - at); }); return +(Object.entries(s).sort((a, b) => b[1] - a[1])[0]?.[0] || 0); };
  const QUANT = [48, 24, 16, 12, 8, 6, 4, 3];
  // The same timing as the engine's reader: the notes you see are the notes it reads
  function smNotes(head, c) {
    const of = k => (c.own && tag(c.own, k)) ?? tag(head, k), bpms = pairs(of('BPMS')), stops = pairs(of('STOPS')), delays = pairs(of('DELAYS'));
    if (!bpms.length) bpms.push([0, 120]);
    let time = -(parseFloat(of('OFFSET')) || 0), beat0 = 0, bpm = bpms[0][1], bi = 0, si = 0, di = 0;
    const open = [0, 0, 0, 0], out = [];
    // The beats, for the pulse: from each change of BPM and after each stop, counted from its next whole beat
    const mark = b => { const k = Math.ceil(b - 1e-6), g = out.grid; if (!(bpm > 0)) return; const t = (time + (k - beat0) * 60 / bpm) * 1000; while (g.length && g.at(-1)[0] >= t - 1) g.pop(); g.push([t, 60000 / bpm, 4]); };
    out.grid = []; mark(0);
    c.data.split(',').forEach((m, mi) => {
      const rows = m.split(/\r?\n/).map(l => l.replace(/\/\/.*$/, '').trim()).filter(Boolean);
      rows.forEach((row, i) => {
        if (row.length !== 4) return;
        const beat = mi * 4 + i * 4 / rows.length;
        while (bi + 1 < bpms.length && bpms[bi + 1][0] <= beat) { const [nb, nv] = bpms[++bi]; if (nb > beat0 && bpm > 0) time += (nb - beat0) * 60 / bpm; beat0 = nb; bpm = nv; mark(nb); }
        while (si < stops.length && stops[si][0] < beat) { time += stops[si++][1]; mark(stops[si - 1][0]); }
        while (di < delays.length && delays[di][0] <= beat) { time += delays[di++][1]; mark(delays[di - 1][0]); }
        const t = Math.round((time + (bpm > 0 ? (beat - beat0) * 60 / bpm : 0)) * 1000), b = Math.round(beat * 48), q = QUANT.findIndex(d => b % d === 0);
        for (let l = 0; l < 4; l++) {
          const s = row[l];
          if (s === '1') out.push({ t, l, e: 0, q: q < 0 ? 8 : q });
          else if (s === '2' || s === '4') out.push(open[l] = { t, l, e: 0, q: q < 0 ? 8 : q });
          else if (s === '3' && open[l]) { if (t > open[l].t) open[l].e = t; open[l] = 0; }
        }
      });
    });
    return out.sort((a, b) => a.t - b.t || a.l - b.l);
  }

  /* ---------- From files to packs ---------- */
  let serial = 0;
  async function library(list, say) {
    const all = [], lost = [];
    for (const f of list) if (ZIP.test(f.path)) { say?.(`Opening ${base(f.path)}`); try { all.push(...await unzip(f)); } catch { lost.push(base(f.path)); } } else if (keep(f.path)) all.push(f);
    all.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
    const dirs = new Map(), low = new Map();
    for (const f of all) { const d = dirOf(f.path); (dirs.get(d) || dirs.set(d, []).get(d)).push(f); low.set(f.path.toLowerCase(), f); }
    // Names inside a map ignore case, use either slash and may climb to the pack's folder
    const find = (dir, name) => {
      if (!name) return null;
      const p = dir ? dir.split('/') : [];
      for (const s of name.replace(/\\/g, '/').split('/')) if (s === '..') p.pop(); else if (s && s !== '.') p.push(s);
      return low.get(p.join('/').toLowerCase()) || null;
    };
    const total = all.filter(f => CHART.test(f.path)).length, groups = new Map();
    let seen = 0;
    const group = (key, make) => groups.get(key) || groups.set(key, make()).get(key);
    const osuDirs = new Map();
    for (const [d, fs] of dirs) if (fs.some(f => /\.osu$/i.test(f.path))) { const p = dirOf(d); osuDirs.set(p, (osuDirs.get(p) || 0) + 1); }

    for (const [dir, fs] of dirs) {
      const sims = fs.filter(f => /\.ssc$/i.test(f.path)).concat(fs.filter(f => /\.sm$/i.test(f.path) && !fs.some(g => g.path.toLowerCase() === f.path.toLowerCase().replace(/sm$/, 'ssc')))), osus = fs.filter(f => /\.osu$/i.test(f.path));
      for (const f of sims) {
        if (seen++ >= LIMIT) break;
        say?.(`Reading the folder: ${seen} of ${total}`);
        const t = await text(f), get = k => tag(t, k) || '', list = charts(t, ext(f.path) === 'ssc');
        const pics = fs.filter(x => IMAGE.test(x.path)), like = re => pics.find(x => re.test(base(x.path))) || null;
        const song = { title: get('TITLE') || base(f.path), subtitle: get('SUBTITLE'), artist: get('ARTIST'), charts: [] };
        // Without the tag, the same names StepMania looks for
        song.banner = find(dir, get('BANNER')) || like(/banner|\bbn\b|^ban\./i);
        song.bg = find(dir, get('BACKGROUND')) || like(/background|bg\.[a-z]+$/i);
        song.mark = find(dir, get('CDTITLE')) || like(/cdtitle/i);
        song.art = song.banner || song.bg;
        const audio = find(dir, get('MUSIC')) || fs.find(x => SOUND.test(x.path) && !/-hit|-slider|-whistle|-clap|-finish/i.test(base(x.path))) || null, start = parseFloat(get('SAMPLESTART')), len = parseFloat(get('SAMPLELENGTH'));
        const folder = (base(dir).match(/\(([^)]+)\)$/) || [])[1] || '', id = `/maps/${++serial}.${ext(f.path)}`, head = ext(f.path) === 'ssc' ? t.split(/#NOTEDATA/i)[0] : t;
        list.forEach((c, index) => {
          if (c.type && c.type !== 'dance-single') return;
          const bp = pairs((c.own && tag(c.own, 'BPMS')) ?? tag(head, 'BPMS')), bpms = bp.map(p => p[1]), last = c.data.split(',').length * 4, bt = []; let bs = 0;
          bp.forEach(([at, v], k) => { bt.push([bs, v]); bs += v > 0 ? ((bp[k + 1]?.[0] ?? last) - at) * 60 / v : 0; });
          const notes = (c.data.replace(/\/\/.*$/gm, '').match(/[124]/g) || []).length;
          song.charts.push({
            kind: 'sm', id, index, file: f, song, keys: 4, title: song.title, subtitle: song.subtitle, artist: song.artist, version: [c.diff, c.meter].filter(Boolean).join(' '), mapper: c.desc || get('CREDIT') || c.credit || folder,
            audio, bg: song.bg, bpm: main(bt, bs), preview: start > 0 ? start * 1000 : 0, count: notes, r: {}, notes: async () => { const s = await text(f), d = charts(s, ext(f.path) === 'ssc')[index]; return smNotes(ext(f.path) === 'ssc' ? s.split(/#NOTEDATA/i)[0] : s, d); },
            data: [['Title', song.title], ['Title, romanized', get('TITLETRANSLIT')], ['Subtitle', song.subtitle], ['Artist', song.artist], ['Artist, romanized', get('ARTISTTRANSLIT')], ['Genre', get('GENRE')], ['Origin', get('ORIGIN')], ['Credit', get('CREDIT')], ['Chart by', c.desc], ['Chart credit', c.credit], ['Difficulty', c.diff], ['Meter', c.meter], ['Type', c.type],
            ['BPM', bpms.length > 1 ? `${+Math.min(...bpms).toFixed(2)} to ${+Math.max(...bpms).toFixed(2)}, ${bpms.length} changes` : bpms[0] ? +bpms[0].toFixed(3) + '' : ''], ['Stops', pairs(get('STOPS')).length || ''], ['Offset', get('OFFSET') && get('OFFSET') + ' s'], ['Preview', start > 0 ? `${start} s${len > 0 ? `, ${len} s long` : ''}` : ''],
            ['Music', get('MUSIC')], ['Background', get('BACKGROUND')], ['Banner', get('BANNER')], ['CD title', get('CDTITLE')], ['File', base(f.path)]].filter(x => x[1])
          });
        });
        if (!song.charts.length) continue;
        const up = dirOf(dir);
        const g = up ? group('p:' + up, () => {
          const im = (dirs.get(up) || []).filter(x => IMAGE.test(x.path));
          return { kind: 'pack', name: base(up), banner: im.find(x => /banner|\bbn\b|group/i.test(base(x.path))) || im[0] || null, songs: [] };
        }) : group('s:' + dir + (dir ? '' : f.path), () => ({ kind: 'song', name: song.title, banner: null, songs: [] }));
        g.songs.push(song);
      }

      const songs = new Map();
      for (const f of osus) {
        if (seen++ >= LIMIT) break;
        say?.(`Reading the folder: ${seen} of ${total}`);
        const o = osu(await text(f)), h = o.h;
        const bg = find(dir, o.bg), audio = find(dir, h.AudioFilename), set = String(h.SampleSet || 'normal').toLowerCase(),
          // The map's own hit sound, when its folder brings one
          hs = fs.find(x => new RegExp(`^${set}-hitnormal\\.(wav|ogg|mp3)$`, 'i').test(base(x.path))) || fs.find(x => /^(normal|soft|drum)-hitnormal\.(wav|ogg|mp3)$/i.test(base(x.path))) || null, key = dir ? `${bg?.path || ''}|${h.Artist}|${h.Title}` : `${h.Artist}|${h.Title}|${h.Creator}`;
        let song = songs.get(key);
        if (!song) songs.set(key, song = { title: h.Title || base(f.path), subtitle: '', artist: h.Artist || '', banner: null, bg, mark: null, art: bg, charts: [], set: h.Title || '' });
        const bpm = o.bpm, keys = Math.round(+h.CircleSize) || 0, mania = h.Mode === '3';
        song.charts.push({
          kind: 'osu', id: `/maps/${++serial}.osu`, index: 0, file: f, song, keys, mania, title: h.Title || base(f.path), subtitle: '', artist: h.Artist || '', version: h.Version || '', mapper: h.Creator || '',
          audio, bg, hit: hs, bpm: o.main, preview: +h.PreviewTime > 0 ? +h.PreviewTime : 0, count: o.rows.length, r: {}, notes: async () => osuNotes(osu(await text(f))),
          data: [['Title', h.Title], ['Title, original', h.TitleUnicode !== h.Title ? h.TitleUnicode : ''], ['Artist', h.Artist], ['Artist, original', h.ArtistUnicode !== h.Artist ? h.ArtistUnicode : ''], ['Mapper', h.Creator], ['Difficulty', h.Version], ['Source', h.Source], ['Keys', mania ? keys + 'K' : ''], ['OD', h.OverallDifficulty], ['HP', h.HPDrainRate],
          ['BPM', bpm.length ? (Math.max(...bpm) - Math.min(...bpm) > .5 ? `${+Math.min(...bpm).toFixed(2)} to ${+Math.max(...bpm).toFixed(2)}, ${bpm.length} timing points` : +bpm[0].toFixed(3) + '') : ''], ['Preview', +h.PreviewTime > 0 ? (+h.PreviewTime / 1000).toFixed(3) + ' s' : ''], ['Lead-in', +h.AudioLeadIn > 0 ? h.AudioLeadIn + ' ms' : ''], ['Beatmap ID', +h.BeatmapID > 0 ? h.BeatmapID : ''], ['Set ID', +h.BeatmapSetID > 0 ? h.BeatmapSetID : ''], ['Music', h.AudioFilename], ['Background', o.bg], ['Tags', h.Tags], ['File', base(f.path)]].filter(x => x[1])
        });
      }
      if (songs.size) {
        const S = [...songs.values()], up = dirOf(dir), many = osuDirs.get(up) > 1 && up;
        if (many) group('f:' + up, () => ({ kind: 'folder', name: base(up), banner: null, songs: [] })).songs.push(...S);
        // One folder with several songs in it is how osu! packs are made
        else if (dir && S.length > 2) group('o:' + dir, () => ({ kind: 'osupack', name: S[0].set && S.filter(s => s.set === S[0].set).length > S.length / 2 ? S[0].set : base(dir), banner: null, songs: [] })).songs.push(...S);
        else for (const s of dir ? [S] : S.map(x => [x])) group('m:' + dir + s[0].title, () => ({ kind: 'set', name: s[0].title, banner: null, songs: [] })).songs.push(...s);
      }
    }
    for (const g of groups.values()) { g.charts = g.songs.flatMap(s => s.charts); for (const c of g.charts) c.group = g; }
    return { groups: [...groups.values()], lost, cut: Math.max(0, total - LIMIT) };
  }

  return { real, dropped, library, text, typed, base };
})();
