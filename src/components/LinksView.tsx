import { ExternalLink } from 'lucide-react';
import { GENERATED_IMAGES } from '../data/starterContent';
import { LINK_CATEGORY_LABELS, sanitizeExternalUrl } from '../lib/utils';
import { LinkCategory, SiteLink, SiteSettings } from '../types';
import { ResilientImage } from './ResilientImage';

interface LinksViewProps {
  settings: SiteSettings;
  links: SiteLink[];
}

export function LinksView({ settings, links }: LinksViewProps) {
  const categories: LinkCategory[] = ['social', 'contact', 'project'];

  const activeLinks = links
    .filter((l) => l.active)
    .sort((a, b) => a.order - b.order);

  return (
    <div className="max-w-4xl mx-auto py-10 sm:py-16 space-y-14">
      {/* Author intro */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center border-b border-stone-200 dark:border-stone-800 pb-12">
        <div className="md:col-span-4">
          <div className="aspect-square max-w-[240px] rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800 bg-stone-100 dark:bg-stone-900">
            <ResilientImage
              src={settings.authorAvatar || GENERATED_IMAGES.authorPortrait}
              alt={settings.authorName}
              fallbackTitle={settings.authorName}
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div className="md:col-span-8 space-y-4">
          <p className="text-xs tracking-[0.14em] uppercase text-stone-500 dark:text-stone-400">
            Личные ссылки и контакты
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#141413] dark:text-[#ECECE8]">
            {settings.authorName}
          </h1>
          <p className="text-base text-stone-600 dark:text-stone-400 leading-relaxed">
            {settings.authorBio}
          </p>
        </div>
      </section>

      {/* Links grouped by category */}
      <div className="space-y-10">
        {categories.map((cat) => {
          const group = activeLinks.filter((l) => l.category === cat);
          if (group.length === 0) return null;

          return (
            <section key={cat} className="space-y-4">
              <h2 className="font-serif text-2xl font-semibold text-[#141413] dark:text-[#ECECE8]">
                {LINK_CATEGORY_LABELS[cat]}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {group.map((link) => (
                  <a
                    key={link.id}
                    href={sanitizeExternalUrl(link.url)}
                    target={link.url.startsWith('mailto:') ? undefined : '_blank'}
                    rel="noopener noreferrer"
                    className="group flex items-start justify-between gap-4 p-5 rounded-xl bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 hover:border-[#1B4332] dark:hover:border-[#8BA89A] transition-colors"
                  >
                    <div className="space-y-1.5">
                      <h3 className="font-serif text-xl font-semibold text-[#141413] dark:text-[#ECECE8] group-hover:text-[#1B4332] dark:group-hover:text-[#8BA89A] transition-colors">
                        {link.label}
                      </h3>
                      {link.description && (
                        <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                          {link.description}
                        </p>
                      )}
                    </div>
                    <ExternalLink className="w-4 h-4 text-stone-400 group-hover:text-[#1B4332] dark:group-hover:text-[#8BA89A] shrink-0 mt-1" />
                  </a>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
