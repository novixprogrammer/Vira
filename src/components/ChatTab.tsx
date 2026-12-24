import { useEffect, useRef, useState } from 'react';
import { MessageSquareText, Send, Square, Trash2 } from 'lucide-react';
import { Channel, ChatMessage } from '../types';
import { CHAT_QUICK_PROMPTS } from '../constants';
import { sendChatMessageDirect } from '../services/ai';
import { CopyButton } from './CopyButton';
import { RichMessageText } from './RichMessageText';

interface ChatTabProps {
  channel: Channel | null;
  messages: ChatMessage[];
  onMessagesChange: (messages: ChatMessage[]) => void;
}

export function ChatTab({ channel, messages, onMessagesChange }: ChatTabProps) {
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState('');

  // Typewriter streaming reveal state
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState('');
  const streamTimerRef = useRef<number | null>(null);
  const abortRequestRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, thinking, streamingText]);

  useEffect(() => {
    return () => {
      if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
    };
  }, []);

  const stopGeneration = () => {
    abortRequestRef.current = true;
    setThinking(false);

    if (streamTimerRef.current) {
      window.clearInterval(streamTimerRef.current);
      streamTimerRef.current = null;
    }

    if (streamingMsgId) {
      const partial = streamingText.trim();
      if (partial) {
        const finalized: ChatMessage = {
          id: streamingMsgId,
          role: 'assistant',
          content: partial,
          timestamp: Date.now(),
        };
        onMessagesChange([...messagesRef.current, finalized]);
      }
      setStreamingMsgId(null);
      setStreamingText('');
    }
  };

  const startTypewriter = (fullText: string, baseHistory: ChatMessage[]) => {
    const id = `a-${Date.now()}`;
    const totalLen = fullText.length;
    // Adapt chunk size so short replies feel smooth and long ones finish in ~2.5-4s
    const chunkSize = Math.max(3, Math.ceil(totalLen / 110));
    let cursor = 0;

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
        onMessagesChange([...baseHistory, assistantMsg]);
      }
    }, 24);
  };

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || thinking || streamingMsgId) return;

    abortRequestRef.current = false;
    setError('');
    setInput('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    onMessagesChange(nextHistory);
    setThinking(true);

    try {
      const reply = await sendChatMessageDirect({
        channelName: channel?.name,
        handle: channel?.handle,
        niche: channel?.niche,
        language: channel?.language || 'Русский',
        sources: channel?.sources,
        history: nextHistory,
      });

      if (abortRequestRef.current) return;
      setThinking(false);
      startTypewriter(reply, nextHistory);
    } catch (err) {
      if (abortRequestRef.current) return;
      setThinking(false);
      setError(err instanceof Error ? err.message : 'Vira не смогла ответить. Попробуйте ещё раз.');
    }
  };

  const handleClear = () => {
    stopGeneration();
    onMessagesChange([]);
    setError('');
  };

  const isBusy = thinking || Boolean(streamingMsgId);

  return (
    <div className="flex flex-col min-h-[calc(100vh-148px)] max-h-[calc(100vh-148px)] animate-fade-in">
      {/* Header strip */}
      <div className="pb-3 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-display font-bold text-lg sm:text-xl text-white tracking-tight">
              Vira AI
            </h1>
            <span className="text-[11px] font-medium text-[#FFD600]">Продюсер</span>
          </div>
          <div className="text-xs text-slate-400 truncate">
            {channel
              ? `Контекст: ${channel.name} (${channel.handle})`
              : 'Помощник по выбору ниши, хуков и стратегии'}
          </div>
        </div>
        {(messages.length > 0 || isBusy) && (
          <button
            type="button"
            onClick={handleClear}
            className="min-h-[40px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-300 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            title="Очистить историю чата"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Очистить</span>
          </button>
        )}
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto py-4 space-y-5 pr-1">
        {messages.length === 0 && !isBusy ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 space-y-3">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-[#0B0F19] shadow-lg" style={{ background: 'linear-gradient(135deg, #FF2E7E 0%, #FF7A2F 55%, #FFD600 100%)' }}>
              <MessageSquareText className="w-7 h-7 stroke-[2.2]" />
            </div>
            <h2 className="font-display font-bold text-lg text-white">
              Привет! Я — Vira
            </h2>
            <p className="text-[15px] text-slate-400 max-w-md leading-relaxed">
              Помогу придумать вирусную нишу с нуля, докрутить хук первых 2 секунд, адаптировать
              тренд или собрать контент-план на неделю.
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

        {/* Thinking indicator */}
        {thinking && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-md px-5 py-3.5 bg-[#151B2B] border border-white/[0.08] flex items-center gap-3 text-sm text-slate-200">
              <span className="font-display font-semibold text-[#FFD600]">Vira думает</span>
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF5E7E] animate-bounce [animation-delay:-0.3s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#FFD600] animate-bounce [animation-delay:-0.15s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#25F4EE] animate-bounce" />
              </span>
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
    </div>
  );
}
