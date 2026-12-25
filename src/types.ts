export interface VocabWord {
  id: number;
  w: string;
  p: string;
  uk: string;
  us: string;
  m: string;
  t: string;
  ex?: string;
  exCn?: string;
  ext?: string;
  zj?: string[];
  src?: 'core' | 'zhenjing';
  syn?: string[];
  ph?: [string, string][];
}

export interface SentenceDrill {
  id: string;
  unit: string;
  band: '6.5' | '7.0' | '7.5+';
  category: string;
  cn: string;
  en: string;
  tokens: string[];
  distractors: string[];
  clozeTarget: string;
  clozeHint: string;
  tip: string;
}

export interface ParaphrasePair {
  id: string;
  category: string;
  questionTerm: string;
  synonym: string;
  cn: string;
  context: string;
}

export interface DialogueLine {
  speaker: string;
  role: 'A' | 'B' | 'narrator';
  text: string;
  cn: string;
}

export interface ListeningQuestion {
  id: string;
  type: 'mcq' | 'gap';
  prompt: string;
  options?: string[];
  answer: string;
  acceptedAnswers?: string[];
  explanation: string;
  paraphraseTip?: string;
  lineIndex?: number;
}

export interface ListeningLab {
  id: string;
  part: 'Part 1' | 'Part 2' | 'Part 3' | 'Part 4';
  title: string;
  titleCn: string;
  topic: string;
  band: string;
  durationLabel: string;
  accent: 'en-GB' | 'en-US';
  summary: string;
  lines: DialogueLine[];
  questions: ListeningQuestion[];
}

export interface ReadingParagraph {
  label: string;
  text: string;
}

export interface ReadingGlossaryItem {
  word: string;
  meaning: string;
  pos: string;
}

export interface ReadingQuestion {
  id: string;
  type: 'tfng' | 'mcq' | 'heading' | 'gap';
  prompt: string;
  options?: string[];
  answer: string;
  acceptedAnswers?: string[];
  explanation: string;
  evidenceParagraph: string;
  evidenceQuote: string;
}

export interface ReadingPassage {
  id: string;
  title: string;
  titleCn: string;
  topic: string;
  band: string;
  readTime: string;
  paragraphs: ReadingParagraph[];
  glossary: ReadingGlossaryItem[];
  questions: ReadingQuestion[];
}

export interface FreeResource {
  id: string;
  title: string;
  category: '官方真题' | '听力阅读' | '词库资源' | '高分策略';
  url: string;
  badge: string;
  description: string;
  highlights: string[];
}

export type ExerciseKind =
  | 'vocab-mcq'
  | 'vocab-en2cn'
  | 'vocab-spell'
  | 'vocab-listen'
  | 'match-pairs'
  | 'sentence-build'
  | 'sentence-cloze'
  | 'listening-mcq'
  | 'listening-gap'
  | 'reading-tfng'
  | 'reading-mcq'
  | 'reading-gap';

export interface ExerciseItem {
  id: string;
  kind: ExerciseKind;
  badge: string;
  prompt: string;
  promptSub?: string;
  audioText?: string;
  audioUrl?: string;
  audioLabId?: string;
  audioAccent?: 'en-GB' | 'en-US';
  audioLines?: DialogueLine[];
  passage?: { title: string; paragraphs: ReadingParagraph[]; glossary?: ReadingGlossaryItem[] };
  highlightParagraph?: string;
  highlightQuote?: string;
  options?: string[];
  answer: string;
  acceptedAnswers?: string[];
  tokens?: string[];
  pairs?: { id: string; left: string; right: string; note?: string }[];
  explanation: string;
  sourceLabel?: string;
  wordRef?: VocabWord;
  blankSentence?: string;
  hint?: string;
  isDue?: boolean;
}

export type LessonType =
  | 'vocab'
  | 'sentence'
  | 'dictation'
  | 'listening'
  | 'reading'
  | 'paraphrase'
  | 'listening179'
  | 'reading538'
  | 'writing100'
  | 'boss';

export interface PathLesson {
  id: string;
  title: string;
  subtitle: string;
  type: LessonType;
  xpReward: number;
  refId?: string;
  theme?: string;
  unitId: string;
  nodeOffset: number; // px offset for winding Duolingo path
}

export interface PathUnit {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  color: string;
  shadowColor: string;
  lightBg: string;
  badge: string;
  lessons: PathLesson[];
}

export interface MistakeRecord {
  id: string;
  kind: ExerciseKind;
  prompt: string;
  answer: string;
  explanation: string;
  addedAt: number;
  wrongCount?: number;
  lastWrongAt?: number;
  resolvedAt?: number;
  item: ExerciseItem;
}

export interface WordProgress {
  mastery: number; // 0-3
  nextReview: number;
  lastSeen: number;
  wrongCount: number;
  starred?: boolean;
}

export type VocabStatusFilter = 'all' | 'unmastered' | 'review' | 'starred';

export interface UserMemory {
  lastTab: NavTab;
  vocabTheme: string;
  vocabStatusFilter: VocabStatusFilter;
  spellingCursor: Record<string, number>;
}

export interface DailyHistoryEntry {
  xp: number;
  correct: number;
  total: number;
}

export type SkillKey = 'vocab' | 'listening' | 'reading' | 'sentence';

export interface SkillStat {
  correct: number;
  total: number;
}

export interface UserProgress {
  schemaVersion?: number;
  appVersion?: string;
  lastSavedAt?: number;
  xp: number;
  gems: number;
  hearts: number;
  maxHearts: number;
  heartsUpdatedAt: number;
  streak: number;
  lastActiveDate: string;
  todayXp: number;
  todayDate: string;
  dailyGoalXp: number;
  completedLessons: Record<string, { score: number; bestAccuracy: number; times: number; level?: number }>;
  wordProgress: Record<string, WordProgress>;
  mistakes: MistakeRecord[];
  resolvedMistakes?: MistakeRecord[];
  history?: Record<string, DailyHistoryEntry>;
  skillStats?: Partial<Record<SkillKey, SkillStat>>;
  memory?: UserMemory;
  settings: {
    soundEnabled: boolean;
    accent: 'en-GB' | 'en-US';
    speechRate: number;
    autoPlayAudio: boolean;
  };
}

export type NavTab = 'path' | 'vocab' | 'dictation' | 'listening' | 'reading' | 'banks' | 'review' | 'resources' | 'admin';
