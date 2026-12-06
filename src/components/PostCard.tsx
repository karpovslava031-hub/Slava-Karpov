import { Bookmark, Heart, MessageSquare } from 'lucide-react';
import { CATEGORY_SHORT_LABELS, formatRuShortDate } from '../lib/utils';
import { Post } from '../types';
import { ResilientImage } from './ResilientImage';

interface PostCardProps {
  post: Post;
  isBookmarked?: boolean;
  onOpen: (post: Post) => void;
  onToggleBookmark?: (post: Post) => void;
  variant?: 'lead' | 'standard';
}

export function PostCard({
  post,
  isBookmarked = false,
  onOpen,
  onToggleBookmark,
  variant = 'standard',
}: PostCardProps) {
  if (variant === 'lead') {
    return (
      <article className="group grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white dark:bg-[#1A1B18] border border-stone-200/90 dark:border-stone-800 rounded-xl overflow-hidden transition-colors hover:border-stone-300 dark:hover:border-stone-700">
        <div
          onClick={() => onOpen(post)}
          className="lg:col-span-7 relative min-h-[260px] lg:min-h-[380px] overflow-hidden cursor-pointer bg-stone-100 dark:bg-stone-900"
        >
          <ResilientImage
            src={post.coverImage}
            alt={post.title}
            fallbackTitle={post.title}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
          />
        </div>

        <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 tabular-nums">
              <span className="font-medium text-[#1B4332] dark:text-[#8BA89A]">
                {CATEGORY_SHORT_LABELS[post.category]}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatRuShortDate(post.createdAt)}</span>
              <span aria-hidden="true">·</span>
              <span>{post.readingTimeMin} мин чтения</span>
            </div>

            <h3
              onClick={() => onOpen(post)}
              className="font-serif text-2xl sm:text-3xl font-semibold leading-tight text-[#141413] dark:text-[#ECECE8] cursor-pointer group-hover:text-[#1B4332] dark:group-hover:text-[#8BA89A] transition-colors [text-wrap:balance]"
            >
              {post.title}
            </h3>

            <p className="text-sm sm:text-[15px] text-stone-600 dark:text-stone-400 leading-relaxed line-clamp-4">
              {post.excerpt}
            </p>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-stone-200/80 dark:border-stone-800">
            <button
              type="button"
              onClick={() => onOpen(post)}
              className="text-sm font-medium text-[#1B4332] dark:text-[#8BA89A] hover:underline cursor-pointer"
            >
              Читать материал
            </button>

            <div className="flex items-center gap-4 text-xs text-stone-500 dark:text-stone-400 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Heart className="w-3.5 h-3.5" strokeWidth={1.6} />
                {post.likesCount}
              </span>
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.6} />
                {post.commentsCount}
              </span>
              {onToggleBookmark && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleBookmark(post);
                  }}
                  aria-label={isBookmarked ? 'Убрать из избранного' : 'Добавить в избранное'}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    isBookmarked
                      ? 'text-[#1B4332] dark:text-[#8BA89A]'
                      : 'text-stone-400 hover:text-stone-700 dark:hover:text-stone-200'
                  }`}
                >
                  <Bookmark
                    className="w-4 h-4"
                    strokeWidth={1.7}
                    fill={isBookmarked ? 'currentColor' : 'none'}
                  />
                </button>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col justify-between bg-white dark:bg-[#1A1B18] border border-stone-200/90 dark:border-stone-800 rounded-xl overflow-hidden transition-colors hover:border-stone-300 dark:hover:border-stone-700">
      <div>
        <div
          onClick={() => onOpen(post)}
          className="aspect-[4/3] w-full overflow-hidden cursor-pointer bg-stone-100 dark:bg-stone-900"
        >
          <ResilientImage
            src={post.coverImage}
            alt={post.title}
            fallbackTitle={post.title}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
          />
        </div>

        <div className="p-6 space-y-3">
          <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 tabular-nums">
            <span className="font-medium text-[#1B4332] dark:text-[#8BA89A]">
              {CATEGORY_SHORT_LABELS[post.category]}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatRuShortDate(post.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span>{post.readingTimeMin} мин</span>
          </div>

          <h3
            onClick={() => onOpen(post)}
            className="font-serif text-xl sm:text-2xl font-semibold leading-snug text-[#141413] dark:text-[#ECECE8] cursor-pointer group-hover:text-[#1B4332] dark:group-hover:text-[#8BA89A] transition-colors [text-wrap:balance]"
          >
            {post.title}
          </h3>

          <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed line-clamp-3">
            {post.excerpt}
          </p>
        </div>
      </div>

      <div className="px-6 py-4 border-t border-stone-100 dark:border-stone-800/80 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400 tabular-nums">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1">
            <Heart className="w-3.5 h-3.5" strokeWidth={1.6} />
            {post.likesCount}
          </span>
          <span className="inline-flex items-center gap-1">
            <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.6} />
            {post.commentsCount}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {onToggleBookmark && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleBookmark(post);
              }}
              aria-label={isBookmarked ? 'Убрать из избранного' : 'Добавить в избранное'}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                isBookmarked
                  ? 'text-[#1B4332] dark:text-[#8BA89A]'
                  : 'text-stone-400 hover:text-stone-700 dark:hover:text-stone-200'
              }`}
            >
              <Bookmark
                className="w-4 h-4"
                strokeWidth={1.7}
                fill={isBookmarked ? 'currentColor' : 'none'}
              />
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpen(post)}
            className="font-medium text-[#141413] dark:text-[#ECECE8] hover:text-[#1B4332] dark:hover:text-[#8BA89A] cursor-pointer"
          >
            Читать
          </button>
        </div>
      </div>
    </article>
  );
}
