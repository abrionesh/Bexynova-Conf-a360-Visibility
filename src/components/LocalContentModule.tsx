import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Palette,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { BusinessWorkspace, ContentChannel, ContentPiece } from '../types';

interface LocalContentModuleProps {
  workspace: BusinessWorkspace;
  onAddContent: (piece: ContentPiece) => void;
  onAddCalendarItems: (pieces: ContentPiece[], replaceExisting: boolean) => void;
  onUpdateStatus: (id: string, status: ContentPiece['status']) => void;
  onUpdateContentPiece: (id: string, updates: Partial<ContentPiece>) => void;
}

const CHANNELS: ContentChannel[] = ['Google Business', 'Instagram', 'Facebook', 'Web'];
const FORMATS = ['Imagen', 'Vídeo / Reel', 'Carrusel'] as const;

type VisualTheme = 'cobalt' | 'editorial' | 'emerald';

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function generateVisualCardDataUrl(params: {
  businessName: string;
  city: string;
  channel: string;
  title: string;
  cta: string;
  theme: VisualTheme;
}): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const themes: Record<
    VisualTheme,
    { bg: string; accent: string; cardBg: string; text: string; muted: string; ctaBg: string; ctaText: string }
  > = {
    cobalt: {
      bg: '#0F172A',
      accent: '#2563EB',
      cardBg: '#1E293B',
      text: '#FFFFFF',
      muted: '#CBD5E1',
      ctaBg: '#2563EB',
      ctaText: '#FFFFFF',
    },
    editorial: {
      bg: '#F8FAFC',
      accent: '#1D4ED8',
      cardBg: '#FFFFFF',
      text: '#0F172A',
      muted: '#475569',
      ctaBg: '#0F172A',
      ctaText: '#FFFFFF',
    },
    emerald: {
      bg: '#064E3B',
      accent: '#10B981',
      cardBg: '#065F46',
      text: '#FFFFFF',
      muted: '#D1FAE5',
      ctaBg: '#ECFDF5',
      ctaText: '#064E3B',
    },
  };

  const palette = themes[params.theme];

  // Background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, 1080, 1080);

  // Clean geometric top bar & framing panel
  ctx.fillStyle = palette.accent;
  ctx.fillRect(0, 0, 1080, 18);

  ctx.fillStyle = palette.cardBg;
  ctx.beginPath();
  ctx.roundRect(72, 96, 936, 888, 28);
  ctx.fill();

  // Brand + city header
  ctx.fillStyle = palette.muted;
  ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`${params.businessName.toUpperCase()}  ·  ${params.city.toUpperCase()}`, 128, 190);

  // Channel divider line
  ctx.fillStyle = palette.accent;
  ctx.fillRect(128, 224, 140, 6);

  // Main headline
  ctx.fillStyle = palette.text;
  ctx.font = '700 62px "Plus Jakarta Sans", system-ui, sans-serif';
  const headlineLines = wrapCanvasLines(ctx, params.title, 820, 4);
  headlineLines.forEach((line, idx) => {
    ctx.fillText(line, 128, 340 + idx * 82);
  });

  // Channel note
  ctx.fillStyle = palette.muted;
  ctx.font = '500 32px "DM Sans", system-ui, sans-serif';
  const subLines = wrapCanvasLines(
    ctx,
    `Contenido local preparado para ${params.channel} · Bexynova Confía360 Visibility`,
    820,
    2
  );
  subLines.forEach((line, idx) => {
    ctx.fillText(line, 128, 700 + idx * 46);
  });

  // CTA block
  ctx.fillStyle = palette.ctaBg;
  ctx.beginPath();
  ctx.roundRect(128, 824, 824, 96, 16);
  ctx.fill();

  ctx.fillStyle = palette.ctaText;
  ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
  const ctaLines = wrapCanvasLines(ctx, params.cta || `Reserva en ${params.businessName}`, 760, 1);
  ctx.fillText(ctaLines[0] || params.cta, 164, 883);

  return canvas.toDataURL('image/png');
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 960;
        let width = img.width;
        let height = img.height;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('No se pudo cargar el archivo.'));
    reader.readAsDataURL(file);
  });
}

export const LocalContentModule: React.FC<LocalContentModuleProps> = ({
  workspace,
  onAddContent,
  onAddCalendarItems,
  onUpdateStatus,
  onUpdateContentPiece,
}) => {
  const { profile, content } = workspace;

  const [focusService, setFocusService] = useState('');
  const [channel, setChannel] = useState<ContentChannel>('Google Business');
  const [format, setFormat] = useState<'Imagen' | 'Vídeo / Reel' | 'Carrusel'>('Imagen');
  const [weekNumber, setWeekNumber] = useState<number>(1);
  const [scheduledDate, setScheduledDate] = useState<string>('2026-12-08');
  const [tone, setTone] = useState('Cercano y práctico');
  const [goal, setGoal] = useState('Atraer reservas por WhatsApp esta semana');
  const [visualTheme, setVisualTheme] = useState<VisualTheme>('cobalt');

  const [composerMedia, setComposerMedia] = useState<{
    mediaType: 'none' | 'image' | 'video' | 'ai_graphic';
    mediaDataUrl?: string;
    mediaFileName?: string;
  }>({ mediaType: 'none' });

  const [viewMode, setViewMode] = useState<'week' | 'month'>('week');
  const [selectedWeek, setSelectedWeek] = useState<number | 'all'>('all');
  const [isGenerating, setIsGenerating] = useState(false);
  const [calendarLoadingHorizon, setCalendarLoadingHorizon] = useState<'week' | 'month' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visibleContent = useMemo(() => {
    const sorted = [...content].sort((a, b) => {
      const wa = a.weekNumber ?? 1;
      const wb = b.weekNumber ?? 1;
      if (wa !== wb) return wa - wb;
      return (a.scheduledDate || '').localeCompare(b.scheduledDate || '');
    });

    if (viewMode === 'week' && selectedWeek !== 'all') {
      return sorted.filter((c) => (c.weekNumber ?? 1) === selectedWeek);
    }
    return sorted;
  }, [content, viewMode, selectedWeek]);

  const weekSummaryCounts = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    content.forEach((c) => {
      const w = Math.min(4, Math.max(1, c.weekNumber ?? 1));
      counts[w] = (counts[w] || 0) + 1;
    });
    return counts;
  }, [content]);

  const handleComposerMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    if (file.type.startsWith('video/')) {
      const objectUrl = URL.createObjectURL(file);
      setComposerMedia({
        mediaType: 'video',
        mediaDataUrl: objectUrl,
        mediaFileName: file.name,
      });
      setFormat('Vídeo / Reel');
      setStatusNotice(`Vídeo "${file.name}" cargado en el borrador listo para previsualizar.`);
      return;
    }

    if (file.type.startsWith('image/')) {
      try {
        const compressed = await compressImageFile(file);
        setComposerMedia({
          mediaType: 'image',
          mediaDataUrl: compressed,
          mediaFileName: file.name,
        });
        setStatusNotice(`Imagen "${file.name}" optimizada y adjuntada.`);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar la imagen.');
      }
      return;
    }

    setErrorMsg('Selecciona una imagen (JPG, PNG, WebP) o un vídeo (MP4, MOV, WebM).');
  };

  const handlePieceMediaUpload = async (
    pieceId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    if (file.type.startsWith('video/')) {
      const objectUrl = URL.createObjectURL(file);
      onUpdateContentPiece(pieceId, {
        mediaType: 'video',
        mediaDataUrl: objectUrl,
        mediaFileName: file.name,
        format: 'Vídeo / Reel',
      });
      setStatusNotice(`Vídeo "${file.name}" añadido a la publicación.`);
      return;
    }

    if (file.type.startsWith('image/')) {
      try {
        const compressed = await compressImageFile(file);
        onUpdateContentPiece(pieceId, {
          mediaType: 'image',
          mediaDataUrl: compressed,
          mediaFileName: file.name,
        });
        setStatusNotice(`Foto "${file.name}" añadida a la publicación.`);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Error al leer la imagen.');
      }
      return;
    }

    setErrorMsg('Formato no compatible. Usa imágenes o vídeos estándar.');
  };

  const handleGenerateAiCardForPiece = (piece: ContentPiece, themeOverride?: VisualTheme) => {
    const chosenTheme = themeOverride ?? visualTheme;
    const dataUrl = generateVisualCardDataUrl({
      businessName: profile.name,
      city: profile.city,
      channel: piece.channel,
      title: piece.title,
      cta: piece.callToAction,
      theme: chosenTheme,
    });
    onUpdateContentPiece(piece.id, {
      mediaType: 'ai_graphic',
      mediaDataUrl: dataUrl,
      mediaFileName: `${piece.id}-tarjeta-ia.png`,
    });
    setStatusNotice(`Tarjeta visual PNG generada para "${piece.title}".`);
  };

  const handleGenerateSingle = async (e: React.FormEvent, withAiVisual = false) => {
    e.preventDefault();
    if (!focusService.trim()) {
      setErrorMsg('Escribe qué servicio, producto o pregunta frecuente quieres destacar.');
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);
    setStatusNotice(null);

    try {
      const response = await fetch('/api/content-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: profile.name,
          sector: profile.sector,
          city: profile.city,
          focusService: focusService.trim(),
          channel,
          tone,
          seasonOrGoal: goal,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo crear la publicación.');
      }

      let mediaType = composerMedia.mediaType;
      let mediaDataUrl = composerMedia.mediaDataUrl;
      let mediaFileName = composerMedia.mediaFileName;

      if (withAiVisual || mediaType === 'none') {
        mediaType = 'ai_graphic';
        mediaDataUrl = generateVisualCardDataUrl({
          businessName: profile.name,
          city: profile.city,
          channel,
          title: data.title,
          cta: data.callToAction,
          theme: visualTheme,
        });
        mediaFileName = `tarjeta-${Date.now()}.png`;
      }

      const newPiece: ContentPiece = {
        id: `cnt-${Date.now()}`,
        weekNumber,
        scheduledDate,
        dayLabel: `Semana ${weekNumber} · ${scheduledDate}`,
        channel,
        format,
        title: data.title,
        caption: data.caption,
        callToAction: data.callToAction,
        localKeywords: Array.isArray(data.localKeywords) ? data.localKeywords : [],
        photoIdea: data.photoIdea,
        reelHook: data.reelHook,
        bestTime: data.bestTime,
        mediaType,
        mediaDataUrl,
        mediaFileName,
        status: 'borrador',
      };
      onAddContent(newPiece);
      setFocusService('');
      setComposerMedia({ mediaType: 'none' });
      setStatusNotice('Publicación creada y añadida al calendario para tu revisión.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error generando contenido local.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateCalendar = async (horizon: 'week' | 'month') => {
    setCalendarLoadingHorizon(horizon);
    setErrorMsg(null);
    setStatusNotice(null);

    try {
      const response = await fetch('/api/calendar-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: profile.name,
          sector: profile.sector,
          city: profile.city,
          horizon,
          goal,
          focusServices: focusService.trim() || profile.sector,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo generar el calendario sugerido.');
      }

      const rawItems = Array.isArray(data.items) ? data.items : [];
      const mapped: ContentPiece[] = rawItems.map(
        (
          item: {
            weekNumber?: number;
            dayLabel?: string;
            scheduledDate?: string;
            channel?: string;
            format?: string;
            title?: string;
            caption?: string;
            callToAction?: string;
            localKeywords?: string[];
            photoIdea?: string;
            reelHook?: string;
            bestTime?: string;
          },
          idx: number
        ) => {
          const safeChannel: ContentChannel = CHANNELS.includes(item.channel as ContentChannel)
            ? (item.channel as ContentChannel)
            : 'Instagram';
          const title = item.title || `Publicación local ${idx + 1}`;
          const cta = item.callToAction || `Escríbenos por WhatsApp al ${profile.phone}`;
          const visual = generateVisualCardDataUrl({
            businessName: profile.name,
            city: profile.city,
            channel: safeChannel,
            title,
            cta,
            theme: idx % 3 === 0 ? 'cobalt' : idx % 3 === 1 ? 'editorial' : 'emerald',
          });

          return {
            id: `cal-${Date.now()}-${idx}`,
            weekNumber: Math.min(4, Math.max(1, Number(item.weekNumber) || 1)),
            scheduledDate: item.scheduledDate || '2026-12-09',
            dayLabel: item.dayLabel || `Semana ${item.weekNumber || 1}`,
            channel: safeChannel,
            format: item.format || 'Imagen',
            title,
            caption: item.caption || '',
            callToAction: cta,
            localKeywords: Array.isArray(item.localKeywords) ? item.localKeywords : [],
            photoIdea: item.photoIdea || 'Foto real del negocio o equipo.',
            reelHook: item.reelHook || 'Descubre cómo trabajamos cada día...',
            bestTime: item.bestTime || '11:00 h',
            mediaType: 'ai_graphic',
            mediaDataUrl: visual,
            mediaFileName: `sugerencia-ia-${idx + 1}.png`,
            status: 'borrador',
          };
        }
      );

      onAddCalendarItems(mapped, false);
      setViewMode(horizon);
      setSelectedWeek('all');
      setStatusNotice(
        horizon === 'month'
          ? `Calendario mensual generado: ${mapped.length} publicaciones sugeridas para las 4 semanas con tarjeta visual lista para editar o sustituir por tu foto/vídeo.`
          : `Calendario semanal generado: ${mapped.length} publicaciones sugeridas con tarjeta visual lista para editar o sustituir por tu foto/vídeo.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error generando calendario editorial.');
    } finally {
      setCalendarLoadingHorizon(null);
    }
  };

  const handleCopyCaption = async (piece: ContentPiece) => {
    const text = `${piece.title}\n\n${piece.caption}\n\n${piece.callToAction}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(piece.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-8">
      {/* Header + Calendar IA Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Calendario y contenido local con IA
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Planifica por semanas o mes completo, sube tus propias fotos y vídeos desde el móvil o genera tarjetas visuales con IA listas para Google Business e Instagram.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={calendarLoadingHorizon !== null}
            onClick={() => handleGenerateCalendar('week')}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-blue-900 hover:bg-blue-100 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {calendarLoadingHorizon === 'week' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CalendarDays className="w-4 h-4 text-blue-700" />
            )}
            <span>Sugerir semana con IA (4)</span>
          </button>

          <button
            type="button"
            disabled={calendarLoadingHorizon !== null}
            onClick={() => handleGenerateCalendar('month')}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {calendarLoadingHorizon === 'month' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>Sugerir mes completo con IA (8)</span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 flex items-center justify-between gap-3">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-emerald-800 underline font-semibold shrink-0 cursor-pointer"
          >
            Ocultar
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Composer: Text + Media Upload + AI Visual Card */}
      <form
        onSubmit={(e) => handleGenerateSingle(e, false)}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-slate-900">
            Nueva publicación con foto, vídeo o tarjeta IA
          </h2>
          <span className="text-xs text-slate-500">
            Sube archivos propios o genera diseño PNG sin costes extra
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
          <div className="lg:col-span-2">
            <label htmlFor="cnt-service" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Servicio, duda frecuente o promoción *
            </label>
            <input
              id="cnt-service"
              type="text"
              placeholder="Ej. Mechas naturales sin amoníaco o revisión pre-ITV"
              value={focusService}
              onChange={(e) => setFocusService(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cnt-channel" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Canal
            </label>
            <select
              id="cnt-channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value as ContentChannel)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white text-slate-900"
            >
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cnt-format" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Formato
            </label>
            <select
              id="cnt-format"
              value={format}
              onChange={(e) => setFormat(e.target.value as 'Imagen' | 'Vídeo / Reel' | 'Carrusel')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white text-slate-900"
            >
              {FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cnt-week" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Semana
            </label>
            <select
              id="cnt-week"
              value={weekNumber}
              onChange={(e) => setWeekNumber(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white text-slate-900"
            >
              <option value={1}>Semana 1</option>
              <option value={2}>Semana 2</option>
              <option value={3}>Semana 3</option>
              <option value={4}>Semana 4</option>
            </select>
          </div>

          <div>
            <label htmlFor="cnt-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Fecha prevista
            </label>
            <input
              id="cnt-date"
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white text-slate-900 font-mono-tabular"
            />
          </div>
        </div>

        {/* Tone, Goal, and Media attachment */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pt-2 border-t border-slate-100">
          <div className="lg:col-span-3">
            <label htmlFor="cnt-tone" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tono
            </label>
            <select
              id="cnt-tone"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-xs bg-white text-slate-900"
            >
              <option value="Cercano y práctico">Cercano y práctico</option>
              <option value="Experto que explica fácil">Experto que explica fácil</option>
              <option value="Oferta directa de temporada">Oferta directa de temporada</option>
            </select>
          </div>

          <div className="lg:col-span-5">
            <label htmlFor="cnt-goal" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Objetivo semanal / mensual
            </label>
            <input
              id="cnt-goal"
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800"
            />
          </div>

          <div className="lg:col-span-4">
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">
              Imagen o vídeo propio (opcional)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                <span>Subir foto o vídeo</span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleComposerMediaUpload}
                  className="sr-only"
                />
              </label>

              {composerMedia.mediaType !== 'none' && (
                <button
                  type="button"
                  onClick={() => setComposerMedia({ mediaType: 'none' })}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 min-h-[40px] text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Quitar</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {composerMedia.mediaType !== 'none' && composerMedia.mediaDataUrl && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-center gap-4">
            {composerMedia.mediaType === 'video' ? (
              <video
                src={composerMedia.mediaDataUrl}
                controls
                className="w-36 h-24 rounded-md object-cover bg-slate-900 shrink-0"
              />
            ) : (
              <img
                src={composerMedia.mediaDataUrl}
                alt="Vista previa adjunta"
                className="w-24 h-24 rounded-md object-cover border border-slate-200 shrink-0"
              />
            )}
            <div className="min-w-0 text-xs">
              <p className="font-semibold text-slate-900 truncate">
                {composerMedia.mediaFileName || 'Archivo adjunto'}
              </p>
              <p className="text-slate-500 mt-0.5">
                {composerMedia.mediaType === 'video'
                  ? 'Vídeo listo para previsualización en la publicación.'
                  : 'Imagen optimizada lista para publicar.'}
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Palette className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Estilo tarjeta visual IA:</span>
            <select
              value={visualTheme}
              onChange={(e) => setVisualTheme(e.target.value as VisualTheme)}
              aria-label="Estilo tarjeta visual IA"
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
            >
              <option value="cobalt">Azul corporativo</option>
              <option value="editorial">Claro editorial</option>
              <option value="emerald">Verde cercano</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 min-h-[44px] text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors shrink-0 cursor-pointer whitespace-nowrap"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creando publicación...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generar texto + tarjeta IA</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Calendar Controls: Weekly vs Monthly + Week Tabs */}
      <section className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setViewMode('week');
                if (selectedWeek === 'all') setSelectedWeek(1);
              }}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                viewMode === 'week'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Vista semanal
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('month');
                setSelectedWeek('all');
              }}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                viewMode === 'month'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Vista mensual ({content.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedWeek('all')}
              className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                selectedWeek === 'all'
                  ? 'bg-blue-50 text-blue-800 border border-blue-200 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Todas ({content.length})
            </button>
            {[1, 2, 3, 4].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => {
                  setViewMode('week');
                  setSelectedWeek(w);
                }}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium font-mono-tabular cursor-pointer whitespace-nowrap ${
                  selectedWeek === w && viewMode === 'week'
                    ? 'bg-blue-50 text-blue-800 border border-blue-200 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Sem. {w} ({weekSummaryCounts[w] || 0})
              </button>
            ))}
          </div>
        </div>

        {/* Monthly Grid Overview when in month mode */}
        {viewMode === 'month' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((w) => {
              const items = content.filter((c) => (c.weekNumber ?? 1) === w);
              return (
                <div key={w} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-slate-900">Semana {w}</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('week');
                        setSelectedWeek(w);
                      }}
                      className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      Ver detalle
                    </button>
                  </div>
                  {items.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">Sin publicaciones asignadas todavía.</p>
                  ) : (
                    <ul className="space-y-2">
                      {items.map((it) => (
                        <li key={it.id} className="rounded-lg bg-slate-50 border border-slate-100 p-2.5 text-xs">
                          <p className="text-[11px] font-mono-tabular text-slate-500">
                            {it.scheduledDate} · {it.channel}
                          </p>
                          <p className="font-semibold text-slate-900 line-clamp-2 mt-0.5">{it.title}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Content Cards with Media Preview, Upload & AI Visual Studio */}
        {visibleContent.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900">
              No hay publicaciones programadas en esta semana todavía.
            </p>
            <p className="text-xs text-slate-600">
              Pulsa «Sugerir semana con IA» o crea una pieza nueva arriba para empezar.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {visibleContent.map((piece) => (
              <article
                key={piece.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      <strong className="text-slate-900">{piece.channel}</strong> · Sem.{' '}
                      {piece.weekNumber ?? 1} ·{' '}
                      <span className="font-mono-tabular">{piece.scheduledDate}</span> ·{' '}
                      {piece.format || 'Imagen'} · {piece.bestTime}
                    </span>
                    <span
                      className={`font-semibold ${
                        piece.status === 'publicado'
                          ? 'text-emerald-700'
                          : piece.status === 'aprobado'
                          ? 'text-blue-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {piece.status === 'publicado'
                        ? 'Publicado'
                        : piece.status === 'aprobado'
                        ? 'Aprobado'
                        : 'Pendiente'}
                    </span>
                  </div>

                  {/* Media Slot: Uploaded photo, uploaded video, or generated AI graphic */}
                  {piece.mediaDataUrl ? (
                    <div className="rounded-lg border border-slate-200 overflow-hidden bg-slate-950">
                      {piece.mediaType === 'video' ? (
                        <video
                          src={piece.mediaDataUrl}
                          controls
                          className="w-full max-h-64 object-contain bg-black"
                        />
                      ) : (
                        <img
                          src={piece.mediaDataUrl}
                          alt={piece.title}
                          className="w-full max-h-64 object-cover bg-slate-100"
                        />
                      )}
                      <div className="bg-slate-50 border-t border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <span className="truncate font-medium">
                          {piece.mediaType === 'video'
                            ? `Vídeo propio: ${piece.mediaFileName || 'clip.mp4'}`
                            : piece.mediaType === 'ai_graphic'
                            ? 'Tarjeta visual creada con IA (PNG)'
                            : `Foto propia: ${piece.mediaFileName || 'imagen.jpg'}`}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          {piece.mediaType !== 'video' && (
                            <a
                              href={piece.mediaDataUrl}
                              download={piece.mediaFileName || `${piece.id}.png`}
                              className="inline-flex items-center gap-1 text-blue-700 font-semibold hover:underline"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Descargar</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateContentPiece(piece.id, {
                                mediaType: 'none',
                                mediaDataUrl: undefined,
                                mediaFileName: undefined,
                              })
                            }
                            className="text-slate-500 hover:text-red-700 cursor-pointer"
                          >
                            Quitar
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-xs text-slate-600">
                        {piece.format === 'Vídeo / Reel' ? (
                          <Film className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span>Sube tu foto/vídeo o genera una tarjeta visual con IA</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 min-h-[36px] text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Subir foto/vídeo</span>
                          <input
                            type="file"
                            accept="image/*,video/*"
                            onChange={(e) => handlePieceMediaUpload(piece.id, e)}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleGenerateAiCardForPiece(piece)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Tarjeta IA</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <h3 className="font-display text-base font-bold text-slate-900">{piece.title}</h3>
                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                      {piece.caption}
                    </p>
                    <p className="text-xs font-semibold text-blue-800">
                      Llamada a la acción: {piece.callToAction}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                    <div className="flex items-start gap-2">
                      <Camera className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <span>
                        <strong>Foto o toma sugerida:</strong> {piece.photoIdea}
                      </span>
                    </div>
                    <div className="flex items-start gap-2">
                      <Video className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <span>
                        <strong>Gancho para Reel:</strong> “{piece.reelHook}”
                      </span>
                    </div>
                    {piece.localKeywords.length > 0 && (
                      <p className="text-xs text-slate-500 pt-1">
                        Búsquedas locales: {piece.localKeywords.join(' · ')}
                      </p>
                    )}
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyCaption(piece)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 min-h-[38px] text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedId === piece.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === piece.id ? 'Copiado' : 'Copiar texto'}</span>
                    </button>

                    {piece.mediaDataUrl && (
                      <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 min-h-[38px] text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Cambiar archivo</span>
                        <input
                          type="file"
                          accept="image/*,video/*"
                          onChange={(e) => handlePieceMediaUpload(piece.id, e)}
                          className="sr-only"
                        />
                      </label>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {piece.status === 'borrador' && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(piece.id, 'aprobado')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Aprobar</span>
                      </button>
                    )}
                    {piece.status === 'aprobado' && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(piece.id, 'publicado')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Marcar publicado</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
