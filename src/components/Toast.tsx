import React from 'react';
import { useApp } from '../context/AppContext';

export const Toast: React.FC = () => {
  const { toast } = useApp();
  if (!toast) return null;

  return (
    <div
      key={toast.id}
      className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+5.2rem)] z-[60] flex justify-center px-4"
    >
      <div className="animate-fade-in rounded-full bg-slate-900/90 px-4 py-2 text-[13px] font-medium text-white shadow-lg backdrop-blur-sm dark:bg-slate-100/95 dark:text-slate-900">
        {toast.text}
      </div>
    </div>
  );
};
