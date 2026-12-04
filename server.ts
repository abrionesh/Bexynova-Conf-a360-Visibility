import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAppBaseUrl(): string {
  const raw = process.env.APP_URL || `http://localhost:${PORT}`;
  return raw.replace(/\/+$/, '');
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

const sessionTokens = new Map<
  string,
  {
    googleAccessToken?: string;
    googleRefreshToken?: string;
    instagramAccessToken?: string;
    instagramUserId?: string;
    instagramUsername?: string;
    pageId?: string;
  }
>();

function getOrCreateSessionId(req: express.Request, res: express.Response): string {
  const cookies = parseCookies(req.headers.cookie);
  let sid = cookies['c360_sid'];
  if (!sid) {
    sid = `sid_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    res.cookie('c360_sid', sid, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      maxAge: 1000 * 60 * 60 * 24 * 7,
    });
  }
  if (!sessionTokens.has(sid)) {
    sessionTokens.set(sid, {});
  }
  return sid;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY no está configurada en el entorno del servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return {
      status: 500,
      message: 'Falta la clave de API de Gemini en el servidor (Settings > Secrets).',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('400')) {
    return {
      status: 400,
      message: 'La clave de Gemini no es válida o no tiene permisos. Revísala en Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Se ha alcanzado el límite de solicitudes de IA. Inténtalo de nuevo en unos segundos.',
    };
  }
  return {
    status: 500,
    message: `No se pudo completar el análisis con IA: ${raw}`,
  };
}

interface RawGroundingLink {
  title: string;
  url: string;
  sourceType: 'google_maps' | 'google_search';
}

interface RawReviewSnippet {
  author: string;
  text: string;
  url: string;
}

interface GroundedDiscoveryBundle {
  mapsText: string;
  socialSearchText: string;
  directorySearchText: string;
  mapsPrimaryUrl: string;
  mapsPlaceTitle: string;
  reviewSnippets: RawReviewSnippet[];
  verifiedLinks: RawGroundingLink[];
}

function extractGroundingFromResponse(
  response: unknown,
  sourceType: 'google_maps' | 'google_search'
): {
  links: RawGroundingLink[];
  snippets: RawReviewSnippet[];
  mapsUrl: string;
  mapsTitle: string;
} {
  const r = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
          maps?: {
            uri?: string;
            title?: string;
            placeAnswerSources?: {
              reviewSnippets?: Array<{
                uri?: string;
                reviewUri?: string;
                text?: string;
                snippet?: string;
                originalText?: { text?: string };
                authorAttribution?: { displayName?: string };
              }>;
            };
          };
        }>;
      };
    }>;
  };

  const chunks = r?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const links: RawGroundingLink[] = [];
  const snippets: RawReviewSnippet[] = [];
  let mapsUrl = '';
  let mapsTitle = '';

  for (const chunk of chunks) {
    if (chunk.maps?.uri) {
      if (!mapsUrl) {
        mapsUrl = chunk.maps.uri;
        mapsTitle = chunk.maps.title || 'Ficha en Google Maps';
      }
      links.push({
        title: chunk.maps.title || 'Google Maps',
        url: chunk.maps.uri,
        sourceType: 'google_maps',
      });
      const rawSnips = chunk.maps.placeAnswerSources?.reviewSnippets ?? [];
      for (const snip of rawSnips) {
        const text =
          snip.originalText?.text || snip.text || snip.snippet || '';
        if (text) {
          snippets.push({
            author: snip.authorAttribution?.displayName || 'Reseña en Google',
            text,
            url: snip.reviewUri || snip.uri || chunk.maps.uri,
          });
        }
      }
    }
    if (chunk.web?.uri) {
      links.push({
        title: chunk.web.title || chunk.web.uri,
        url: chunk.web.uri,
        sourceType,
      });
    }
  }

  return { links, snippets, mapsUrl, mapsTitle };
}

async function runLiveBusinessDiscovery(
  ai: GoogleGenAI,
  businessName: string,
  city: string,
  sector: string,
  website?: string,
  instagramHandle?: string
): Promise<GroundedDiscoveryBundle> {
  const queryBase = `"${businessName}" ${city}`;

  const [mapsRes, socialRes, dirRes] = await Promise.allSettled([
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Busca en Google Maps la ficha de "${businessName}" en ${city} (${sector}). Resume dirección, teléfono, web, horario, nota media, número aproximado de reseñas y lo que opinan los clientes en sus reseñas.`,
      config: {
        tools: [{ googleMaps: {} }],
      },
    }),
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Busca la presencia en redes sociales de "${businessName}" en ${city} (${sector}). Comprueba si aparece perfil o actividad en:
1. Meta / Facebook
2. Instagram ${instagramHandle ? `(${instagramHandle})` : ''}
3. TikTok
4. LinkedIn
5. YouTube
Indica qué perfiles existen realmente y resume qué se encuentra en cada red.`,
      config: {
        tools: [{ googleSearch: {} }],
      },
    }),
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Busca en internet información pública, directorios locales y buscadores sobre ${queryBase} (${sector})${website ? ` y web ${website}` : ''}:
- Web oficial
- Google / reseñas de Google
- Páginas Amarillas, QDQ, Yelp, TripAdvisor, Trustpilot, Doctoralia/sectoriales
- Bing, Apple Maps y menciones en prensa o directorios
Resume todos los datos encontrados y qué información aparece si un usuario pregunta por este negocio a un asistente de IA.`,
      config: {
        tools: [{ googleSearch: {} }],
      },
    }),
  ]);

  const mapsText = mapsRes.status === 'fulfilled' ? mapsRes.value.text ?? '' : '';
  const socialSearchText = socialRes.status === 'fulfilled' ? socialRes.value.text ?? '' : '';
  const directorySearchText = dirRes.status === 'fulfilled' ? dirRes.value.text ?? '' : '';

  const mapsExtracted =
    mapsRes.status === 'fulfilled'
      ? extractGroundingFromResponse(mapsRes.value, 'google_maps')
      : { links: [], snippets: [], mapsUrl: '', mapsTitle: '' };
  const socialExtracted =
    socialRes.status === 'fulfilled'
      ? extractGroundingFromResponse(socialRes.value, 'google_search')
      : { links: [], snippets: [], mapsUrl: '', mapsTitle: '' };
  const dirExtracted =
    dirRes.status === 'fulfilled'
      ? extractGroundingFromResponse(dirRes.value, 'google_search')
      : { links: [], snippets: [], mapsUrl: '', mapsTitle: '' };

  const dedupMap = new Map<string, RawGroundingLink>();
  for (const link of [
    ...mapsExtracted.links,
    ...socialExtracted.links,
    ...dirExtracted.links,
  ]) {
    if (link.url && !dedupMap.has(link.url)) {
      dedupMap.set(link.url, link);
    }
  }

  return {
    mapsText,
    socialSearchText,
    directorySearchText,
    mapsPrimaryUrl: mapsExtracted.mapsUrl,
    mapsPlaceTitle: mapsExtracted.mapsTitle,
    reviewSnippets: mapsExtracted.snippets,
    verifiedLinks: Array.from(dedupMap.values()),
  };
}

function buildQuickSearchUrls(businessName: string, city: string, sector: string) {
  const qBusiness = encodeURIComponent(`${businessName} ${city}`);
  const qReviews = encodeURIComponent(`${businessName} ${city} reseñas google`);
  const qAiPrompt = encodeURIComponent(
    `¿Qué información, servicios y opiniones conoces de "${businessName}" en ${city} (${sector})?`
  );
  return {
    googleMapsSearch: `https://www.google.com/maps/search/?api=1&query=${qBusiness}`,
    googleReviewsSearch: `https://www.google.com/search?q=${qReviews}`,
    googleSearch: `https://www.google.com/search?q=${qBusiness}`,
    bingSearch: `https://www.bing.com/search?q=${qBusiness}`,
    appleMapsSearch: `https://maps.apple.com/?q=${qBusiness}`,
    facebookSearch: `https://www.facebook.com/search/top/?q=${qBusiness}`,
    instagramSearch: `https://www.google.com/search?q=${encodeURIComponent(`site:instagram.com ${businessName} ${city}`)}`,
    tiktokSearch: `https://www.tiktok.com/search?q=${qBusiness}`,
    linkedinSearch: `https://www.linkedin.com/search/results/all/?keywords=${qBusiness}`,
    youtubeSearch: `https://www.youtube.com/results?search_query=${qBusiness}`,
    paginasAmarillasSearch: `https://www.paginasamarillas.es/search/all-ac/all-ma/all-ci/all-ba/all-pu/all-nc/1?what=${encodeURIComponent(businessName)}&where=${encodeURIComponent(city)}`,
    chatgptTestUrl: `https://chatgpt.com/?q=${qAiPrompt}`,
    perplexityTestUrl: `https://www.perplexity.ai/search?q=${qAiPrompt}`,
    geminiTestUrl: `https://www.google.com/search?udm=50&q=${qAiPrompt}`,
    copilotTestUrl: `https://copilot.microsoft.com/?q=${qAiPrompt}`,
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // =========================================================================
  // OAUTH CONNECTIONS: GOOGLE BUSINESS PROFILE & INSTAGRAM (META GRAPH API)
  // =========================================================================

  app.get('/api/integrations/status', (req, res) => {
    const sid = getOrCreateSessionId(req, res);
    const tokens = sessionTokens.get(sid) ?? {};
    const appBase = getAppBaseUrl();

    res.json({
      googleBusiness: {
        configured: Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET),
        connected: Boolean(tokens.googleAccessToken),
        callbackUrl: `${appBase}/auth/google/callback`,
      },
      instagram: {
        configured: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET),
        connected: Boolean(tokens.instagramAccessToken),
        username: tokens.instagramUsername || '',
        callbackUrl: `${appBase}/auth/instagram/callback`,
      },
    });
  });

  app.get('/api/oauth/google/url', (req, res) => {
    const sid = getOrCreateSessionId(req, res);
    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const redirectUri = `${getAppBaseUrl()}/auth/google/callback`;

    if (!clientId) {
      return res.status(400).json({
        configured: false,
        redirectUri,
        error: 'Falta configurar GOOGLE_OAUTH_CLIENT_ID y GOOGLE_OAUTH_CLIENT_SECRET en Secrets.',
      });
    }

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/business.manage',
      access_type: 'offline',
      prompt: 'consent',
      state: sid,
    });

    res.json({
      configured: true,
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      redirectUri,
    });
  });

  const handleGoogleCallback = async (req: express.Request, res: express.Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    const redirectUri = `${getAppBaseUrl()}/auth/google/callback`;

    if (!code || !clientId || !clientSecret) {
      return res.status(400).send('<p>No se pudo completar la autorización de Google Business Profile.</p>');
    }

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      const tokenData = (await tokenRes.json()) as { access_token?: string; refresh_token?: string };
      if (!tokenRes.ok || !tokenData.access_token) {
        return res.status(400).send('<p>Error al intercambiar el código de Google Business Profile.</p>');
      }

      const sid = state || getOrCreateSessionId(req, res);
      const existing = sessionTokens.get(sid) ?? {};
      sessionTokens.set(sid, {
        ...existing,
        googleAccessToken: tokenData.access_token,
        googleRefreshToken: tokenData.refresh_token || existing.googleRefreshToken,
      });

      res.send(`
        <html>
          <body style="font-family:sans-serif;padding:24px;">
            <script>
              if (window.opener) {
                window.opener.postMessage({ type: 'OAUTH_GOOGLE_SUCCESS' }, '*');
                window.close();
              } else {
                window.location.href = '/';
              }
            </script>
            <p>Google Business Profile conectado correctamente. Puedes cerrar esta ventana.</p>
          </body>
        </html>
      `);
    } catch {
      res.status(500).send('<p>Error conectando con Google Business Profile.</p>');
    }
  };

  app.get(['/auth/google/callback', '/auth/google/callback/'], handleGoogleCallback);

  app.get('/api/oauth/instagram/url', (req, res) => {
    const sid = getOrCreateSessionId(req, res);
    const appId = process.env.META_APP_ID;
    const redirectUri = `${getAppBaseUrl()}/auth/instagram/callback`;

    if (!appId) {
      return res.status(400).json({
        configured: false,
        redirectUri,
        error: 'Falta configurar META_APP_ID y META_APP_SECRET en Secrets.',
      });
    }

    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'instagram_basic,instagram_manage_comments,instagram_content_publish,pages_show_list,pages_read_engagement',
      state: sid,
    });

    res.json({
      configured: true,
      url: `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`,
      redirectUri,
    });
  });

  const handleInstagramCallback = async (req: express.Request, res: express.Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const appId = process.env.META_APP_ID;
    const appSecret = process.env.META_APP_SECRET;
    const redirectUri = `${getAppBaseUrl()}/auth/instagram/callback`;

    if (!code || !appId || !appSecret) {
      return res.status(400).send('<p>No se pudo completar la autorización de Instagram.</p>');
    }

    try {
      const tokenUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
      tokenUrl.searchParams.set('client_id', appId);
      tokenUrl.searchParams.set('client_secret', appSecret);
      tokenUrl.searchParams.set('redirect_uri', redirectUri);
      tokenUrl.searchParams.set('code', code);

      const tokenRes = await fetch(tokenUrl.toString());
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenRes.ok || !tokenData.access_token) {
        return res.status(400).send('<p>Error al obtener token de Meta / Instagram.</p>');
      }

      const pagesRes = await fetch(
        `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,instagram_business_account{id,username}&access_token=${encodeURIComponent(
          tokenData.access_token
        )}`
      );
      const pagesData = (await pagesRes.json()) as {
        data?: Array<{
          id: string;
          instagram_business_account?: { id: string; username?: string };
        }>;
      };
      const igAccount = pagesData.data?.find((p) => p.instagram_business_account?.id);

      const sid = state || getOrCreateSessionId(req, res);
      const existing = sessionTokens.get(sid) ?? {};
      sessionTokens.set(sid, {
        ...existing,
        instagramAccessToken: tokenData.access_token,
        pageId: igAccount?.id,
        instagramUserId: igAccount?.instagram_business_account?.id,
        instagramUsername: igAccount?.instagram_business_account?.username || 'Instagram Business',
      });

      res.send(`
        <html>
          <body style="font-family:sans-serif;padding:24px;">
            <script>
              if (window.opener) {
                window.opener.postMessage({ type: 'OAUTH_INSTAGRAM_SUCCESS' }, '*');
                window.close();
              } else {
                window.location.href = '/';
              }
            </script>
            <p>Instagram conectado correctamente. Puedes cerrar esta ventana.</p>
          </body>
        </html>
      `);
    } catch {
      res.status(500).send('<p>Error conectando con Meta / Instagram.</p>');
    }
  };

  app.get(['/auth/instagram/callback', '/auth/instagram/callback/'], handleInstagramCallback);

  app.post('/api/integrations/disconnect', (req, res) => {
    const sid = getOrCreateSessionId(req, res);
    const { provider } = req.body ?? {};
    const current = sessionTokens.get(sid) ?? {};
    if (provider === 'google') {
      delete current.googleAccessToken;
      delete current.googleRefreshToken;
    } else if (provider === 'instagram') {
      delete current.instagramAccessToken;
      delete current.instagramUserId;
      delete current.instagramUsername;
      delete current.pageId;
    }
    sessionTokens.set(sid, current);
    res.json({ ok: true });
  });

  // Google Business Profile: list locations if connected
  app.get('/api/integrations/google-business/locations', async (req, res) => {
    const sid = getOrCreateSessionId(req, res);
    const token = sessionTokens.get(sid)?.googleAccessToken;
    if (!token) {
      return res.status(401).json({ error: 'Conecta primero tu cuenta de Google Business Profile.' });
    }
    try {
      const accRes = await fetch('https://mybusinessaccountmanagement.googleapis.com/v1/accounts', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const accData = (await accRes.json()) as { accounts?: Array<{ name: string; accountName?: string }> };
      const firstAccount = accData.accounts?.[0]?.name;
      if (!firstAccount) {
        return res.json({ accounts: [], locations: [] });
      }
      const locRes = await fetch(
        `https://mybusinessbusinessinformation.googleapis.com/v1/${firstAccount}/locations?readMask=name,title,storefrontAddress,phoneNumbers,websiteUri,profile`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const locData = (await locRes.json()) as { locations?: unknown[] };
      return res.json({
        accountName: firstAccount,
        locations: locData.locations ?? [],
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'No se pudieron leer las ubicaciones de Google Business.',
      });
    }
  });

  // Google Business Profile: AI optimization draft (create or improve profile)
  app.post('/api/integrations/google-business/optimize', async (req, res) => {
    try {
      const { businessName, city, sector, website, phone, currentDescription, servicesNote } = req.body ?? {};
      if (!businessName || !city) {
        return res.status(400).json({ error: 'Indica nombre del negocio y ciudad para optimizar la ficha.' });
      }

      const ai = getAiClient();
      const prompt = `Prepara una propuesta completa para crear o mejorar la ficha de Google Business Profile de este negocio local:
- Nombre comercial: ${businessName}
- Ciudad / Barrio: ${city}
- Sector: ${sector || 'Negocio local'}
- Web: ${website || 'Sin web'}
- Teléfono: ${phone || 'No indicado'}
- Descripción actual: ${currentDescription || 'Incompleta o vacía'}
- Servicios clave o diferencial: ${servicesNote || 'Atención cercana y reserva rápida'}

Devuelve JSON con:
- optimizedTitle: nombre comercial limpio sin spam de palabras clave
- primaryCategory: categoría principal exacta recomendada para Google Business en España
- secondaryCategories: 3 categorías secundarias útiles
- description: descripción optimizada de hasta 700 caracteres con búsquedas locales naturales
- recommendedHours: horario comercial sugerido (incluyendo sábado si aplica al sector)
- services: 5 servicios con nombre, descripción breve de 1 línea y precio orientativo o "Consultar"
- welcomePost: primera publicación de Novedad lista para publicar en la ficha de Google`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Eres especialista en Google Business Profile para pymes y autónomos de Bexynova Confía360 Visibility. Redactas fichas que convierten visitas en llamadas y rutas en Google Maps.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              optimizedTitle: { type: Type.STRING },
              primaryCategory: { type: Type.STRING },
              secondaryCategories: { type: Type.ARRAY, items: { type: Type.STRING } },
              description: { type: Type.STRING },
              recommendedHours: { type: Type.STRING },
              services: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    priceHint: { type: Type.STRING },
                  },
                  required: ['name', 'summary', 'priceHint'],
                },
              },
              welcomePost: { type: Type.STRING },
            },
            required: [
              'optimizedTitle',
              'primaryCategory',
              'secondaryCategories',
              'description',
              'recommendedHours',
              'services',
              'welcomePost',
            ],
          },
        },
      });

      return res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Google Business Profile: apply update or create location when connected
  app.post('/api/integrations/google-business/apply', async (req, res) => {
    const sid = getOrCreateSessionId(req, res);
    const token = sessionTokens.get(sid)?.googleAccessToken;
    if (!token) {
      return res.status(401).json({
        error: 'No hay sesión activa con Google Business Profile. Conecta tu cuenta primero.',
      });
    }

    const { locationName, accountName, title, description, websiteUri, phone } = req.body ?? {};
    try {
      if (locationName) {
        const updateRes = await fetch(
          `https://mybusinessbusinessinformation.googleapis.com/v1/${locationName}?updateMask=title,websiteUri,phoneNumbers.primaryPhone,profile.description`,
          {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              title,
              websiteUri,
              phoneNumbers: phone ? { primaryPhone: phone } : undefined,
              profile: description ? { description } : undefined,
            }),
          }
        );
        const body = await updateRes.json();
        if (!updateRes.ok) {
          return res.status(updateRes.status).json({ error: body?.error?.message || 'Error actualizando ficha en Google.' });
        }
        return res.json({ ok: true, action: 'updated', data: body });
      }

      if (accountName) {
        const createRes = await fetch(
          `https://mybusinessbusinessinformation.googleapis.com/v1/${accountName}/locations`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              languageCode: 'es',
              title,
              websiteUri,
              phoneNumbers: phone ? { primaryPhone: phone } : undefined,
              profile: description ? { description } : undefined,
            }),
          }
        );
        const body = await createRes.json();
        if (!createRes.ok) {
          return res.status(createRes.status).json({ error: body?.error?.message || 'Error creando ficha en Google.' });
        }
        return res.json({ ok: true, action: 'created', data: body });
      }

      return res.status(400).json({ error: 'Indica cuenta o ubicación de Google Business Profile.' });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Error llamando a Google Business API.' });
    }
  });

  // Instagram: fetch live comments when connected
  app.get('/api/integrations/instagram/comments', async (req, res) => {
    const sid = getOrCreateSessionId(req, res);
    const session = sessionTokens.get(sid);
    if (!session?.instagramAccessToken || !session.instagramUserId) {
      return res.status(401).json({ error: 'Conecta primero tu cuenta profesional de Instagram.' });
    }
    try {
      const igRes = await fetch(
        `https://graph.facebook.com/v21.0/${session.instagramUserId}/media?fields=id,caption,permalink,timestamp,comments{id,text,username,timestamp}&limit=8&access_token=${encodeURIComponent(
          session.instagramAccessToken
        )}`
      );
      const data = (await igRes.json()) as {
        data?: Array<{
          id: string;
          caption?: string;
          permalink?: string;
          comments?: { data?: Array<{ id: string; text: string; username: string; timestamp: string }> };
        }>;
      };
      const items = (data.data ?? []).flatMap((media) =>
        (media.comments?.data ?? []).map((c) => ({
          id: c.id,
          username: c.username,
          text: c.text,
          timestamp: c.timestamp,
          postCaption: media.caption || 'Publicación de Instagram',
          postUrl: media.permalink || '',
        }))
      );
      return res.json({ comments: items });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Error leyendo comentarios de Instagram.' });
    }
  });

  // Instagram: reply to a live comment when connected
  app.post('/api/integrations/instagram/reply', async (req, res) => {
    const sid = getOrCreateSessionId(req, res);
    const token = sessionTokens.get(sid)?.instagramAccessToken;
    const { commentId, message } = req.body ?? {};
    if (!token) {
      return res.status(401).json({ error: 'Conecta tu cuenta profesional de Instagram para publicar la respuesta.' });
    }
    if (!commentId || !message) {
      return res.status(400).json({ error: 'Falta ID del comentario o texto de respuesta.' });
    }
    try {
      const replyRes = await fetch(
        `https://graph.facebook.com/v21.0/${commentId}/replies`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message, access_token: token }),
        }
      );
      const body = await replyRes.json();
      if (!replyRes.ok) {
        return res.status(replyRes.status).json({ error: body?.error?.message || 'Error publicando respuesta en Instagram.' });
      }
      return res.json({ ok: true, id: body.id });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Error enviando respuesta a Instagram.' });
    }
  });

  // Automation triage for Google reviews & Instagram comments (semi-auto / auto-positive)
  app.post('/api/reputation/auto-triage', async (req, res) => {
    try {
      const { businessName, sector, city, tone, mode, items } = req.body ?? {};
      if (!businessName || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'No hay comentarios o reseñas pendientes para procesar.' });
      }

      const ai = getAiClient();
      const prompt = `Procesa estos comentarios/reseñas de ${businessName} (${sector} en ${city}) en modo "${mode === 'auto_positive' ? 'Automático para positivos y revisión manual en negativos' : 'Semiautomático (borrador revisable)'}" con tono "${tone || 'Cercano y agradecido'}":

${items
  .map(
    (it: { id: string; source: string; author: string; rating?: number; text: string }) =>
      `- ID: ${it.id} | Canal: ${it.source} | Autor: ${it.author} | Valoración: ${it.rating ?? 'N/A'} | Texto: "${it.text}"`
  )
  .join('\n')}

Para cada elemento devuelve:
- id
- sentiment: "positive" | "neutral" | "negative"
- decision: "auto_ready" (si es positivo y sin quejas) o "needs_approval" (si es negativo, queja, duda de precio o modo semiautomático)
- draftedReply: respuesta natural, cálida y breve
- internalNote: nota breve si requiere atención humana`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Eres asistente de reputación y atención en Google e Instagram de Bexynova Confía360 Visibility. Nunca respondas de forma robótica ni automatices respuestas ante una queja.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                sentiment: { type: Type.STRING },
                decision: { type: Type.STRING },
                draftedReply: { type: Type.STRING },
                internalNote: { type: Type.STRING },
              },
              required: ['id', 'sentiment', 'decision', 'draftedReply', 'internalNote'],
            },
          },
        },
      });

      return res.json({ results: JSON.parse((response.text ?? '[]').trim()) });
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // =========================================================================
  // WEEKLY & MONTHLY AI CONTENT CALENDAR GENERATOR
  // =========================================================================

  app.post('/api/calendar-generate', async (req, res) => {
    try {
      const { businessName, sector, city, horizon, goal, focusServices } = req.body ?? {};
      if (!businessName || !city) {
        return res.status(400).json({ error: 'Falta nombre del negocio y ciudad.' });
      }

      const isMonthly = horizon === 'month';
      const count = isMonthly ? 8 : 4;
      const ai = getAiClient();

      const prompt = `Genera un calendario editorial sugerido ${isMonthly ? 'MENSUAL (4 semanas, 2 publicaciones clave por semana = 8 piezas)' : 'SEMANAL (esta semana, 4 piezas de alto impacto)'} para:
- Negocio: ${businessName}
- Sector: ${sector || 'Comercio local'}
- Ciudad: ${city}
- Objetivo: ${goal || 'Atraer clientes de la zona por WhatsApp, llamadas y reservas'}
- Servicios destacados: ${focusServices || 'Servicios principales y preguntas frecuentes'}

Distribuye las publicaciones entre Google Business, Instagram, Facebook y Web/TikTok.
Para cada pieza devuelve:
- weekNumber: número de semana (1 a 4 si es mensual, 1 si es semanal)
- dayLabel: ej. "Martes · Semana 1"
- scheduledDate: fecha sugerida en formato YYYY-MM-DD partiendo de la semana actual (diciembre 2026)
- channel: "Google Business" | "Instagram" | "Facebook" | "Web"
- format: "Imagen" | "Vídeo / Reel" | "Carrusel"
- title: titular claro
- caption: texto cercano con búsqueda local natural
- callToAction: CTA hacia WhatsApp, cita o visita
- localKeywords: 3 frases locales
- photoIdea: qué foto o vídeo real puede subir el dueño con el móvil, o qué plantilla visual usar
- reelHook: frase inicial de 3s para vídeo corto
- bestTime: franja horaria recomendada`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            `Eres director de contenidos locales de Bexynova Confía360 Visibility. Genera exactamente ${count} piezas variadas, prácticas y adaptadas a ${city}.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                weekNumber: { type: Type.INTEGER },
                dayLabel: { type: Type.STRING },
                scheduledDate: { type: Type.STRING },
                channel: { type: Type.STRING },
                format: { type: Type.STRING },
                title: { type: Type.STRING },
                caption: { type: Type.STRING },
                callToAction: { type: Type.STRING },
                localKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                photoIdea: { type: Type.STRING },
                reelHook: { type: Type.STRING },
                bestTime: { type: Type.STRING },
              },
              required: [
                'weekNumber',
                'dayLabel',
                'scheduledDate',
                'channel',
                'format',
                'title',
                'caption',
                'callToAction',
                'localKeywords',
                'photoIdea',
                'reelHook',
                'bestTime',
              ],
            },
          },
        },
      });

      return res.json({ items: JSON.parse((response.text ?? '[]').trim()) });
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // =========================================================================
  // EXISTING DISCOVERY, DIAGNOSIS, REPUTATION, CONTENT & LEADS ROUTES
  // =========================================================================

  app.post('/api/discover', async (req, res) => {
    try {
      const { businessName, city, sector, website, instagramHandle } = req.body ?? {};
      if (!businessName || !city) {
        return res.status(400).json({ error: 'Indica nombre del negocio y ciudad para buscar fuentes.' });
      }

      const ai = getAiClient();
      const discovery = await runLiveBusinessDiscovery(
        ai,
        businessName,
        city,
        sector || 'negocio local',
        website,
        instagramHandle
      );
      const quickUrls = buildQuickSearchUrls(businessName, city, sector || 'negocio local');

      const synthesisPrompt = `A partir de esta búsqueda en vivo en Google Maps y Google Search sobre "${businessName}" en ${city} (${sector || 'negocio local'}):

[DATOS GOOGLE MAPS]
${discovery.mapsText || 'Sin ficha exacta devuelta por Maps.'}

[BÚSQUEDA EN REDES SOCIALES]
${discovery.socialSearchText || 'Sin resultados detallados.'}

[BÚSQUEDA EN DIRECTORIOS, WEB Y BUSCADORES]
${discovery.directorySearchText || 'Sin resultados detallados.'}

[ENLACES REALES LOCALIZADOS]
${discovery.verifiedLinks.map((l) => `- ${l.title}: ${l.url}`).join('\n') || 'Ningún enlace directo verificado en grounding.'}

Estructura el informe de presencia localizada en JSON:
1. googleMapsData: lugar encontrado, rating aproximado si aparece (0 si no consta), cantidad de reseñas si aparece (0 si no consta), resumen claro de reseñas y extractos disponibles.
2. socialPresence: evalúa exactamente estas 5 redes: "Meta (Facebook)", "Instagram", "TikTok", "LinkedIn", "YouTube". Para cada una indica status ("encontrado" | "parcial" | "no_detectado"), profileUrl (usa la URL real encontrada en los enlaces si existe, si no cadena vacía ""), summary (qué se ha encontrado o qué falta).
3. directoryPresence: evalúa exactamente estos 5 canales: "Web oficial", "Google Maps y Reseñas", "Bing y Apple Maps", "Páginas Amarillas / QDQ", "Yelp / TripAdvisor / Otros directorios". Para cada uno indica status ("encontrado" | "parcial" | "no_detectado"), url (URL real encontrada o ""), summary.
4. aiVisibilityChecks: evalúa estos 4 asistentes de IA ("ChatGPT", "Perplexity", "Google AI / Gemini", "Copilot / Bing"): status ("visible" | "parcial" | "ausente") según la coherencia y densidad de datos públicos encontrados en web/directorios/reseñas, y whatAiSays (qué respondería hoy la IA si alguien pregunta por ${businessName} en ${city}).`;

      const structured = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: synthesisPrompt,
        config: {
          systemInstruction:
            'Eres auditor de visibilidad local en Confía360 Visibility. Nunca inventes URLs ni reseñas falsas: usa exclusivamente las URLs reales proporcionadas en [ENLACES REALES LOCALIZADOS] o deja url vacío si no se encontró.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              googleMapsData: {
                type: Type.OBJECT,
                properties: {
                  placeTitle: { type: Type.STRING },
                  ratingFound: { type: Type.NUMBER },
                  reviewsCountFound: { type: Type.INTEGER },
                  reviewsSummary: { type: Type.STRING },
                },
                required: ['placeTitle', 'ratingFound', 'reviewsCountFound', 'reviewsSummary'],
              },
              socialPresence: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    platform: { type: Type.STRING },
                    status: { type: Type.STRING },
                    profileUrl: { type: Type.STRING },
                    summary: { type: Type.STRING },
                  },
                  required: ['platform', 'status', 'profileUrl', 'summary'],
                },
              },
              directoryPresence: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    status: { type: Type.STRING },
                    url: { type: Type.STRING },
                    summary: { type: Type.STRING },
                  },
                  required: ['name', 'status', 'url', 'summary'],
                },
              },
              aiVisibilityChecks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    engine: { type: Type.STRING },
                    status: { type: Type.STRING },
                    whatAiSays: { type: Type.STRING },
                  },
                  required: ['engine', 'status', 'whatAiSays'],
                },
              },
            },
            required: ['googleMapsData', 'socialPresence', 'directoryPresence', 'aiVisibilityChecks'],
          },
        },
      });

      const parsed = JSON.parse((structured.text ?? '{}').trim());

      const mapsUrl = discovery.mapsPrimaryUrl || quickUrls.googleMapsSearch;
      const reviewsUrl = discovery.mapsPrimaryUrl || quickUrls.googleReviewsSearch;

      const enrichedSocial = (parsed.socialPresence || []).map((item: { platform: string; status: string; profileUrl: string; summary: string }) => {
        let fallbackSearchUrl = quickUrls.googleSearch;
        const lower = item.platform.toLowerCase();
        if (lower.includes('facebook') || lower.includes('meta')) fallbackSearchUrl = quickUrls.facebookSearch;
        else if (lower.includes('instagram')) fallbackSearchUrl = quickUrls.instagramSearch;
        else if (lower.includes('tiktok')) fallbackSearchUrl = quickUrls.tiktokSearch;
        else if (lower.includes('linkedin')) fallbackSearchUrl = quickUrls.linkedinSearch;
        else if (lower.includes('youtube')) fallbackSearchUrl = quickUrls.youtubeSearch;

        return { ...item, searchUrl: fallbackSearchUrl };
      });

      const enrichedDirectories = (parsed.directoryPresence || []).map((item: { name: string; status: string; url: string; summary: string }) => {
        let fallbackSearchUrl = quickUrls.googleSearch;
        const lower = item.name.toLowerCase();
        if (lower.includes('maps') || lower.includes('google')) fallbackSearchUrl = mapsUrl;
        else if (lower.includes('bing') || lower.includes('apple')) fallbackSearchUrl = quickUrls.bingSearch;
        else if (lower.includes('amarillas') || lower.includes('qdq')) fallbackSearchUrl = quickUrls.paginasAmarillasSearch;

        return { ...item, searchUrl: fallbackSearchUrl };
      });

      const enrichedAiChecks = (parsed.aiVisibilityChecks || []).map((item: { engine: string; status: string; whatAiSays: string }) => {
        let testUrl = quickUrls.chatgptTestUrl;
        const lower = item.engine.toLowerCase();
        if (lower.includes('perplexity')) testUrl = quickUrls.perplexityTestUrl;
        else if (lower.includes('gemini') || lower.includes('google')) testUrl = quickUrls.geminiTestUrl;
        else if (lower.includes('copilot') || lower.includes('bing')) testUrl = quickUrls.copilotTestUrl;

        return { ...item, testUrl };
      });

      return res.json({
        googleMapsData: {
          placeTitle: parsed.googleMapsData?.placeTitle || discovery.mapsPlaceTitle || businessName,
          mapsUrl,
          reviewsUrl,
          ratingFound: parsed.googleMapsData?.ratingFound ?? 0,
          reviewsCountFound: parsed.googleMapsData?.reviewsCountFound ?? 0,
          reviewsSummary: parsed.googleMapsData?.reviewsSummary || discovery.mapsText,
          reviewSnippets: discovery.reviewSnippets,
        },
        socialPresence: enrichedSocial,
        directoryPresence: enrichedDirectories,
        aiVisibilityChecks: enrichedAiChecks,
        verifiedLinks: discovery.verifiedLinks,
        quickUrls,
        searchedAt: new Date().toLocaleString('es-ES', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/diagnose', async (req, res) => {
    try {
      const {
        businessName,
        city,
        sector,
        website,
        phone,
        googleProfileStatus,
        instagramHandle,
        currentReviewsCount,
        currentRating,
      } = req.body ?? {};

      if (!businessName || !city || !sector) {
        return res.status(400).json({ error: 'Introduce nombre del negocio, ciudad y sector para generar el diagnóstico.' });
      }

      const ai = getAiClient();

      const discovery = await runLiveBusinessDiscovery(
        ai,
        businessName,
        city,
        sector,
        website,
        instagramHandle
      );
      const quickUrls = buildQuickSearchUrls(businessName, city, sector);

      const prompt = `Analiza la presencia digital real de este negocio local y genera un Diagnóstico Confía360 completo en español cercano, práctico y sin tecnicismos:
- Nombre del negocio: ${businessName}
- Ciudad / Zona: ${city}
- Sector: ${sector}
- Web declarada: ${website || 'Sin web declarada'}
- WhatsApp / Teléfono: ${phone || 'No indicado'}
- Estado ficha Google indicado: ${googleProfileStatus || 'Por verificar'}
- Instagram / Redes indicado: ${instagramHandle || 'No indicado'}
- Reseñas actuales aproximadas: ${currentReviewsCount ?? 24} reseñas, nota media ${currentRating ?? 4.5}

[RESULTADOS REALES EN GOOGLE MAPS]
${discovery.mapsText || 'No se localizó ficha exacta automática.'}

[RESULTADOS REALES EN REDES SOCIALES (Meta/Facebook, Instagram, TikTok, LinkedIn, YouTube)]
${discovery.socialSearchText || 'Sin resultados destacados.'}

[RESULTADOS REALES EN BUSCADORES Y DIRECTORIOS]
${discovery.directorySearchText || 'Sin resultados destacados.'}

[ENLACES REALES ENCONTRADOS EN LA WEB]
${discovery.verifiedLinks.map((l) => `- ${l.title}: ${l.url}`).join('\n') || 'Ninguno directo.'}

Evalúa exactamente estas 7 áreas en orden:
1. id: "google_maps", name: "Google y mapas"
2. id: "reputation", name: "Reputación"
3. id: "web", name: "Web"
4. id: "social", name: "Redes sociales"
5. id: "competitors", name: "Competencia local"
6. id: "capture", name: "Captación"
7. id: "ai_visibility", name: "Visibilidad en IA"

Además incluye en la respuesta JSON:
- googleMapsData: placeTitle, ratingFound, reviewsCountFound, reviewsSummary.
- socialPresence: array exacto de 5 redes ("Meta (Facebook)", "Instagram", "TikTok", "LinkedIn", "YouTube") con status ("encontrado"|"parcial"|"no_detectado"), profileUrl (URL real encontrada o ""), summary.
- directoryPresence: array exacto de 5 fuentes ("Web oficial", "Google Maps y Reseñas", "Bing y Apple Maps", "Páginas Amarillas / QDQ", "Yelp / TripAdvisor / Otros directorios") con status ("encontrado"|"parcial"|"no_detectado"), url (URL real encontrada o ""), summary.
- aiVisibilityChecks: array exacto de 4 asistentes ("ChatGPT", "Perplexity", "Google AI / Gemini", "Copilot / Bing") con status ("visible"|"parcial"|"ausente") y whatAiSays.
- 3 competidores locales realistas en ${city} del sector ${sector}.
- 3 acciones prioritarias (topThreeActions).
- 5 tareas del plan 30/60/90 días ("Semana 1", "Semana 2", "Semana 3", "Mes 2", "Mes 3").`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Eres un consultor experto en presencia digital de Bexynova Confía360 Visibility. Habla directo al dueño del negocio, sin tecnicismos, y usa exclusivamente URLs reales de [ENLACES REALES ENCONTRADOS EN LA WEB] cuando existan.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallScore: { type: Type.INTEGER },
              summary: { type: Type.STRING },
              areas: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    name: { type: Type.STRING },
                    score: { type: Type.INTEGER },
                    status: { type: Type.STRING },
                    finding: { type: Type.STRING },
                    recommendation: { type: Type.STRING },
                    impactLabel: { type: Type.STRING },
                  },
                  required: ['id', 'name', 'score', 'status', 'finding', 'recommendation', 'impactLabel'],
                },
              },
              competitors: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    reviews: { type: Type.INTEGER },
                    rating: { type: Type.NUMBER },
                    postsPerMonth: { type: Type.INTEGER },
                    hasWhatsapp: { type: Type.BOOLEAN },
                  },
                  required: ['name', 'reviews', 'rating', 'postsPerMonth', 'hasWhatsapp'],
                },
              },
              topThreeActions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    whyItMatters: { type: Type.STRING },
                    expectedOutcome: { type: Type.STRING },
                    estimatedMinutes: { type: Type.INTEGER },
                    recommendedMode: { type: Type.STRING },
                  },
                  required: ['title', 'whyItMatters', 'expectedOutcome', 'estimatedMinutes', 'recommendedMode'],
                },
              },
              actionPlan: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    timeframe: { type: Type.STRING },
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    steps: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    expectedResult: { type: Type.STRING },
                    category: { type: Type.STRING },
                  },
                  required: ['id', 'timeframe', 'title', 'description', 'steps', 'expectedResult', 'category'],
                },
              },
              googleMapsData: {
                type: Type.OBJECT,
                properties: {
                  placeTitle: { type: Type.STRING },
                  ratingFound: { type: Type.NUMBER },
                  reviewsCountFound: { type: Type.INTEGER },
                  reviewsSummary: { type: Type.STRING },
                },
                required: ['placeTitle', 'ratingFound', 'reviewsCountFound', 'reviewsSummary'],
              },
              socialPresence: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    platform: { type: Type.STRING },
                    status: { type: Type.STRING },
                    profileUrl: { type: Type.STRING },
                    summary: { type: Type.STRING },
                  },
                  required: ['platform', 'status', 'profileUrl', 'summary'],
                },
              },
              directoryPresence: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    status: { type: Type.STRING },
                    url: { type: Type.STRING },
                    summary: { type: Type.STRING },
                  },
                  required: ['name', 'status', 'url', 'summary'],
                },
              },
              aiVisibilityChecks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    engine: { type: Type.STRING },
                    status: { type: Type.STRING },
                    whatAiSays: { type: Type.STRING },
                  },
                  required: ['engine', 'status', 'whatAiSays'],
                },
              },
            },
            required: [
              'overallScore',
              'summary',
              'areas',
              'competitors',
              'topThreeActions',
              'actionPlan',
              'googleMapsData',
              'socialPresence',
              'directoryPresence',
              'aiVisibilityChecks',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const mapsUrl = discovery.mapsPrimaryUrl || quickUrls.googleMapsSearch;
      const reviewsUrl = discovery.mapsPrimaryUrl || quickUrls.googleReviewsSearch;

      const enrichedSocial = (parsed.socialPresence || []).map((item: { platform: string; status: string; profileUrl: string; summary: string }) => {
        let fallbackSearchUrl = quickUrls.googleSearch;
        const lower = item.platform.toLowerCase();
        if (lower.includes('facebook') || lower.includes('meta')) fallbackSearchUrl = quickUrls.facebookSearch;
        else if (lower.includes('instagram')) fallbackSearchUrl = quickUrls.instagramSearch;
        else if (lower.includes('tiktok')) fallbackSearchUrl = quickUrls.tiktokSearch;
        else if (lower.includes('linkedin')) fallbackSearchUrl = quickUrls.linkedinSearch;
        else if (lower.includes('youtube')) fallbackSearchUrl = quickUrls.youtubeSearch;

        return { ...item, searchUrl: fallbackSearchUrl };
      });

      const enrichedDirectories = (parsed.directoryPresence || []).map((item: { name: string; status: string; url: string; summary: string }) => {
        let fallbackSearchUrl = quickUrls.googleSearch;
        const lower = item.name.toLowerCase();
        if (lower.includes('maps') || lower.includes('google')) fallbackSearchUrl = mapsUrl;
        else if (lower.includes('bing') || lower.includes('apple')) fallbackSearchUrl = quickUrls.bingSearch;
        else if (lower.includes('amarillas') || lower.includes('qdq')) fallbackSearchUrl = quickUrls.paginasAmarillasSearch;

        return { ...item, searchUrl: fallbackSearchUrl };
      });

      const enrichedAiChecks = (parsed.aiVisibilityChecks || []).map((item: { engine: string; status: string; whatAiSays: string }) => {
        let testUrl = quickUrls.chatgptTestUrl;
        const lower = item.engine.toLowerCase();
        if (lower.includes('perplexity')) testUrl = quickUrls.perplexityTestUrl;
        else if (lower.includes('gemini') || lower.includes('google')) testUrl = quickUrls.geminiTestUrl;
        else if (lower.includes('copilot') || lower.includes('bing')) testUrl = quickUrls.copilotTestUrl;

        return { ...item, testUrl };
      });

      return res.json({
        ...parsed,
        discovery: {
          googleMapsData: {
            placeTitle: parsed.googleMapsData?.placeTitle || discovery.mapsPlaceTitle || businessName,
            mapsUrl,
            reviewsUrl,
            ratingFound: parsed.googleMapsData?.ratingFound ?? Number(currentRating ?? 0),
            reviewsCountFound: parsed.googleMapsData?.reviewsCountFound ?? Number(currentReviewsCount ?? 0),
            reviewsSummary: parsed.googleMapsData?.reviewsSummary || discovery.mapsText,
            reviewSnippets: discovery.reviewSnippets,
          },
          socialPresence: enrichedSocial,
          directoryPresence: enrichedDirectories,
          aiVisibilityChecks: enrichedAiChecks,
          verifiedLinks: discovery.verifiedLinks,
          quickUrls,
          searchedAt: new Date().toLocaleString('es-ES', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/review-reply', async (req, res) => {
    try {
      const { businessName, sector, city, reviewerName, rating, comment, tone } = req.body ?? {};
      if (!businessName || !comment) {
        return res.status(400).json({ error: 'Faltan datos de la reseña para redactar la respuesta.' });
      }

      const ai = getAiClient();
      const prompt = `Redacta una respuesta humana, cercana y profesional para una reseña o comentario:
- Negocio: ${businessName} (${sector || 'negocio local'} en ${city || 'su localidad'})
- Cliente: ${reviewerName || 'Cliente'}
- Valoración: ${rating ?? 5} estrellas
- Comentario del cliente: "${comment}"
- Tono deseado: ${tone || 'Cercano y agradecido'}

Si la valoración es de 3 estrellas o menos o hay una queja, ofrece disculpas empáticas sin poner excusas e invita a resolverlo en privado por teléfono o WhatsApp, e incluye en recoveryTip un consejo práctico para el dueño sobre cómo recuperar a este cliente.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: 'Eres especialista en reputación local de Confía360 Visibility. Respondes en español natural, breve y cálido, nunca robótico.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              recoveryTip: { type: Type.STRING },
            },
            required: ['reply', 'recoveryTip'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/content-generate', async (req, res) => {
    try {
      const { businessName, sector, city, focusService, channel, tone, seasonOrGoal } = req.body ?? {};
      if (!businessName || !city || !focusService) {
        return res.status(400).json({ error: 'Indica negocio, ciudad y servicio principal para generar la publicación.' });
      }

      const ai = getAiClient();
      const prompt = `Crea una pieza de contenido hiperlocal pensada para atraer clientes reales de la zona:
- Negocio: ${businessName}
- Sector: ${sector || 'Comercio local'}
- Ciudad / Barrio: ${city}
- Servicio o promoción destacada: ${focusService}
- Canal principal: ${channel || 'Google Business Profile e Instagram'}
- Tono: ${tone || 'Cercano, práctico y de confianza'}
- Objetivo o momento: ${seasonOrGoal || 'Captar reservas y mensajes de WhatsApp esta semana'}

Incluye:
- title: titular breve y directo
- caption: texto listo para publicar adaptado al canal, con búsqueda local natural (ej. servicio + ${city})
- callToAction: llamada a la acción clara (WhatsApp, reserva o llamada)
- localKeywords: 3 frases de búsqueda local relevantes
- photoIdea: qué foto real sacar con el móvil en 2 minutos (ej. antes/después, equipo, detalle del servicio)
- reelHook: frase inicial de 3 segundos por si decide grabarlo en vídeo corto / Reel
- bestTime: mejor franja horaria recomendada para publicarlo`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: 'Eres redactor de marketing local de Confía360 Visibility. Escribes textos auténticos que suenan a un negocio real de barrio o ciudad, nunca a eslóganes genéricos.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              caption: { type: Type.STRING },
              callToAction: { type: Type.STRING },
              localKeywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              photoIdea: { type: Type.STRING },
              reelHook: { type: Type.STRING },
              bestTime: { type: Type.STRING },
            },
            required: ['title', 'caption', 'callToAction', 'localKeywords', 'photoIdea', 'reelHook', 'bestTime'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/lead-reply', async (req, res) => {
    try {
      const { businessName, sector, customerName, channel, message, stage } = req.body ?? {};
      if (!message) {
        return res.status(400).json({ error: 'Falta el mensaje del cliente.' });
      }

      const ai = getAiClient();
      const prompt = `Redacta una respuesta rápida y amable para contestar a este contacto en la bandeja única:
- Negocio: ${businessName || 'Nuestro negocio'} (${sector || 'local'})
- Cliente: ${customerName || 'Cliente'}
- Canal: ${channel || 'WhatsApp'}
- Estado actual: ${stage || 'Nuevo lead'}
- Mensaje recibido: "${message}"

La respuesta debe ser breve (2-4 líneas), sonar humana y avanzar hacia una cita, presupuesto o visita.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: 'Eres asistente de atención comercial para pymes y autónomos en Confía360 Visibility. Respondes en español claro y directo.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedReply: { type: Type.STRING },
              followUpReminderHours: { type: Type.INTEGER },
            },
            required: ['suggestedReply', 'followUpReminderHours'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bexynova Confía360 Visibility server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
