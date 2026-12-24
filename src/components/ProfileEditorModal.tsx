import { useState, useRef, ChangeEvent } from 'react';
import { Trash2, Upload, X } from 'lucide-react';
import { Channel, DurationOption } from '../types';
import {
  BRAND_COLOR_SWATCHES,
  DURATION_OPTIONS,
  EMOJI_PALETTE,
  LANGUAGE_OPTIONS,
} from '../constants';
import {
  compressAvatarFile,
  formatHandle,
  parseCustomDomains,
} from '../utils/storage';
import { ChannelAvatar } from './ChannelAvatar';
import { SourceSelector } from './SourceSelector';

interface ProfileEditorModalProps {
  channel: Channel;
  canDelete: boolean;
  onClose: () => void;
  onSave: (updated: Channel) => void;
  onDelete: (id: string) => void;
}

export function ProfileEditorModal({
  channel,
  canDelete,
  onClose,
  onSave,
  onDelete,
}: ProfileEditorModalProps) {
  const [name, setName] = useState(channel.name);
  const [handle, setHandle] = useState(channel.handle);
  const [bio, setBio] = useState(channel.bio);
  const [niche, setNiche] = useState(channel.niche);
  const [language, setLanguage] = useState(channel.language);
  const [sources, setSources] = useState<string[]>(channel.sources);
  const [customSourceInput, setCustomSourceInput] = useState('');
  const [brandColor, setBrandColor] = useState(channel.brandColor);
  const [defaultDuration, setDefaultDuration] = useState<DurationOption>(channel.defaultDuration);
  const [visualStyle, setVisualStyle] = useState(channel.visualStyle);
  const [avatarEmoji, setAvatarEmoji] = useState(channel.avatarEmoji);
  const [avatarImage, setAvatarImage] = useState<string | undefined>(channel.avatarImage);
  const [uploadError, setUploadError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarImage(compressed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Не удалось загрузить фото.');
    }
    e.target.value = '';
  };

  const handleSubmit = () => {
    const pendingDomains = parseCustomDomains(customSourceInput);
    const mergedSources = Array.from(new Set([...sources, ...pendingDomains]));
    onSave({
      ...channel,
      name: name.trim() || 'Новый канал',
      handle: formatHandle(handle),
      bio: bio.trim(),
      niche: niche.trim() || channel.niche,
      language,
      sources: mergedSources.length > 0 ? mergedSources : ['tiktok.com'],
      brandColor: /^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor.toUpperCase() : '#FFD600',
      defaultDuration,
      visualStyle: visualStyle.trim(),
      avatarEmoji: avatarEmoji || '🎬',
      avatarImage,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm animate-fade-in p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Редактировать профиль канала"
    >
      <div
        className="w-full sm:max-w-xl bg-[#151B2B] border border-white/[0.1] rounded-t-3xl sm:rounded-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <h2 className="font-display font-bold text-lg text-white">Редактировать профиль</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-6 flex-1">
          {/* Avatar block */}
          <div className="space-y-3">
            <div className="flex items-center gap-4">
              <ChannelAvatar
                channel={{ name, avatarEmoji, avatarImage, brandColor }}
                size="xl"
              />
              <div className="space-y-2 flex-1 min-w-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Загрузить фото</span>
                  </button>
                  {avatarImage && (
                    <button
                      type="button"
                      onClick={() => setAvatarImage(undefined)}
                      className="min-h-[44px] px-3 rounded-xl text-sm text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                    >
                      Убрать фото
                    </button>
                  )}
                </div>
                {uploadError && <p className="text-xs text-rose-400">{uploadError}</p>}
                <p className="text-xs text-slate-400">
                  Фото сжимается и хранится локально в браузере. Или выберите эмодзи:
                </p>
              </div>
            </div>

            <div className="grid grid-cols-8 gap-1.5">
              {EMOJI_PALETTE.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setAvatarEmoji(emoji);
                    setAvatarImage(undefined);
                  }}
                  className={`h-10 rounded-lg text-xl flex items-center justify-center cursor-pointer transition-colors border ${
                    !avatarImage && avatarEmoji === emoji
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                      : 'bg-[#0B0F19] border-white/[0.06] hover:bg-white/[0.08]'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          {/* Main fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-400">Название канала</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-400">@никнейм</span>
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-sm font-mono text-white focus:outline-none focus:border-[var(--accent)]"
              />
            </label>
          </div>

          <label className="space-y-1.5 block">
            <span className="text-xs font-medium text-slate-400">Ниша канала</span>
            <input
              type="text"
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[var(--accent)]"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-medium text-slate-400">Описание профиля (био)</span>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={2}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[var(--accent)] resize-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-400">Язык контента</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[var(--accent)]"
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-400 block">
                Фирменный цвет обложек и акцентов
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {BRAND_COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setBrandColor(hex)}
                    className={`w-8 h-8 rounded-full cursor-pointer transition-transform border-2 ${
                      brandColor.toUpperCase() === hex
                        ? 'scale-110 border-white'
                        : 'border-transparent hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Цвет ${hex}`}
                  />
                ))}
                <label
                  className="w-8 h-8 rounded-full border border-white/20 overflow-hidden cursor-pointer flex items-center justify-center bg-[#0B0F19]"
                  title="Свой цвет"
                >
                  <input
                    type="color"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value.toUpperCase())}
                    className="w-10 h-10 -m-2 cursor-pointer border-0 bg-transparent"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-400 block">
              Длительность по умолчанию
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {DURATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDefaultDuration(opt.value)}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    defaultDuration === opt.value
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-white'
                      : 'bg-[#0B0F19] border-white/[0.08] text-slate-300 hover:border-white/20'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <SourceSelector
            sources={sources}
            onChange={setSources}
            customInput={customSourceInput}
            onCustomInputChange={setCustomSourceInput}
          />

          <label className="space-y-1.5 block">
            <span className="text-xs font-medium text-slate-400">
              Визуальный стиль промптов (на английском для Flow / Whisk)
            </span>
            <textarea
              value={visualStyle}
              onChange={(e) => setVisualStyle(e.target.value)}
              rows={3}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-xs font-mono leading-relaxed text-slate-200 focus:outline-none focus:border-[var(--accent)] resize-none"
            />
          </label>

          {canDelete && (
            <div className="pt-2 border-t border-white/[0.08]">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Удалить этот канал</span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30">
                  <span className="text-xs text-rose-200">
                    Удалить {channel.handle} безвозвратно?
                  </span>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[38px] px-3 rounded-lg text-xs font-medium text-slate-300 bg-white/[0.06] cursor-pointer"
                    >
                      Отмена
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(channel.id);
                        onClose();
                      }}
                      className="min-h-[38px] px-3 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 cursor-pointer"
                    >
                      Удалить
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-white/[0.08] bg-[#111625] flex gap-2 pb-safe shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-sm font-semibold text-slate-200 cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="flex-1 min-h-[48px] px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-display font-bold text-sm hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
          >
            Сохранить изменения
          </button>
        </div>
      </div>
    </div>
  );
}
