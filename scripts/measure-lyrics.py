"""Measures when each known word is sung in an openly licensed recording. Nothing is guessed: a line without a sure result gets no word times.

  python measure-lyrics.py <work folder> <result folder> [track id ...]

Reads <work>/<id>.in.json made by build-open-lyrics.mjs, downloads the recording into the work folder, writes <result>/<id>.json and one line of numbers per song.
Needs: pip install torch torchaudio soundfile scipy faster-whisper (in a virtual environment; about 2 GB of models the first time).

1. The voice is separated from the music (Hybrid Demucs).
2. The words are aligned with the voice over the whole song (MMS forced alignment). It does not see the line times people gave.
3. The voice is written down by another program that does not see the words (Whisper small.en).
4. A line gets word times only if 2 is confident, agrees with 3 and, where people gave a line time, starts within 0.4 s of it.
"""
import difflib, json, os, re, statistics, sys, unicodedata, urllib.request
import numpy as np, soundfile as sf, torch, torchaudio
from scipy.signal import resample_poly

SURE, WORD_SURE, NEAR_LINE, NEAR_WORD, HEARD = .45, .08, .4, .35, .5  # mean and lowest confidence, seconds, seconds, share of words that the second program also heard in place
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

for name in sorted(f for f in os.listdir(work) if f.endswith('.in.json')):
    song = json.load(open(os.path.join(work, name), encoding='utf8')); id, lines = song['id'], song['lines']
    if not lines or (only and id not in only): continue
    v = voice(id, song['audio']); shown = [re.split(r'\s+', l['text'].strip()) for l in lines]; flat, where, breaks = [], [], set()
    for i, ws in enumerate(shown):
        breaks.add(len(flat))
        for k, w in enumerate(ws):
            if spell(w): flat.append(spell(w)); where.append((i, k))
    times = align(v, flat, breaks); other = heard(id, v); found = [None] * len(flat)
    for a, b, n in difflib.SequenceMatcher(None, flat, [w for _, w in other], autojunk=False).get_matching_blocks():
        for j in range(n): found[a + j] = other[b + j][0]
    timed = all('time' in l for l in lines); per = [[] for _ in lines]
    for j, (i, k) in enumerate(where): per[i].append((k, *times[j], found[j]))
    good = [p for p in per if p and statistics.mean(x[3] for x in p) >= SURE]
    # A constant shift between the line times people gave and the recording.
    gaps = [p[0][1] - lines[i]['time'] for i, p in enumerate(per) if timed and p in good]; shift = statistics.median(gaps) if len(gaps) > 5 else 0.; shift = shift if abs(shift) > .1 else 0.
    out, report = [], {'lines': len(lines), 'words': 0, 'shift': round(shift, 2), 'low': 0, 'other': 0, 'line': 0, 'partial': 0}; near, begin = [], []
    for i, (l, p) in enumerate(zip(lines, per)):
        t = l['time'] + shift if timed else None; new = {'text': ' '.join(shown[i])}; whole = [x[0] for x in p] == list(range(len(shown[i]))); d = [abs(x[1] - x[4]) for x in p if x[4] is not None]
        fault = 'partial' if not whole else 'low' if statistics.mean(x[3] for x in p) < SURE or min(x[3] for x in p) < WORD_SURE else 'other' if len(d) < HEARD * len(p) or statistics.median(d) > NEAR_WORD or sum(x > .8 for x in d) > .2 * len(d) else 'line' if timed and abs(p[0][1] - t) > NEAR_LINE else None
        if fault: report[fault] += 1
        if fault is None:
            new = {'time': round(p[0][1], 2), 'text': new['text'], 'end': round(p[-1][2], 2), 'words': [{'time': round(x[1], 2), 'text': shown[i][x[0]] + ('' if n == len(p) - 1 else ' ')} for n, x in enumerate(p)]}; report['words'] += 1; near += d
            if timed: begin.append(abs(p[0][1] - t))
        elif timed: new = {'time': round(max(0, t), 2), 'text': new['text'], **({'end': round(l['end'] + shift, 2)} if 'end' in l else {})}
        else: new = {'time': None, 'text': new['text']}
        out.append(new)
    # Without line times from people every single line has to be sure, or the song is left out.
    usable = all(l['time'] is not None for l in out)
    for a, b in zip(out, out[1:]):
        if usable and a.get('end', 0) > b['time']: a['end'] = b['time']
        if usable and (b['time'] <= a['time'] or ('words' in a and a['words'][-1]['time'] >= b['time'])): a.pop('words', None); a.pop('end', None); report['words'] -= 1; usable = usable and b['time'] > a['time']
    json.dump({'source': 'people' if timed else 'measured', 'report': report, 'lines': out}, open(os.path.join(result, id + ('.json' if usable else '.unsure.json')), 'w', encoding='utf8'), ensure_ascii=False)
    med = lambda x: round(statistics.median(x), 3) if x else None
    print(id, 'usable' if usable else 'NOT usable', report, 'word against second program', med(near), 'first word against line time', med(begin), flush=True)
