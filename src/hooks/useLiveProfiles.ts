import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface LiveProfileSummary {
  displayName: string;
  avatarUrl: string;
}

const VALID_UID_REGEX = /^[a-zA-Z0-9_\-]+$/;

export function useLiveProfiles(userIds: (string | undefined | null)[]) {
  const [profiles, setProfiles] = useState<Map<string, LiveProfileSummary>>(
    () => new Map()
  );

  const key = useMemo(() => {
    const unique = Array.from(
      new Set(
        userIds.filter(
          (id): id is string =>
            Boolean(id) &&
            typeof id === 'string' &&
            id !== 'author-vyacheslav' &&
            VALID_UID_REGEX.test(id)
        )
      )
    ).sort();
    return unique.join('|');
  }, [userIds]);

  useEffect(() => {
    if (!key) return;
    const ids = key.split('|');
    const unsubscribes = ids.map((uid) =>
      onSnapshot(
        doc(db, 'userProfiles', uid),
        (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as {
            displayName?: string;
            avatarUrl?: string;
          };
          setProfiles((prev) => {
            const existing = prev.get(uid);
            const nextDisplay = data.displayName || '';
            const nextAvatar = data.avatarUrl || '';
            if (
              existing &&
              existing.displayName === nextDisplay &&
              existing.avatarUrl === nextAvatar
            ) {
              return prev;
            }
            const next = new Map(prev);
            next.set(uid, {
              displayName: nextDisplay,
              avatarUrl: nextAvatar,
            });
            return next;
          });
        },
        () => {
          // Ignore individual profile read errors so public views stay resilient
        }
      )
    );

    return () => {
      for (const unsub of unsubscribes) {
        unsub();
      }
    };
  }, [key]);

  return profiles;
}
