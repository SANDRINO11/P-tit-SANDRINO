import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  platformModulesService,
  type PublicEventItem,
} from '../lib/platformModulesService';
import { Button } from '../components/ui/Button';
import { NavyPhotoBackdrop } from '../components/ui/NavyPhotoBackdrop';

const formatDateTime = (iso: string) => {
  try {
    return new Date(iso).toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

export const EventsPage = () => {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [upcoming, setUpcoming] = useState<PublicEventItem[]>([]);
  const [past, setPast] = useState<PublicEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [selectedEvent, setSelectedEvent] = useState<PublicEventItem | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleBack = () => {
    const idx =
      typeof window !== 'undefined' && window.history.state && typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;
    if (idx > 0) navigate(-1);
    else navigate('/');
  };

  const loadEvents = () => {
    setLoading(true);
    setError('');
    platformModulesService
      .getPublicEvents(user?.id, user?.email)
      .then((res) => {
        setUpcoming(res.upcoming || []);
        setPast(res.past || []);
      })
      .catch((err: any) => {
        setError(err?.message || 'Impossible de charger les événements.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.email]);

  const openRegistration = (ev: PublicEventItem) => {
    setSelectedEvent(ev);
    setFullName(profile?.full_name || '');
    setEmail(user?.email || '');
    setPhone('');
    setNotice('');
    setError('');
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const res = await platformModulesService.registerEvent({
        eventId: selectedEvent.id,
        userId: user?.id,
        fullName,
        email,
        phone,
      });
      setNotice(
        res.registration.status === 'confirmed'
          ? `Inscription confirmée pour « ${res.eventTitle} ».${res.joinUrl ? ' Le lien d’accès est maintenant affiché sur la carte.' : ''}`
          : `Demande d’inscription enregistrée pour « ${res.eventTitle} ». Votre accès sera confirmé dès validation du paiement par l’administration SANDRINO.`
      );
      setSelectedEvent(null);
      loadEvents();
    } catch (err: any) {
      setError(err?.message || 'Inscription impossible.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderEventCard = (ev: PublicEventItem) => (
    <div
      key={ev.id}
      className="bg-white rounded-3xl border border-brand-grey overflow-hidden shadow-sm flex flex-col"
    >
      {ev.imageUrl && (
        <img
          src={ev.imageUrl}
          alt={ev.title}
          className="w-full h-44 object-cover bg-brand-grey"
          loading="lazy"
        />
      )}
      <div className="p-6 flex-1 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-brand-green uppercase">
            {ev.category}
          </span>
          <span className={ev.isFree ? 'text-brand-green' : 'text-brand-navy'}>
            {ev.isFree ? 'Gratuit' : `${ev.priceFcfa.toLocaleString('fr-FR')} FCFA`}
          </span>
        </div>
        <h3 className="text-lg font-black text-brand-navy leading-snug">{ev.title}</h3>
        <div className="space-y-1 text-xs text-brand-navy/70 font-semibold">
          <div className="inline-flex items-center gap-1.5">
            <CalendarDays size={13} className="text-brand-green" />
            {formatDateTime(ev.startsAt)}
          </div>
          <div className="flex flex-wrap gap-3">
            <span className="inline-flex items-center gap-1">
              <Clock size={13} /> {ev.durationMinutes} min
            </span>
            {ev.speaker && (
              <span className="inline-flex items-center gap-1">
                <UserCheck size={13} /> {ev.speaker}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Users size={13} /> {ev.registrationsCount} inscrit(s)
            </span>
          </div>
        </div>
        {ev.description && (
          <p className="text-xs text-brand-navy/75 leading-relaxed whitespace-pre-line">
            {ev.description}
          </p>
        )}

        <div className="mt-auto pt-4 border-t border-brand-grey space-y-2">
          {ev.isRegistered ? (
            <div className="space-y-2">
              <div
                className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                  ev.registrationStatus === 'confirmed'
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                <CheckCircle2 size={15} className="shrink-0" />
                {ev.registrationStatus === 'confirmed'
                  ? 'Votre place est confirmée'
                  : 'Inscription enregistrée — paiement en attente de validation'}
              </div>
              {ev.joinUrl && (
                <a
                  href={ev.joinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-10 rounded-xl bg-brand-navy hover:bg-brand-navy/90 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                >
                  Rejoindre la session
                  <ExternalLink size={13} />
                </a>
              )}
            </div>
          ) : ev.isPast ? (
            <div className="text-xs font-bold text-brand-navy/50 text-center py-2">
              Événement terminé
            </div>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="w-full rounded-xl text-xs font-extrabold"
              onClick={() => openRegistration(ev)}
            >
              {ev.isFree ? 'S’inscrire gratuitement' : 'Réserver ma place'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-brand-grey pb-20">
      <section className="relative overflow-hidden bg-brand-navy text-white pt-10 pb-12 px-4 sm:px-6 border-b border-white/10">
        <NavyPhotoBackdrop imageKey="hero_studio" />
        <div className="relative z-10 mx-auto max-w-6xl">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold mb-5 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            Retour
          </button>
          <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-[0.2em] mb-3">
            <CalendarDays size={14} />
            Sessions en direct
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight leading-tight">
            Événements &amp; Webinaires
          </h1>
          <p className="text-sm sm:text-base text-white/75 mt-3 max-w-2xl leading-relaxed">
            Inscrivez-vous aux ateliers, conférences et sessions pratiques organisés par SANDRINO. Le lien de participation est débloqué uniquement pour les inscrits confirmés.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 -mt-6 space-y-8">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-4 rounded-2xl">
            {error}
          </div>
        )}
        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold p-4 rounded-2xl">
            {notice}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-3xl border border-brand-grey p-12 text-center text-sm font-semibold text-brand-navy/60">
            Chargement des événements...
          </div>
        ) : (
          <>
            <section className="space-y-4">
              <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                Événements à venir ({upcoming.length})
              </h2>
              {upcoming.length === 0 ? (
                <div className="bg-white rounded-3xl border border-brand-grey p-10 text-center space-y-2">
                  <CalendarDays size={32} className="mx-auto text-brand-navy/30" />
                  <p className="text-sm font-bold text-brand-navy">
                    Aucun événement programmé pour le moment
                  </p>
                  <p className="text-xs text-brand-navy/60">
                    Les prochains webinaires et ateliers publiés par l&apos;équipe SANDRINO apparaîtront ici.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {upcoming.map(renderEventCard)}
                </div>
              )}
            </section>

            {past.length > 0 && (
              <section className="space-y-4">
                <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                  Événements passés ({past.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {past.map(renderEventCard)}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 bg-brand-navy/70 backdrop-blur-xs p-4 flex items-center justify-center"
          onClick={() => setSelectedEvent(null)}
        >
          <form
            onSubmit={handleRegister}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-brand-grey space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase text-brand-green">
                  Inscription événement
                </div>
                <h3 className="text-lg font-black text-brand-navy leading-snug mt-0.5">
                  {selectedEvent.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                aria-label="Fermer"
                className="p-2 rounded-xl bg-brand-grey text-brand-navy cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-brand-navy">Nom complet *</span>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-brand-navy">Adresse e-mail *</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-brand-navy">Téléphone / WhatsApp (optionnel)</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green"
              />
            </label>

            {!selectedEvent.isFree && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Tarif : <strong>{selectedEvent.priceFcfa.toLocaleString('fr-FR')} FCFA</strong>. Votre inscription sera en attente de validation après vérification du paiement par l&apos;équipe SANDRINO.
              </div>
            )}

            <div className="flex gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 rounded-xl text-xs font-extrabold"
                onClick={() => setSelectedEvent(null)}
              >
                Annuler
              </Button>
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={submitting}
                className="flex-1 rounded-xl text-xs font-extrabold"
              >
                {submitting ? 'Envoi...' : 'Confirmer mon inscription'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
