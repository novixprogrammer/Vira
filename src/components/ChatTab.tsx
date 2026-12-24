import { useEffect, useRef, useState } from 'react';
import { History, MessageSquareText, Plus, Send, Square } from 'lucide-react';
import { Channel, ChatMessage, ChatThread } from '../types';
import { CHAT_QUICK_PROMPTS } from '../constants';
import { sendChatMessageDirect } from '../services/ai';
import { CopyButton } from './CopyButton';
import { RichMessageText } from './RichMessageText';
import { ChatHistorySheet } from './ChatHistorySheet';

interface ChatTabProps {
  channel: Channel | null;
  channels: Channel[];
  chats: ChatThread[];
  activeChatId: string | null;
  messages: ChatMessage[];
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onDeleteChat: (chatId: string) => void;
  onMessagesChange: (messages: ChatMessage[], targetChatId: string | null) => void;
}

export function ChatTab({
  channel,
  channels,
  chats,
  activeChatId,
  messages,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  onMessagesChange,
}: ChatTabProps) {
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [retryStatus, setRetryStatus] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);

  // Typewriter streaming reveal state
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState('');
  const streamTimerRef = useRef<number | null>(null);
  const streamTargetChatRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  const activeChatIdRef = useRef<string | null>(activeChatId);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    activeChatIdRef.current = activeChatId;
  }, [activeChatId]);

  // Stop active typing if user switches chat thread
  useEffect(() => {
    if (streamingMsgId && streamTargetChatRef.current !== activeChatId) {
      if (streamTimerRef.current) {
        window.clearInterval(streamTimerRef.current);
        streamTimerRef.current = null;
      }
      setStreamingMsgId(null);
      setStreamingText('');
    }
  }, [activeChatId, streamingMsgId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, thinking, retryStatus, streamingText]);

  useEffect(() => {
    return () => {
      if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
      abortControllerRef.current?.abort();
    };
  }, []);

  const stopGeneration = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setThinking(false);
    setRetryStatus(null);

    if (streamTimerRef.current) {
      window.clearInterval(streamTimerRef.current);
      streamTimerRef.current = null;
    }

    if (streamingMsgId) {
      const partial = streamingText.trim();
      const targetId = streamTargetChatRef.current ?? activeChatIdRef.current;
      if (partial) {
        const finalized: ChatMessage = {
          id: streamingMsgId,
          role: 'assistant',
          content: partial,
          timestamp: Date.now(),
        };
        onMessagesChange([...messagesRef.current, finalized], targetId);
      }
      setStreamingMsgId(null);
      setStreamingText('');
      streamTargetChatRef.current = null;
    }
  };

  const startTypewriter = (
    fullText: string,
    baseHistory: ChatMessage[],
    targetChatId: string
  ) => {
    const id = `a-${Date.now()}`;
    const totalLen = fullText.length;
    const chunkSize = Math.max(3, Math.ceil(totalLen / 110));
    let cursor = 0;

    streamTargetChatRef.current = targetChatId;
    setStreamingMsgId(id);
    setStreamingText('');

    if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);

    streamTimerRef.current = window.setInterval(() => {
      cursor = Math.min(totalLen, cursor + chunkSize);
      setStreamingText(fullText.slice(0, cursor));

      if (cursor >= totalLen) {
        if (streamTimerRef.current) {
          window.clearInterval(streamTimerRef.current);
          streamTimerRef.current = null;
        }
        const assistantMsg: ChatMessage = {
          id,
          role: 'assistant',
          content: fullText,
          timestamp: Date.now(),
        };
        setStreamingMsgId(null);
        setStreamingText('');
        streamTargetChatRef.current = null;
        onMessagesChange([...baseHistory, assistantMsg], targetChatId);
      }
    }, 24);
  };

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || thinking || streamingMsgId) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setError('');
    setRetryStatus(null);
    setInput('');

    // Ensure every new conversation gets a stable thread ID immediately
    const targetChatId = activeChatIdRef.current || `chat-${Date.now()}`;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    onMessagesChange(nextHistory, targetChatId);
    setThinking(true);

    try {
      const reply = await sendChatMessageDirect({
        channelName: channel?.name,
        handle: channel?.handle,
        niche: channel?.niche,
        language: channel?.language || 'Русский',
        sources: channel?.sources,
        history: nextHistory,
        signal: controller.signal,
        onStatus: (status) => {
          if (!controller.signal.aborted) {
            setRetryStatus(status);
          }
        },
      });

      if (controller.signal.aborted) return;
      setThinking(false);
      setRetryStatus(null);
      startTypewriter(reply, nextHistory, targetChatId);
    } catch (err) {
      if (controller.signal.aborted) return;
      setThinking(false);
      setRetryStatus(null);
      setError(err instanceof Error ? err.message : 'Vira не смогла ответить. Попробуйте ещё раз.');
    }
  };

  const handleStartNewChat = () => {
    stopGeneration();
    setError('');
    setRetryStatus(null);
    onNewChat();
  };

  const handleSwitchChat = (chatId: string) => {
    stopGeneration();
    setError('');
    setRetryStatus(null);
    onSelectChat(chatId);
  };

  const isBusy = thinking || Boolean(streamingMsgId);
  const activeThread = activeChatId ? chats.find((c) => c.id === activeChatId) || null : null;

  return (
    <div className="flex flex-col min-h-[calc(100vh-148px)] max-h-[calc(100vh-148px)] animate-fade-in">
      {/* Header strip with History & New Chat controls */}
      <div className="pb-3 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="font-display font-bold text-lg sm:text-xl text-white tracking-tight shrink-0">
              Vira AI
            </h1>
            <span className="text-[11px] font-medium text-[#FFD600] truncate">
              {activeThread?.title || 'Продюсер'}
            </span>
          </div>
          <div className="text-xs text-slate-400 truncate">
            {channel
              ? `Контекст: ${channel.name} (${channel.handle})`
              : 'Помощник по выбору ниши, хуков и стратегии'}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            title="История чатов"
            aria-label="История чатов"
          >
            <History className="w-4 h-4 text-[var(--accent)]" />
            <span className="hidden sm:inline">История чатов</span>
            {chats.length > 0 && (
              <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                {chats.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleStartNewChat}
            className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-display font-bold text-xs inline-flex items-center gap-1 cursor-pointer hover:brightness-105 active:scale-95 transition-all"
            title="Новый чат"
            aria-label="Новый чат"
          >
            <Plus className="w-4 h-4 stroke-[2.8]" />
            <span className="hidden sm:inline">Новый чат</span>
          </button>
        </div>
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto py-4 space-y-5 pr-1">
        {messages.length === 0 && !isBusy ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 space-y-3">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center text-[#0B0F19] shadow-lg"
              style={{
                background: 'linear-gradient(135deg, #FF2E7E 0%, #FF7A2F 55%, #FFD600 100%)',
              }}
            >
              <MessageSquareText className="w-7 h-7 stroke-[2.2]" />
            </div>
            <h2 className="font-display font-bold text-lg text-white">Привет! Я — Vira</h2>
            <p className="text-[15px] text-slate-400 max-w-md leading-relaxed">
              Помогу придумать вирусную нишу с нуля, докрутить хук первых 2 секунд, адаптировать
              тренд или собрать контент-план на неделю.
            </p>
            <p className="text-xs text-slate-500 max-w-sm">
              Каждый диалог сохраняется автоматически в историю и облако.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'user' ? (
                <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-br-md px-4 py-3 bg-[var(--accent)] text-[var(--accent-fg)] text-[15px] font-medium leading-relaxed whitespace-pre-wrap break-words">
                  {msg.content}
                </div>
              ) : (
                <div className="w-full max-w-[96%] sm:max-w-[88%] rounded-3xl rounded-bl-md px-5 py-4 bg-[#151B2B] border border-white/[0.08] space-y-3.5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-xs tracking-wide text-[#FFD600]">
                      Vira
                    </span>
                  </div>
                  <RichMessageText text={msg.content} />
                  <div className="pt-1 flex justify-end">
                    <CopyButton
                      text={msg.content}
                      label="Скопировать"
                      variant="ghost"
                      className="min-h-[40px] px-3.5 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          ))
        )}

        {/* Thinking / Auto-Retry indicator */}
        {thinking && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-md px-5 py-3.5 bg-[#151B2B] border border-white/[0.08] flex flex-col gap-1.5 text-sm text-slate-200">
              <div className="flex items-center gap-3">
                <span className="font-display font-semibold text-[#FFD600]">Vira думает</span>
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF5E7E] animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FFD600] animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#25F4EE] animate-bounce" />
                </span>
              </div>
              {retryStatus && (
                <span className="text-xs text-amber-300/95">{retryStatus}</span>
              )}
            </div>
          </div>
        )}

        {/* Live typewriter bubble */}
        {streamingMsgId && (
          <div className="flex justify-start">
            <div className="w-full max-w-[96%] sm:max-w-[88%] rounded-3xl rounded-bl-md px-5 py-4 bg-[#151B2B] border border-white/[0.1] space-y-3">
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-xs tracking-wide text-[#FFD600]">
                  Vira печатает
                </span>
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="w-1 h-1 rounded-full bg-[#25F4EE] animate-pulse" />
                  <span className="w-1 h-1 rounded-full bg-[#FFD600] animate-pulse [animation-delay:120ms]" />
                </span>
              </div>
              <RichMessageText text={streamingText} />
            </div>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-sm text-rose-200 leading-relaxed">
            {error}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Quick prompts + composer */}
      <div className="pt-2 border-t border-white/[0.08] space-y-2.5 shrink-0">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {CHAT_QUICK_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={isBusy}
              onClick={() => sendPrompt(chip)}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#151B2B] hover:bg-[#1E273D] border border-white/[0.1] text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
            >
              {chip}
            </button>
          ))}
        </div>

        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendPrompt(input);
              }
            }}
            rows={1}
            placeholder="Напишите Vira про хук, нишу или план на неделю…"
            className="flex-1 min-w-0 min-h-[48px] max-h-28 px-4 py-3 rounded-2xl bg-[#151B2B] border border-white/[0.12] text-[15px] text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--accent)] resize-none"
          />

          {isBusy ? (
            <button
              type="button"
              onClick={stopGeneration}
              aria-label="Остановить ответ"
              className="min-h-[48px] px-4 rounded-2xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-semibold text-sm flex items-center gap-2 shrink-0 cursor-pointer active:scale-95 transition-all"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Остановить</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => sendPrompt(input)}
              disabled={!input.trim()}
              aria-label="Отправить сообщение"
              className="w-12 h-12 rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center shrink-0 cursor-pointer hover:brightness-105 active:scale-95 transition-all disabled:opacity-40"
            >
              <Send className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      <ChatHistorySheet
        isOpen={historyOpen}
        chats={chats}
        activeChatId={activeChatId}
        channels={channels}
        onClose={() => setHistoryOpen(false)}
        onSelectChat={handleSwitchChat}
        onNewChat={handleStartNewChat}
        onDeleteChat={onDeleteChat}
      />
    </div>
  );
}
