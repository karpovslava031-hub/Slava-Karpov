import React, { useEffect, useState } from 'react';
import {
  Eye,
  FileText,
  Image as ImageIcon,
  Link2,
  MessageSquare,
  Pencil,
  Pin,
  Plus,
  Settings,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import {
  GENERATED_IMAGES,
  STARTER_DISCUSSIONS,
  STARTER_LINKS,
  STARTER_POSTS,
} from '../data/starterContent';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  CATEGORY_SHORT_LABELS,
  DISCUSSION_TAG_LABELS,
  compressImageFile,
  createSlug,
  estimateReadingTime,
  formatRuShortDate,
  parseContentBlocks,
} from '../lib/utils';
import {
  Discussion,
  LinkCategory,
  Post,
  PostCategory,
  SiteLink,
  SiteSettings,
} from '../types';
import { ResilientImage } from './ResilientImage';

interface AdminStudioViewProps {
  posts: Post[];
  hasFirestorePosts: boolean;
  settings: SiteSettings;
  links: SiteLink[];
  discussions: Discussion[];
  initialEditPost?: Post | null;
  onClearInitialEdit?: () => void;
  onOpenPost: (post: Post) => void;
}

type AdminTab = 'posts' | 'editor' | 'settings' | 'links' | 'discussions';

export function AdminStudioView({
  posts,
  hasFirestorePosts,
  settings,
  links,
  discussions,
  initialEditPost,
  onClearInitialEdit,
  onOpenPost,
}: AdminStudioViewProps) {
  const { user, isAdmin, profile } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>(
    initialEditPost ? 'editor' : 'posts'
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Post Editor state
  const [editingPostId, setEditingPostId] = useState<string | null>(
    initialEditPost?.id || null
  );
  const [title, setTitle] = useState(initialEditPost?.title || '');
  const [slug, setSlug] = useState(initialEditPost?.slug || '');
  const [category, setCategory] = useState<PostCategory>(
    initialEditPost?.category || 'article'
  );
  const [excerpt, setExcerpt] = useState(initialEditPost?.excerpt || '');
  const [content, setContent] = useState(initialEditPost?.content || '');
  const [coverImage, setCoverImage] = useState(
    initialEditPost?.coverImage || GENERATED_IMAGES.silenceCourtyard
  );
  const [coverCaption, setCoverCaption] = useState(
    initialEditPost?.coverCaption || ''
  );
  const [featured, setFeatured] = useState(initialEditPost?.featured || false);
  const [published, setPublished] = useState(
    initialEditPost ? initialEditPost.published : true
  );
  const [previewMode, setPreviewMode] = useState(false);
  const [savingPost, setSavingPost] = useState(false);

  // Site Settings state
  const [siteTitle, setSiteTitle] = useState(settings.siteTitle);
  const [heroGreeting, setHeroGreeting] = useState(settings.heroGreeting);
  const [siteSubtitle, setSiteSubtitle] = useState(settings.siteSubtitle);
  const [authorName, setAuthorName] = useState(settings.authorName);
  const [authorBio, setAuthorBio] = useState(settings.authorBio);
  const [authorManifesto, setAuthorManifesto] = useState(settings.authorManifesto);
  const [authorAvatar, setAuthorAvatar] = useState(settings.authorAvatar);
  const [savingSettings, setSavingSettings] = useState(false);

  // Links state
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkDesc, setLinkDesc] = useState('');
  const [linkCategory, setLinkCategory] = useState<LinkCategory>('social');
  const [linkOrder, setLinkOrder] = useState(links.length + 1);
  const [savingLink, setSavingLink] = useState(false);

  useEffect(() => {
    if (initialEditPost) {
      loadPostIntoEditor(initialEditPost);
      setActiveTab('editor');
    }
  }, [initialEditPost]);

  useEffect(() => {
    setSiteTitle(settings.siteTitle);
    setHeroGreeting(settings.heroGreeting);
    setSiteSubtitle(settings.siteSubtitle);
    setAuthorName(settings.authorName);
    setAuthorBio(settings.authorBio);
    setAuthorManifesto(settings.authorManifesto);
    setAuthorAvatar(settings.authorAvatar);
  }, [settings]);

  if (!user || !isAdmin) {
    return (
      <div className="max-w-lg mx-auto py-20 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold">Доступ ограничен</h1>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Студия автора доступна только администратору сайта.
        </p>
      </div>
    );
  }

  const resetEditor = () => {
    setEditingPostId(null);
    setTitle('');
    setSlug('');
    setCategory('article');
    setExcerpt('');
    setContent('');
    setCoverImage(GENERATED_IMAGES.silenceCourtyard);
    setCoverCaption('');
    setFeatured(false);
    setPublished(true);
    setPreviewMode(false);
    onClearInitialEdit?.();
  };

  const loadPostIntoEditor = (post: Post) => {
    setEditingPostId(post.isStarter ? null : post.id);
    setTitle(post.title);
    setSlug(post.slug);
    setCategory(post.category);
    setExcerpt(post.excerpt);
    setContent(post.content);
    setCoverImage(post.coverImage);
    setCoverCaption(post.coverCaption);
    setFeatured(post.featured);
    setPublished(post.published);
    setPreviewMode(false);
  };

  const handleSeedStarterPack = async () => {
    if (seeding) return;
    setSeeding(true);
    setNotice(null);
    const batch = writeBatch(db);

    for (const p of STARTER_POSTS) {
      const ref = doc(collection(db, 'posts'));
      batch.set(ref, {
        title: p.title,
        slug: p.slug,
        category: p.category,
        excerpt: p.excerpt,
        content: p.content,
        coverImage: p.coverImage,
        coverCaption: p.coverCaption,
        featured: p.featured,
        published: true,
        readingTimeMin: p.readingTimeMin,
        authorId: user.uid,
        authorName: settings.authorName || profile?.displayName || 'Автор',
        likesCount: 0,
        commentsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const d of STARTER_DISCUSSIONS) {
      const ref = doc(collection(db, 'discussions'));
      batch.set(ref, {
        title: d.title,
        body: d.body,
        tag: d.tag,
        authorId: user.uid,
        authorName: settings.authorName || profile?.displayName || 'Автор',
        authorAvatar: settings.authorAvatar || '',
        repliesCount: 0,
        pinned: d.pinned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const l of STARTER_LINKS) {
      const ref = doc(collection(db, 'siteLinks'));
      batch.set(ref, {
        label: l.label,
        url: l.url,
        description: l.description,
        category: l.category,
        order: l.order,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'siteSettings', 'main'), {
      siteTitle: settings.siteTitle,
      siteSubtitle: settings.siteSubtitle,
      heroGreeting: settings.heroGreeting,
      authorName: settings.authorName,
      authorBio: settings.authorBio,
      authorManifesto: settings.authorManifesto,
      authorAvatar: settings.authorAvatar,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setNotice('Стартовая подборка публикаций, тем и ссылок сохранена в базу данных.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'posts');
    } finally {
      setSeeding(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    try {
      const compressed = await compressImageFile(file, 1100, 220000);
      setCoverImage(compressed);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Ошибка загрузки обложки.');
    }
  };

  const handleInsertInlinePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    try {
      const compressed = await compressImageFile(file, 900, 120000);
      const addition = `\n\n![Подпись к фотографии](${compressed})\n\n`;
      if (content.length + addition.length > 30000) {
        setNotice('Слишком большой размер текста с фотографией. Попробуйте указать внешнюю ссылку на фото.');
        return;
      }
      setContent((prev) => prev + addition);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Ошибка вставки фотографии.');
    }
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanExcerpt = excerpt.trim();
    const cleanContent = content.trim();

    if (cleanTitle.length < 3) {
      setNotice('Название материала должно быть не короче 3 символов.');
      return;
    }
    if (cleanExcerpt.length < 10) {
      setNotice('Анонс (лид-абзац) должен содержать минимум 10 символов.');
      return;
    }
    if (cleanContent.length < 20) {
      setNotice('Текст материала должен содержать минимум 20 символов.');
      return;
    }

    setSavingPost(true);
    setNotice(null);
    const computedSlug = createSlug(slug.trim() || cleanTitle);
    const readingTimeMin = estimateReadingTime(cleanContent);
    const authorDisplay = (
      settings.authorName ||
      profile?.displayName ||
      user.displayName ||
      'Автор'
    ).slice(0, 100);

    try {
      if (editingPostId) {
        await updateDoc(doc(db, 'posts', editingPostId), {
          title: cleanTitle.slice(0, 180),
          slug: computedSlug,
          category,
          excerpt: cleanExcerpt.slice(0, 500),
          content: cleanContent.slice(0, 30000),
          coverImage: coverImage.trim().slice(0, 300000),
          coverCaption: coverCaption.trim().slice(0, 240),
          featured,
          published,
          readingTimeMin,
          authorName: authorDisplay,
          updatedAt: serverTimestamp(),
        });
        setNotice('Материал обновлён.');
      } else {
        const ref = doc(collection(db, 'posts'));
        await setDoc(ref, {
          title: cleanTitle.slice(0, 180),
          slug: computedSlug,
          category,
          excerpt: cleanExcerpt.slice(0, 500),
          content: cleanContent.slice(0, 30000),
          coverImage: coverImage.trim().slice(0, 300000),
          coverCaption: coverCaption.trim().slice(0, 240),
          featured,
          published,
          readingTimeMin,
          authorId: user.uid,
          authorName: authorDisplay,
          likesCount: 0,
          commentsCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setEditingPostId(ref.id);
        setNotice(published ? 'Материал опубликован!' : 'Черновик сохранён.');
      }
      setActiveTab('posts');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'posts');
    } finally {
      setSavingPost(false);
    }
  };

  const handleTogglePostField = async (
    post: Post,
    field: 'published' | 'featured'
  ) => {
    if (post.isStarter) return;
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        [field]: !post[field],
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posts/${post.id}`);
    }
  };

  const handleDeletePost = async (post: Post) => {
    if (post.isStarter) return;
    try {
      await deleteDoc(doc(db, 'posts', post.id));
      setNotice('Материал удалён.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${post.id}`);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setNotice(null);
    try {
      await setDoc(doc(db, 'siteSettings', 'main'), {
        siteTitle: siteTitle.trim().slice(0, 100) || 'Поля и Заметки',
        siteSubtitle: siteSubtitle.trim().slice(0, 300) || settings.siteSubtitle,
        heroGreeting: heroGreeting.trim().slice(0, 180) || settings.heroGreeting,
        authorName: authorName.trim().slice(0, 100) || settings.authorName,
        authorBio: authorBio.trim().slice(0, 2000) || settings.authorBio,
        authorManifesto: authorManifesto.trim().slice(0, 2000) || settings.authorManifesto,
        authorAvatar: authorAvatar.trim().slice(0, 300000),
        updatedAt: serverTimestamp(),
      });
      setNotice('Настройки сайта и об авторе сохранены.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteSettings/main');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkLabel.trim() || !linkUrl.trim()) return;
    setSavingLink(true);
    setNotice(null);
    const ref = doc(collection(db, 'siteLinks'));
    try {
      await setDoc(ref, {
        label: linkLabel.trim().slice(0, 80),
        url: linkUrl.trim().slice(0, 300),
        description: linkDesc.trim().slice(0, 240),
        category: linkCategory,
        order: Math.max(0, Math.min(100, Number(linkOrder) || 1)),
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setLinkLabel('');
      setLinkUrl('');
      setLinkDesc('');
      setLinkOrder(links.length + 2);
      setNotice('Ссылка добавлена.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `siteLinks/${ref.id}`);
    } finally {
      setSavingLink(false);
    }
  };

  const handleToggleLink = async (link: SiteLink) => {
    if (link.id.startsWith('starter-')) return;
    try {
      await updateDoc(doc(db, 'siteLinks', link.id), {
        active: !link.active,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `siteLinks/${link.id}`);
    }
  };

  const handleDeleteLink = async (link: SiteLink) => {
    if (link.id.startsWith('starter-')) return;
    try {
      await deleteDoc(doc(db, 'siteLinks', link.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `siteLinks/${link.id}`);
    }
  };

  return (
    <div className="py-10 sm:py-14 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-6">
        <div className="space-y-2">
          <p className="text-xs tracking-[0.14em] uppercase text-stone-500 dark:text-stone-400">
            Административная панель
          </p>
          <h1 className="font-serif text-4xl font-semibold">Студия автора</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!hasFirestorePosts && (
            <button
              type="button"
              onClick={handleSeedStarterPack}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#1B4332] text-[#1B4332] dark:border-[#8BA89A] dark:text-[#8BA89A] hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {seeding ? 'Публикация...' : 'Опубликовать стартовую подборку в базу'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              resetEditor();
              setActiveTab('editor');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] hover:opacity-90 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Новый материал</span>
          </button>
        </div>
      </div>

      {/* Studio Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 dark:bg-stone-800/80 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('posts')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
            activeTab === 'posts'
              ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
              : 'text-stone-600 dark:text-stone-400'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Публикации ({posts.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('editor')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
            activeTab === 'editor'
              ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
              : 'text-stone-600 dark:text-stone-400'
          }`}
        >
          <Pencil className="w-3.5 h-3.5" />
          <span>{editingPostId ? 'Редактирование' : 'Редактор'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
            activeTab === 'settings'
              ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
              : 'text-stone-600 dark:text-stone-400'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span>О сайте и авторе</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('links')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
            activeTab === 'links'
              ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
              : 'text-stone-600 dark:text-stone-400'
          }`}
        >
          <Link2 className="w-3.5 h-3.5" />
          <span>Ссылки ({links.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('discussions')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
            activeTab === 'discussions'
              ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
              : 'text-stone-600 dark:text-stone-400'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Дискуссии ({discussions.length})</span>
        </button>
      </div>

      {notice && (
        <div className="px-4 py-3 text-sm rounded-lg bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-[#1B4332] dark:text-[#8BA89A]">
          {notice}
        </div>
      )}

      {/* TAB 1: POSTS LIST */}
      {activeTab === 'posts' && (
        <div className="space-y-3">
          {posts.map((post) => (
            <div
              key={post.id}
              className="bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                  <span className="font-medium text-[#1B4332] dark:text-[#8BA89A]">
                    {CATEGORY_SHORT_LABELS[post.category]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{post.published ? 'Опубликовано' : 'Черновик'}</span>
                  {post.featured && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Избранное</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{formatRuShortDate(post.createdAt)}</span>
                  {post.isStarter && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="italic">Образец</span>
                    </>
                  )}
                </div>

                <h2
                  onClick={() => onOpenPost(post)}
                  className="font-serif text-xl font-semibold cursor-pointer hover:text-[#1B4332] dark:hover:text-[#8BA89A]"
                >
                  {post.title}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onOpenPost(post)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Открыть</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    loadPostIntoEditor(post);
                    setActiveTab('editor');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{post.isStarter ? 'Взять за основу' : 'Редактировать'}</span>
                </button>

                {!post.isStarter && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleTogglePostField(post, 'featured')}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border cursor-pointer ${
                        post.featured
                          ? 'border-[#1B4332] text-[#1B4332] dark:border-[#8BA89A] dark:text-[#8BA89A]'
                          : 'border-stone-200 dark:border-stone-800 text-stone-500'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" />
                      <span>{post.featured ? 'В избранном' : 'На главную'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleTogglePostField(post, 'published')}
                      className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                    >
                      {post.published ? 'Снять с публикации' : 'Опубликовать'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeletePost(post)}
                      className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      aria-label="Удалить материал"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: POST EDITOR */}
      {activeTab === 'editor' && (
        <form
          onSubmit={handleSavePost}
          className="bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
            <h2 className="font-serif text-2xl font-semibold">
              {editingPostId ? 'Редактирование публикации' : 'Новая публикация'}
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPreviewMode((prev) => !prev)}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              >
                {previewMode ? 'Вернуться к тексту' : 'Предпросмотр'}
              </button>
              {editingPostId && (
                <button
                  type="button"
                  onClick={resetEditor}
                  className="text-xs text-stone-500 hover:underline cursor-pointer"
                >
                  Создать новый с нуля
                </button>
              )}
            </div>
          </div>

          {previewMode ? (
            <div className="max-w-2xl mx-auto space-y-6 py-4">
              <h1 className="font-serif text-4xl font-semibold">{title || 'Без названия'}</h1>
              <p className="text-stone-600 dark:text-stone-400">{excerpt}</p>
              {coverImage && (
                <div className="aspect-[16/10] rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800">
                  <ResilientImage
                    src={coverImage}
                    alt={title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="space-y-4 text-[17px] leading-relaxed">
                {parseContentBlocks(content).map((b, idx) =>
                  b.type === 'heading' ? (
                    <h2 key={idx} className="font-serif text-2xl font-semibold pt-4">
                      {b.text}
                    </h2>
                  ) : b.type === 'quote' ? (
                    <blockquote
                      key={idx}
                      className="py-4 border-y border-stone-200 dark:border-stone-800 font-serif italic text-xl text-center"
                    >
                      {b.text}
                    </blockquote>
                  ) : b.type === 'image' ? (
                    <figure key={idx} className="space-y-1.5">
                      <img src={b.src} alt={b.caption} className="rounded-xl w-full" />
                      <figcaption className="text-xs italic text-stone-500 text-center">
                        {b.caption}
                      </figcaption>
                    </figure>
                  ) : (
                    <p key={idx}>{b.text}</p>
                  )
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                    Заголовок материала
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={180}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Например: О природе внимания"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                    Раздел
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PostCategory)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                  >
                    <option value="article">Статья</option>
                    <option value="story">Рассказ</option>
                    <option value="philosophy">Философия и размышления</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                    Короткий адрес (slug, необязательно)
                  </label>
                  <input
                    type="text"
                    maxLength={180}
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="o-prirode-vnimaniya"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                    Обложка (URL или загрузка фото)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={coverImage.startsWith('data:') ? 'Загруженное фото' : coverImage}
                      onChange={(e) => setCoverImage(e.target.value)}
                      placeholder="/src/assets/... или https://..."
                      className="flex-1 px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                    />
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Фото</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleCoverUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                    Подпись к обложке
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={coverCaption}
                    onChange={(e) => setCoverCaption(e.target.value)}
                    placeholder="Небольшой комментарий под фотографией..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                    Готовые атмосферные обложки
                  </label>
                  <div className="flex items-center gap-2 pt-1">
                    {[
                      { label: 'Стол', src: GENERATED_IMAGES.heroDesk },
                      { label: 'Дворик', src: GENERATED_IMAGES.silenceCourtyard },
                      { label: 'Поезд', src: GENERATED_IMAGES.nightTrain },
                      { label: 'Книги', src: GENERATED_IMAGES.philosophyStillLife },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setCoverImage(preset.src)}
                        className={`px-2.5 py-1.5 text-xs rounded-md border cursor-pointer ${
                          coverImage === preset.src
                            ? 'border-[#1B4332] text-[#1B4332] dark:border-[#8BA89A] dark:text-[#8BA89A]'
                            : 'border-stone-200 dark:border-stone-800 text-stone-500'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                  Краткое вступление (анонс для карточки)
                </label>
                <textarea
                  rows={2}
                  required
                  maxLength={500}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="Два-три предложения, передающие настроение текста..."
                  className="w-full p-3.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-stone-600 dark:text-stone-400">
                    Основной текст
                  </label>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setContent((c) => c + '\n\n## Подзаголовок\n\n')}
                      className="px-2.5 py-1 rounded border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                    >
                      + Подзаголовок
                    </button>
                    <button
                      type="button"
                      onClick={() => setContent((c) => c + '\n\n> Важная мысль или цитата\n\n')}
                      className="px-2.5 py-1 rounded border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                    >
                      + Цитата
                    </button>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer">
                      <ImageIcon className="w-3 h-3" />
                      <span>+ Фото в текст</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleInsertInlinePhoto}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <textarea
                  rows={14}
                  required
                  maxLength={30000}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Пишите свободно. Используйте ## для подзаголовков и > для выделенных цитат..."
                  className="w-full p-4 text-sm leading-relaxed rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800 font-sans"
                />
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-2">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={published}
                    onChange={(e) => setPublished(e.target.checked)}
                    className="w-4 h-4 accent-[#1B4332]"
                  />
                  <span>Опубликовать сразу</span>
                </label>

                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featured}
                    onChange={(e) => setFeatured(e.target.checked)}
                    className="w-4 h-4 accent-[#1B4332]"
                  />
                  <span>Показать в «Избранных материалах» на главной</span>
                </label>
              </div>
            </>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-stone-200 dark:border-stone-800">
            <button
              type="button"
              onClick={() => setActiveTab('posts')}
              className="px-4 py-2 text-sm text-stone-600 dark:text-stone-400 cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={savingPost}
              className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] disabled:opacity-50 cursor-pointer"
            >
              {savingPost
                ? 'Сохранение...'
                : editingPostId
                  ? 'Сохранить изменения'
                  : published
                    ? 'Опубликовать материал'
                    : 'Сохранить черновик'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: SITE SETTINGS */}
      {activeTab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-6 sm:p-8 space-y-5 max-w-3xl"
        >
          <h2 className="font-serif text-2xl font-semibold">Настройки пространства и автора</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Название сайта
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={siteTitle}
                onChange={(e) => setSiteTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Имя автора
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              Главное приветствие на первой странице
            </label>
            <input
              type="text"
              required
              maxLength={180}
              value={heroGreeting}
              onChange={(e) => setHeroGreeting(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              Описание проекта
            </label>
            <textarea
              rows={3}
              required
              maxLength={300}
              value={siteSubtitle}
              onChange={(e) => setSiteSubtitle(e.target.value)}
              className="w-full p-3.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              Об авторе (биография)
            </label>
            <textarea
              rows={3}
              required
              maxLength={2000}
              value={authorBio}
              onChange={(e) => setAuthorBio(e.target.value)}
              className="w-full p-3.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              Цитата-манифест
            </label>
            <textarea
              rows={2}
              required
              maxLength={2000}
              value={authorManifesto}
              onChange={(e) => setAuthorManifesto(e.target.value)}
              className="w-full p-3.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              Портрет автора (URL или файл)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={authorAvatar.startsWith('data:') ? 'Загруженный портрет' : authorAvatar}
                onChange={(e) => setAuthorAvatar(e.target.value)}
                className="flex-1 px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
              />
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>Загрузить</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const compressed = await compressImageFile(file, 700, 180000);
                    setAuthorAvatar(compressed);
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] cursor-pointer"
            >
              {savingSettings ? 'Сохранение...' : 'Сохранить настройки'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: PERSONAL LINKS */}
      {activeTab === 'links' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleAddLink}
            className="lg:col-span-5 bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 h-fit"
          >
            <h2 className="font-serif text-2xl font-semibold">Добавить ссылку</h2>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Название
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Например: Telegram-канал"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                URL или mailto:
              </label>
              <input
                type="text"
                required
                maxLength={300}
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://t.me/..."
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                  Группа
                </label>
                <select
                  value={linkCategory}
                  onChange={(e) => setLinkCategory(e.target.value as LinkCategory)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                >
                  <option value="social">Социальные сети</option>
                  <option value="contact">Контакты</option>
                  <option value="project">Проекты</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                  Порядок
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={linkOrder}
                  onChange={(e) => setLinkOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Пояснение
              </label>
              <input
                type="text"
                maxLength={240}
                value={linkDesc}
                onChange={(e) => setLinkDesc(e.target.value)}
                placeholder="Короткое описание..."
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
              />
            </div>

            <button
              type="submit"
              disabled={savingLink}
              className="w-full py-2.5 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] cursor-pointer"
            >
              {savingLink ? 'Добавление...' : 'Добавить ссылку'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {links.map((link) => {
              const isStarter = link.id.startsWith('starter-');
              return (
                <div
                  key={link.id}
                  className="bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-4 flex items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      <span>{link.active ? 'Активна' : 'Скрыта'}</span>
                      <span>·</span>
                      <span className="truncate">{link.url}</span>
                    </div>
                    <p className="font-serif text-lg font-semibold truncate">{link.label}</p>
                  </div>

                  {!isStarter && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleLink(link)}
                        className="px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer"
                      >
                        {link.active ? 'Скрыть' : 'Показать'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLink(link)}
                        className="p-1.5 text-red-700 dark:text-red-400 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: DISCUSSIONS MODERATION */}
      {activeTab === 'discussions' && (
        <div className="space-y-3">
          {discussions.map((topic) => (
            <div
              key={topic.id}
              className="bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-stone-500">
                  <span>{DISCUSSION_TAG_LABELS[topic.tag]}</span>
                  <span>·</span>
                  <span>{topic.authorName}</span>
                  <span>·</span>
                  <span className="tabular-nums">Ответов: {topic.repliesCount}</span>
                </div>
                <p className="font-serif text-xl font-semibold">{topic.title}</p>
              </div>

              {!topic.isStarter && (
                <div className="flex items-center gap-2 shrink-0 text-xs">
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'discussions', topic.id), {
                        pinned: !topic.pinned,
                        updatedAt: serverTimestamp(),
                      });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer"
                  >
                    <Pin className="w-3.5 h-3.5" />
                    <span>{topic.pinned ? 'Открепить' : 'Закрепить'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDoc(doc(db, 'discussions', topic.id));
                    }}
                    className="p-1.5 text-red-700 dark:text-red-400 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
