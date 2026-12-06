import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../lib/firebase';
import { toDate } from '../lib/utils';
import { Bookmark, NotificationItem, PrivateUserInfo, UserProfile } from '../types';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  profile: UserProfile | null;
  privateInfo: PrivateUserInfo | null;
  bookmarks: Bookmark[];
  notifications: NotificationItem[];
  unreadCount: number;
  darkMode: boolean;
  toggleDarkMode: () => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<PrivateUserInfo | null>(null);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('literary_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('literary_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  const toggleDarkMode = () => setDarkMode((prev) => !prev);

  const ensureUserDocs = async (firebaseUser: User) => {
    const uid = firebaseUser.uid;
    const profileRef = doc(db, 'userProfiles', uid);
    const privateRef = doc(db, 'users', uid, 'private', 'info');

    try {
      const profileSnap = await getDoc(profileRef);
      if (!profileSnap.exists()) {
        const displayName = (firebaseUser.displayName || 'Читатель').slice(0, 80);
        const avatarUrl =
          firebaseUser.photoURL && firebaseUser.photoURL.length <= 300000
            ? firebaseUser.photoURL
            : '';
        await setDoc(profileRef, {
          uid,
          displayName,
          bio: '',
          avatarUrl,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setProfile({
          uid,
          displayName,
          bio: '',
          avatarUrl,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      } else {
        setProfile(profileSnap.data() as UserProfile);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `userProfiles/${uid}`);
    }

    try {
      const privateSnap = await getDoc(privateRef);
      if (!privateSnap.exists()) {
        const email = (firebaseUser.email || 'user@example.com').slice(0, 160);
        await setDoc(privateRef, {
          uid,
          email,
          notifyOnReplies: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setPrivateInfo({
          uid,
          email,
          notifyOnReplies: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      } else {
        setPrivateInfo(privateSnap.data() as PrivateUserInfo);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/private/info`);
    }
  };

  const refreshProfile = async () => {
    if (!user) return;
    try {
      const profileSnap = await getDoc(doc(db, 'userProfiles', user.uid));
      if (profileSnap.exists()) {
        setProfile(profileSnap.data() as UserProfile);
      }
      const privateSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'info'));
      if (privateSnap.exists()) {
        setPrivateInfo(privateSnap.data() as PrivateUserInfo);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `userProfiles/${user.uid}`);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setIsAdmin(false);
        setProfile(null);
        setPrivateInfo(null);
        setBookmarks([]);
        setNotifications([]);
        setAuthReady(true);
        return;
      }

      let adminMatch =
        firebaseUser.emailVerified === true &&
        firebaseUser.email === ADMIN_EMAIL;

      if (!adminMatch && firebaseUser.emailVerified) {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', firebaseUser.uid));
          if (adminDoc.exists()) {
            adminMatch = true;
          }
        } catch {
          adminMatch = false;
        }
      }

      setIsAdmin(adminMatch);
      await ensureUserDocs(firebaseUser);
      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  // Keep current user's profile live-synced across views
  useEffect(() => {
    const uid = user?.uid;
    if (!authReady || !uid) return;

    const path = `userProfiles/${uid}`;
    const unsubscribe = onSnapshot(
      doc(db, 'userProfiles', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, path);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return unsubscribe;
  }, [authReady, user?.uid]);

  // Subscribe to user's bookmarks when authenticated
  useEffect(() => {
    const uid = user?.uid;
    if (!authReady || !uid) {
      setBookmarks([]);
      return;
    }

    const path = `users/${uid}/bookmarks`;
    const q = query(collection(db, path), where('userId', '==', uid), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Bookmark, 'id'>),
        }));
        items.sort((a, b) => toDate(b.createdAt).getTime() - toDate(a.createdAt).getTime());
        setBookmarks(items);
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
  }, [authReady, user?.uid]);

  // Subscribe to user's notifications when authenticated
  useEffect(() => {
    const uid = user?.uid;
    if (!authReady || !uid) {
      setNotifications([]);
      return;
    }

    const path = `users/${uid}/notifications`;
    const q = query(collection(db, path), where('recipientId', '==', uid), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NotificationItem, 'id'>),
        }));
        items.sort((a, b) => toDate(b.createdAt).getTime() - toDate(a.createdAt).getTime());
        setNotifications(items);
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
  }, [authReady, user?.uid]);

  if (fatalError) {
    throw fatalError;
  }

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка входа';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('Окно авторизации было закрыто до завершения входа.');
      } else {
        setAuthError('Не удалось выполнить вход. Попробуйте ещё раз.');
      }
    }
  };

  const signOut = async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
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
        authError,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
