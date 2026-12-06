import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  Link2,
  MessageSquare,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Send,
  Settings,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import {
  GENERATED_IMAGES,
  LEGACY_AUTHOR_PORTRAIT,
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
  extractFileDraft,
  formatFileSize,
  formatRuShortDate,
  parseContentBlocks,
  readFileAsDataUrl,
  readTextFile,
} from '../lib/utils';
import {
  Discussion,
  LinkCategory,
  Post,
  PostAttachment,
  PostCategory,
  SiteLink,
  SiteSettings,
} from '../types';
import { Avatar, ResilientImage } from './ResilientImage';

interface AdminStudioViewProps {
  posts: Post[];
  hasFirestorePosts: boolean;
  hasFirestoreLinks: boolean;
  hasFirestoreDiscussions: boolean;
  settings: SiteSettings;
  links: SiteLink[];
  discussions: Discussion[];
  initialEditPost?: Post | null;
  onClearInitialEdit?: () => void;
  onOpenPost: (post: Post) => void;
  onOpenTopic: (topicId: string) => void;
}

type AdminTab = 'posts' | 'editor' | 'settings' | 'links' | 'discussions';

interface StagedFileDraft {
  name: string;
  mimeType: string;
  sizeBytes: number;
  isText: boolean;
  title: string;
  excerpt: string;
  content: string;
  category: PostCategory;
  attachDownloadFile: boolean;
  dataUrl: string | null;
  tooLargeForDownload: boolean;
}

export function AdminStudioView({
  posts,
  hasFirestorePosts,
  hasFirestoreLinks,
  hasFirestoreDiscussions,
  settings,
  links,
  discussions,
  initialEditPost,
  onClearInitialEdit,
  onOpenPost,
  onOpenTopic,
}: AdminStudioViewProps) {
  const { user, isAdmin, profile, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>(
    initialEditPost ? 'editor' : 'posts'
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Post Editor state
  const [editingPostId, setEditingPostId] = useState<string | null>(
    initialEditPost && !initialEditPost.isStarter ? initialEditPost.id : null
  );
  const [editingStarterId, setEditingStarterId] = useState<string | null>(
    initialEditPost?.isStarter ? initialEditPost.id : null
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

  // Post attachments (images & downloadable files)
  const [attachments, setAttachments] = useState<PostAttachment[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [extFileTitle, setExtFileTitle] = useState('');
  const [extFileUrl, setExtFileUrl] = useState('');
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const dirtyCaptionsRef = useRef<Record<string, string>>({});
  const dirtyNamesRef = useRef<Record<string, string>>({});

  // Quick file-to-edit-or-publish staged draft
  const [stagedFile, setStagedFile] = useState<StagedFileDraft | null>(null);
  const [publishingStagedFile, setPublishingStagedFile] = useState(false);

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
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkDesc, setLinkDesc] = useState('');
  const [linkCategory, setLinkCategory] = useState<LinkCategory>('social');
  const [linkOrder, setLinkOrder] = useState(links.length + 1);
  const [savingLink, setSavingLink] = useState(false);

  const loadPostIntoEditor = (post: Post) => {
    setEditingPostId(post.isStarter ? null : post.id);
    setEditingStarterId(post.isStarter ? post.id : null);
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
    dirtyCaptionsRef.current = {};
    dirtyNamesRef.current = {};
    if (post.isStarter) {
      setAttachments([]);
    }
  };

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
    setAuthorAvatar(
      settings.authorAvatar === LEGACY_AUTHOR_PORTRAIT
        ? GENERATED_IMAGES.authorPortrait
        : settings.authorAvatar
    );
  }, [settings]);

  // Load existing attachments when editing an existing Firestore post
  useEffect(() => {
    if (!editingPostId) {
      return;
    }
    const path = `posts/${editingPostId}/attachments`;
    const q = query(collection(db, path), where('postId', '==', editingPostId), limit(30));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => {
          const data = d.data() as Omit<PostAttachment, 'id'>;
          const dirtyCaption = dirtyCaptionsRef.current[d.id];
          const dirtyName = dirtyNamesRef.current[d.id];
          return {
            id: d.id,
            ...data,
            name: dirtyName !== undefined ? dirtyName : data.name,
            caption: dirtyCaption !== undefined ? dirtyCaption : data.caption,
          };
        });
        list.sort((a, b) => a.order - b.order);
        setAttachments(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
    return unsubscribe;
  }, [editingPostId]);

  if (fatalError) {
    throw fatalError;
  }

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

  const reportAsyncFirestoreError = (
    err: unknown,
    operation: OperationType,
    path: string,
    userMessage: string
  ) => {
    setNotice(userMessage);
    try {
      handleFirestoreError(err, operation, path);
    } catch (wrapped) {
      setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  };

  const resetEditor = () => {
    setEditingPostId(null);
    setEditingStarterId(null);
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
    setAttachments([]);
    dirtyCaptionsRef.current = {};
    dirtyNamesRef.current = {};
    setImageUrlInput('');
    setExtFileTitle('');
    setExtFileUrl('');
    onClearInitialEdit?.();
  };

  const handleChooseFileForAction = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    try {
      const draft = await extractFileDraft(file);
      let dataUrl: string | null = null;
      let tooLargeForDownload = false;
      try {
        dataUrl = await readFileAsDataUrl(file, 500000);
      } catch {
        tooLargeForDownload = true;
      }
      setStagedFile({
        name: file.name.slice(0, 160),
        mimeType: (file.type || (draft.isText ? 'text/plain' : 'application/octet-stream')).slice(
          0,
          120
        ),
        sizeBytes: file.size,
        isText: draft.isText,
        title: draft.suggestedTitle,
        excerpt: draft.suggestedExcerpt,
        content: draft.extractedText,
        category: 'article',
        attachDownloadFile: !draft.isText && Boolean(dataUrl),
        dataUrl,
        tooLargeForDownload,
      });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Не удалось открыть выбранный файл.');
    } finally {
      e.target.value = '';
    }
  };

  const handleOpenStagedFileInEditor = async () => {
    if (!stagedFile) return;
    resetEditor();
    setTitle(stagedFile.title);
    setExcerpt(stagedFile.excerpt);
    setContent(stagedFile.content);
    setCategory(stagedFile.category);
    setPublished(true);

    if (stagedFile.attachDownloadFile && stagedFile.dataUrl) {
      setAttachments([
        {
          id: `pending-${Date.now()}`,
          postId: 'pending',
          kind: 'file',
          name: stagedFile.name,
          mimeType: stagedFile.mimeType,
          sizeBytes: stagedFile.sizeBytes,
          dataUrl: stagedFile.dataUrl,
          externalUrl: '',
          caption: '',
          order: 0,
          authorId: user.uid,
          createdAt: new Date(),
        },
      ]);
    }
    setActiveTab('editor');
    setNotice(`Файл «${stagedFile.name}» открыт для редактирования.`);
    setStagedFile(null);
  };

  const handleAttachStagedFileToCurrent = async () => {
    if (!stagedFile || !stagedFile.dataUrl) {
      setNotice('Файл превышает 500 КБ для прямого прикрепления. Укажите внешнюю ссылку в редакторе.');
      return;
    }
    try {
      await addAttachmentRecord({
        kind: 'file',
        name: stagedFile.name,
        mimeType: stagedFile.mimeType,
        sizeBytes: stagedFile.sizeBytes,
        dataUrl: stagedFile.dataUrl,
        externalUrl: '',
        caption: '',
        order: attachments.length,
        authorId: user.uid,
      });
      setActiveTab('editor');
      setNotice(`Файл «${stagedFile.name}» прикреплён к публикации.`);
      setStagedFile(null);
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.CREATE,
        'posts/attachments',
        'Не удалось прикрепить файл.'
      );
    }
  };

  const handlePublishStagedFile = async (publishImmediately: boolean) => {
    if (!stagedFile || publishingStagedFile) return;
    const cleanTitle = stagedFile.title.trim();
    const cleanExcerpt = stagedFile.excerpt.trim();
    const cleanContent = stagedFile.content.trim();

    if (cleanTitle.length < 3) {
      setNotice('Укажите название не короче 3 символов.');
      return;
    }
    if (cleanContent.length < 20) {
      setNotice('Текст в файле короче 20 символов. Откройте его в редакторе, чтобы дополнить перед публикацией.');
      return;
    }
    const safeExcerpt =
      cleanExcerpt.length >= 10
        ? cleanExcerpt
        : cleanContent.slice(0, 180) || 'Материал, загруженный из файла.';

    setPublishingStagedFile(true);
    setNotice(null);
    const authorDisplay = (
      settings.authorName ||
      profile?.displayName ||
      user.displayName ||
      'Автор'
    ).slice(0, 100);

    try {
      const ref = doc(collection(db, 'posts'));
      const batch = writeBatch(db);

      if (!hasFirestorePosts) {
        for (const starter of STARTER_POSTS) {
          const sRef = doc(collection(db, 'posts'));
          batch.set(sRef, {
            title: starter.title,
            slug: starter.slug,
            category: starter.category,
            excerpt: starter.excerpt,
            content: starter.content,
            coverImage: starter.coverImage,
            coverCaption: starter.coverCaption,
            featured: starter.featured,
            published: true,
            readingTimeMin: starter.readingTimeMin,
            authorId: user.uid,
            authorName: authorDisplay,
            likesCount: 0,
            commentsCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      batch.set(ref, {
        title: cleanTitle.slice(0, 180),
        slug: createSlug(cleanTitle),
        category: stagedFile.category,
        excerpt: safeExcerpt.slice(0, 500),
        content: cleanContent.slice(0, 30000),
        coverImage: GENERATED_IMAGES.silenceCourtyard,
        coverCaption: '',
        featured: false,
        published: publishImmediately,
        readingTimeMin: estimateReadingTime(cleanContent),
        authorId: user.uid,
        authorName: authorDisplay,
        likesCount: 0,
        commentsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (stagedFile.attachDownloadFile && stagedFile.dataUrl) {
        const attRef = doc(collection(db, 'posts', ref.id, 'attachments'));
        batch.set(attRef, {
          postId: ref.id,
          kind: 'file',
          name: stagedFile.name,
          mimeType: stagedFile.mimeType,
          sizeBytes: stagedFile.sizeBytes,
          dataUrl: stagedFile.dataUrl,
          externalUrl: '',
          caption: '',
          order: 0,
          authorId: user.uid,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setNotice(
        publishImmediately
          ? `Файл «${stagedFile.name}» опубликован на сайте!`
          : `Файл «${stagedFile.name}» сохранён как черновик.`
      );
      setStagedFile(null);
      setActiveTab('posts');
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.CREATE,
        'posts',
        'Не удалось опубликовать выбранный файл.'
      );
    } finally {
      setPublishingStagedFile(false);
    }
  };

  const handleSeedStarterPack = async () => {
    if (seeding) return;
    setSeeding(true);
    setNotice(null);
    const batch = writeBatch(db);

    if (!hasFirestorePosts) {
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
    }

    if (!hasFirestoreDiscussions) {
      for (const d of STARTER_DISCUSSIONS) {
        const ref = doc(collection(db, 'discussions'));
        batch.set(ref, {
          title: d.title,
          body: d.body,
          tag: d.tag,
          authorId: user.uid,
          authorName: profile?.displayName || settings.authorName || 'Автор',
          authorAvatar: profile?.avatarUrl ?? settings.authorAvatar ?? '',
          repliesCount: 0,
          pinned: d.pinned,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (!hasFirestoreLinks) {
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
      reportAsyncFirestoreError(
        err,
        OperationType.WRITE,
        'posts',
        'Не удалось сохранить стартовую подборку.'
      );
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
    } finally {
      e.target.value = '';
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
    } finally {
      e.target.value = '';
    }
  };

  const handleImportTextFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    try {
      const text = await readTextFile(file);
      const trimmed = text.trim();
      if (!trimmed) {
        setNotice('Выбранный текстовый файл пуст.');
        return;
      }
      if (!title.trim()) {
        const baseName = file.name.replace(/\.(txt|md|markdown)$/i, '').trim();
        if (baseName.length >= 3) {
          setTitle(baseName.slice(0, 180));
        }
      }
      setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${trimmed}` : trimmed).slice(0, 30000));
      setNotice(`Текст из файла «${file.name}» загружен в редактор.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Не удалось прочитать текстовый файл.');
    } finally {
      e.target.value = '';
    }
  };

  const addAttachmentRecord = async (item: Omit<PostAttachment, 'id' | 'postId' | 'createdAt'>) => {
    if (editingPostId) {
      const ref = doc(collection(db, 'posts', editingPostId, 'attachments'));
      await setDoc(ref, {
        ...item,
        postId: editingPostId,
        createdAt: serverTimestamp(),
      });
    } else {
      const tempId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setAttachments((prev) => [
        ...prev,
        {
          ...item,
          id: tempId,
          postId: 'pending',
          createdAt: new Date(),
        },
      ]);
    }
  };

  const handleUploadGalleryImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setNotice(null);
    setAttachmentBusy(true);
    try {
      let nextOrder = attachments.length;
      for (const file of files.slice(0, 8)) {
        const dataUrl = await compressImageFile(file, 1100, 180000);
        await addAttachmentRecord({
          kind: 'image',
          name: file.name.slice(0, 160),
          mimeType: 'image/jpeg',
          sizeBytes: Math.round((dataUrl.length * 3) / 4),
          dataUrl,
          externalUrl: '',
          caption: '',
          order: nextOrder++,
          authorId: user.uid,
        });
      }
      setNotice('Изображение добавлено к публикации.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Не удалось добавить картинку.');
    } finally {
      setAttachmentBusy(false);
      e.target.value = '';
    }
  };

  const handleAddImageByUrl = async () => {
    const url = imageUrlInput.trim();
    if (!url) return;
    setNotice(null);
    setAttachmentBusy(true);
    try {
      await addAttachmentRecord({
        kind: 'image',
        name: 'Изображение по ссылке',
        mimeType: 'image/url',
        sizeBytes: 0,
        dataUrl: '',
        externalUrl: url.slice(0, 500),
        caption: '',
        order: attachments.length,
        authorId: user.uid,
      });
      setImageUrlInput('');
      setNotice('Картинка по ссылке добавлена.');
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.CREATE,
        'posts/attachments',
        'Не удалось добавить картинку по ссылке.'
      );
    } finally {
      setAttachmentBusy(false);
    }
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setNotice(null);
    setAttachmentBusy(true);
    try {
      let nextOrder = attachments.length;
      for (const file of files.slice(0, 6)) {
        const dataUrl = await readFileAsDataUrl(file, 500000);
        await addAttachmentRecord({
          kind: 'file',
          name: file.name.slice(0, 160),
          mimeType: (file.type || 'application/octet-stream').slice(0, 120),
          sizeBytes: file.size,
          dataUrl,
          externalUrl: '',
          caption: '',
          order: nextOrder++,
          authorId: user.uid,
        });
      }
      setNotice('Файл прикреплён к публикации.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Ошибка прикрепления файла.');
    } finally {
      setAttachmentBusy(false);
      e.target.value = '';
    }
  };

  const handleAddExternalFileLink = async () => {
    const label = extFileTitle.trim();
    const url = extFileUrl.trim();
    if (!label || !url) return;
    setNotice(null);
    setAttachmentBusy(true);
    try {
      await addAttachmentRecord({
        kind: 'file',
        name: label.slice(0, 160),
        mimeType: 'text/url',
        sizeBytes: 0,
        dataUrl: '',
        externalUrl: url.slice(0, 500),
        caption: 'Внешний файл',
        order: attachments.length,
        authorId: user.uid,
      });
      setExtFileTitle('');
      setExtFileUrl('');
      setNotice('Ссылка на файл прикреплена.');
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.CREATE,
        'posts/attachments',
        'Не удалось прикрепить ссылку на файл.'
      );
    } finally {
      setAttachmentBusy(false);
    }
  };

  const handleAttachmentCaptionChange = (attId: string, caption: string) => {
    const clean = caption.slice(0, 240);
    dirtyCaptionsRef.current[attId] = clean;
    setAttachments((prev) =>
      prev.map((a) => (a.id === attId ? { ...a, caption: clean } : a))
    );
  };

  const persistAttachmentCaption = async (att: PostAttachment) => {
    if (!editingPostId || att.id.startsWith('pending-')) return;
    const dirty = dirtyCaptionsRef.current[att.id];
    if (dirty === undefined) return;
    try {
      await updateDoc(doc(db, 'posts', editingPostId, 'attachments', att.id), {
        caption: dirty.slice(0, 240),
      });
      delete dirtyCaptionsRef.current[att.id];
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.UPDATE,
        `posts/${editingPostId}/attachments/${att.id}`,
        'Не удалось сохранить подпись к изображению.'
      );
    }
  };

  const handleAttachmentNameChange = (attId: string, newName: string) => {
    const clean = newName.slice(0, 160);
    dirtyNamesRef.current[attId] = clean;
    setAttachments((prev) =>
      prev.map((a) => (a.id === attId ? { ...a, name: clean } : a))
    );
  };

  const persistAttachmentName = async (att: PostAttachment) => {
    if (!editingPostId || att.id.startsWith('pending-')) return;
    const dirty = dirtyNamesRef.current[att.id];
    if (dirty === undefined) return;
    const safeName = dirty.trim().slice(0, 160) || 'Файл';
    try {
      await updateDoc(doc(db, 'posts', editingPostId, 'attachments', att.id), {
        name: safeName,
      });
      delete dirtyNamesRef.current[att.id];
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.UPDATE,
        `posts/${editingPostId}/attachments/${att.id}`,
        'Не удалось сохранить название файла.'
      );
    }
  };

  const handleLoadTextFromAttachment = (att: PostAttachment) => {
    if (!att.dataUrl) return;
    try {
      const commaIdx = att.dataUrl.indexOf(',');
      if (commaIdx === -1) return;
      const base64 = att.dataUrl.slice(commaIdx + 1);
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const decoded = new TextDecoder('utf-8').decode(bytes).trim();
      if (!decoded) {
        setNotice('Прикреплённый файл пуст.');
        return;
      }
      setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${decoded}` : decoded).slice(0, 30000));
      setNotice(`Текст из «${att.name}» перенесён в редактор для правки.`);
    } catch {
      setNotice('Не удалось прочитать текст из этого файла. Редактирование текста доступно для .txt и .md.');
    }
  };

  const handleDeleteAttachment = async (att: PostAttachment) => {
    delete dirtyCaptionsRef.current[att.id];
    delete dirtyNamesRef.current[att.id];
    if (editingPostId && !att.id.startsWith('pending-')) {
      try {
        await deleteDoc(doc(db, 'posts', editingPostId, 'attachments', att.id));
      } catch (err) {
        reportAsyncFirestoreError(
          err,
          OperationType.DELETE,
          `posts/${editingPostId}/attachments/${att.id}`,
          'Не удалось удалить вложение.'
        );
      }
    } else {
      setAttachments((prev) => prev.filter((a) => a.id !== att.id));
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
        const batch = writeBatch(db);
        batch.update(doc(db, 'posts', editingPostId), {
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

        for (const [attId, captionVal] of Object.entries(dirtyCaptionsRef.current)) {
          if (!attId.startsWith('pending-')) {
            batch.update(doc(db, 'posts', editingPostId, 'attachments', attId), {
              caption: captionVal.slice(0, 240),
            });
          }
        }

        for (const [attId, nameVal] of Object.entries(dirtyNamesRef.current)) {
          if (!attId.startsWith('pending-')) {
            const safeName = nameVal.trim().slice(0, 160);
            if (safeName) {
              batch.update(doc(db, 'posts', editingPostId, 'attachments', attId), {
                name: safeName,
              });
            }
          }
        }

        await batch.commit();
        dirtyCaptionsRef.current = {};
        dirtyNamesRef.current = {};
        onClearInitialEdit?.();
        setNotice('Изменения в материале сохранены.');
      } else {
        const ref = doc(collection(db, 'posts'));
        const batch = writeBatch(db);

        // If saving while starter posts are active, preserve the rest of the starter library
        if (!hasFirestorePosts) {
          for (const starter of STARTER_POSTS) {
            if (starter.id === editingStarterId) continue;
            const sRef = doc(collection(db, 'posts'));
            batch.set(sRef, {
              title: starter.title,
              slug: starter.slug,
              category: starter.category,
              excerpt: starter.excerpt,
              content: starter.content,
              coverImage: starter.coverImage,
              coverCaption: starter.coverCaption,
              featured: starter.featured,
              published: true,
              readingTimeMin: starter.readingTimeMin,
              authorId: user.uid,
              authorName: authorDisplay,
              likesCount: 0,
              commentsCount: 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        batch.set(ref, {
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

        // Save any attachments queued before the post was created
        for (const att of attachments) {
          const attRef = doc(collection(db, 'posts', ref.id, 'attachments'));
          batch.set(attRef, {
            postId: ref.id,
            kind: att.kind,
            name: att.name,
            mimeType: att.mimeType,
            sizeBytes: att.sizeBytes,
            dataUrl: att.dataUrl,
            externalUrl: att.externalUrl,
            caption: att.caption.slice(0, 240),
            order: att.order,
            authorId: user.uid,
            createdAt: serverTimestamp(),
          });
        }

        await batch.commit();
        dirtyCaptionsRef.current = {};
        dirtyNamesRef.current = {};
        setEditingStarterId(null);
        setEditingPostId(ref.id);
        onClearInitialEdit?.();
        setNotice(published ? 'Материал опубликован и сохранён!' : 'Черновик сохранён.');
      }
      setActiveTab('posts');
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.WRITE,
        'posts',
        'Не удалось сохранить публикацию. Проверьте поля и попробуйте снова.'
      );
    } finally {
      setSavingPost(false);
    }
  };

  const handleTogglePostField = async (
    post: Post,
    field: 'published' | 'featured'
  ) => {
    setNotice(null);
    if (post.isStarter && !hasFirestorePosts) {
      const batch = writeBatch(db);
      const authorDisplay = (
        settings.authorName ||
        profile?.displayName ||
        user.displayName ||
        'Автор'
      ).slice(0, 100);
      for (const starter of STARTER_POSTS) {
        const ref = doc(collection(db, 'posts'));
        batch.set(ref, {
          title: starter.title,
          slug: starter.slug,
          category: starter.category,
          excerpt: starter.excerpt,
          content: starter.content,
          coverImage: starter.coverImage,
          coverCaption: starter.coverCaption,
          featured: starter.id === post.id && field === 'featured' ? !starter.featured : starter.featured,
          published: starter.id === post.id && field === 'published' ? !starter.published : starter.published,
          readingTimeMin: starter.readingTimeMin,
          authorId: user.uid,
          authorName: authorDisplay,
          likesCount: 0,
          commentsCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
        setNotice('Статус материала обновлён и сохранён.');
      } catch (err) {
        reportAsyncFirestoreError(err, OperationType.WRITE, 'posts', 'Не удалось обновить статус материала.');
      }
      return;
    }
    if (post.isStarter) return;

    try {
      await updateDoc(doc(db, 'posts', post.id), {
        [field]: !post[field],
        updatedAt: serverTimestamp(),
      });
      setNotice('Статус материала обновлён.');
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.UPDATE,
        `posts/${post.id}`,
        'Не удалось обновить статус материала.'
      );
    }
  };

  const handleDeletePost = async (post: Post) => {
    setNotice(null);
    if (post.isStarter && !hasFirestorePosts) {
      const batch = writeBatch(db);
      const authorDisplay = (
        settings.authorName ||
        profile?.displayName ||
        user.displayName ||
        'Автор'
      ).slice(0, 100);
      for (const starter of STARTER_POSTS) {
        if (starter.id === post.id) continue;
        const ref = doc(collection(db, 'posts'));
        batch.set(ref, {
          title: starter.title,
          slug: starter.slug,
          category: starter.category,
          excerpt: starter.excerpt,
          content: starter.content,
          coverImage: starter.coverImage,
          coverCaption: starter.coverCaption,
          featured: starter.featured,
          published: true,
          readingTimeMin: starter.readingTimeMin,
          authorId: user.uid,
          authorName: authorDisplay,
          likesCount: 0,
          commentsCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
        setNotice('Материал удалён.');
      } catch (err) {
        reportAsyncFirestoreError(err, OperationType.WRITE, 'posts', 'Не удалось удалить материал.');
      }
      return;
    }
    if (post.isStarter) return;

    try {
      await deleteDoc(doc(db, 'posts', post.id));
      if (editingPostId === post.id) {
        resetEditor();
      }
      setNotice('Материал удалён.');
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.DELETE,
        `posts/${post.id}`,
        'Не удалось удалить материал.'
      );
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setNotice(null);
    const cleanAuthorName = authorName.trim().slice(0, 100) || settings.authorName;
    const cleanAvatar = authorAvatar.trim().slice(0, 300000);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'siteSettings', 'main'), {
        siteTitle: siteTitle.trim().slice(0, 100) || 'Поля и Заметки',
        siteSubtitle: siteSubtitle.trim().slice(0, 300) || settings.siteSubtitle,
        heroGreeting: heroGreeting.trim().slice(0, 180) || settings.heroGreeting,
        authorName: cleanAuthorName,
        authorBio: authorBio.trim().slice(0, 2000) || settings.authorBio,
        authorManifesto: authorManifesto.trim().slice(0, 2000) || settings.authorManifesto,
        authorAvatar: cleanAvatar,
        updatedAt: serverTimestamp(),
      });
      if (profile) {
        batch.update(doc(db, 'userProfiles', user.uid), {
          displayName: cleanAuthorName.slice(0, 80),
          avatarUrl: cleanAvatar,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await refreshProfile();
      setNotice('Настройки сайта и аватар автора обновлены и сохранены.');
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.WRITE,
        'siteSettings/main',
        'Не удалось сохранить настройки сайта.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const resetLinkForm = () => {
    setEditingLinkId(null);
    setLinkLabel('');
    setLinkUrl('');
    setLinkDesc('');
    setLinkCategory('social');
    setLinkOrder(links.length + 1);
  };

  const startEditLink = (link: SiteLink) => {
    setEditingLinkId(link.id);
    setLinkLabel(link.label);
    setLinkUrl(link.url);
    setLinkDesc(link.description);
    setLinkCategory(link.category);
    setLinkOrder(link.order);
    setNotice(null);
  };

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = linkLabel.trim().slice(0, 80);
    const cleanUrl = linkUrl.trim().slice(0, 300);
    const cleanDesc = linkDesc.trim().slice(0, 240);
    const cleanOrder = Math.max(0, Math.min(100, Number(linkOrder) || 1));

    if (!cleanLabel || !cleanUrl) {
      setNotice('Укажите название и адрес ссылки.');
      return;
    }

    setSavingLink(true);
    setNotice(null);

    try {
      if (editingLinkId && !editingLinkId.startsWith('starter-')) {
        await updateDoc(doc(db, 'siteLinks', editingLinkId), {
          label: cleanLabel,
          url: cleanUrl,
          description: cleanDesc,
          category: linkCategory,
          order: cleanOrder,
          updatedAt: serverTimestamp(),
        });
        resetLinkForm();
        setNotice('Ссылка обновлена и сохранена.');
      } else if (!hasFirestoreLinks) {
        const batch = writeBatch(db);
        for (const starter of STARTER_LINKS) {
          const ref = doc(collection(db, 'siteLinks'));
          if (editingLinkId === starter.id) {
            batch.set(ref, {
              label: cleanLabel,
              url: cleanUrl,
              description: cleanDesc,
              category: linkCategory,
              order: cleanOrder,
              active: starter.active,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(ref, {
              label: starter.label,
              url: starter.url,
              description: starter.description,
              category: starter.category,
              order: starter.order,
              active: starter.active,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
        if (!editingLinkId) {
          const ref = doc(collection(db, 'siteLinks'));
          batch.set(ref, {
            label: cleanLabel,
            url: cleanUrl,
            description: cleanDesc,
            category: linkCategory,
            order: cleanOrder,
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        resetLinkForm();
        setNotice(editingLinkId ? 'Ссылка обновлена и сохранена.' : 'Ссылка добавлена.');
      } else {
        const ref = doc(collection(db, 'siteLinks'));
        await setDoc(ref, {
          label: cleanLabel,
          url: cleanUrl,
          description: cleanDesc,
          category: linkCategory,
          order: cleanOrder,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        resetLinkForm();
        setNotice('Ссылка добавлена.');
      }
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.WRITE,
        'siteLinks',
        'Не удалось сохранить ссылку.'
      );
    } finally {
      setSavingLink(false);
    }
  };

  const handleToggleLink = async (link: SiteLink) => {
    setNotice(null);
    if (link.id.startsWith('starter-') && !hasFirestoreLinks) {
      const batch = writeBatch(db);
      for (const starter of STARTER_LINKS) {
        const ref = doc(collection(db, 'siteLinks'));
        batch.set(ref, {
          label: starter.label,
          url: starter.url,
          description: starter.description,
          category: starter.category,
          order: starter.order,
          active: starter.id === link.id ? !starter.active : starter.active,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
        setNotice('Видимость ссылки обновлена.');
      } catch (err) {
        reportAsyncFirestoreError(err, OperationType.WRITE, 'siteLinks', 'Не удалось обновить ссылку.');
      }
      return;
    }
    if (link.id.startsWith('starter-')) return;

    try {
      await updateDoc(doc(db, 'siteLinks', link.id), {
        active: !link.active,
        updatedAt: serverTimestamp(),
      });
      setNotice('Видимость ссылки обновлена.');
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.UPDATE,
        `siteLinks/${link.id}`,
        'Не удалось обновить ссылку.'
      );
    }
  };

  const handleDeleteLink = async (link: SiteLink) => {
    setNotice(null);
    if (link.id.startsWith('starter-') && !hasFirestoreLinks) {
      const batch = writeBatch(db);
      for (const starter of STARTER_LINKS) {
        if (starter.id === link.id) continue;
        const ref = doc(collection(db, 'siteLinks'));
        batch.set(ref, {
          label: starter.label,
          url: starter.url,
          description: starter.description,
          category: starter.category,
          order: starter.order,
          active: starter.active,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
        if (editingLinkId === link.id) resetLinkForm();
        setNotice('Ссылка удалена.');
      } catch (err) {
        reportAsyncFirestoreError(err, OperationType.WRITE, 'siteLinks', 'Не удалось удалить ссылку.');
      }
      return;
    }
    if (link.id.startsWith('starter-')) return;

    try {
      await deleteDoc(doc(db, 'siteLinks', link.id));
      if (editingLinkId === link.id) resetLinkForm();
      setNotice('Ссылка удалена.');
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.DELETE,
        `siteLinks/${link.id}`,
        'Не удалось удалить ссылку.'
      );
    }
  };

  const handleToggleDiscussionPin = async (topic: Discussion) => {
    setNotice(null);
    if (topic.isStarter && !hasFirestoreDiscussions) {
      const batch = writeBatch(db);
      for (const starter of STARTER_DISCUSSIONS) {
        const ref = doc(collection(db, 'discussions'));
        batch.set(ref, {
          title: starter.title,
          body: starter.body,
          tag: starter.tag,
          authorId: user.uid,
          authorName: profile?.displayName || settings.authorName || 'Автор',
          authorAvatar: profile?.avatarUrl ?? settings.authorAvatar ?? '',
          repliesCount: 0,
          pinned: starter.id === topic.id ? !starter.pinned : starter.pinned,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
        setNotice('Обсуждение обновлено.');
      } catch (err) {
        reportAsyncFirestoreError(err, OperationType.WRITE, 'discussions', 'Не удалось обновить обсуждение.');
      }
      return;
    }
    if (topic.isStarter) return;

    try {
      await updateDoc(doc(db, 'discussions', topic.id), {
        pinned: !topic.pinned,
        updatedAt: serverTimestamp(),
      });
      setNotice(topic.pinned ? 'Тема откреплена.' : 'Тема закреплена.');
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.UPDATE,
        `discussions/${topic.id}`,
        'Не удалось обновить обсуждение.'
      );
    }
  };

  const handleDeleteDiscussion = async (topic: Discussion) => {
    setNotice(null);
    if (topic.isStarter && !hasFirestoreDiscussions) {
      const batch = writeBatch(db);
      for (const starter of STARTER_DISCUSSIONS) {
        if (starter.id === topic.id) continue;
        const ref = doc(collection(db, 'discussions'));
        batch.set(ref, {
          title: starter.title,
          body: starter.body,
          tag: starter.tag,
          authorId: user.uid,
          authorName: profile?.displayName || settings.authorName || 'Автор',
          authorAvatar: profile?.avatarUrl ?? settings.authorAvatar ?? '',
          repliesCount: 0,
          pinned: starter.pinned,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
        setNotice('Обсуждение удалено.');
      } catch (err) {
        reportAsyncFirestoreError(err, OperationType.WRITE, 'discussions', 'Не удалось удалить обсуждение.');
      }
      return;
    }
    if (topic.isStarter) return;

    try {
      await deleteDoc(doc(db, 'discussions', topic.id));
      setNotice('Обсуждение удалено.');
    } catch (err) {
      reportAsyncFirestoreError(
        err,
        OperationType.DELETE,
        `discussions/${topic.id}`,
        'Не удалось удалить обсуждение.'
      );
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
          <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer">
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Выбрать файл</span>
            <input
              type="file"
              accept=".txt,.md,.markdown,.html,.htm,.csv,.json,.pdf,.doc,.docx,.epub,text/*"
              onChange={handleChooseFileForAction}
              className="hidden"
            />
          </label>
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

      {/* Staged File Action Card: Edit or Publish */}
      {stagedFile && (
        <div className="bg-white dark:bg-[#1A1B18] border border-[#1B4332]/40 dark:border-[#8BA89A]/40 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-[0.1em] text-[#1B4332] dark:text-[#8BA89A]">
                Выбранный файл
              </p>
              <h2 className="font-serif text-2xl font-semibold flex flex-wrap items-center gap-2">
                <span>{stagedFile.name}</span>
                <span className="text-xs font-sans font-normal text-stone-500 tabular-nums">
                  ({formatFileSize(stagedFile.sizeBytes)})
                </span>
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setStagedFile(null)}
              className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              aria-label="Закрыть панель файла"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Название публикации
              </label>
              <input
                type="text"
                maxLength={180}
                value={stagedFile.title}
                onChange={(e) =>
                  setStagedFile((prev) => (prev ? { ...prev, title: e.target.value } : null))
                }
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Раздел
              </label>
              <select
                value={stagedFile.category}
                onChange={(e) =>
                  setStagedFile((prev) =>
                    prev ? { ...prev, category: e.target.value as PostCategory } : null
                  )
                }
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
              >
                <option value="article">Статья</option>
                <option value="story">Рассказ</option>
                <option value="philosophy">Философия и размышления</option>
              </select>
            </div>
          </div>

          {stagedFile.isText ? (
            <div className="p-3.5 rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800 space-y-1">
              <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                Предпросмотр содержимого:
              </p>
              <p className="text-xs text-stone-700 dark:text-stone-300 line-clamp-4 whitespace-pre-wrap">
                {stagedFile.content || 'Файл пуст.'}
              </p>
            </div>
          ) : (
            <p className="text-xs text-stone-600 dark:text-stone-400">
              Документ готов к прикреплению к публикации для скачивания читателями. Вы можете отредактировать заголовок и вступительный текст в редакторе или опубликовать сразу.
            </p>
          )}

          {stagedFile.dataUrl ? (
            <label className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
              <input
                type="checkbox"
                checked={stagedFile.attachDownloadFile}
                onChange={(e) =>
                  setStagedFile((prev) =>
                    prev ? { ...prev, attachDownloadFile: e.target.checked } : null
                  )
                }
                className="w-4 h-4 accent-[#1B4332]"
              />
              <span>Также прикрепить исходный файл для скачивания читателями</span>
            </label>
          ) : (
            stagedFile.tooLargeForDownload && (
              <p className="text-xs text-stone-500">
                Файл больше 500 КБ: текст можно отредактировать и опубликовать, а для скачивания файла укажите внешнюю ссылку в редакторе.
              </p>
            )
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-200 dark:border-stone-800">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleOpenStagedFileInEditor}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#1B4332] text-[#1B4332] dark:border-[#8BA89A] dark:text-[#8BA89A] hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Редактировать в редакторе</span>
              </button>

              {stagedFile.dataUrl && (
                <button
                  type="button"
                  onClick={handleAttachStagedFileToCurrent}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Прикрепить к текущему тексту</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={publishingStagedFile}
                onClick={() => handlePublishStagedFile(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
              >
                В черновики
              </button>
              <button
                type="button"
                disabled={publishingStagedFile}
                onClick={() => handlePublishStagedFile(true)}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{publishingStagedFile ? 'Публикация...' : 'Опубликовать сейчас'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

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
          <span>{editingPostId || editingStarterId ? 'Редактирование' : 'Редактор'}</span>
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
                  <span>Редактировать</span>
                </button>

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
              {editingPostId || editingStarterId ? 'Редактирование публикации' : 'Новая публикация'}
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPreviewMode((prev) => !prev)}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              >
                {previewMode ? 'Вернуться к тексту' : 'Предпросмотр'}
              </button>
              {(editingPostId || editingStarterId) && (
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
              {attachments.some((a) => a.kind === 'image') && (
                <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {attachments
                    .filter((a) => a.kind === 'image')
                    .map((img) => (
                      <figure key={img.id} className="space-y-1.5">
                        <img
                          src={img.dataUrl || img.externalUrl}
                          alt={img.caption || img.name}
                          className="rounded-xl w-full aspect-[4/3] object-cover border border-stone-200 dark:border-stone-800"
                        />
                        {img.caption && (
                          <figcaption className="text-xs italic text-stone-500">
                            {img.caption}
                          </figcaption>
                        )}
                      </figure>
                    ))}
                </div>
              )}
              {attachments.some((a) => a.kind === 'file') && (
                <div className="pt-4 space-y-2">
                  <p className="font-serif text-xl font-semibold">Прикреплённые файлы</p>
                  {attachments
                    .filter((a) => a.kind === 'file')
                    .map((f) => (
                      <div
                        key={f.id}
                        className="p-3 rounded-lg border border-stone-200 dark:border-stone-800 text-xs flex items-center justify-between"
                      >
                        <span>{f.name}</span>
                        <span className="text-stone-500">{formatFileSize(f.sizeBytes)}</span>
                      </div>
                    ))}
                </div>
              )}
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
                      readOnly={coverImage.startsWith('data:')}
                      value={coverImage.startsWith('data:') ? 'Загруженное фото' : coverImage}
                      onChange={(e) => setCoverImage(e.target.value)}
                      placeholder="/src/assets/... или https://..."
                      className="flex-1 px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                    />
                    {coverImage.startsWith('data:') && (
                      <button
                        type="button"
                        onClick={() => setCoverImage('')}
                        className="px-3 py-2 text-xs text-stone-500 rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer shrink-0"
                      >
                        Сбросить
                      </button>
                    )}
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
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer">
                      <FilePlus2 className="w-3 h-3" />
                      <span>Загрузить текст (.txt/.md)</span>
                      <input
                        type="file"
                        accept=".txt,.md,.markdown,text/plain"
                        onChange={handleImportTextFile}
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

              {/* Gallery Images & Downloadable File Attachments */}
              <div className="pt-4 border-t border-stone-200 dark:border-stone-800 space-y-6">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-xl font-semibold">
                        Картинки и иллюстрации к публикации
                      </h3>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        Можно загрузить несколько изображений с устройства или добавить по ссылке
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer">
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{attachmentBusy ? 'Загрузка...' : 'Вставить картинку'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleUploadGalleryImages}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={imageUrlInput}
                      onChange={(e) => setImageUrlInput(e.target.value)}
                      placeholder="Или вставьте ссылку на картинку (https://...)"
                      className="flex-1 px-3.5 py-2 text-xs rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                    />
                    <button
                      type="button"
                      onClick={handleAddImageByUrl}
                      disabled={attachmentBusy || !imageUrlInput.trim()}
                      className="px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                    >
                      Добавить по ссылке
                    </button>
                  </div>

                  {attachments.some((a) => a.kind === 'image') && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
                      {attachments
                        .filter((a) => a.kind === 'image')
                        .map((img) => (
                          <div
                            key={img.id}
                            className="rounded-xl border border-stone-200 dark:border-stone-800 overflow-hidden bg-[#F9F9F7] dark:bg-[#111210] flex flex-col"
                          >
                            <div className="aspect-[4/3] bg-stone-100 dark:bg-stone-900">
                              <ResilientImage
                                src={img.dataUrl || img.externalUrl}
                                alt={img.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="p-3 space-y-2">
                              <input
                                type="text"
                                maxLength={240}
                                value={img.caption}
                                onChange={(e) =>
                                  handleAttachmentCaptionChange(img.id, e.target.value)
                                }
                                onBlur={() => persistAttachmentCaption(img)}
                                placeholder="Подпись к картинке..."
                                className="w-full px-2.5 py-1.5 text-xs rounded-md bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800"
                              />
                              <div className="flex items-center justify-between text-[11px] text-stone-500">
                                <span className="truncate">{img.name}</span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAttachment(img)}
                                  className="text-red-700 dark:text-red-400 hover:underline shrink-0 ml-2 cursor-pointer"
                                >
                                  Удалить
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3 pt-2 border-t border-stone-100 dark:border-stone-800/80">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-xl font-semibold">
                        Файлы для скачивания читателями
                      </h3>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        Прикрепите документ (PDF, TXT, DOCX, EPUB до 500 КБ) или укажите ссылку на файл
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer">
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>{attachmentBusy ? 'Загрузка...' : 'Вставить файл'}</span>
                      <input
                        type="file"
                        multiple
                        onChange={handleUploadFiles}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                    <input
                      type="text"
                      value={extFileTitle}
                      onChange={(e) => setExtFileTitle(e.target.value)}
                      placeholder="Название файла (например: Сборник.pdf)"
                      className="sm:col-span-2 px-3.5 py-2 text-xs rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                    />
                    <input
                      type="text"
                      value={extFileUrl}
                      onChange={(e) => setExtFileUrl(e.target.value)}
                      placeholder="Ссылка на файл (https://...)"
                      className="sm:col-span-2 px-3.5 py-2 text-xs rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                    />
                    <button
                      type="button"
                      onClick={handleAddExternalFileLink}
                      disabled={attachmentBusy || !extFileTitle.trim() || !extFileUrl.trim()}
                      className="px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                    >
                      Прикрепить
                    </button>
                  </div>

                  {attachments.some((a) => a.kind === 'file') && (
                    <div className="space-y-2 pt-1">
                      {attachments
                        .filter((a) => a.kind === 'file')
                        .map((f) => {
                          const canExtractText =
                            Boolean(f.dataUrl) &&
                            (f.mimeType.startsWith('text/') || /\.(txt|md|markdown|csv|html|htm|json)$/i.test(f.name));
                          return (
                            <div
                              key={f.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <FileText className="w-4 h-4 text-[#1B4332] dark:text-[#8BA89A] shrink-0" />
                                <input
                                  type="text"
                                  maxLength={160}
                                  value={f.name}
                                  onChange={(e) => handleAttachmentNameChange(f.id, e.target.value)}
                                  onBlur={() => persistAttachmentName(f)}
                                  aria-label="Название прикреплённого файла"
                                  className="flex-1 min-w-0 px-2 py-1 rounded bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 font-medium"
                                />
                                <span className="text-stone-500 shrink-0 tabular-nums">
                                  ({formatFileSize(f.sizeBytes)})
                                </span>
                              </div>
                              <div className="flex items-center gap-3 shrink-0">
                                {canExtractText && (
                                  <button
                                    type="button"
                                    onClick={() => handleLoadTextFromAttachment(f)}
                                    className="text-[#1B4332] dark:text-[#8BA89A] hover:underline cursor-pointer"
                                  >
                                    Редактировать текст
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAttachment(f)}
                                  className="text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                                >
                                  Удалить
                                </button>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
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

          {notice && (
            <p className="text-xs text-[#1B4332] dark:text-[#8BA89A]">{notice}</p>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-stone-200 dark:border-stone-800">
            <button
              type="button"
              onClick={() => {
                onClearInitialEdit?.();
                setActiveTab('posts');
              }}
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
                : editingPostId || editingStarterId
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

          <div className="space-y-3">
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              Аватар автора (URL или загрузка фото)
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <Avatar
                src={authorAvatar}
                name={authorName || 'Автор'}
                size="lg"
              />
              <div className="flex-1 flex flex-wrap gap-2">
                <input
                  type="text"
                  readOnly={authorAvatar.startsWith('data:')}
                  value={authorAvatar.startsWith('data:') ? 'Загруженное фото' : authorAvatar}
                  onChange={(e) => setAuthorAvatar(e.target.value)}
                  placeholder="https://... или выберите файл"
                  className="flex-1 min-w-[200px] px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                />
                {authorAvatar && (
                  <button
                    type="button"
                    onClick={() => setAuthorAvatar('')}
                    className="px-3 py-2 text-xs text-stone-500 rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer shrink-0"
                  >
                    Удалить фото
                  </button>
                )}
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Загрузить фото</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const compressed = await compressImageFile(file, 700, 180000);
                        setAuthorAvatar(compressed);
                      } catch (err) {
                        setNotice(
                          err instanceof Error ? err.message : 'Ошибка загрузки изображения.'
                        );
                      } finally {
                        e.target.value = '';
                      }
                    }}
                    className="hidden"
                  />
                </label>
                {profile &&
                  (profile.avatarUrl !== authorAvatar ||
                    profile.displayName !== authorName) && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthorAvatar(profile.avatarUrl);
                        if (profile.displayName) {
                          setAuthorName(profile.displayName);
                        }
                      }}
                      className="px-3 py-2 text-xs font-medium rounded-lg border border-[#1B4332]/40 dark:border-[#8BA89A]/40 text-[#1B4332] dark:text-[#8BA89A] hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer shrink-0"
                    >
                      Взять из профиля
                    </button>
                  )}
              </div>
            </div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              Аватар и имя автора автоматически синхронизируются с вашим личным профилем.
            </p>
          </div>

          {notice && (
            <p className="text-xs text-[#1B4332] dark:text-[#8BA89A]">{notice}</p>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] disabled:opacity-50 cursor-pointer"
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
            onSubmit={handleSaveLink}
            className="lg:col-span-5 bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 h-fit"
          >
            <h2 className="font-serif text-2xl font-semibold">
              {editingLinkId ? 'Редактировать ссылку' : 'Добавить ссылку'}
            </h2>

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

            {notice && (
              <p className="text-xs text-[#1B4332] dark:text-[#8BA89A]">{notice}</p>
            )}

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={savingLink}
                className="flex-1 py-2.5 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] disabled:opacity-50 cursor-pointer"
              >
                {savingLink
                  ? 'Сохранение...'
                  : editingLinkId
                    ? 'Сохранить изменения'
                    : 'Добавить ссылку'}
              </button>
              {editingLinkId && (
                <button
                  type="button"
                  onClick={resetLinkForm}
                  className="px-4 py-2.5 text-sm text-stone-600 dark:text-stone-400 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer"
                >
                  Отмена
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {links.map((link) => (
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

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditLink(link)}
                    className="p-1.5 text-stone-600 dark:text-stone-300 rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                    aria-label="Редактировать ссылку"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleLink(link)}
                    className="px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                  >
                    {link.active ? 'Скрыть' : 'Показать'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteLink(link)}
                    className="p-1.5 text-red-700 dark:text-red-400 rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    aria-label="Удалить ссылку"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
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
                <p
                  onClick={() => onOpenTopic(topic.id)}
                  className="font-serif text-xl font-semibold cursor-pointer hover:text-[#1B4332] dark:hover:text-[#8BA89A]"
                >
                  {topic.title}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                <button
                  type="button"
                  onClick={() => onOpenTopic(topic.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Открыть</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleDiscussionPin(topic)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                >
                  <Pin className="w-3.5 h-3.5" />
                  <span>{topic.pinned ? 'Открепить' : 'Закрепить'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteDiscussion(topic)}
                  className="p-1.5 text-red-700 dark:text-red-400 rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  aria-label="Удалить обсуждение"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
