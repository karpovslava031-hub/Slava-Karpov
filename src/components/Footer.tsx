import { Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PageRoute } from '../types';

interface FooterProps {
  siteTitle: string;
  authorName: string;
  onNavigate: (route: PageRoute) => void;
}

export function Footer({ siteTitle, authorName, onNavigate }: FooterProps) {
  const { darkMode, toggleDarkMode, isAdmin } = useAuth();

  const go = (route: PageRoute) => {
    onNavigate(route);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="border-t border-stone-200 dark:border-stone-800 mt-20">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
        <div className="space-y-2 max-w-md">
          <p className="font-serif text-xl font-semibold text-[#141413] dark:text-[#ECECE8]">
            {siteTitle}
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
            Авторское пространство {authorName}. Литература, философия, жизненные наблюдения и открытый диалог с читателями.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-stone-600 dark:text-stone-400">
          <button
            type="button"
            onClick={() => go('articles')}
            className="hover:text-[#141413] dark:hover:text-[#ECECE8] transition-colors cursor-pointer whitespace-nowrap"
          >
            Статьи
          </button>
          <button
            type="button"
            onClick={() => go('stories')}
            className="hover:text-[#141413] dark:hover:text-[#ECECE8] transition-colors cursor-pointer whitespace-nowrap"
          >
            Рассказы
          </button>
          <button
            type="button"
            onClick={() => go('philosophy')}
            className="hover:text-[#141413] dark:hover:text-[#ECECE8] transition-colors cursor-pointer whitespace-nowrap"
          >
            Философия
          </button>
          <button
            type="button"
            onClick={() => go('discussions')}
            className="hover:text-[#141413] dark:hover:text-[#ECECE8] transition-colors cursor-pointer whitespace-nowrap"
          >
            Общение
          </button>
          <button
            type="button"
            onClick={() => go('links')}
            className="hover:text-[#141413] dark:hover:text-[#ECECE8] transition-colors cursor-pointer whitespace-nowrap"
          >
            Личные ссылки
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => go('admin')}
              className="text-[#1B4332] dark:text-[#8BA89A] hover:underline cursor-pointer whitespace-nowrap"
            >
              Студия автора
            </button>
          )}
          <button
            type="button"
            onClick={toggleDarkMode}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap"
            aria-label="Переключить тему оформления"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? 'Светлая бумага' : 'Тёмный вечер'}</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
