import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Pin,
  MessageCircleQuestion,
  Send,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Users,
  Sparkles,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  retentionService,
  type CommunityQuestion,
  type CommunityTip,
} from '../lib/retentionService';
import { Button } from '../components/ui/Button';
import { NewsletterBar } from '../components/common/NewsletterBar';

export const CommunityHub = () => {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [tips, setTips] = useState<CommunityTip[]>([]);
  const [questions, setQuestions] = useState<CommunityQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [authorName, setAuthorName] = useState(profile?.full_name || '');
  const [questionText, setQuestionText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const handleBack = () => {
    const historyIdx =
      typeof window !== 'undefined' && window.history.state && typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;
    if (historyIdx > 0) navigate(-1);
    else navigate('/');
  };

  useEffect(() => {
    if (profile?.full_name && !authorName) {
      setAuthorName(profile.full_name);
    }
  }, [profile?.full_name, authorName]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await retentionService.getCommunityPublic();
        if (active) {
          setTips(data.tips);
          setQuestions(data.questions);
        }
      } catch {
        if (active) setLoadError('Impossible de charger les astuces pour le moment.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    if (user?.id) {
      void retentionService.recordAction(user.id, 'tip');
    }
    return () => {
      active = false;
    };
  }, [user?.id]);

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim()) return;
    setSubmitting(true);
    setSubmitError('');
    setSubmittedOk(false);
    try {
      await retentionService.submitQuestion({
        authorName: authorName.trim() || 'Visiteur SANDRINO',
        authorUserId: user?.id,
        question: questionText.trim(),
      });
      setQuestionText('');
      setSubmittedOk(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Envoi impossible pour le moment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-grey pb-20">
      <section className="bg-brand-navy text-white pt-10 pb-12 px-4 sm:px-6 border-b border-white/10">
        <div className="mx-auto max-w-6xl">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold mb-5 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            Retour
          </button>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-[0.2em] mb-3">
              <Users size={14} />
              Communauté &amp; Entraide
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight leading-tight">
              Astuces du Jour &amp; Q&amp;R
            </h1>
            <p className="text-sm sm:text-base text-white/75 mt-3 max-w-2xl leading-relaxed">
              Retrouvez nos astuces concrètes de la semaine, posez vos questions à l&apos;équipe SANDRINO et échangez avec une communauté qui avance.
            </p>
          </div>
          <a
            href="https://whatsapp.com/channel/0029VbEItqiIXnlrIqS4fv1x"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-2xl bg-[#25D366] hover:bg-[#1FB658] text-white text-xs sm:text-sm font-extrabold transition-colors shrink-0"
          >
            Rejoindre la chaîne WhatsApp
            <ArrowRight size={15} />
          </a>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 mt-10 space-y-12">
        {loadError && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            {loadError}
          </div>
        )}
        {/* ASTUCES & OPPORTUNITÉS */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight flex items-center gap-2">
                <Sparkles size={20} className="text-brand-green" />
                Astuces &amp; opportunités de la semaine
              </h2>
              <p className="text-xs sm:text-sm text-brand-navy/65 mt-0.5">
                Des conseils courts et actionnables sélectionnés par l&apos;équipe.
              </p>
            </div>
            <Link to="/outils" className="text-xs font-extrabold text-brand-green hover:underline inline-flex items-center gap-1">
              Ouvrir les outils gratuits <ArrowRight size={13} />
            </Link>
          </div>

          {loading ? (
            <div className="bg-white rounded-3xl border border-brand-grey p-10 text-center text-xs text-brand-navy/60">
              <Loader2 size={20} className="animate-spin mx-auto text-brand-green mb-2" />
              Chargement des astuces...
            </div>
          ) : tips.length === 0 ? (
            <div className="bg-white rounded-3xl border border-brand-grey p-10 text-center text-sm text-brand-navy/65">
              De nouvelles astuces arrivent très bientôt.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {tips.map((tip) => (
                <article
                  key={tip.id}
                  className={`rounded-3xl p-6 border flex flex-col justify-between gap-4 shadow-sm ${
                    tip.pinned
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-white border-brand-grey'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-brand-green">
                        {tip.category}
                      </span>
                      {tip.pinned && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800">
                          <Pin size={11} /> Épinglée
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-black text-brand-navy leading-snug">
                      {tip.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-brand-navy/75 leading-relaxed">
                      {tip.content}
                    </p>
                  </div>
                  {tip.ctaHref && tip.ctaLabel && tip.ctaHref.startsWith('/') && !tip.ctaHref.startsWith('//') && (
                    <Link
                      to={tip.ctaHref}
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold text-brand-green hover:underline"
                    >
                      {tip.ctaLabel}
                      <ArrowRight size={13} />
                    </Link>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Q&R MODÉRÉ + FORMULAIRE */}
        <section className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 space-y-4">
            <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight flex items-center gap-2">
              <MessageCircleQuestion size={22} className="text-brand-green" />
              Questions &amp; Réponses
            </h2>
            {questions.length === 0 ? (
              <div className="bg-white rounded-3xl border border-brand-grey p-8 text-center text-sm text-brand-navy/65">
                Aucune question publiée pour le moment. Soyez le premier à poser la vôtre !
              </div>
            ) : (
              <div className="space-y-4">
                {questions.map((q) => (
                  <div key={q.id} className="bg-white rounded-3xl border border-brand-grey p-6 shadow-sm space-y-3">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-brand-navy/55 font-semibold">
                      <span>Posée par {q.authorName}</span>
                      <span>{new Date(q.createdAt).toLocaleDateString('fr-FR')}</span>
                    </div>
                    <h3 className="text-sm sm:text-base font-extrabold text-brand-navy leading-snug">
                      {q.question}
                    </h3>
                    {q.answer && (
                      <div className="p-4 rounded-2xl bg-brand-grey/50 border-l-4 border-brand-green text-xs sm:text-sm text-brand-navy/85 leading-relaxed">
                        <span className="block text-[10px] font-black uppercase tracking-wider text-brand-green mb-1">
                          Réponse SANDRINO
                        </span>
                        {q.answer}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-2">
            <form
              onSubmit={handleSubmitQuestion}
              className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-4 sticky top-24"
            >
              <div>
                <h3 className="text-lg font-black text-brand-navy uppercase tracking-tight">
                  Poser une question
                </h3>
                <p className="text-xs text-brand-navy/65 mt-1">
                  Votre question est relue par l&apos;équipe avant publication avec notre réponse complète.
                </p>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-brand-navy">Votre prénom ou pseudo</span>
                <input
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="Ex: Koffi"
                  className="w-full h-10 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-brand-navy">Votre question</span>
                <textarea
                  required
                  minLength={10}
                  rows={4}
                  value={questionText}
                  onChange={(e) => {
                    setQuestionText(e.target.value);
                    if (submittedOk) setSubmittedOk(false);
                  }}
                  placeholder="Ex : Comment fixer le prix de livraison pour mes clientes à Lomé ?"
                  className="w-full p-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green"
                />
              </label>
              {submittedOk && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-brand-green" />
                  Merci ! Votre question a bien été envoyée pour modération et réponse.
                </div>
              )}
              {submitError && (
                <p className="text-xs text-red-600 font-semibold">{submitError}</p>
              )}
              <Button type="submit" disabled={submitting} variant="secondary" size="md" className="w-full rounded-xl text-xs font-extrabold">
                {submitting ? <Loader2 size={15} className="animate-spin mr-1.5" /> : <Send size={14} className="mr-1.5" />}
                Envoyer ma question
              </Button>
            </form>
          </div>
        </section>

        <NewsletterBar />
      </div>
    </div>
  );
};
