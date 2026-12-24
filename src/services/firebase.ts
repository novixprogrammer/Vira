import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  onSnapshot,
  query,
  where,
  limit,
  Unsubscribe,
} from 'firebase/firestore';
import {
  AIConfig,
  AIProviderId,
  Channel,
  ChatThread,
  SyncOperation,
  UserProfile,
} from '../types';
import { getProviderMeta, STORAGE_KEYS } from '../constants';
import { loadFromStorage, saveToStorage } from '../utils/storage';

const firebaseConfig = {
  apiKey: 'AIzaSyBQdT9cN96DZCGTvko8Z-5RPyryF7eYviQ',
  authDomain: 'vira-app-11dcc.firebaseapp.com',
  projectId: 'vira-app-11dcc',
  storageBucket: 'vira-app-11dcc.firebasestorage.app',
  messagingSenderId: '593037828597',
  appId: '1:593037828597:web:79cfb0d0f767ff042ec0bc',
  measurementId: 'G-X131BSP37B',
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export type { User };
export { onAuthStateChanged };

function shouldFallbackToRedirect(err: unknown): boolean {
  const code = (err as { code?: string })?.code || '';
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported' ||
    code === 'auth/cancelled-popup-request'
  );
}

export async function signInWithGoogle(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    if (shouldFallbackToRedirect(err)) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function consumeRedirectSignIn(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    return result?.user ?? null;
  } catch {
    return null;
  }
}

export async function signOutGoogle(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // ignore if signed in locally via nickname/password
  }
}

export function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user') {
    return 'Окно входа закрыто. Нажмите «Войти через Google» ещё раз.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Этот домен не добавлен в Authorized Domains в Firebase Console (Authentication → Settings → Authorized domains).';
  }
  if (code === 'auth/network-request-failed') {
    return 'Нет соединения с сервером авторизации. Проверьте интернет.';
  }
  const msg = err instanceof Error ? err.message : String(err);
  return `Не удалось войти: ${msg}`;
}

// ---------- Offline Sync Queue ----------

function readQueue(): SyncOperation[] {
  return loadFromStorage<SyncOperation[]>(STORAGE_KEYS.syncQueue, []);
}

function writeQueue(queue: SyncOperation[]): void {
  saveToStorage(STORAGE_KEYS.syncQueue, queue.slice(-60));
}

export function getPendingSyncCount(): number {
  return readQueue().length;
}

function enqueueSync(op: SyncOperation): void {
  const existing = readQueue();
  // Deduplicate latest state for same entity
  const filtered = existing.filter((item) => {
    if (item.uid !== op.uid) return true;
    if (op.kind === 'profile' && item.kind === 'profile') return false;
    if (op.kind === 'aiConfig' && item.kind === 'aiConfig') return false;
    if (
      (op.kind === 'channelUpsert' || op.kind === 'channelDelete') &&
      (item.kind === 'channelUpsert' || item.kind === 'channelDelete')
    ) {
      const aId = op.kind === 'channelUpsert' ? op.data.id : op.channelId;
      const bId = item.kind === 'channelUpsert' ? item.data.id : item.channelId;
      return aId !== bId;
    }
    if (
      (op.kind === 'chatUpsert' || op.kind === 'chatDelete') &&
      (item.kind === 'chatUpsert' || item.kind === 'chatDelete')
    ) {
      const aId = op.kind === 'chatUpsert' ? op.data.id : op.chatId;
      const bId = item.kind === 'chatUpsert' ? item.data.id : item.chatId;
      return aId !== bId;
    }
    return true;
  });
  filtered.push(op);
  writeQueue(filtered);
}

function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

async function applySyncOp(op: SyncOperation): Promise<void> {
  if (op.kind === 'profile') {
    await setDoc(doc(db, 'users', op.uid), stripUndefined(op.data), { merge: true });
    return;
  }
  if (op.kind === 'aiConfig') {
    const meta = getProviderMeta(op.data.provider);
    await setDoc(
      doc(db, 'users', op.uid, 'settings', 'main'),
      {
        aiProvider: op.data.provider,
        aiApiKey: op.data.apiKey.trim(),
        aiModel: (op.data.model || meta.defaultModel).trim(),
        updatedAt: op.ts,
      },
      { merge: true }
    );
    return;
  }
  if (op.kind === 'channelUpsert') {
    await setDoc(
      doc(db, 'users', op.uid, 'channels', op.data.id),
      stripUndefined(op.data)
    );
    return;
  }
  if (op.kind === 'channelDelete') {
    await deleteDoc(doc(db, 'users', op.uid, 'channels', op.channelId));
    return;
  }
  if (op.kind === 'chatUpsert') {
    await setDoc(doc(db, 'users', op.uid, 'chats', op.data.id), stripUndefined(op.data));
    return;
  }
  if (op.kind === 'chatDelete') {
    await deleteDoc(doc(db, 'users', op.uid, 'chats', op.chatId));
  }
}

export async function flushSyncQueue(): Promise<{ remaining: number; flushed: number }> {
  const queue = readQueue();
  if (queue.length === 0) return { remaining: 0, flushed: 0 };

  const remaining: SyncOperation[] = [];
  let flushed = 0;

  for (const op of queue) {
    try {
      await applySyncOp(op);
      flushed++;
    } catch {
      remaining.push(op);
    }
  }
  writeQueue(remaining);
  return { remaining: remaining.length, flushed };
}

// ---------- User Profiles (Firestore: users/{uid}) ----------

export async function loadUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as UserProfile;
    if (!data || !data.uid) return null;
    return data;
  } catch (err) {
    console.warn('[Firestore loadUserProfile]', err);
    return null;
  }
}

export async function findUserByNickname(nicknameLower: string): Promise<UserProfile | null> {
  const q = query(
    collection(db, 'users'),
    where('nicknameLower', '==', nicknameLower),
    limit(1)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return snap.docs[0].data() as UserProfile;
}

export async function isNicknameAvailable(
  nicknameLower: string,
  excludeUid?: string
): Promise<{ available: boolean; offline?: boolean }> {
  try {
    const existing = await findUserByNickname(nicknameLower);
    if (!existing) return { available: true };
    if (excludeUid && existing.uid === excludeUid) return { available: true };
    return { available: false };
  } catch (err) {
    console.warn('[Firestore isNicknameAvailable]', err);
    return { available: true, offline: true };
  }
}

export async function saveUserProfile(profile: UserProfile): Promise<boolean> {
  const clean = stripUndefined(profile);
  try {
    await setDoc(doc(db, 'users', profile.uid), clean, { merge: true });
    return true;
  } catch (err) {
    console.warn('[Firestore saveUserProfile queued offline]', err);
    enqueueSync({ kind: 'profile', uid: profile.uid, data: clean, ts: Date.now() });
    return false;
  }
}

// ---------- AI Settings (Firestore: users/{uid}/settings/main) ----------

export async function loadUserAIConfig(uid: string): Promise<AIConfig | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'main'));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      aiProvider?: AIProviderId;
      aiApiKey?: string;
      aiModel?: string;
      geminiApiKey?: string;
    };

    const rawKey = (data.aiApiKey || data.geminiApiKey || '').trim();
    if (!rawKey) return null;

    const provider: AIProviderId =
      data.aiProvider && ['gemini', 'openrouter', 'groq', 'openai'].includes(data.aiProvider)
        ? data.aiProvider
        : 'gemini';
    const meta = getProviderMeta(provider);

    return {
      provider,
      apiKey: rawKey,
      model: (data.aiModel || meta.defaultModel).trim(),
    };
  } catch (err) {
    console.warn('[Firestore loadUserAIConfig]', err);
    return null;
  }
}

export async function saveUserAIConfig(uid: string, config: AIConfig): Promise<boolean> {
  const ts = Date.now();
  try {
    const meta = getProviderMeta(config.provider);
    await setDoc(
      doc(db, 'users', uid, 'settings', 'main'),
      {
        aiProvider: config.provider,
        aiApiKey: config.apiKey.trim(),
        aiModel: (config.model || meta.defaultModel).trim(),
        updatedAt: ts,
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.warn('[Firestore saveUserAIConfig queued offline]', err);
    enqueueSync({ kind: 'aiConfig', uid, data: config, ts });
    return false;
  }
}

// ---------- Channels (Firestore: users/{uid}/channels/{channelId}) ----------

export async function loadUserChannels(uid: string): Promise<Channel[] | null> {
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'channels'));
    const items: Channel[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Channel;
      if (data && data.id) items.push(data);
    });
    items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return items;
  } catch (err) {
    console.warn('[Firestore loadUserChannels]', err);
    return null;
  }
}

export async function saveUserChannel(uid: string, channel: Channel): Promise<boolean> {
  const clean = stripUndefined(channel);
  try {
    await setDoc(doc(db, 'users', uid, 'channels', channel.id), clean);
    return true;
  } catch (err) {
    console.warn('[Firestore saveUserChannel queued offline]', err);
    enqueueSync({ kind: 'channelUpsert', uid, data: clean, ts: Date.now() });
    return false;
  }
}

export async function deleteUserChannel(uid: string, channelId: string): Promise<boolean> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'channels', channelId));
    return true;
  } catch (err) {
    console.warn('[Firestore deleteUserChannel queued offline]', err);
    enqueueSync({ kind: 'channelDelete', uid, channelId, ts: Date.now() });
    return false;
  }
}

export function subscribeUserChannels(
  uid: string,
  onChange: (channels: Channel[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'users', uid, 'channels'),
    (snap) => {
      const items: Channel[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Channel;
        if (data && data.id) items.push(data);
      });
      items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      onChange(items);
    },
    (err) => {
      console.warn('[Firestore subscribeUserChannels]', err);
      onError?.(err);
    }
  );
}

// ---------- Chats (Firestore: users/{uid}/chats/{chatId}) ----------

export async function loadUserChats(uid: string): Promise<ChatThread[] | null> {
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'chats'));
    const items: ChatThread[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as ChatThread;
      if (data && data.id && Array.isArray(data.messages)) items.push(data);
    });
    items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return items;
  } catch (err) {
    console.warn('[Firestore loadUserChats]', err);
    return null;
  }
}

export async function saveUserChat(uid: string, chat: ChatThread): Promise<boolean> {
  // Keep messages trimmed reasonably so a single doc stays comfortably under 1 MB
  const trimmed: ChatThread = {
    ...chat,
    messages: chat.messages.slice(-120),
  };
  const clean = stripUndefined(trimmed);
  try {
    await setDoc(doc(db, 'users', uid, 'chats', chat.id), clean);
    return true;
  } catch (err) {
    console.warn('[Firestore saveUserChat queued offline]', err);
    enqueueSync({ kind: 'chatUpsert', uid, data: clean, ts: Date.now() });
    return false;
  }
}

export async function deleteUserChat(uid: string, chatId: string): Promise<boolean> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'chats', chatId));
    return true;
  } catch (err) {
    console.warn('[Firestore deleteUserChat queued offline]', err);
    enqueueSync({ kind: 'chatDelete', uid, chatId, ts: Date.now() });
    return false;
  }
}

export function subscribeUserChats(
  uid: string,
  onChange: (chats: ChatThread[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'users', uid, 'chats'),
    (snap) => {
      const items: ChatThread[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as ChatThread;
        if (data && data.id && Array.isArray(data.messages)) items.push(data);
      });
      items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      onChange(items);
    },
    (err) => {
      console.warn('[Firestore subscribeUserChats]', err);
      onError?.(err);
    }
  );
}
