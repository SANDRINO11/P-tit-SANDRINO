import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  platformModulesService,
  type PublicQuiz,
  type QuizCorrectionItem,
} from '../lib/platformModulesService';
import { Button } from '../components/ui/Button';
import { NavyPhotoBackdrop } from '../components/ui/NavyPhotoBackdrop';

const QUIZ_CATEGORIES = [
  'Toutes',
  'Entrepreneuriat',
  'Business en ligne',
  'Développement personnel',
  'Développement web',
  'Marketing digital',
];

export const QuizzesPage = () => {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState<PublicQuiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('Toutes');

  const [activeQuiz, setActiveQuiz] = useState<PublicQuiz | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    quizTitle: string;
    score: number;
    total: number;
    percent: number;
    corrections: QuizCorrectionItem[];
    saved: boolean;
  } | null>(null);

  const handleBack = () => {
    const idx =
      typeof window !== 'undefined' && window.history.state && typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;
    if (idx > 0) navigate(-1);
    else navigate('/');
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    platformModulesService
      .getPublicQuizzes()
      .then((list) => {
        if (active) setQuizzes(list);
      })
      .catch((err: any) => {
        if (active) setError(err?.message || 'Impossible de charger les tests.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const submitCurrentQuiz = async (quiz: PublicQuiz, chosenAnswers: Record<string, number>) => {
    setSubmitting(true);
    setError('');
    try {
      const elapsed = Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000));
      const data = await platformModulesService.submitQuiz({
        quizId: quiz.id,
        answers: chosenAnswers,
        durationSeconds: elapsed,
        userId: user?.id,
        userName: profile?.full_name || user?.email,
      });
      setResult({
        quizTitle: data.quizTitle,
        score: data.score,
        total: data.total,
        percent: data.percent,
        corrections: data.corrections,
        saved: Boolean(data.savedAttempt),
      });
      setRemainingSeconds(null);
    } catch (err: any) {
      setError(err?.message || 'Impossible de corriger ce test.');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!activeQuiz || result || remainingSeconds === null) return;
    if (remainingSeconds <= 0) {
      void submitCurrentQuiz(activeQuiz, answers);
      return;
    }
    const timer = window.setTimeout(() => {
      setRemainingSeconds((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuiz, result, remainingSeconds]);

  const startQuiz = (quiz: PublicQuiz) => {
    setActiveQuiz(quiz);
    setAnswers({});
    setResult(null);
    setError('');
    startedAtRef.current = Date.now();
    setRemainingSeconds(quiz.durationMinutes > 0 ? quiz.durationMinutes * 60 : null);
  };

  const filtered = useMemo(
    () =>
      quizzes.filter(
        (q) => category === 'Toutes' || q.category.toLowerCase() === category.toLowerCase()
      ),
    [quizzes, category]
  );

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-brand-grey pb-20">
      <section className="relative overflow-hidden bg-brand-navy text-white pt-10 pb-12 px-4 sm:px-6 border-b border-white/10">
        <NavyPhotoBackdrop imageKey="domain_web_dev" />
        <div className="relative z-10 mx-auto max-w-6xl">
          <button
            type="button"
            onClick={activeQuiz ? () => { setActiveQuiz(null); setResult(null); setRemainingSeconds(null); } : handleBack}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold mb-5 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            {activeQuiz ? 'Retour aux tests' : 'Retour'}
          </button>
          <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-[0.2em] mb-3">
            <ClipboardCheck size={14} />
            Tests &amp; évaluations
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight leading-tight">
            {activeQuiz ? activeQuiz.title : 'Évaluez vos Compétences'}
          </h1>
          <p className="text-sm sm:text-base text-white/75 mt-3 max-w-2xl leading-relaxed">
            {activeQuiz
              ? activeQuiz.description || `${activeQuiz.category} · Niveau ${activeQuiz.difficulty}`
              : 'Répondez à nos évaluations QCM avec correction détaillée, explications pédagogiques et suivi de vos résultats dans votre espace membre.'}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 -mt-6 space-y-6">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-4 rounded-2xl">
            {error}
          </div>
        )}

        {!activeQuiz && (
          <>
            <div className="bg-white rounded-3xl border border-brand-grey p-4 shadow-sm flex flex-wrap gap-2">
              {QUIZ_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    category === cat
                      ? 'bg-brand-navy text-white'
                      : 'bg-brand-grey text-brand-navy/80 hover:bg-brand-green/15'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="bg-white rounded-3xl border border-brand-grey p-12 text-center text-sm font-semibold text-brand-navy/60">
                Chargement des évaluations...
              </div>
            ) : filtered.length === 0 ? (
              <div className="bg-white rounded-3xl border border-brand-grey p-12 text-center space-y-3">
                <ClipboardCheck size={36} className="mx-auto text-brand-navy/30" />
                <h2 className="text-lg font-black text-brand-navy">
                  Aucun test publié dans cette catégorie
                </h2>
                <p className="text-xs sm:text-sm text-brand-navy/65 max-w-md mx-auto">
                  Les évaluations créées et publiées par l&apos;administration SANDRINO apparaîtront automatiquement ici.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filtered.map((quiz) => (
                  <div
                    key={quiz.id}
                    className="bg-white rounded-3xl border border-brand-grey p-6 shadow-sm flex flex-col gap-4"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-brand-green uppercase">
                        {quiz.category}
                      </span>
                      <span className="text-brand-navy/60">{quiz.difficulty}</span>
                    </div>
                    <div>
                      <h2 className="text-lg font-black text-brand-navy leading-snug">{quiz.title}</h2>
                      {quiz.description && (
                        <p className="text-xs text-brand-navy/70 mt-1.5 leading-relaxed">
                          {quiz.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-4 text-xs text-brand-navy/65 font-semibold mt-auto pt-3 border-t border-brand-grey">
                      <span>{quiz.questionCount} question(s)</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock size={13} />
                        {quiz.durationMinutes > 0 ? `${quiz.durationMinutes} min` : 'Sans limite'}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-full rounded-xl text-xs font-extrabold"
                      onClick={() => startQuiz(quiz)}
                    >
                      Commencer le test
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {activeQuiz && !result && (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-brand-grey p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 sticky top-20 z-10">
              <div className="text-xs font-bold text-brand-navy">
                Répondu :{' '}
                <span className="text-brand-green tabular-nums">
                  {Object.keys(answers).length} / {activeQuiz.questions.length}
                </span>
              </div>
              {remainingSeconds !== null && (
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black tabular-nums ${
                    remainingSeconds < 60
                      ? 'bg-red-100 text-red-700'
                      : 'bg-brand-navy text-white'
                  }`}
                >
                  <Clock size={14} />
                  {formatTimer(remainingSeconds)}
                </div>
              )}
            </div>

            {activeQuiz.questions.map((qn, qIdx) => (
              <div
                key={qn.id}
                className="bg-white rounded-3xl border border-brand-grey p-6 shadow-sm space-y-4"
              >
                <div className="text-xs font-black uppercase tracking-wider text-brand-green">
                  Question {qIdx + 1} / {activeQuiz.questions.length}
                </div>
                <h3 className="text-base font-extrabold text-brand-navy leading-snug">
                  {qn.prompt}
                </h3>
                <div className="space-y-2">
                  {qn.options.map((opt, optIdx) => {
                    const checked = answers[qn.id] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [qn.id]: optIdx }))}
                        className={`w-full text-left px-4 py-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                          checked
                            ? 'bg-emerald-50 border-brand-green text-brand-navy ring-1 ring-brand-green'
                            : 'bg-white border-brand-grey text-brand-navy/85 hover:border-brand-green/50'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="flex justify-end">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={submitting}
                className="rounded-xl text-xs font-extrabold px-8"
                onClick={() => void submitCurrentQuiz(activeQuiz, answers)}
              >
                {submitting ? 'Correction en cours...' : 'Valider et voir ma correction'}
              </Button>
            </div>
          </div>
        )}

        {activeQuiz && result && (
          <div className="space-y-6">
            <div className="relative overflow-hidden bg-brand-navy text-white rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <NavyPhotoBackdrop imageKey="domain_web_dev" opacityClassName="opacity-25" />
              <div className="relative z-10 space-y-2">
                <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
                  <Trophy size={15} />
                  Résultat calculé
                </div>
                <h2 className="text-2xl sm:text-3xl font-black">
                  {result.score} / {result.total}{' '}
                  <span className="text-emerald-400">({result.percent} %)</span>
                </h2>
                <p className="text-xs text-white/75">
                  {result.saved
                    ? 'Ce résultat a été enregistré dans votre historique membre.'
                    : 'Connectez-vous pour sauvegarder automatiquement votre historique de tests.'}
                </p>
              </div>
              <div className="relative z-10 flex flex-wrap gap-2.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="rounded-xl text-xs font-extrabold"
                  onClick={() => startQuiz(activeQuiz)}
                >
                  <RotateCcw size={14} className="mr-1.5" />
                  Refaire ce test
                </Button>
                {user?.id && (
                  <Link to="/dashboard?tab=tests">
                    <Button variant="outline" size="sm" className="rounded-xl text-xs font-extrabold bg-white text-brand-navy">
                      Mon historique
                    </Button>
                  </Link>
                )}
              </div>
            </div>

            <div className="space-y-4">
              {result.corrections.map((c, idx) => (
                <div
                  key={c.questionId}
                  className={`bg-white rounded-3xl border p-6 shadow-sm space-y-3 ${
                    c.isCorrect ? 'border-emerald-200' : 'border-red-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm sm:text-base font-extrabold text-brand-navy">
                      {idx + 1}. {c.prompt}
                    </h3>
                    {c.isCorrect ? (
                      <CheckCircle2 size={20} className="text-brand-green shrink-0" />
                    ) : (
                      <XCircle size={20} className="text-red-500 shrink-0" />
                    )}
                  </div>
                  <div className="text-xs space-y-1">
                    <div className="text-brand-navy/75">
                      Votre réponse :{' '}
                      <strong className={c.isCorrect ? 'text-brand-green' : 'text-red-600'}>
                        {c.selectedIndex >= 0 ? c.options[c.selectedIndex] : 'Aucune réponse'}
                      </strong>
                    </div>
                    {!c.isCorrect && (
                      <div className="text-brand-navy/75">
                        Bonne réponse :{' '}
                        <strong className="text-brand-green">{c.options[c.correctIndex]}</strong>
                      </div>
                    )}
                  </div>
                  {c.explanation && (
                    <div className="p-3.5 rounded-2xl bg-brand-grey/70 text-xs text-brand-navy/85 leading-relaxed">
                      <strong>Explication :</strong> {c.explanation}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
