import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CornerDownRight,
  MessageSquare,
  Pencil,
  Pin,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  increment,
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
import { STARTER_DISCUSSIONS } from '../data/starterContent';
import { useLiveProfiles } from '../hooks/useLiveProfiles';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  DISCUSSION_TAG_LABELS,
  formatRuDateTime,
  formatRuShortDate,
  toDate,
} from '../lib/utils';
import { Discussion, DiscussionMessage, DiscussionTag, SiteSettings } from '../types';
import { Avatar } from './ResilientImage';

interface DiscussionsViewProps {
  discussions: Discussion[];
  settings: SiteSettings;
  hasFirestoreDiscussions: boolean;
  selectedTopicId: string | null;
  onSelectTopic: (topicId: string | null) => void;
}

export function DiscussionsView({
  discussions,
  settings,
  hasFirestoreDiscussions,
  selectedTopicId,
  onSelectTopic,
}: DiscussionsViewProps) {
  const { user, profile, isAdmin, signInWithGoogle } = useAuth();
  const liveProfiles = useLiveProfiles(
    useMemo(() => discussions.map((d) => d.authorId), [discussions])
  );
  const [filterTag, setFilterTag] = useState<'all' | DiscussionTag>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create topic form state
  const [newTitle, setNewTitle] = useState('');
  const [newTag, setNewTag] = useState<DiscussionTag>('thought');
  const [newBody, setNewBody] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const selectedTopic = useMemo(
    () => discussions.find((d) => d.id === selectedTopicId) || null,
    [discussions, selectedTopicId]
  );

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = discussions.filter((d) => {
      const matchesTag = filterTag === 'all' || d.tag === filterTag;
      const matchesQuery =
        !q ||
        d.title.toLowerCase().includes(q) ||
        d.body.toLowerCase().includes(q);
      return matchesTag && matchesQuery;
    });
    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return toDate(b.createdAt).getTime() - toDate(a.createdAt).getTime();
    });
  }, [discussions, filterTag, searchQuery]);

  if (fatalError) {
    throw fatalError;
  }

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }

    const title = newTitle.trim();
    const body = newBody.trim();
    if (title.length < 3) {
      setFormError('Заголовок должен содержать не менее 3 символов.');
      return;
    }
    if (body.length < 5) {
      setFormError('Текст темы должен содержать не менее 5 символов.');
      return;
    }

    setCreating(true);
    setFormError(null);
    const topicRef = doc(collection(db, 'discussions'));
    const authorName = (profile?.displayName || user.displayName || 'Читатель').slice(0, 100);
    const authorAvatar = (profile?.avatarUrl || '').slice(0, 300000);

    try {
      const batch = writeBatch(db);
      if (!hasFirestoreDiscussions && isAdmin) {
        const seedName = (profile?.displayName || settings.authorName || 'Автор').slice(0, 100);
        const seedAvatar = (profile?.avatarUrl ?? settings.authorAvatar ?? '').slice(0, 300000);
        for (const starter of STARTER_DISCUSSIONS) {
          const sRef = doc(collection(db, 'discussions'));
          batch.set(sRef, {
            title: starter.title,
            body: starter.body,
            tag: starter.tag,
            authorId: user.uid,
            authorName: seedName,
            authorAvatar: seedAvatar,
            repliesCount: 0,
            pinned: starter.pinned,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      batch.set(topicRef, {
        title: title.slice(0, 160),
        body: body.slice(0, 4000),
        tag: newTag,
        authorId: user.uid,
        authorName,
        authorAvatar,
        repliesCount: 0,
        pinned: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setNewTitle('');
      setNewBody('');
      setShowCreateForm(false);
      onSelectTopic(topicRef.id);
    } catch (err) {
      setFormError('Не удалось создать обсуждение. Попробуйте ещё раз.');
      try {
        handleFirestoreError(err, OperationType.CREATE, `discussions/${topicRef.id}`);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteTopic = async (topic: Discussion) => {
    if (topic.isStarter) return;
    try {
      await deleteDoc(doc(db, 'discussions', topic.id));
      if (selectedTopicId === topic.id) onSelectTopic(null);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `discussions/${topic.id}`);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  const handleTogglePin = async (topic: Discussion) => {
    if (topic.isStarter || !isAdmin) return;
    try {
      await updateDoc(doc(db, 'discussions', topic.id), {
        pinned: !topic.pinned,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `discussions/${topic.id}`);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  if (selectedTopic) {
    return (
      <TopicDetailView
        topic={selectedTopic}
        settings={settings}
        onBack={() => onSelectTopic(null)}
        onDeleteTopic={() => handleDeleteTopic(selectedTopic)}
        onTogglePin={() => handleTogglePin(selectedTopic)}
      />
    );
  }

  return (
    <div className="py-10 sm:py-14 space-y-10">
      <div className="space-y-4 border-b border-stone-200 dark:border-stone-800 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-3">
            <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#141413] dark:text-[#ECECE8]">
              Живое общение
            </h1>
            <p className="text-base text-stone-600 dark:text-stone-400 max-w-2xl leading-relaxed">
              Открытое пространство для дискуссий, вопросов автору, книжных рекомендаций и спокойного обмена мыслями между читателями.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!user) {
                signInWithGoogle();
              } else {
                setShowCreateForm((prev) => !prev);
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] hover:opacity-90 transition-opacity cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{showCreateForm ? 'Скрыть форму' : 'Создать обсуждение'}</span>
          </button>
        </div>

        {/* Filter & search controls */}
        <div className="pt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 dark:bg-stone-800/80 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setFilterTag('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filterTag === 'all'
                  ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-[#141413]'
              }`}
            >
              Все темы
            </button>
            {(Object.keys(DISCUSSION_TAG_LABELS) as DiscussionTag[]).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setFilterTag(tag)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filterTag === tag
                    ? 'bg-white dark:bg-[#1A1B18] text-[#141413] dark:text-[#ECECE8] shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-[#141413]'
                }`}
              >
                {DISCUSSION_TAG_LABELS[tag]}
              </button>
            ))}
          </div>

          <div className="relative lg:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по обсуждениям..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-lg bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 focus:outline-none focus:border-[#1B4332] dark:focus:border-[#8BA89A]"
            />
          </div>
        </div>
      </div>

      {/* Create New Discussion Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateTopic}
          className="bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-6 sm:p-8 space-y-5"
        >
          <h2 className="font-serif text-2xl font-semibold">Новая тема для разговора</h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Заголовок темы
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={160}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="О чём вы хотите поразмышлять вместе?"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800 focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Направление
              </label>
              <select
                value={newTag}
                onChange={(e) => setNewTag(e.target.value as DiscussionTag)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800 focus:outline-none focus:border-[#1B4332]"
              >
                {(Object.keys(DISCUSSION_TAG_LABELS) as DiscussionTag[]).map((tag) => (
                  <option key={tag} value={tag}>
                    {DISCUSSION_TAG_LABELS[tag]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              Текст сообщения
            </label>
            <textarea
              rows={4}
              required
              minLength={5}
              maxLength={4000}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder="Сформулируйте вопрос, наблюдение или идею для обсуждения..."
              className="w-full p-3.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800 focus:outline-none focus:border-[#1B4332]"
            />
          </div>

          {formError && <p className="text-xs text-red-700 dark:text-red-400">{formError}</p>}

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 text-sm text-stone-600 dark:text-stone-400 hover:underline cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-5 py-2 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] disabled:opacity-50 cursor-pointer"
            >
              {creating ? 'Публикация...' : 'Открыть обсуждение'}
            </button>
          </div>
        </form>
      )}

      {/* Topics List */}
      {filteredTopics.length === 0 ? (
        <div className="py-16 text-center border border-stone-200 dark:border-stone-800 rounded-xl bg-white dark:bg-[#1A1B18] space-y-2">
          <p className="font-serif text-2xl">Обсуждений пока нет</p>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Начните первую беседу по интересующей вас теме.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredTopics.map((topic) => (
            <article
              key={topic.id}
              onClick={() => onSelectTopic(topic.id)}
              className="bg-white dark:bg-[#1A1B18] border border-stone-200/90 dark:border-stone-800 rounded-xl p-6 hover:border-stone-300 dark:hover:border-stone-700 transition-colors cursor-pointer space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
                <div className="flex items-center gap-2">
                  {topic.pinned && (
                    <span className="inline-flex items-center gap-1 font-medium text-[#1B4332] dark:text-[#8BA89A]">
                      <Pin className="w-3 h-3" />
                      Закреплено
                    </span>
                  )}
                  {topic.pinned && <span aria-hidden="true">·</span>}
                  <span className="font-medium text-stone-700 dark:text-stone-300">
                    {DISCUSSION_TAG_LABELS[topic.tag]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatRuShortDate(topic.createdAt)}</span>
                </div>

                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <MessageSquare className="w-3.5 h-3.5" />
                  {topic.repliesCount}
                </span>
              </div>

              <h2 className="font-serif text-2xl font-semibold text-[#141413] dark:text-[#ECECE8] [text-wrap:balance]">
                {topic.title}
              </h2>

              <p className="text-sm text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed">
                {topic.body}
              </p>

              <div className="pt-2 flex items-center gap-2.5 text-xs text-stone-500 dark:text-stone-400">
                {(() => {
                  const lp = topic.isStarter ? undefined : liveProfiles.get(topic.authorId);
                  const authorName = topic.isStarter
                    ? settings.authorName || topic.authorName
                    : lp?.displayName || topic.authorName;
                  const authorAvatar = topic.isStarter
                    ? settings.authorAvatar
                    : lp
                      ? lp.avatarUrl
                      : topic.authorAvatar;
                  return (
                    <>
                      <Avatar src={authorAvatar} name={authorName} size="sm" />
                      <span>{authorName}</span>
                    </>
                  );
                })()}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

interface TopicDetailViewProps {
  topic: Discussion;
  settings: SiteSettings;
  onBack: () => void;
  onDeleteTopic: () => void;
  onTogglePin: () => void;
}

function TopicDetailView({
  topic,
  settings,
  onBack,
  onDeleteTopic,
  onTogglePin,
}: TopicDetailViewProps) {
  const { user, profile, isAdmin, signInWithGoogle } = useAuth();
  const [messages, setMessages] = useState<DiscussionMessage[]>([]);
  const liveProfiles = useLiveProfiles(
    useMemo(
      () => [topic.authorId, ...messages.map((m) => m.authorId)],
      [topic.authorId, messages]
    )
  );
  const [loading, setLoading] = useState(!topic.isStarter);
  const [messageText, setMessageText] = useState('');
  const [replyTarget, setReplyTarget] = useState<DiscussionMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  // Edit topic state
  const [editingTopic, setEditingTopic] = useState(false);
  const [editTitle, setEditTitle] = useState(topic.title);
  const [editTag, setEditTag] = useState<DiscussionTag>(topic.tag);
  const [editBody, setEditBody] = useState(topic.body);
  const [savingTopic, setSavingTopic] = useState(false);

  // Edit message state
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const [savingMsg, setSavingMsg] = useState(false);

  useEffect(() => {
    setEditTitle(topic.title);
    setEditTag(topic.tag);
    setEditBody(topic.body);
    setEditingTopic(false);
  }, [topic.id, topic.title, topic.tag, topic.body]);

  useEffect(() => {
    if (topic.isStarter) {
      setMessages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const path = `discussions/${topic.id}/messages`;
    const q = query(collection(db, path), where('topicId', '==', topic.id), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DiscussionMessage, 'id'>),
        }));
        list.sort((a, b) => toDate(a.createdAt).getTime() - toDate(b.createdAt).getTime());
        setMessages(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return unsubscribe;
  }, [topic.id, topic.isStarter]);

  if (fatalError) {
    throw fatalError;
  }

  const handleSaveTopicEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (topic.isStarter) return;
    const cleanTitle = editTitle.trim();
    const cleanBody = editBody.trim();
    if (cleanTitle.length < 3) {
      setNotice('Заголовок должен содержать не менее 3 символов.');
      return;
    }
    if (cleanBody.length < 5) {
      setNotice('Текст темы должен содержать не менее 5 символов.');
      return;
    }

    setSavingTopic(true);
    setNotice(null);
    try {
      await updateDoc(doc(db, 'discussions', topic.id), {
        title: cleanTitle.slice(0, 160),
        body: cleanBody.slice(0, 4000),
        tag: editTag,
        updatedAt: serverTimestamp(),
      });
      setEditingTopic(false);
      setNotice('Обсуждение обновлено.');
    } catch (err) {
      setNotice('Не удалось сохранить изменения темы.');
      try {
        handleFirestoreError(err, OperationType.UPDATE, `discussions/${topic.id}`);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    } finally {
      setSavingTopic(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (topic.isStarter) {
      setNotice('Это стартовая тема. Создайте новое обсуждение или опубликуйте подборку в Студии автора.');
      return;
    }
    if (!user) {
      await signInWithGoogle();
      return;
    }
    const trimmed = messageText.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setNotice(null);
    const msgRef = doc(collection(db, 'discussions', topic.id, 'messages'));
    const topicRef = doc(db, 'discussions', topic.id);

    const senderName = (profile?.displayName || user.displayName || 'Читатель').slice(0, 100);
    const senderAvatar = (profile?.avatarUrl || '').slice(0, 300000);

    const batch = writeBatch(db);
    batch.set(msgRef, {
      topicId: topic.id,
      authorId: user.uid,
      authorName: senderName,
      authorAvatar: senderAvatar,
      replyToId: replyTarget ? replyTarget.id : null,
      replyToName: replyTarget ? replyTarget.authorName.slice(0, 100) : '',
      content: trimmed.slice(0, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(topicRef, {
      repliesCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    const recipientId = replyTarget ? replyTarget.authorId : topic.authorId;
    if (recipientId && recipientId !== user.uid && /^[a-zA-Z0-9_\-]+$/.test(recipientId)) {
      const notifRef = doc(collection(db, 'users', recipientId, 'notifications'));
      batch.set(notifRef, {
        recipientId,
        senderId: user.uid,
        senderName,
        type: 'discussion_reply',
        targetType: 'discussion',
        targetId: topic.id,
        targetTitle: topic.title.slice(0, 180),
        snippet: trimmed.slice(0, 240),
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      setMessageText('');
      setReplyTarget(null);
    } catch (err) {
      setNotice('Не удалось отправить сообщение.');
      try {
        handleFirestoreError(err, OperationType.CREATE, `discussions/${topic.id}/messages/${msgRef.id}`);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    } finally {
      setSending(false);
    }
  };

  const handleSaveMessageEdit = async (msg: DiscussionMessage) => {
    const trimmed = editingMsgText.trim();
    if (!trimmed || savingMsg) return;
    setSavingMsg(true);
    setNotice(null);
    try {
      await updateDoc(doc(db, 'discussions', topic.id, 'messages', msg.id), {
        content: trimmed.slice(0, 2000),
        updatedAt: serverTimestamp(),
      });
      setEditingMsgId(null);
      setEditingMsgText('');
      setNotice('Сообщение обновлено.');
    } catch (err) {
      setNotice('Не удалось обновить сообщение.');
      try {
        handleFirestoreError(err, OperationType.UPDATE, `discussions/${topic.id}/messages/${msg.id}`);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    } finally {
      setSavingMsg(false);
    }
  };

  const handleDeleteMessage = async (msg: DiscussionMessage) => {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'discussions', topic.id, 'messages', msg.id));
    batch.update(doc(db, 'discussions', topic.id), {
      repliesCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `discussions/${topic.id}/messages/${msg.id}`);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  const canManageTopic = !topic.isStarter && (user?.uid === topic.authorId || isAdmin);

  return (
    <div className="max-w-3xl mx-auto py-8 sm:py-12 space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-stone-600 dark:text-stone-400 hover:text-[#141413] dark:hover:text-[#ECECE8] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Ко всем обсуждениям</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && !topic.isStarter && (
            <button
              type="button"
              onClick={onTogglePin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5" />
              <span>{topic.pinned ? 'Открепить' : 'Закрепить'}</span>
            </button>
          )}
          {canManageTopic && (
            <>
              <button
                type="button"
                onClick={() => setEditingTopic((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{editingTopic ? 'Отменить правку' : 'Изменить тему'}</span>
              </button>
              <button
                type="button"
                onClick={onDeleteTopic}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Удалить тему</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Topic Header */}
      {editingTopic ? (
        <form
          onSubmit={handleSaveTopicEdit}
          className="bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-6 sm:p-8 space-y-4"
        >
          <h2 className="font-serif text-2xl font-semibold">Редактирование темы</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Заголовок темы
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={160}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Направление
              </label>
              <select
                value={editTag}
                onChange={(e) => setEditTag(e.target.value as DiscussionTag)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
              >
                {(Object.keys(DISCUSSION_TAG_LABELS) as DiscussionTag[]).map((tag) => (
                  <option key={tag} value={tag}>
                    {DISCUSSION_TAG_LABELS[tag]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              Текст темы
            </label>
            <textarea
              rows={4}
              required
              minLength={5}
              maxLength={4000}
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              className="w-full p-3.5 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setEditingTopic(false);
                setEditTitle(topic.title);
                setEditTag(topic.tag);
                setEditBody(topic.body);
              }}
              className="px-4 py-2 text-xs text-stone-500 hover:underline cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={savingTopic}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] disabled:opacity-50 cursor-pointer"
            >
              {savingTopic ? 'Сохранение...' : 'Сохранить изменения'}
            </button>
          </div>
        </form>
      ) : (
        <div className="bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
            <span className="font-medium text-[#1B4332] dark:text-[#8BA89A]">
              {DISCUSSION_TAG_LABELS[topic.tag]}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatRuDateTime(topic.createdAt)}</span>
          </div>

          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#141413] dark:text-[#ECECE8] [text-wrap:balance]">
            {topic.title}
          </h1>

          <p className="text-base text-[#222220] dark:text-[#E0E0DA] leading-relaxed whitespace-pre-wrap">
            {topic.body}
          </p>

          <div className="pt-4 border-t border-stone-200/80 dark:border-stone-800 flex items-center gap-2.5 text-xs text-stone-600 dark:text-stone-400">
            {(() => {
              const lp = topic.isStarter ? undefined : liveProfiles.get(topic.authorId);
              const topicAuthorName = topic.isStarter
                ? settings.authorName || topic.authorName
                : lp?.displayName || topic.authorName;
              const topicAuthorAvatar = topic.isStarter
                ? settings.authorAvatar
                : lp
                  ? lp.avatarUrl
                  : topic.authorAvatar;
              return (
                <>
                  <Avatar src={topicAuthorAvatar} name={topicAuthorName} size="sm" />
                  <span>Автор темы: {topicAuthorName}</span>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="space-y-6">
        <h2 className="font-serif text-2xl font-semibold">
          Сообщения участников ({topic.isStarter ? topic.repliesCount : messages.length})
        </h2>

        {loading ? (
          <p className="text-sm text-stone-500">Загрузка сообщений...</p>
        ) : messages.length === 0 ? (
          <p className="text-sm text-stone-500 dark:text-stone-400 py-8 text-center border border-stone-200 dark:border-stone-800 rounded-xl">
            Пока нет сообщений. Поделитесь своим взглядом ниже.
          </p>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => {
              const canManageMsg = user?.uid === msg.authorId || isAdmin;
              const isEditingThis = editingMsgId === msg.id;
              return (
                <div
                  key={msg.id}
                  className="bg-white dark:bg-[#1A1B18] border border-stone-200/90 dark:border-stone-800 rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs">
                      {(() => {
                        const mp = liveProfiles.get(msg.authorId);
                        const msgAuthorName = mp?.displayName || msg.authorName;
                        const msgAuthorAvatar = mp ? mp.avatarUrl : msg.authorAvatar;
                        return (
                          <>
                            <Avatar src={msgAuthorAvatar} name={msgAuthorName} size="sm" />
                            <span className="font-semibold text-[#141413] dark:text-[#ECECE8]">
                              {msgAuthorName}
                            </span>
                          </>
                        );
                      })()}
                      {msg.replyToName && (
                        <span className="text-stone-500 dark:text-stone-400">
                          ответ для {msg.replyToName}
                        </span>
                      )}
                      <span aria-hidden="true" className="text-stone-400">·</span>
                      <span className="text-stone-500 dark:text-stone-400 tabular-nums">
                        {formatRuDateTime(msg.createdAt)}
                      </span>
                    </div>
                  </div>

                  {isEditingThis ? (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={editingMsgText}
                        onChange={(e) => setEditingMsgText(e.target.value)}
                        className="w-full p-3 text-sm rounded-lg bg-[#F9F9F7] dark:bg-[#111210] border border-stone-200 dark:border-stone-800"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={savingMsg || !editingMsgText.trim()}
                          onClick={() => handleSaveMessageEdit(msg)}
                          className="px-3.5 py-1.5 text-xs font-medium rounded-md bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] disabled:opacity-50 cursor-pointer"
                        >
                          {savingMsg ? 'Сохранение...' : 'Сохранить'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsgId(null);
                            setEditingMsgText('');
                          }}
                          className="px-3 py-1.5 text-xs text-stone-500 cursor-pointer"
                        >
                          Отмена
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-[#222220] dark:text-[#E0E0DA] leading-relaxed whitespace-pre-wrap">
                      {msg.content}
                    </p>
                  )}

                  {!isEditingThis && (
                    <div className="flex items-center gap-4 text-xs text-stone-500 dark:text-stone-400">
                      <button
                        type="button"
                        onClick={() => setReplyTarget(msg)}
                        className="inline-flex items-center gap-1 hover:text-[#141413] dark:hover:text-[#ECECE8] cursor-pointer"
                      >
                        <CornerDownRight className="w-3.5 h-3.5" />
                        <span>Ответить</span>
                      </button>
                      {canManageMsg && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsgId(msg.id);
                              setEditingMsgText(msg.content);
                            }}
                            className="inline-flex items-center gap-1 hover:text-[#141413] dark:hover:text-[#ECECE8] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Редактировать</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMessage(msg)}
                            className="inline-flex items-center gap-1 hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Удалить</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Reply form */}
        <form onSubmit={handleSendMessage} className="space-y-3 pt-4">
          {replyTarget && (
            <div className="flex items-center justify-between text-xs text-stone-600 dark:text-stone-400 bg-stone-100 dark:bg-stone-900 px-3.5 py-2 rounded-lg">
              <span>
                Ответ участнику <strong>{replyTarget.authorName}</strong>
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

          {notice && (
            <p className="text-xs text-[#1B4332] dark:text-[#8BA89A] bg-stone-100 dark:bg-stone-900 px-4 py-2.5 rounded-lg">
              {notice}
            </p>
          )}

          <textarea
            rows={3}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            maxLength={2000}
            placeholder={
              user ? 'Напишите сообщение в обсуждение...' : 'Войдите, чтобы участвовать в беседе...'
            }
            className="w-full p-4 text-sm rounded-xl bg-white dark:bg-[#1A1B18] border border-stone-200 dark:border-stone-800 focus:outline-none focus:border-[#1B4332] dark:focus:border-[#8BA89A]"
          />

          <div className="flex justify-end">
            {user ? (
              <button
                type="submit"
                disabled={sending || !messageText.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{sending ? 'Отправка...' : 'Отправить сообщение'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => signInWithGoogle()}
                className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] cursor-pointer"
              >
                Войти через Google
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
