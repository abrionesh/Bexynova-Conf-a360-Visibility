export type NavSection =
  | 'resultados'
  | 'diagnostico'
  | 'conexiones'
  | 'plan'
  | 'reputacion'
  | 'bandeja'
  | 'contenido'
  | 'planes';

export interface BusinessProfile {
  id: string;
  name: string;
  city: string;
  sector: string;
  website: string;
  phone: string;
  googleProfileStatus: string;
  instagramHandle: string;
  currentReviewsCount: number;
  currentRating: number;
  photoUrl: string;
  ownerName: string;
  ownerAvatarUrl: string;
}

export interface DiagnosisArea {
  id: string;
  name: string;
  score: number;
  status: 'critical' | 'warning' | 'good';
  finding: string;
  recommendation: string;
  impactLabel: string;
}

export interface CompetitorBenchmark {
  name: string;
  reviews: number;
  rating: number;
  postsPerMonth: number;
  hasWhatsapp: boolean;
}

export interface PriorityAction {
  title: string;
  whyItMatters: string;
  expectedOutcome: string;
  estimatedMinutes: number;
  recommendedMode: 'diy' | 'guided' | 'done_for_you';
}

export type ExecutionMode = 'diy' | 'guided' | 'done_for_you';

export interface ActionTask {
  id: string;
  timeframe: 'Semana 1' | 'Semana 2' | 'Semana 3' | 'Mes 2' | 'Mes 3';
  title: string;
  description: string;
  steps: string[];
  expectedResult: string;
  category: string;
  mode: ExecutionMode;
  completed: boolean;
}

export interface GoogleReviewSnippet {
  author: string;
  text: string;
  url: string;
}

export interface SocialPresenceItem {
  platform: string;
  status: 'encontrado' | 'parcial' | 'no_detectado' | string;
  profileUrl: string;
  searchUrl: string;
  summary: string;
}

export interface DirectoryPresenceItem {
  name: string;
  status: 'encontrado' | 'parcial' | 'no_detectado' | string;
  url: string;
  searchUrl: string;
  summary: string;
}

export interface AiVisibilityCheckItem {
  engine: string;
  status: 'visible' | 'parcial' | 'ausente' | string;
  whatAiSays: string;
  testUrl: string;
}

export interface VerifiedGroundingLink {
  title: string;
  url: string;
  sourceType: 'google_maps' | 'google_search';
}

export interface DiscoveryData {
  googleMapsData: {
    placeTitle: string;
    mapsUrl: string;
    reviewsUrl: string;
    ratingFound: number;
    reviewsCountFound: number;
    reviewsSummary: string;
    reviewSnippets: GoogleReviewSnippet[];
  };
  socialPresence: SocialPresenceItem[];
  directoryPresence: DirectoryPresenceItem[];
  aiVisibilityChecks: AiVisibilityCheckItem[];
  verifiedLinks: VerifiedGroundingLink[];
  quickUrls: Record<string, string>;
  searchedAt: string;
}

export interface DiagnosisResult {
  overallScore: number;
  summary: string;
  areas: DiagnosisArea[];
  competitors: CompetitorBenchmark[];
  topThreeActions: PriorityAction[];
  actionPlan: ActionTask[];
  createdAt: string;
  discovery?: DiscoveryData;
}

export interface ReviewItem {
  id: string;
  reviewerName: string;
  rating: number;
  date: string;
  comment: string;
  source?: 'Google' | 'Instagram';
  externalCommentId?: string;
  status: 'pending' | 'replied' | 'alert';
  replyText?: string;
  recoveryTip?: string;
  autoDecision?: 'auto_ready' | 'needs_approval';
}

export type ReplyAutomationMode = 'manual' | 'semi' | 'auto_positive';

export interface ReplyAutomationSettings {
  mode: ReplyAutomationMode;
  tone: string;
  includeWhatsappOnNegative: boolean;
  signature: string;
}

export interface GoogleBusinessService {
  name: string;
  summary: string;
  priceHint: string;
}

export interface GoogleBusinessDraft {
  optimizedTitle: string;
  primaryCategory: string;
  secondaryCategories: string[];
  description: string;
  recommendedHours: string;
  services: GoogleBusinessService[];
  welcomePost: string;
  locationName?: string;
}

export type LeadChannel = 'WhatsApp' | 'Formulario' | 'Instagram' | 'Llamada' | 'Reserva';

export type LeadStage =
  | 'Nuevo lead'
  | 'Presupuesto'
  | 'Reserva'
  | 'Cliente recurrente'
  | 'Oportunidad perdida';

export interface LeadItem {
  id: string;
  customerName: string;
  contact: string;
  channel: LeadChannel;
  stage: LeadStage;
  message: string;
  receivedLabel: string;
  hoursWithoutReply: number;
  estimatedValueEur: number;
  lastReply?: string;
}

export type ContentChannel = 'Google Business' | 'Instagram' | 'Facebook' | 'Web';

export interface ContentPiece {
  id: string;
  weekNumber: number;
  scheduledDate: string;
  dayLabel: string;
  channel: ContentChannel;
  format?: 'Imagen' | 'Vídeo / Reel' | 'Carrusel' | string;
  title: string;
  caption: string;
  callToAction: string;
  localKeywords: string[];
  photoIdea: string;
  reelHook: string;
  bestTime: string;
  mediaType?: 'none' | 'image' | 'video' | 'ai_graphic';
  mediaDataUrl?: string;
  mediaFileName?: string;
  status: 'borrador' | 'aprobado' | 'publicado';
}

export interface BusinessWorkspace {
  profile: BusinessProfile;
  diagnosis: DiagnosisResult;
  reviews: ReviewItem[];
  leads: LeadItem[];
  content: ContentPiece[];
  googleBusinessDraft?: GoogleBusinessDraft;
  automationSettings?: ReplyAutomationSettings;
  metrics: {
    monthlyCalls: number;
    whatsappClicks: number;
    quoteRequests: number;
    closedSalesEur: number;
    reviewsGainedMonth: number;
    postsPublishedMonth: number;
    avgResponseHours: number;
  };
}
