import {
  ExerciseItem,
  ListeningLab,
  MistakeRecord,
  PathLesson,
  ReadingPassage,
  SentenceDrill,
  VocabWord,
  WordProgress,
} from '../types';
import { LISTENING_LABS } from '../data/listening';
import { READING_PASSAGES } from '../data/reading';
import { SENTENCE_DRILLS } from '../data/sentences';
import { PARAPHRASE_PAIRS } from '../data/paraphrases';
import { DICTATION_PACKS } from '../data/dictationPacks';
import listening179Data from '../data/listening179.json';
import reading538Data from '../data/reading538.json';
import writing100Data from '../data/writing100.json';
import spellingUKUSData from '../data/spellingUKUS.json';

export interface Listening179Item {
  index: number;
  word: string;
  pos: string;
  meaning: string;
  replace: string[];
}

export interface Reading538Word {
  id: number;
  word: string;
  pos: string;
  meaning: string;
  synonyms: string[];
  note: string;
}

export interface Reading538Category {
  title: string;
  define: string;
  require: string;
  words: Reading538Word[];
}

export interface Writing100Item {
  no: number;
  group: string;
  cn: string;
  book: string;
  alt: string;
  remark: string;
}

export interface ZhenjingWord {
  id: number;
  w: string;
  p: string;
  m: string;
  ex: string;
  ext: string;
}

export interface ZhenjingChapter {
  key: string;
  label: string;
  words: ZhenjingWord[];
}

const UK_US_MAP: [string, string][] = [
  ['cancelled', 'canceled'],
  ['travelling', 'traveling'],
  ['programme', 'program'],
  ['colour', 'color'],
  ['centre', 'center'],
  ['theatre', 'theater'],
  ['organisation', 'organization'],
  ['analyse', 'analyze'],
  ['realise', 'realize'],
  ['neighbour', 'neighbor'],
  ['behaviour', 'behavior'],
  ['favour', 'favor'],
  ['defence', 'defense'],
  ['licence', 'license'],
  ['catalogue', 'catalog'],
  ...(spellingUKUSData as { uk: string; us: string; cn: string }[])
    .map((r): [string, string] => [r.uk.split(',')[0].trim().toLowerCase(), r.us.split(',')[0].trim().toLowerCase()])
    .filter(([u, a]) => u && a && u !== a),
];

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .replace(/[£$€¥%°℃]/g, '')
    .replace(/[.,!?;:'"’‘“”\-—–()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function checkAnswer(item: ExerciseItem, userAnswer: string): boolean {
  if (item.kind === 'match-pairs') return userAnswer === 'ALL_MATCHED';
  const normUser = normalizeText(userAnswer);
  if (!normUser) return false;
  if (normUser === normalizeText(item.answer)) return true;
  if (item.acceptedAnswers?.some((a) => normalizeText(a) === normUser)) return true;
  const normAns = normalizeText(item.answer);
  for (const [uk, us] of UK_US_MAP) {
    if ((normAns === uk && normUser === us) || (normAns === us && normUser === uk)) {
      return true;
    }
  }
  return false;
}

export interface CharDiffCell {
  char: string;
  status: 'ok' | 'wrong' | 'missing' | 'extra';
}

/**
 * Character-by-character spelling diff (inspired by iDictation smart grading)
 * so learners immediately see which exact letter was mistyped or skipped.
 */
export function computeSpellingDiff(userRaw: string, targetRaw: string): CharDiffCell[] {
  const a = userRaw.trim().toLowerCase();
  const b = targetRaw.trim().toLowerCase();
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      if (a[i - 1] === b[j - 1]) dp[i][j] = dp[i - 1][j - 1];
      else dp[i][j] = 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
    }
  }
  const out: CharDiffCell[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      out.push({ char: b[j - 1], status: 'ok' });
      i -= 1;
      j -= 1;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      out.push({ char: a[i - 1], status: 'wrong' });
      i -= 1;
      j -= 1;
    } else if (j > 0 && dp[i][j] === dp[i][j - 1] + 1) {
      out.push({ char: b[j - 1], status: 'missing' });
      j -= 1;
    } else {
      out.push({ char: a[i - 1], status: 'extra' });
      i -= 1;
    }
  }
  return out.reverse();
}

function makeWordDistractors(target: VocabWord, pool: VocabWord[], count = 3): VocabWord[] {
  const usedMeanings = new Set([normalizeText(target.m)]);
  const usedWords = new Set([target.w.toLowerCase()]);
  const sameTheme = shuffle(pool.filter((w) => w.id !== target.id && w.t === target.t));
  const others = shuffle(pool.filter((w) => w.id !== target.id && w.t !== target.t));
  const picked: VocabWord[] = [];
  for (const w of [...sameTheme, ...others]) {
    const nm = normalizeText(w.m);
    const nw = w.w.toLowerCase();
    if (usedMeanings.has(nm) || usedWords.has(nw)) continue;
    usedMeanings.add(nm);
    usedWords.add(nw);
    picked.push(w);
    if (picked.length >= count) break;
  }
  return picked;
}

function selectWithDueWords(
  pool: VocabWord[],
  wordProgress: Record<string, WordProgress> | undefined,
  count: number,
  dueRatio = 0.3,
): { selected: VocabWord[]; dueSet: Set<string> } {
  const now = Date.now();
  const dueSet = new Set<string>();
  const dueTarget = wordProgress ? Math.max(1, Math.round(count * dueRatio)) : 0;

  const dueCandidates = wordProgress
    ? pool
        .filter((w) => {
          const wp = wordProgress[w.w.toLowerCase()];
          return wp && wp.nextReview > 0 && wp.nextReview <= now;
        })
        .sort((a, b) => {
          const wa = wordProgress[a.w.toLowerCase()];
          const wb = wordProgress[b.w.toLowerCase()];
          return (wa?.nextReview || 0) - (wb?.nextReview || 0);
        })
        .slice(0, dueTarget)
    : [];

  for (const w of dueCandidates) dueSet.add(w.w.toLowerCase());

  const remainingNeeded = Math.max(0, count - dueCandidates.length);
  const restPool = pool.filter((w) => !dueSet.has(w.w.toLowerCase()));
  const withExamples = restPool.filter((w) => w.ex && w.exCn);
  const freshCandidates = shuffle(withExamples.length >= remainingNeeded ? withExamples : restPool).slice(
    0,
    remainingNeeded,
  );
  return {
    selected: [...dueCandidates, ...freshCandidates],
    dueSet,
  };
}

function buildVocabItemsFromList(
  selected: VocabWord[],
  allWords: VocabWord[],
  dueSet: Set<string>,
  themeLabel?: string,
): ExerciseItem[] {
  const items: ExerciseItem[] = [];
  selected.forEach((word, idx) => {
    const isDue = dueSet.has(word.w.toLowerCase());
    const distractors = makeWordDistractors(word, allWords, 3);
    const mode = idx % 4;
    if (mode === 0) {
      const phone = word.uk || word.us;
      items.push({
        id: `v-en2cn-${word.id}`,
        kind: 'vocab-en2cn',
        badge: isDue ? '到期复习 · 词义' : '词义快选',
        prompt: word.w,
        promptSub: phone ? `${word.p}  /${phone}/` : word.p,
        audioText: word.w,
        options: shuffle([word.m, ...distractors.map((d) => d.m)]),
        answer: word.m,
        explanation: word.ex
          ? `例句：${word.ex}${word.exCn ? `\n译文：${word.exCn}` : ''}`
          : word.ext || `${word.w}：${word.m}`,
        sourceLabel: word.t,
        wordRef: word,
        isDue,
      });
    } else if (mode === 1) {
      items.push({
        id: `v-cn2en-${word.id}`,
        kind: 'vocab-mcq',
        badge: isDue ? '到期复习 · 选词' : '选出正确英文',
        prompt: word.m,
        promptSub: word.p,
        options: shuffle([word.w, ...distractors.map((d) => d.w)]),
        answer: word.w,
        audioText: word.w,
        explanation: word.syn?.length
          ? `同义替换：${word.syn.join(' / ')}${word.ex ? `\n例句：${word.ex}` : ''}`
          : word.ex
            ? `例句：${word.ex}`
            : word.ext || `${word.w} ${word.m}`,
        sourceLabel: word.t,
        wordRef: word,
        isDue,
      });
    } else if (mode === 2) {
      const phone = word.uk || word.us;
      items.push({
        id: `v-lis-${word.id}`,
        kind: 'vocab-listen',
        badge: isDue ? '到期复习 · 听辨' : '听音辨词',
        prompt: '点击播放真人发音，选出听到的单词释义',
        audioText: word.w,
        options: shuffle([word.m, ...distractors.map((d) => d.m)]),
        answer: word.m,
        explanation: `正确单词：${word.w}${phone ? ` /${phone}/` : ''}\n${word.ex ? `例句：${word.ex}` : word.ext || ''}`,
        sourceLabel: word.t,
        wordRef: word,
        isDue,
      });
    } else {
      const phone = word.uk || word.us;
      const hint =
        word.w.length > 2
          ? `${word.w[0]}${'_'.repeat(Math.min(6, Math.max(2, word.w.length - 2)))}${word.w[word.w.length - 1]}`
          : word.w[0];
      items.push({
        id: `v-spell-${word.id}`,
        kind: 'vocab-spell',
        badge: isDue ? '到期复习 · 拼写' : '听音/看义拼写',
        prompt: word.m,
        promptSub: `${word.p} · 共 ${word.w.length} 个字母`,
        audioText: word.w,
        answer: word.w,
        acceptedAnswers: [word.w.toLowerCase()],
        hint: `首尾提示：${hint}`,
        explanation: `拼写：${word.w}${phone ? ` /${phone}/` : ''}${word.ph?.[0] ? `\n搭配：${word.ph[0][0]}（${word.ph[0][1]}）` : word.ext ? `\n拓展：${word.ext}` : ''}`,
        sourceLabel: word.t,
        wordRef: word,
        isDue,
      });
    }
  });

  if (selected.length >= 4) {
    const pairWords = selected.slice(0, 4);
    items.splice(3, 0, {
      id: `v-match-${pairWords.map((w) => w.id).join('-')}`,
      kind: 'match-pairs',
      badge: '连线消消乐',
      prompt: '将左侧英文单词与右侧中文释义配对',
      pairs: pairWords.map((w) => ({
        id: String(w.id),
        left: w.w,
        right: w.m.split('；')[0].slice(0, 14),
        note: w.p,
      })),
      answer: 'ALL_MATCHED',
      explanation: '全部配对成功！用词块联想记雅思词汇效率翻倍。',
      sourceLabel: themeLabel || '核心高频',
    });
  }

  return items;
}

export function buildVocabSession(
  words: VocabWord[],
  theme?: string,
  count = 8,
  wordProgress?: Record<string, WordProgress>,
): ExerciseItem[] {
  const themedPool =
    theme && theme !== '全部'
      ? words.filter((w) => w.t === theme)
      : words;
  const usable = themedPool.length >= count ? themedPool : words;
  const { selected, dueSet } = selectWithDueWords(usable, wordProgress, count, 0.3);
  return buildVocabItemsFromList(selected, words, dueSet, theme);
}

/** Builds a dedicated spaced-repetition session from overdue words (nextReview <= now). */
export function buildDueReviewSession(
  words: VocabWord[],
  wordProgress: Record<string, WordProgress>,
  count = 8,
): ExerciseItem[] {
  const now = Date.now();
  const byKey = new Map<string, VocabWord>();
  for (const w of words) byKey.set(w.w.toLowerCase(), w);

  const dueKeys = Object.entries(wordProgress)
    .filter(([k, wp]) => wp && wp.nextReview > 0 && wp.nextReview <= now && byKey.has(k))
    .sort((a, b) => a[1].nextReview - b[1].nextReview)
    .slice(0, count)
    .map(([k]) => k);

  const selected = dueKeys.map((k) => byKey.get(k)!);
  const dueSet = new Set(dueKeys);
  return buildVocabItemsFromList(selected, words, dueSet, '记忆曲线到期复习');
}

export function buildSentenceSession(unitId?: string): ExerciseItem[] {
  const list: SentenceDrill[] = unitId
    ? SENTENCE_DRILLS.filter((s) => s.unit === unitId)
    : shuffle(SENTENCE_DRILLS).slice(0, 5);
  const chosen = list.length ? list : SENTENCE_DRILLS.slice(0, 4);

  const items: ExerciseItem[] = [];
  chosen.forEach((s, idx) => {
    const audioUrl = `${import.meta.env.BASE_URL}audio/sentences/${s.id}.mp3`;
    if (idx % 2 === 0) {
      items.push({
        id: `s-build-${s.id}`,
        kind: 'sentence-build',
        badge: `句型拼装 · Band ${s.band}`,
        prompt: s.cn,
        promptSub: '点击下方词块，拼出地道雅思学术句子',
        audioText: s.en,
        audioUrl,
        tokens: shuffle([...s.tokens, ...s.distractors]),
        answer: s.en,
        acceptedAnswers: [s.en],
        explanation: s.tip,
        sourceLabel: s.category,
      });
    } else {
      const regex = new RegExp(`\\b${s.clozeTarget}\\b`, 'i');
      const blankSentence = s.en.replace(regex, '____');
      const wrongPool = Array.from(
        new Set(
          SENTENCE_DRILLS.filter(
            (o) => o.id !== s.id && o.clozeTarget.toLowerCase() !== s.clozeTarget.toLowerCase(),
          ).map((o) => o.clozeTarget),
        ),
      );
      const wrongChoices = shuffle(wrongPool).slice(0, 3);
      items.push({
        id: `s-cloze-${s.id}`,
        kind: 'sentence-cloze',
        badge: `高分语块填空 · Band ${s.band}`,
        prompt: s.cn,
        blankSentence,
        promptSub: `提示：${s.clozeHint}`,
        audioText: s.en,
        audioUrl,
        options: shuffle([s.clozeTarget, ...wrongChoices]),
        answer: s.clozeTarget,
        acceptedAnswers: [s.clozeTarget],
        explanation: `完整句子：${s.en}\n${s.tip}`,
        sourceLabel: s.category,
      });
    }
  });
  return items;
}

export function buildParaphraseSession(count = 2): ExerciseItem[] {
  const pool = shuffle(PARAPHRASE_PAIRS);
  const items: ExerciseItem[] = [];
  for (let i = 0; i < count; i += 1) {
    const slice = pool.slice(i * 4, i * 4 + 4);
    if (slice.length === 4) {
      items.push({
        id: `para-match-${slice.map((p) => p.id).join('-')}`,
        kind: 'match-pairs',
        badge: '同义替换速配',
        prompt: '找出题目原词对应的听力/阅读同义替换',
        pairs: slice.map((p) => ({
          id: p.id,
          left: p.questionTerm,
          right: p.synonym,
          note: p.cn,
        })),
        answer: 'ALL_MATCHED',
        explanation: '雅思听力和阅读的核心就是识别同义替换（Paraphrasing）！',
        sourceLabel: '高频考点',
      });
    }
  }
  pool.slice(0, 4).forEach((p) => {
    const wrong = shuffle(PARAPHRASE_PAIRS.filter((o) => o.id !== p.id)).slice(0, 3);
    items.push({
      id: `para-mcq-${p.id}`,
      kind: 'vocab-mcq',
      badge: '同义替换快选',
      prompt: `题目中出现 “${p.questionTerm}” (${p.cn})`,
      promptSub: '录音或文章中最可能替换成哪个词？',
      audioText: p.synonym,
      options: shuffle([p.synonym, ...wrong.map((w) => w.synonym)]),
      answer: p.synonym,
      explanation: `${p.questionTerm} ↔ ${p.synonym}\n例句：${p.context}`,
      sourceLabel: p.category,
    });
  });
  return items;
}

export function buildListeningSession(lab: ListeningLab): ExerciseItem[] {
  return lab.questions.map((q) => ({
    id: q.id,
    kind: q.type === 'gap' ? 'listening-gap' : 'listening-mcq',
    badge: `听力 ${lab.part} · ${lab.topic}`,
    prompt: q.prompt,
    promptSub: lab.titleCn,
    audioLines: lab.lines,
    audioLabId: lab.id,
    audioAccent: lab.accent,
    options: q.options,
    answer: q.answer,
    acceptedAnswers: q.acceptedAnswers,
    explanation: q.paraphraseTip ? `${q.explanation}\n💡 考点提示：${q.paraphraseTip}` : q.explanation,
    sourceLabel: lab.title,
  }));
}

export function buildReadingSession(passage: ReadingPassage): ExerciseItem[] {
  return passage.questions.map((q) => ({
    id: q.id,
    kind: q.type === 'tfng' ? 'reading-tfng' : q.type === 'gap' ? 'reading-gap' : 'reading-mcq',
    badge:
      q.type === 'tfng'
        ? '阅读 T / F / NG'
        : q.type === 'heading'
          ? '阅读段落标题'
          : q.type === 'gap'
            ? '阅读原文填空'
            : '阅读单选',
    prompt: q.prompt,
    promptSub: passage.titleCn,
    passage: {
      title: passage.title,
      paragraphs: passage.paragraphs,
      glossary: passage.glossary,
    },
    highlightParagraph: q.evidenceParagraph,
    highlightQuote: q.evidenceQuote,
    options: q.options,
    answer: q.answer,
    acceptedAnswers: q.acceptedAnswers,
    explanation: `定位段落 [${q.evidenceParagraph}]：${q.explanation}`,
    sourceLabel: passage.topic,
  }));
}

export function buildMistakeReviewSession(mistakes: MistakeRecord[]): ExerciseItem[] {
  return shuffle(mistakes).slice(0, 10).map((m) => m.item);
}

export function buildLessonSession(
  lesson: PathLesson,
  words: VocabWord[],
  wordProgress?: Record<string, WordProgress>,
): ExerciseItem[] {
  if (lesson.type === 'vocab') {
    return buildVocabSession(words, lesson.theme, 7, wordProgress);
  }
  if (lesson.type === 'sentence') {
    return buildSentenceSession(lesson.refId);
  }
  if (lesson.type === 'paraphrase') {
    return buildParaphraseSession(2);
  }
  if (lesson.type === 'listening179') {
    return buildListening179Session(8);
  }
  if (lesson.type === 'reading538') {
    return buildReading538Session(Number(lesson.refId || 0), 8);
  }
  if (lesson.type === 'writing100') {
    return buildWriting100Session(5);
  }
  if (lesson.type === 'dictation') {
    const pack = DICTATION_PACKS.find((p) => p.id === lesson.refId) || DICTATION_PACKS[0];
    return shuffle(pack.entries).slice(0, 8).map((entry) => ({
      id: `path-dict-${pack.id}-${entry.id}`,
      kind: 'vocab-spell',
      badge: `听写挑战 · ${pack.title}`,
      prompt: entry.cn,
      promptSub: `共 ${entry.word.length} 个字母`,
      audioText: entry.word,
      answer: entry.word,
      acceptedAnswers: [entry.word.toLowerCase()],
      hint: `首尾提示：${entry.word[0]}${'_'.repeat(Math.min(6, Math.max(2, entry.word.length - 2)))}${entry.word.length > 1 ? entry.word[entry.word.length - 1] : ''}`,
      explanation: `正确拼写：${entry.word}（${entry.cn}）${entry.tip ? `\n提示：${entry.tip}` : ''}`,
      sourceLabel: pack.title,
    }));
  }
  if (lesson.type === 'listening') {
    const lab = LISTENING_LABS.find((l) => l.id === lesson.refId) || LISTENING_LABS[0];
    return buildListeningSession(lab);
  }
  if (lesson.type === 'reading') {
    const passage = READING_PASSAGES.find((p) => p.id === lesson.refId) || READING_PASSAGES[0];
    return buildReadingSession(passage);
  }
  const v = buildVocabSession(words, lesson.theme, 3).slice(0, 3);
  const s = buildWriting100Session(2);
  const p = buildListening179Session(2).slice(0, 1);
  const l = buildListeningSession(shuffle(LISTENING_LABS)[0]).slice(0, 1);
  const r = buildReadingSession(shuffle(READING_PASSAGES)[0]).slice(0, 1);
  return [...v, ...s, ...p, ...l, ...r];
}

export function buildListening179Session(count = 8): ExerciseItem[] {
  const pool = (listening179Data as Listening179Item[]).filter((x) => x.replace.length > 0 && x.meaning);
  const picked = shuffle(pool).slice(0, count);
  const items: ExerciseItem[] = [];
  picked.slice(0, 4).forEach((entry) => {
    const targetSyn = entry.replace[0];
    const wrong = shuffle(pool.filter((o) => o.index !== entry.index && o.replace[0] !== targetSyn)).slice(0, 3);
    items.push({
      id: `l179-mcq-${entry.index}`,
      kind: 'vocab-mcq',
      badge: '听力 179 同义替换',
      prompt: `题目关键词：“${entry.word}” (${entry.meaning})`,
      promptSub: '选出雅思听力录音中最常见的同义替换表达',
      audioText: targetSyn,
      options: shuffle([targetSyn, ...wrong.map((w) => w.replace[0])]),
      answer: targetSyn,
      explanation: `${entry.word} (${entry.meaning}) ↔ ${entry.replace.join(' / ')}`,
      sourceLabel: `听力 179 · #${entry.index}`,
    });
  });
  const pairSlice = picked.slice(0, 4);
  if (pairSlice.length === 4) {
    items.splice(2, 0, {
      id: `l179-match-${pairSlice.map((x) => x.index).join('-')}`,
      kind: 'match-pairs',
      badge: '听力 179 速配',
      prompt: '将左侧题目考点词与右侧听力同义替换配对',
      pairs: pairSlice.map((x) => ({
        id: String(x.index),
        left: x.word,
        right: x.replace[0],
        note: x.meaning.slice(0, 10),
      })),
      answer: 'ALL_MATCHED',
      explanation: '雅思听力得分关键：题干原词与录音同义替换快速反射！',
      sourceLabel: '听力 179',
    });
  }
  picked.slice(4, 8).forEach((entry) => {
    const wrong = shuffle(pool.filter((o) => o.index !== entry.index && o.meaning !== entry.meaning)).slice(0, 3);
    items.push({
      id: `l179-cn-${entry.index}`,
      kind: 'vocab-en2cn',
      badge: '听力考点词释义',
      prompt: entry.word,
      promptSub: `${entry.pos} · 替换：${entry.replace.slice(0, 2).join(' / ')}`,
      audioText: entry.word,
      options: shuffle([entry.meaning, ...wrong.map((w) => w.meaning)]),
      answer: entry.meaning,
      explanation: `${entry.word}：${entry.meaning}\n常见替换：${entry.replace.join(' / ')}`,
      sourceLabel: `听力 179 · #${entry.index}`,
    });
  });
  return items;
}

export function buildReading538Session(catIdx = 0, count = 8): ExerciseItem[] {
  const cats = reading538Data as Reading538Category[];
  const cat = cats[catIdx] || cats[0];
  const pool = cat.words.filter((w) => w.synonyms.length > 0 && w.meaning);
  const picked = shuffle(pool).slice(0, count);
  const items: ExerciseItem[] = [];
  picked.slice(0, 4).forEach((entry) => {
    const syn = entry.synonyms[0];
    const wrong = shuffle(pool.filter((o) => o.id !== entry.id && o.synonyms[0] !== syn)).slice(0, 3);
    items.push({
      id: `r538-syn-${catIdx}-${entry.id}`,
      kind: 'vocab-mcq',
      badge: `阅读 538 · ${cat.title}`,
      prompt: `原文考点词：“${entry.word}” (${entry.meaning.split('；')[0]})`,
      promptSub: '选出阅读题干中最常出现的同义替换',
      audioText: entry.word,
      options: shuffle([syn, ...wrong.map((w) => w.synonyms[0])]),
      answer: syn,
      explanation: `${entry.word} (${entry.meaning}) ↔ ${entry.synonyms.slice(0, 5).join(' / ')}`,
      sourceLabel: cat.title,
    });
  });
  const pairSlice = picked.slice(0, 4);
  if (pairSlice.length === 4) {
    items.splice(2, 0, {
      id: `r538-match-${catIdx}-${pairSlice.map((x) => x.id).join('-')}`,
      kind: 'match-pairs',
      badge: '阅读 538 配对',
      prompt: '将阅读高频考点词与对应同义替换配对',
      pairs: pairSlice.map((x) => ({
        id: String(x.id),
        left: x.word,
        right: x.synonyms[0],
        note: x.meaning.split('；')[0].slice(0, 10),
      })),
      answer: 'ALL_MATCHED',
      explanation: `${cat.title}：${cat.define}`,
      sourceLabel: cat.title,
    });
  }
  picked.slice(4, 8).forEach((entry) => {
    const wrong = shuffle(pool.filter((o) => o.id !== entry.id && o.meaning !== entry.meaning)).slice(0, 3);
    items.push({
      id: `r538-en2cn-${catIdx}-${entry.id}`,
      kind: 'vocab-en2cn',
      badge: `阅读 538 · 词义速选`,
      prompt: entry.word,
      promptSub: `${entry.pos} · 替换：${entry.synonyms.slice(0, 2).join(' / ')}`,
      audioText: entry.word,
      options: shuffle([entry.meaning, ...wrong.map((w) => w.meaning)]),
      answer: entry.meaning,
      explanation: `${entry.word}：${entry.meaning}\n同义词链：${entry.synonyms.join(' / ')}`,
      sourceLabel: cat.title,
    });
  });
  return items;
}

export function buildWriting100Session(count = 5): ExerciseItem[] {
  const pool = (writing100Data as Writing100Item[]).filter((s) => {
    const wc = s.book.trim().split(/\s+/).length;
    return wc >= 5 && wc <= 15;
  });
  const picked = shuffle(pool).slice(0, count);
  return picked.map((s) => {
    const cleanEn = s.book.replace(/[.,!?;:]+$/g, '').trim();
    const tokens = cleanEn.split(/\s+/);
    const distractors = shuffle(['very', 'make', 'more', 'have', 'that', 'for'])
      .filter((d) => !tokens.some((t) => t.toLowerCase() === d))
      .slice(0, 2);
    return {
      id: `w100-build-${s.no}`,
      kind: 'sentence-build',
      badge: `写作 100 句 · #${s.no}`,
      prompt: s.cn,
      promptSub: `句型结构：${s.group}`,
      audioText: cleanEn,
      tokens: shuffle([...tokens, ...distractors]),
      answer: cleanEn,
      acceptedAnswers: [cleanEn, s.alt.replace(/[.,!?;:]+$/g, '').trim()].filter(Boolean),
      explanation: s.alt
        ? `书本参考：${s.book}\n地道进阶：${s.alt}`
        : `参考译文：${s.book}`,
      sourceLabel: s.group,
    };
  });
}

export function buildZhenjingChapterSession(words: ZhenjingWord[], chapterLabel: string): ExerciseItem[] {
  const usable = words.filter((w) => w.w && w.m && !w.w.includes(' '));
  const picked = shuffle(usable.length >= 8 ? usable : words).slice(0, 8);
  const items: ExerciseItem[] = [];
  picked.forEach((w, idx) => {
    const wrong = shuffle(usable.filter((o) => o.w !== w.w && o.m !== w.m)).slice(0, 3);
    if (idx % 3 === 0) {
      items.push({
        id: `zj-en2cn-${w.id}-${w.w}`,
        kind: 'vocab-en2cn',
        badge: `词汇真经 · ${chapterLabel}`,
        prompt: w.w,
        promptSub: w.p,
        audioText: w.w,
        options: shuffle([w.m, ...wrong.map((x) => x.m)]),
        answer: w.m,
        explanation: w.ex ? `例句：${w.ex}${w.ext ? `\n拓展：${w.ext}` : ''}` : w.ext || `${w.w}：${w.m}`,
        sourceLabel: chapterLabel,
      });
    } else if (idx % 3 === 1) {
      items.push({
        id: `zj-lis-${w.id}-${w.w}`,
        kind: 'vocab-listen',
        badge: `真经听音 · ${chapterLabel}`,
        prompt: '点击播放真人发音，选出对应中文释义',
        audioText: w.w,
        options: shuffle([w.m, ...wrong.map((x) => x.m)]),
        answer: w.m,
        explanation: `${w.w} (${w.p})：${w.m}${w.ex ? `\n例句：${w.ex}` : ''}`,
        sourceLabel: chapterLabel,
      });
    } else {
      items.push({
        id: `zj-spell-${w.id}-${w.w}`,
        kind: 'vocab-spell',
        badge: `真经拼写 · ${chapterLabel}`,
        prompt: w.m,
        promptSub: `${w.p} · 共 ${w.w.length} 个字母`,
        audioText: w.w,
        answer: w.w,
        acceptedAnswers: [w.w.toLowerCase()],
        hint: `首字母提示：${w.w[0]}${'_'.repeat(Math.min(5, Math.max(2, w.w.length - 1)))}`,
        explanation: `正确拼写：${w.w}${w.ext ? `\n拓展：${w.ext}` : ''}`,
        sourceLabel: chapterLabel,
      });
    }
  });
  return items;
}
