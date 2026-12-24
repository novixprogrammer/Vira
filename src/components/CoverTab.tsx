import { useEffect, useRef, useState, ChangeEvent, DragEvent } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import { Channel, CoverState, SeriesResult } from '../types';
import { compressImageFile, getContrastTextColor } from '../utils/storage';
import { CopyButton } from './CopyButton';

interface CoverTabProps {
  channel: Channel;
  series: SeriesResult | null;
  coverState: CoverState;
  onUpdateCover: (patch: Partial<CoverState>) => void;
}

const CANVAS_W = 1080;
const CANVAS_H = 1920;

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = `${current} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function renderCoverCanvas(
  canvas: HTMLCanvasElement,
  channel: Channel,
  coverState: CoverState,
  headlineText: string,
  loadedImage: HTMLImageElement | null,
  includeSafeZone: boolean
) {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const accent = /^#[0-9a-fA-F]{6}$/.test(channel.brandColor) ? channel.brandColor : '#FFD600';
  const accentFg = getContrastTextColor(accent);

  // Background
  ctx.fillStyle = '#0B0F19';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  if (loadedImage) {
    // Cover fit
    const imgRatio = loadedImage.width / loadedImage.height;
    const canvasRatio = CANVAS_W / CANVAS_H;
    let drawW = CANVAS_W;
    let drawH = CANVAS_H;
    let drawX = 0;
    let drawY = 0;
    if (imgRatio > canvasRatio) {
      drawH = CANVAS_H;
      drawW = CANVAS_H * imgRatio;
      drawX = (CANVAS_W - drawW) / 2;
    } else {
      drawW = CANVAS_W;
      drawH = CANVAS_W / imgRatio;
      drawY = (CANVAS_H - drawH) / 2;
    }
    ctx.drawImage(loadedImage, drawX, drawY, drawW, drawH);

    // Subtle dark scrim to guarantee legibility
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, 'rgba(11, 15, 25, 0.35)');
    grad.addColorStop(0.45, 'rgba(11, 15, 25, 0.12)');
    grad.addColorStop(0.75, 'rgba(11, 15, 25, 0.48)');
    grad.addColorStop(1, 'rgba(11, 15, 25, 0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  } else {
    // Stylized dark studio placeholder when no frame uploaded yet
    const bgGrad = ctx.createRadialGradient(
      CANVAS_W * 0.5,
      CANVAS_H * 0.38,
      100,
      CANVAS_W * 0.5,
      CANVAS_H * 0.5,
      CANVAS_H * 0.75
    );
    bgGrad.addColorStop(0, '#1D2740');
    bgGrad.addColorStop(1, '#090D16');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 36px Manrope, Inter, sans-serif';
    ctx.fillText('Загрузите стоп-кадр 9:16', CANVAS_W / 2, CANVAS_H * 0.42);
    ctx.font = '500 28px Inter, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.fillText('1080 × 1920 PNG', CANVAS_W / 2, CANVAS_H * 0.455);
  }

  // Brand outer frame
  if (coverState.showFrame) {
    const borderW = 24;
    ctx.strokeStyle = accent;
    ctx.lineWidth = borderW;
    ctx.strokeRect(borderW / 2, borderW / 2, CANVAS_W - borderW, CANVAS_H - borderW);

    // Subtle crisp inner corner accents
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(borderW + 10, borderW + 10, CANVAS_W - (borderW + 10) * 2, CANVAS_H - (borderW + 10) * 2);
  }

  // Channel handle pill top-center
  if (coverState.showHandle && channel.handle) {
    ctx.font = '700 34px "JetBrains Mono", monospace';
    const handleText = channel.handle;
    const textW = ctx.measureText(handleText).width;
    const pillW = textW + 64;
    const pillH = 70;
    const pillX = (CANVAS_W - pillW) / 2;
    const pillY = 128;

    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 35);
    ctx.fillStyle = 'rgba(11, 15, 25, 0.78)';
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(handleText, CANVAS_W / 2, pillY + pillH / 2 + 2);
  }

  // Main headline block
  const finalTitle = (headlineText || '').trim();
  if (finalTitle) {
    const fontSize = Math.max(44, Math.min(136, coverState.fontSize));
    ctx.font = `800 ${fontSize}px Manrope, Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const maxTextWidth = CANVAS_W - 220;
    const lines = wrapLines(ctx, finalTitle, maxTextWidth);
    const lineHeight = fontSize * 1.18;
    const totalTextH = lines.length * lineHeight;
    const centerY = (coverState.positionY / 100) * CANVAS_H;

    if (coverState.showPlaque) {
      const padX = 56;
      const padY = 38;
      let maxLineW = 0;
      for (const line of lines) {
        const w = ctx.measureText(line).width;
        if (w > maxLineW) maxLineW = w;
      }
      const boxW = Math.min(CANVAS_W - 120, maxLineW + padX * 2);
      const boxH = totalTextH + padY * 2;
      const boxX = (CANVAS_W - boxW) / 2;
      const boxY = centerY - boxH / 2;

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 18;
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 38);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = accentFg;
      lines.forEach((line, i) => {
        const y = centerY - totalTextH / 2 + lineHeight * (i + 0.5);
        ctx.fillText(line, CANVAS_W / 2, y);
      });
    } else {
      ctx.save();
      ctx.lineWidth = Math.max(12, fontSize * 0.16);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#0B0F19';
      ctx.fillStyle = '#FFFFFF';
      lines.forEach((line, i) => {
        const y = centerY - totalTextH / 2 + lineHeight * (i + 0.5);
        ctx.strokeText(line, CANVAS_W / 2, y);
        ctx.fillText(line, CANVAS_W / 2, y);
      });
      ctx.restore();
    }
  }

  // TikTok safe-zone guide (preview only, never exported)
  if (includeSafeZone) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.setLineDash([14, 10]);
    ctx.lineWidth = 3;
    // Top UI area
    ctx.strokeRect(48, 220, CANVAS_W - 210, CANVAS_H - 590);
    // Right icon rail hint
    ctx.fillStyle = 'rgba(254, 44, 85, 0.16)';
    ctx.fillRect(CANVAS_W - 150, 760, 150, 790);
    // Bottom caption area
    ctx.fillRect(0, CANVAS_H - 360, CANVAS_W, 360);
    ctx.restore();
  }
}

export function CoverTab({ channel, series, coverState, onUpdateCover }: CoverTabProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const generatedTitles = series?.coverTitles ?? [];
  const activeHeadline = coverState.customTitle.trim()
    ? coverState.customTitle
    : generatedTitles[coverState.selectedTitleIndex] || generatedTitles[0] || '';

  // Load image element whenever dataUrl changes
  useEffect(() => {
    if (!coverState.imageDataUrl) {
      setLoadedImg(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) setLoadedImg(img);
    };
    img.onerror = () => {
      if (!cancelled) setLoadedImg(null);
    };
    img.src = coverState.imageDataUrl;
    return () => {
      cancelled = true;
    };
  }, [coverState.imageDataUrl]);

  // Re-render preview canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    renderCoverCanvas(canvas, channel, coverState, activeHeadline, loadedImg, coverState.showSafeZone);
  }, [channel, coverState, activeHeadline, loadedImg]);

  // Re-render once Manrope webfont finishes loading so exported/preview typography matches
  useEffect(() => {
    let active = true;
    if ('fonts' in document) {
      document.fonts.ready.then(() => {
        if (!active || !previewCanvasRef.current) return;
        renderCoverCanvas(
          previewCanvasRef.current,
          channel,
          coverState,
          activeHeadline,
          loadedImg,
          coverState.showSafeZone
        );
      });
    }
    return () => {
      active = false;
    };
  }, [channel, coverState, activeHeadline, loadedImg]);

  const processFile = async (file: File) => {
    setUploadError('');
    try {
      const dataUrl = await compressImageFile(file, 1440, 0.88);
      onUpdateCover({ imageDataUrl: dataUrl });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Не удалось загрузить стоп-кадр.');
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await processFile(file);
    e.target.value = '';
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      await processFile(file);
    }
  };

  const handleDownloadPng = () => {
    const exportCanvas = document.createElement('canvas');
    // Always exclude safe-zone guide from downloaded file
    renderCoverCanvas(exportCanvas, channel, coverState, activeHeadline, loadedImg, false);
    const slug = channel.handle.replace(/^@/, '').replace(/[^a-zA-Z0-9._-]/g, '') || 'vira';
    const fileName = `${slug}-cover-1080x1920.png`;

    exportCanvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      'image/png',
      1
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(300px,380px)_1fr] gap-6 items-start">
        {/* Live 9:16 preview */}
        <section
          className="space-y-3"
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          <div
            className={`relative mx-auto w-full max-w-[340px] lg:max-w-none aspect-[9/16] rounded-3xl overflow-hidden bg-[#151B2B] border transition-colors shadow-2xl ${
              dragOver ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40' : 'border-white/[0.1]'
            }`}
          >
            <canvas
              ref={previewCanvasRef}
              className="w-full h-full block"
              aria-label="Предпросмотр обложки 1080 на 1920"
            />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="flex gap-2 max-w-[340px] lg:max-w-none mx-auto">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 min-h-[48px] px-4 rounded-2xl bg-[#151B2B] hover:bg-[#1E273D] border border-white/[0.12] text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4 text-[var(--accent)]" />
              <span>{coverState.imageDataUrl ? 'Заменить стоп-кадр' : 'Загрузить стоп-кадр с телефона'}</span>
            </button>
            {coverState.imageDataUrl && (
              <button
                type="button"
                onClick={() => onUpdateCover({ imageDataUrl: undefined })}
                className="min-h-[48px] min-w-[48px] rounded-2xl bg-[#151B2B] hover:bg-[#1E273D] border border-white/[0.12] text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                title="Сбросить фото"
                aria-label="Сбросить фото"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
          {uploadError && (
            <p className="text-xs text-rose-400 text-center">{uploadError}</p>
          )}
        </section>

        {/* Controls panel */}
        <section className="p-5 rounded-3xl bg-[#151B2B] border border-white/[0.08] space-y-6">
          <div className="space-y-1">
            <h1 className="font-display font-bold text-xl sm:text-2xl text-white tracking-tight">
              Студия обложек
            </h1>
            <p className="text-sm text-slate-400">
              Фирменный цвет <span className="font-mono text-slate-200">{channel.brandColor}</span> ·
              экспорт PNG 1080×1920
            </p>
          </div>

          {/* Generated titles */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400">
                Заголовки текущей серии
              </span>
              {activeHeadline && <CopyButton text={activeHeadline} label="Скопировать" />}
            </div>

            {generatedTitles.length > 0 ? (
              <div className="space-y-2">
                {generatedTitles.map((title, idx) => {
                  const isSelected =
                    !coverState.customTitle.trim() && coverState.selectedTitleIndex === idx;
                  return (
                    <div
                      key={`${title}-${idx}`}
                      className={`p-2.5 rounded-2xl border flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                          : 'bg-[#0B0F19] border-white/[0.08]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCover({ selectedTitleIndex: idx, customTitle: '' })
                        }
                        className="flex-1 min-w-0 text-left px-1.5 py-1 cursor-pointer"
                      >
                        <div className="font-display font-bold text-sm text-white break-words">
                          {title}
                        </div>
                      </button>
                      <CopyButton text={title} label="Копир." />
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500 bg-[#0B0F19] border border-white/[0.06] rounded-xl p-3">
                Сгенерируйте серию во вкладке «Конвейер» — сюда автоматически подставятся 3 свежих
                заголовка. Пока можно ввести свой текст ниже.
              </p>
            )}

            <label className="block space-y-1.5 pt-1">
              <span className="text-xs font-medium text-slate-400">
                Или введите свой заголовок
              </span>
              <textarea
                value={coverState.customTitle}
                onChange={(e) => onUpdateCover({ customTitle: e.target.value })}
                rows={2}
                placeholder="Например: Чайник не выдержал"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--accent)] resize-none"
              />
            </label>
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-white/[0.08]">
            <label className="block space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">Позиция текста (вверх/вниз)</span>
                <span className="font-mono text-[var(--accent)] tabular-nums">
                  {coverState.positionY}%
                </span>
              </div>
              <input
                type="range"
                min={18}
                max={84}
                value={coverState.positionY}
                onChange={(e) => onUpdateCover({ positionY: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </label>

            <label className="block space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">Размер текста</span>
                <span className="font-mono text-[var(--accent)] tabular-nums">
                  {coverState.fontSize}px
                </span>
              </div>
              <input
                type="range"
                min={48}
                max={128}
                value={coverState.fontSize}
                onChange={(e) => onUpdateCover({ fontSize: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </label>
          </div>

          {/* Style toggles */}
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                { key: 'showFrame', label: 'Рамка канала' },
                { key: 'showPlaque', label: 'Плашка текста' },
                { key: 'showHandle', label: '@ник сверху' },
                { key: 'showSafeZone', label: 'Сетка Safe Zone' },
              ] as const
            ).map((item) => {
              const active = coverState[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onUpdateCover({ [item.key]: !active })}
                  className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-white'
                      : 'bg-[#0B0F19] border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  <span className={active ? 'text-[var(--accent)]' : 'text-slate-600'}>
                    {active ? 'ВКЛ' : 'ВЫКЛ'}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="w-full min-h-[54px] px-6 rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-display font-bold text-[15px] flex items-center justify-center gap-2.5 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Download className="w-5 h-5 stroke-[2.5]" />
            <span>Скачать обложку (PNG 1080×1920)</span>
          </button>
        </section>
      </div>
    </div>
  );
}
