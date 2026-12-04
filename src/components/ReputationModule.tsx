import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Send,
  Sparkles,
  Star,
} from 'lucide-react';
import { BusinessWorkspace, NavSection, ReviewItem } from '../types';

interface ReputationModuleProps {
  workspace: BusinessWorkspace;
  onSaveReply: (reviewId: string, replyText: string, recoveryTip?: string) => void;
  onLogReviewRequest: () => void;
  onNavigate?: (section: NavSection) => void;
}

export const ReputationModule: React.FC<ReputationModuleProps> = ({
  workspace,
  onSaveReply,
  onLogReviewRequest,
  onNavigate,
}) => {
  const { profile, reviews, metrics, diagnosis, automationSettings } = workspace;
  const googleReviewsUrl =
    diagnosis.discovery?.googleMapsData?.reviewsUrl ||
    `https://www.google.com/search?q=${encodeURIComponent(`${profile.name} ${profile.city} reseñas google`)}`;
  const googleMapsUrl =
    diagnosis.discovery?.googleMapsData?.mapsUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${profile.name} ${profile.city}`)}`;

  const activeAuto = automationSettings ?? {
    mode: 'semi' as const,
    tone: 'Cercano y agradecido',
    includeWhatsappOnNegative: true,
    signature: `Equipo de ${profile.name}`,
  };

  const [customerFirstName, setCustomerFirstName] = useState('');
  const [requestChannel, setRequestChannel] = useState<'WhatsApp' | 'SMS' | 'Email'>('WhatsApp');
  const [requestCopied, setRequestCopied] = useState(false);

  const [replyTone, setReplyTone] = useState(activeAuto.tone);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [tips, setTips] = useState<Record<string, string>>({});
  const [decisions, setDecisions] = useState<Record<string, 'auto_ready' | 'needs_approval'>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [isRunningTriage, setIsRunningTriage] = useState(false);
  const [triageMessage, setTriageMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'alert' | 'replied'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'Google' | 'Instagram'>('all');

  const reviewLink = googleReviewsUrl;
  const greeting = customerFirstName.trim() ? `Hola ${customerFirstName.trim()},` : 'Hola,';

  const requestTemplate =
    requestChannel === 'WhatsApp'
      ? `${greeting} gracias por visitarnos hoy en ${profile.name}. Si te gustó la atención, ¿nos ayudas con una reseña de 20 segundos en Google? Nos sirve muchísimo para seguir creciendo en ${profile.city.split(',')[0]}: ${reviewLink}`
      : requestChannel === 'SMS'
      ? `${greeting} gracias por confiar en ${profile.name}. Tu opinión nos ayuda mucho: deja tu reseña aquí ${reviewLink}`
      : `Asunto: ¿Qué tal tu experiencia en ${profile.name}?\n\n${greeting}\n\nQueremos darte las gracias por elegirnos. Si tienes medio minuto, nos encantaría conocer tu valoración en Google:\n${reviewLink}\n\nUn abrazo,\nEl equipo de ${profile.name}`;

  const handleCopyRequest = async () => {
    try {
      await navigator.clipboard.writeText(requestTemplate);
      setRequestCopied(true);
      onLogReviewRequest();
      setTimeout(() => setRequestCopied(false), 2500);
    } catch {
      onLogReviewRequest();
    }
  };

  const handleGenerateReply = async (review: ReviewItem) => {
    setLoadingId(review.id);
    setErrorMsg(null);
    try {
      const response = await fetch('/api/review-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: profile.name,
          sector: profile.sector,
          city: profile.city,
          reviewerName: review.reviewerName,
          rating: review.rating,
          comment: review.comment,
          tone: replyTone,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo redactar la respuesta.');
      }
      setDrafts((prev) => ({ ...prev, [review.id]: data.reply || '' }));
      if (data.recoveryTip) {
        setTips((prev) => ({ ...prev, [review.id]: data.recoveryTip }));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al redactar con IA.');
    } finally {
      setLoadingId(null);
    }
  };

  const handleRunBatchTriage = async () => {
    const pendingItems = reviews.filter((r) => r.status !== 'replied');
    if (pendingItems.length === 0) {
      setTriageMessage('No hay reseñas ni comentarios pendientes por responder.');
      return;
    }
    setIsRunningTriage(true);
    setErrorMsg(null);
    setTriageMessage(null);
    try {
      const res = await fetch('/api/reputation/auto-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: profile.name,
          sector: profile.sector,
          city: profile.city,
          tone: replyTone,
          mode: activeAuto.mode,
          items: pendingItems.map((r) => ({
            id: r.id,
            source: r.source || 'Google',
            author: r.reviewerName,
            rating: r.rating,
            text: r.comment,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo procesar el lote con IA.');
      }

      const results = (data.results || []) as Array<{
        id: string;
        sentiment: string;
        decision: 'auto_ready' | 'needs_approval';
        draftedReply: string;
        internalNote: string;
      }>;

      const nextDrafts = { ...drafts };
      const nextTips = { ...tips };
      const nextDecisions = { ...decisions };
      let autoPublishedCount = 0;

      for (const item of results) {
        nextDrafts[item.id] = item.draftedReply;
        nextDecisions[item.id] = item.decision;
        if (item.internalNote) {
          nextTips[item.id] = item.internalNote;
        }
        if (activeAuto.mode === 'auto_positive' && item.decision === 'auto_ready') {
          onSaveReply(item.id, item.draftedReply, item.internalNote);
          autoPublishedCount += 1;
        }
      }

      setDrafts(nextDrafts);
      setTips(nextTips);
      setDecisions(nextDecisions);

      if (activeAuto.mode === 'auto_positive' && autoPublishedCount > 0) {
        setTriageMessage(
          `Se han respondido automáticamente ${autoPublishedCount} comentarios/reseñas positivos. Los casos negativos o sensibles quedan retenidos para tu aprobación.`
        );
      } else {
        setTriageMessage(
          `Se han preparado ${results.length} borradores con IA listos para que los revises y apruebes.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error procesando pendientes.');
    } finally {
      setIsRunningTriage(false);
    }
  };

  const handlePublishSingle = async (review: ReviewItem, text: string, tip?: string) => {
    if (review.source === 'Instagram' && review.externalCommentId) {
      try {
        await fetch('/api/integrations/instagram/reply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            commentId: review.externalCommentId,
            message: text,
          }),
        });
      } catch {
        // Keep local reply state saved even if Instagram token isn't active
      }
    }
    onSaveReply(review.id, text, tip);
  };

  const filteredReviews = reviews.filter((r) => {
    const statusOk = filterStatus === 'all' ? true : r.status === filterStatus;
    const sourceOk = sourceFilter === 'all' ? true : (r.source || 'Google') === sourceFilter;
    return statusOk && sourceOk;
  });

  const repliedCount = reviews.filter((r) => r.status === 'replied').length;
  const pendingTotal = reviews.filter((r) => r.status !== 'replied').length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Reputación y respuestas (Google e Instagram)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Solicita reseñas tras cada servicio y responde reseñas de Google y comentarios de Instagram de forma automática o semiautomática.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={googleReviewsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            <Star className="w-4 h-4" />
            <span>Ver reseñas en Google</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <span>Abrir ficha Google Maps</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Automation Control Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Bot className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-bold text-slate-900">
              Modo activo:{' '}
              {activeAuto.mode === 'auto_positive'
                ? 'Automático en positivos (Google + Instagram)'
                : activeAuto.mode === 'semi'
                ? 'Semiautomático (borradores IA revisables)'
                : 'Manual asistido'}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Tienes <span className="font-mono-tabular font-semibold">{pendingTotal}</span> reseñas/comentarios pendientes de respuesta.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('conexiones')}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Configurar Google e Instagram
            </button>
          )}
          <button
            type="button"
            onClick={handleRunBatchTriage}
            disabled={isRunningTriage || pendingTotal === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 min-h-[40px] text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            {isRunningTriage ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>
              {activeAuto.mode === 'auto_positive'
                ? 'Ejecutar respuesta automática ahora'
                : 'Preparar respuestas pendientes con IA'}
            </span>
          </button>
        </div>
      </section>

      {triageMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {triageMessage}
        </div>
      )}

      {/* Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Valoración actual</p>
          <p className="mt-1 font-display text-2xl font-bold font-mono-tabular text-slate-900">
            {profile.currentRating.toFixed(1)} ★ · {profile.currentReviewsCount} reseñas
          </p>
          <p className="mt-1 text-xs text-slate-600">
            +{metrics.reviewsGainedMonth} reseñas este mes en {profile.city.split(',')[0]}.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Respondidas (Google + IG)</p>
          <p className="mt-1 font-display text-2xl font-bold font-mono-tabular text-slate-900">
            {repliedCount} / {reviews.length} recientes
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Responder en menos de 48h mejora tu visibilidad en Google Maps e Instagram.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Alertas negativas</p>
          <p className="mt-1 font-display text-2xl font-bold font-mono-tabular text-slate-900">
            {reviews.filter((r) => r.status === 'alert').length} activa
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Retenidas siempre para aprobación humana antes de publicar.
          </p>
        </div>
      </div>

      {/* Ethical Review Request Circuit */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Solicitar nueva reseña tras un servicio satisfecho
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Envía este mensaje entre 1 y 3 horas después de atender al cliente.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(['WhatsApp', 'SMS', 'Email'] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setRequestChannel(ch)}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  requestChannel === ch ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {ch}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-end">
          <div className="lg:col-span-4">
            <label htmlFor="req-customer-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nombre del cliente (opcional)
            </label>
            <input
              id="req-customer-name"
              type="text"
              placeholder="Ej. María"
              value={customerFirstName}
              onChange={(e) => setCustomerFirstName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div className="lg:col-span-8 flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
            <div className="flex-1 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 leading-relaxed whitespace-pre-line">
              {requestTemplate}
            </div>
            <button
              type="button"
              onClick={handleCopyRequest}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-white hover:bg-blue-800 transition-colors shrink-0 cursor-pointer whitespace-nowrap"
            >
              {requestCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{requestCopied ? 'Copiado y listo' : `Copiar para ${requestChannel}`}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Review & Comment List */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              {[
                { id: 'all', label: 'Todas' },
                { id: 'pending', label: 'Pendientes' },
                { id: 'alert', label: 'Alertas' },
                { id: 'replied', label: 'Respondidas' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterStatus(tab.id as typeof filterStatus)}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    filterStatus === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              {(['all', 'Google', 'Instagram'] as const).map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setSourceFilter(src)}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    sourceFilter === src ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {src === 'all' ? 'Google + IG' : src}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="reply-tone" className="text-xs font-medium text-slate-600">
              Tono IA:
            </label>
            <select
              id="reply-tone"
              value={replyTone}
              onChange={(e) => setReplyTone(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
            >
              <option value="Cercano y agradecido">Cercano y agradecido</option>
              <option value="Profesional y breve">Profesional y breve</option>
              <option value="Familiar de barrio">Familiar de barrio</option>
            </select>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {errorMsg}
          </div>
        )}

        <div className="space-y-4">
          {filteredReviews.map((review) => {
            const draft = drafts[review.id] ?? review.replyText ?? '';
            const recoveryTip = tips[review.id] ?? review.recoveryTip;
            const isGenerating = loadingId === review.id;
            const decision = decisions[review.id];
            const sourceLabel = review.source || 'Google';

            return (
              <div key={review.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <h3 className="text-sm font-bold text-slate-900">{review.reviewerName}</h3>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-semibold text-blue-700">{sourceLabel}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-slate-500">{review.date}</span>
                    </div>
                    {sourceLabel === 'Google' && (
                      <div className="flex items-center gap-1 mt-1" aria-label={`${review.rating} de 5 estrellas`}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-4 h-4 ${
                              star <= review.rating ? 'text-amber-500 fill-amber-500' : 'text-slate-200'
                            }`}
                          />
                        ))}
                        <span className="ml-1.5 text-xs font-mono-tabular font-semibold text-slate-700">
                          {review.rating}.0
                        </span>
                      </div>
                    )}
                  </div>

                  <span
                    className={`text-xs font-semibold ${
                      review.status === 'alert'
                        ? 'text-red-700'
                        : review.status === 'replied'
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {review.status === 'alert'
                      ? 'Alerta retenida para revisión'
                      : review.status === 'replied'
                      ? 'Respondida'
                      : decision === 'needs_approval'
                      ? 'Borrador listo para aprobar'
                      : 'Pendiente de respuesta'}
                  </span>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed">“{review.comment}”</p>

                {recoveryTip && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                    <div>
                      <span className="font-semibold">Nota de gestión: </span>
                      <span>{recoveryTip}</span>
                    </div>
                  </div>
                )}

                {review.status === 'replied' && review.replyText ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                    <p className="text-xs font-semibold text-slate-500 mb-1">
                      Respuesta publicada ({sourceLabel})
                    </p>
                    <p>{review.replyText}</p>
                  </div>
                ) : (
                  <div className="pt-2 space-y-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleGenerateReply(review)}
                        disabled={isGenerating}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                      >
                        {isGenerating ? (
                          <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-blue-700" />
                        )}
                        <span>{draft ? 'Regenerar respuesta con IA' : 'Sugerir respuesta con IA'}</span>
                      </button>
                    </div>

                    {draft !== '' && (
                      <div className="space-y-2.5">
                        <label htmlFor={`draft-${review.id}`} className="block text-xs font-semibold text-slate-600">
                          Revisa o ajusta antes de publicar en {sourceLabel}
                        </label>
                        <textarea
                          id={`draft-${review.id}`}
                          rows={3}
                          value={draft}
                          onChange={(e) =>
                            setDrafts((prev) => ({ ...prev, [review.id]: e.target.value }))
                          }
                          className="w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => handlePublishSingle(review, draft, recoveryTip)}
                            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 min-h-[40px] text-xs font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Aprobar y publicar en {sourceLabel}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
