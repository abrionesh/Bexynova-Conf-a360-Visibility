import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { DEFAULT_WORKSPACES } from './data/defaultWorkspace';
import {
  BusinessProfile,
  BusinessWorkspace,
  ContentPiece,
  DiagnosisResult,
  DiscoveryData,
  ExecutionMode,
  GoogleBusinessDraft,
  LeadItem,
  NavSection,
  ReplyAutomationSettings,
  ReviewItem,
} from './types';
import { NavigationShell } from './components/Navigation';
import { ResultsDashboard } from './components/ResultsDashboard';
import { DiagnosisModule } from './components/DiagnosisModule';
import { ConnectionsHubModule } from './components/ConnectionsHubModule';
import { ActionPlanModule } from './components/ActionPlanModule';
import { ReputationModule } from './components/ReputationModule';
import { UnifiedInboxModule } from './components/UnifiedInboxModule';
import { LocalContentModule } from './components/LocalContentModule';
import { PlansModule } from './components/PlansModule';
import { OfflineIndicator } from './components/OfflineIndicator';

const STORAGE_KEY = 'bexynova_confia360_workspaces_v3';

function normalizeWorkspace(ws: BusinessWorkspace): BusinessWorkspace {
  const fallback = DEFAULT_WORKSPACES.find((d) => d.profile.id === ws.profile.id);
  const normalizedContent: ContentPiece[] = (ws.content ?? []).map((piece, idx) => ({
    ...piece,
    weekNumber: piece.weekNumber ?? Math.min(4, Math.floor(idx / 2) + 1),
    scheduledDate: piece.scheduledDate ?? '2026-12-09',
    format: piece.format ?? 'Imagen',
    mediaType:
      piece.mediaType === 'video' && piece.mediaDataUrl?.startsWith('blob:')
        ? 'none'
        : piece.mediaType ?? 'none',
    mediaDataUrl:
      piece.mediaDataUrl?.startsWith('blob:') ? undefined : piece.mediaDataUrl,
  }));

  return {
    ...ws,
    diagnosis: {
      ...ws.diagnosis,
      discovery: ws.diagnosis.discovery ?? fallback?.diagnosis.discovery,
    },
    reviews: (ws.reviews ?? []).map((r) => ({
      ...r,
      source: r.source ?? 'Google',
    })),
    content: normalizedContent,
    googleBusinessDraft: ws.googleBusinessDraft ?? fallback?.googleBusinessDraft,
    automationSettings: ws.automationSettings ?? fallback?.automationSettings ?? {
      mode: 'semi',
      tone: 'Cercano y agradecido',
      includeWhatsappOnNegative: true,
      signature: `Equipo de ${ws.profile.name}`,
    },
  };
}

export default function App() {
  const [workspaces, setWorkspaces] = useState<BusinessWorkspace[]>(() => {
    try {
      const saved =
        localStorage.getItem(STORAGE_KEY) ??
        localStorage.getItem('bexynova_confia360_workspaces_v2') ??
        localStorage.getItem('bexynova_confia360_workspaces_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((ws: BusinessWorkspace) => normalizeWorkspace(ws));
        }
      }
    } catch {
      // Ignore storage parsing errors
    }
    return DEFAULT_WORKSPACES;
  });

  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(
    () => workspaces[0]?.profile.id ?? DEFAULT_WORKSPACES[0].profile.id
  );
  const [activeSection, setActiveSection] = useState<NavSection>('resultados');
  const [openDiagnosisForm, setOpenDiagnosisForm] = useState(false);

  useEffect(() => {
    registerSW({ immediate: true });
  }, []);

  useEffect(() => {
    try {
      const serializable = workspaces.map((ws) => ({
        ...ws,
        content: ws.content.map((c) =>
          c.mediaType === 'video' || c.mediaDataUrl?.startsWith('blob:')
            ? { ...c, mediaDataUrl: undefined }
            : c
        ),
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // Ignore storage quota errors
    }
  }, [workspaces]);

  const activeWorkspace =
    workspaces.find((w) => w.profile.id === activeWorkspaceId) ?? workspaces[0];

  const updateActiveWorkspace = (
    updater: (prev: BusinessWorkspace) => BusinessWorkspace
  ) => {
    setWorkspaces((prevList) =>
      prevList.map((w) => (w.profile.id === activeWorkspace.profile.id ? updater(w) : w))
    );
  };

  const handleStartNewDiagnosis = () => {
    setOpenDiagnosisForm(true);
    setActiveSection('diagnostico');
  };

  const handleDiagnosisGenerated = (
    newProfile: BusinessProfile,
    newDiagnosis: DiagnosisResult
  ) => {
    const googleSnippets: ReviewItem[] = (
      newDiagnosis.discovery?.googleMapsData?.reviewSnippets ?? []
    ).map((snip, idx) => ({
      id: `g-rev-${Date.now()}-${idx}`,
      reviewerName: snip.author || 'Reseña de Google',
      rating: newProfile.currentRating >= 4 ? 5 : 4,
      date: 'Google Maps',
      comment: snip.text,
      source: 'Google',
      status: 'pending' as const,
    }));

    const newWorkspace: BusinessWorkspace = {
      profile: newProfile,
      diagnosis: newDiagnosis,
      reviews:
        googleSnippets.length > 0
          ? googleSnippets
          : [
              {
                id: `rev-${Date.now()}-1`,
                reviewerName: 'Cliente local reciente',
                rating: 5,
                date: 'Hace 3 días',
                comment: `Muy buena atención en ${newProfile.name}, todo rápido y claro en ${newProfile.city}.`,
                source: 'Google',
                status: 'pending',
              },
            ],
      leads: [
        {
          id: `lead-${Date.now()}-1`,
          customerName: 'Nuevo contacto web',
          contact: newProfile.phone,
          channel: 'WhatsApp',
          stage: 'Nuevo lead',
          message: `Hola, os encontré buscando ${newProfile.sector} en ${newProfile.city}. ¿Tenéis disponibilidad esta semana?`,
          receivedLabel: 'Hoy',
          hoursWithoutReply: 2,
          estimatedValueEur: 95,
        },
      ],
      content: [
        {
          id: `cnt-${Date.now()}-1`,
          weekNumber: 1,
          scheduledDate: '2026-12-09',
          dayLabel: 'Semana 1 · Propuesta inicial',
          channel: 'Google Business',
          format: 'Imagen',
          title: `${newProfile.name} en ${newProfile.city}: atención directa y cita fácil`,
          caption: `¿Buscas ${newProfile.sector.toLowerCase()} en ${newProfile.city}? Escríbenos directo y te orientamos sin compromiso.`,
          callToAction: `Escríbenos por WhatsApp al ${newProfile.phone} para reservar.`,
          localKeywords: [
            `${newProfile.sector.toLowerCase()} en ${newProfile.city}`,
            newProfile.name,
            `citas ${newProfile.city}`,
          ],
          photoIdea: 'Foto luminosa de la entrada o equipo preparado para atender hoy.',
          reelHook: `Si vives en ${newProfile.city} y buscas atención cercana, mira esto...`,
          bestTime: 'Martes · 10:30 h',
          mediaType: 'none',
          status: 'borrador',
        },
      ],
      automationSettings: {
        mode: 'semi',
        tone: 'Cercano y agradecido',
        includeWhatsappOnNegative: true,
        signature: `Equipo de ${newProfile.name}`,
      },
      metrics: {
        monthlyCalls: 24,
        whatsappClicks: 38,
        quoteRequests: 14,
        closedSalesEur: 1450,
        reviewsGainedMonth: 4,
        postsPublishedMonth: 2,
        avgResponseHours: 4.5,
      },
    };

    setWorkspaces((prev) => [newWorkspace, ...prev]);
    setActiveWorkspaceId(newWorkspace.profile.id);
    setOpenDiagnosisForm(false);
  };

  const handleDiscoveryUpdated = (discovery: DiscoveryData) => {
    updateActiveWorkspace((ws) => {
      const existingComments = new Set(ws.reviews.map((r) => r.comment.trim()));
      const newGoogleReviews: ReviewItem[] = (discovery.googleMapsData?.reviewSnippets ?? [])
        .filter((s) => s.text && !existingComments.has(s.text.trim()))
        .map((s, idx) => ({
          id: `g-live-${Date.now()}-${idx}`,
          reviewerName: s.author || 'Reseña en Google',
          rating: discovery.googleMapsData.ratingFound >= 4 ? 5 : 4,
          date: 'Google Maps',
          comment: s.text,
          source: 'Google',
          status: 'pending' as const,
        }));

      return {
        ...ws,
        profile: {
          ...ws.profile,
          currentRating:
            discovery.googleMapsData.ratingFound > 0
              ? discovery.googleMapsData.ratingFound
              : ws.profile.currentRating,
          currentReviewsCount:
            discovery.googleMapsData.reviewsCountFound > 0
              ? discovery.googleMapsData.reviewsCountFound
              : ws.profile.currentReviewsCount,
        },
        diagnosis: {
          ...ws.diagnosis,
          discovery,
        },
        reviews: [...newGoogleReviews, ...ws.reviews],
      };
    });
  };

  const handleSaveGoogleDraft = (draft: GoogleBusinessDraft) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      googleBusinessDraft: draft,
    }));
  };

  const handleSaveAutomationSettings = (settings: ReplyAutomationSettings) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      automationSettings: settings,
    }));
  };

  const handleSyncInstagramComments = (
    comments: Array<{
      id: string;
      username: string;
      text: string;
      timestamp: string;
      postCaption: string;
    }>
  ) => {
    updateActiveWorkspace((ws) => {
      const existingIds = new Set(
        ws.reviews.map((r) => r.externalCommentId).filter(Boolean)
      );
      const fresh: ReviewItem[] = comments
        .filter((c) => !existingIds.has(c.id))
        .map((c) => ({
          id: `ig-${c.id}`,
          reviewerName: `@${c.username}`,
          rating: 5,
          date: 'Instagram',
          comment: c.text,
          source: 'Instagram',
          externalCommentId: c.id,
          status: 'pending',
        }));

      if (fresh.length === 0) return ws;
      return {
        ...ws,
        reviews: [...fresh, ...ws.reviews],
      };
    });
  };

  const handleToggleTask = (taskId: string) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      diagnosis: {
        ...ws.diagnosis,
        actionPlan: ws.diagnosis.actionPlan.map((t) =>
          t.id === taskId ? { ...t, completed: !t.completed } : t
        ),
      },
    }));
  };

  const handleChangeTaskMode = (taskId: string, mode: ExecutionMode) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      diagnosis: {
        ...ws.diagnosis,
        actionPlan: ws.diagnosis.actionPlan.map((t) =>
          t.id === taskId ? { ...t, mode } : t
        ),
      },
    }));
  };

  const handleSaveReviewReply = (
    reviewId: string,
    replyText: string,
    recoveryTip?: string
  ) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      reviews: ws.reviews.map((r) =>
        r.id === reviewId
          ? {
              ...r,
              status: 'replied',
              replyText,
              recoveryTip: recoveryTip ?? r.recoveryTip,
            }
          : r
      ),
    }));
  };

  const handleLogReviewRequest = () => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      metrics: {
        ...ws.metrics,
        reviewsGainedMonth: ws.metrics.reviewsGainedMonth + 1,
      },
    }));
  };

  const handleUpdateLead = (leadId: string, updates: Partial<LeadItem>) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      leads: ws.leads.map((l) => (l.id === leadId ? { ...l, ...updates } : l)),
    }));
  };

  const handleAddLead = (lead: LeadItem) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      leads: [lead, ...ws.leads],
      metrics: {
        ...ws.metrics,
        quoteRequests: ws.metrics.quoteRequests + 1,
      },
    }));
  };

  const handleAddContent = (piece: ContentPiece) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      content: [piece, ...ws.content],
    }));
  };

  const handleAddCalendarItems = (pieces: ContentPiece[], replaceExisting: boolean) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      content: replaceExisting ? pieces : [...pieces, ...ws.content],
    }));
  };

  const handleUpdateContentStatus = (
    id: string,
    status: ContentPiece['status']
  ) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      content: ws.content.map((c) => (c.id === id ? { ...c, status } : c)),
      metrics:
        status === 'publicado'
          ? {
              ...ws.metrics,
              postsPublishedMonth: ws.metrics.postsPublishedMonth + 1,
            }
          : ws.metrics,
    }));
  };

  const handleUpdateContentPiece = (
    id: string,
    updates: Partial<ContentPiece>
  ) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      content: ws.content.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    }));
  };

  const pendingLeadsCount = activeWorkspace.leads.filter(
    (l) => l.hoursWithoutReply >= 24 && l.stage !== 'Oportunidad perdida'
  ).length;
  const pendingReviewsCount = activeWorkspace.reviews.filter(
    (r) => r.status !== 'replied'
  ).length;

  return (
    <>
      <NavigationShell
        activeSection={activeSection}
        onSelectSection={(sec) => {
          if (sec !== 'diagnostico') setOpenDiagnosisForm(false);
          setActiveSection(sec);
        }}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspace.profile.id}
        onSelectWorkspace={(id) => {
          setActiveWorkspaceId(id);
          setOpenDiagnosisForm(false);
        }}
        onStartNewDiagnosis={handleStartNewDiagnosis}
        pendingLeadsCount={pendingLeadsCount}
        pendingReviewsCount={pendingReviewsCount}
      >
        {activeSection === 'resultados' && (
          <ResultsDashboard
            workspace={activeWorkspace}
            onNavigate={setActiveSection}
            onStartNewDiagnosis={handleStartNewDiagnosis}
          />
        )}

        {activeSection === 'diagnostico' && (
          <DiagnosisModule
            key={`${activeWorkspace.profile.id}-${openDiagnosisForm}`}
            workspace={activeWorkspace}
            showFormInitially={openDiagnosisForm}
            onDiagnosisGenerated={handleDiagnosisGenerated}
            onDiscoveryUpdated={handleDiscoveryUpdated}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'conexiones' && (
          <ConnectionsHubModule
            workspace={activeWorkspace}
            onSaveGoogleDraft={handleSaveGoogleDraft}
            onSaveAutomationSettings={handleSaveAutomationSettings}
            onSyncInstagramComments={handleSyncInstagramComments}
          />
        )}

        {activeSection === 'plan' && (
          <ActionPlanModule
            workspace={activeWorkspace}
            onToggleTask={handleToggleTask}
            onChangeMode={handleChangeTaskMode}
          />
        )}

        {activeSection === 'reputacion' && (
          <ReputationModule
            workspace={activeWorkspace}
            onSaveReply={handleSaveReviewReply}
            onLogReviewRequest={handleLogReviewRequest}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'bandeja' && (
          <UnifiedInboxModule
            workspace={activeWorkspace}
            onUpdateLead={handleUpdateLead}
            onAddLead={handleAddLead}
          />
        )}

        {activeSection === 'contenido' && (
          <LocalContentModule
            workspace={activeWorkspace}
            onAddContent={handleAddContent}
            onAddCalendarItems={handleAddCalendarItems}
            onUpdateStatus={handleUpdateContentStatus}
            onUpdateContentPiece={handleUpdateContentPiece}
          />
        )}

        {activeSection === 'planes' && <PlansModule onNavigate={setActiveSection} />}
      </NavigationShell>

      <OfflineIndicator />
    </>
  );
}
