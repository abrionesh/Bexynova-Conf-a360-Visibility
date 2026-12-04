import React, { useState } from 'react';
import {
  Clock,
  Loader2,
  Plus,
  Send,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { BusinessWorkspace, LeadChannel, LeadItem, LeadStage } from '../types';

interface UnifiedInboxModuleProps {
  workspace: BusinessWorkspace;
  onUpdateLead: (leadId: string, updates: Partial<LeadItem>) => void;
  onAddLead: (lead: LeadItem) => void;
}

const CHANNELS: Array<'Todos' | LeadChannel> = [
  'Todos',
  'WhatsApp',
  'Instagram',
  'Formulario',
  'Llamada',
  'Reserva',
];

const STAGES: LeadStage[] = [
  'Nuevo lead',
  'Presupuesto',
  'Reserva',
  'Cliente recurrente',
  'Oportunidad perdida',
];

export const UnifiedInboxModule: React.FC<UnifiedInboxModuleProps> = ({
  workspace,
  onUpdateLead,
  onAddLead,
}) => {
  const { leads, profile } = workspace;
  const [channelFilter, setChannelFilter] = useState<'Todos' | LeadChannel>('Todos');
  const [selectedLeadId, setSelectedLeadId] = useState<string>(leads[0]?.id ?? '');
  const [replyText, setReplyText] = useState('');
  const [isDrafting, setIsDrafting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showNewLeadForm, setShowNewLeadForm] = useState(false);

  const [newName, setNewName] = useState('');
  const [newContact, setNewContact] = useState('');
  const [newChannel, setNewChannel] = useState<LeadChannel>('WhatsApp');
  const [newMessage, setNewMessage] = useState('');
  const [newValue, setNewValue] = useState('90');

  const filteredLeads =
    channelFilter === 'Todos' ? leads : leads.filter((l) => l.channel === channelFilter);

  const selectedLead =
    leads.find((l) => l.id === selectedLeadId) ?? filteredLeads[0] ?? leads[0];

  const overdueCount = leads.filter(
    (l) => l.hoursWithoutReply >= 24 && l.stage !== 'Oportunidad perdida'
  ).length;
  const attendedCount = leads.filter((l) => l.hoursWithoutReply < 24).length;
  const quotesOrBookings = leads.filter(
    (l) => l.stage === 'Presupuesto' || l.stage === 'Reserva' || l.stage === 'Cliente recurrente'
  ).length;

  const handleSuggestReply = async () => {
    if (!selectedLead) return;
    setIsDrafting(true);
    setErrorMsg(null);
    try {
      const response = await fetch('/api/lead-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: profile.name,
          sector: profile.sector,
          customerName: selectedLead.customerName,
          channel: selectedLead.channel,
          message: selectedLead.message,
          stage: selectedLead.stage,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo sugerir una respuesta.');
      }
      setReplyText(data.suggestedReply || '');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al generar respuesta.');
    } finally {
      setIsDrafting(false);
    }
  };

  const handleSendReply = () => {
    if (!selectedLead || !replyText.trim()) return;
    onUpdateLead(selectedLead.id, {
      lastReply: replyText.trim(),
      hoursWithoutReply: 0,
      stage: selectedLead.stage === 'Nuevo lead' ? 'Presupuesto' : selectedLead.stage,
    });
    setReplyText('');
  };

  const handleCreateLead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newMessage.trim()) return;
    const item: LeadItem = {
      id: `lead-${Date.now()}`,
      customerName: newName.trim(),
      contact: newContact.trim() || 'Contacto directo',
      channel: newChannel,
      stage: 'Nuevo lead',
      message: newMessage.trim(),
      receivedLabel: 'Ahora mismo',
      hoursWithoutReply: 0,
      estimatedValueEur: Number(newValue) || 75,
    };
    onAddLead(item);
    setSelectedLeadId(item.id);
    setNewName('');
    setNewContact('');
    setNewMessage('');
    setShowNewLeadForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Captación y bandeja única
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            WhatsApp, Instagram, formularios web y llamadas perdidas en un solo lugar para no perder ni un contacto.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewLeadForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white hover:bg-blue-800 transition-colors self-start sm:self-auto cursor-pointer whitespace-nowrap"
        >
          <UserPlus className="w-4 h-4" />
          <span>{showNewLeadForm ? 'Cerrar alta' : 'Registrar contacto'}</span>
        </button>
      </div>

      {/* Conversion Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Contactos recibidos</p>
          <p className="mt-1 font-display text-2xl font-bold font-mono-tabular text-slate-900">
            {leads.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Atendidos a tiempo</p>
          <p className="mt-1 font-display text-2xl font-bold font-mono-tabular text-slate-900">
            {attendedCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">En presupuesto o reserva</p>
          <p className="mt-1 font-display text-2xl font-bold font-mono-tabular text-slate-900">
            {quotesOrBookings}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Alerta +24h sin responder</p>
          <p
            className={`mt-1 font-display text-2xl font-bold font-mono-tabular ${
              overdueCount > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {overdueCount}
          </p>
        </div>
      </div>

      {/* Add Lead Form */}
      {showNewLeadForm && (
        <form
          onSubmit={handleCreateLead}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-base font-bold text-slate-900">
            Añadir llamada o contacto manual
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <input
              type="text"
              required
              placeholder="Nombre del cliente *"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Teléfono o usuario"
              value={newContact}
              onChange={(e) => setNewContact(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={newChannel}
              onChange={(e) => setNewChannel(e.target.value as LeadChannel)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {CHANNELS.filter((c) => c !== 'Todos').map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              placeholder="Valor estimado €"
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <textarea
            rows={2}
            required
            placeholder="Qué ha preguntado o solicitado el cliente..."
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewLeadForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Guardar en bandeja</span>
            </button>
          </div>
        </form>
      )}

      {/* Channel Segmented Filter */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
        {CHANNELS.map((ch) => (
          <button
            key={ch}
            type="button"
            onClick={() => setChannelFilter(ch)}
            className={`px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              channelFilter === ch ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {ch}
          </button>
        ))}
      </div>

      {/* Split Master-Detail Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {filteredLeads.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              No hay contactos en este canal.
            </div>
          ) : (
            filteredLeads.map((lead) => {
              const isSelected = selectedLead?.id === lead.id;
              const isOverdue = lead.hoursWithoutReply >= 24 && lead.stage !== 'Oportunidad perdida';

              return (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => {
                    setSelectedLeadId(lead.id);
                    setReplyText('');
                    setErrorMsg(null);
                  }}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 truncate">
                      {lead.customerName}
                    </span>
                    <span className="text-xs font-mono-tabular font-semibold text-slate-700 shrink-0">
                      {lead.estimatedValueEur} €
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{lead.channel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{lead.stage}</span>
                    <span aria-hidden="true">·</span>
                    <span>{lead.receivedLabel}</span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 line-clamp-2">{lead.message}</p>
                  {isOverdue && (
                    <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{lead.hoursWithoutReply}h sin respuesta</span>
                    </p>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Detail Pane */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          {selectedLead ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {selectedLead.customerName}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedLead.channel} · {selectedLead.contact} · Valor estimado{' '}
                    <span className="font-mono-tabular font-semibold text-slate-800">
                      {selectedLead.estimatedValueEur} €
                    </span>
                  </p>
                </div>

                <div>
                  <label htmlFor="lead-stage-select" className="sr-only">
                    Etapa del contacto
                  </label>
                  <select
                    id="lead-stage-select"
                    value={selectedLead.stage}
                    onChange={(e) =>
                      onUpdateLead(selectedLead.id, { stage: e.target.value as LeadStage })
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold text-slate-500 mb-1">
                    Mensaje recibido ({selectedLead.receivedLabel})
                  </p>
                  <p className="text-sm text-slate-800 leading-relaxed">{selectedLead.message}</p>
                </div>

                {selectedLead.lastReply && (
                  <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-4">
                    <p className="text-xs font-semibold text-blue-800 mb-1">Última respuesta enviada</p>
                    <p className="text-sm text-slate-800 leading-relaxed">{selectedLead.lastReply}</p>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                  {errorMsg}
                </div>
              )}

              <div className="pt-2 space-y-3 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="lead-reply-box" className="text-xs font-semibold text-slate-700">
                    Responder por {selectedLead.channel}
                  </label>
                  <button
                    type="button"
                    onClick={handleSuggestReply}
                    disabled={isDrafting}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 min-h-[36px] text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                  >
                    {isDrafting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                    )}
                    <span>Redactar respuesta rápida con IA</span>
                  </button>
                </div>

                <textarea
                  id="lead-reply-box"
                  rows={3}
                  placeholder="Escribe tu respuesta o genera una sugerencia con IA para confirmar cita o presupuesto..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSendReply}
                    disabled={!replyText.trim()}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Registrar y enviar respuesta</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">Selecciona un contacto para ver su ficha.</p>
          )}
        </div>
      </div>
    </div>
  );
};
