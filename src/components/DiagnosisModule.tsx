import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Printer,
  Copy,
  Check,
  ScanSearch,
  ArrowRight,
  Sparkles,
  ExternalLink,
  RefreshCw,
  Star,
  Globe,
  Bot,
  Share2,
  MapPin,
} from 'lucide-react';
import {
  BusinessProfile,
  BusinessWorkspace,
  DiagnosisResult,
  DiscoveryData,
  NavSection,
} from '../types';

interface DiagnosisModuleProps {
  workspace: BusinessWorkspace;
  showFormInitially: boolean;
  onDiagnosisGenerated: (profile: BusinessProfile, diagnosis: DiagnosisResult) => void;
  onDiscoveryUpdated: (discovery: DiscoveryData) => void;
  onNavigate: (section: NavSection) => void;
}

const SECTORS = [
  'Peluquería y Estética',
  'Taller mecánico y mantenimiento',
  'Clínica dental y salud',
  'Restaurante y cafetería',
  'Reformas, fontanería y hogar',
  'Comercio local y tienda de barrio',
  'Centro de fisioterapia o bienestar',
  'Asesoría y servicios profesionales',
];

export const DiagnosisModule: React.FC<DiagnosisModuleProps> = ({
  workspace,
  showFormInitially,
  onDiagnosisGenerated,
  onDiscoveryUpdated,
  onNavigate,
}) => {
  const [isFormOpen, setIsFormOpen] = useState(showFormInitially);
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('');
  const [sector, setSector] = useState(SECTORS[0]);
  const [website, setWebsite] = useState('');
  const [phone, setPhone] = useState('');
  const [googleProfileStatus, setGoogleProfileStatus] = useState('Ficha verificada pero incompleta');
  const [instagramHandle, setInstagramHandle] = useState('');
  const [currentReviewsCount, setCurrentReviewsCount] = useState('22');
  const [currentRating, setCurrentRating] = useState('4.5');

  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshingDiscovery, setIsRefreshingDiscovery] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const { profile, diagnosis } = workspace;
  const discovery = diagnosis.discovery;

  const handleRunDiagnosis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim() || !city.trim()) {
      setErrorMsg('Introduce el nombre del negocio y la ciudad para iniciar el escaneo.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    try {
      const response = await fetch('/api/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: businessName.trim(),
          city: city.trim(),
          sector,
          website: website.trim(),
          phone: phone.trim(),
          googleProfileStatus,
          instagramHandle: instagramHandle.trim(),
          currentReviewsCount: Number(currentReviewsCount) || 18,
          currentRating: Number(currentRating) || 4.4,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo generar el diagnóstico.');
      }

      const foundRating =
        data.discovery?.googleMapsData?.ratingFound > 0
          ? data.discovery.googleMapsData.ratingFound
          : Number(currentRating) || 4.4;
      const foundReviewsCount =
        data.discovery?.googleMapsData?.reviewsCountFound > 0
          ? data.discovery.googleMapsData.reviewsCountFound
          : Number(currentReviewsCount) || 18;

      const newProfile: BusinessProfile = {
        id: `${businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
        name: businessName.trim(),
        city: city.trim(),
        sector,
        website: website.trim() || 'Sin web declarada',
        phone: phone.trim() || '+34 600 000 000',
        googleProfileStatus,
        instagramHandle: instagramHandle.trim() || '@negociolocal',
        currentReviewsCount: foundReviewsCount,
        currentRating: foundRating,
        photoUrl: '',
        ownerName: 'Dirección del negocio',
        ownerAvatarUrl: '',
      };

      const newDiagnosis: DiagnosisResult = {
        overallScore: data.overallScore,
        summary: data.summary,
        areas: data.areas,
        competitors: data.competitors,
        topThreeActions: data.topThreeActions,
        actionPlan: (data.actionPlan || []).map((t: Record<string, unknown>, idx: number) => ({
          id: String(t.id || `task-${idx + 1}`),
          timeframe: (t.timeframe as DiagnosisResult['actionPlan'][number]['timeframe']) || 'Semana 1',
          title: String(t.title || ''),
          description: String(t.description || ''),
          steps: Array.isArray(t.steps) ? t.steps.map(String) : [],
          expectedResult: String(t.expectedResult || ''),
          category: String(t.category || 'Visibilidad'),
          mode: 'diy',
          completed: false,
        })),
        createdAt: new Date().toLocaleDateString('es-ES', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
        discovery: data.discovery,
      };

      onDiagnosisGenerated(newProfile, newDiagnosis);
      setIsFormOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error inesperado al ejecutar el escaneo.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefreshLiveDiscovery = async () => {
    setIsRefreshingDiscovery(true);
    setErrorMsg(null);
    try {
      const response = await fetch('/api/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: profile.name,
          city: profile.city,
          sector: profile.sector,
          website: profile.website,
          instagramHandle: profile.instagramHandle,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudieron actualizar las fuentes en vivo.');
      }
      onDiscoveryUpdated(data as DiscoveryData);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al buscar fuentes en vivo.');
    } finally {
      setIsRefreshingDiscovery(false);
    }
  };

  const handleCopyReport = async () => {
    const lines = [
      `DIAGNÓSTICO CONFÍA360 VISIBILITY — ${profile.name} (${profile.city})`,
      `Puntuación global: ${diagnosis.overallScore}/100`,
      '',
      diagnosis.summary,
      '',
      discovery?.googleMapsData?.reviewsUrl
        ? `Ver reseñas de Google: ${discovery.googleMapsData.reviewsUrl}`
        : '',
      '',
      'TRES ACCIONES PRIORITARIAS:',
      ...diagnosis.topThreeActions.map((a, i) => `${i + 1}. ${a.title} -> ${a.expectedOutcome}`),
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const statusText = (status: string) => {
    if (status === 'critical') return { label: 'Prioritario', color: 'text-red-700' };
    if (status === 'warning') return { label: 'Mejorable', color: 'text-amber-700' };
    return { label: 'Correcto', color: 'text-emerald-700' };
  };

  const presenceBadge = (status: string) => {
    if (status === 'encontrado' || status === 'visible') {
      return { label: status === 'visible' ? 'Visible' : 'Localizado', color: 'text-emerald-700' };
    }
    if (status === 'parcial') {
      return { label: 'Presencia parcial', color: 'text-amber-700' };
    }
    return { label: status === 'ausente' ? 'Sin presencia' : 'No detectado', color: 'text-red-700' };
  };

  return (
    <div className="space-y-8">
      {/* Header + Action Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Diagnóstico Confía360 y Rastreo de Fuentes
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Busca reseñas de Google, redes sociales, directorios, buscadores y visibilidad en IA con enlaces directos.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRefreshLiveDiscovery}
            disabled={isRefreshingDiscovery}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isRefreshingDiscovery ? (
              <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
            ) : (
              <RefreshCw className="w-4 h-4 text-blue-700" />
            )}
            <span>{isRefreshingDiscovery ? 'Buscando en vivo...' : 'Buscar fuentes en vivo'}</span>
          </button>
          <button
            type="button"
            onClick={handleCopyReport}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedSummary ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
            <span>{copiedSummary ? 'Copiado' : 'Copiar resumen'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => setIsFormOpen((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 min-h-[40px] text-xs font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ScanSearch className="w-4 h-4" />
            <span>{isFormOpen ? 'Ver informe' : 'Escanear otro negocio'}</span>
          </button>
        </div>
      </div>

      {errorMsg && !isFormOpen && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Live AI Scanner Form */}
      {isFormOpen && (
        <form
          onSubmit={handleRunDiagnosis}
          className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 space-y-6"
        >
          <div className="border-b border-slate-100 pb-4">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Buscar negocio en Google, redes sociales, directorios e IA
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Buscamos en vivo ficha de Google Maps, reseñas, presencia en Meta/Facebook, Instagram, TikTok, LinkedIn, YouTube, directorios y buscadores de IA.
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <div>
              <label htmlFor="diag-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nombre del negocio *
              </label>
              <input
                id="diag-name"
                type="text"
                required
                placeholder="Ej. Clínica Dental Alcázar"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="diag-city" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Ciudad o barrio *
              </label>
              <input
                id="diag-city"
                type="text"
                required
                placeholder="Ej. Móstoles, Madrid"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="diag-sector" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Sector principal *
              </label>
              <select
                id="diag-sector"
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 bg-white focus:border-blue-700 focus:outline-none"
              >
                {SECTORS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="diag-web" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Sitio web (opcional)
              </label>
              <input
                id="diag-web"
                type="text"
                placeholder="https://minegocio.es"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="diag-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                WhatsApp o teléfono de contacto
              </label>
              <input
                id="diag-phone"
                type="text"
                placeholder="+34 600 123 456"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="diag-ig" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Usuario Instagram / TikTok (opcional)
              </label>
              <input
                id="diag-ig"
                type="text"
                placeholder="@minegociolocal"
                value={instagramHandle}
                onChange={(e) => setInstagramHandle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="diag-gmb" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Estado ficha de Google
              </label>
              <select
                id="diag-gmb"
                value={googleProfileStatus}
                onChange={(e) => setGoogleProfileStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 bg-white focus:border-blue-700 focus:outline-none"
              >
                <option value="Ficha verificada pero incompleta">Ficha verificada pero incompleta</option>
                <option value="No tengo ficha o sin verificar">No tengo ficha o sin verificar</option>
                <option value="Ficha completa y actualizada">Ficha completa y actualizada</option>
              </select>
            </div>

            <div>
              <label htmlFor="diag-reviews" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Reseñas actuales aprox.
              </label>
              <input
                id="diag-reviews"
                type="number"
                min="0"
                value={currentReviewsCount}
                onChange={(e) => setCurrentReviewsCount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono-tabular text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="diag-rating" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Valoración media (1 a 5)
              </label>
              <input
                id="diag-rating"
                type="number"
                step="0.1"
                min="1"
                max="5"
                value={currentRating}
                onChange={(e) => setCurrentRating(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono-tabular text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="rounded-lg px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Buscando en Google, Redes e IA...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Buscar datos y generar diagnóstico</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Overall Score & Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-slate-500">
            {profile.name} · {profile.city} · {profile.sector} · Rastreo del {discovery?.searchedAt || diagnosis.createdAt}
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Índice de visibilidad y captación
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">{diagnosis.summary}</p>
        </div>

        <div className="flex items-center gap-5 shrink-0">
          <div className="relative w-28 h-28 flex items-center justify-center">
            <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="42" stroke="#E2E8F0" strokeWidth="8" fill="none" />
              <circle
                cx="50"
                cy="50"
                r="42"
                stroke="#1D4ED8"
                strokeWidth="8"
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${(diagnosis.overallScore / 100) * 264} 264`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-3xl font-bold font-mono-tabular text-slate-900">
                {diagnosis.overallScore}
              </span>
              <span className="text-[11px] text-slate-500">de 100</span>
            </div>
          </div>
        </div>
      </section>

      {/* Google Reviews & Direct Links Section */}
      {discovery && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-blue-700" />
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Reseñas de Google y ficha localizada
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {discovery.googleMapsData.placeTitle} ·{' '}
                <span className="font-mono-tabular font-semibold text-slate-800">
                  {discovery.googleMapsData.ratingFound > 0
                    ? `${discovery.googleMapsData.ratingFound.toFixed(1)} ★`
                    : `${profile.currentRating.toFixed(1)} ★`}
                </span>{' '}
                ·{' '}
                <span className="font-mono-tabular">
                  {discovery.googleMapsData.reviewsCountFound > 0
                    ? discovery.googleMapsData.reviewsCountFound
                    : profile.currentReviewsCount}{' '}
                  reseñas
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={discovery.googleMapsData.reviewsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 min-h-[40px] text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
              >
                <Star className="w-4 h-4" />
                <span>Ver reseñas de Google</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href={discovery.googleMapsData.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 min-h-[40px] text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <span>Abrir ficha en Google Maps</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">
            {discovery.googleMapsData.reviewsSummary}
          </p>

          {discovery.googleMapsData.reviewSnippets.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              {discovery.googleMapsData.reviewSnippets.map((snip, idx) => (
                <div
                  key={`${snip.author}-${idx}`}
                  className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-slate-900">{snip.author}</p>
                    <p className="text-sm text-slate-700 leading-relaxed">“{snip.text}”</p>
                  </div>
                  <a
                    href={snip.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline self-start"
                  >
                    <span>Ver reseña original en Google</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Social Media Presence + Directories & Search Engines */}
      {discovery && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Social Media Matrix */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-blue-700" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Redes sociales analizadas
                </h2>
              </div>
              <span className="text-xs text-slate-500">Meta · Instagram · TikTok · LinkedIn · YouTube</span>
            </div>

            <div className="divide-y divide-slate-100">
              {discovery.socialPresence.map((soc) => {
                const badge = presenceBadge(soc.status);
                const targetUrl = soc.profileUrl || soc.searchUrl;
                return (
                  <div key={soc.platform} className="p-4 sm:px-6 flex items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-sm font-bold text-slate-900">{soc.platform}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className={`font-semibold ${badge.color}`}>{badge.label}</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{soc.summary}</p>
                    </div>
                    <a
                      href={targetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>{soc.profileUrl ? 'Abrir perfil' : 'Buscar perfil'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Directories & Search Engines */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-blue-700" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Buscadores y directorios locales
                </h2>
              </div>
              <span className="text-xs text-slate-500">Google · Bing · Apple · Páginas Amarillas</span>
            </div>

            <div className="divide-y divide-slate-100">
              {discovery.directoryPresence.map((dir) => {
                const badge = presenceBadge(dir.status);
                const targetUrl = dir.url || dir.searchUrl;
                return (
                  <div key={dir.name} className="p-4 sm:px-6 flex items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-sm font-bold text-slate-900">{dir.name}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className={`font-semibold ${badge.color}`}>{badge.label}</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{dir.summary}</p>
                    </div>
                    <a
                      href={targetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>{dir.url ? 'Ver ficha' : 'Comprobar'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* AI Visibility Testing (ChatGPT, Perplexity, Gemini, Copilot) */}
      {discovery && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-blue-700" />
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Prueba de visibilidad en buscadores de IA
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Qué encuentran hoy los asistentes de IA sobre {profile.name} y enlace directo para probarlo en vivo.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {discovery.aiVisibilityChecks.map((aiItem) => {
              const badge = presenceBadge(aiItem.status);
              return (
                <div
                  key={aiItem.engine}
                  className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{aiItem.engine}</h3>
                      <span className={`text-xs font-semibold ${badge.color}`}>{badge.label}</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{aiItem.whatAiSays}</p>
                  </div>

                  <a
                    href={aiItem.testUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline self-start"
                  >
                    <span>Probar ahora en {aiItem.engine}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Quick Access to ALL Discovered Grounding Sources */}
      {discovery && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Acceso rápido a todas las fuentes y enlaces localizados
              </h2>
              <p className="text-xs text-slate-500">
                Todos los enlaces reales detectados en Google Maps y búsqueda web, más accesos directos de verificación.
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-slate-500">
              {discovery.verifiedLinks.length} fuentes verificadas
            </span>
          </div>

          {discovery.verifiedLinks.length > 0 && (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {discovery.verifiedLinks.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{link.title}</p>
                    <p className="text-[11px] text-slate-500 truncate font-mono-tabular">{link.url}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs font-semibold text-blue-700">
                    <span>{link.sourceType === 'google_maps' ? 'Google Maps' : 'Web'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </div>
                </a>
              ))}
            </div>
          )}

          <div className="pt-2 flex flex-wrap gap-2">
            {[
              { label: 'Google Maps', url: discovery.quickUrls.googleMapsSearch },
              { label: 'Reseñas Google', url: discovery.quickUrls.googleReviewsSearch },
              { label: 'Buscador Google', url: discovery.quickUrls.googleSearch },
              { label: 'Bing', url: discovery.quickUrls.bingSearch },
              { label: 'Apple Maps', url: discovery.quickUrls.appleMapsSearch },
              { label: 'Meta / Facebook', url: discovery.quickUrls.facebookSearch },
              { label: 'Instagram', url: discovery.quickUrls.instagramSearch },
              { label: 'TikTok', url: discovery.quickUrls.tiktokSearch },
              { label: 'LinkedIn', url: discovery.quickUrls.linkedinSearch },
              { label: 'YouTube', url: discovery.quickUrls.youtubeSearch },
              { label: 'Páginas Amarillas', url: discovery.quickUrls.paginasAmarillasSearch },
              { label: 'ChatGPT', url: discovery.quickUrls.chatgptTestUrl },
              { label: 'Perplexity', url: discovery.quickUrls.perplexityTestUrl },
            ]
              .filter((item) => Boolean(item.url))
              .map((item) => (
                <a
                  key={item.label}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 min-h-[36px] text-xs font-medium text-slate-800 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-800 transition-colors whitespace-nowrap"
                >
                  <span>{item.label}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
          </div>
        </section>
      )}

      {/* 7-Area Breakdown Table / List */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Auditoría en 7 áreas clave
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Qué hemos detectado hoy en tu negocio y qué mejora concreta aporta cada punto.
          </p>
        </div>

        <div className="divide-y divide-slate-100">
          {diagnosis.areas.map((area) => {
            const st = statusText(area.status);
            return (
              <div
                key={area.id}
                className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start hover:bg-slate-50/70 transition-colors"
              >
                <div className="lg:col-span-3 flex items-center justify-between lg:block">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{area.name}</h3>
                    <p className={`text-xs font-semibold mt-0.5 ${st.color}`}>
                      {st.label} · <span className="font-mono-tabular">{area.score}/100</span>
                    </p>
                  </div>
                  <div className="lg:mt-2 w-24 lg:w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        area.status === 'critical'
                          ? 'bg-red-600'
                          : area.status === 'warning'
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(5, area.score))}%` }}
                    />
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-1">
                  <p className="text-xs font-semibold text-slate-500">Qué detectamos</p>
                  <p className="text-sm text-slate-800 leading-relaxed">{area.finding}</p>
                </div>

                <div className="lg:col-span-4 space-y-1">
                  <p className="text-xs font-semibold text-slate-500">Qué hacer hoy</p>
                  <p className="text-sm text-slate-700 leading-relaxed">{area.recommendation}</p>
                  <p className="text-xs font-medium text-blue-700 pt-0.5">{area.impactLabel}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Top 3 Priority Actions */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Tus 3 acciones prioritarias
            </h2>
            <p className="text-sm text-slate-600">
              Empieza por aquí para ver más llamadas y mensajes antes de complicarte con nada más.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('plan')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
          >
            <span>Pasar al plan 30/60/90</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-6">
          {diagnosis.topThreeActions.map((act, idx) => (
            <div
              key={act.title}
              className="flex flex-col justify-between border border-slate-200 rounded-xl p-5 bg-slate-50/40"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span className="font-mono-tabular font-bold text-blue-700">Prioridad 0{idx + 1}</span>
                  <span className="font-mono-tabular">{act.estimatedMinutes} min</span>
                </div>
                <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
                  {act.title}
                </h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">{act.whyItMatters}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-200 flex items-start gap-2 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                <span>{act.expectedOutcome}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
