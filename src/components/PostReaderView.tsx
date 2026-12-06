import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CornerDownRight,
  Heart,
  MessageSquare,
  Pencil,
  Send,
  Trash2,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  CATEGORY_LABELS,
  formatRuDate,
  formatRuDateTime,
  parseContentBlocks,
} from '../lib/utils';
import { PageRoute, Post, PostComment } from '../types';
import { Avatar, ResilientImage } from './ResilientImage';

interface PostReaderViewProps {
  post: Post;
  isBookmarked: boolean;
  onToggleBookmark: (post: Post) => void;
  onBack: () => void;
  onNavigate: (route: PageRoute) => void;
  onEditPost?: (post: Post) => void;
}

export function PostReaderView({
  post,
  isBookmarked,
  onToggleBookmark,
  onBack,
  onNavigate,
  onEditPost,
}: PostReaderViewProps) {
  const { user, profile, isAdmin, signInWithGoogle } = useAuth();
  const [scrollProgress, setScrollProgress] = useState(0);
  const [hasLiked, setHasLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(post.likesCount);
  const [likeBusy, setLikeBusy] = useState(false);

  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(!post.isStarter);
  const [commentText, setCommentText] = useState('');
  const [replyTarget, setReplyTarget] = useState<PostComment | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  useEffect(() => {
    setLikesCount(post.likesCount);
  }, [post.id, post.likesCount]);

  // Reading depth progress bar
  useEffect(() => {
    const onScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      if (total <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(100, Math.max(0, (window.scrollY / total) * 100)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [post.id]);

  // Check if user liked this Firestore post
  useEffect(() => {
    if (post.isStarter || !user) {
      setHasLiked(false);
      return;
    }
    let cancelled = false;
    const likeRef = doc(db, 'posts', post.id, 'likes', user.uid);
    getDoc(likeRef)
      .then((snap) => {
        if (!cancelled) setHasLiked(snap.exists());
      })
      .catch(() => {
        if (!cancelled) setHasLiked(false);
      });
    return () => {
      cancelled = true;
    };
  }, [post.id, post.isStarter, user]);

  // Subscribe to comments on Firestore post
  useEffect(() => {
    if (post.isStarter) {
      setComments([]);
      setCommentsLoading(false);
      return;
    }

    setCommentsLoading(true);
    const path = `posts/${post.id}/comments`;
    const q = query(collection(db, path), where('postId', '==', post.id), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PostComment, 'id'>),
        }));
        list.sort((a, b) => {
          const tA = a.createdAt instanceof Date ? a.createdAt.getTime() : a.createdAt.toMillis();
          const tB = b.createdAt instanceof Date ? b.createdAt.getTime() : b.createdAt.toMillis();
          return tA - tB;
        });
        setComments(list);
        setCommentsLoading(false);
      },
      (err) => {
        setCommentsLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return unsubscribe;
  }, [post.id, post.isStarter]);

  if (fatalError) {
    throw fatalError;
  }

  const contentBlocks = useMemo(() => parseContentBlocks(post.content), [post.content]);

  const handleToggleLike = async () => {
    if (post.isStarter) {
      setActionNotice(
        isAdmin
          ? 'Это демонстрационный образец. Опубликуйте стартовую подборку в «Студии автора», чтобы включить лайки и комментарии.'
          : 'Эта публикация представлена в ознакомительном режиме.'
      );
      return;
    }
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (likeBusy) return;

    setLikeBusy(true);
    setActionNotice(null);
    const batch = writeBatch(db);
    const likeRef = doc(db, 'posts', post.id, 'likes', user.uid);
    const postRef = doc(db, 'posts', post.id);

    try {
      if (hasLiked) {
        batch.delete(likeRef);
        batch.update(postRef, { likesCount: increment(-1) });
        await batch.commit();
        setHasLiked(false);
        setLikesCount((c) => Math.max(0, c - 1));
      } else {
        batch.set(likeRef, {
          userId: user.uid,
          postId: post.id,
          createdAt: serverTimestamp(),
        });
        batch.update(postRef, { likesCount: increment(1) });
        await batch.commit();
        setHasLiked(true);
        setLikesCount((c) => c + 1);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `posts/${post.id}/likes/${user.uid}`);
    } finally {
      setLikeBusy(false);
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (post.isStarter) {
      setActionNotice(
        isAdmin
          ? 'Опубликуйте стартовую подборку в «Студии автора», чтобы читатели могли оставлять комментарии.'
          : 'Комментарии доступны для опубликованных материалов автора.'
      );
      return;
    }
    if (!user) {
      await signInWithGoogle();
      return;
    }

    const trimmed = commentText.trim();
    if (!trimmed || submitting) return;

    setSubmitting(true);
    setActionNotice(null);

    const commentRef = doc(collection(db, 'posts', post.id, 'comments'));
    const myCommentRef = doc(db, 'users', user.uid, 'myComments', commentRef.id);
    const postRef = doc(db, 'posts', post.id);

    const senderName = (profile?.displayName || user.displayName || 'Читатель').slice(0, 100);
    const senderAvatar = (profile?.avatarUrl || '').slice(0, 300000);
    const safeTitle = post.title.slice(0, 180);

    const batch = writeBatch(db);
    batch.set(commentRef, {
      postId: post.id,
      postTitle: safeTitle,
      authorId: user.uid,
      authorName: senderName,
      authorAvatar: senderAvatar,
      parentId: replyTarget ? replyTarget.id : null,
      replyToName: replyTarget ? replyTarget.authorName.slice(0, 100) : '',
      content: trimmed.slice(0, 2000),
      edited: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(myCommentRef, {
      commentId: commentRef.id,
      postId: post.id,
      postTitle: safeTitle,
      authorId: user.uid,
      content: trimmed.slice(0, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(postRef, { commentsCount: increment(1) });

    // Notify replied-to user or post author
    const recipientId = replyTarget ? replyTarget.authorId : post.authorId;
    if (recipientId && recipientId !== user.uid && /^[a-zA-Z0-9_\-]+$/.test(recipientId)) {
      const notifRef = doc(collection(db, 'users', recipientId, 'notifications'));
      batch.set(notifRef, {
        recipientId,
        senderId: user.uid,
        senderName,
        type: replyTarget ? 'reply' : 'comment',
        targetType: 'post',
        targetId: post.id,
        targetTitle: safeTitle,
        snippet: trimmed.slice(0, 240),
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      setCommentText('');
      setReplyTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `posts/${post.id}/comments/${commentRef.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (comment: PostComment) => {
    if (!user) return;
    const trimmed = editingText.trim();
    if (!trimmed) return;

    const batch = writeBatch(db);
    batch.update(doc(db, 'posts', post.id, 'comments', comment.id), {
      content: trimmed.slice(0, 2000),
      edited: true,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', comment.authorId, 'myComments', comment.id), {
      content: trimmed.slice(0, 2000),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setEditingId(null);
      setEditingText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posts/${post.id}/comments/${comment.id}`);
    }
  };

  const handleDeleteComment = async (comment: PostComment) => {
    if (!user) return;
    const batch = writeBatch(db);
    batch.delete(doc(db, 'posts', post.id, 'comments', comment.id));
    batch.delete(doc(db, 'users', comment.authorId, 'myComments', comment.id));
    batch.update(doc(db, 'posts', post.id), {
      commentsCount: increment(-1),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${post.id}/comments/${comment.id}`);
    }
  };

  const rootComments = comments.filter((c) => !c.parentId);
  const repliesByParent = useMemo(() => {
    const map = new Map<string, PostComment[]>();
    for (const c of comments) {
      if (c.parentId) {
        const arr = map.get(c.parentId) || [];
        arr.push(c);
        map.set(c.parentId, arr);
      }
    }
    return map;
  }, [comments]);

  const categoryRoute: PageRoute =
    post.category === 'article'
      ? 'articles'
      : post.category === 'story'
        ? 'stories'
        : 'philosophy';

  return (
    <article className="pb-16">
      {/* Subtle reading progress hairline */}
      <div className="fixed top-16 left-0 right-0 h-[2px] z-30 bg-transparent pointer-events-none">
        <div
          className="h-full bg-[#1B4332] dark:bg-[#8BA89A] transition-all duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      <div className="max-w-3xl mx-auto pt-8 sm:pt-12 space-y-10">
        {/* Top breadcrumb & controls */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm text-stone-600 dark:text-stone-400 hover:text-[#141413] dark:hover:text-[#ECECE8] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Назад</span>
          </button>

          {isAdmin && !post.isStarter && onEditPost && (
            <button
              type="button"
              onClick={() => onEditPost(post)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Редактировать материал</span>
            </button>
          )}
        </div>

        {/* Article Header */}
        <header className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 tabular-nums">
            <button
              type="button"
              onClick={() => onNavigate(categoryRoute)}
              className="font-medium text-[#1B4332] dark:text-[#8BA89A] hover:underline cursor-pointer"
            >
              {CATEGORY_LABELS[post.category]}
            </button>
            <span aria-hidden="true">·</span>
            <span>{formatRuDate(post.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span>{post.readingTimeMin} мин чтения</span>
            <span aria-hidden="true">·</span>
            <span>{post.authorName}</span>
          </div>

          <h1 className="font-serif text-3xl sm:text-5xl font-semibold leading-[1.12] text-[#141413] dark:text-[#ECECE8] [text-wrap:balance]">
            {post.title}
          </h1>

          <p className="text-lg text-stone-600 dark:text-stone-400 leading-relaxed">
            {post.excerpt}
          </p>
        </header>

        {/* Cover Photography */}
        {post.coverImage && (
          <figure className="space-y-2.5">
            <div className="aspect-[16/10] w-full rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800 bg-stone-100 dark:bg-stone-900">
              <ResilientImage
                src={post.coverImage}
                alt={post.title}
                fallbackTitle={post.title}
                className="w-full h-full object-cover"
              />
            </div>
            {post.coverCaption && (
              <figcaption className="text-xs font-serif italic text-stone-500 dark:text-stone-400">
                {post.coverCaption}
              </figcaption>
            )}
          </figure>
        )}

        {/* Editorial Body Prose */}
        <div className="max-w-2xl mx-auto space-y-6 text-[17px] sm:text-[18px] leading-[1.8] text-[#1C1C1A] dark:text-[#E2E2DD]">
          {contentBlocks.map((block, index) => {
            if (block.type === 'heading') {
              return (
                <h2
                  key={index}
                  className="font-serif text-2xl sm:text-3xl font-semibold text-[#141413] dark:text-[#ECECE8] pt-6 pb-1"
                >
                  {block.text}
                </h2>
              );
            }
            if (block.type === 'quote') {
              return (
                <blockquote
                  key={index}
                  className="my-8 py-6 px-4 border-y border-stone-200 dark:border-stone-800 font-serif italic text-2xl sm:text-[26px] leading-relaxed text-center text-[#141413] dark:text-[#ECECE8]"
                >
                  {block.text}
                </blockquote>
              );
            }
            if (block.type === 'image') {
              return (
                <figure key={index} className="my-8 space-y-2">
                  <div className="rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800">
                    <ResilientImage
                      src={block.src}
                      alt={block.caption || post.title}
                      className="w-full h-auto object-cover"
                    />
                  </div>
                  {block.caption && (
                    <figcaption className="text-xs font-serif italic text-stone-500 dark:text-stone-400 text-center">
                      {block.caption}
                    </figcaption>
                  )}
                </figure>
              );
            }
            return (
              <p key={index} className={index === 0 ? 'drop-cap' : ''}>
                {block.text}
              </p>
            );
          })}
        </div>

        {/* Interaction Bar: Likes + Bookmarks */}
        <div className="max-w-2xl mx-auto pt-8 border-t border-stone-200 dark:border-stone-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleToggleLike}
                disabled={likeBusy}
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors cursor-pointer tabular-nums ${
                  hasLiked
                    ? 'bg-[#1B4332] text-white border-[#1B4332] dark:bg-[#8BA89A] dark:text-[#111210] dark:border-[#8BA89A]'
                    : 'bg-white dark:bg-[#1A1B18] border-stone-200 dark:border-stone-800 hover:border-stone-400'
                }`}
              >
                <Heart
                  className="w-4 h-4"
                  fill={hasLiked ? 'currentColor' : 'none'}
                />
                <span>Нравится · {likesCount}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleBookmark(post)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                  isBookmarked
                    ? 'border-[#1B4332] text-[#1B4332] dark:border-[#8BA89A] dark:text-[#8BA89A] bg-stone-100 dark:bg-stone-800/60'
                    : 'bg-white dark:bg-[#1A1B18] border-stone-200 dark:border-stone-800 hover:border-stone-400'
                }`}
              >
                <Bookmark
                  className="w-4 h-4"
                  fill={isBookmarked ? 'currentColor' : 'none'}
                />
                <span>{isBookmarked ? 'В избранном' : 'В избранное'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-sm text-stone-500 dark:text-stone-400 tabular-nums">
              <MessageSquare className="w-4 h-4" />
              <span>Комментариев: {post.isStarter ? post.commentsCount : comments.length}</span>
            </div>
          </div>

          {actionNotice && (
            <p className="text-xs text-stone-600 dark:text-stone-400 bg-stone-100 dark:bg-stone-900 px-4 py-2.5 rounded-lg">
              {actionNotice}
            </p>
          )}
        </div>

        {/* Comments Section */}
        <section className="max-w-2xl mx-auto pt-8 border-t border-stone-200 dark:border-stone-800 space-y-8">
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#141413] dark:text-[#ECECE8]">
            Обсуждение и отклики
          </h2>

          {/* New comment form */}
          <form onSubmit={handleSubmitComment} className="space-y-3">
            {replyTarget && (
              <div className="flex items-center justify-between text-xs text-stone-600 dark:text-stone-400 bg-stone-100 dark:bg-stone-900 px-3.5 py-2 rounded-lg">
                <span>
                  Ответ читателю <strong>{replyTarget.authorName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  className="hover:underline cursor-pointer"
                >
                  Отменить
                </button>
              </div>
            )}

            <textarea
              rows={3}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              maxLength={2000}
              placeholder={
                user
                  ? 'Поделитесь мыслями об этом тексте...'
                  : 'Войдите через Google, чтобы оставить комментарий...'
              }
              className="w-full p-4 text-sm rounded-xl bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 focus:outline-none focus:border-[#1B4332] dark:focus:border-[#8BA89A] resize-y"
            />

            <div className="flex items-center justify-between gap-4">
              <span className="text-xs text-stone-400 tabular-nums">
                {commentText.length} / 2000
              </span>
              {user ? (
                <button
                  type="submit"
                  disabled={submitting || !commentText.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] disabled:opacity-50 hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Отправка...' : 'Опубликовать'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => signInWithGoogle()}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] hover:opacity-90 cursor-pointer"
                >
                  Войти и прокомментировать
                </button>
              )}
            </div>
          </form>

          {/* Comment list */}
          {commentsLoading ? (
            <p className="text-sm text-stone-500">Загрузка комментариев...</p>
          ) : rootComments.length === 0 ? (
            <p className="text-sm text-stone-500 dark:text-stone-400 py-6 text-center border border-stone-200/70 dark:border-stone-800 rounded-xl">
              Пока нет комментариев. Станьте первым, кто поделится впечатлением.
            </p>
          ) : (
            <div className="space-y-6">
              {rootComments.map((comment) => {
                const replies = repliesByParent.get(comment.id) || [];
                return (
                  <div
                    key={comment.id}
                    className="space-y-4 pb-6 border-b border-stone-200/70 dark:border-stone-800/80 last:border-b-0"
                  >
                    <CommentRow
                      comment={comment}
                      currentUserId={user?.uid}
                      isAdmin={isAdmin}
                      isEditing={editingId === comment.id}
                      editingText={editingText}
                      onEditingTextChange={setEditingText}
                      onStartEdit={() => {
                        setEditingId(comment.id);
                        setEditingText(comment.content);
                      }}
                      onCancelEdit={() => {
                        setEditingId(null);
                        setEditingText('');
                      }}
                      onSaveEdit={() => handleSaveEdit(comment)}
                      onDelete={() => handleDeleteComment(comment)}
                      onReply={() => setReplyTarget(comment)}
                    />

                    {replies.length > 0 && (
                      <div className="pl-6 sm:pl-10 space-y-4">
                        {replies.map((reply) => (
                          <div
                            key={reply.id}
                            className="p-4 rounded-xl bg-stone-100/70 dark:bg-stone-900/50 border border-stone-200/70 dark:border-stone-800"
                          >
                            <CommentRow
                              comment={reply}
                              currentUserId={user?.uid}
                              isAdmin={isAdmin}
                              isEditing={editingId === reply.id}
                              editingText={editingText}
                              onEditingTextChange={setEditingText}
                              onStartEdit={() => {
                                setEditingId(reply.id);
                                setEditingText(reply.content);
                              }}
                              onCancelEdit={() => {
                                setEditingId(null);
                                setEditingText('');
                              }}
                              onSaveEdit={() => handleSaveEdit(reply)}
                              onDelete={() => handleDeleteComment(reply)}
                              onReply={() =>
                                setReplyTarget({
                                  ...comment,
                                  authorId: reply.authorId,
                                  authorName: reply.authorName,
                                })
                              }
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </article>
  );
}

interface CommentRowProps {
  comment: PostComment;
  currentUserId?: string;
  isAdmin: boolean;
  isEditing: boolean;
  editingText: string;
  onEditingTextChange: (val: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onDelete: () => void;
  onReply: () => void;
}

function CommentRow({
  comment,
  currentUserId,
  isAdmin,
  isEditing,
  editingText,
  onEditingTextChange,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
  onReply,
}: CommentRowProps) {
  const canEdit = currentUserId === comment.authorId;
  const canDelete = currentUserId === comment.authorId || isAdmin;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Avatar src={comment.authorAvatar} name={comment.authorName} size="sm" />
          <div className="flex flex-wrap items-center gap-x-2 text-xs">
            <span className="font-semibold text-[#141413] dark:text-[#ECECE8]">
              {comment.authorName}
            </span>
            {comment.replyToName && (
              <span className="text-stone-500 dark:text-stone-400">
                ответ для {comment.replyToName}
              </span>
            )}
            <span aria-hidden="true" className="text-stone-400">·</span>
            <span className="text-stone-500 dark:text-stone-400 tabular-nums">
              {formatRuDateTime(comment.createdAt)}
            </span>
            {comment.edited && (
              <span className="text-stone-400 italic">(изменено)</span>
            )}
          </div>
        </div>
      </div>

      {isEditing ? (
        <div className="space-y-2 pt-1">
          <textarea
            rows={2}
            value={editingText}
            onChange={(e) => onEditingTextChange(e.target.value)}
            maxLength={2000}
            className="w-full p-3 text-sm rounded-lg bg-white dark:bg-[#1A1B18] border border-stone-300 dark:border-stone-700 focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSaveEdit}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] cursor-pointer"
            >
              Сохранить
            </button>
            <button
              type="button"
              onClick={onCancelEdit}
              className="px-3 py-1.5 text-xs text-stone-600 dark:text-stone-400 hover:underline cursor-pointer"
            >
              Отмена
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-[#222220] dark:text-[#E0E0DA] leading-relaxed whitespace-pre-wrap">
          {comment.content}
        </p>
      )}

      {!isEditing && (
        <div className="flex items-center gap-4 text-xs text-stone-500 dark:text-stone-400">
          <button
            type="button"
            onClick={onReply}
            className="inline-flex items-center gap-1 hover:text-[#141413] dark:hover:text-[#ECECE8] cursor-pointer"
          >
            <CornerDownRight className="w-3.5 h-3.5" />
            <span>Ответить</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={onStartEdit}
              className="inline-flex items-center gap-1 hover:text-[#141413] dark:hover:text-[#ECECE8] cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span>Изменить</span>
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="inline-flex items-center gap-1 hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Удалить</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
