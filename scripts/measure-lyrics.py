"""Measures when each known word is sung in an openly licensed recording. Nothing is guessed: a line without a sure result gets no word times.

  python measure-lyrics.py <work folder> <result folder> [track id ...]

Reads <work>/<id>.in.json made by build-open-lyrics.mjs, downloads the recording into the work folder, writes <result>/<id>.json and one line of numbers per song.
Needs: pip install torch torchaudio soundfile scipy faster-whisper (in a virtual environment; about 2 GB of models the first time).

1. The voice is separated from the music (Hybrid Demucs).
2. The words are aligned with the voice over the whole song (MMS forced alignment). It does not see the line times people gave.
3. The voice is written down by another program that does not see the words (Whisper small.en).
4. A line gets word times only if 2 is confident and 3 agrees. Its first word must be within 0.4 s of the line time people gave, or, because those can be off by a second, both measurements must agree on it.
5. A line without word times keeps the line time people gave. If both measurements contradict that time, the line gets the measured start when they agree on it, else it is left out.
"""
import json, os, re, statistics, sys, unicodedata, urllib.request
import numpy as np, soundfile as sf, torch, torchaudio
from scipy.signal import resample_poly

SURE, WORD_SURE, NEAR_LINE, NEAR_WORD, FAR, WRONG, HEARD = .4, .2, .4, .35, .6, 1.5, .5  # mean and single confidence, four distances in seconds, share of words that the second program heard too
work, result, only = sys.argv[1], sys.argv[2], sys.argv[3:]
os.makedirs(result, exist_ok=True)
spell = lambda w: re.sub(r"[^a-z']", '', unicodedata.normalize('NFKD', w.replace('’', "'")).lower()).strip("'")

def voice(id, url):
    """The voice alone, mono, 16 kHz."""
    kept = os.path.join(work, id + '.voice.npy')
    if os.path.exists(kept): return np.load(kept)
    file = os.path.join(work, id + '.mp3')
    if not os.path.exists(file): urllib.request.urlretrieve(url, file + '.part'); os.replace(file + '.part', file)
    x, rate = sf.read(file, dtype='float32', always_2d=True)
    if rate != 44100: x = resample_poly(x, 44100, rate).astype('float32')
    x = torch.from_numpy(x[:, :2] if x.shape[1] > 1 else np.repeat(x, 2, 1)).T
    kind = torchaudio.pipelines.HDEMUCS_HIGH_MUSDB_PLUS; model = kind.get_model().eval(); at = list(model.sources).index('vocals')
    mean, spread = x.mean(), x.std(); x = (x - mean) / spread; size, lap = 44100 * 12, 44100; out, weight = torch.zeros(x.shape[1]), torch.zeros(x.shape[1])
    with torch.inference_mode():
        for a in range(0, x.shape[1], size - lap):
            part = x[:, a:a + size]; n = part.shape[1]
            if n < 4410: break
            y = model(torch.nn.functional.pad(part, (0, size - n))[None])[0, at].mean(0)[:n]; fade = torch.clamp(torch.minimum(torch.arange(n) + 1, torch.arange(n, 0, -1)) / lap, max=1.); out[a:a + n] += y * fade; weight[a:a + n] += fade
    v = resample_poly((out / weight.clamp(min=1e-6) * spread).numpy(), 160, 441).astype('float32'); np.save(kept, v); return v

def align(v, words, breaks):
    """[(start, end, confidence)] for each word. A wildcard before every line and at the end takes up what is not in the text."""
    kind = torchaudio.pipelines.MMS_FA; model = align.model = getattr(align, 'model', None) or kind.get_model(with_star=True).eval(); table = kind.get_dict(star='*')
    size, edge, parts, step = 16000 * 24, 16000 * 2, [], 320
    with torch.inference_mode():
        for a in range(0, len(v), size):
            lead = min(a, edge); part = torch.from_numpy(v[a - lead:a + size + edge]); part = torch.nn.functional.pad(part, (0, max(0, 800 - len(part)))); e = model(part[None])[0][0]; want = min(size, len(v) - a) // step; e = e[lead // step:lead // step + want]; parts.append(e)
            if want > len(e): parts.append(e[-1:].repeat(want - len(e), 1))
    e = torch.cat(parts); tokens, spans = [], []
    for i, w in enumerate(words):
        if i in breaks: tokens.append(table['*'])
        spans.append((len(tokens), len(tokens) + len(w))); tokens += [table[c] for c in w]
    tokens.append(table['*'])
    path, score = torchaudio.functional.forced_align(e[None], torch.tensor([tokens]), blank=0); marks = torchaudio.functional.merge_tokens(path[0], score[0].exp()); out = []
    for a, b in spans:
        m = marks[a:b]; n = sum(len(x) for x in m); out.append((m[0].start * step / 16000, m[-1].end * step / 16000, sum(x.score * len(x) for x in m) / n))
    return out

def heard(id, v):
    kept = os.path.join(work, id + '.heard.json')
    if os.path.exists(kept): return json.load(open(kept, encoding='utf8'))
    from faster_whisper import WhisperModel
    model = heard.model = getattr(heard, 'model', None) or WhisperModel('small.en', device='cpu', compute_type='int8')
    found = [[w.start, spell(w.word)] for s in model.transcribe(v, word_timestamps=True, condition_on_previous_text=False, beam_size=5)[0] for w in s.words or []]
    json.dump(found, open(kept, 'w', encoding='utf8')); return found

def voiced(v, other):
    """The second program counts the silence before a phrase as part of its first word. A start in silence moves to where the voice begins, at most to the next word."""
    size = 320; level = np.sqrt(np.convolve(v[:len(v) // size * size].reshape(-1, size).__pow__(2).mean(1), np.ones(3) / 3, 'same')); quiet = level < np.percentile(level, 95) / 30; out = []
    for n, (t, w) in enumerate(other):
        end = min(other[n + 1][0] if n + 1 < len(other) else t + 1, t + 4) - .05; i = int(t * 50)
        while i < len(quiet) and quiet[i] and i / 50 < end: i += 1
        out.append([max(t, i / 50) if i > int(t * 50) else t, w])
    return out

def together(words, times, other):
    """Pairs of the same word in both results, in order, at most 3 s apart: a chorus comes back, so the words alone are not enough."""
    n, m = len(words), len(other); best = np.zeros((n + 1, m + 1), int); same = lambda i, j: words[i] == other[j][1] and abs(times[i][0] - other[j][0]) < 3
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1): best[i, j] = max(best[i + 1, j], best[i, j + 1], best[i + 1, j + 1] + 1 if same(i, j) else 0)
    i = j = 0; out = []
    while i < n and j < m:
        if same(i, j) and best[i, j] == best[i + 1, j + 1] + 1: out.append((i, j)); i += 1; j += 1
        elif best[i + 1, j] >= best[i, j + 1]: i += 1
        else: j += 1
    return out

for name in sorted(f for f in os.listdir(work) if f.endswith('.in.json')):
    song = json.load(open(os.path.join(work, name), encoding='utf8')); id, lines = song['id'], song['lines']
    if not lines or (only and id not in only): continue
    v = voice(id, song['audio']); shown = [re.split(r'\s+', l['text'].strip()) for l in lines]; flat, where, breaks = [], [], set()
    for i, ws in enumerate(shown):
        breaks.add(len(flat))
        for k, w in enumerate(ws):
            if spell(w): flat.append(spell(w)); where.append((i, k))
    kept = os.path.join(work, id + '.aligned.json')
    if os.path.exists(kept) and json.load(open(kept))[0] == flat: times = json.load(open(kept))[1]
    else: times = align(v, flat, breaks); json.dump([flat, times], open(kept, 'w'))
    other = voiced(v, heard(id, v)); found = [None] * len(flat)
    for a, b in together(flat, times, other): found[a] = other[b][0]
    timed = all('time' in l for l in lines); per = [[] for _ in lines]
    for j, (i, k) in enumerate(where): per[i].append((k, *times[j], found[j]))
    mean = lambda p: statistics.mean(x[3] for x in p) if p else 0; apart = lambda x: abs(x[1] - x[4]); near = lambda x: x[4] is not None and apart(x) <= NEAR_WORD
    # How far the line times people gave are off in the whole song.
    gaps = [p[0][1] - l['time'] for l, p in zip(lines, per) if timed and mean(p) >= SURE]; shift = statistics.median(gaps) if len(gaps) > 5 else 0.; shift = shift if abs(shift) > .1 else 0.
    out = []
    for l, p, ws in zip(lines, per, shown):
        t = max(0, l['time'] + shift) if timed else None; heard_too = [x for x in p if x[4] is not None]; rest = [x for x in heard_too if x is not p[0]]; first = bool(p) and near(p[0])
        # Clear, in order, and heard by the second program at the same times. Its first word is the least certain, so it is judged apart. An unclear word counts only if it was heard in place.
        sure = [x[0] for x in p] == list(range(len(ws))) and mean(p) >= SURE and all(x[3] >= WORD_SURE or near(x) for x in p) and len(heard_too) >= HEARD * len(p) and statistics.median(map(apart, heard_too)) <= NEAR_WORD and all(apart(x) <= FAR for x in rest)
        if sure and timed and abs(p[0][1] - t) > NEAR_LINE: sure = first and sum(map(near, rest)) > len(rest) / 2
        contradicted = timed and mean(p) >= SURE and len(heard_too) > 1 and abs(p[0][1] - t) > WRONG and statistics.median(map(apart, heard_too)) <= NEAR_WORD
        begin = p[0][1] if p and first and mean(p) >= SURE else None
        o = {'kind': 'word' if sure else 'start' if (contradicted or not timed) and begin is not None else 'out' if contradicted or not timed else 'people', 'text': ' '.join(ws), 'people': t, 'begin': begin, 'measured': p}
        o['time'] = p[0][1] if sure else begin if o['kind'] == 'start' else t; o['end'] = p[-1][2] if sure else l['end'] + shift if o['kind'] == 'people' and 'end' in l else None; out.append(o)
    # Neighbours: a line whose words run into the next one loses its word times, and a time out of order is not shown.
    keep = [o for o in out if o['kind'] != 'out']
    for a, b in zip(keep, keep[1:]):
        if a['kind'] == 'word' and a['measured'][-1][1] >= b['time']: a['kind'], a['end'] = 'start', None
    for a in list(keep):
        i = keep.index(a); before, after = keep[i - 1]['time'] if i else -1, keep[i + 1]['time'] if i + 1 < len(keep) else 1e9
        if a['kind'] != 'word' and not before + .05 < a['time'] < after - .05: a['kind'] = 'out'; keep.remove(a)
    for a, b in zip(keep, keep[1:]):
        if a['end'] and a['end'] > b['time']: a['end'] = b['time']
    count = {k: sum(o['kind'] == k for o in out) for k in ('word', 'start', 'people', 'out')}
    # Without line times from people every single line has to be measured, or the song is left out.
    usable = (timed or not count['out']) and all(a['time'] < b['time'] for a, b in zip(keep, keep[1:])); lines = []
    for o in keep:
        l = {'time': round(o['time'], 2), 'text': o['text']}
        if o['end'] and o['end'] > o['time']: l['end'] = round(o['end'], 2)
        if o['kind'] == 'word': m = o['measured']; l['words'] = [{'time': round(x[1], 2), 'text': shown[out.index(o)][x[0]] + ('' if x is m[-1] else ' ')} for x in m]
        lines.append(l)
    json.dump({'people': timed, 'shift': round(shift, 2), 'count': count, 'left_out': [i + 1 for i, o in enumerate(out) if o['kind'] == 'out'], 'lines': lines}, open(os.path.join(result, id + ('.json' if usable else '.unsure.json')), 'w', encoding='utf8'), ensure_ascii=False)
    med = lambda x: round(statistics.median(x), 3) if x else None; words = [o for o in out if o['kind'] == 'word']
    print(id, 'usable' if usable else 'NOT usable', count, 'shift', round(shift, 2), '| word times against the second program', med([apart(x) for o in words for x in o['measured'] if x[4] is not None]), '| line times of people against measured', med([abs(o['people'] - o['time']) for o in words]) if timed else None, flush=True)
