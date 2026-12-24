import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  ActiveTab,
  AIConfig,
  Channel,
  ChatMessage,
  ChatThread,
  CitationSource,
  CoverState,
  SeriesResult,
  TrendIdea,
  UserProfile,
} from './types';
import { DEFAULT_COVER_STATE, getProviderMeta, STORAGE_KEYS } from './constants';
import {
  applyBrandAccent,
  formatNicknameDisplay,
  loadFromStorage,
  normalizeNickname,
  removeFromStorage,
  saveToStorage,
} from './utils/storage';
import {
  auth,
  consumeRedirectSignIn,
  deleteUserChannel,
  deleteUserChat,
  flushSyncQueue,
  getPendingSyncCount,
  loadUserAIConfig,
  loadUserChannels,
  loadUserChats,
  loadUserProfile,
  onAuthStateChanged,
  saveUserAIConfig,
  saveUserChannel,
  saveUserChat,
  saveUserProfile,
  signOutGoogle,
  subscribeUserChannels,
  subscribeUserChats,
} from './services/firebase';
import { setActiveAIConfig } from './services/ai';
import { ViraLogo } from './components/ViraLogo';
import { LoginScreen } from './components/LoginScreen';
import { ProfileSetupScreen } from './components/ProfileSetupScreen';
import { ApiKeyOnboardingScreen } from './components/ApiKeyOnboardingScreen';
import { AccountSettingsModal } from './components/AccountSettingsModal';
import { UserProfileEditorModal } from './components/UserProfileEditorModal';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { AccountSwitcherSheet } from './components/AccountSwitcherSheet';
import { ProfileEditorModal } from './components/ProfileEditorModal';
import { ChannelWizardModal } from './components/ChannelWizardModal';
import { EmptyChannelView } from './components/EmptyChannelView';
import { UpdateToast } from './components/UpdateToast';
import { ScoutTab } from './components/ScoutTab';
import { ChatTab } from './components/ChatTab';
import { ConveyorTab } from './components/ConveyorTab';
import { CoverTab } from './components/CoverTab';
import { ProfileTab } from './components/ProfileTab';

type IdeasCache = Record<string, { ideas: TrendIdea[]; citations: CitationSource[] }>;
type SeriesCache = Record<string, SeriesResult>;
type CoverCache = Record<string, CoverState>;
type ChatCache = Record<string, ChatMessage[]>;

const EMPTY_AI_CONFIG: AIConfig = {
  provider: 'gemini',
  apiKey: '',
  model: 'gemini-2.5-flash',
};

function loadInitialLocalAIConfig(): AIConfig {
  const saved = loadFromStorage<Partial<AIConfig> | null>(STORAGE_KEYS.aiConfig, null);
  if (saved && saved.apiKey && saved.provider) {
    const meta = getProviderMeta(saved.provider);
    return {
      provider: saved.provider,
      apiKey: saved.apiKey.trim(),
      model: (saved.model || meta.defaultModel).trim(),
    };
  }
  const legacyKey = loadFromStorage<string>(STORAGE_KEYS.geminiApiKeyLegacy, '');
  if (legacyKey && legacyKey.trim()) {
    return {
      provider: 'gemini',
      apiKey: legacyKey.trim(),
      model: 'gemini-2.5-flash',
    };
  }
  return { ...EMPTY_AI_CONFIG };
}

function generateChatTitle(rawText: string): string {
  const clean = rawText.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Новый диалог';
  if (clean.length <= 48) return clean;
  return `${clean.slice(0, 47).trimEnd()}…`;
}

function loadInitialChatThreads(): ChatThread[] {
  const saved = loadFromStorage<ChatThread[]>(STORAGE_KEYS.chatThreads, []);
  if (Array.isArray(saved) && saved.length > 0) {
    return [...saved]
      .filter((t) => t && t.id && Array.isArray(t.messages))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }
  // One-time migration from legacy per-channel chat storage
  const legacy = loadFromStorage<ChatCache>(STORAGE_KEYS.chatByChannel, {});
  const migrated: ChatThread[] = [];
  for (const [key, msgs] of Object.entries(legacy)) {
    if (!Array.isArray(msgs) || msgs.length === 0) continue;
    const firstUser = msgs.find((m) => m.role === 'user');
    const createdAt = msgs[0]?.timestamp || Date.now();
    const updatedAt = msgs[msgs.length - 1]?.timestamp || createdAt;
    migrated.push({
      id: `chat-migrated-${key}`,
      title: generateChatTitle(firstUser?.content || 'Предыдущий диалог'),
      channelId: key === '__global__' ? null : key,
      messages: msgs,
      createdAt,
      updatedAt,
    });
  }
  migrated.sort((a, b) => b.updatedAt - a.updatedAt);
  return migrated;
}

function mergeChatThreads(local: ChatThread[], remote: ChatThread[]): ChatThread[] {
  const map = new Map<string, ChatThread>();
  for (const item of remote) {
    map.set(item.id, item);
  }
  for (const item of local) {
    const existing = map.get(item.id);
    if (!existing || (item.updatedAt || 0) >= (existing.updatedAt || 0)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export default function App() {
  // User auth & profile state
  const [authReady, setAuthReady] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() =>
    loadFromStorage<UserProfile | null>(STORAGE_KEYS.userProfile, null)
  );
  const [aiConfig, setAiConfig] = useState<AIConfig>(() => loadInitialLocalAIConfig());

  // Network & offline sync queue status
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => getPendingSyncCount());

  // Studio data (starts empty — no demo channel)
  const [channels, setChannels] = useState<Channel[]>(() =>
    loadFromStorage<Channel[]>(STORAGE_KEYS.channels, [])
  );
  const [activeChannelId, setActiveChannelId] = useState<string | null>(() =>
    loadFromStorage<string | null>(STORAGE_KEYS.activeChannelId, null)
  );

  const [ideasByChannel, setIdeasByChannel] = useState<IdeasCache>(() =>
    loadFromStorage<IdeasCache>(STORAGE_KEYS.ideasByChannel, {})
  );
  const [seriesByChannel, setSeriesByChannel] = useState<SeriesCache>(() =>
    loadFromStorage<SeriesCache>(STORAGE_KEYS.seriesByChannel, {})
  );
  const [coversByChannel, setCoversByChannel] = useState<CoverCache>(() =>
    loadFromStorage<CoverCache>(STORAGE_KEYS.coversByChannel, {})
  );
  const [chatThreads, setChatThreads] = useState<ChatThread[]>(() => loadInitialChatThreads());
  const [activeChatId, setActiveChatId] = useState<string | null>(() => {
    const savedId = loadFromStorage<string | null>(STORAGE_KEYS.activeChatId, null);
    if (savedId) return savedId;
    const initialThreads = loadInitialChatThreads();
    return initialThreads[0]?.id ?? null;
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('scout');
  const [topicByChannel, setTopicByChannel] = useState<Record<string, string>>({});

  // Modals / sheets
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [accountSettingsOpen, setAccountSettingsOpen] = useState(false);
  const [userProfileEditorOpen, setUserProfileEditorOpen] = useState(false);

  const userProfileRef = useRef<UserProfile | null>(userProfile);
  useEffect(() => {
    userProfileRef.current = userProfile;
  }, [userProfile]);

  const chatThreadsRef = useRef<ChatThread[]>(chatThreads);
  useEffect(() => {
    chatThreadsRef.current = chatThreads;
  }, [chatThreads]);

  const refreshSyncBadge = () => setPendingSyncCount(getPendingSyncCount());

  // Online / offline listeners + automatic offline sync flush
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      flushSyncQueue()
        .then((res) => setPendingSyncCount(res.remaining))
        .catch(() => refreshSyncBadge());
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Auth initialization: Google (Firebase Auth) + persisted password session
  useEffect(() => {
    let active = true;
    consumeRedirectSignIn().catch(() => undefined);

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;

      if (fbUser) {
        setSettingsLoading(true);
        const localProf = userProfileRef.current;
        const remoteProf = await loadUserProfile(fbUser.uid);

        if (!active) return;

        const now = Date.now();
        let resolvedProfile: UserProfile;
        if (remoteProf) {
          resolvedProfile = {
            ...remoteProf,
            email: remoteProf.email || fbUser.email || undefined,
          };
        } else if (localProf && localProf.uid === fbUser.uid) {
          resolvedProfile = localProf;
        } else {
          const emailPrefix = fbUser.email ? fbUser.email.split('@')[0] : '';
          const nickLower = normalizeNickname(emailPrefix);
          resolvedProfile = {
            uid: fbUser.uid,
            nickname: formatNicknameDisplay(nickLower),
            nicknameLower: nickLower,
            avatarEmoji: '🧑‍🚀',
            authMethod: 'google',
            email: fbUser.email || undefined,
            profileComplete: false,
            createdAt: now,
            updatedAt: now,
          };
        }

        setUserProfile(resolvedProfile);
        saveToStorage(STORAGE_KEYS.userProfile, resolvedProfile);

        await flushSyncQueue().catch(() => undefined);
        const [remoteConfig, remoteChannels, remoteChats] = await Promise.all([
          loadUserAIConfig(fbUser.uid),
          loadUserChannels(fbUser.uid),
          loadUserChats(fbUser.uid),
        ]);

        if (!active) return;
        const localConfig = loadInitialLocalAIConfig();
        const resolvedConfig = remoteConfig?.apiKey ? remoteConfig : localConfig;
        setAiConfig(resolvedConfig);
        setActiveAIConfig(resolvedConfig);
        if (remoteConfig?.apiKey) {
          saveToStorage(STORAGE_KEYS.aiConfig, remoteConfig);
        }

        if (remoteChannels !== null) {
          if (remoteChannels.length > 0 || getPendingSyncCount() === 0) {
            setChannels(remoteChannels);
            setActiveChannelId((current) =>
              current && remoteChannels.some((c) => c.id === current)
                ? current
                : remoteChannels[0]?.id ?? null
            );
          }
        }

        if (remoteChats !== null) {
          setChatThreads((local) => {
            const merged =
              getPendingSyncCount() > 0 ? mergeChatThreads(local, remoteChats) : remoteChats;
            setActiveChatId((curr) =>
              curr && merged.some((t) => t.id === curr) ? curr : merged[0]?.id ?? null
            );
            return merged;
          });
        }

        refreshSyncBadge();
        setSettingsLoading(false);
        setAuthReady(true);
        return;
      }

      // No Firebase Google user: check if logged in via Nickname + Password
      const currentLocal = userProfileRef.current;
      if (currentLocal && currentLocal.authMethod === 'password') {
        setAuthReady(true);
        // Background cloud refresh + queue flush
        flushSyncQueue()
          .then(async () => {
            const [remoteProf, remoteConfig, remoteChannels, remoteChats] = await Promise.all([
              loadUserProfile(currentLocal.uid),
              loadUserAIConfig(currentLocal.uid),
              loadUserChannels(currentLocal.uid),
              loadUserChats(currentLocal.uid),
            ]);
            if (!active) return;
            if (remoteProf) {
              setUserProfile(remoteProf);
              saveToStorage(STORAGE_KEYS.userProfile, remoteProf);
            }
            if (remoteConfig?.apiKey) {
              setAiConfig(remoteConfig);
              setActiveAIConfig(remoteConfig);
              saveToStorage(STORAGE_KEYS.aiConfig, remoteConfig);
            }
            if (remoteChannels !== null && (remoteChannels.length > 0 || getPendingSyncCount() === 0)) {
              setChannels(remoteChannels);
              setActiveChannelId((curr) =>
                curr && remoteChannels.some((c) => c.id === curr)
                  ? curr
                  : remoteChannels[0]?.id ?? null
              );
            }
            if (remoteChats !== null) {
              setChatThreads((local) => {
                const merged =
                  getPendingSyncCount() > 0 ? mergeChatThreads(local, remoteChats) : remoteChats;
                setActiveChatId((curr) =>
                  curr && merged.some((t) => t.id === curr) ? curr : merged[0]?.id ?? null
                );
                return merged;
              });
            }
            refreshSyncBadge();
          })
          .catch(() => undefined);
        return;
      }

      // Previous Google session logged out remotely
      if (currentLocal && currentLocal.authMethod === 'google') {
        setUserProfile(null);
        removeFromStorage(STORAGE_KEYS.userProfile);
      }

      setAuthReady(true);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Real-time Firestore channels subscription (never seeds any demo channel)
  useEffect(() => {
    if (!userProfile?.uid) return;

    const unsub = subscribeUserChannels(
      userProfile.uid,
      (remoteChannels) => {
        if (remoteChannels.length > 0 || getPendingSyncCount() === 0) {
          setChannels(remoteChannels);
          setActiveChannelId((current) =>
            current && remoteChannels.some((c) => c.id === current)
              ? current
              : remoteChannels[0]?.id ?? null
          );
        }
      },
      () => {
        // Silent offline fallback — local state stays active
      }
    );

    return () => unsub();
  }, [userProfile?.uid]);

  // Real-time Firestore chats subscription (users/{uid}/chats)
  useEffect(() => {
    if (!userProfile?.uid) return;

    const unsub = subscribeUserChats(
      userProfile.uid,
      (remoteChats) => {
        setChatThreads((local) => {
          const next =
            getPendingSyncCount() > 0 ? mergeChatThreads(local, remoteChats) : remoteChats;
          setActiveChatId((curr) => {
            if (curr === null) return null; // keep fresh empty chat open if user clicked "+ Новый чат"
            return next.some((t) => t.id === curr) ? curr : next[0]?.id ?? null;
          });
          return next;
        });
      },
      () => {
        // Silent offline fallback — local state stays active
      }
    );

    return () => unsub();
  }, [userProfile?.uid]);

  // Keep direct AI client synced
  useEffect(() => {
    setActiveAIConfig(aiConfig);
  }, [aiConfig]);

  const activeChannel = useMemo<Channel | null>(() => {
    if (channels.length === 0) return null;
    if (activeChannelId) {
      const found = channels.find((ch) => ch.id === activeChannelId);
      if (found) return found;
    }
    return channels[0] ?? null;
  }, [channels, activeChannelId]);

  const editingChannel = useMemo(
    () => (editingChannelId ? channels.find((ch) => ch.id === editingChannelId) || null : null),
    [channels, editingChannelId]
  );

  // Persist caches to localStorage
  useEffect(() => {
    if (userProfile) {
      saveToStorage(STORAGE_KEYS.userProfile, userProfile);
    }
  }, [userProfile]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.channels, channels);
  }, [channels]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.activeChannelId, activeChannel?.id ?? null);
  }, [activeChannel?.id]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.ideasByChannel, ideasByChannel);
  }, [ideasByChannel]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.seriesByChannel, seriesByChannel);
  }, [seriesByChannel]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.coversByChannel, coversByChannel);
  }, [coversByChannel]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.chatThreads, chatThreads);
  }, [chatThreads]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.activeChatId, activeChatId);
  }, [activeChatId]);

  useEffect(() => {
    applyBrandAccent(activeChannel?.brandColor || '#FFD600');
  }, [activeChannel?.brandColor]);

  const resetLocalWorkspace = () => {
    setChannels([]);
    setActiveChannelId(null);
    setIdeasByChannel({});
    setSeriesByChannel({});
    setCoversByChannel({});
    setChatThreads([]);
    setActiveChatId(null);
    setTopicByChannel({});
    setAiConfig({ ...EMPTY_AI_CONFIG });
    setActiveAIConfig({ ...EMPTY_AI_CONFIG });
    removeFromStorage(STORAGE_KEYS.channels);
    removeFromStorage(STORAGE_KEYS.activeChannelId);
    removeFromStorage(STORAGE_KEYS.ideasByChannel);
    removeFromStorage(STORAGE_KEYS.seriesByChannel);
    removeFromStorage(STORAGE_KEYS.coversByChannel);
    removeFromStorage(STORAGE_KEYS.chatByChannel);
    removeFromStorage(STORAGE_KEYS.chatThreads);
    removeFromStorage(STORAGE_KEYS.activeChatId);
    removeFromStorage(STORAGE_KEYS.aiConfig);
    removeFromStorage(STORAGE_KEYS.geminiApiKeyLegacy);
  };

  const handlePasswordAuthSuccess = async (profile: UserProfile, isNewRegistration: boolean) => {
    resetLocalWorkspace();
    setUserProfile(profile);
    saveToStorage(STORAGE_KEYS.userProfile, profile);

    if (isNewRegistration) {
      // Reserve nickname in cloud immediately (or queue offline)
      saveUserProfile(profile)
        .then(() => refreshSyncBadge())
        .catch(() => refreshSyncBadge());
      return;
    }

    setSettingsLoading(true);
    try {
      const [remoteConfig, remoteChannels, remoteChats] = await Promise.all([
        loadUserAIConfig(profile.uid),
        loadUserChannels(profile.uid),
        loadUserChats(profile.uid),
      ]);
      if (remoteConfig?.apiKey) {
        setAiConfig(remoteConfig);
        setActiveAIConfig(remoteConfig);
        saveToStorage(STORAGE_KEYS.aiConfig, remoteConfig);
      }
      if (remoteChannels !== null) {
        setChannels(remoteChannels);
        setActiveChannelId(remoteChannels[0]?.id ?? null);
      }
      if (remoteChats !== null) {
        setChatThreads(remoteChats);
        setActiveChatId(remoteChats[0]?.id ?? null);
      }
    } finally {
      refreshSyncBadge();
      setSettingsLoading(false);
    }
  };

  const handleCompleteProfileSetup = async (completed: UserProfile) => {
    setUserProfile(completed);
    saveToStorage(STORAGE_KEYS.userProfile, completed);
    await saveUserProfile(completed);
    refreshSyncBadge();
  };

  const handleUpdateUserProfile = async (updated: UserProfile) => {
    setUserProfile(updated);
    saveToStorage(STORAGE_KEYS.userProfile, updated);
    await saveUserProfile(updated);
    refreshSyncBadge();
  };

  const handleSaveAIConfig = async (next: AIConfig) => {
    const clean: AIConfig = {
      provider: next.provider,
      apiKey: next.apiKey.trim(),
      model: next.model || getProviderMeta(next.provider).defaultModel,
    };
    setAiConfig(clean);
    setActiveAIConfig(clean);
    saveToStorage(STORAGE_KEYS.aiConfig, clean);
    if (clean.provider === 'gemini') {
      saveToStorage(STORAGE_KEYS.geminiApiKeyLegacy, clean.apiKey);
    }
    if (userProfile) {
      await saveUserAIConfig(userProfile.uid, clean);
      refreshSyncBadge();
    }
  };

  const handleSignOut = async () => {
    await signOutGoogle();
    setUserProfile(null);
    removeFromStorage(STORAGE_KEYS.userProfile);
    resetLocalWorkspace();
    setAccountSettingsOpen(false);
    setUserProfileEditorOpen(false);
    setSwitcherOpen(false);
    setEditingChannelId(null);
    setWizardOpen(false);
    setActiveTab('scout');
  };

  const handleSaveChannelEdit = (updated: Channel) => {
    setChannels((prev) => prev.map((ch) => (ch.id === updated.id ? updated : ch)));
    if (userProfile) {
      saveUserChannel(userProfile.uid, updated)
        .then(() => refreshSyncBadge())
        .catch(() => refreshSyncBadge());
    }
  };

  const handleDeleteChannel = (id: string) => {
    setChannels((prev) => {
      const next = prev.filter((ch) => ch.id !== id);
      if (activeChannelId === id) {
        setActiveChannelId(next[0]?.id ?? null);
      }
      return next;
    });
    if (userProfile) {
      deleteUserChannel(userProfile.uid, id)
        .then(() => refreshSyncBadge())
        .catch(() => refreshSyncBadge());
    }
  };

  const handleCreateChannel = (newChannel: Channel) => {
    setChannels((prev) => [newChannel, ...prev]);
    setActiveChannelId(newChannel.id);
    setActiveTab('scout');
    if (userProfile) {
      saveUserChannel(userProfile.uid, newChannel)
        .then(() => refreshSyncBadge())
        .catch(() => refreshSyncBadge());
    }
  };

  const handleUpdateSources = (sources: string[]) => {
    if (!activeChannel) return;
    const updatedChannel = { ...activeChannel, sources };
    setChannels((prev) =>
      prev.map((ch) => (ch.id === activeChannel.id ? updatedChannel : ch))
    );
    if (userProfile) {
      saveUserChannel(userProfile.uid, updatedChannel)
        .then(() => refreshSyncBadge())
        .catch(() => refreshSyncBadge());
    }
  };

  const handleIdeasLoaded = (ideas: TrendIdea[], citations: CitationSource[]) => {
    if (!activeChannel) return;
    setIdeasByChannel((prev) => ({
      ...prev,
      [activeChannel.id]: { ideas, citations },
    }));
  };

  const handleTakeIdea = (topic: string) => {
    if (!activeChannel) return;
    setTopicByChannel((prev) => ({ ...prev, [activeChannel.id]: topic }));
    setActiveTab('conveyor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSeriesGenerated = (series: SeriesResult) => {
    if (!activeChannel) return;
    setSeriesByChannel((prev) => ({ ...prev, [activeChannel.id]: series }));
    setCoversByChannel((prev) => {
      const existing = prev[activeChannel.id] ?? DEFAULT_COVER_STATE;
      return {
        ...prev,
        [activeChannel.id]: {
          ...existing,
          imageDataUrl: undefined,
          selectedTitleIndex: 0,
          customTitle: '',
        },
      };
    });
  };

  const handleUpdateCover = (patch: Partial<CoverState>) => {
    if (!activeChannel) return;
    setCoversByChannel((prev) => ({
      ...prev,
      [activeChannel.id]: {
        ...(prev[activeChannel.id] ?? DEFAULT_COVER_STATE),
        ...patch,
      },
    }));
  };

  const handleSendTitleToCover = (index: number) => {
    handleUpdateCover({ selectedTitleIndex: index, customTitle: '' });
    setActiveTab('cover');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChatMessagesChange = (msgs: ChatMessage[], targetChatId: string | null) => {
    if (msgs.length === 0) return;
    const now = Date.now();
    const id = targetChatId || activeChatId || `chat-${now}`;
    const prev = chatThreadsRef.current;
    const existing = prev.find((t) => t.id === id);
    const firstUser = msgs.find((m) => m.role === 'user');

    const savedThread: ChatThread = existing
      ? {
          ...existing,
          title: existing.title || generateChatTitle(firstUser?.content || 'Диалог'),
          messages: msgs,
          updatedAt: now,
        }
      : {
          id,
          title: generateChatTitle(firstUser?.content || 'Новый диалог'),
          channelId: activeChannel?.id ?? null,
          messages: msgs,
          createdAt: now,
          updatedAt: now,
        };

    const nextThreads = [savedThread, ...prev.filter((t) => t.id !== id)];
    chatThreadsRef.current = nextThreads;
    setChatThreads(nextThreads);
    setActiveChatId(id);

    if (userProfile) {
      saveUserChat(userProfile.uid, savedThread)
        .then(() => refreshSyncBadge())
        .catch(() => refreshSyncBadge());
    }
  };

  const handleNewChat = () => {
    setActiveChatId(null);
  };

  const handleSelectChat = (chatId: string) => {
    setActiveChatId(chatId);
  };

  const handleDeleteChat = (chatId: string) => {
    setChatThreads((prev) => {
      const next = prev.filter((t) => t.id !== chatId);
      if (activeChatId === chatId) {
        setActiveChatId(next[0]?.id ?? null);
      }
      return next;
    });
    if (userProfile) {
      deleteUserChat(userProfile.uid, chatId)
        .then(() => refreshSyncBadge())
        .catch(() => refreshSyncBadge());
    }
  };

  // Gate 1: Initializing
  if (!authReady || (userProfile && settingsLoading)) {
    return (
      <div className="min-h-screen bg-[#0B0F19] flex flex-col items-center justify-center gap-5 px-4">
        <ViraLogo size="md" showWordmark={true} showSubtitle={true} />
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-slate-300" />
          <span>Загружаем студию…</span>
        </div>
      </div>
    );
  }

  // Gate 2: Sign in / Register
  if (!userProfile) {
    return (
      <>
        <LoginScreen onPasswordAuthSuccess={handlePasswordAuthSuccess} />
        <UpdateToast />
      </>
    );
  }

  // Gate 3: Complete user profile (nickname, avatar, optional password)
  if (!userProfile.profileComplete) {
    return (
      <>
        <ProfileSetupScreen
          profile={userProfile}
          onComplete={handleCompleteProfileSetup}
          onSignOut={handleSignOut}
        />
        <UpdateToast />
      </>
    );
  }

  // Gate 4: BYOK AI engine key onboarding
  if (!aiConfig.apiKey) {
    return (
      <>
        <ApiKeyOnboardingScreen
          profile={userProfile}
          initialConfig={aiConfig}
          onConfigVerified={handleSaveAIConfig}
          onSignOut={handleSignOut}
        />
        <UpdateToast />
      </>
    );
  }

  const activeIdeasData = activeChannel
    ? ideasByChannel[activeChannel.id] ?? { ideas: [], citations: [] }
    : { ideas: [], citations: [] };
  const activeSeries = activeChannel ? seriesByChannel[activeChannel.id] ?? null : null;
  const activeCover = activeChannel
    ? coversByChannel[activeChannel.id] ?? DEFAULT_COVER_STATE
    : DEFAULT_COVER_STATE;
  const activeTopic = activeChannel ? topicByChannel[activeChannel.id] ?? '' : '';
  const activeChatThread = activeChatId
    ? chatThreads.find((t) => t.id === activeChatId) ?? null
    : null;
  const activeChatMessages = activeChatThread?.messages ?? [];

  return (
    <div className="min-h-screen bg-[#0B0F19] text-[#F1F5F9] flex flex-col">
      <Header
        channel={activeChannel}
        channelCount={channels.length}
        userProfile={userProfile}
        onOpenSwitcher={() => setSwitcherOpen(true)}
        onOpenEditor={() => activeChannel && setEditingChannelId(activeChannel.id)}
        onCreateFirstChannel={() => setWizardOpen(true)}
        onOpenProfileTab={() => setActiveTab('profile')}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-28">
        {activeTab === 'scout' &&
          (activeChannel ? (
            <ScoutTab
              channel={activeChannel}
              ideas={activeIdeasData.ideas}
              citations={activeIdeasData.citations}
              onUpdateSources={handleUpdateSources}
              onIdeasLoaded={handleIdeasLoaded}
              onTakeIdea={handleTakeIdea}
            />
          ) : (
            <EmptyChannelView onCreateFirstChannel={() => setWizardOpen(true)} />
          ))}

        {activeTab === 'chat' && (
          <ChatTab
            channel={activeChannel}
            channels={channels}
            chats={chatThreads}
            activeChatId={activeChatThread?.id ?? null}
            messages={activeChatMessages}
            onSelectChat={handleSelectChat}
            onNewChat={handleNewChat}
            onDeleteChat={handleDeleteChat}
            onMessagesChange={handleChatMessagesChange}
          />
        )}

        {activeTab === 'conveyor' &&
          (activeChannel ? (
            <ConveyorTab
              channel={activeChannel}
              topic={activeTopic}
              onTopicChange={(value) =>
                setTopicByChannel((prev) => ({ ...prev, [activeChannel.id]: value }))
              }
              series={activeSeries}
              onSeriesGenerated={handleSeriesGenerated}
              onSendTitleToCover={handleSendTitleToCover}
            />
          ) : (
            <EmptyChannelView
              onCreateFirstChannel={() => setWizardOpen(true)}
              title="Нет активного канала"
              description="Создайте свой первый канал, чтобы запускать конвейер сценариев, английских промптов и готовых обложек."
            />
          ))}

        {activeTab === 'cover' &&
          (activeChannel ? (
            <CoverTab
              channel={activeChannel}
              series={activeSeries}
              coverState={activeCover}
              onUpdateCover={handleUpdateCover}
            />
          ) : (
            <EmptyChannelView
              onCreateFirstChannel={() => setWizardOpen(true)}
              title="Нет активного канала"
              description="Создайте первый канал, чтобы оформлять вертикальные обложки 1080×1920 с фирменным стилем и логотипом."
            />
          ))}

        {activeTab === 'profile' && (
          <ProfileTab
            profile={userProfile}
            channels={channels}
            activeChannelId={activeChannel?.id ?? null}
            aiConfig={aiConfig}
            isOnline={isOnline}
            pendingSyncCount={pendingSyncCount}
            onSelectChannel={(id) => setActiveChannelId(id)}
            onEditChannel={(id) => setEditingChannelId(id)}
            onCreateNew={() => setWizardOpen(true)}
            onEditUserProfile={() => setUserProfileEditorOpen(true)}
            onOpenAISettings={() => setAccountSettingsOpen(true)}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      <BottomNav activeTab={activeTab} onChange={setActiveTab} />

      <AccountSwitcherSheet
        isOpen={switcherOpen}
        channels={channels}
        activeChannelId={activeChannel?.id ?? ''}
        onClose={() => setSwitcherOpen(false)}
        onSelectChannel={(id) => setActiveChannelId(id)}
        onEditChannel={(id) => setEditingChannelId(id)}
        onCreateNew={() => setWizardOpen(true)}
      />

      {editingChannel && (
        <ProfileEditorModal
          channel={editingChannel}
          canDelete={true}
          onClose={() => setEditingChannelId(null)}
          onSave={handleSaveChannelEdit}
          onDelete={handleDeleteChannel}
        />
      )}

      {wizardOpen && (
        <ChannelWizardModal
          onClose={() => setWizardOpen(false)}
          onSaveChannel={handleCreateChannel}
        />
      )}

      {userProfileEditorOpen && (
        <UserProfileEditorModal
          profile={userProfile}
          onClose={() => setUserProfileEditorOpen(false)}
          onSave={handleUpdateUserProfile}
        />
      )}

      {accountSettingsOpen && (
        <AccountSettingsModal
          profile={userProfile}
          aiConfig={aiConfig}
          onClose={() => setAccountSettingsOpen(false)}
          onUpdateAIConfig={handleSaveAIConfig}
          onSignOut={handleSignOut}
        />
      )}

      <UpdateToast />
    </div>
  );
}
