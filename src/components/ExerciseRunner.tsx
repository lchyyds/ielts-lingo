import { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Infinity as InfinityIcon,
  Lightbulb,
  Play,
  RotateCcw,
  Square,
  Turtle,
  Volume2,
  X,
  XCircle,
  Zap,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import { ExerciseItem, UserProgress } from '../types';
import { checkAnswer, computeSpellingDiff, shuffle } from '../utils/exerciseBuilder';
import {
  playDialogue,
  playListeningLine,
  playSfx,
  speakText,
  stopSpeech,
} from '../utils/audio';
import { OwlMascot } from './OwlMascot';
import { MorphemeCard } from './MorphemeCard';
import { analyzeMorphemes } from '../utils/morpheme';

interface ExerciseRunnerProps {
  title: string;
  subtitle?: string;
  items: ExerciseItem[];
  xpReward: number;
  progress: UserProgress;
  onExit: () => void;
  onAnswerResult: (item: ExerciseItem, isCorrect: boolean) => void;
  onComplete: (stats: { accuracy: number; xpEarned: number; correctCount: number; totalCount: number }) => void;
}

type FeedbackState = 'idle' | 'correct' | 'wrong';

function renderHighlightedParagraph(text: string, quote?: string, shouldHighlight = false) {
  if (!shouldHighlight || !quote) return text;
  const idx = text.toLowerCase().indexOf(quote.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-[#FFE45E] px-1 font-bold text-[#3C2800]">
        {text.slice(idx, idx + quote.length)}
      </mark>
      {text.slice(idx + quote.length)}
    </>
  );
}

export function ExerciseRunner({
  title,
  subtitle,
  items,
  xpReward,
  progress,
  onExit,
  onAnswerResult,
  onComplete,
}: ExerciseRunnerProps) {
  const [index, setIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [typedAnswer, setTypedAnswer] = useState('');
  const [builtTokens, setBuiltTokens] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<FeedbackState>('idle');
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const startedAtRef = useRef<number>(Date.now());
  const [showHint, setShowHint] = useState(false);
  const [showRootHint, setShowRootHint] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);

  // Audio dialogue state
  const [isPlayingDialogue, setIsPlayingDialogue] = useState(false);
  const [activeLineIdx, setActiveLineIdx] = useState(-1);
  const [showTranscript, setShowTranscript] = useState(false);
  const [showTranslation, setShowTranslation] = useState(false);
  const [speechRate, setSpeechRate] = useState(progress.settings.speechRate);

  // Reading state
  const [showPassageMobile, setShowPassageMobile] = useState(true);
  const [activeGloss, setActiveGloss] = useState<{ word: string; pos: string; meaning: string } | null>(null);

  // Match-pairs state
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [wrongPairFlash, setWrongPairFlash] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const current = items[index];
  const progressPct = finished ? 100 : Math.round((index / Math.max(1, items.length)) * 100);

  const shuffledRightPairs = useMemo(() => {
    if (!current?.pairs) return [];
    return shuffle(current.pairs);
  }, [current?.id]);

  // Reset per question & auto-play audio + auto-focus spelling input (BUG #4 fixed!)
  useEffect(() => {
    stopSpeech();
    setIsPlayingDialogue(false);
    setActiveLineIdx(-1);
    setSelectedOption('');
    setTypedAnswer('');
    setBuiltTokens([]);
    setFeedback('idle');
    setShowHint(false);
    setShowRootHint(false);
    setActiveGloss(null);
    setSelectedLeft(null);
    setSelectedRight(null);
    setMatchedIds([]);
    setWrongPairFlash(false);

    if (!current || finished) return;

    const cleanups: (() => void)[] = [];

    if (progress.settings.autoPlayAudio && current.audioText && !current.audioLines) {
      const audioTimer = window.setTimeout(() => {
        speakText(current.audioText!, {
          audioUrl: current.audioUrl,
          accent: current.audioAccent || progress.settings.accent,
          rate: speechRate,
        });
      }, 200);
      cleanups.push(() => window.clearTimeout(audioTimer));
    }

    if (
      current.kind === 'vocab-spell' ||
      current.kind === 'listening-gap' ||
      current.kind === 'reading-gap'
    ) {
      const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 140);
      cleanups.push(() => window.clearTimeout(focusTimer));
    }

    return () => cleanups.forEach((fn) => fn());
  }, [current?.id, finished]);

  useEffect(() => {
    return () => stopSpeech();
  }, []);

  // Match-pairs checking logic
  useEffect(() => {
    if (current?.kind !== 'match-pairs' || !selectedLeft || !selectedRight) return;
    if (selectedLeft === selectedRight) {
      playSfx('match', progress.settings.soundEnabled);
      const nextMatched = [...matchedIds, selectedLeft];
      setMatchedIds(nextMatched);
      setSelectedLeft(null);
      setSelectedRight(null);
      if (current.pairs && nextMatched.length === current.pairs.length) {
        setFeedback('correct');
        setCorrectCount((c) => c + 1);
        setCombo((c) => c + 1);
        playSfx('correct', progress.settings.soundEnabled);
        onAnswerResult(current, true);
      }
    } else {
      playSfx('wrong', progress.settings.soundEnabled);
      setWrongPairFlash(true);
      setShakeKey((k) => k + 1);
      const t = window.setTimeout(() => {
        setSelectedLeft(null);
        setSelectedRight(null);
        setWrongPairFlash(false);
      }, 380);
      return () => window.clearTimeout(t);
    }
  }, [selectedLeft, selectedRight]);

  const userCandidateAnswer = useMemo(() => {
    if (!current) return '';
    if (current.kind === 'match-pairs') {
      return matchedIds.length === (current.pairs?.length || 0) ? 'ALL_MATCHED' : '';
    }
    if (current.kind === 'sentence-build') {
      return builtTokens.join(' ');
    }
    if (current.kind === 'vocab-spell' || current.kind === 'listening-gap' || current.kind === 'reading-gap') {
      return typedAnswer.trim();
    }
    return selectedOption;
  }, [current, matchedIds.length, builtTokens, typedAnswer, selectedOption]);

  const isInstantChoice = Boolean(current?.options && current.options.length > 0);
  const canCheck = current?.kind !== 'match-pairs' && userCandidateAnswer.trim().length > 0;

  const handleCheck = (overrideAnswer?: string) => {
    const candidate = overrideAnswer ?? userCandidateAnswer;
    if (!current || feedback !== 'idle' || current.kind === 'match-pairs' || !candidate.trim()) return;
    if (overrideAnswer !== undefined) {
      setSelectedOption(overrideAnswer);
    }
    const ok = checkAnswer(current, candidate);
    onAnswerResult(current, ok);
    if (ok) {
      setFeedback('correct');
      setCorrectCount((c) => c + 1);
      setCombo((c) => {
        const next = c + 1;
        setMaxCombo((m) => Math.max(m, next));
        if (next === 3 || next === 5 || next === 8 || next === 12) {
          confetti({
            particleCount: next >= 5 ? 42 : 24,
            spread: 58,
            origin: { y: 0.72 },
            scalar: 0.85,
            colors: ['#58CC02', '#FFC800', '#1CB0F6', '#FF9600'],
          });
        }
        return next;
      });
      playSfx('correct', progress.settings.soundEnabled);
    } else {
      setFeedback('wrong');
      setCombo(0);
      setShakeKey((k) => k + 1);
      playSfx('wrong', progress.settings.soundEnabled);
    }
  };

  const handleNext = () => {
    stopSpeech();
    if (index + 1 >= items.length) {
      const accuracy = Math.round((correctCount / Math.max(1, items.length)) * 100);
      const bonus = accuracy === 100 ? 15 : accuracy >= 80 ? 8 : 0;
      const earned = xpReward + bonus;
      setElapsedSec(Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)));
      setFinished(true);
      playSfx('complete', progress.settings.soundEnabled);
      confetti({
        particleCount: 90,
        spread: 75,
        origin: { y: 0.62 },
        colors: ['#58CC02', '#FFC800', '#1CB0F6', '#CE82FF', '#FF9600'],
      });
      onComplete({ accuracy, xpEarned: earned, correctCount, totalCount: items.length });
    } else {
      setIndex((i) => i + 1);
    }
  };

  // Keyboard shortcuts for desktop learners (BUG #1 fixed: handles disabled input focus!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (finished || !current) return;
      const target = e.target as HTMLElement | null;
      const isTyping = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (e.key === 'Enter') {
        if (feedback !== 'idle') {
          e.preventDefault();
          handleNext();
        } else if (canCheck) {
          e.preventDefault();
          handleCheck();
        }
        return;
      }

      if (isTyping) return;

      if (['1', '2', '3', '4'].includes(e.key) && feedback === 'idle' && current.options) {
        const idx = Number(e.key) - 1;
        if (current.options[idx]) {
          handleCheck(current.options[idx]);
        }
      }
      if ((e.key === 'r' || e.key === 'R') && current.audioText) {
        speakText(current.audioText, {
          audioUrl: current.audioUrl,
          accent: current.audioAccent || progress.settings.accent,
          rate: speechRate,
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, current, feedback, canCheck, speechRate, progress.settings.accent, progress.settings.soundEnabled, index, correctCount]);

  const handleToggleDialogue = () => {
    if (!current?.audioLines) return;
    if (isPlayingDialogue) {
      stopSpeech();
      setIsPlayingDialogue(false);
      setActiveLineIdx(-1);
      return;
    }
    setIsPlayingDialogue(true);
    playDialogue(current.audioLines, {
      labId: current.audioLabId,
      accent: current.audioAccent || progress.settings.accent,
      rate: speechRate,
      onLineChange: (lineIdx) => setActiveLineIdx(lineIdx),
      onComplete: () => {
        setIsPlayingDialogue(false);
        setActiveLineIdx(-1);
      },
    });
  };

  if (finished) {
    const accuracy = Math.round((correctCount / Math.max(1, items.length)) * 100);
    const bonus = accuracy === 100 ? 15 : accuracy >= 80 ? 8 : 0;
    const totalXp = xpReward + bonus;
    const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
    const ss = String(elapsedSec % 60).padStart(2, '0');
    const headline =
      accuracy === 100
        ? '全对通关，太强了！'
        : accuracy >= 80
          ? '表现出色，手感在线！'
          : accuracy >= 60
            ? '稳步进步，继续冲！'
            : '热身完成，错题已归档！';
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#FFFFFF] p-6">
        <div className="animate-pop w-full max-w-md text-center">
          <div className="flex justify-center">
            <OwlMascot mood={accuracy >= 60 ? 'cheer' : 'study'} size={126} className="animate-float" />
          </div>
          <h2 className="mt-4 text-3xl font-black tracking-tight text-[#1E293B]">{headline}</h2>
          <p className="mt-1.5 text-sm font-bold text-[#64748B]">{title}</p>

          <div className="mt-8 grid grid-cols-4 divide-x divide-[#E2E8F0] border-y border-[#E2E8F0] py-4">
            <div className="px-1">
              <div className="text-[11px] font-bold text-[#94A3B8]">经验</div>
              <div className="mt-1 flex items-center justify-center gap-0.5 text-xl font-black tabular-nums text-[#D97706]">
                <Zap className="h-4 w-4 fill-[#FFC800] text-[#FF9600]" />+{totalXp}
              </div>
            </div>
            <div className="px-1">
              <div className="text-[11px] font-bold text-[#94A3B8]">正确率</div>
              <div className="mt-1 text-xl font-black tabular-nums text-[#46A302]">{accuracy}%</div>
            </div>
            <div className="px-1">
              <div className="text-[11px] font-bold text-[#94A3B8]">用时</div>
              <div className="mt-1 text-xl font-black tabular-nums text-[#1899D6]">{mm}:{ss}</div>
            </div>
            <div className="px-1">
              <div className="text-[11px] font-bold text-[#94A3B8]">最高连对</div>
              <div className="mt-1 text-xl font-black tabular-nums text-[#EA580C]">{maxCombo}</div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-[#64748B]">
            <span>答对 {correctCount} / {items.length} 题</span>
            {bonus > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 font-extrabold text-[#B45309]">
                <Sparkles className="h-3 w-3" /> 高分奖励 +{bonus} XP
              </span>
            )}
          </div>

          <div className="mt-8 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                startedAtRef.current = Date.now();
                setIndex(0);
                setCorrectCount(0);
                setCombo(0);
                setMaxCombo(0);
                setFinished(false);
              }}
              className="duo-btn duo-btn-outline flex-1 py-3.5 text-sm"
            >
              <RotateCcw className="h-4 w-4" /> 再刷一遍
            </button>
            <button
              type="button"
              onClick={onExit}
              className="duo-btn duo-btn-green flex-[1.5] py-3.5 text-base"
            >
              返回继续学习
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!current) return null;

  const isTextInputKind =
    current.kind === 'vocab-spell' ||
    current.kind === 'listening-gap' ||
    current.kind === 'reading-gap';
  const targetVocabWord =
    current.wordRef?.w ||
    (current.kind === 'vocab-en2cn' ? current.prompt : current.kind === 'vocab-mcq' || current.kind === 'vocab-spell' ? current.answer : '');
  const hasRootBreakdown = Boolean(
    targetVocabWord &&
      analyzeMorphemes(targetVocabWord).length > 0 &&
      (current.kind === 'vocab-en2cn' || current.kind === 'vocab-listen' || current.kind === 'vocab-mcq' || current.kind === 'vocab-spell'),
  );
  const spellingDiff =
    feedback === 'wrong' && isTextInputKind
      ? computeSpellingDiff(typedAnswer, current.answer)
      : [];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#FFFFFF]">
      {/* Top Bar */}
      <header className="pt-safe shrink-0 border-b-2 border-[#F0F0F0] bg-white px-4 py-3">
        <div className="mx-auto flex max-w-4xl items-center gap-3 md:gap-4">
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onExit();
            }}
            aria-label="退出练习"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#AFAFAF] transition hover:bg-[#F3F4F6] hover:text-[#3C3C3C]"
          >
            <X className="h-6 w-6 stroke-[2.8]" />
          </button>

          <div className="relative h-4 flex-1 overflow-hidden rounded-full bg-[#E5E5E5]">
            <div
              className="h-full rounded-full bg-[#58CC02] transition-all duration-300"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            >
              <div className="mx-2 mt-1 h-1 rounded-full bg-white/35" />
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 text-sm font-black">
            {combo >= 2 && (
              <span
                key={combo}
                className="animate-combo-pop hidden items-center gap-1 rounded-full bg-[#FFF0D1] px-2.5 py-1 text-xs font-black text-[#EA580C] sm:inline-flex"
              >
                🔥 {combo} 连对
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E7FAD6] px-2.5 py-1 text-xs font-black text-[#3B8800]" title="无限畅练，答错不扣体力">
              <InfinityIcon className="h-4 w-4 stroke-[2.8]" /> 无限
            </span>
          </div>
        </div>
      </header>

      {/* Main Exercise Area */}
      <main className="flex-1 overflow-y-auto px-4 pb-52 pt-5 md:pb-44 md:pt-8">
        <div className="mx-auto max-w-3xl">
          <div key={current.id} className="animate-pop">
              {/* Badge & Title */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-black ${
                      current.isDue
                        ? 'bg-[#FEF3C7] text-[#B45309]'
                        : 'bg-[#EBF7FF] text-[#1899D6]'
                    }`}
                  >
                    {current.badge}
                  </span>
                  {current.sourceLabel && (
                    <span className="text-xs font-bold text-[#94A3B8]">{current.sourceLabel}</span>
                  )}
                </div>
                <span className="text-xs font-extrabold text-[#AFAFAF]">
                  {index + 1} / {items.length}
                </span>
              </div>

              {/* Listening Multi-Speaker Neural MP3 Player (or Full-Section Open Bank MP3) */}
              {(current.audioLines || current.audioUrl) && (current.kind === 'listening-mcq' || current.kind === 'listening-gap') && (
                <div className="duo-card mb-5 border-[#BBE7FF] bg-[#F4FBFF] p-4">
                  {current.audioUrl && (
                    <div className="mb-3">
                      <div className="mb-1 text-[11px] font-black text-[#0369A1]">
                        完整原音播放器（支持拖动进度条与暂停）
                      </div>
                      <audio controls preload="metadata" src={current.audioUrl} className="h-9 w-full" />
                    </div>
                  )}
                  {current.audioLines && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleToggleDialogue}
                            className={`duo-btn px-4 py-2.5 text-sm ${
                              isPlayingDialogue ? 'duo-btn-red' : 'duo-btn-blue'
                            }`}
                          >
                            {isPlayingDialogue ? (
                              <>
                                <Square className="h-4 w-4 fill-white" /> 停止播放
                              </>
                            ) : (
                              <>
                                <Play className="h-4 w-4 fill-white" /> {current.audioUrl ? 'TTS 逐句朗读' : '播放真人录音'}
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSpeechRate((r) => (r < 0.85 ? 1.0 : 0.78))}
                            className={`duo-btn px-3 py-2.5 text-xs ${
                              speechRate < 0.85 ? 'duo-btn-amber' : 'duo-btn-outline'
                            }`}
                          >
                            <Turtle className="h-4 w-4" /> {speechRate < 0.85 ? '0.78x 慢速' : '常速'}
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg border border-[#BBE7FF] bg-white px-2 py-1 text-[11px] font-black text-[#1899D6]">
                            {current.audioAccent === 'en-GB' ? '英音 UK' : '美音 US'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowTranscript((v) => !v)}
                            className="rounded-lg border border-[#E5E5E5] bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#555555] hover:bg-[#F7F7F7]"
                          >
                            {showTranscript ? '隐藏原文' : '查看原文'}
                          </button>
                        </div>
                      </div>

                      {showTranscript && (
                        <div className="mt-3 max-h-56 space-y-2 overflow-y-auto rounded-xl border border-[#DDF4FF] bg-white p-3">
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => setShowTranslation((v) => !v)}
                              className="text-[11px] font-extrabold text-[#1899D6] hover:underline"
                            >
                              {showTranslation ? '隐藏中文译文' : '显示中文译文'}
                            </button>
                          </div>
                          {current.audioLines.map((line, li) => (
                            <div
                              key={li}
                              onClick={() => {
                                setActiveLineIdx(li);
                                setIsPlayingDialogue(true);
                                playListeningLine(current.audioLabId, li, line.text, {
                                  accent: current.audioAccent || progress.settings.accent,
                                  rate: speechRate,
                                  role: line.role,
                                  onEnd: () => {
                                    setActiveLineIdx(-1);
                                    setIsPlayingDialogue(false);
                                  },
                                });
                              }}
                              className={`cursor-pointer rounded-xl px-3 py-2 text-sm transition ${
                                activeLineIdx === li
                                  ? 'bg-[#DDF4FF] ring-2 ring-[#1CB0F6]'
                                  : 'hover:bg-[#F7F9FA]'
                              }`}
                            >
                              <span className="mr-1.5 font-black text-[#1899D6]">{line.speaker}:</span>
                              <span className="font-semibold text-[#3C3C3C]">{line.text}</span>
                              {showTranslation && line.cn && (
                                <p className="mt-0.5 text-xs font-medium text-[#777777]">{line.cn}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Reading Passage Viewer with exact evidence-sentence highlight */}
              {current.passage && (
                <div className="duo-card mb-5 overflow-hidden border-[#E5D4FF] bg-[#FBF8FF]">
                  <button
                    type="button"
                    onClick={() => setShowPassageMobile((v) => !v)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left"
                  >
                    <span className="flex items-center gap-2 text-sm font-black text-[#6E32B8]">
                      <BookOpen className="h-4 w-4" />
                      原文：{current.passage.title}
                    </span>
                    {showPassageMobile ? (
                      <ChevronUp className="h-4 w-4 text-[#6E32B8]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#6E32B8]" />
                    )}
                  </button>
                  {showPassageMobile && (
                    <div className="max-h-60 space-y-2.5 overflow-y-auto border-t border-[#E5D4FF] bg-white px-4 py-3 text-sm leading-relaxed text-[#333333]">
                      {current.passage.paragraphs.map((p) => {
                        const isEvidencePara = feedback !== 'idle' && current.highlightParagraph === p.label;
                        return (
                          <p
                            key={p.label}
                            className={`rounded-lg px-2.5 py-1.5 transition ${
                              isEvidencePara ? 'bg-[#FFF9D6] ring-2 ring-[#FFC800]' : ''
                            }`}
                          >
                            <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#F4E8FF] text-xs font-black text-[#7E3AF2]">
                              {p.label}
                            </span>
                            {renderHighlightedParagraph(p.text, current.highlightQuote, isEvidencePara)}
                          </p>
                        );
                      })}
                      {current.passage.glossary && current.passage.glossary.length > 0 && (
                        <div className="border-t border-[#F0F0F0] pt-2">
                          <div className="mb-1.5 text-[11px] font-black text-[#888888]">点击生词看释义：</div>
                          <div className="flex flex-wrap gap-1.5">
                            {current.passage.glossary.map((g) => (
                              <button
                                key={g.word}
                                type="button"
                                onClick={() => {
                                  setActiveGloss(activeGloss?.word === g.word ? null : g);
                                  speakText(g.word, { accent: progress.settings.accent, rate: 0.96 });
                                }}
                                className={`rounded-lg px-2 py-1 text-xs font-bold transition ${
                                  activeGloss?.word === g.word
                                    ? 'bg-[#7E3AF2] text-white'
                                    : 'bg-[#F4E8FF] text-[#6E32B8] hover:bg-[#EAD4FF]'
                                }`}
                              >
                                {g.word}
                              </button>
                            ))}
                          </div>
                          {activeGloss && (
                            <div className="mt-2 rounded-lg bg-[#FFF8DC] px-3 py-1.5 text-xs font-bold text-[#5C3D00]">
                              <span className="font-black">{activeGloss.word}</span>{' '}
                              <span className="opacity-75">({activeGloss.pos})</span>：{activeGloss.meaning}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Prompt Heading */}
              <div className="mb-5">
                {feedback === 'idle' && current.kind === 'vocab-en2cn' && hasRootBreakdown && targetVocabWord && (
                  <div className="mb-3">
                    {showRootHint ? (
                      <MorphemeCard word={targetVocabWord} compact />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowRootHint(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#BEF264] bg-[#F4FDE8] px-3 py-1 text-xs font-extrabold text-[#2D6A00] transition hover:bg-[#E7FAD6]"
                      >
                        🧩 不认识？点我看词根词缀拆解
                      </button>
                    )}
                  </div>
                )}
                {current.kind === 'vocab-listen' ? (
                  <div className="flex flex-col items-center gap-4 py-4">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          speakText(current.audioText || '', {
                            audioUrl: current.audioUrl,
                            accent: current.audioAccent || progress.settings.accent,
                            rate: progress.settings.speechRate,
                          })
                        }
                        className="duo-btn duo-btn-blue h-20 w-20 rounded-3xl"
                        aria-label="播放单词发音"
                      >
                        <Volume2 className="h-9 w-9" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          speakText(current.audioText || '', {
                            audioUrl: current.audioUrl,
                            accent: current.audioAccent || progress.settings.accent,
                            rate: 0.72,
                          })
                        }
                        className="duo-btn duo-btn-outline h-14 w-14 rounded-2xl"
                        aria-label="慢速播放"
                      >
                        <Turtle className="h-6 w-6 text-[#1899D6]" />
                      </button>
                    </div>
                    <h2 className="text-center text-lg font-extrabold text-[#3C3C3C]">{current.prompt}</h2>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-xl font-black leading-snug text-[#2B2B2B] md:text-2xl">
                        {current.prompt}
                      </h2>
                      {current.promptSub && (
                        <p className="mt-1 text-sm font-bold text-[#777777]">{current.promptSub}</p>
                      )}
                      {current.blankSentence && (
                        <div className="mt-4 rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F9FA] p-4 text-lg font-extrabold leading-relaxed text-[#2B2B2B]">
                          {current.blankSentence.split('____').map((part, i, arr) => (
                            <span key={i}>
                              {part}
                              {i < arr.length - 1 && (
                                <span
                                  className={`mx-1 inline-block min-w-[84px] border-b-4 px-2 text-center ${
                                    selectedOption
                                      ? 'border-[#1CB0F6] text-[#1899D6]'
                                      : 'border-[#AFAFAF] text-transparent'
                                  }`}
                                >
                                  {selectedOption || 'word'}
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    {current.audioText && !current.audioLines && (
                      <button
                        type="button"
                        onClick={() =>
                          speakText(current.audioText!, {
                            audioUrl: current.audioUrl,
                            accent: current.audioAccent || progress.settings.accent,
                            rate: progress.settings.speechRate,
                          })
                        }
                        aria-label="朗读发音"
                        className="duo-btn duo-btn-blue h-12 w-12 shrink-0 rounded-2xl"
                      >
                        <Volume2 className="h-5 w-5" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Exercise Body by Kind */}
              <div key={shakeKey} className={feedback === 'wrong' || wrongPairFlash ? 'animate-shake' : ''}>
                {/* Multiple Choice */}
                {current.options && (
                  <div
                    className={`grid gap-3 ${
                      current.kind === 'reading-tfng' ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'
                    }`}
                  >
                    {current.options.map((opt, idx) => {
                      const isSelected = selectedOption === opt;
                      const isCorrectOpt = feedback !== 'idle' && opt === current.answer;
                      const isWrongSelected = feedback === 'wrong' && isSelected && opt !== current.answer;
                      return (
                        <button
                          key={`${opt}-${idx}`}
                          type="button"
                          aria-pressed={isSelected}
                          disabled={feedback !== 'idle'}
                          onClick={() => {
                            if (feedback !== 'idle') return;
                            handleCheck(opt);
                          }}
                          className={`duo-option flex min-h-[56px] items-center gap-3 px-4 py-3.5 text-left font-bold ${
                            isCorrectOpt
                              ? 'duo-option-correct animate-correct-pulse'
                              : isWrongSelected
                                ? 'duo-option-wrong'
                                : isSelected
                                  ? 'duo-option-selected'
                                  : 'text-[#3C3C3C]'
                          }`}
                        >
                          <span className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-current/25 text-xs font-black opacity-70 sm:flex">
                            {idx + 1}
                          </span>
                          <span className="text-[15px] leading-snug">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Spelling / Gap Input */}
                {isTextInputKind && (
                  <div className="space-y-3">
                    <input
                      ref={inputRef}
                      type="text"
                      value={typedAnswer}
                      readOnly={feedback !== 'idle'}
                      onChange={(e) => setTypedAnswer(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (feedback !== 'idle') handleNext();
                          else if (canCheck) handleCheck();
                        }
                      }}
                      placeholder={
                        current.kind === 'vocab-spell' ? '输入英文单词拼写…' : '输入听到的数字或单词…'
                      }
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      className={`w-full rounded-2xl border-2 px-5 py-4 text-lg font-extrabold outline-none transition ${
                        feedback === 'correct'
                          ? 'border-[#58CC02] bg-[#E7FAD6] text-[#3B8800]'
                          : feedback === 'wrong'
                            ? 'border-[#FF4B4B] bg-[#FFF0F0] text-[#C81E1E]'
                            : 'border-[#E5E5E5] bg-[#F7F9FA] text-[#2B2B2B] focus:border-[#1CB0F6] focus:bg-white'
                      }`}
                    />
                    {current.hint && (
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setShowHint(true)}
                          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FF9600] hover:underline"
                        >
                          <Lightbulb className="h-4 w-4" /> {showHint ? current.hint : '需要一点拼写提示？'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Sentence Word-Bank Builder */}
                {current.kind === 'sentence-build' && current.tokens && (
                  <div className="space-y-5">
                    <div className="min-h-[84px] rounded-2xl border-2 border-dashed border-[#D1D5DB] bg-[#FAFAFA] p-3">
                      {builtTokens.length === 0 ? (
                        <p className="py-4 text-center text-sm font-bold text-[#AFAFAF]">
                          依次点击下方词块拼出句子
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {builtTokens.map((tok, i) => (
                            <button
                              key={`${tok}-${i}`}
                              type="button"
                              disabled={feedback !== 'idle'}
                              onClick={() => {
                                setBuiltTokens((prev) => prev.filter((_, idx2) => idx2 !== i));
                                playSfx('click', progress.settings.soundEnabled);
                              }}
                              className="duo-option border-[#84D8FF] bg-[#EBF7FF] px-3.5 py-2 text-sm font-extrabold text-[#1899D6]"
                            >
                              {tok}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {builtTokens.length > 0 && feedback === 'idle' && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setBuiltTokens([])}
                          className="inline-flex items-center gap-1 text-xs font-extrabold text-[#999999] hover:text-[#FF4B4B]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> 清空重拼
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap justify-center gap-2">
                      {current.tokens.map((tok, idx) => {
                        const usedCount = builtTokens.filter((t) => t === tok).length;
                        const totalCount = current.tokens!.slice(0, idx + 1).filter((t) => t === tok).length;
                        const isUsed = totalCount <= usedCount;
                        return (
                          <button
                            key={`${tok}-${idx}`}
                            type="button"
                            disabled={isUsed || feedback !== 'idle'}
                            onClick={() => {
                              setBuiltTokens((prev) => [...prev, tok]);
                              playSfx('click', progress.settings.soundEnabled);
                            }}
                            className={`duo-option px-3.5 py-2.5 text-sm font-extrabold transition ${
                              isUsed
                                ? 'cursor-default border-[#E5E5E5] bg-[#E5E5E5] text-transparent shadow-none'
                                : 'text-[#2B2B2B]'
                            }`}
                          >
                            {tok}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Matching Pairs Game (race guard added!) */}
                {current.kind === 'match-pairs' && current.pairs && (
                  <div className="grid grid-cols-2 gap-3 sm:gap-4">
                    <div className="space-y-2.5">
                      {current.pairs.map((pair) => {
                        const isMatched = matchedIds.includes(pair.id);
                        const isSel = selectedLeft === pair.id;
                        return (
                          <button
                            key={`L-${pair.id}`}
                            type="button"
                            disabled={isMatched || wrongPairFlash}
                            onClick={() => {
                              setSelectedLeft(pair.id);
                              speakText(pair.left, { accent: progress.settings.accent, rate: 0.98 });
                            }}
                            className={`duo-option flex min-h-[58px] w-full items-center justify-center px-3 py-2 text-center text-sm font-extrabold ${
                              isMatched
                                ? 'duo-option-correct opacity-65'
                                : isSel
                                  ? 'duo-option-selected'
                                  : 'text-[#2B2B2B]'
                            }`}
                          >
                            {pair.left}
                          </button>
                        );
                      })}
                    </div>
                    <div className="space-y-2.5">
                      {shuffledRightPairs.map((pair) => {
                        const isMatched = matchedIds.includes(pair.id);
                        const isSel = selectedRight === pair.id;
                        return (
                          <button
                            key={`R-${pair.id}`}
                            type="button"
                            disabled={isMatched || wrongPairFlash}
                            onClick={() => setSelectedRight(pair.id)}
                            className={`duo-option flex min-h-[58px] w-full flex-col items-center justify-center px-3 py-2 text-center text-sm font-bold ${
                              isMatched
                                ? 'duo-option-correct opacity-65'
                                : isSel
                                  ? 'duo-option-selected'
                                  : 'text-[#3C3C3C]'
                            }`}
                          >
                            <span>{pair.right}</span>
                            {pair.note && !isMatched && (
                              <span className="text-[10px] font-bold text-[#999999]">{pair.note}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
        </div>
      </main>

      {/* Bottom Docked Instant Feedback Drawer */}
      <footer
          aria-live="polite"
          className={`pb-safe fixed inset-x-0 bottom-0 z-50 border-t-2 px-4 py-4 transition-colors duration-200 ${
            feedback === 'correct'
              ? 'animate-slide-up border-[#A8F07A] bg-[#D7FFB8]'
              : feedback === 'wrong'
                ? 'animate-slide-up border-[#FFB8BA] bg-[#FFDFE0]'
                : 'border-[#E5E5E5] bg-white'
          }`}
        >
          <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {feedback === 'idle' ? (
              isInstantChoice ? (
                <div className="flex w-full items-center justify-center py-2 text-center text-xs font-extrabold text-[#9A9A9A] sm:justify-between sm:text-sm">
                  <span>点击选项即刻判分，无需二次确认</span>
                  <span className="hidden text-xs font-bold text-[#AFAFAF] sm:inline">
                    快捷键：1–4 直接作答 · R 重播发音
                  </span>
                </div>
              ) : (
                <>
                  <div className="hidden text-xs font-bold text-[#AFAFAF] sm:block">
                    {subtitle || '快捷键：Enter 检查/继续 · R 重播发音'}
                  </div>
                  <button
                    type="button"
                    disabled={!canCheck}
                    onClick={() => handleCheck()}
                    className="duo-btn duo-btn-green w-full px-10 py-3.5 text-base sm:w-auto"
                  >
                    检查答案
                  </button>
                </>
              )
            ) : (
              <>
                <div className="flex min-w-0 items-start gap-3">
                  <div className="relative mt-0.5 hidden shrink-0 sm:block">
                    <OwlMascot mood={feedback === 'correct' ? 'cheer' : 'sad'} size={46} />
                  </div>
                  <div
                    className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white sm:hidden ${
                      feedback === 'correct' ? 'text-[#58CC02]' : 'text-[#FF4B4B]'
                    }`}
                  >
                    {feedback === 'correct' ? (
                      <CheckCircle2 className="h-6 w-6 stroke-[2.8]" />
                    ) : (
                      <XCircle className="h-6 w-6 stroke-[2.8]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`text-lg font-black ${
                        feedback === 'correct' ? 'text-[#3B8800]' : 'text-[#C81E1E]'
                      }`}
                    >
                      {feedback === 'correct'
                        ? combo >= 3
                          ? `太稳了！已连续答对 ${combo} 题！`
                          : '答对了！干得漂亮！'
                        : '差一点！正确答案是：'}
                    </div>
                    {feedback === 'wrong' && (
                      <div className="mt-0.5 text-sm font-black text-[#A31414]">
                        {current.answer}
                      </div>
                    )}
                    {feedback === 'wrong' && spellingDiff.length > 0 && spellingDiff.length <= 24 && (
                      <div className="mt-1.5 flex flex-wrap gap-0.5">
                        {spellingDiff.map((cell, ci) => (
                          <span
                            key={ci}
                            className={`inline-flex h-6 min-w-[18px] items-center justify-center rounded px-1 font-mono text-xs font-black ${
                              cell.status === 'ok'
                                ? 'bg-[#D7FFB8] text-[#3B8800]'
                                : cell.status === 'missing'
                                  ? 'bg-[#FFF0B3] text-[#8A6D00] underline'
                                  : 'bg-[#FFB8BA] text-[#A31414] line-through'
                            }`}
                          >
                            {cell.char}
                          </span>
                        ))}
                      </div>
                    )}
                    <p
                      className={`mt-1 whitespace-pre-line text-xs font-bold leading-relaxed sm:text-sm ${
                        feedback === 'correct' ? 'text-[#3B8800]/90' : 'text-[#9F1239]/90'
                      }`}
                    >
                      {current.explanation}
                    </p>
                    {feedback === 'wrong' && hasRootBreakdown && targetVocabWord && (
                      <div className="mt-2">
                        <MorphemeCard word={targetVocabWord} compact />
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleNext}
                  className={`duo-btn w-full shrink-0 px-10 py-3.5 text-base sm:w-auto ${
                    feedback === 'correct' ? 'duo-btn-green' : 'duo-btn-red'
                  }`}
                >
                  {index + 1 >= items.length ? '查看成绩' : '继续'}
                </button>
              </>
            )}
          </div>
        </footer>
    </div>
  );
}
