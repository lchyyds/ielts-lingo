import { Puzzle } from 'lucide-react';
import { analyzeMorphemes } from '../utils/morpheme';

interface MorphemeCardProps {
  word: string;
  compact?: boolean;
}

const KIND_STYLES = {
  prefix: { label: '前缀', bg: '#E0F2FE', fg: '#0369A1', border: '#BAE6FD' },
  root: { label: '词根', bg: '#E7FAD6', fg: '#2D6A00', border: '#BEF264' },
  suffix: { label: '后缀', bg: '#F4E8FF', fg: '#6E32B8', border: '#E9D5FF' },
} as const;

export function MorphemeCard({ word, compact = false }: MorphemeCardProps) {
  const parts = analyzeMorphemes(word);
  if (!parts.length) return null;

  return (
    <div
      className={`rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-left ${
        compact ? 'px-2.5 py-2' : 'px-3.5 py-2.5'
      }`}
    >
      <div className="mb-1.5 flex items-center gap-1 text-[10px] font-black text-[#64748B]">
        <Puzzle className="h-3 w-3 text-[#58CC02]" /> 词根词缀拆解
      </div>
      <div className="flex flex-wrap gap-1.5">
        {parts.map((p, i) => {
          const st = KIND_STYLES[p.kind];
          return (
            <span
              key={`${p.part}-${i}`}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-extrabold"
              style={{ backgroundColor: st.bg, color: st.fg, borderColor: st.border }}
            >
              <span className="opacity-70">{st.label}</span>
              <span className="font-mono font-black">{p.part}</span>
              <span>{p.meaning}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
