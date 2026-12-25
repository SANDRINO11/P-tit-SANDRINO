import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Newspaper,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import {
  platformModulesService,
  type AdminCourse,
  type AdminCourseModule,
  type AdminEventItem,
  type AdminQuiz,
  type AdminQuizQuestion,
  type CourseAccessGrant,
  type CourseProgressAdminRecord,
  type EventRegistrationRecord,
  type FeaturedOfferItem,
  type NewsItem,
} from '../../lib/platformModulesService';
import { Button } from '../ui/Button';

type SubTab = 'news' | 'featured' | 'quizzes' | 'courses' | 'events';

interface AdminPlatformModulesTabProps {
  adminEmail: string;
  products: any[];
  services: any[];
  members: any[];
  onBack?: () => void;
}

export const AdminPlatformModulesTab: React.FC<AdminPlatformModulesTabProps> = ({
  adminEmail,
  products,
  services,
  members,
  onBack,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('news');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // News state
  const [newsItems, setNewsItems] = useState<NewsItem[]>([]);
  const [newsForm, setNewsForm] = useState<Partial<NewsItem>>({
    title: '',
    summary: '',
    content: '',
    category: 'Actualité',
    imageUrl: '',
    published: true,
    scheduledAt: '',
  });

  // Featured state
  const [featured, setFeatured] = useState<FeaturedOfferItem[]>([]);
  const [pickType, setPickType] = useState<'product' | 'service'>('product');
  const [pickId, setPickId] = useState('');

  // Quizzes state
  const [quizzes, setQuizzes] = useState<AdminQuiz[]>([]);
  const [quizForm, setQuizForm] = useState<{
    id?: string;
    title: string;
    description: string;
    category: string;
    difficulty: 'Débutant' | 'Intermédiaire' | 'Avancé';
    durationMinutes: number;
    published: boolean;
    questions: AdminQuizQuestion[];
  }>({
    title: '',
    description: '',
    category: 'Entrepreneuriat',
    difficulty: 'Débutant',
    durationMinutes: 10,
    published: false,
    questions: [
      { prompt: '', options: ['', '', ''], correctIndex: 0, explanation: '' },
    ],
  });

  // Courses state
  const [courses, setCourses] = useState<AdminCourse[]>([]);
  const [grants, setGrants] = useState<CourseAccessGrant[]>([]);
  const [courseProgress, setCourseProgress] = useState<CourseProgressAdminRecord[]>([]);
  const [courseForm, setCourseForm] = useState<{
    id?: string;
    title: string;
    description: string;
    category: string;
    imageUrl: string;
    linkedProductId: string;
    isFree: boolean;
    published: boolean;
    modules: AdminCourseModule[];
  }>({
    title: '',
    description: '',
    category: 'Formation',
    imageUrl: '',
    linkedProductId: '',
    isFree: false,
    published: false,
    modules: [
      { title: 'Module 1', lessons: [{ title: '', durationLabel: '10 min', content: '', videoUrl: '' }] },
    ],
  });
  const [grantCourseId, setGrantCourseId] = useState('');
  const [grantUserId, setGrantUserId] = useState('');

  // Events state
  const [events, setEvents] = useState<AdminEventItem[]>([]);
  const [eventRegs, setEventRegs] = useState<EventRegistrationRecord[]>([]);
  const [eventForm, setEventForm] = useState<Partial<AdminEventItem>>({
    title: '',
    description: '',
    speaker: '',
    category: 'Webinaire',
    imageUrl: '',
    startsAt: '',
    durationMinutes: 60,
    isFree: true,
    priceFcfa: 0,
    joinUrl: '',
    published: true,
  });

  const showMsg = (ok: string) => {
    setError('');
    setNotice(ok);
  };
  const showErr = (msg: string) => {
    setNotice('');
    setError(msg);
  };

  const loadAllForTab = async (tab: SubTab) => {
    try {
      if (tab === 'news') {
        setNewsItems(await platformModulesService.getAdminNews(adminEmail));
      } else if (tab === 'featured') {
        setFeatured(await platformModulesService.getAdminFeaturedOffers(adminEmail));
      } else if (tab === 'quizzes') {
        setQuizzes(await platformModulesService.getAdminQuizzes(adminEmail));
      } else if (tab === 'courses') {
        const res = await platformModulesService.getAdminCoursesOverview(adminEmail);
        setCourses(res.courses || []);
        setGrants(res.accessGrants || []);
        setCourseProgress(res.progress || []);
      } else if (tab === 'events') {
        const res = await platformModulesService.getAdminEvents(adminEmail);
        setEvents(res.events || []);
        setEventRegs(res.registrations || []);
      }
    } catch (e: any) {
      showErr(e?.message || 'Erreur de chargement.');
    }
  };

  useEffect(() => {
    void loadAllForTab(subTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab, adminEmail]);

  // ── NEWS HANDLERS ──────────────────────────────────────────────────────────
  const handleSaveNews = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await platformModulesService.saveAdminNews(adminEmail, newsForm);
      showMsg('Annonce enregistrée.');
      setNewsForm({
        title: '',
        summary: '',
        content: '',
        category: 'Actualité',
        imageUrl: '',
        published: true,
        scheduledAt: '',
      });
      await loadAllForTab('news');
    } catch (err: any) {
      showErr(err?.message || 'Erreur d’enregistrement.');
    }
  };

  // ── FEATURED HANDLERS ──────────────────────────────────────────────────────
  const handleAddFeatured = async () => {
    if (!pickId) {
      showErr('Sélectionnez un produit ou service du catalogue.');
      return;
    }
    try {
      const items = await platformModulesService.addFeaturedOffer(adminEmail, pickType, pickId);
      setFeatured(items);
      setPickId('');
      showMsg('Offre ajoutée à la une.');
    } catch (err: any) {
      showErr(err?.message || 'Impossible d’ajouter.');
    }
  };

  const handleMoveFeatured = async (idx: number, dir: -1 | 1) => {
    const next = [...featured];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    try {
      const items = await platformModulesService.reorderFeaturedOffers(
        adminEmail,
        next.map((f) => f.refId)
      );
      setFeatured(items);
    } catch (err: any) {
      showErr(err?.message || 'Réorganisation impossible.');
    }
  };

  // ── QUIZ HANDLERS ──────────────────────────────────────────────────────────
  const handleSaveQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await platformModulesService.saveAdminQuiz(adminEmail, quizForm);
      showMsg('Test enregistré.');
      setQuizForm({
        title: '',
        description: '',
        category: 'Entrepreneuriat',
        difficulty: 'Débutant',
        durationMinutes: 10,
        published: false,
        questions: [{ prompt: '', options: ['', '', ''], correctIndex: 0, explanation: '' }],
      });
      await loadAllForTab('quizzes');
    } catch (err: any) {
      showErr(err?.message || 'Erreur lors de l’enregistrement du test.');
    }
  };

  // ── COURSE HANDLERS ────────────────────────────────────────────────────────
  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await platformModulesService.saveAdminCourse(adminEmail, courseForm);
      showMsg('Formation enregistrée.');
      setCourseForm({
        title: '',
        description: '',
        category: 'Formation',
        imageUrl: '',
        linkedProductId: '',
        isFree: false,
        published: false,
        modules: [{ title: 'Module 1', lessons: [{ title: '', durationLabel: '10 min', content: '', videoUrl: '' }] }],
      });
      await loadAllForTab('courses');
    } catch (err: any) {
      showErr(err?.message || 'Erreur lors de l’enregistrement.');
    }
  };

  const handleGrantCourse = async () => {
    if (!grantCourseId || !grantUserId) {
      showErr('Choisissez une formation et un membre.');
      return;
    }
    const member = members.find((m) => String(m.id) === grantUserId);
    try {
      await platformModulesService.grantCourseAccess(adminEmail, {
        courseId: grantCourseId,
        userId: grantUserId,
        userEmail: member?.email,
      });
      showMsg('Accès accordé au membre.');
      await loadAllForTab('courses');
    } catch (err: any) {
      showErr(err?.message || 'Impossible d’accorder l’accès.');
    }
  };

  // ── EVENT HANDLERS ─────────────────────────────────────────────────────────
  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await platformModulesService.saveAdminEvent(adminEmail, eventForm);
      showMsg('Événement enregistré.');
      setEventForm({
        title: '',
        description: '',
        speaker: '',
        category: 'Webinaire',
        imageUrl: '',
        startsAt: '',
        durationMinutes: 60,
        isFree: true,
        priceFcfa: 0,
        joinUrl: '',
        published: true,
      });
      await loadAllForTab('events');
    } catch (err: any) {
      showErr(err?.message || 'Erreur lors de l’enregistrement.');
    }
  };

  const tabs: Array<{ id: SubTab; label: string; icon: React.ReactNode }> = [
    { id: 'news', label: 'Nouveautés', icon: <Newspaper size={15} /> },
    { id: 'featured', label: 'Offres à la une', icon: <Star size={15} /> },
    { id: 'quizzes', label: 'Tests & Quiz', icon: <ClipboardCheck size={15} /> },
    { id: 'courses', label: 'Formations', icon: <GraduationCap size={15} /> },
    { id: 'events', label: 'Événements', icon: <CalendarDays size={15} /> },
  ];

  const availableCatalog = pickType === 'product' ? products : services;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-navy/70 hover:text-brand-green mb-1 cursor-pointer"
            >
              <ArrowLeft size={14} /> Retour à l&apos;aperçu
            </button>
          )}
          <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight">
            Nouveautés, Offres, Tests, Formations &amp; Événements
          </h2>
          <p className="text-xs text-brand-navy/65">
            Gestion réelle enregistrée côté serveur — aucune donnée fictive n&apos;est préremplie.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setSubTab(t.id);
              setNotice('');
              setError('');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              subTab === t.id
                ? 'bg-brand-navy text-white'
                : 'bg-white border border-brand-grey text-brand-navy hover:border-brand-green'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
          {error}
        </div>
      )}

      {/* 1. NOUVEAUTÉS */}
      {subTab === 'news' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSaveNews} className="bg-white rounded-3xl border border-brand-grey p-5 space-y-3">
            <h3 className="text-sm font-black text-brand-navy uppercase">
              {newsForm.id ? 'Modifier l’annonce' : 'Créer une annonce'}
            </h3>
            <input
              required
              placeholder="Titre de l'annonce *"
              value={newsForm.title || ''}
              onChange={(e) => setNewsForm({ ...newsForm, title: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-brand-grey text-xs"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={newsForm.category || 'Actualité'}
                onChange={(e) => setNewsForm({ ...newsForm, category: e.target.value })}
                className="h-10 px-3 rounded-xl border border-brand-grey text-xs bg-white"
              >
                <option value="Actualité">Actualité</option>
                <option value="Produit">Produit</option>
                <option value="Formation">Formation</option>
                <option value="Annonce">Annonce</option>
              </select>
              <input
                type="datetime-local"
                value={newsForm.scheduledAt ? String(newsForm.scheduledAt).slice(0, 16) : ''}
                onChange={(e) => setNewsForm({ ...newsForm, scheduledAt: e.target.value })}
                title="Publication programmée (optionnel)"
                className="h-10 px-2.5 rounded-xl border border-brand-grey text-xs"
              />
            </div>
            <input
              placeholder="URL image (optionnel, https://... ou /...)"
              value={newsForm.imageUrl || ''}
              onChange={(e) => setNewsForm({ ...newsForm, imageUrl: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-brand-grey text-xs"
            />
            <input
              placeholder="Résumé court"
              value={newsForm.summary || ''}
              onChange={(e) => setNewsForm({ ...newsForm, summary: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-brand-grey text-xs"
            />
            <textarea
              required
              rows={5}
              placeholder="Contenu complet de l'annonce *"
              value={newsForm.content || ''}
              onChange={(e) => setNewsForm({ ...newsForm, content: e.target.value })}
              className="w-full p-3 rounded-xl border border-brand-grey text-xs"
            />
            <label className="inline-flex items-center gap-2 text-xs font-bold text-brand-navy">
              <input
                type="checkbox"
                checked={Boolean(newsForm.published)}
                onChange={(e) => setNewsForm({ ...newsForm, published: e.target.checked })}
              />
              Publier sur le site
            </label>
            <div className="flex gap-2">
              <Button type="submit" variant="secondary" size="sm" className="rounded-xl text-xs font-extrabold">
                Enregistrer
              </Button>
              {newsForm.id && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl text-xs font-extrabold"
                  onClick={() =>
                    setNewsForm({ title: '', summary: '', content: '', category: 'Actualité', imageUrl: '', published: true, scheduledAt: '' })
                  }
                >
                  Annuler
                </Button>
              )}
            </div>
          </form>

          <div className="bg-white rounded-3xl border border-brand-grey p-5 space-y-3">
            <h3 className="text-sm font-black text-brand-navy uppercase">
              Annonces enregistrées ({newsItems.length})
            </h3>
            {newsItems.length === 0 ? (
              <p className="text-xs text-brand-navy/60">Aucune annonce créée.</p>
            ) : (
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto">
                {newsItems.map((item) => (
                  <div key={item.id} className="p-3 rounded-2xl border border-brand-grey flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-black text-brand-navy truncate">{item.title}</div>
                      <div className="text-[11px] text-brand-navy/60">
                        {item.category} · {item.published ? 'Publiée' : 'Brouillon'}
                        {item.scheduledAt ? ` · Prog. ${new Date(item.scheduledAt).toLocaleDateString('fr-FR')}` : ''}
                      </div>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setNewsForm(item)}
                        className="px-2.5 py-1 rounded-lg bg-brand-grey text-[11px] font-bold cursor-pointer"
                      >
                        Modifier
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await platformModulesService.deleteAdminNews(adminEmail, item.id);
                          showMsg('Annonce supprimée.');
                          await loadAllForTab('news');
                        }}
                        aria-label="Supprimer"
                        className="p-1.5 rounded-lg bg-red-50 text-red-600 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. OFFRES À LA UNE */}
      {subTab === 'featured' && (
        <div className="space-y-5">
          <div className="bg-white rounded-3xl border border-brand-grey p-5 flex flex-wrap items-end gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-brand-navy">Type</span>
              <select
                value={pickType}
                onChange={(e) => {
                  setPickType(e.target.value as 'product' | 'service');
                  setPickId('');
                }}
                className="h-10 px-3 rounded-xl border border-brand-grey text-xs bg-white block"
              >
                <option value="product">Produit boutique</option>
                <option value="service">Service</option>
              </select>
            </label>
            <label className="space-y-1 flex-1 min-w-[220px]">
              <span className="text-[11px] font-bold text-brand-navy">Offre existante dans le catalogue</span>
              <select
                value={pickId}
                onChange={(e) => setPickId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-brand-grey text-xs bg-white"
              >
                <option value="">-- Sélectionner --</option>
                {availableCatalog.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title || item.name} — {Number(item.price || 0).toLocaleString('fr-FR')} FCFA
                  </option>
                ))}
              </select>
            </label>
            <Button type="button" variant="secondary" size="sm" className="h-10 rounded-xl text-xs font-extrabold" onClick={() => void handleAddFeatured()}>
              <Plus size={14} className="mr-1" /> Mettre à la une
            </Button>
          </div>

          <div className="bg-white rounded-3xl border border-brand-grey p-5 space-y-2.5">
            <h3 className="text-sm font-black text-brand-navy uppercase">
              Ordre d&apos;affichage ({featured.length})
            </h3>
            {featured.length === 0 ? (
              <p className="text-xs text-brand-navy/60">Aucune offre sélectionnée pour le moment.</p>
            ) : (
              featured.map((item, idx) => (
                <div key={item.refId} className="p-3 rounded-2xl border border-brand-grey flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-black text-brand-navy">
                      #{idx + 1} · {item.title}
                    </div>
                    <div className="text-[11px] text-brand-navy/60">
                      {item.itemType === 'product' ? 'Produit' : 'Service'} · {item.price.toLocaleString('fr-FR')} FCFA · {item.active ? 'Visible' : 'Masquée'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => void handleMoveFeatured(idx, -1)} className="p-1.5 rounded-lg bg-brand-grey cursor-pointer" aria-label="Monter"><ArrowUp size={13} /></button>
                    <button type="button" onClick={() => void handleMoveFeatured(idx, 1)} className="p-1.5 rounded-lg bg-brand-grey cursor-pointer" aria-label="Descendre"><ArrowDown size={13} /></button>
                    <button
                      type="button"
                      onClick={async () => {
                        const updated = await platformModulesService.toggleFeaturedOffer(adminEmail, item.refId, !item.active);
                        setFeatured(updated);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-brand-green text-[11px] font-bold cursor-pointer"
                    >
                      {item.active ? 'Désactiver' : 'Activer'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await platformModulesService.deleteFeaturedOffer(adminEmail, item.refId);
                        await loadAllForTab('featured');
                      }}
                      className="p-1.5 rounded-lg bg-red-50 text-red-600 cursor-pointer"
                      aria-label="Retirer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 3. TESTS & QUIZ */}
      {subTab === 'quizzes' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSaveQuiz} className="bg-white rounded-3xl border border-brand-grey p-5 space-y-3">
            <h3 className="text-sm font-black text-brand-navy uppercase">
              {quizForm.id ? 'Modifier le test' : 'Créer un test QCM'}
            </h3>
            <input
              required
              placeholder="Titre du test *"
              value={quizForm.title}
              onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-brand-grey text-xs"
            />
            <textarea
              rows={2}
              placeholder="Description"
              value={quizForm.description}
              onChange={(e) => setQuizForm({ ...quizForm, description: e.target.value })}
              className="w-full p-2.5 rounded-xl border border-brand-grey text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <select value={quizForm.category} onChange={(e) => setQuizForm({ ...quizForm, category: e.target.value })} className="h-9 px-2 rounded-xl border border-brand-grey text-xs bg-white">
                <option value="Entrepreneuriat">Entrepreneuriat</option>
                <option value="Business en ligne">Business en ligne</option>
                <option value="Développement personnel">Développement personnel</option>
                <option value="Développement web">Développement web</option>
                <option value="Marketing digital">Marketing digital</option>
              </select>
              <select value={quizForm.difficulty} onChange={(e) => setQuizForm({ ...quizForm, difficulty: e.target.value as any })} className="h-9 px-2 rounded-xl border border-brand-grey text-xs bg-white">
                <option value="Débutant">Débutant</option>
                <option value="Intermédiaire">Intermédiaire</option>
                <option value="Avancé">Avancé</option>
              </select>
              <input
                type="number"
                min={0}
                value={quizForm.durationMinutes}
                onChange={(e) => setQuizForm({ ...quizForm, durationMinutes: Number(e.target.value) })}
                placeholder="Durée (min)"
                className="h-9 px-2 rounded-xl border border-brand-grey text-xs"
              />
            </div>

            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
              {quizForm.questions.map((q, qi) => (
                <div key={qi} className="p-3 rounded-2xl bg-brand-grey/45 border border-brand-grey space-y-2">
                  <div className="flex justify-between items-center text-[11px] font-bold">
                    <span>Question {qi + 1}</span>
                    {quizForm.questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setQuizForm({ ...quizForm, questions: quizForm.questions.filter((_, i) => i !== qi) })
                        }
                        className="text-red-600 cursor-pointer"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                  <input
                    placeholder="Intitulé de la question"
                    value={q.prompt}
                    onChange={(e) => {
                      const next = [...quizForm.questions];
                      next[qi] = { ...next[qi], prompt: e.target.value };
                      setQuizForm({ ...quizForm, questions: next });
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-brand-grey text-xs bg-white"
                  />
                  {q.options.map((opt, oi) => (
                    <div key={oi} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct-${qi}`}
                        checked={q.correctIndex === oi}
                        onChange={() => {
                          const next = [...quizForm.questions];
                          next[qi] = { ...next[qi], correctIndex: oi };
                          setQuizForm({ ...quizForm, questions: next });
                        }}
                        title="Bonne réponse"
                      />
                      <input
                        placeholder={`Option ${oi + 1}`}
                        value={opt}
                        onChange={(e) => {
                          const next = [...quizForm.questions];
                          const opts = [...next[qi].options];
                          opts[oi] = e.target.value;
                          next[qi] = { ...next[qi], options: opts };
                          setQuizForm({ ...quizForm, questions: next });
                        }}
                        className="flex-1 h-8 px-2 rounded-lg border border-brand-grey text-xs bg-white"
                      />
                    </div>
                  ))}
                  <input
                    placeholder="Explication pédagogique"
                    value={q.explanation}
                    onChange={(e) => {
                      const next = [...quizForm.questions];
                      next[qi] = { ...next[qi], explanation: e.target.value };
                      setQuizForm({ ...quizForm, questions: next });
                    }}
                    className="w-full h-8 px-2.5 rounded-lg border border-brand-grey text-xs bg-white"
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                setQuizForm({
                  ...quizForm,
                  questions: [...quizForm.questions, { prompt: '', options: ['', '', ''], correctIndex: 0, explanation: '' }],
                })
              }
              className="text-xs font-bold text-brand-green inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus size={14} /> Ajouter une question
            </button>
            <div className="flex items-center justify-between pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={quizForm.published}
                  onChange={(e) => setQuizForm({ ...quizForm, published: e.target.checked })}
                />
                Publier ce test
              </label>
              <Button type="submit" variant="secondary" size="sm" className="rounded-xl text-xs font-extrabold">
                Enregistrer le test
              </Button>
            </div>
          </form>

          <div className="bg-white rounded-3xl border border-brand-grey p-5 space-y-2.5">
            <h3 className="text-sm font-black text-brand-navy uppercase">
              Tests existants ({quizzes.length})
            </h3>
            {quizzes.length === 0 ? (
              <p className="text-xs text-brand-navy/60">Aucun test enregistré.</p>
            ) : (
              quizzes.map((q) => (
                <div key={q.id} className="p-3 rounded-2xl border border-brand-grey flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-brand-navy">{q.title}</div>
                    <div className="text-[11px] text-brand-navy/60">
                      {q.category} · {q.questions.length} Q · {q.published ? 'Publié' : 'Brouillon'}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQuizForm(q)}
                      className="px-2.5 py-1 rounded-lg bg-brand-grey text-[11px] font-bold cursor-pointer"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await platformModulesService.deleteAdminQuiz(adminEmail, q.id);
                        await loadAllForTab('quizzes');
                      }}
                      className="p-1.5 rounded-lg bg-red-50 text-red-600 cursor-pointer"
                      aria-label="Supprimer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 4. FORMATIONS */}
      {subTab === 'courses' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleSaveCourse} className="bg-white rounded-3xl border border-brand-grey p-5 space-y-3">
              <h3 className="text-sm font-black text-brand-navy uppercase">
                {courseForm.id ? 'Modifier la formation' : 'Créer une formation'}
              </h3>
              <input
                required
                placeholder="Titre de la formation *"
                value={courseForm.title}
                onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-brand-grey text-xs"
              />
              <textarea
                rows={2}
                placeholder="Description"
                value={courseForm.description}
                onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-brand-grey text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Catégorie"
                  value={courseForm.category}
                  onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
                  className="h-9 px-3 rounded-xl border border-brand-grey text-xs"
                />
                <select
                  value={courseForm.linkedProductId}
                  onChange={(e) => setCourseForm({ ...courseForm, linkedProductId: e.target.value })}
                  className="h-9 px-2 rounded-xl border border-brand-grey text-xs bg-white"
                >
                  <option value="">Produit lié (optionnel)</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                {courseForm.modules.map((mod, mi) => (
                  <div key={mi} className="p-3 rounded-2xl bg-brand-grey/45 border border-brand-grey space-y-2">
                    <input
                      placeholder={`Titre du module ${mi + 1}`}
                      value={mod.title}
                      onChange={(e) => {
                        const next = [...courseForm.modules];
                        next[mi] = { ...next[mi], title: e.target.value };
                        setCourseForm({ ...courseForm, modules: next });
                      }}
                      className="w-full h-8 px-2.5 rounded-lg border border-brand-grey text-xs bg-white font-bold"
                    />
                    {mod.lessons.map((les, li) => (
                      <div key={li} className="space-y-1.5 pl-2 border-l-2 border-brand-green">
                        <input
                          placeholder="Titre de la leçon"
                          value={les.title}
                          onChange={(e) => {
                            const next = [...courseForm.modules];
                            const lessons = [...next[mi].lessons];
                            lessons[li] = { ...lessons[li], title: e.target.value };
                            next[mi] = { ...next[mi], lessons };
                            setCourseForm({ ...courseForm, modules: next });
                          }}
                          className="w-full h-8 px-2 rounded-lg border border-brand-grey text-xs bg-white"
                        />
                        <textarea
                          rows={2}
                          placeholder="Contenu de la leçon"
                          value={les.content}
                          onChange={(e) => {
                            const next = [...courseForm.modules];
                            const lessons = [...next[mi].lessons];
                            lessons[li] = { ...lessons[li], content: e.target.value };
                            next[mi] = { ...next[mi], lessons };
                            setCourseForm({ ...courseForm, modules: next });
                          }}
                          className="w-full p-2 rounded-lg border border-brand-grey text-xs bg-white"
                        />
                        <input
                          placeholder="Lien vidéo (optionnel, https://...)"
                          value={les.videoUrl || ''}
                          onChange={(e) => {
                            const next = [...courseForm.modules];
                            const lessons = [...next[mi].lessons];
                            lessons[li] = { ...lessons[li], videoUrl: e.target.value };
                            next[mi] = { ...next[mi], lessons };
                            setCourseForm({ ...courseForm, modules: next });
                          }}
                          className="w-full h-8 px-2 rounded-lg border border-brand-grey text-xs bg-white"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...courseForm.modules];
                        next[mi] = {
                          ...next[mi],
                          lessons: [...next[mi].lessons, { title: '', durationLabel: '10 min', content: '', videoUrl: '' }],
                        };
                        setCourseForm({ ...courseForm, modules: next });
                      }}
                      className="text-[11px] font-bold text-brand-green cursor-pointer"
                    >
                      + Ajouter une leçon
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  setCourseForm({
                    ...courseForm,
                    modules: [...courseForm.modules, { title: `Module ${courseForm.modules.length + 1}`, lessons: [{ title: '', content: '', videoUrl: '' }] }],
                  })
                }
                className="text-xs font-bold text-brand-navy cursor-pointer"
              >
                + Ajouter un module
              </button>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold">
                  <input type="checkbox" checked={courseForm.isFree} onChange={(e) => setCourseForm({ ...courseForm, isFree: e.target.checked })} />
                  Gratuite
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold">
                  <input type="checkbox" checked={courseForm.published} onChange={(e) => setCourseForm({ ...courseForm, published: e.target.checked })} />
                  Publier
                </label>
                <Button type="submit" variant="secondary" size="sm" className="rounded-xl text-xs font-extrabold ml-auto">
                  Enregistrer
                </Button>
              </div>
            </form>

            <div className="space-y-4">
              <div className="bg-white rounded-3xl border border-brand-grey p-5 space-y-2.5">
                <h3 className="text-sm font-black text-brand-navy uppercase">
                  Formations ({courses.length})
                </h3>
                {courses.length === 0 ? (
                  <p className="text-xs text-brand-navy/60">Aucune formation créée.</p>
                ) : (
                  courses.map((c) => (
                    <div key={c.id} className="p-3 rounded-2xl border border-brand-grey flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-brand-navy">{c.title}</div>
                        <div className="text-[11px] text-brand-navy/60">
                          {c.isFree ? 'Gratuite' : 'Accès contrôlé'} · {c.published ? 'Publiée' : 'Brouillon'} · {c.modules.length} mod.
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setCourseForm({
                              id: c.id,
                              title: c.title,
                              description: c.description,
                              category: c.category,
                              imageUrl: c.imageUrl || '',
                              linkedProductId: c.linkedProductId || '',
                              isFree: c.isFree,
                              published: c.published,
                              modules: c.modules,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-brand-grey text-[11px] font-bold cursor-pointer"
                        >
                          Modifier
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await platformModulesService.deleteAdminCourse(adminEmail, c.id);
                            await loadAllForTab('courses');
                          }}
                          className="p-1.5 rounded-lg bg-red-50 text-red-600 cursor-pointer"
                          aria-label="Supprimer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="bg-white rounded-3xl border border-brand-grey p-5 space-y-3">
                <h3 className="text-sm font-black text-brand-navy uppercase">Accorder un accès manuel</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select value={grantCourseId} onChange={(e) => setGrantCourseId(e.target.value)} className="h-9 px-2 rounded-xl border border-brand-grey text-xs bg-white">
                    <option value="">Formation...</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>{c.title}</option>
                    ))}
                  </select>
                  <select value={grantUserId} onChange={(e) => setGrantUserId(e.target.value)} className="h-9 px-2 rounded-xl border border-brand-grey text-xs bg-white">
                    <option value="">Membre...</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>{m.name || m.email}</option>
                    ))}
                  </select>
                </div>
                <Button type="button" variant="outline" size="sm" className="rounded-xl text-xs font-extrabold" onClick={() => void handleGrantCourse()}>
                  Accorder l&apos;accès
                </Button>
                {grants.length > 0 && (
                  <div className="space-y-1.5 pt-2">
                    {grants.map((g) => (
                      <div key={g.id} className="text-[11px] flex items-center justify-between gap-2 p-2 rounded-lg bg-brand-grey/45">
                        <span>{g.userEmail || g.userId} → {courses.find((c) => c.id === g.courseId)?.title || g.courseId}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await platformModulesService.revokeCourseAccess(adminEmail, g.id);
                            await loadAllForTab('courses');
                          }}
                          className="text-red-600 font-bold cursor-pointer"
                        >
                          Retirer
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {courseProgress.length > 0 && (
                  <div className="pt-2 border-t border-brand-grey space-y-1">
                    <div className="text-[11px] font-black text-brand-navy uppercase">Progressions suivies ({courseProgress.length})</div>
                    {courseProgress.slice(0, 10).map((p, idx) => (
                      <div key={idx} className="text-[11px] text-brand-navy/70">
                        {p.userId} — {courses.find((c) => c.id === p.courseId)?.title || p.courseId} : {p.completedLessonIds.length} leçon(s) terminée(s)
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. ÉVÉNEMENTS */}
      {subTab === 'events' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSaveEvent} className="bg-white rounded-3xl border border-brand-grey p-5 space-y-3">
            <h3 className="text-sm font-black text-brand-navy uppercase">
              {eventForm.id ? 'Modifier l’événement' : 'Créer un événement / webinaire'}
            </h3>
            <input required placeholder="Titre *" value={eventForm.title || ''} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} className="w-full h-10 px-3 rounded-xl border border-brand-grey text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Intervenant" value={eventForm.speaker || ''} onChange={(e) => setEventForm({ ...eventForm, speaker: e.target.value })} className="h-9 px-3 rounded-xl border border-brand-grey text-xs" />
              <input placeholder="Catégorie (Webinaire, Atelier...)" value={eventForm.category || 'Webinaire'} onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })} className="h-9 px-3 rounded-xl border border-brand-grey text-xs" />
              <input required type="datetime-local" value={eventForm.startsAt ? String(eventForm.startsAt).slice(0, 16) : ''} onChange={(e) => setEventForm({ ...eventForm, startsAt: e.target.value })} className="h-9 px-2.5 rounded-xl border border-brand-grey text-xs" />
              <input type="number" min={15} placeholder="Durée (min)" value={eventForm.durationMinutes ?? 60} onChange={(e) => setEventForm({ ...eventForm, durationMinutes: Number(e.target.value) })} className="h-9 px-3 rounded-xl border border-brand-grey text-xs" />
            </div>
            <input placeholder="Lien d'accès privé (visible uniquement aux inscrits confirmés)" value={eventForm.joinUrl || ''} onChange={(e) => setEventForm({ ...eventForm, joinUrl: e.target.value })} className="w-full h-9 px-3 rounded-xl border border-brand-grey text-xs" />
            <input placeholder="URL image (optionnel)" value={eventForm.imageUrl || ''} onChange={(e) => setEventForm({ ...eventForm, imageUrl: e.target.value })} className="w-full h-9 px-3 rounded-xl border border-brand-grey text-xs" />
            <textarea rows={3} placeholder="Description" value={eventForm.description || ''} onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })} className="w-full p-2.5 rounded-xl border border-brand-grey text-xs" />
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold">
                <input type="checkbox" checked={eventForm.isFree !== false} onChange={(e) => setEventForm({ ...eventForm, isFree: e.target.checked })} />
                Gratuit
              </label>
              {eventForm.isFree === false && (
                <input type="number" min={0} placeholder="Prix FCFA" value={eventForm.priceFcfa ?? 0} onChange={(e) => setEventForm({ ...eventForm, priceFcfa: Number(e.target.value) })} className="w-32 h-9 px-2.5 rounded-xl border border-brand-grey text-xs" />
              )}
              <label className="inline-flex items-center gap-1.5 text-xs font-bold">
                <input type="checkbox" checked={Boolean(eventForm.published)} onChange={(e) => setEventForm({ ...eventForm, published: e.target.checked })} />
                Publier
              </label>
              <Button type="submit" variant="secondary" size="sm" className="rounded-xl text-xs font-extrabold ml-auto">
                Enregistrer
              </Button>
            </div>
          </form>

          <div className="space-y-4">
            <div className="bg-white rounded-3xl border border-brand-grey p-5 space-y-2.5">
              <h3 className="text-sm font-black text-brand-navy uppercase">Événements ({events.length})</h3>
              {events.length === 0 ? (
                <p className="text-xs text-brand-navy/60">Aucun événement enregistré.</p>
              ) : (
                events.map((ev) => (
                  <div key={ev.id} className="p-3 rounded-2xl border border-brand-grey flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-black text-brand-navy">{ev.title}</div>
                      <div className="text-[11px] text-brand-navy/60">
                        {new Date(ev.startsAt).toLocaleString('fr-FR')} · {ev.published ? 'Publié' : 'Brouillon'}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => setEventForm(ev)} className="px-2.5 py-1 rounded-lg bg-brand-grey text-[11px] font-bold cursor-pointer">Modifier</button>
                      <button
                        type="button"
                        onClick={async () => {
                          await platformModulesService.deleteAdminEvent(adminEmail, ev.id);
                          await loadAllForTab('events');
                        }}
                        className="p-1.5 rounded-lg bg-red-50 text-red-600 cursor-pointer"
                        aria-label="Supprimer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="bg-white rounded-3xl border border-brand-grey p-5 space-y-2">
              <h3 className="text-sm font-black text-brand-navy uppercase">Inscriptions ({eventRegs.length})</h3>
              {eventRegs.length === 0 ? (
                <p className="text-xs text-brand-navy/60">Aucune inscription reçue.</p>
              ) : (
                <div className="space-y-2 max-h-[260px] overflow-y-auto">
                  {eventRegs.map((reg) => (
                    <div key={reg.id} className="p-2.5 rounded-xl bg-brand-grey/45 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold text-brand-navy">{reg.fullName}</div>
                        <div className="text-[11px] text-brand-navy/60">{reg.email}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await platformModulesService.updateEventRegistrationStatus(
                            adminEmail,
                            reg.id,
                            reg.status === 'confirmed' ? 'pending_payment' : 'confirmed'
                          );
                          await loadAllForTab('events');
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                          reg.status === 'confirmed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        <CheckCircle2 size={12} />
                        {reg.status === 'confirmed' ? 'Confirmé' : 'Valider'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
