import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  MessageCircleQuestion,
  Mail,
  Pin,
  Trash2,
  Plus,
  Download,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import {
  retentionService,
  type CommunityQuestion,
  type CommunityTip,
  type NewsletterSubscriber,
} from '../../lib/retentionService';
import { Button } from '../ui/Button';

interface AdminRetentionTabProps {
  adminEmail: string;
  onBack?: () => void;
}

type SubTab = 'tips' | 'questions' | 'newsletter';

export const AdminRetentionTab: React.FC<AdminRetentionTabProps> = ({ adminEmail, onBack }) => {
  const [subTab, setSubTab] = useState<SubTab>('tips');
  const [loading, setLoading] = useState(true);
  const [tips, setTips] = useState<CommunityTip[]>([]);
  const [questions, setQuestions] = useState<CommunityQuestion[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  // Form nouvelle astuce
  const [tipTitle, setTipTitle] = useState('');
  const [tipContent, setTipContent] = useState('');
  const [tipCategory, setTipCategory] = useState('Astuce business');
  const [tipCtaLabel, setTipCtaLabel] = useState('');
  const [tipCtaHref, setTipCtaHref] = useState('');
  const [tipPinned, setTipPinned] = useState(true);
  const [savingTip, setSavingTip] = useState(false);

  // Réponses Q&R en cours de saisie
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  const flash = (text: string, isError = false) => {
    setNotice({ text, isError });
    setTimeout(() => setNotice((prev) => (prev?.text === text ? null : prev)), 3200);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [comm, news] = await Promise.all([
        retentionService.getCommunityAdmin(adminEmail),
        retentionService.listNewsletterAdmin(adminEmail),
      ]);
      setTips(comm.tips);
      setQuestions(comm.questions);
      setSubscribers(news);
      const nextDrafts: Record<string, string> = {};
      comm.questions.forEach((q) => {
        nextDrafts[q.id] = q.answer || '';
      });
      setAnswerDrafts(nextDrafts);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Erreur de chargement.', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminEmail]);

  const handleSaveTip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tipTitle.trim() || !tipContent.trim()) return;
    const cleanHref = tipCtaHref.trim();
    if (cleanHref && (!cleanHref.startsWith('/') || cleanHref.startsWith('//'))) {
      flash('La destination doit être un lien interne commençant par « / » (ex : /outils).', true);
      return;
    }
    setSavingTip(true);
    try {
      await retentionService.saveTip(adminEmail, {
        title: tipTitle.trim(),
        content: tipContent.trim(),
        category: tipCategory.trim() || 'Astuce',
        ctaLabel: tipCtaLabel.trim() || undefined,
        ctaHref: cleanHref || undefined,
        pinned: tipPinned,
      });
      setTipTitle('');
      setTipContent('');
      setTipCtaLabel('');
      setTipCtaHref('');
      flash('Astuce publiée.');
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Impossible de publier l’astuce.', true);
    } finally {
      setSavingTip(false);
    }
  };

  const handleTogglePin = async (tip: CommunityTip) => {
    try {
      await retentionService.saveTip(adminEmail, { ...tip, pinned: !tip.pinned });
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Impossible de modifier l’épingle.', true);
    }
  };

  const handleDeleteTip = async (id: string) => {
    try {
      await retentionService.deleteTip(adminEmail, id);
      flash('Astuce supprimée.');
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Impossible de supprimer l’astuce.', true);
    }
  };

  const handleAnswerQuestion = async (q: CommunityQuestion, publish: boolean) => {
    const answer = (answerDrafts[q.id] || '').trim();
    if (!answer) {
      flash('Saisissez une réponse avant d’enregistrer.', true);
      return;
    }
    try {
      await retentionService.answerQuestion(adminEmail, q.id, answer, publish);
      flash(publish ? 'Réponse publiée.' : 'Réponse enregistrée en brouillon.');
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Impossible d’enregistrer la réponse.', true);
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    try {
      await retentionService.deleteQuestion(adminEmail, id);
      flash('Question supprimée.');
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Impossible de supprimer la question.', true);
    }
  };

  const handleDeleteSubscriber = async (email: string) => {
    try {
      await retentionService.deleteNewsletterAdmin(adminEmail, email);
      setSubscribers((prev) => prev.filter((s) => s.email !== email));
      flash('Inscrit retiré.');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Impossible de retirer cet inscrit.', true);
    }
  };

  const handleExportCsv = () => {
    const header = 'email,nom,date_inscription\n';
    const rows = subscribers
      .map(
        (s) =>
          `"${s.email.replace(/"/g, '""')}","${(s.name || '').replace(/"/g, '""')}","${s.subscribedAt}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sandrino-newsletter-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const pendingQuestionsCount = questions.filter((q) => q.status === 'pending').length;

  return (
    <div className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-6">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-brand-grey hover:bg-brand-navy hover:text-white text-brand-navy text-xs font-bold transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} />
          Retour à la vue d&apos;ensemble
        </button>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight">
            Communauté &amp; Fidélisation
          </h2>
          <p className="text-xs text-brand-navy/65 mt-0.5">
            Gérez vos astuces épinglées, modérez les questions visiteurs et exportez votre liste newsletter.
          </p>
        </div>
        {notice && (
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${
              notice.isError
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {notice.isError ? (
              <AlertCircle size={14} className="text-red-600" />
            ) : (
              <CheckCircle2 size={14} className="text-brand-green" />
            )}{' '}
            {notice.text}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-brand-grey pb-4">
        <button
          type="button"
          onClick={() => setSubTab('tips')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
            subTab === 'tips' ? 'bg-brand-navy text-white' : 'bg-brand-grey/60 text-brand-navy hover:bg-brand-grey'
          }`}
        >
          <Sparkles size={14} /> Astuces ({tips.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('questions')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
            subTab === 'questions' ? 'bg-brand-navy text-white' : 'bg-brand-grey/60 text-brand-navy hover:bg-brand-grey'
          }`}
        >
          <MessageCircleQuestion size={14} /> Q&amp;R ({pendingQuestionsCount} en attente)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('newsletter')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
            subTab === 'newsletter' ? 'bg-brand-navy text-white' : 'bg-brand-grey/60 text-brand-navy hover:bg-brand-grey'
          }`}
        >
          <Mail size={14} /> Newsletter ({subscribers.length})
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-brand-navy/60">
          <Loader2 size={20} className="animate-spin mx-auto text-brand-green mb-2" />
          Chargement...
        </div>
      ) : null}

      {!loading && subTab === 'tips' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveTip} className="p-5 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-3">
            <div className="text-xs font-black uppercase tracking-wider text-brand-navy">
              Publier une nouvelle astuce / opportunité
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={tipTitle}
                onChange={(e) => setTipTitle(e.target.value)}
                placeholder="Titre court et clair"
                className="h-10 px-3 rounded-xl border border-brand-grey bg-white text-sm"
              />
              <input
                value={tipCategory}
                onChange={(e) => setTipCategory(e.target.value)}
                placeholder="Catégorie (ex: Astuce business)"
                className="h-10 px-3 rounded-xl border border-brand-grey bg-white text-sm"
              />
            </div>
            <textarea
              required
              rows={3}
              value={tipContent}
              onChange={(e) => setTipContent(e.target.value)}
              placeholder="Contenu de l'astuce..."
              className="w-full p-3 rounded-xl border border-brand-grey bg-white text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={tipCtaLabel}
                onChange={(e) => setTipCtaLabel(e.target.value)}
                placeholder="Texte du lien (optionnel)"
                className="h-10 px-3 rounded-xl border border-brand-grey bg-white text-xs"
              />
              <input
                value={tipCtaHref}
                onChange={(e) => setTipCtaHref(e.target.value)}
                placeholder="Destination interne (ex: /outils)"
                className="h-10 px-3 rounded-xl border border-brand-grey bg-white text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-brand-navy cursor-pointer">
                <input
                  type="checkbox"
                  checked={tipPinned}
                  onChange={(e) => setTipPinned(e.target.checked)}
                  className="accent-brand-green"
                />
                Épingler en haut de la communauté
              </label>
              <Button type="submit" disabled={savingTip} variant="secondary" size="sm" className="rounded-xl text-xs font-extrabold">
                <Plus size={14} className="mr-1" /> Publier
              </Button>
            </div>
          </form>

          <div className="space-y-3">
            {tips.map((tip) => (
              <div key={tip.id} className="p-4 rounded-2xl border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase text-brand-green">
                    {tip.category} {tip.pinned ? '· Épinglée' : ''}
                  </div>
                  <div className="text-sm font-extrabold text-brand-navy">{tip.title}</div>
                  <p className="text-xs text-brand-navy/65 mt-0.5 line-clamp-2">{tip.content}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleTogglePin(tip)}
                    className={`h-8 px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer border ${
                      tip.pinned
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-white border-brand-grey text-brand-navy/70'
                    }`}
                  >
                    <Pin size={12} /> {tip.pinned ? 'Désépingler' : 'Épingler'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTip(tip.id)}
                    aria-label="Supprimer l'astuce"
                    className="h-8 w-8 rounded-lg border border-brand-grey text-red-500 hover:bg-red-50 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && subTab === 'questions' && (
        <div className="space-y-4">
          {questions.length === 0 ? (
            <p className="text-sm text-brand-navy/60 py-6 text-center">Aucune question pour le moment.</p>
          ) : (
            questions.map((q) => (
              <div key={q.id} className="p-4 sm:p-5 rounded-2xl border border-brand-grey space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-brand-navy">{q.authorName}</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase ${
                      q.status === 'published'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {q.status === 'published' ? 'Publiée' : 'En attente'}
                  </span>
                </div>
                <p className="text-sm font-bold text-brand-navy">{q.question}</p>
                <textarea
                  rows={2}
                  value={answerDrafts[q.id] || ''}
                  onChange={(e) => setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  placeholder="Rédigez votre réponse..."
                  className="w-full p-3 rounded-xl border border-brand-grey text-xs focus:outline-none focus:border-brand-green"
                />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" size="sm" className="rounded-xl text-xs" onClick={() => handleAnswerQuestion(q, true)}>
                    Répondre &amp; Publier
                  </Button>
                  <Button type="button" variant="outline" size="sm" className="rounded-xl text-xs" onClick={() => handleAnswerQuestion(q, false)}>
                    Enregistrer en brouillon
                  </Button>
                  <button
                    type="button"
                    onClick={() => handleDeleteQuestion(q.id)}
                    className="h-9 px-3 rounded-xl border border-red-200 text-red-600 text-xs font-bold hover:bg-red-50 cursor-pointer"
                  >
                    Supprimer
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {!loading && subTab === 'newsletter' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold text-brand-navy/70">
              {subscribers.length} adresse(s) inscrite(s)
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={subscribers.length === 0}
              onClick={handleExportCsv}
              className="rounded-xl text-xs font-extrabold"
            >
              <Download size={14} className="mr-1.5" />
              Exporter CSV
            </Button>
          </div>
          {subscribers.length === 0 ? (
            <p className="text-sm text-brand-navy/60 py-6 text-center">Aucun inscrit pour le moment.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-brand-grey/60 text-brand-navy">
                    <th className="py-2.5 px-3 text-left rounded-tl-xl">E-mail</th>
                    <th className="py-2.5 px-3 text-left">Prénom</th>
                    <th className="py-2.5 px-3 text-left">Date</th>
                    <th className="py-2.5 px-3 text-right rounded-tr-xl">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {subscribers.map((s) => (
                    <tr key={s.email} className="border-b border-brand-grey">
                      <td className="py-2.5 px-3 font-bold text-brand-navy">{s.email}</td>
                      <td className="py-2.5 px-3 text-brand-navy/70">{s.name || '—'}</td>
                      <td className="py-2.5 px-3 text-brand-navy/60">
                        {new Date(s.subscribedAt).toLocaleDateString('fr-FR')}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteSubscriber(s.email)}
                          className="text-red-500 hover:underline font-bold cursor-pointer"
                        >
                          Retirer
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
