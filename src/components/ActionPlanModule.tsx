import React, { useState } from 'react';
import { CheckCircle2, Circle, ChevronDown, ChevronUp, MessageCircle, Wrench, Users } from 'lucide-react';
import { ActionTask, BusinessWorkspace, ExecutionMode } from '../types';

interface ActionPlanModuleProps {
  workspace: BusinessWorkspace;
  onToggleTask: (taskId: string) => void;
  onChangeMode: (taskId: string, mode: ExecutionMode) => void;
}

const TIMEFRAMES: Array<'Todas' | ActionTask['timeframe']> = [
  'Todas',
  'Semana 1',
  'Semana 2',
  'Semana 3',
  'Mes 2',
  'Mes 3',
];

export const ActionPlanModule: React.FC<ActionPlanModuleProps> = ({
  workspace,
  onToggleTask,
  onChangeMode,
}) => {
  const [filterTimeframe, setFilterTimeframe] = useState<'Todas' | ActionTask['timeframe']>('Todas');
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(
    workspace.diagnosis.actionPlan[0]?.id ?? null
  );
  const [supportRequestedIds, setSupportRequestedIds] = useState<Record<string, boolean>>({});

  const tasks = workspace.diagnosis.actionPlan;
  const filteredTasks =
    filterTimeframe === 'Todas'
      ? tasks
      : tasks.filter((t) => t.timeframe === filterTimeframe);

  const completedCount = tasks.filter((t) => t.completed).length;
  const progressPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const modeDescription = (mode: ExecutionMode) => {
    if (mode === 'diy') {
      return 'Sigue la guía paso a paso a tu ritmo sin coste adicional.';
    }
    if (mode === 'guided') {
      return 'Sesión guiada de 25 min o soporte directo por WhatsApp con un especialista.';
    }
    return 'El equipo de Bexynova Confía360 lo configura y ejecuta por ti para que no pierdas tiempo.';
  };

  const handleRequestSupport = (taskId: string) => {
    setSupportRequestedIds((prev) => ({ ...prev, [taskId]: true }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Plan de acción inteligente 30 / 60 / 90 días
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Cada tarea se adapta a {workspace.profile.name}. Tú eliges si la haces solo, con ayuda o si la delegas en Confía360.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-4 shrink-0">
          <div>
            <p className="text-xs text-slate-500">Progreso del plan</p>
            <p className="font-display text-lg font-bold font-mono-tabular text-slate-900">
              {completedCount} de {tasks.length} tareas ({progressPct}%)
            </p>
          </div>
          <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-blue-700 rounded-full transition-all" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </div>

      {/* Timeframe Segmented Filter */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
        {TIMEFRAMES.map((tf) => (
          <button
            key={tf}
            type="button"
            onClick={() => setFilterTimeframe(tf)}
            className={`px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filterTimeframe === tf
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tf}
          </button>
        ))}
      </div>

      {/* Tasks List */}
      <div className="space-y-4">
        {filteredTasks.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <p className="text-sm font-medium text-slate-700">
              No hay tareas en este tramo temporal.
            </p>
          </div>
        ) : (
          filteredTasks.map((task) => {
            const isExpanded = expandedTaskId === task.id;
            const requested = !!supportRequestedIds[task.id];

            return (
              <div
                key={task.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className="mt-0.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-full text-slate-400 hover:text-blue-700 cursor-pointer shrink-0"
                      aria-label={task.completed ? 'Marcar como pendiente' : 'Marcar como completada'}
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                      ) : (
                        <Circle className="w-6 h-6" />
                      )}
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-blue-700">{task.timeframe}</span>
                        <span aria-hidden="true">·</span>
                        <span>{task.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className={task.completed ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                          {task.completed ? 'Completada' : 'Pendiente'}
                        </span>
                      </div>

                      <h2
                        className={`font-display text-base font-bold ${
                          task.completed ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {task.title}
                      </h2>
                      <p className="text-sm text-slate-600 leading-relaxed">{task.description}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 self-start cursor-pointer"
                  >
                    <span>{isExpanded ? 'Ocultar detalle' : 'Cómo hacerlo'}</span>
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>

                {isExpanded && (
                  <div className="px-5 sm:px-6 pb-6 pt-4 border-t border-slate-100 bg-slate-50/50 space-y-5">
                    {/* 3 Execution Mode Selector */}
                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-2">
                        Elige cómo quieres ejecutar esta tarea
                      </p>
                      <div className="inline-flex flex-wrap gap-1 p-1 bg-slate-200/80 rounded-lg">
                        <button
                          type="button"
                          onClick={() => onChangeMode(task.id, 'diy')}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            task.mode === 'diy' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>Hazlo tú</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeMode(task.id, 'guided')}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            task.mode === 'guided' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Hazlo con ayuda</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeMode(task.id, 'done_for_you')}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            task.mode === 'done_for_you' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>Hazlo Confía360</span>
                        </button>
                      </div>
                      <p className="mt-2 text-xs text-slate-600">{modeDescription(task.mode)}</p>
                    </div>

                    {task.mode === 'diy' ? (
                      <div className="space-y-2.5">
                        <p className="text-xs font-semibold text-slate-700">Guía paso a paso</p>
                        <ol className="space-y-2">
                          {task.steps.map((step, i) => (
                            <li key={step} className="flex items-start gap-2.5 text-sm text-slate-700">
                              <span className="font-mono-tabular text-xs font-bold text-blue-700 mt-0.5">
                                {i + 1}.
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-slate-200 bg-white rounded-lg p-4">
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-slate-900">
                            {task.mode === 'guided'
                              ? 'Acompañamiento guiado por WhatsApp o videollamada'
                              : 'Ejecución delegada en el equipo Confía360'}
                          </p>
                          <p className="text-xs text-slate-600">
                            {task.mode === 'guided'
                              ? 'Un asesor revisa tu ficha contigo paso a paso hasta dejarlo publicado.'
                              : 'Preparamos el material, te lo enviamos para aprobar y lo dejamos activo en tu negocio.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRequestSupport(task.id)}
                          disabled={requested}
                          className={`rounded-lg px-4 py-2.5 min-h-[42px] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            requested
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-blue-700 text-white hover:bg-blue-800'
                          }`}
                        >
                          {requested
                            ? 'Solicitud registrada'
                            : task.mode === 'guided'
                            ? 'Pedir sesión guiada'
                            : 'Solicitar ejecución Confía360'}
                        </button>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                      <span className="text-emerald-800 font-medium">
                        Qué resultado esperar: {task.expectedResult}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
