import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PageRoute } from '../types';
import { Avatar } from './ResilientImage';

interface HeaderProps {
  siteTitle: string;
  currentRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
}

export function Header({ siteTitle, currentRoute, onNavigate }: HeaderProps) {
  const { user, profile, unreadCount, signInWithGoogle } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { route: PageRoute; label: string }[] = [
    { route: 'home', label: 'Главная' },
    { route: 'articles', label: 'Статьи' },
    { route: 'stories', label: 'Рассказы' },
    { route: 'philosophy', label: 'Философия' },
    { route: 'discussions', label: 'Общение' },
  ];

  const handleNav = (route: PageRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F9F9F7]/95 dark:bg-[#111210]/95 backdrop-blur-sm border-b border-stone-200/80 dark:border-stone-800">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-serif text-2xl font-semibold tracking-tight text-[#141413] dark:text-[#ECECE8] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332] rounded"
        >
          {siteTitle}
        </button>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav
          aria-label="Основная навигация"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600 dark:text-stone-400"
        >
          {navItems.map((item) => {
            const active =
              currentRoute === item.route ||
              (currentRoute === 'topic' && item.route === 'discussions');
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer border-b ${
                  active
                    ? 'text-[#141413] dark:text-[#ECECE8] border-[#1B4332] dark:border-[#8BA89A]'
                    : 'border-transparent hover:text-[#141413] dark:hover:text-[#ECECE8] hover:border-stone-300 dark:hover:border-stone-700'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => handleNav('profile')}
              className="hidden sm:inline-flex items-center justify-center gap-2 pl-2 pr-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <Avatar
                src={profile?.avatarUrl || ''}
                name={profile?.displayName || user.displayName || 'Читатель'}
                size="xs"
              />
              <span>{unreadCount > 0 ? `Кабинет · ${unreadCount}` : 'Кабинет'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              Войти
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800 cursor-pointer"
            aria-label={mobileMenuOpen ? 'Закрыть меню' : 'Открыть меню'}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-stone-200 dark:border-stone-800 bg-[#F9F9F7] dark:bg-[#111210] px-5 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => handleNav(item.route)}
              className={`block w-full text-left py-2.5 px-3 rounded-lg text-sm font-medium transition-colors ${
                currentRoute === item.route
                  ? 'bg-stone-200/70 dark:bg-stone-800 text-[#141413] dark:text-[#ECECE8]'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-900'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleNav('links')}
            className={`block w-full text-left py-2.5 px-3 rounded-lg text-sm font-medium transition-colors ${
              currentRoute === 'links'
                ? 'bg-stone-200/70 dark:bg-stone-800 text-[#141413] dark:text-[#ECECE8]'
                : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-900'
            }`}
          >
            Личные ссылки
          </button>
          <div className="pt-2 border-t border-stone-200 dark:border-stone-800">
            {user ? (
              <button
                type="button"
                onClick={() => handleNav('profile')}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210]"
              >
                <Avatar
                  src={profile?.avatarUrl || ''}
                  name={profile?.displayName || user.displayName || 'Читатель'}
                  size="xs"
                />
                <span>{unreadCount > 0 ? `Кабинет · ${unreadCount}` : 'Кабинет'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  signInWithGoogle();
                }}
                className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210]"
              >
                Войти через Google
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
