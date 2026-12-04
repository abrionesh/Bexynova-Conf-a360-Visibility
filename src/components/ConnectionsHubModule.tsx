import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Instagram,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Unlink,
} from 'lucide-react';
import {
  BusinessWorkspace,
  GoogleBusinessDraft,
  ReplyAutomationMode,
  ReplyAutomationSettings,
} from '../types';

interface ConnectionsHubModuleProps {
  workspace: BusinessWorkspace;
  onSaveGoogleDraft: (draft: GoogleBusinessDraft) => void;
  onSaveAutomationSettings: (settings: ReplyAutomationSettings) => void;
  onSyncInstagramComments: (
    comments: Array<{
      id: string;
      username: string;
      text: string;
      timestamp: string;
      postCaption: string;
    }>
  ) => void;
}

interface IntegrationStatusResponse {
  googleBusiness: {
    configured: boolean;
    connected: boolean;
    callbackUrl: string;
  };
  instagram: {
    configured: boolean;
    connected: boolean;
    username: string;
    callbackUrl: string;
  };
}

interface GoogleLocationItem {
  name: string;
  title?: string;
  websiteUri?: string;
  phoneNumbers?: { primaryPhone?: string };
  profile?: { description?: string };
}

export const ConnectionsHubModule: React.FC<ConnectionsHubModuleProps> = ({
  workspace,
  onSaveGoogleDraft,
  onSaveAutomationSettings,
  onSyncInstagramComments,
}) => {
  const { profile, googleBusinessDraft, automationSettings } = workspace;

  const [status, setStatus] = useState<IntegrationStatusResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [setupNotice, setSetupNotice] = useState<string | null>(null);

  const [locations, setLocations] = useState<GoogleLocationItem[]>([]);
  const [accountName, setAccountName] = useState<string>('');
  const [selectedLocationName, setSelectedLocationName] = useState<string>('');

  const [servicesNote, setServicesNote] = useState(
    'Atención cercana, cita por WhatsApp y especialidad local'
  );
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [isApplyingGoogle, setIsApplyingGoogle] = useState(false);
  const [showConfirmApply, setShowConfirmApply] = useState(false);
  const [applySuccessMsg, setApplySuccessMsg] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const [isSyncingIg, setIsSyncingIg] = useState(false);
  const [igSyncMsg, setIgSyncMsg] = useState<string | null>(null);

  const currentDraft: GoogleBusinessDraft = googleBusinessDraft ?? {
    optimizedTitle: profile.name,
    primaryCategory: profile.sector,
    secondaryCategories: [],
    description: `${profile.name} en ${profile.city}.`,
    recommendedHours: 'Lun-Vie 9:30–19:30 · Sáb 10:00–14:00',
    services: [],
    welcomePost: '',
  };

  const currentAuto: ReplyAutomationSettings = automationSettings ?? {
    mode: 'semi',
    tone: 'Cercano y agradecido',
    includeWhatsappOnNegative: true,
    signature: `Equipo de ${profile.name}`,
  };

  const fetchStatus = async () => {
    try {
      const res = await fetch('/api/integrations/status');
      if (res.ok) {
        const data = (await res.json()) as IntegrationStatusResponse;
        setStatus(data);
        if (data.googleBusiness.connected) {
          const locRes = await fetch('/api/integrations/google-business/locations');
          if (locRes.ok) {
            const locData = await locRes.json();
            setAccountName(locData.accountName || '');
            setLocations(locData.locations || []);
            if (locData.locations?.[0]?.name) {
              setSelectedLocationName(locData.locations[0].name);
            }
          }
        }
      }
    } catch {
      // Ignore silent status check errors
    }
  };

  useEffect(() => {
    fetchStatus();
    const handleMessage = (event: MessageEvent) => {
      if (
        event.data?.type === 'OAUTH_GOOGLE_SUCCESS' ||
        event.data?.type === 'OAUTH_INSTAGRAM_SUCCESS'
      ) {
        setSetupNotice(null);
        fetchStatus();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleConnectProvider = async (provider: 'google' | 'instagram') => {
    setStatusError(null);
    setSetupNotice(null);
    try {
      const res = await fetch(`/api/oauth/${provider}/url`);
      const data = await res.json();
      if (!res.ok || !data.url) {
        setSetupNotice(
          data.error ||
            `Configura las credenciales OAuth de ${provider === 'google' ? 'Google Business Profile' : 'Meta / Instagram'} en Secrets con esta URL de retorno: ${data.redirectUri}`
        );
        return;
      }
      const popup = window.open(data.url, `oauth_${provider}`, 'width=620,height=720');
      if (!popup) {
        setStatusError('Tu navegador bloqueó la ventana emergente de autorización. Permite popups para este sitio.');
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Error iniciando conexión.');
    }
  };

  const handleDisconnect = async (provider: 'google' | 'instagram') => {
    await fetch('/api/integrations/disconnect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider }),
    });
    fetchStatus();
  };

  const handleOptimizeGoogleProfile = async () => {
    setIsOptimizing(true);
    setStatusError(null);
    setApplySuccessMsg(null);
    try {
      const res = await fetch('/api/integrations/google-business/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: profile.name,
          city: profile.city,
          sector: profile.sector,
          website: profile.website,
          phone: profile.phone,
          currentDescription: currentDraft.description,
          servicesNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo generar la ficha optimizada.');
      }
      onSaveGoogleDraft({
        ...data,
        locationName: selectedLocationName || currentDraft.locationName,
      });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Error optimizando la ficha.');
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleConfirmApplyToGoogle = async () => {
    setIsApplyingGoogle(true);
    setStatusError(null);
    try {
      const res = await fetch('/api/integrations/google-business/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationName: selectedLocationName || undefined,
          accountName: accountName || undefined,
          title: currentDraft.optimizedTitle,
          description: currentDraft.description,
          websiteUri: profile.website.startsWith('http') ? profile.website : undefined,
          phone: profile.phone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo aplicar el cambio en Google Business.');
      }
      setApplySuccessMsg(
        data.action === 'created'
          ? 'Ficha creada correctamente en Google Business Profile.'
          : 'Ficha actualizada correctamente en Google Business Profile.'
      );
      setShowConfirmApply(false);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Error aplicando cambios en Google.');
      setShowConfirmApply(false);
    } finally {
      setIsApplyingGoogle(false);
    }
  };

  const handleCopyGoogleDraft = async () => {
    const lines = [
      `FICHA GOOGLE BUSINESS OPTIMIZADA — ${currentDraft.optimizedTitle}`,
      `Categoría principal: ${currentDraft.primaryCategory}`,
      `Categorías secundarias: ${currentDraft.secondaryCategories.join(', ')}`,
      `Horario recomendado: ${currentDraft.recommendedHours}`,
      '',
      `DESCRIPCIÓN:\n${currentDraft.description}`,
      '',
      'SERVICIOS:',
      ...currentDraft.services.map((s) => `- ${s.name} (${s.priceHint}): ${s.summary}`),
      '',
      `PRIMERA PUBLICACIÓN:\n${currentDraft.welcomePost}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSyncInstagram = async () => {
    setIsSyncingIg(true);
    setIgSyncMsg(null);
    setStatusError(null);
    try {
      const res = await fetch('/api/integrations/instagram/comments');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudieron leer comentarios de Instagram.');
      }
      onSyncInstagramComments(data.comments || []);
      setIgSyncMsg(`Sincronizados ${(data.comments || []).length} comentarios desde Instagram.`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Error sincronizando Instagram.');
    } finally {
      setIsSyncingIg(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Google Business Profile e Instagram
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Conecta tus cuentas para crear o mejorar tu ficha de Google y automatizar respuestas en Instagram y reseñas.
        </p>
      </div>

      {statusError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{statusError}</span>
        </div>
      )}

      {setupNotice && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs sm:text-sm text-amber-950 space-y-2">
          <p className="font-semibold">Configuración OAuth pendiente en Secrets</p>
          <p>{setupNotice}</p>
          <p className="text-xs text-amber-900">
            Mientras tanto, puedes generar y editar tu ficha optimizada de Google y configurar las reglas de respuesta automática más abajo.
          </p>
        </div>
      )}

      {/* Connection Cards: Google Business & Instagram */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Google Business Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-blue-700" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Google Business Profile
                </h2>
              </div>
              <span
                className={`text-xs font-semibold ${
                  status?.googleBusiness.connected ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {status?.googleBusiness.connected ? 'Conectado' : 'No conectado'}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Permite leer tus ubicaciones verificadas, crear ficha nueva o actualizar descripción, web, teléfono y categorías directamente en Google.
            </p>
            {status?.googleBusiness.callbackUrl && (
              <p className="text-[11px] font-mono-tabular text-slate-500 break-all pt-1">
                Callback OAuth: {status.googleBusiness.callbackUrl}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {status?.googleBusiness.connected ? (
              <button
                type="button"
                onClick={() => handleDisconnect('google')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 min-h-[40px] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Unlink className="w-4 h-4" />
                <span>Desconectar Google</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleConnectProvider('google')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 min-h-[40px] text-xs font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer"
              >
                <Link2 className="w-4 h-4" />
                <span>Conectar Google Business</span>
              </button>
            )}

            <a
              href="https://business.google.com/create"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <span>Abrir Google Business</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Instagram Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Instagram className="w-5 h-5 text-blue-700" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Instagram Profesional (Meta API)
                </h2>
              </div>
              <span
                className={`text-xs font-semibold ${
                  status?.instagram.connected ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {status?.instagram.connected
                  ? `Conectado (${status.instagram.username})`
                  : 'No conectado'}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Sincroniza comentarios de tus publicaciones y Reels para responderlos automática o semiautomáticamente con aprobación en 1 clic.
            </p>
            {status?.instagram.callbackUrl && (
              <p className="text-[11px] font-mono-tabular text-slate-500 break-all pt-1">
                Callback OAuth: {status.instagram.callbackUrl}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {status?.instagram.connected ? (
              <>
                <button
                  type="button"
                  onClick={handleSyncInstagram}
                  disabled={isSyncingIg}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 min-h-[40px] text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  {isSyncingIg ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  <span>Traer comentarios ahora</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDisconnect('instagram')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Unlink className="w-4 h-4" />
                  <span>Desconectar</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleConnectProvider('instagram')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 min-h-[40px] text-xs font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer"
              >
                <Link2 className="w-4 h-4" />
                <span>Conectar Instagram</span>
              </button>
            )}
          </div>
          {igSyncMsg && <p className="text-xs text-emerald-700 font-medium">{igSyncMsg}</p>}
        </div>
      </div>

      {/* Google Business Profile Builder & Optimizer */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Asistente para crear o mejorar tu ficha de Google Business
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Genera título limpio, categoría principal, descripción SEO local, servicios y publicación inicial con IA.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyGoogleDraft}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              {copiedDraft ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
              <span>{copiedDraft ? 'Ficha copiada' : 'Copiar textos de ficha'}</span>
            </button>
            <button
              type="button"
              onClick={handleOptimizeGoogleProfile}
              disabled={isOptimizing}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 min-h-[40px] text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {isOptimizing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{isOptimizing ? 'Optimizando ficha...' : 'Mejorar ficha con IA'}</span>
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="gbp-services-note" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Qué quieres destacar en tu ficha (especialidades, horario, ventaja local)
          </label>
          <input
            id="gbp-services-note"
            type="text"
            value={servicesNote}
            onChange={(e) => setServicesNote(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="gbp-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nombre comercial en Google
            </label>
            <input
              id="gbp-title"
              type="text"
              value={currentDraft.optimizedTitle}
              onChange={(e) =>
                onSaveGoogleDraft({ ...currentDraft, optimizedTitle: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="gbp-category" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Categoría principal recomendada
            </label>
            <input
              id="gbp-category"
              type="text"
              value={currentDraft.primaryCategory}
              onChange={(e) =>
                onSaveGoogleDraft({ ...currentDraft, primaryCategory: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
            {currentDraft.secondaryCategories.length > 0 && (
              <p className="text-xs text-slate-500 mt-1">
                Secundarias: {currentDraft.secondaryCategories.join(' · ')}
              </p>
            )}
          </div>

          <div className="md:col-span-2">
            <label htmlFor="gbp-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Descripción optimizada para Google Maps ({currentDraft.description.length}/750)
            </label>
            <textarea
              id="gbp-desc"
              rows={3}
              value={currentDraft.description}
              onChange={(e) =>
                onSaveGoogleDraft({ ...currentDraft, description: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="gbp-hours" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Horario recomendado
            </label>
            <input
              id="gbp-hours"
              type="text"
              value={currentDraft.recommendedHours}
              onChange={(e) =>
                onSaveGoogleDraft({ ...currentDraft, recommendedHours: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="gbp-post" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Primera publicación de bienvenida
            </label>
            <input
              id="gbp-post"
              type="text"
              value={currentDraft.welcomePost}
              onChange={(e) =>
                onSaveGoogleDraft({ ...currentDraft, welcomePost: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
          </div>
        </div>

        {currentDraft.services.length > 0 && (
          <div className="pt-2 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-700 mb-3">
              Servicios sugeridos para añadir en tu ficha
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {currentDraft.services.map((srv) => (
                <div key={srv.name} className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/50">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900">{srv.name}</p>
                    <span className="text-xs font-mono-tabular font-semibold text-blue-700">
                      {srv.priceHint}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{srv.summary}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {applySuccessMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{applySuccessMsg}</span>
          </div>
        )}

        {status?.googleBusiness.connected && (
          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {locations.length > 0 ? (
                <select
                  value={selectedLocationName}
                  onChange={(e) => setSelectedLocationName(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                >
                  {locations.map((loc) => (
                    <option key={loc.name} value={loc.name}>
                      {loc.title || loc.name}
                    </option>
                  ))}
                  <option value="">Crear nueva ubicación en Google</option>
                </select>
              ) : (
                <span className="text-xs text-slate-600">
                  Se creará una nueva ficha en tu cuenta de Google Business.
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowConfirmApply(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <span>{selectedLocationName ? 'Aplicar mejoras en Google' : 'Crear ficha en Google'}</span>
            </button>
          </div>
        )}
      </section>

      {/* Semi-auto & Auto Reply Rules for Google + Instagram */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 space-y-5">
        <div className="flex items-start gap-3 pb-4 border-b border-slate-100">
          <Bot className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Reglas de respuesta automática y semiautomática (Google e Instagram)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Define cómo quieres responder comentarios de Instagram y reseñas de Google sin sonar robótico ni arriesgar quejas.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              mode: 'semi' as ReplyAutomationMode,
              title: 'Semiautomático (Recomendado)',
              desc: 'La IA redacta todas las respuestas por lote según tu tono y tú apruebas con 1 clic antes de publicar.',
            },
            {
              mode: 'auto_positive' as ReplyAutomationMode,
              title: 'Automático en positivos',
              desc: 'Publica o marca como listas automáticamente las reseñas de 4–5 estrellas y comentarios positivos; frena las quejas para ti.',
            },
            {
              mode: 'manual' as ReplyAutomationMode,
              title: 'Asistido bajo demanda',
              desc: 'Solo genera borrador con IA cuando tú pulsas el botón en una reseña o comentario concreto.',
            },
          ].map((opt) => {
            const active = currentAuto.mode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                onClick={() => onSaveAutomationSettings({ ...currentAuto, mode: opt.mode })}
                className={`text-left rounded-xl p-4 border transition-colors cursor-pointer ${
                  active ? 'border-blue-700 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">{opt.title}</p>
                  {active && <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />}
                </div>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{opt.desc}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div>
            <label htmlFor="auto-tone" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tono de marca al responder
            </label>
            <select
              id="auto-tone"
              value={currentAuto.tone}
              onChange={(e) => onSaveAutomationSettings({ ...currentAuto, tone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
            >
              <option value="Cercano y agradecido">Cercano y agradecido</option>
              <option value="Profesional y breve">Profesional y breve</option>
              <option value="Familiar de barrio">Familiar de barrio</option>
            </select>
          </div>

          <div>
            <label htmlFor="auto-sig" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Firma de cierre
            </label>
            <input
              id="auto-sig"
              type="text"
              value={currentAuto.signature}
              onChange={(e) =>
                onSaveAutomationSettings({ ...currentAuto, signature: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
          </div>
        </div>

        <div className="flex items-center gap-2.5 text-xs text-slate-600 pt-1">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>
            Protección activa: cualquier reseña de 3 estrellas o menos o comentario con queja queda siempre retenido para revisión humana.
          </span>
        </div>
      </section>

      {/* Confirmation Modal before modifying live Google Business Profile */}
      {showConfirmApply && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Confirmar cambios en Google Business Profile
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Vas a {selectedLocationName ? 'actualizar tu ficha existente' : 'crear una nueva ficha'} en Google con el título{' '}
              <strong>{currentDraft.optimizedTitle}</strong> y la nueva descripción optimizada.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmApply(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmApplyToGoogle}
                disabled={isApplyingGoogle}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                {isApplyingGoogle && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmar y enviar a Google</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
