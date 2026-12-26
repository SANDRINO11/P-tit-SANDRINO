import { DEFAULT_DOCS_CATALOG } from '../src/types/sandrino.js';
import type { Product, Service } from '../src/types/sandrino.js';

interface SupabaseConfig {
  url: string;
  anonKey: string;
  configured: boolean;
}

interface LocalSnapshot {
  products: Product[];
  services: Service[];
  featuredRefs: Array<{ itemType: 'product' | 'service'; itemId: string; sortOrder: number; active: boolean }>;
  news: Array<{ id: string; title: string; summary: string; category: string; scheduledAt?: string; createdAt: string }>;
  events: Array<{ id: string; title: string; description: string; speaker?: string; category?: string; startsAt: string; durationMinutes?: number; isFree: boolean; priceFcfa: number }>;
  quizzes: Array<{ id: string; title: string; description?: string; category: string; difficulty: string; durationMinutes?: number; questionCount: number }>;
  courses: Array<{ id: string; title: string; description?: string; category: string; isFree: boolean; moduleCount: number; lessonCount: number }>;
  faqs: Array<{ question: string; answer: string; category?: string }>;
  plans: Array<{ id: string; name: string; price: number; billingCycle?: string; features?: string[]; credits?: number }>;
}

async function fetchSupabaseRest<T>(
  cfg: SupabaseConfig,
  pathAndQuery: string,
  timeoutMs = 4500
): Promise<T | null> {
  if (!cfg.configured) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${pathAndQuery}`, {
      method: 'GET',
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${cfg.anonKey}`,
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function cleanSnippet(raw: unknown, max = 180): string {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, max);
}

/**
 * Fetches a FRESH, strictly PUBLIC snapshot of the entire SANDRINO site
 * right before answering every single assistant question.
 *
 * SECURITY: Never queries admin tables, profiles, orders, payment declarations,
 * affiliate accounts, withdrawals, audit logs, internal notes, support tickets,
 * event join_url values, quiz answer keys, or locked course lesson contents.
 */
export async function buildLiveSandrinoKnowledgeContext(
  supabaseCfg: SupabaseConfig,
  local: LocalSnapshot
): Promise<{ context: string; checkedAtIso: string; liveSourcesUsed: number }> {
  const checkedAtIso = new Date().toISOString();
  const checkedAtFr = new Date().toLocaleString('fr-FR', {
    timeZone: 'Africa/Lome',
    dateStyle: 'long',
    timeStyle: 'short',
  });

  // Query ALL public Supabase sources in parallel on EVERY question (no stale cache)
  const [
    sbProducts,
    sbServicesRow,
    sbBlogRow,
    sbBundlesRow,
    sbPlans,
    sbNews,
    sbFeaturedRefs,
    sbEvents,
    sbQuizzes,
    sbCourses,
    sbFaqs,
    sbAffConfig,
    sbAffAnnouncements,
  ] = await Promise.all([
    fetchSupabaseRest<any[]>(
      supabaseCfg,
      'products?select=id,name,category,short_description,price,format,advantages,what_will_you_learn,updated_at&order=created_at.desc&limit=60'
    ),
    fetchSupabaseRest<any[]>(
      supabaseCfg,
      'payment_settings?select=settings&id=eq.services_catalog&limit=1'
    ),
    fetchSupabaseRest<any[]>(
      supabaseCfg,
      'payment_settings?select=settings&id=eq.blog_articles_catalog&limit=1'
    ),
    fetchSupabaseRest<any[]>(
      supabaseCfg,
      'payment_settings?select=settings&id=eq.catalog_bundles&limit=1'
    ),
    fetchSupabaseRest<any[]>(
      supabaseCfg,
      'subscription_plans?select=id,name,price,billing_cycle,features,is_highlighted,sort_order&order=sort_order.asc&limit=20'
    ),
    fetchSupabaseRest<any[]>(
      supabaseCfg,
      'news_items?select=id,title,summary,category,scheduled_at,created_at&published=eq.true&order=created_at.desc&limit=20'
    ),
    fetchSupabaseRest<any[]>(
      supabaseCfg,
      'featured_offer_refs?select=item_type,item_id,sort_order,active&active=eq.true&order=sort_order.asc&limit=20'
    ),
    fetchSupabaseRest<any[]>(
      supabaseCfg,
      'platform_events?select=id,title,description,speaker,category,starts_at,duration_minutes,is_free,price_fcfa&published=eq.true&order=starts_at.asc&limit=20'
    ),
    fetchSupabaseRest<any[]>(
      supabaseCfg,
      'quiz_tests?select=id,title,description,category,difficulty,duration_minutes,questions&published=eq.true&order=created_at.desc&limit=20'
    ),
    fetchSupabaseRest<any[]>(
      supabaseCfg,
      'courses?select=id,title,description,category,is_free,modules&published=eq.true&order=created_at.desc&limit=20'
    ),
    fetchSupabaseRest<any[]>(
      supabaseCfg,
      'support_faqs?select=category,question,answer&is_published=eq.true&order=sort_order.asc&limit=25'
    ),
    fetchSupabaseRest<any[]>(
      supabaseCfg,
      'affiliate_program_config?select=attribution_window_days,default_commission_mode,product_default_rate,service_default_rate,subscription_default_rate,product_fixed_amount_fcfa,service_fixed_amount_fcfa,subscription_fixed_amount_fcfa&limit=1'
    ),
    fetchSupabaseRest<any[]>(
      supabaseCfg,
      'affiliate_announcements?select=title,message,priority,created_at&order=created_at.desc&limit=6'
    ),
  ]);

  let liveSourcesUsed = 0;
  for (const s of [
    sbProducts,
    sbServicesRow,
    sbBlogRow,
    sbBundlesRow,
    sbPlans,
    sbNews,
    sbFeaturedRefs,
    sbEvents,
    sbQuizzes,
    sbCourses,
    sbFaqs,
    sbAffConfig,
    sbAffAnnouncements,
  ]) {
    if (Array.isArray(s)) liveSourcesUsed += 1;
  }

  // Merge Products (Supabase authoritative, supplemented by local store)
  const productMap = new Map<
    string,
    { id: string; name: string; category: string; price: number; format?: string; shortDescription: string; perks: string }
  >();
  if (Array.isArray(sbProducts)) {
    // Live Supabase table is authoritative (deleted/unpublished items disappear immediately)
    for (const row of sbProducts) {
      if (!row?.id || !row?.name) continue;
      productMap.set(String(row.id), {
        id: String(row.id),
        name: String(row.name),
        category: String(row.category || 'Boutique'),
        price: Number(row.price || 0),
        format: row.format ? String(row.format) : undefined,
        shortDescription: cleanSnippet(row.short_description, 180),
        perks: Array.isArray(row.advantages)
          ? row.advantages.slice(0, 3).map((x: any) => cleanSnippet(x, 60)).join(', ')
          : '',
      });
    }
  } else {
    for (const p of local.products || []) {
      if (p?.id && p?.name) {
        productMap.set(String(p.id), {
          id: String(p.id),
          name: String(p.name),
          category: String(p.category || 'Boutique'),
          price: Number(p.price || 0),
          format: p.format ? String(p.format) : undefined,
          shortDescription: cleanSnippet(p.shortDescription, 180),
          perks: Array.isArray((p as any).advantages)
            ? (p as any).advantages.slice(0, 3).join(', ')
            : '',
        });
      }
    }
  }
  const products = Array.from(productMap.values()).slice(0, 50);

  // Merge Services (Supabase authoritative when available)
  const serviceMap = new Map<
    string,
    { id: string; title: string; category: string; price: number; shortDescription: string; features: string }
  >();
  const sbServicesItems = sbServicesRow?.[0]?.settings?.items;
  if (Array.isArray(sbServicesItems)) {
    for (const s of sbServicesItems) {
      if (!s?.id || !s?.title) continue;
      serviceMap.set(String(s.id), {
        id: String(s.id),
        title: String(s.title),
        category: String(s.category || 'Service'),
        price: Number(s.price || 0),
        shortDescription: cleanSnippet(s.shortDescription || s.description, 180),
        features: Array.isArray(s.includedFeatures)
          ? s.includedFeatures.slice(0, 3).map((x: any) => cleanSnippet(x, 60)).join(', ')
          : '',
      });
    }
  } else {
    for (const s of local.services || []) {
      if (s?.id && s?.title) {
        serviceMap.set(String(s.id), {
          id: String(s.id),
          title: String(s.title),
          category: String(s.category || 'Service'),
          price: Number(s.price || 0),
          shortDescription: cleanSnippet(s.shortDescription, 180),
          features: Array.isArray(s.includedFeatures)
            ? s.includedFeatures.slice(0, 3).map((x) => cleanSnippet(x, 60)).join(', ')
            : '',
        });
      }
    }
  }
  const services = Array.from(serviceMap.values()).slice(0, 35);

  // Merge Featured Offers against live products/services
  const featuredRefs =
    Array.isArray(sbFeaturedRefs) && sbFeaturedRefs.length > 0
      ? sbFeaturedRefs.map((r) => ({
          itemType: r.item_type === 'service' ? ('service' as const) : ('product' as const),
          itemId: String(r.item_id || ''),
          sortOrder: Number(r.sort_order || 1),
        }))
      : (local.featuredRefs || [])
          .filter((r) => r.active)
          .map((r) => ({ itemType: r.itemType, itemId: r.itemId, sortOrder: r.sortOrder }));

  const featuredLines = featuredRefs
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((ref) => {
      if (ref.itemType === 'product') {
        const p = productMap.get(ref.itemId);
        if (!p) return null;
        return `- ${p.name} (Produit) | Prix : ${p.price.toLocaleString('fr-FR')} FCFA | Lien : /shop/${p.id}`;
      }
      const s = serviceMap.get(ref.itemId);
      if (!s) return null;
      return `- ${s.title} (Service) | Prix : ${s.price.toLocaleString('fr-FR')} FCFA | Lien : /services/${s.id}`;
    })
    .filter(Boolean)
    .slice(0, 15);

  // Subscription plans
  const planRows =
    Array.isArray(sbPlans) && sbPlans.length > 0
      ? sbPlans.map((p) => ({
          name: String(p.name || ''),
          price: Number(p.price || 0),
          billingCycle: String(p.billing_cycle || 'Mensuel'),
          features: Array.isArray(p.features) ? p.features.slice(0, 4).join(', ') : '',
        }))
      : (local.plans || []).map((p) => ({
          name: String(p.name || ''),
          price: Number(p.price || 0),
          billingCycle: String(p.billingCycle || 'Mensuel'),
          features: Array.isArray(p.features) ? p.features.slice(0, 4).join(', ') : '',
        }));

  // News (filter out future scheduled items)
  const nowMs = Date.now();
  const newsMap = new Map<string, { title: string; category: string; summary: string }>();
  for (const n of local.news || []) {
    if (n?.id && n?.title) {
      newsMap.set(String(n.id), {
        title: String(n.title),
        category: String(n.category || 'Actualité'),
        summary: cleanSnippet(n.summary, 160),
      });
    }
  }
  if (Array.isArray(sbNews)) {
    for (const n of sbNews) {
      if (!n?.id || !n?.title) continue;
      if (n.scheduled_at && new Date(n.scheduled_at).getTime() > nowMs) continue;
      newsMap.set(String(n.id), {
        title: String(n.title),
        category: String(n.category || 'Actualité'),
        summary: cleanSnippet(n.summary, 160),
      });
    }
  }
  const newsLines = Array.from(newsMap.values())
    .slice(0, 12)
    .map((n) => `- [${n.category}] ${n.title} : ${n.summary}`);

  // Events (never include private join_url)
  const eventsMap = new Map<string, { title: string; startsAt: string; price: string; speaker: string; category: string }>();
  for (const e of local.events || []) {
    if (e?.id && e?.title) {
      eventsMap.set(String(e.id), {
        title: String(e.title),
        startsAt: String(e.startsAt),
        price: e.isFree ? 'Gratuit' : `${Number(e.priceFcfa || 0).toLocaleString('fr-FR')} FCFA`,
        speaker: cleanSnippet(e.speaker || 'SANDRINO', 60),
        category: cleanSnippet(e.category || 'Webinaire', 40),
      });
    }
  }
  if (Array.isArray(sbEvents)) {
    for (const e of sbEvents) {
      if (!e?.id || !e?.title) continue;
      eventsMap.set(String(e.id), {
        title: String(e.title),
        startsAt: String(e.starts_at),
        price: e.is_free ? 'Gratuit' : `${Number(e.price_fcfa || 0).toLocaleString('fr-FR')} FCFA`,
        speaker: cleanSnippet(e.speaker || 'SANDRINO', 60),
        category: cleanSnippet(e.category || 'Webinaire', 40),
      });
    }
  }
  const eventLines = Array.from(eventsMap.values())
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, 12)
    .map((e) => {
      const dateStr = (() => {
        try {
          return new Date(e.startsAt).toLocaleString('fr-FR', { timeZone: 'Africa/Lome', dateStyle: 'medium', timeStyle: 'short' });
        } catch {
          return e.startsAt;
        }
      })();
      return `- [${e.category}] ${e.title} | Date : ${dateStr} | Tarif : ${e.price} | Intervenant : ${e.speaker} | Lien : /evenements`;
    });

  // Quizzes (never include correct answers)
  const quizMap = new Map<string, { title: string; category: string; difficulty: string; count: number; duration: number }>();
  for (const q of local.quizzes || []) {
    if (q?.id && q?.title) {
      quizMap.set(String(q.id), {
        title: String(q.title),
        category: String(q.category || 'Test'),
        difficulty: String(q.difficulty || 'Tous niveaux'),
        count: Number(q.questionCount || 0),
        duration: Number(q.durationMinutes || 0),
      });
    }
  }
  if (Array.isArray(sbQuizzes)) {
    for (const q of sbQuizzes) {
      if (!q?.id || !q?.title) continue;
      quizMap.set(String(q.id), {
        title: String(q.title),
        category: String(q.category || 'Test'),
        difficulty: String(q.difficulty || 'Tous niveaux'),
        count: Array.isArray(q.questions) ? q.questions.length : 0,
        duration: Number(q.duration_minutes || 0),
      });
    }
  }
  const quizLines = Array.from(quizMap.values())
    .slice(0, 12)
    .map(
      (q) =>
        `- ${q.title} | Catégorie : ${q.category} | Niveau : ${q.difficulty} | ${q.count} questions${q.duration > 0 ? ` | Durée : ${q.duration} min` : ''} | Lien : /tests`
    );

  // Courses (metadata only, never locked lesson bodies)
  const courseMap = new Map<string, { title: string; category: string; isFree: boolean; moduleCount: number; lessonCount: number }>();
  for (const c of local.courses || []) {
    if (c?.id && c?.title) {
      courseMap.set(String(c.id), {
        title: String(c.title),
        category: String(c.category || 'Formation'),
        isFree: Boolean(c.isFree),
        moduleCount: Number(c.moduleCount || 0),
        lessonCount: Number(c.lessonCount || 0),
      });
    }
  }
  if (Array.isArray(sbCourses)) {
    for (const c of sbCourses) {
      if (!c?.id || !c?.title) continue;
      const mods = Array.isArray(c.modules) ? c.modules : [];
      const lessonCount = mods.reduce((sum: number, m: any) => sum + (Array.isArray(m?.lessons) ? m.lessons.length : 0), 0);
      courseMap.set(String(c.id), {
        title: String(c.title),
        category: String(c.category || 'Formation'),
        isFree: Boolean(c.is_free),
        moduleCount: mods.length,
        lessonCount,
      });
    }
  }
  const courseLines = Array.from(courseMap.values())
    .slice(0, 12)
    .map(
      (c) =>
        `- ${c.title} | Catégorie : ${c.category} | Accès : ${c.isFree ? 'Gratuit (membre connecté)' : 'Sur autorisation ou achat'} | ${c.moduleCount} module(s), ${c.lessonCount} leçon(s) | Lien : /dashboard?tab=formations`
    );

  // Blog articles (published only)
  const sbBlogItems = sbBlogRow?.[0]?.settings?.items;
  const blogLines = Array.isArray(sbBlogItems)
    ? sbBlogItems
        .filter((a: any) => a && a.title && a.isPublished !== false)
        .slice(0, 12)
        .map(
          (a: any) =>
            `- [${cleanSnippet(a.category || 'Blog', 35)}] ${cleanSnippet(a.title, 100)} : ${cleanSnippet(a.excerpt || a.summary, 130)} | Lien : /blog/${encodeURIComponent(String(a.slug || a.id || ''))}`
        )
    : [];

  // Product bundles / packs
  const sbBundleItems = sbBundlesRow?.[0]?.settings?.items;
  const bundleLines = Array.isArray(sbBundleItems)
    ? sbBundleItems
        .filter((b: any) => b && b.title && b.isActive !== false)
        .slice(0, 10)
        .map(
          (b: any) =>
            `- Pack : ${cleanSnippet(b.title, 100)} | Prix : ${Number(b.bundlePrice || b.price || 0).toLocaleString('fr-FR')} FCFA | Lien : /shop`
        )
    : [];

  // Affiliation public rates & announcements
  const affCfg = Array.isArray(sbAffConfig) && sbAffConfig[0] ? sbAffConfig[0] : null;
  const affSummary = affCfg
    ? affCfg.default_commission_mode === 'fixed'
      ? `Commissions fixes par défaut : ${Number(affCfg.product_fixed_amount_fcfa || 0).toLocaleString('fr-FR')} FCFA par produit, ${Number(affCfg.service_fixed_amount_fcfa || 0).toLocaleString('fr-FR')} FCFA par service, ${Number(affCfg.subscription_fixed_amount_fcfa || 0).toLocaleString('fr-FR')} FCFA par abonnement (fenêtre d’attribution : ${affCfg.attribution_window_days || 30} jours).`
      : `Commissions en pourcentage par défaut : ${affCfg.product_default_rate ?? 15} % sur les produits, ${affCfg.service_default_rate ?? 10} % sur les services, ${affCfg.subscription_default_rate ?? 15} % sur les abonnements (fenêtre d’attribution : ${affCfg.attribution_window_days || 30} jours).`
    : 'Programme SANDRINO AFFILIATION actif sur /affiliation permettant de partager des liens traqués directement vers les produits, services et formules.';

  const affAnnLines = Array.isArray(sbAffAnnouncements)
    ? sbAffAnnouncements.slice(0, 4).map((a: any) => `- ${cleanSnippet(a.title, 80)} : ${cleanSnippet(a.message, 120)}`)
    : [];

  // FAQs (merge live Supabase + local)
  const faqMap = new Map<string, { q: string; a: string }>();
  for (const f of local.faqs || []) {
    if (f?.question && f?.answer) {
      faqMap.set(f.question.trim().toLowerCase(), { q: cleanSnippet(f.question, 160), a: cleanSnippet(f.answer, 280) });
    }
  }
  if (Array.isArray(sbFaqs)) {
    for (const f of sbFaqs) {
      if (f?.question && f?.answer) {
        faqMap.set(String(f.question).trim().toLowerCase(), { q: cleanSnippet(f.question, 160), a: cleanSnippet(f.answer, 280) });
      }
    }
  }
  const faqLines = Array.from(faqMap.values())
    .slice(0, 15)
    .map((f) => `Question : ${f.q}\nRéponse : ${f.a}`);

  // SANDRINO DOCS catalog summary
  const docsCategoriesSummary = (DEFAULT_DOCS_CATALOG.categories || [])
    .slice(0, 12)
    .map((cat) => {
      const templateNames = (DEFAULT_DOCS_CATALOG.templates || [])
        .filter((t) => t.categoryId === cat.id)
        .slice(0, 5)
        .map((t) => t.name)
        .filter(Boolean)
        .join(', ');
      return `- ${cat.name}${templateNames ? ` (ex : ${templateNames})` : ''}`;
    });

  const sections = [
    `Date de vérification en direct des données du site : ${checkedAtFr} (UTC ${checkedAtIso}).`,
    `Sources cloud vérifiées à l’instant : ${liveSourcesUsed}/13.`,
    'Périmètre de sécurité : tu connais l’ensemble public et fonctionnel du site SANDRINO, mais tu n’as AUCUN accès à l’espace administration (/admin), aux comptes privés des membres, aux commandes, paiements, mots de passe, retraits ou clés API.',
    '',
    'Carte complète des pages et fonctionnalités de SANDRINO :',
    '- Accueil (/), Boutique (/shop), Services (/services), À propos (/about), Contact (/contact), Mentions légales (/legal).',
    '- SANDRINO DOCS (/docs et /docs/catalogue) : création de documents professionnels complets par crédits IA exportables en PDF (A4, A5, Letter), Word (.docx) et TXT. 1 crédit = 1 génération réussie (aucun débit en cas d’échec).',
    '- Formules et abonnements (/subscriptions) : achat de crédits SANDRINO DOCS.',
    '- Outils gratuits (/outils) : calculateur de marge FCFA, générateur de signature e-mail HTML, générateur de bio WhatsApp et réseaux, mini-facturier imprimable, et 6 outils de création IA gratuits (lettre professionnelle, lettre de motivation, description professionnelle, texte commercial, message professionnel, présentation personnelle). Ces outils ne consomment aucun crédit SANDRINO DOCS.',
    '- Générateur d’idées business (/idees-business) : 3 idées structurées adaptées au domaine, budget, compétences, pays et objectif (estimations sans garantie de revenus) avec sauvegarde dans /dashboard?tab=idees.',
    '- Tests et évaluations (/tests) : QCM classés par catégorie et niveau avec chronomètre, correction détaillée, explications pédagogiques et historique dans /dashboard?tab=tests.',
    '- Convertisseur de devises (/convertisseur) : taux de change réels en direct (FCFA XOF/XAF, EUR, USD, GBP, CHF, CAD, NGN, GHS, MAD, etc.) avec date et heure de mise à jour.',
    '- Tableau des nouveautés (/nouveautes) : dernières actualités, nouveaux produits, nouvelles formations et annonces officielles.',
    '- Offres à la une (/offres) : sélection officielle synchronisée en temps réel depuis le catalogue.',
    '- Événements et webinaires (/evenements) : sessions à venir et passées avec inscription en ligne (le lien d’accès privé est uniquement débloqué après confirmation dans /dashboard?tab=evenements).',
    '- Espace membre (/dashboard) : Mes achats, SANDRINO DOCS, Formations (/dashboard?tab=formations), Idées business (/dashboard?tab=idees), Tests (/dashboard?tab=tests), Événements (/dashboard?tab=evenements), Affiliation, Parrainage & Fidélité, Support (/dashboard?tab=support).',
    '- SANDRINO AFFILIATION (/affiliation) : liens d’affiliation directs vers les produits, services et formules avec suivi transparent.',
    '- Parrainage et fidélité (/parrainage), Communauté et astuces (/communaute), Blog et conseils (/blog), Domaines (/domains).',
    '- Paiement (/checkout) : au Togo, paiement Mobile Money (Flooz / Mixx by Yas) avec référence de transaction et validation administrative ; hors du Togo, lien de paiement externe affiché sur la page de paiement.',
    '- Confidentialité des discussions de l’assistant : chaque conversation est effacée automatiquement 1 heure après pour préserver la confidentialité.',
    '',
    `Produits actuels en boutique (${products.length}) :`,
    products.length > 0
      ? products
          .map(
            (p) =>
              `- ${p.name} | Catégorie : ${p.category} | Prix : ${p.price.toLocaleString('fr-FR')} FCFA${p.format ? ` | Format : ${p.format}` : ''}${p.shortDescription ? ` | Description : ${p.shortDescription}` : ''}${p.perks ? ` | Points forts : ${p.perks}` : ''} | Lien : /shop/${p.id}`
          )
          .join('\n')
      : 'Aucun produit actif publié dans la base vérifiée à l’instant.',
    '',
    `Packs et offres groupées (${bundleLines.length}) :`,
    bundleLines.length > 0 ? bundleLines.join('\n') : 'Aucun pack actif publié actuellement.',
    '',
    `Services actuels (${services.length}) :`,
    services.length > 0
      ? services
          .map(
            (s) =>
              `- ${s.title} | Catégorie : ${s.category} | Prix : ${s.price.toLocaleString('fr-FR')} FCFA${s.shortDescription ? ` | Description : ${s.shortDescription}` : ''}${s.features ? ` | Inclus : ${s.features}` : ''} | Lien : /services/${s.id}`
          )
          .join('\n')
      : 'Aucun service actif publié actuellement.',
    '',
    'Offres à la une :',
    featuredLines.length > 0 ? featuredLines.join('\n') : 'Aucune offre mise à la une actuellement.',
    '',
    'Formules SANDRINO DOCS / Abonnements (/subscriptions) :',
    planRows.length > 0
      ? planRows
          .map(
            (p) =>
              `- ${p.name} : ${p.price.toLocaleString('fr-FR')} FCFA (${p.billingCycle})${p.features ? ` | Inclus : ${p.features}` : ''}`
          )
          .join('\n')
      : 'Aucune formule configurée actuellement.',
    '',
    'Catégories du catalogue SANDRINO DOCS (/docs/catalogue) :',
    docsCategoriesSummary.length > 0 ? docsCategoriesSummary.join('\n') : 'Catalogue disponible sur /docs/catalogue.',
    '',
    'Affiliation (informations publiques) :',
    affSummary,
    ...(affAnnLines.length > 0 ? ['Annonces affiliation récentes :', ...affAnnLines] : []),
    '',
    'Nouveautés publiées (/nouveautes) :',
    newsLines.length > 0 ? newsLines.join('\n') : 'Aucune nouveauté publiée actuellement.',
    '',
    'Événements et webinaires publiés (/evenements) :',
    eventLines.length > 0 ? eventLines.join('\n') : 'Aucun événement publié actuellement.',
    '',
    'Tests et évaluations publiés (/tests) :',
    quizLines.length > 0 ? quizLines.join('\n') : 'Aucun test publié actuellement.',
    '',
    'Formations publiées (/dashboard?tab=formations) :',
    courseLines.length > 0 ? courseLines.join('\n') : 'Aucune formation publiée actuellement.',
    '',
    'Articles de blog publiés (/blog) :',
    blogLines.length > 0 ? blogLines.join('\n') : 'Aucun article de blog publié actuellement.',
    '',
    'FAQ publique :',
    faqLines.length > 0 ? faqLines.join('\n\n') : 'Aucune FAQ publique disponible.',
  ];

  return {
    context: sections.join('\n'),
    checkedAtIso,
    liveSourcesUsed,
  };
}
