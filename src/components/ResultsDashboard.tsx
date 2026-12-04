import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, ExternalLink, MapPin, MessageSquare, Phone, Star, Store } from 'lucide-react';
import { BusinessWorkspace, NavSection } from '../types';

interface ResultsDashboardProps {
  workspace: BusinessWorkspace;
  onNavigate: (section: NavSection) => void;
  onStartNewDiagnosis: () => void;
}

export const ResultsDashboard: React.FC<ResultsDashboardProps> = ({
  workspace,
  onNavigate,
  onStartNewDiagnosis,
}) => {
  const { profile, diagnosis, metrics, leads, reviews } = workspace;
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const completedTasks = diagnosis.actionPlan.filter((t) => t.completed).length;
  const totalTasks = diagnosis.actionPlan.length;
  const overdueLeads = leads.filter((l) => l.hoursWithoutReply >= 24 && l.stage !== 'Oportunidad perdida');
  const pendingReviews = reviews.filter((r) => r.status !== 'replied');
  const totalOpportunities = metrics.monthlyCalls + metrics.whatsappClicks + metrics.quoteRequests;

  return (
    <div className="space-y-8">
      {/* Hero Summary Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {profile.name} · {profile.city} · {profile.sector}
            </p>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Tu negocio funciona. Ahora haz que te encuentren, te elijan y te contacten.
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              {diagnosis.summary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('diagnostico')}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Ver diagnóstico completo</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('plan')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Continuar plan ({completedTasks}/{totalTasks})</span>
            </button>
            <button
              type="button"
              onClick={onStartNewDiagnosis}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2.5 min-h-[44px] text-sm font-medium text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Analizar otro negocio</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] bg-slate-100 border-t lg:border-t-0 lg:border-l border-slate-200">
          {profile.photoUrl && !heroImgFailed ? (
            <img
              src={profile.photoUrl}
              alt={`Fachada e interior de ${profile.name}`}
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full lg:h-full object-cover"
            />
          ) : (
            <div className="w-full h-full min-h-[220px] flex flex-col items-center justify-center p-6 bg-gradient-to-br from-slate-100 to-slate-200 text-center">
              <Store className="w-10 h-10 text-slate-400 mb-2" />
              <p className="font-display text-base font-semibold text-slate-800">{profile.name}</p>
              <p className="text-xs text-slate-500 mt-1">{profile.city}</p>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/50 to-transparent p-5 text-white flex items-end justify-between gap-4">
            <div>
              <p className="text-xs text-slate-200">Presencia digital global</p>
              <p className="font-display text-3xl font-bold font-mono-tabular">
                {diagnosis.overallScore}
                <span className="text-base font-normal text-slate-300"> / 100</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-200">Oportunidades este mes</p>
              <p className="font-display text-2xl font-bold font-mono-tabular">{totalOpportunities}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Access Bar to Located Sources, Reviews & AI Checks */}
      {diagnosis.discovery && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-slate-900">
              Accesos rápidos a fuentes localizadas
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Abre reseñas de Google, redes sociales, directorios o comprueba cómo te ven ChatGPT y Perplexity.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: 'Reseñas Google', url: diagnosis.discovery.googleMapsData.reviewsUrl },
              { label: 'Google Maps', url: diagnosis.discovery.googleMapsData.mapsUrl },
              { label: 'Meta / Facebook', url: diagnosis.discovery.quickUrls.facebookSearch },
              { label: 'Instagram', url: diagnosis.discovery.quickUrls.instagramSearch },
              { label: 'TikTok', url: diagnosis.discovery.quickUrls.tiktokSearch },
              { label: 'LinkedIn', url: diagnosis.discovery.quickUrls.linkedinSearch },
              { label: 'YouTube', url: diagnosis.discovery.quickUrls.youtubeSearch },
              { label: 'Páginas Amarillas', url: diagnosis.discovery.quickUrls.paginasAmarillasSearch },
              { label: 'Probar ChatGPT', url: diagnosis.discovery.quickUrls.chatgptTestUrl },
              { label: 'Probar Perplexity', url: diagnosis.discovery.quickUrls.perplexityTestUrl },
            ]
              .filter((x) => Boolean(x.url))
              .map((item) => (
                <a
                  key={item.label}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 min-h-[34px] text-xs font-medium text-slate-800 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-800 transition-colors whitespace-nowrap"
                >
                  <span>{item.label}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
          </div>
        </section>
      )}

      {/* Main Question KPI Strip */}
      <section aria-labelledby="results-kpi-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-4">
          <div>
            <h2 id="results-kpi-heading" className="font-display text-lg font-bold text-slate-900">
              ¿Estoy consiguiendo más oportunidades?
            </h2>
            <p className="text-sm text-slate-600">
              Resumen de contactos reales, reputación y retorno estimado durante los últimos 30 días.
            </p>
          </div>
          <span className="text-xs font-mono-tabular text-slate-500">
            Última actualización · {diagnosis.createdAt}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Llamadas y WhatsApp</span>
              <Phone className="w-4 h-4 text-blue-700" />
            </div>
            <p className="font-display text-3xl font-bold font-mono-tabular text-slate-900">
              {metrics.monthlyCalls + metrics.whatsappClicks}
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              {metrics.monthlyCalls} llamadas directas y {metrics.whatsappClicks} clics a WhatsApp desde Google y web.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Reseñas y valoración</span>
              <Star className="w-4 h-4 text-amber-600" />
            </div>
            <p className="font-display text-3xl font-bold font-mono-tabular text-slate-900">
              {profile.currentRating.toFixed(1)} ★
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              +{metrics.reviewsGainedMonth} reseñas nuevas este mes ({profile.currentReviewsCount} totales); esto aumenta la confianza de nuevos clientes.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Presupuestos y citas</span>
              <MessageSquare className="w-4 h-4 text-emerald-700" />
            </div>
            <p className="font-display text-3xl font-bold font-mono-tabular text-slate-900">
              {metrics.quoteRequests}
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Tiempo medio de respuesta de <span className="font-mono-tabular font-semibold">{metrics.avgResponseHours} h</span> en tu bandeja única.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Ventas atribuidas</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            </div>
            <p className="font-display text-3xl font-bold font-mono-tabular text-slate-900">
              {metrics.closedSalesEur.toLocaleString('es-ES')} €
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Ingresos registrados de reservas y presupuestos atendidos desde Confía360.
            </p>
          </div>
        </div>
      </section>

      {/* Two-Column Action Focus: Urgent Follow-ups + Top 3 Priority Actions */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Qué hacer hoy para no perder clientes
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Las tres acciones con mayor impacto inmediato según tu diagnóstico.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('plan')}
              className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
            >
              Ver plan completo
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {diagnosis.topThreeActions.map((action, idx) => (
              <div key={action.title} className="py-4 first:pt-4 last:pb-0 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono-tabular font-semibold text-blue-700">0{idx + 1}.</span>
                    <span>{action.estimatedMinutes} min estimados</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {action.recommendedMode === 'diy'
                        ? 'Hazlo tú'
                        : action.recommendedMode === 'guided'
                        ? 'Hazlo con ayuda'
                        : 'Hazlo Confía360'}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{action.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{action.whyItMatters}</p>
                  <p className="text-xs font-medium text-emerald-700">
                    Resultado esperado: {action.expectedOutcome}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('plan')}
                  className="shrink-0 self-start rounded-lg border border-slate-200 px-3 py-2 min-h-[38px] text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Abrir guía
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Urgent Attention Alerts + Local Competitor Snapshot */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="font-display text-base font-bold text-slate-900">
              Avisos pendientes de atención
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Contactos y reseñas que requieren respuesta rápida.
            </p>

            <div className="mt-4 divide-y divide-slate-100">
              <button
                type="button"
                onClick={() => onNavigate('bandeja')}
                className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Clock className={`w-4 h-4 mt-0.5 shrink-0 ${overdueLeads.length > 0 ? 'text-red-600' : 'text-emerald-600'}`} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {overdueLeads.length > 0
                        ? `${overdueLeads.length} contactos llevan más de 24h esperando`
                        : 'Todos los contactos atendidos a tiempo'}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {overdueLeads[0]
                        ? `${overdueLeads[0].customerName} (${overdueLeads[0].channel})`
                        : 'Bandeja única al día'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-blue-700 shrink-0">Responder</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('reputacion')}
                className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Star className={`w-4 h-4 mt-0.5 shrink-0 ${pendingReviews.length > 0 ? 'text-amber-600' : 'text-emerald-600'}`} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {pendingReviews.length} reseñas sin respuesta
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      Incluye respuestas sugeridas por IA listas para revisar
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-blue-700 shrink-0">Revisar</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                Tu posición en {profile.city.split(',')[0]}
              </h2>
              <MapPin className="w-4 h-4 text-slate-400" />
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 text-left font-medium">Negocio</th>
                    <th className="py-2 text-right font-medium">Reseñas</th>
                    <th className="py-2 text-right font-medium">Nota</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr className="bg-blue-50/50 font-semibold text-slate-900">
                    <td className="py-2.5 pr-2">{profile.name} (Tú)</td>
                    <td className="py-2.5 text-right font-mono-tabular">{profile.currentReviewsCount}</td>
                    <td className="py-2.5 text-right font-mono-tabular">{profile.currentRating.toFixed(1)}</td>
                  </tr>
                  {diagnosis.competitors.map((comp) => (
                    <tr key={comp.name} className="text-slate-600">
                      <td className="py-2.5 pr-2">{comp.name}</td>
                      <td className="py-2.5 text-right font-mono-tabular">{comp.reviews}</td>
                      <td className="py-2.5 text-right font-mono-tabular">{comp.rating.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
