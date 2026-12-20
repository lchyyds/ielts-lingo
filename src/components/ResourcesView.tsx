import { useState } from 'react';
import { Check, ExternalLink, Globe } from 'lucide-react';
import { FREE_RESOURCES } from '../data/resources';
import { FreeResource } from '../types';

const CATEGORIES: ('全部' | FreeResource['category'])[] = [
  '全部',
  '官方真题',
  '听力阅读',
  '词库资源',
  '高分策略',
];

export function ResourcesView() {
  const [cat, setCat] = useState<'全部' | FreeResource['category']>('全部');
  const filtered = cat === '全部' ? FREE_RESOURCES : FREE_RESOURCES.filter((r) => r.category === cat);

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pb-24 pt-4 md:pb-12 md:pt-6">
      <div className="duo-card bg-gradient-to-r from-[#FFF5CC] to-[#FFFFFF] p-5">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FFC800] px-2.5 py-0.5 text-[11px] font-black text-[#5C3D00]">
          <Globe className="h-3 w-3" /> 精选免费雅思资源
        </span>
        <h1 className="mt-1.5 text-xl font-black text-[#2B2B2B] md:text-2xl">
          官方模拟题 + 开源词库 + 名师免费站点
        </h1>
        <p className="mt-0.5 text-xs font-bold text-[#666666] md:text-sm">
          平时在本 App 做碎片化闯关强化，考前可搭配下方官方免费资源进行全真限时模考。
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={`rounded-xl border-2 px-3.5 py-1.5 text-xs font-extrabold transition ${
              cat === c
                ? 'border-[#FFC800] bg-[#FFF5CC] text-[#5C3D00]'
                : 'border-[#E5E5E5] bg-white text-[#555555] hover:bg-[#F7F9FA]'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filtered.map((res) => (
          <article key={res.id} className="duo-card flex flex-col justify-between p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-bold text-[#64748B]">
                  {res.category}
                </span>
                <span className="rounded-full bg-[#E7FAD6] px-2.5 py-0.5 text-[11px] font-black text-[#3B8800]">
                  {res.badge}
                </span>
              </div>
              <h2 className="mt-2.5 text-base font-black text-[#2B2B2B]">{res.title}</h2>
              <p className="mt-1.5 text-sm font-semibold leading-relaxed text-[#555555]">
                {res.description}
              </p>
              <ul className="mt-3 space-y-1">
                {res.highlights.map((h) => (
                  <li key={h} className="flex items-center gap-1.5 text-xs font-bold text-[#46A302]">
                    <Check className="h-3.5 w-3.5 shrink-0 stroke-[3]" /> {h}
                  </li>
                ))}
              </ul>
            </div>

            <a
              href={res.url}
              target="_blank"
              rel="noopener noreferrer"
              className="duo-btn duo-btn-outline mt-4 w-full py-2.5 text-xs"
            >
              前往网站 <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </article>
        ))}
      </div>
    </div>
  );
}
