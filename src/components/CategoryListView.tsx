import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { CATEGORY_LABELS } from '../lib/utils';
import { PageRoute, Post, PostCategory } from '../types';
import { PostCard } from './PostCard';

interface CategoryListViewProps {
  category: PostCategory;
  posts: Post[];
  bookmarkedIds: Set<string>;
  onOpenPost: (post: Post) => void;
  onToggleBookmark: (post: Post) => void;
  onNavigate: (route: PageRoute) => void;
}

const SECTION_DESCRIPTIONS: Record<PostCategory, string> = {
  article:
    'Авторские статьи и эссе о внимании, культуре, устройстве повседневной жизни и личном опыте.',
  story:
    'Художественные и жизненные рассказы о людях, дорогах, случайных встречах и тонких переживаниях.',
  philosophy:
    'Размышления о времени, искренности, смысле существования, человеческой психологии и внутренних опорах.',
};

export function CategoryListView({
  category,
  posts,
  bookmarkedIds,
  onOpenPost,
  onToggleBookmark,
  onNavigate,
}: CategoryListViewProps) {
  const [queryText, setQueryText] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'popular'>('newest');

  const items = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = posts.filter((p) => {
      if (p.category !== category) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'popular') {
      return [...list].sort((a, b) => b.likesCount - a.likesCount);
    }
    return list;
  }, [posts, category, queryText, sortBy]);

  return (
    <div className="py-10 sm:py-14 space-y-10">
      <div className="space-y-4 border-b border-stone-200 dark:border-stone-800 pb-8">
        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="hover:text-[#141413] dark:hover:text-[#ECECE8] cursor-pointer"
          >
            Главная
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-[#141413] dark:text-[#ECECE8]">
            {CATEGORY_LABELS[category]}
          </span>
        </div>

        <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#141413] dark:text-[#ECECE8] [text-wrap:balance]">
          {CATEGORY_LABELS[category]}
        </h1>

        <p className="text-base text-stone-600 dark:text-stone-400 max-w-2xl leading-relaxed">
          {SECTION_DESCRIPTIONS[category]}
        </p>

        {/* Sub-toolbar: Category switcher + Search + Sort */}
        <div className="pt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-stone-200/70 dark:bg-stone-800/80 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => onNavigate('articles')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                category === 'article'
                  ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-[#141413] dark:hover:text-[#ECECE8]'
              }`}
            >
              Статьи
            </button>
            <button
              type="button"
              onClick={() => onNavigate('stories')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                category === 'story'
                  ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-[#141413] dark:hover:text-[#ECECE8]'
              }`}
            >
              Рассказы
            </button>
            <button
              type="button"
              onClick={() => onNavigate('philosophy')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                category === 'philosophy'
                  ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-[#141413] dark:hover:text-[#ECECE8]'
              }`}
            >
              Философия
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
            <div className="relative sm:w-72">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Поиск в разделе..."
                className="w-full pl-10 pr-4 py-2 text-sm rounded-lg bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 focus:outline-none focus:border-[#1B4332] dark:focus:border-[#8BA89A]"
              />
            </div>

            <select
              aria-label="Сортировка материалов"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'popular')}
              className="px-3.5 py-2 text-sm rounded-lg bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 focus:outline-none focus:border-[#1B4332] dark:focus:border-[#8BA89A]"
            >
              <option value="newest">Сначала новые</option>
              <option value="popular">По откликам</option>
            </select>
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="py-16 text-center border border-stone-200 dark:border-stone-800 rounded-xl bg-white dark:bg-[#1A1B18] space-y-2">
          <p className="font-serif text-2xl">Материалов пока нет</p>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            {queryText
              ? 'По вашему запросу ничего не найдено.'
              : 'Новые публикации в этом разделе появятся совсем скоро.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {items.map((post) => (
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
    </div>
  );
}
