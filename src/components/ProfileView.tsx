import React, { useEffect, useState } from 'react';
import {
  Bell,
  Bookmark as BookmarkIcon,
  Check,
  LogOut,
  MessageSquare,
  Moon,
  Pencil,
  Shield,
  Sun,
  Trash2,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  CATEGORY_SHORT_LABELS,
  compressImageFile,
  formatRuDateTime,
  toDate,
} from '../lib/utils';
import { PageRoute, Post, SiteSettings, UserCommentIndex } from '../types';
import { Avatar } from './ResilientImage';

interface ProfileViewProps {
  posts: Post[];
  settings: SiteSettings;
  onOpenPost: (post: Post) => void;
  onOpenTopic: (topicId: string) => void;
  onNavigate: (route: PageRoute) => void;
}

type ProfileTab = 'account' | 'notifications' | 'bookmarks' | 'comments';

export function ProfileView({
  posts,
  settings,
  onOpenPost,
  onOpenTopic,
  onNavigate,
}: ProfileViewProps) {
  const {
    user,
    isAdmin,
    profile,
    privateInfo,
    bookmarks,
    notifications,
    unreadCount,
    darkMode,
    toggleDarkMode,
    signInWithGoogle,
    signOut,
    refreshProfile,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<ProfileTab>('account');

  // Profile edit state
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl || '');
  const [notifyOnReplies, setNotifyOnReplies] = useState(
    privateInfo?.notifyOnReplies ?? true
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  // User's own comments
  const [myComments, setMyComments] = useState<UserCommentIndex[]>([]);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [fatalError, setFatalError] = useState<Error | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setBio(profile.bio);
      setAvatarUrl(profile.avatarUrl);
    }
  }, [profile]);

  useEffect(() => {
    if (privateInfo) {
      setNotifyOnReplies(privateInfo.notifyOnReplies);
    }
  }, [privateInfo]);

  useEffect(() => {
    if (!user) {
      setMyComments([]);
      return;
    }

    const path = `users/${user.uid}/myComments`;
    const q = query(collection(db, path), where('authorId', '==', user.uid), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<UserCommentIndex, 'id'>),
        }));
        list.sort((a, b) => toDate(b.createdAt).getTime() - toDate(a.createdAt).getTime());
        setMyComments(list);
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
  }, [user]);

  if (fatalError) {
    throw fatalError;
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto py-20 text-center space-y-6">
        <h1 className="font-serif text-4xl font-semibold">Личный кабинет</h1>
        <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400 leading-relaxed">
          Войдите с помощью аккаунта Google, чтобы настроить профиль и аватар, сохранять избранные статьи, управлять своими комментариями и получать уведомления об ответах.
        </p>
        <button
          type="button"
          onClick={() => signInWithGoogle()}
          className="px-6 py-3 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] hover:opacity-90 cursor-pointer"
        >
          Войти через Google
        </button>
      </div>
    );
  }

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileNotice(null);
    try {
      const compressed = await compressImageFile(file, 400, 160000);
      setAvatarUrl(compressed);
    } catch (err) {
      setProfileNotice(err instanceof Error ? err.message : 'Ошибка загрузки изображения.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setProfileNotice('Укажите имя читателя.');
      return;
    }

    setSavingProfile(true);
    setProfileNotice(null);
    const cleanName = displayName.trim().slice(0, 80);
    const cleanAvatar = avatarUrl.trim().slice(0, 300000);
    const batch = writeBatch(db);
    batch.update(doc(db, 'userProfiles', user.uid), {
      displayName: cleanName,
      bio: bio.trim().slice(0, 400),
      avatarUrl: cleanAvatar,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', user.uid, 'private', 'info'), {
      notifyOnReplies,
      updatedAt: serverTimestamp(),
    });
    if (isAdmin) {
      batch.set(doc(db, 'siteSettings', 'main'), {
        siteTitle: (settings.siteTitle || 'Поля и Заметки').slice(0, 100),
        siteSubtitle: (settings.siteSubtitle || 'Авторский журнал').slice(0, 300),
        heroGreeting: (settings.heroGreeting || 'Тексты о тишине').slice(0, 180),
        authorName: (cleanName || settings.authorName || 'Автор').slice(0, 100),
        authorBio: (settings.authorBio || 'Личный авторский проект.').slice(0, 2000),
        authorManifesto: (settings.authorManifesto || 'Письмо как форма внимания.').slice(0, 2000),
        authorAvatar: cleanAvatar,
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      await refreshProfile();
      setProfileNotice('Профиль успешно обновлён.');
    } catch (err) {
      setProfileNotice('Не удалось сохранить профиль. Попробуйте ещё раз.');
      try {
        handleFirestoreError(err, OperationType.UPDATE, `userProfiles/${user.uid}`);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleMarkNotificationRead = async (notifId: string) => {
    try {
      await updateDoc(doc(db, 'users', user.uid, 'notifications', notifId), {
        read: true,
      });
    } catch (err) {
      try {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `users/${user.uid}/notifications/${notifId}`
        );
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    for (const item of unread.slice(0, 40)) {
      batch.update(doc(db, 'users', user.uid, 'notifications', item.id), { read: true });
    }
    try {
      await batch.commit();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/notifications`);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  const handleRemoveBookmark = async (postId: string) => {
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'bookmarks', postId));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/bookmarks/${postId}`);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  const handleUpdateMyComment = async (item: UserCommentIndex) => {
    const trimmed = editingCommentText.trim();
    if (!trimmed) return;
    const batch = writeBatch(db);
    batch.update(doc(db, 'posts', item.postId, 'comments', item.commentId), {
      content: trimmed.slice(0, 2000),
      edited: true,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', user.uid, 'myComments', item.id), {
      content: trimmed.slice(0, 2000),
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      setEditingCommentId(null);
      setEditingCommentText('');
    } catch (err) {
      try {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `users/${user.uid}/myComments/${item.id}`
        );
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  const handleDeleteMyComment = async (item: UserCommentIndex) => {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'posts', item.postId, 'comments', item.commentId));
    batch.delete(doc(db, 'users', user.uid, 'myComments', item.id));
    try {
      await batch.commit();
    } catch (err) {
      try {
        handleFirestoreError(
          err,
          OperationType.DELETE,
          `users/${user.uid}/myComments/${item.id}`
        );
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-10 sm:py-14 space-y-10">
      {/* Top profile card */}
      <div className="bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <Avatar src={avatarUrl} name={displayName || 'Читатель'} size="lg" />
          <div className="space-y-1">
            <h1 className="font-serif text-3xl font-semibold text-[#141413] dark:text-[#ECECE8]">
              {profile?.displayName || user.displayName || 'Читатель'}
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {privateInfo?.email || user.email}
            </p>
            {profile?.bio && (
              <p className="text-sm text-stone-600 dark:text-stone-400 max-w-md pt-1">
                {profile.bio}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Студия автора</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleDarkMode}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? 'Светлая' : 'Тёмная'}</span>
          </button>
          <button
            type="button"
            onClick={() => signOut()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 hover:text-red-700 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Выйти</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 dark:bg-stone-800/80 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('account')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'account'
              ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
              : 'text-stone-600 dark:text-stone-400'
          }`}
        >
          <UserIcon className="w-3.5 h-3.5" />
          <span>Настройки профиля</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
            activeTab === 'notifications'
              ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
              : 'text-stone-600 dark:text-stone-400'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          <span>Уведомления {unreadCount > 0 ? `(${unreadCount})` : ''}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('bookmarks')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
            activeTab === 'bookmarks'
              ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
              : 'text-stone-600 dark:text-stone-400'
          }`}
        >
          <BookmarkIcon className="w-3.5 h-3.5" />
          <span>Избранное ({bookmarks.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('comments')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
            activeTab === 'comments'
              ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
              : 'text-stone-600 dark:text-stone-400'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Мои комментарии ({myComments.length})</span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'account' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-6 sm:p-8 space-y-6"
        >
          <h2 className="font-serif text-2xl font-semibold">Редактирование профиля</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Имя на сайте
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800 focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Аватар (ссылка или загрузка файла)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly={avatarUrl.startsWith('data:')}
                  value={avatarUrl.startsWith('data:') ? 'Загруженное изображение' : avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800 focus:outline-none focus:border-[#1B4332]"
                />
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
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
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>
              </div>
              {isAdmin && (
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  Имя и аватар из профиля автоматически обновляют данные автора на всём сайте.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              Несколько слов о себе
            </label>
            <textarea
              rows={3}
              maxLength={400}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Что вам интересно читать и обсуждать..."
              className="w-full p-3.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800 focus:outline-none focus:border-[#1B4332]"
            />
          </div>

          <label className="flex items-center gap-3 text-sm text-stone-700 dark:text-stone-300 cursor-pointer">
            <input
              type="checkbox"
              checked={notifyOnReplies}
              onChange={(e) => setNotifyOnReplies(e.target.checked)}
              className="w-4 h-4 accent-[#1B4332]"
            />
            <span>Получать уведомления о новых ответах на комментарии и темы</span>
          </label>

          {profileNotice && (
            <p className="text-xs text-[#1B4332] dark:text-[#8BA89A]">{profileNotice}</p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] disabled:opacity-50 cursor-pointer"
            >
              {savingProfile ? 'Сохранение...' : 'Сохранить изменения'}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'notifications' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl font-semibold">Уведомления</h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B4332] dark:text-[#8BA89A] hover:underline cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Отметить все прочитанными</span>
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="py-12 text-center border border-stone-200 dark:border-stone-800 rounded-xl bg-white dark:bg-[#1A1B18] text-sm text-stone-500">
              Новых уведомлений пока нет.
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`p-5 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    notif.read
                      ? 'bg-white dark:bg-[#1A1B18] border-stone-200 dark:border-stone-800'
                      : 'bg-stone-100/90 dark:bg-stone-900 border-[#1B4332]/40 dark:border-[#8BA89A]/40'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                      <span className="font-semibold text-[#141413] dark:text-[#ECECE8]">
                        {notif.senderName}
                      </span>
                      <span>
                        {notif.type === 'comment'
                          ? 'прокомментировал(а) материал'
                          : notif.type === 'reply'
                            ? 'ответил(а) на ваш комментарий в'
                            : 'ответил(а) в обсуждении'}
                      </span>
                      <span className="font-medium text-[#1B4332] dark:text-[#8BA89A]">
                        «{notif.targetTitle}»
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatRuDateTime(notif.createdAt)}</span>
                    </div>
                    <p className="text-sm text-stone-600 dark:text-stone-400 line-clamp-2">
                      {notif.snippet}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {!notif.read && (
                      <button
                        type="button"
                        onClick={() => handleMarkNotificationRead(notif.id)}
                        className="text-xs text-stone-500 hover:text-[#141413] cursor-pointer"
                      >
                        Прочитано
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (!notif.read) handleMarkNotificationRead(notif.id);
                        if (notif.targetType === 'post') {
                          const targetPost = posts.find((p) => p.id === notif.targetId);
                          if (targetPost) onOpenPost(targetPost);
                        } else {
                          onOpenTopic(notif.targetId);
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-300 dark:border-stone-700 hover:bg-stone-200/60 dark:hover:bg-stone-800 cursor-pointer"
                    >
                      Перейти
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'bookmarks' && (
        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold">Избранные материалы</h2>

          {bookmarks.length === 0 ? (
            <div className="py-12 text-center border border-stone-200 dark:border-stone-800 rounded-xl bg-white dark:bg-[#1A1B18] text-sm text-stone-500">
              Вы ещё не сохранили ни одного материала в избранное.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {bookmarks.map((bm) => (
                <div
                  key={bm.id}
                  className="bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <span className="text-xs font-medium text-[#1B4332] dark:text-[#8BA89A]">
                      {CATEGORY_SHORT_LABELS[bm.postCategory]}
                    </span>
                    <h3
                      onClick={() => {
                        const found = posts.find((p) => p.id === bm.postId);
                        if (found) onOpenPost(found);
                      }}
                      className="font-serif text-xl font-semibold cursor-pointer hover:text-[#1B4332] dark:hover:text-[#8BA89A]"
                    >
                      {bm.postTitle}
                    </h3>
                    <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-2">
                      {bm.postExcerpt}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-stone-100 dark:border-stone-800 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        const found = posts.find((p) => p.id === bm.postId);
                        if (found) onOpenPost(found);
                      }}
                      className="font-medium text-[#1B4332] dark:text-[#8BA89A] hover:underline cursor-pointer"
                    >
                      Открыть текст
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveBookmark(bm.postId)}
                      className="text-stone-500 hover:text-red-700 cursor-pointer"
                    >
                      Убрать
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'comments' && (
        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold">Мои комментарии</h2>

          {myComments.length === 0 ? (
            <div className="py-12 text-center border border-stone-200 dark:border-stone-800 rounded-xl bg-white dark:bg-[#1A1B18] text-sm text-stone-500">
              Вы ещё не оставляли комментариев под публикациями.
            </div>
          ) : (
            <div className="space-y-3">
              {myComments.map((item) => (
                <div
                  key={item.id}
                  className="bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
                    <button
                      type="button"
                      onClick={() => {
                        const found = posts.find((p) => p.id === item.postId);
                        if (found) onOpenPost(found);
                      }}
                      className="font-medium text-[#1B4332] dark:text-[#8BA89A] hover:underline cursor-pointer"
                    >
                      {item.postTitle}
                    </button>
                    <span className="tabular-nums">{formatRuDateTime(item.createdAt)}</span>
                  </div>

                  {editingCommentId === item.id ? (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={editingCommentText}
                        onChange={(e) => setEditingCommentText(e.target.value)}
                        className="w-full p-3 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateMyComment(item)}
                          className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] cursor-pointer"
                        >
                          Сохранить
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCommentId(null)}
                          className="px-3 py-1.5 text-xs text-stone-500 cursor-pointer"
                        >
                          Отмена
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-[#222220] dark:text-[#E0E0DA] leading-relaxed">
                      {item.content}
                    </p>
                  )}

                  {editingCommentId !== item.id && (
                    <div className="flex items-center gap-4 text-xs text-stone-500">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCommentId(item.id);
                          setEditingCommentText(item.content);
                        }}
                        className="inline-flex items-center gap-1 hover:text-[#141413] dark:hover:text-[#ECECE8] cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Редактировать</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMyComment(item)}
                        className="inline-flex items-center gap-1 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Удалить</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
