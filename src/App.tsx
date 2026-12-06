import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { AdminStudioView } from './components/AdminStudioView';
import { CategoryListView } from './components/CategoryListView';
import { DiscussionsView } from './components/DiscussionsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { LinksView } from './components/LinksView';
import { PostReaderView } from './components/PostReaderView';
import { ProfileView } from './components/ProfileView';
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  DEFAULT_SITE_SETTINGS,
  GENERATED_IMAGES,
  LEGACY_AUTHOR_PORTRAIT,
  STARTER_DISCUSSIONS,
  STARTER_LINKS,
  STARTER_POSTS,
} from './data/starterContent';
import { OperationType, db, handleFirestoreError } from './lib/firebase';
import { toDate } from './lib/utils';
import {
  Discussion,
  PageRoute,
  Post,
  SiteLink,
  SiteSettings,
} from './types';

function AppShell() {
  const {
    user,
    authReady,
    isAdmin,
    profile,
    bookmarks,
    signInWithGoogle,
    authError,
    clearAuthError,
  } = useAuth();

  const [route, setRoute] = useState<PageRoute>('home');
  const [previousRoute, setPreviousRoute] = useState<PageRoute>('home');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [editingPostFromReader, setEditingPostFromReader] = useState<Post | null>(null);

  const [firestorePosts, setFirestorePosts] = useState<Post[]>([]);
  const [postsLoaded, setPostsLoaded] = useState(false);

  const [firestoreDiscussions, setFirestoreDiscussions] = useState<Discussion[]>([]);
  const [discussionsLoaded, setDiscussionsLoaded] = useState(false);

  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [settingsDocExists, setSettingsDocExists] = useState(false);
  const [firestoreLinks, setFirestoreLinks] = useState<SiteLink[]>([]);
  const [linksLoaded, setLinksLoaded] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  // Subscribe to posts
  useEffect(() => {
    if (!authReady) return;
    const q = isAdmin
      ? query(collection(db, 'posts'), limit(100))
      : query(collection(db, 'posts'), where('published', '==', true), limit(100));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Post, 'id'>),
        }));
        items.sort((a, b) => toDate(b.createdAt).getTime() - toDate(a.createdAt).getTime());
        setFirestorePosts(items);
        setPostsLoaded(true);
      },
      (err) => {
        setPostsLoaded(true);
        try {
          handleFirestoreError(err, OperationType.LIST, 'posts');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return unsubscribe;
  }, [authReady, isAdmin]);

  // Subscribe to discussions
  useEffect(() => {
    const q = query(
      collection(db, 'discussions'),
      where('tag', 'in', ['thought', 'question', 'books', 'life']),
      limit(50)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Discussion, 'id'>),
        }));
        items.sort((a, b) => toDate(b.createdAt).getTime() - toDate(a.createdAt).getTime());
        setFirestoreDiscussions(items);
        setDiscussionsLoaded(true);
      },
      (err) => {
        setDiscussionsLoaded(true);
        try {
          handleFirestoreError(err, OperationType.LIST, 'discussions');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
    return unsubscribe;
  }, []);

  // Subscribe to siteSettings/main
  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, 'siteSettings', 'main'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as SiteSettings;
          setSettingsDocExists(true);
          setSettings({
            ...data,
            authorAvatar:
              data.authorAvatar === LEGACY_AUTHOR_PORTRAIT
                ? GENERATED_IMAGES.authorPortrait
                : data.authorAvatar,
          });
        } else {
          setSettingsDocExists(false);
          setSettings(DEFAULT_SITE_SETTINGS);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, 'siteSettings/main');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
    return unsubscribe;
  }, []);

  // Subscribe to siteLinks
  useEffect(() => {
    if (!authReady) return;
    const q = isAdmin
      ? query(collection(db, 'siteLinks'), limit(50))
      : query(collection(db, 'siteLinks'), where('active', '==', true), limit(50));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SiteLink, 'id'>),
        }));
        items.sort((a, b) => a.order - b.order);
        setFirestoreLinks(items);
        setLinksLoaded(true);
      },
      (err) => {
        setLinksLoaded(true);
        try {
          handleFirestoreError(err, OperationType.LIST, 'siteLinks');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
    return unsubscribe;
  }, [authReady, isAdmin]);

  if (fatalError) {
    throw fatalError;
  }

  const allPosts = useMemo(() => {
    if (postsLoaded && firestorePosts.length > 0) {
      return isAdmin ? firestorePosts : firestorePosts.filter((p) => p.published);
    }
    return STARTER_POSTS;
  }, [firestorePosts, postsLoaded, isAdmin]);

  const publicPosts = useMemo(
    () => allPosts.filter((p) => p.published),
    [allPosts]
  );

  const effectiveSettings = useMemo<SiteSettings>(() => {
    const baseAvatar =
      settings.authorAvatar === LEGACY_AUTHOR_PORTRAIT
        ? GENERATED_IMAGES.authorPortrait
        : settings.authorAvatar;

    if (isAdmin && profile) {
      const profileUpdatedMs = toDate(profile.updatedAt).getTime();
      const settingsUpdatedMs = toDate(settings.updatedAt).getTime();
      if (!settingsDocExists || profileUpdatedMs > settingsUpdatedMs + 1500) {
        const profileAvatar =
          profile.avatarUrl === LEGACY_AUTHOR_PORTRAIT
            ? GENERATED_IMAGES.authorPortrait
            : profile.avatarUrl;
        return {
          ...settings,
          authorName: profile.displayName || settings.authorName,
          authorAvatar: profileAvatar,
        };
      }
    }

    return {
      ...settings,
      authorAvatar: baseAvatar,
    };
  }, [settings, settingsDocExists, isAdmin, profile]);

  const allDiscussions = useMemo(() => {
    if (discussionsLoaded && firestoreDiscussions.length > 0) {
      return firestoreDiscussions.map((d) => ({
        ...d,
        authorAvatar:
          d.authorAvatar === LEGACY_AUTHOR_PORTRAIT
            ? effectiveSettings.authorAvatar || GENERATED_IMAGES.authorPortrait
            : d.authorAvatar,
      }));
    }
    return STARTER_DISCUSSIONS.map((d) => ({
      ...d,
      authorName: effectiveSettings.authorName || d.authorName,
      authorAvatar: effectiveSettings.authorAvatar || GENERATED_IMAGES.authorPortrait,
    }));
  }, [
    firestoreDiscussions,
    discussionsLoaded,
    effectiveSettings.authorAvatar,
    effectiveSettings.authorName,
  ]);

  const allLinks = useMemo(() => {
    if (linksLoaded && firestoreLinks.length > 0) {
      return firestoreLinks;
    }
    return STARTER_LINKS;
  }, [firestoreLinks, linksLoaded]);

  const bookmarkedIds = useMemo(
    () => new Set(bookmarks.map((b) => b.postId)),
    [bookmarks]
  );

  const selectedPost = useMemo(
    () => allPosts.find((p) => p.id === selectedPostId) || null,
    [allPosts, selectedPostId]
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3800);
  };

  const handleNavigate = (nextRoute: PageRoute) => {
    if (nextRoute !== 'post') {
      setPreviousRoute(nextRoute);
    }
    if (nextRoute !== 'admin') {
      setEditingPostFromReader(null);
    }
    if (nextRoute !== 'topic' && nextRoute !== 'discussions') {
      setSelectedTopicId(null);
    }
    if (nextRoute === 'discussions') {
      setSelectedTopicId(null);
    }
    setRoute(nextRoute);
  };

  const handleOpenPost = (post: Post) => {
    if (route !== 'post') {
      setPreviousRoute(route);
    }
    setSelectedPostId(post.id);
    setRoute('post');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenTopic = (topicId: string) => {
    setSelectedTopicId(topicId);
    setRoute('discussions');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleBookmark = async (post: Post) => {
    if (post.isStarter) {
      showToast(
        isAdmin
          ? 'Опубликуйте стартовую подборку в Студии автора, чтобы сохранять материалы в избранное.'
          : 'Сохранение доступно для материалов из постоянной библиотеки.'
      );
      return;
    }
    if (!user) {
      await signInWithGoogle();
      return;
    }

    const ref = doc(db, 'users', user.uid, 'bookmarks', post.id);
    try {
      if (bookmarkedIds.has(post.id)) {
        await deleteDoc(ref);
        showToast('Удалено из избранного');
      } else {
        await setDoc(ref, {
          userId: user.uid,
          postId: post.id,
          postTitle: post.title.slice(0, 180),
          postCategory: post.category,
          postExcerpt: post.excerpt.slice(0, 500),
          postCoverImage: (post.coverImage || '').slice(0, 300000),
          createdAt: serverTimestamp(),
        });
        showToast('Сохранено в избранное');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/bookmarks/${post.id}`);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F9F7] text-[#141413] dark:bg-[#111210] dark:text-[#ECECE8]">
      <Header
        siteTitle={effectiveSettings.siteTitle}
        currentRoute={route}
        onNavigate={handleNavigate}
      />

      {authError && (
        <div className="max-w-[1200px] mx-auto w-full px-5 sm:px-8 pt-4">
          <div className="flex items-center justify-between gap-4 px-4 py-3 text-xs rounded-lg bg-stone-200/70 dark:bg-stone-800 text-[#141413] dark:text-[#ECECE8]">
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="underline cursor-pointer shrink-0"
            >
              Закрыть
            </button>
          </div>
        </div>
      )}

      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-2.5 text-xs font-medium rounded-lg bg-[#141413] text-[#F9F9F7] dark:bg-[#ECECE8] dark:text-[#111210] shadow-lg">
          {toastMessage}
        </div>
      )}

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-5 sm:px-8">
        {route === 'home' && (
          <HomeView
            settings={effectiveSettings}
            posts={publicPosts}
            bookmarkedIds={bookmarkedIds}
            onOpenPost={handleOpenPost}
            onToggleBookmark={handleToggleBookmark}
            onNavigate={handleNavigate}
          />
        )}

        {route === 'articles' && (
          <CategoryListView
            category="article"
            posts={publicPosts}
            bookmarkedIds={bookmarkedIds}
            onOpenPost={handleOpenPost}
            onToggleBookmark={handleToggleBookmark}
            onNavigate={handleNavigate}
          />
        )}

        {route === 'stories' && (
          <CategoryListView
            category="story"
            posts={publicPosts}
            bookmarkedIds={bookmarkedIds}
            onOpenPost={handleOpenPost}
            onToggleBookmark={handleToggleBookmark}
            onNavigate={handleNavigate}
          />
        )}

        {route === 'philosophy' && (
          <CategoryListView
            category="philosophy"
            posts={publicPosts}
            bookmarkedIds={bookmarkedIds}
            onOpenPost={handleOpenPost}
            onToggleBookmark={handleToggleBookmark}
            onNavigate={handleNavigate}
          />
        )}

        {route === 'post' && selectedPost && (
          <PostReaderView
            post={selectedPost}
            settings={effectiveSettings}
            isBookmarked={bookmarkedIds.has(selectedPost.id)}
            onToggleBookmark={handleToggleBookmark}
            onBack={() => setRoute(previousRoute === 'post' ? 'home' : previousRoute)}
            onNavigate={handleNavigate}
            onEditPost={(post) => {
              setEditingPostFromReader(post);
              setRoute('admin');
            }}
          />
        )}

        {route === 'discussions' && (
          <DiscussionsView
            discussions={allDiscussions}
            settings={effectiveSettings}
            hasFirestoreDiscussions={firestoreDiscussions.length > 0}
            selectedTopicId={selectedTopicId}
            onSelectTopic={setSelectedTopicId}
          />
        )}

        {route === 'links' && (
          <LinksView settings={effectiveSettings} links={allLinks} />
        )}

        {route === 'profile' && (
          <ProfileView
            posts={allPosts}
            settings={effectiveSettings}
            onOpenPost={handleOpenPost}
            onOpenTopic={handleOpenTopic}
            onNavigate={handleNavigate}
          />
        )}

        {route === 'admin' && (
          <AdminStudioView
            posts={allPosts}
            hasFirestorePosts={firestorePosts.length > 0}
            hasFirestoreLinks={firestoreLinks.length > 0}
            hasFirestoreDiscussions={firestoreDiscussions.length > 0}
            settings={effectiveSettings}
            links={allLinks}
            discussions={allDiscussions}
            initialEditPost={editingPostFromReader}
            onClearInitialEdit={() => setEditingPostFromReader(null)}
            onOpenPost={handleOpenPost}
            onOpenTopic={handleOpenTopic}
          />
        )}
      </main>

      <Footer
        siteTitle={effectiveSettings.siteTitle}
        authorName={effectiveSettings.authorName}
        onNavigate={handleNavigate}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
