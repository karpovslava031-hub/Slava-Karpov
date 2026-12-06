import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { GENERATED_IMAGES, LEGACY_AUTHOR_PORTRAIT } from '../data/starterContent';
import { getInitials, isValidImageSrc } from '../lib/utils';

function resolveImageSrc(src?: string): string | undefined {
  if (!src) return src;
  if (src === LEGACY_AUTHOR_PORTRAIT) {
    return GENERATED_IMAGES.authorPortrait;
  }
  return src;
}

interface ResilientImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: ResilientImageProps) {
  const resolvedSrc = resolveImageSrc(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || !isValidImageSrc(resolvedSrc) || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-stone-100 dark:bg-stone-900 text-stone-500 dark:text-stone-400 p-6 text-center select-none ${className}`}
        aria-label={alt}
      >
        <BookOpen className="w-6 h-6 mb-2 opacity-60" strokeWidth={1.5} />
        {fallbackTitle && (
          <span className="font-serif text-base italic max-w-[220px] line-clamp-2">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export function Avatar({ src, name, size = 'md' }: AvatarProps) {
  const resolvedSrc = resolveImageSrc(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  const dims =
    size === 'xs'
      ? 'w-5 h-5 text-[9px]'
      : size === 'sm'
        ? 'w-7 h-7 text-[11px]'
        : size === 'lg'
          ? 'w-20 h-20 text-xl'
          : 'w-9 h-9 text-xs';

  if (resolvedSrc && isValidImageSrc(resolvedSrc) && !failed) {
    return (
      <img
        src={resolvedSrc}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dims} rounded-full object-cover shrink-0 border border-stone-200 dark:border-stone-700`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-full shrink-0 flex items-center justify-center font-medium bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-200 border border-stone-300/60 dark:border-stone-700`}
      aria-label={name}
    >
      {getInitials(name)}
    </div>
  );
}
