import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MessageSquarePlus, ShieldCheck, Star } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { deliveryService } from '../../lib/deliveryService';
import { growthFeaturesService } from '../../lib/growthFeaturesService';
import type { ReviewItem } from '../../types/sandrino';
import { Button } from '../ui/Button';

interface ReviewsSectionProps {
  targetType: 'product' | 'service';
  targetId: string;
}

export const ReviewsSection: React.FC<ReviewsSectionProps> = ({ targetType, targetId }) => {
  const { user, profile } = useAuth();
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [canReview, setCanReview] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      growthFeaturesService
        .listReviews({ targetType, targetId })
        .then((list) => {
          if (active) setReviews(list);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    setLoading(true);
    load();
    window.addEventListener('sandrino:growth-updated', load);
    window.addEventListener('storage', load);
    return () => {
      active = false;
      window.removeEventListener('sandrino:growth-updated', load);
      window.removeEventListener('storage', load);
    };
  }, [targetType, targetId]);

  useEffect(() => {
    let active = true;
    if (!user?.id) {
      setCanReview(false);
      return;
    }
    deliveryService
      .getMemberOrders(user.id)
      .then((orders) => {
        if (!active) return;
        const paid = orders.some(
          (o) =>
            (o.paymentStatus === 'paid' || o.orderStatus === 'delivered') &&
            o.items.some((i) => i.id === targetId && i.type === targetType)
        );
        setCanReview(paid);
      })
      .catch(() => {
        if (active) setCanReview(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id, targetId, targetType]);

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !comment.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const saved = await growthFeaturesService.submitReview({
        targetType,
        targetId,
        userId: user.id,
        userName: profile?.full_name || user.email?.split('@')[0] || 'Client vérifié',
        rating,
        comment: comment.trim(),
        verifiedPurchase: true,
      });
      setReviews((prev) => {
        const idx = prev.findIndex((r) => r.id === saved.id || r.userId === saved.userId);
        if (idx >= 0) return prev.map((r, i) => (i === idx ? saved : r));
        return [saved, ...prev];
      });
      setComment('');
      setFeedback({ type: 'ok', text: 'Merci ! Votre avis vérifié a été publié.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Erreur lors de la publication.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-brand-grey">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-brand-green inline-flex items-center gap-1.5 mb-1">
            <ShieldCheck size={14} />
            Avis clients vérifiés
          </span>
          <h2 className="text-lg font-extrabold text-brand-navy uppercase tracking-tight">
            Ce qu&apos;en pensent nos clients ({reviews.length})
          </h2>
        </div>

        {avgRating && (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-amber-50 border border-amber-200 self-start">
            <Star size={18} className="fill-amber-400 text-amber-400" />
            <span className="text-lg font-black text-brand-navy tabular-nums">{avgRating}/5</span>
          </div>
        )}
      </div>

      {canReview ? (
        <form
          onSubmit={handleSubmit}
          className="p-5 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-extrabold text-brand-navy inline-flex items-center gap-1.5">
              <MessageSquarePlus size={15} className="text-brand-green" />
              Laisser votre avis vérifié
            </span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-0.5 cursor-pointer"
                  aria-label={`Noter ${star} sur 5`}
                >
                  <Star
                    size={20}
                    className={
                      star <= rating
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300'
                    }
                  />
                </button>
              ))}
            </div>
          </div>

          <textarea
            required
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Partagez votre retour concret sur la qualité, l'utilité et votre expérience..."
            className="w-full px-4 py-3 rounded-xl bg-white border border-emerald-200 text-xs sm:text-sm text-brand-navy focus:outline-none focus:border-brand-green"
          />

          {feedback && (
            <p
              className={`text-xs font-bold ${
                feedback.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {feedback.text}
            </p>
          )}

          <Button
            type="submit"
            variant="secondary"
            size="sm"
            disabled={submitting}
            className="rounded-xl text-xs"
          >
            {submitting && <Loader2 size={14} className="mr-1.5 animate-spin" />}
            Publier mon avis vérifié
          </Button>
        </form>
      ) : (
        <p className="text-xs text-brand-navy/60 bg-brand-grey/40 p-3.5 rounded-xl border border-brand-grey">
          Seuls les clients ayant une commande validée pour cette offre peuvent publier un avis vérifié.
        </p>
      )}

      {loading ? (
        <div className="py-6 text-center text-xs text-brand-navy/50">Chargement des avis...</div>
      ) : reviews.length === 0 ? (
        <div className="py-8 text-center text-xs text-brand-navy/55 bg-brand-grey/30 rounded-2xl border border-dashed border-brand-grey">
          Aucun avis publié pour le moment. Soyez le premier client à partager votre expérience !
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((rev) => (
            <div
              key={rev.id}
              className="p-4 rounded-2xl bg-brand-grey/30 border border-brand-grey space-y-2"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold text-brand-navy">{rev.userName}</span>
                  {rev.verifiedPurchase && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      <CheckCircle2 size={10} />
                      Achat vérifié
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      size={13}
                      className={s <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}
                    />
                  ))}
                </div>
              </div>
              <p className="text-xs sm:text-sm text-brand-navy/80 whitespace-pre-wrap leading-relaxed">
                {rev.comment}
              </p>
              <span className="text-[10px] text-brand-navy/45 block">
                {new Date(rev.createdAt).toLocaleDateString('fr-FR', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
