import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { NavSection } from '../types';

interface PlansModuleProps {
  onNavigate: (section: NavSection) => void;
}

const PLANS = [
  {
    id: 'diagnostico',
    name: 'Diagnóstico',
    audience: 'Cualquier negocio local',
    price: '0 €',
    cadence: 'Escaneo inicial gratuito',
    limits: '1 informe de 7 áreas · 3 acciones prioritarias · Resumen exportable PDF',
    highlights: [
      'Puntuación de presencia digital 0–100',
      'Comparativa frente a 3 competidores de tu zona',
      'Guía clara de qué puedes hacer hoy tú mismo',
    ],
    cta: 'Ejecutar escaneo gratuito',
    actionSection: 'diagnostico' as NavSection,
  },
  {
    id: 'esencial',
    name: 'Esencial',
    audience: 'Autónomos y microempresas',
    price: '39 €',
    cadence: 'al mes · sin permanencia',
    limits: '1 ficha Google · Circuito de reseñas · Plantillas WhatsApp · Panel básico',
    highlights: [
      'Solicitud ética de reseñas por WhatsApp y SMS',
      'Respuestas sugeridas por IA revisables en un clic',
      'Bandeja básica de llamadas y mensajes con avisos',
    ],
    cta: 'Solicitar plan Esencial',
    actionSection: 'reputacion' as NavSection,
  },
  {
    id: 'pro',
    name: 'Pro',
    audience: 'Pymes con equipo',
    price: '89 €',
    cadence: 'al mes · recomendado para crecer',
    limits: 'Redes + Google · Contenido local IA · Bandeja CRM completa · Competidores',
    highlights: [
      'Todo lo incluido en el plan Esencial',
      'Calendario mensual de contenido local y guiones de Reels',
      'Bandeja única multicanal con alertas de +24h sin responder',
    ],
    cta: 'Explorar herramientas Pro',
    actionSection: 'contenido' as NavSection,
  },
  {
    id: 'confia360plus',
    name: 'Confía360+',
    audience: 'Negocios que quieren resultados acompañados',
    price: '190 €',
    cadence: 'al mes · software + acompañamiento humano',
    limits: 'Herramienta completa + sesión mensual 1:1 + ejecución parcial delegada',
    highlights: [
      'Acompañamiento mensual con especialista asignado',
      'Ejecución de tareas clave bajo modalidad Hazlo Confía360',
      'Conexión con ecosistema Confía360: web, CRM y formación',
    ],
    cta: 'Ver plan 30/60/90',
    actionSection: 'plan' as NavSection,
  },
];

export const PlansModule: React.FC<PlansModuleProps> = ({ onNavigate }) => {
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);

  return (
    <div className="space-y-8">
      <div className="max-w-3xl">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Planes escalables y ecosistema Bexynova Confía360
        </h1>
        <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
          No te vendemos tecnología: te ayudamos a que tu negocio sea visible, reciba más oportunidades y pueda crecer sin depender de agencias ni complicaciones.
        </p>
      </div>

      {/* Pricing Matrix Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {PLANS.map((plan) => {
          const isPro = plan.id === 'pro';
          const requested = selectedPlan === plan.id;

          return (
            <div
              key={plan.id}
              className={`bg-white rounded-xl p-6 flex flex-col justify-between gap-5 ${
                isPro ? 'border-2 border-blue-700' : 'border border-slate-200'
              }`}
            >
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-semibold text-blue-700">{plan.audience}</p>
                  <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
                    {plan.name}
                  </h2>
                </div>

                <div>
                  <span className="font-display text-3xl font-bold font-mono-tabular text-slate-900">
                    {plan.price}
                  </span>
                  <span className="ml-1.5 text-xs text-slate-500">{plan.cadence}</span>
                </div>

                <p className="text-xs text-slate-600 pb-3 border-b border-slate-100 leading-relaxed">
                  {plan.limits}
                </p>

                <ul className="space-y-2.5 text-xs text-slate-700">
                  {plan.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    if (plan.id === 'diagnostico') {
                      onNavigate('diagnostico');
                    } else {
                      setSelectedPlan(plan.id);
                    }
                  }}
                  className={`w-full rounded-lg px-4 py-2.5 min-h-[44px] text-xs font-semibold transition-colors cursor-pointer ${
                    isPro
                      ? 'bg-blue-700 text-white hover:bg-blue-800'
                      : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {requested ? 'Plan preseleccionado' : plan.cta}
                </button>
                {requested && (
                  <p className="text-[11px] text-emerald-700 text-center">
                    Hemos anotado tu interés en {plan.name}. Puedes probar las herramientas desde el menú.
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Why Confía360 vs Generic SaaS */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Cómo acompañamos a tu negocio paso a paso
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Del diagnóstico inicial a las ventas reales, con puente directo a formación y soporte humano.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="py-3 px-6 font-semibold">Área</th>
                <th className="py-3 px-6 font-semibold">Herramienta estándar</th>
                <th className="py-3 px-6 font-semibold text-blue-800">Bexynova Confía360 Visibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              <tr>
                <td className="py-3.5 px-6 font-semibold text-slate-900">Diagnóstico</td>
                <td className="py-3.5 px-6 text-slate-600">Lista larga de fallos técnicos</td>
                <td className="py-3.5 px-6 text-slate-800">Puntuación 0–100 en 7 áreas y solo 3 acciones prioritarias</td>
              </tr>
              <tr>
                <td className="py-3.5 px-6 font-semibold text-slate-900">Ejecución</td>
                <td className="py-3.5 px-6 text-slate-600">Solo software sin acompañamiento</td>
                <td className="py-3.5 px-6 text-slate-800">Eliges en cada tarea: Hazlo tú, Hazlo con ayuda o Hazlo Confía360</td>
              </tr>
              <tr>
                <td className="py-3.5 px-6 font-semibold text-slate-900">Reputación</td>
                <td className="py-3.5 px-6 text-slate-600">Responder reseñas que llegan solas</td>
                <td className="py-3.5 px-6 text-slate-800">Circuito ético de solicitud por WhatsApp + respuesta IA + recuperación</td>
              </tr>
              <tr>
                <td className="py-3.5 px-6 font-semibold text-slate-900">Captación</td>
                <td className="py-3.5 px-6 text-slate-600">Mensajes dispersos en varios canales</td>
                <td className="py-3.5 px-6 text-slate-800">Bandeja única con alertas a las 24h y seguimiento de conversión</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
