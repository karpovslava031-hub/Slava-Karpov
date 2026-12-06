import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { GENERATED_IMAGES } from '../data/starterContent';
import { PageRoute, Post, PostCategory, SiteSettings } from '../types';
import { PostCard } from './PostCard';
import { ResilientImage } from './ResilientImage';

interface HomeViewProps {
  settings: SiteSettings;
  posts: Post[];
  bookmarkedIds: Set<string>;
  onOpenPost: (post: Post) => void;
  onToggleBookmark: (post: Post) => void;
  onNavigate: (route: PageRoute) => void;
}

export function HomeView({
  settings,
  posts,
  bookmarkedIds,
  onOpenPost,
  onToggleBookmark,
  onNavigate,
}: HomeViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState<'all' | PostCategory>('all');

  const featuredPosts = useMemo(
    () => posts.filter((p) => p.featured).slice(0, 3),
    [posts]
  );

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      const matchesCat = searchCategory === 'all' || p.category === searchCategory;
      const matchesQuery =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [posts, searchQuery, searchCategory]);

  const isSearching = searchQuery.trim().length > 0 || searchCategory !== 'all';
  const leadPost = featuredPosts[0] || posts[0];
  const secondaryFeatured = featuredPosts.slice(1, 3);
  const recentPosts = posts.slice(0, 6);

  const categoryCounts = useMemo(() => {
    return {
      article: posts.filter((p) => p.category === 'article').length,
      story: posts.filter((p) => p.category === 'story').length,
      philosophy: posts.filter((p) => p.category === 'philosophy').length,
    };
  }, [posts]);

  return (
    <div className="space-y-16 sm:space-y-24 pb-8">
      {/* Split Hero Section */}
      <section className="pt-8 sm:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-8 py-2">
            <div className="space-y-5">
              <p className="text-xs tracking-[0.14em] uppercase text-stone-500 dark:text-stone-400">
                Авторский журнал · {settings.authorName}
              </p>

              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] font-semibold leading-[1.08] tracking-tight text-[#141413] dark:text-[#ECECE8] [text-wrap:balance]">
                {settings.heroGreeting}
              </h1>

              <p className="text-base sm:text-[17px] text-stone-600 dark:text-stone-400 leading-relaxed max-w-xl">
                {settings.siteSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('featured-section');
                  el?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <span>Читать публикации</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('links')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-lg border border-stone-300 dark:border-stone-700 text-[#141413] dark:text-[#ECECE8] hover:bg-stone-100 dark:hover:bg-stone-800/70 transition-colors cursor-pointer whitespace-nowrap"
              >
                Личные ссылки и контакты
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-[300px] sm:h-[380px] lg:h-full lg:min-h-[420px] rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800 bg-stone-100 dark:bg-stone-900">
              <ResilientImage
                src={GENERATED_IMAGES.heroDesk}
                alt="Письменный стол автора в мягком вечернем свете"
                fallbackTitle={settings.siteTitle}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width archival strip & search bar */}
        <div className="mt-10 pt-8 border-t border-stone-200 dark:border-stone-800 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm tabular-nums">
            <button
              type="button"
              onClick={() => onNavigate('articles')}
              className="text-left group cursor-pointer"
            >
              <span className="block text-xs text-stone-500 dark:text-stone-400">Статьи</span>
              <span className="font-serif text-2xl font-semibold text-[#141413] dark:text-[#ECECE8] group-hover:text-[#1B4332] dark:group-hover:text-[#8BA89A] transition-colors">
                {categoryCounts.article}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('stories')}
              className="text-left group cursor-pointer"
            >
              <span className="block text-xs text-stone-500 dark:text-stone-400">Рассказы</span>
              <span className="font-serif text-2xl font-semibold text-[#141413] dark:text-[#ECECE8] group-hover:text-[#1B4332] dark:group-hover:text-[#8BA89A] transition-colors">
                {categoryCounts.story}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('philosophy')}
              className="text-left group cursor-pointer"
            >
              <span className="block text-xs text-stone-500 dark:text-stone-400">Философия</span>
              <span className="font-serif text-2xl font-semibold text-[#141413] dark:text-[#ECECE8] group-hover:text-[#1B4332] dark:group-hover:text-[#8BA89A] transition-colors">
                {categoryCounts.philosophy}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('discussions')}
              className="text-left group cursor-pointer"
            >
              <span className="block text-xs text-stone-500 dark:text-stone-400">Дискуссии</span>
              <span className="font-serif text-2xl font-semibold text-[#1B4332] dark:text-[#8BA89A] group-hover:underline">
                Открыть
              </span>
            </button>
          </div>

          <div className="lg:col-span-5 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск по названию или теме..."
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 text-[#141413] dark:text-[#ECECE8] placeholder:text-stone-400 focus:outline-none focus:border-[#1B4332] dark:focus:border-[#8BA89A]"
              />
            </div>

            <select
              aria-label="Фильтр по разделу"
              value={searchCategory}
              onChange={(e) => setSearchCategory(e.target.value as 'all' | PostCategory)}
              className="px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 text-[#141413] dark:text-[#ECECE8] focus:outline-none focus:border-[#1B4332] dark:focus:border-[#8BA89A]"
            >
              <option value="all">Все разделы</option>
              <option value="article">Статьи</option>
              <option value="story">Рассказы</option>
              <option value="philosophy">Философия</option>
            </select>
          </div>
        </div>
      </section>

      {/* Search Results Mode */}
      {isSearching ? (
        <section className="space-y-8">
          <div className="flex items-baseline justify-between border-b border-stone-200 dark:border-stone-800 pb-4">
            <h2 className="font-serif text-3xl font-semibold">
              Результаты поиска ({filteredPosts.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchCategory('all');
              }}
              className="text-xs font-medium text-stone-500 hover:text-[#141413] dark:hover:text-[#ECECE8] cursor-pointer"
            >
              Сбросить фильтр
            </button>
          </div>

          {filteredPosts.length === 0 ? (
            <div className="py-16 text-center border border-stone-200 dark:border-stone-800 rounded-xl bg-white dark:bg-[#1A1B18] space-y-2">
              <p className="font-serif text-2xl">Ничего не найдено</p>
              <p className="text-sm text-stone-500 dark:text-stone-400">
                Попробуйте изменить запрос или выбрать другой раздел.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
              {filteredPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  isBookmarked={bookmarkedIds.has(post.id)}
                  onOpen={onOpenPost}
                  onToggleBookmark={onToggleBookmark}
                />
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Featured Section */}
          {leadPost && (
            <section id="featured-section" className="space-y-8">
              <div className="flex items-baseline justify-between border-b border-stone-200 dark:border-stone-800 pb-4">
                <h2 className="font-serif text-3xl font-semibold text-[#141413] dark:text-[#ECECE8]">
                  Избранные материалы
                </h2>
                <span className="text-xs text-stone-500 dark:text-stone-400">
                  Выбор автора
                </span>
              </div>

              <PostCard
                post={leadPost}
                variant="lead"
                isBookmarked={bookmarkedIds.has(leadPost.id)}
                onOpen={onOpenPost}
                onToggleBookmark={onToggleBookmark}
              />

              {secondaryFeatured.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
                  {secondaryFeatured.map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      isBookmarked={bookmarkedIds.has(post.id)}
                      onOpen={onOpenPost}
                      onToggleBookmark={onToggleBookmark}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Recent Publications */}
          {recentPosts.length > 0 && (
            <section className="space-y-8">
              <div className="flex items-baseline justify-between border-b border-stone-200 dark:border-stone-800 pb-4">
                <h2 className="font-serif text-3xl font-semibold text-[#141413] dark:text-[#ECECE8]">
                  Последние публикации
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('articles')}
                  className="text-xs font-medium text-[#1B4332] dark:text-[#8BA89A] hover:underline cursor-pointer"
                >
                  Все разделы
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {recentPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    isBookmarked={bookmarkedIds.has(post.id)}
                    onOpen={onOpenPost}
                    onToggleBookmark={onToggleBookmark}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Curatorial Author & Community Block */}
      <section className="border-t border-stone-200 dark:border-stone-800 pt-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-6 sm:p-10">
          <div className="lg:col-span-4">
            <div className="aspect-square max-w-[300px] mx-auto lg:mx-0 rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800 bg-stone-100 dark:bg-stone-900">
              <ResilientImage
                src={settings.authorAvatar || GENERATED_IMAGES.authorPortrait}
                alt={settings.authorName}
                fallbackTitle={settings.authorName}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-8 space-y-5">
            <p className="text-xs tracking-[0.14em] uppercase text-stone-500 dark:text-stone-400">
              Об авторе и идее площадки
            </p>
            <h2 className="font-serif text-3xl font-semibold text-[#141413] dark:text-[#ECECE8]">
              {settings.authorName}
            </h2>
            <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400 leading-relaxed">
              {settings.authorBio}
            </p>
            <p className="font-serif italic text-xl text-stone-700 dark:text-stone-300 leading-relaxed pt-1">
              «{settings.authorManifesto}»
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('discussions')}
                className="px-4 py-2.5 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] hover:opacity-90 transition-opacity cursor-pointer"
              >
                Перейти в раздел общения
              </button>
              <button
                type="button"
                onClick={() => onNavigate('links')}
                className="px-4 py-2.5 text-sm font-medium rounded-lg border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
              >
                Социальные сети и ссылки
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
