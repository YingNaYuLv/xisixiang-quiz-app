import React from 'react';
import { BookOpenCheck, BookmarkCheck, CalendarCheck2, UserRound } from 'lucide-react';
import type { MainTab } from '../types/quiz';

interface BottomNavProps {
  activeTab: MainTab;
  onChange: (tab: MainTab) => void;
  wrongCount: number;
}

const TABS: Array<{ id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'plan', label: '计划', icon: CalendarCheck2 },
  { id: 'practice', label: '刷题', icon: BookOpenCheck },
  { id: 'collection', label: '错题收藏', icon: BookmarkCheck },
  { id: 'profile', label: '我的', icon: UserRound },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onChange, wrongCount }) => {
  return (
    <nav
      aria-label="主导航"
      className="safe-bottom-nav fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#141C24]/95"
    >
      <div className="mx-auto flex max-w-lg items-center justify-around px-2 pt-2">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              className={`relative flex min-h-[48px] min-w-[68px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 transition-colors active:scale-95 ${
                active
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
              }`}
            >
              <div className="relative">
                <Icon className="h-[22px] w-[22px]" />
                {id === 'collection' && wrongCount > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white tabular-nums">
                    {wrongCount > 99 ? '99+' : wrongCount}
                  </span>
                )}
              </div>
              <span className={`text-[11px] leading-tight ${active ? 'font-semibold' : 'font-medium'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
