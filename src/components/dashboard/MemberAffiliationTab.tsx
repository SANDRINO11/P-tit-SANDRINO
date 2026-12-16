import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BadgePercent,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Edit3,
  FileText,
  Filter,
  Handshake,
  HelpCircle,
  History,
  LayoutDashboard,
  Link2,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { AffiliateChartsPanel } from '../affiliation/AffiliateChartsPanel';
import { MemberWithdrawalsPanel } from '../affiliation/MemberWithdrawalsPanel';
import {
  affiliationService,
  buildAffiliateShareUrl,
  maskMobileMoneyNumber,
} from '../../lib/affiliationService';
import {
  AffiliateActivityEventType,
  AffiliateAnnouncementRecord,
  AffiliateCommissionRecord,
  AffiliateCommissionStatus,
  AffiliateDossier,
  AffiliateGoalMetric,
  AffiliateLeaderboardSortBy,
  AffiliateLinkRecord,
  AffiliateLinkTargetType,
  AffiliateMemberProgramSettings,
  AffiliateOrderPaymentStatus,
  AffiliatePayoutMethod,
  AffiliatePersonalGoalProgress,
  AffiliateStatsGranularity,
  AffiliateStatsPeriodPreset,
  AffiliateStatus,
  MemberAffiliateLinksPayload,
  MemberAffiliatePart4Payload,
  MemberAffiliatePart7DashboardPayload,
} from '../../types/sandrino';

export type MemberAffiliationSectionId =
  | 'registration'
  | 'overview'
  | 'link'
  | 'catalog'
  | 'sales'
  | 'commissions'
  | 'withdrawals'
  | 'stats'
  | 'assets'
  | 'terms';

interface MemberAffiliationTabProps {
  userId: string;
  userEmail?: string;
  userName?: string;
  userPhone?: string;
}

interface AffiliationSectionDef {
  id: MemberAffiliationSectionId;
  label: string;
  title: string;
  subtitle: string;
  description: string;
  icon: React.ReactNode;
  highlights: string[];
}

const AFFILIATION_SECTIONS: AffiliationSectionDef[] = [
  {
    id: 'registration',
    label: 'Mon inscription affiliation',
    title: 'Mon inscription affiliation',
    subtitle: 'Dossier de candidature et statut officiel de votre compte affilié',
    description:
      'Suivez votre demande d’adhésion au programme SANDRINO AFFILIATION, vérifiez vos informations de versement et consultez la décision de l’administration.',
    icon: <ClipboardCheck size={17} />,
    highlights: [],
  },
  {
    id: 'overview',
    label: 'Tableau de bord affiliation',
    title: 'Tableau de bord affiliation',
    subtitle: "Vue synthétique de vos performances et commissions SANDRINO",
    description:
      "Suivez en temps réel vos clics valides, vos commandes attribuées et l'état exact de vos commissions validées.",
    icon: <LayoutDashboard size={17} />,
    highlights: [],
  },
  {
    id: 'link',
    label: "Mes liens d'affiliation",
    title: "Mes liens d'affiliation",
    subtitle: 'Identifiant personnel, code de recommandation et liens produits/services',
    description:
      'Utilisez votre lien personnel général ou créez des liens dédiés pour chaque produit, service ou abonnement SANDRINO éligible.',
    icon: <Link2 size={17} />,
    highlights: [
      'Code personnel unique attribué automatiquement dès l’activation',
      'Copie rapide et partage direct sur WhatsApp ou appareil mobile',
      'Attribution préparée sur fenêtre de 30 jours après clic valide',
    ],
  },
  {
    id: 'catalog',
    label: 'Catalogue des produits à promouvoir',
    title: 'Catalogue des produits à promouvoir',
    subtitle: 'Offres éligibles SANDRINO avec barème de commission exact',
    description:
      'Consultez les produits numériques, services et abonnements ouverts à l’affiliation ainsi que la commission exacte associée à chaque offre.',
    icon: <ShoppingBag size={17} />,
    highlights: [],
  },
  {
    id: 'sales',
    label: 'Mes ventes affiliées',
    title: 'Mes ventes affiliées',
    subtitle: 'Suivi des commandes attribuées à votre lien personnel',
    description:
      'Consultez chaque commande rattachée à vos liens ainsi que l’état réel de confirmation du paiement client.',
    icon: <ShoppingBag size={17} />,
    highlights: [],
  },
  {
    id: 'commissions',
    label: 'Mes commissions',
    title: 'Mes commissions',
    subtitle: 'Détail des commissions calculées et validées sur vos ventes',
    description:
      'Suivez vos commissions en attente de paiement, en validation administrative, validées ou annulées.',
    icon: <BadgePercent size={17} />,
    highlights: [],
  },
  {
    id: 'withdrawals',
    label: 'Mes retraits',
    title: 'Mes retraits',
    subtitle: 'Demandes de retrait et suivi de paiement Mobile Money',
    description:
      'Consultez votre solde réellement disponible, soumettez une demande de retrait sur T-Money ou Moov Money et téléchargez vos reçus officiels de paiement.',
    icon: <Wallet size={17} />,
    highlights: [],
  },
  {
    id: 'stats',
    label: 'Mes statistiques',
    title: 'Mes statistiques',
    subtitle: 'Analyse réelle de performance de vos recommandations',
    description:
      'Indicateurs réels calculés à partir de vos clics, ventes confirmées et offres les plus performantes.',
    icon: <BarChart3 size={17} />,
    highlights: [],
  },
  {
    id: 'assets',
    label: 'Supports publicitaires',
    title: 'Supports publicitaires',
    subtitle: 'Ressources officielles pour présenter SANDRINO',
    description:
      'Cet espace regroupera les visuels officiels, textes de présentation et messages prêts à partager pour promouvoir SANDRINO de manière professionnelle.',
    icon: <Megaphone size={17} />,
    highlights: [
      'Textes de recommandation conformes à la charte SANDRINO',
      'Visuels adaptés aux statuts WhatsApp et publications sociales',
      'Bonnes pratiques pour convertir votre audience honnêtement',
    ],
  },
  {
    id: 'terms',
    label: 'Conditions du programme',
    title: 'Conditions du programme',
    subtitle: 'Règles de fonctionnement, d’attribution et de validation',
    description:
      'Consultez les principes fondamentaux qui encadrent le programme SANDRINO AFFILIATION afin d’assurer un partenariat équitable et durable.',
    icon: <FileText size={17} />,
    highlights: [
      'Commission accordée uniquement sur une vente réelle payée et validée',
      'Interdiction de l’auto-recommandation, des faux comptes et du spam',
      'Confidentialité stricte : accès limité à vos propres données affilié',
    ],
  },
];

function getStatusMeta(status: AffiliateStatus) {
  switch (status) {
    case 'pending':
      return {
        label: 'Demande en attente',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        cardClass: 'bg-amber-50/70 border-amber-200',
        icon: <Clock size={18} className="text-amber-600 shrink-0" />,
      };
    case 'active':
      return {
        label: 'Affilié actif',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        cardClass: 'bg-emerald-50/70 border-emerald-200',
        icon: <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />,
      };
    case 'rejected':
      return {
        label: 'Demande refusée',
        badgeClass: 'bg-red-50 text-red-800 border-red-200',
        cardClass: 'bg-red-50/70 border-red-200',
        icon: <XCircle size={18} className="text-red-600 shrink-0" />,
      };
    case 'suspended':
      return {
        label: 'Affilié suspendu',
        badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
        cardClass: 'bg-slate-100/80 border-slate-300',
        icon: <ShieldAlert size={18} className="text-slate-700 shrink-0" />,
      };
    default:
      return {
        label: 'Non inscrit',
        badgeClass: 'bg-slate-100 text-brand-navy/75 border-slate-200',
        cardClass: 'bg-slate-50 border-slate-200',
        icon: <UserCheck size={18} className="text-brand-navy/60 shrink-0" />,
      };
  }
}

export const MemberAffiliationTab: React.FC<MemberAffiliationTabProps> = ({
  userId,
  userEmail,
  userName,
  userPhone,
}) => {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] =
    useState<MemberAffiliationSectionId>('registration');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<AffiliateStatus>('not_registered');
  const [dossier, setDossier] = useState<AffiliateDossier | null>(null);
  const [programSettings, setProgramSettings] = useState<AffiliateMemberProgramSettings | null>(
    null
  );
  const [announcements, setAnnouncements] = useState<AffiliateAnnouncementRecord[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Part 3 : Liens d'affiliation
  const [linksPayload, setLinksPayload] = useState<MemberAffiliateLinksPayload | null>(null);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [generatingKey, setGeneratingKey] = useState<string | null>(null);
  const [copiedLinkKey, setCopiedLinkKey] = useState<string | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<
    'all' | 'product' | 'service' | 'subscription'
  >('all');

  // Part 4/5 : Ventes, commissions & statistiques
  const [part4Data, setPart4Data] = useState<MemberAffiliatePart4Payload | null>(null);
  const [loadingPart4, setLoadingPart4] = useState(false);
  const [salesFilter, setSalesFilter] = useState<
    'all' | 'pending_payment' | 'verifying' | 'paid' | 'cancelled'
  >('all');
  const [commFilter, setCommFilter] = useState<'all' | AffiliateCommissionStatus>('all');
  const [commPeriod, setCommPeriod] = useState<'all' | 'today' | '7d' | '30d' | 'custom'>('all');
  const [commDateFrom, setCommDateFrom] = useState('');
  const [commDateTo, setCommDateTo] = useState('');

  // Part 7 : Tableau de bord analytique, graphiques, historique, objectifs & classement
  const [part7Data, setPart7Data] = useState<MemberAffiliatePart7DashboardPayload | null>(null);
  const [loadingPart7, setLoadingPart7] = useState(false);
  const [part7Period, setPart7Period] = useState<AffiliateStatsPeriodPreset>('30d');
  const [part7Granularity, setPart7Granularity] = useState<AffiliateStatsGranularity>('day');
  const [part7CustomStart, setPart7CustomStart] = useState('');
  const [part7CustomEnd, setPart7CustomEnd] = useState('');
  const [part7LeaderboardSort, setPart7LeaderboardSort] =
    useState<AffiliateLeaderboardSortBy>('confirmed_sales_amount');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'all' | AffiliateActivityEventType>(
    'all'
  );
  const [historySearch, setHistorySearch] = useState('');
  const [goalEditingId, setGoalEditingId] = useState<string | null>(null);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalMetric, setGoalMetric] = useState<AffiliateGoalMetric>('confirmed_sales');
  const [goalTargetValue, setGoalTargetValue] = useState('');
  const [goalPeriodLabel, setGoalPeriodLabel] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);
  const [publicAliasInput, setPublicAliasInput] = useState('');
  const [savingAlias, setSavingAlias] = useState(false);

  // Champs du formulaire d'inscription affilié (jamais de PIN / OTP / mot de passe)
  const [fullName, setFullName] = useState(userName || '');
  const [phone, setPhone] = useState(userPhone || '');
  const [country, setCountry] = useState('Togo');
  const [city, setCity] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<AffiliatePayoutMethod>('T-Money');
  const [mobileMoneyNumber, setMobileMoneyNumber] = useState(userPhone || '');
  const [acceptTerms, setAcceptTerms] = useState(false);

  const loadLinks = async () => {
    if (!userId) return;
    setLoadingLinks(true);
    try {
      const payload = await affiliationService.getMyLinks(userId);
      setLinksPayload(payload);
    } catch (err: any) {
      if (err?.message) setErrorMsg(err.message);
    } finally {
      setLoadingLinks(false);
    }
  };

  const loadPart4 = async () => {
    if (!userId) return;
    setLoadingPart4(true);
    try {
      const p4 = await affiliationService.getMyPart4Data(userId);
      setPart4Data(p4);
    } catch (err: any) {
      if (err?.message) setErrorMsg(err.message);
    } finally {
      setLoadingPart4(false);
    }
  };

  const loadPart7 = async (overrides?: {
    period?: AffiliateStatsPeriodPreset;
    granularity?: AffiliateStatsGranularity;
    startDate?: string;
    endDate?: string;
    sortBy?: AffiliateLeaderboardSortBy;
  }) => {
    if (!userId) return;
    const p = overrides?.period ?? part7Period;
    const g = overrides?.granularity ?? part7Granularity;
    const sDate = overrides?.startDate ?? part7CustomStart;
    const eDate = overrides?.endDate ?? part7CustomEnd;
    const sort = overrides?.sortBy ?? part7LeaderboardSort;
    if (p === 'custom' && (!sDate || !eDate)) return;

    setLoadingPart7(true);
    try {
      const dash = await affiliationService.getMemberPart7Dashboard({
        userId,
        period: p,
        granularity: g,
        startDate: p === 'custom' ? sDate : undefined,
        endDate: p === 'custom' ? eDate : undefined,
        sortBy: sort,
      });
      setPart7Data(dash);
      setPublicAliasInput(dash.publicDisplayName || '');
    } catch (err: any) {
      if (err?.message) {
        setErrorMsg(err.message);
      }
    } finally {
      setLoadingPart7(false);
    }
  };

  const loadDossier = async () => {
    if (!userId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await affiliationService.getMyDossier(userId);
      setStatus(res.status);
      setDossier(res.dossier);
      setProgramSettings(res.programSettings || null);
      setAnnouncements(Array.isArray(res.announcements) ? res.announcements : []);
      if (res.dossier) {
        setFullName(res.dossier.fullName);
        setPhone(res.dossier.phone);
        setCountry(res.dossier.country);
        setCity(res.dossier.city);
        setPayoutMethod(res.dossier.payoutMethod);
        setMobileMoneyNumber(res.dossier.mobileMoneyNumber);
        setPublicAliasInput(res.dossier.publicDisplayName || '');
      } else {
        setFullName((prev) => prev || userName || '');
        setPhone((prev) => prev || userPhone || '');
        setMobileMoneyNumber((prev) => prev || userPhone || '');
      }
      if (res.status === 'active') {
        await Promise.all([loadLinks(), loadPart4(), loadPart7()]);
      } else {
        setLinksPayload(null);
        setPart7Data(null);
        if (res.status !== 'not_registered') {
          await loadPart4();
        } else {
          setPart4Data(null);
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de récupérer votre statut affilié.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDossier();
  }, [userId]);

  useEffect(() => {
    if (!dossier) {
      if (userName && !fullName) setFullName(userName);
      if (userPhone && !phone) setPhone(userPhone);
      if (userPhone && !mobileMoneyNumber) setMobileMoneyNumber(userPhone);
    }
  }, [userName, userPhone, dossier]);

  const programPaused = programSettings?.programEnabled === false;
  const registrationsClosed = programSettings?.registrationsOpen === false;
  const canApply =
    !programPaused &&
    !(registrationsClosed && status === 'not_registered') &&
    (status === 'not_registered' || (status === 'rejected' && Boolean(dossier?.allowResubmission)));

  const handleCopyShareUrl = async (url: string, key: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const el = document.createElement('textarea');
        el.value = url;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedLinkKey(key);
      setTimeout(() => {
        setCopiedLinkKey((prev) => (prev === key ? null : prev));
      }, 2400);
    } catch {
      setErrorMsg('Copie automatique impossible sur ce navigateur.');
    }
  };

  const handleShareNative = async (title: string, url: string, key: string) => {
    const shareText = `Découvre ${title} sur SANDRINO via mon lien de recommandation :`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `SANDRINO — ${title}`,
          text: shareText,
          url,
        });
        return;
      } catch {
        // user cancelled or unsupported -> fall back to copy
      }
    }
    await handleCopyShareUrl(url, key);
  };

  const buildWhatsAppShareUrl = (title: string, url: string) => {
    const text = `Découvre ${title} sur SANDRINO grâce à mon lien de recommandation : ${url}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const handleGenerateItemLink = async (
    targetType: AffiliateLinkTargetType,
    targetId: string
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const key = `${targetType}:${targetId}`;
    setGeneratingKey(key);
    try {
      await affiliationService.generateLink(userId, targetType, targetId);
      await loadLinks();
      setSuccessMsg('Lien personnel généré avec succès.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de générer ce lien.');
    } finally {
      setGeneratingKey(null);
    }
  };

  const handleOpenApplicationForm = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowForm(true);
    setActiveSection('registration');
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!userEmail) {
      setErrorMsg('Adresse e-mail du compte requise.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await affiliationService.submitApplication({
        userId,
        fullName: fullName.trim(),
        email: userEmail.trim(),
        phone: phone.trim(),
        country: country.trim(),
        city: city.trim(),
        payoutMethod,
        mobileMoneyNumber: mobileMoneyNumber.trim(),
        acceptTerms,
      });
      setStatus(result.status);
      setDossier(result.dossier);
      setShowForm(false);
      setAcceptTerms(false);
      setSuccessMsg(
        'Ta demande d’affiliation a bien été reçue. Elle sera examinée par notre équipe.'
      );
      setActiveSection('registration');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de soumettre votre demande.');
    } finally {
      setSubmitting(false);
    }
  };

  const currentSection =
    AFFILIATION_SECTIONS.find((s) => s.id === activeSection) || AFFILIATION_SECTIONS[0];
  const statusMeta = getStatusMeta(status);

  return (
    <div className="space-y-6">
      {/* EN-TÊTE MON AFFILIATION */}
      <div className="bg-brand-navy text-white p-6 sm:p-8 rounded-3xl border border-brand-navy shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-green">
                <Handshake size={14} />
                SANDRINO AFFILIATION · Espace Membre
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight">
              Mon affiliation
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Espace personnel rattaché au compte{' '}
              <strong className="text-white">{userName || userEmail || 'Membre SANDRINO'}</strong>
              {userEmail ? ` (${userEmail})` : ''}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canApply && !showForm && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleOpenApplicationForm}
                className="rounded-xl text-xs font-bold whitespace-nowrap"
              >
                <Handshake size={14} className="mr-1.5" />
                {status === 'rejected'
                  ? 'Soumettre une nouvelle demande'
                  : 'Rejoindre SANDRINO AFFILIATION'}
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadDossier}
              disabled={loading}
              className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs font-bold whitespace-nowrap"
            >
              <RefreshCw size={13} className={`mr-1.5 ${loading ? 'animate-spin' : ''}`} />
              Actualiser
            </Button>

            <Link to="/affiliation" className="shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs font-bold whitespace-nowrap"
              >
                Présentation
                <ArrowRight size={14} className="ml-1.5" />
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* STATUT PROGRAMME EN PAUSE / INSCRIPTIONS FERMÉES / ANNONCES */}
      {programPaused && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5">
          <ShieldAlert size={17} className="shrink-0 mt-0.5 text-red-600" />
          <div>
            <strong className="block">Programme SANDRINO AFFILIATION momentanément en pause</strong>
            <span>
              L&apos;administration a temporairement suspendu les nouvelles opérations du programme d&apos;affiliation. Vos données et historiques acquis restent conservés.
            </span>
          </div>
        </div>
      )}

      {!programPaused && registrationsClosed && status === 'not_registered' && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
          <Clock size={17} className="shrink-0 mt-0.5 text-amber-700" />
          <div>
            <strong className="block">Inscriptions temporairement fermées</strong>
            <span>
              Les nouvelles demandes d&apos;adhésion à SANDRINO AFFILIATION sont actuellement fermées par l&apos;administration. Revenez ultérieurement.
            </span>
          </div>
        </div>
      )}

      {announcements.length > 0 && (
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-brand-grey shadow-sm space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-brand-navy/70 flex items-center gap-1.5">
              <Megaphone size={14} className="text-brand-green" />
              Annonces officielles du programme ({announcements.length})
            </span>
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {announcements.slice(0, 5).map((ann) => (
              <div
                key={ann.id}
                className={`p-3 rounded-xl border text-xs space-y-1 ${
                  ann.priority === 'important'
                    ? 'bg-amber-50/80 border-amber-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-brand-navy">{ann.title}</strong>
                  <span className="text-[10px] text-brand-navy/55">
                    {new Date(ann.createdAt).toLocaleDateString('fr-FR')}
                  </span>
                </div>
                <p className="text-[11px] text-brand-navy/80 leading-relaxed">{ann.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MESSAGES FEEDBACK */}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2.5">
          <AlertCircle size={17} className="shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2.5">
          <CheckCircle2 size={17} className="shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* FORMULAIRE D'INSCRIPTION AU PROGRAMME */}
      {showForm && canApply && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-green/40 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-brand-grey">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-green">
                Candidature au programme
              </span>
              <h3 className="text-lg sm:text-xl font-black text-brand-navy mt-0.5">
                Rejoindre SANDRINO AFFILIATION
              </h3>
              <p className="text-xs text-brand-navy/65 mt-0.5">
                Vérifiez vos coordonnées et indiquez votre compte Mobile Money destiné à recevoir vos futures commissions.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowForm(false)}
              className="rounded-xl text-xs self-start"
            >
              Annuler
            </Button>
          </div>

          {programSettings?.acceptanceCriteriaText && (
            <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 text-xs text-blue-950 space-y-1">
              <strong className="block">Critères d&apos;acceptation du programme</strong>
              <p className="text-[11px] text-blue-900/80 whitespace-pre-line">
                {programSettings.acceptanceCriteriaText}
              </p>
            </div>
          )}

          <form onSubmit={handleSubmitApplication} className="space-y-5 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-brand-navy mb-1.5">
                  Nom et prénom <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Votre nom complet"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-brand-green"
                />
              </div>

              <div>
                <label className="block font-bold text-brand-navy mb-1.5">
                  Adresse e-mail du compte
                </label>
                <input
                  type="email"
                  readOnly
                  value={userEmail || ''}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-brand-navy/70 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block font-bold text-brand-navy mb-1.5">
                  Numéro de téléphone <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Ex. +228 90 00 00 00"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-brand-green"
                />
              </div>

              <div>
                <label className="block font-bold text-brand-navy mb-1.5">
                  Pays de résidence <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Ex. Togo"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-brand-green"
                />
              </div>

              <div>
                <label className="block font-bold text-brand-navy mb-1.5">
                  Ville <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ex. Lomé"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-brand-green"
                />
              </div>

              <div>
                <label className="block font-bold text-brand-navy mb-1.5">
                  Numéro Mobile Money pour les retraits <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={mobileMoneyNumber}
                  onChange={(e) => setMobileMoneyNumber(e.target.value)}
                  placeholder="Ex. +228 90 00 00 00"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-brand-green"
                />
              </div>
            </div>

            {/* MOYEN DE RÉCEPTION DES COMMISSIONS */}
            <div className="space-y-2">
              <label className="block font-bold text-brand-navy">
                Moyen de réception des commissions <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(['T-Money', 'Moov Money'] as AffiliatePayoutMethod[]).map((method) => {
                  const selected = payoutMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPayoutMethod(method)}
                      className={`p-4 rounded-2xl border text-left transition-all flex items-center justify-between ${
                        selected
                          ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
                          : 'bg-brand-grey/50 text-brand-navy border-slate-200 hover:bg-brand-grey'
                      }`}
                    >
                      <div>
                        <span className="font-black text-sm block">{method}</span>
                        <span
                          className={`text-[11px] ${
                            selected ? 'text-slate-300' : 'text-brand-navy/60'
                          }`}
                        >
                          {method === 'T-Money'
                            ? 'Réseau Mixx by Yas Togo'
                            : 'Réseau Flooz Moov Africa'}
                        </span>
                      </div>
                      <Smartphone
                        size={18}
                        className={selected ? 'text-brand-green' : 'text-brand-navy/40'}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* RAPPEL SÉCURITÉ STRICT */}
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2.5">
              <ShieldCheck size={16} className="text-amber-700 shrink-0 mt-0.5" />
              <span>
                <strong>Sécurité Mobile Money :</strong> ne communiquez jamais votre mot de passe, votre code PIN ou un code OTP Mobile Money. Seul votre numéro de réception est requis.
              </span>
            </div>

            {/* ACCEPTATION DES CONDITIONS */}
            <label className="flex items-start gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-green focus:ring-brand-green"
              />
              <span className="text-xs text-brand-navy/85 leading-relaxed">
                J&apos;accepte les{' '}
                <strong className="text-brand-navy">conditions du programme SANDRINO AFFILIATION</strong>{' '}
                (aucune commission sur auto-achat, validation administrative obligatoire après paiement réel, interdiction du spam et des faux comptes).
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowForm(false)}
                className="rounded-xl text-xs"
              >
                Fermer
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={submitting || !acceptTerms}
                className="rounded-xl text-xs font-bold"
              >
                {submitting ? (
                  <>
                    <Loader2 size={14} className="mr-1.5 animate-spin" />
                    Envoi de la demande...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={14} className="mr-1.5" />
                    Soumettre ma demande d&apos;affiliation
                  </>
                )}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* NAVIGATION DES RUBRIQUES (MON INSCRIPTION + 9 RUBRIQUES PARTIE 1) */}
      <div className="bg-white p-4 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-6">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block mb-3">
            Rubriques de votre espace affiliation
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {AFFILIATION_SECTIONS.map((sec) => {
              const isActive = sec.id === activeSection;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-left text-xs font-bold transition-all border ${
                    isActive
                      ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
                      : 'bg-brand-grey/60 text-brand-navy/80 border-brand-grey hover:bg-brand-grey hover:text-brand-navy'
                  }`}
                >
                  <span
                    className={
                      isActive ? 'text-brand-green shrink-0' : 'text-brand-navy/45 shrink-0'
                    }
                  >
                    {sec.icon}
                  </span>
                  <span className="truncate">{sec.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* CONTENU DE « MON INSCRIPTION AFFILIATION » */}
        {activeSection === 'registration' ? (
          <div className="p-5 sm:p-8 rounded-3xl bg-brand-grey/40 border border-brand-grey space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-2xl bg-brand-navy text-brand-green flex items-center justify-center shrink-0">
                  <ClipboardCheck size={18} />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-brand-navy tracking-tight">
                    Mon inscription affiliation
                  </h3>
                  <p className="text-xs text-brand-navy/65 mt-0.5">
                    Suivi officiel de votre dossier d&apos;adhésion à SANDRINO AFFILIATION
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold self-start sm:self-center shrink-0 ${statusMeta.badgeClass}`}
              >
                {statusMeta.icon}
                {statusMeta.label}
              </span>
            </div>

            {loading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-brand-navy/60">
                <Loader2 size={16} className="animate-spin text-brand-green" />
                Chargement de votre dossier d&apos;affiliation...
              </div>
            ) : (
              <>
                {/* MESSAGE ADAPTÉ AU STATUT */}
                <div className={`p-5 rounded-2xl border space-y-3 ${statusMeta.cardClass}`}>
                  <div className="flex items-start gap-3">
                    {statusMeta.icon}
                    <div className="space-y-1.5 text-xs sm:text-sm">
                      {status === 'not_registered' && (
                        <>
                          <strong className="text-brand-navy block">
                            Vous n&apos;êtes pas encore inscrit au programme d&apos;affiliation.
                          </strong>
                          <p className="text-brand-navy/75">
                            Rejoignez SANDRINO AFFILIATION avec votre compte actuel en complétant le formulaire de candidature. Votre dossier sera examiné par notre équipe avant activation.
                          </p>
                        </>
                      )}

                      {status === 'pending' && (
                        <>
                          <strong className="text-amber-900 block">
                            Ta demande d&apos;affiliation a bien été reçue. Elle sera examinée par notre équipe.
                          </strong>
                          <p className="text-amber-900/80 text-xs">
                            Prochaine étape : un administrateur SANDRINO vérifie votre dossier. Tant que votre compte n&apos;est pas activé, la génération de liens d&apos;affiliation reste verrouillée.
                          </p>
                        </>
                      )}

                      {status === 'active' && (
                        <>
                          <strong className="text-emerald-900 block">
                            Félicitations ! Ton compte affilié SANDRINO est maintenant actif.
                          </strong>
                          <p className="text-emerald-900/80 text-xs">
                            {dossier?.affiliateCodeId && dossier?.referralCode
                              ? `Identifiant affilié : ${dossier.affiliateCodeId} · Code personnel : ${dossier.referralCode}. Accédez à « Mes liens d'affiliation » pour copier et partager vos liens.`
                              : "Accédez à la rubrique « Mes liens d'affiliation » pour obtenir votre lien personnel et générer vos liens produits et services."}
                          </p>
                          <div className="pt-1">
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => setActiveSection('link')}
                              className="rounded-xl text-xs font-bold"
                            >
                              <Link2 size={14} className="mr-1.5" />
                              Ouvrir Mes liens d&apos;affiliation
                            </Button>
                          </div>
                        </>
                      )}

                      {status === 'rejected' && (
                        <>
                          <strong className="text-red-900 block">
                            Votre demande d&apos;affiliation a été refusée par l&apos;administration.
                          </strong>
                          {dossier?.rejectionReason && (
                            <p className="text-red-900/85 text-xs bg-white/70 p-3 rounded-xl border border-red-200">
                              <strong>Motif de l&apos;administration :</strong>{' '}
                              {dossier.rejectionReason}
                            </p>
                          )}
                          <p className="text-red-900/80 text-xs">
                            {dossier?.allowResubmission
                              ? 'L’administration vous autorise à corriger vos informations et soumettre une nouvelle demande.'
                              : 'Si vous souhaitez des précisions, contactez l’assistance SANDRINO depuis votre espace membre.'}
                          </p>
                        </>
                      )}

                      {status === 'suspended' && (
                        <>
                          <strong className="text-slate-900 block">
                            Votre compte affilié SANDRINO est actuellement suspendu.
                          </strong>
                          {dossier?.suspensionReason && (
                            <p className="text-slate-800 text-xs bg-white/80 p-3 rounded-xl border border-slate-300">
                              <strong>Observation administrative :</strong>{' '}
                              {dossier.suspensionReason}
                            </p>
                          )}
                          <p className="text-slate-700 text-xs">
                            Vos activités d&apos;affiliation sont temporairement suspendues. Veuillez contacter l&apos;assistance SANDRINO pour examiner la situation avec notre équipe.
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  {/* ACTIONS CONTEXTUELLES */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {canApply && !showForm && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={handleOpenApplicationForm}
                        className="rounded-xl text-xs font-bold"
                      >
                        <Handshake size={14} className="mr-1.5" />
                        {status === 'rejected'
                          ? 'Corriger et soumettre une nouvelle demande'
                          : 'Rejoindre SANDRINO AFFILIATION'}
                      </Button>
                    )}

                    {(status === 'suspended' || status === 'rejected') && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => navigate('/dashboard?tab=support')}
                        className="rounded-xl text-xs font-bold bg-white"
                      >
                        <HelpCircle size={14} className="mr-1.5" />
                        Contacter l&apos;assistance
                      </Button>
                    )}
                  </div>
                </div>

                {/* RÉCAPITULATIF DU DOSSIER */}
                {dossier && (
                  <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50">
                          Dossier #{dossier.id}
                        </span>
                        <h4 className="text-sm font-black text-brand-navy">
                          Informations transmises
                        </h4>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-brand-navy/65">
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={12} className="text-brand-green" />
                          Soumis le{' '}
                          {new Date(dossier.appliedAt).toLocaleDateString('fr-FR', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                        {dossier.activatedAt && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 size={12} />
                            Activé le{' '}
                            {new Date(dossier.activatedAt).toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                        <span className="text-[11px] text-brand-navy/55 font-semibold block">
                          Membre
                        </span>
                        <span className="font-bold text-brand-navy block">
                          {dossier.fullName}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                        <span className="text-[11px] text-brand-navy/55 font-semibold flex items-center gap-1">
                          <Mail size={11} /> E-mail
                        </span>
                        <span className="font-bold text-brand-navy block truncate">
                          {dossier.email}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                        <span className="text-[11px] text-brand-navy/55 font-semibold flex items-center gap-1">
                          <Phone size={11} /> Téléphone
                        </span>
                        <span className="font-bold text-brand-navy block">
                          {dossier.phone}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                        <span className="text-[11px] text-brand-navy/55 font-semibold flex items-center gap-1">
                          <MapPin size={11} /> Localisation
                        </span>
                        <span className="font-bold text-brand-navy block">
                          {dossier.city}, {dossier.country}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                        <span className="text-[11px] text-brand-navy/55 font-semibold flex items-center gap-1">
                          <Wallet size={11} /> Réception commissions
                        </span>
                        <span className="font-bold text-brand-navy block">
                          {dossier.payoutMethod}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                        <span className="text-[11px] text-brand-navy/55 font-semibold flex items-center gap-1">
                          <Smartphone size={11} /> Compte Mobile Money
                        </span>
                        <span className="font-bold text-brand-navy block">
                          {maskMobileMoneyNumber(dossier.mobileMoneyNumber)}
                        </span>
                      </div>
                    </div>

                    {dossier.adminNote && (
                      <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                        <strong>Note de l&apos;administration :</strong> {dossier.adminNote}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        ) : activeSection === 'link' ? (
          /* PARTIE 3 : MES LIENS D'AFFILIATION */
          <div className="p-5 sm:p-8 rounded-3xl bg-brand-grey/40 border border-brand-grey space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-2xl bg-brand-navy text-brand-green flex items-center justify-center shrink-0">
                  <Link2 size={18} />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-brand-navy tracking-tight">
                    Mes liens d&apos;affiliation
                  </h3>
                  <p className="text-xs text-brand-navy/65 mt-0.5">
                    Identifiant unique, lien général et liens dédiés aux offres SANDRINO
                  </p>
                </div>
              </div>

              {status === 'active' ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 self-start sm:self-center shrink-0">
                  <CheckCircle2 size={14} />
                  Affilié actif · Suivi {linksPayload?.attributionWindowDays || 30} jours
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-brand-navy/75 self-start sm:self-center shrink-0">
                  <Lock size={13} className="text-amber-600" />
                  Accès verrouillé
                </span>
              )}
            </div>

            {status !== 'active' ? (
              <div className="p-6 rounded-2xl bg-white border border-amber-200 space-y-4">
                <div className="flex items-start gap-3">
                  <Lock size={19} className="text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1.5 text-xs sm:text-sm text-brand-navy/85">
                    <strong className="block text-brand-navy">
                      {status === 'not_registered'
                        ? 'Rejoignez d’abord le programme SANDRINO AFFILIATION'
                        : status === 'pending'
                          ? 'Activation administrative requise avant de générer des liens'
                          : status === 'suspended'
                            ? 'Vos liens d’affiliation sont temporairement suspendus'
                            : 'Compte affilié non actif'}
                    </strong>
                    <p className="text-xs text-brand-navy/70 leading-relaxed">
                      {status === 'not_registered'
                        ? 'Complétez votre demande d’inscription puis attendez sa validation par l’administration pour recevoir automatiquement votre code et vos liens personnels.'
                        : status === 'pending'
                          ? 'Votre candidature est en cours de vérification. Dès qu’un administrateur l’activera, votre identifiant personnel et vos liens de recommandation apparaîtront ici.'
                          : status === 'suspended'
                            ? 'Votre compte affilié étant suspendu, vos liens ne peuvent plus être générés ni utilisés pour de nouvelles promotions. Contactez l’assistance pour plus d’informations.'
                            : 'Seuls les comptes ayant le statut « Affilié actif » peuvent générer et partager des liens d’affiliation.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {canApply && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={handleOpenApplicationForm}
                      className="rounded-xl text-xs font-bold"
                    >
                      <Handshake size={14} className="mr-1.5" />
                      Rejoindre SANDRINO AFFILIATION
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveSection('registration')}
                    className="rounded-xl text-xs font-bold bg-white"
                  >
                    Voir mon dossier d&apos;inscription
                  </Button>
                </div>
              </div>
            ) : loadingLinks && !linksPayload ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-brand-navy/60">
                <Loader2 size={16} className="animate-spin text-brand-green" />
                Chargement de vos codes et liens personnels...
              </div>
            ) : (
              <div className="space-y-6">
                {/* IDENTIFIANT ET CODE PERSONNEL NON MODIFIABLES */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                      Identifiant affilié unique
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xl font-black text-brand-navy tracking-wide">
                        {linksPayload?.affiliateCodeId || dossier?.affiliateCodeId || 'SANDRINO'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-[10px] font-bold text-brand-navy/70">
                        Attribué automatiquement
                      </span>
                    </div>
                  </div>

                  <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                      Code de recommandation personnel
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xl font-black text-brand-green tracking-wide">
                        {linksPayload?.referralCode || dossier?.referralCode || ''}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-800">
                        Unique &amp; protégé
                      </span>
                    </div>
                  </div>
                </div>

                {/* LIEN GÉNÉRAL SANDRINO */}
                {(() => {
                  const refCode =
                    linksPayload?.referralCode || dossier?.referralCode || '';
                  const generalLink = linksPayload?.generalLink;
                  const generalUrl = buildAffiliateShareUrl('/', refCode);
                  const isDisabled = generalLink ? !generalLink.isActive : false;
                  const isCopied = copiedLinkKey === 'general';

                  return (
                    <div className="p-5 sm:p-6 rounded-2xl bg-brand-navy text-white space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-brand-green block">
                            Lien personnel général SANDRINO
                          </span>
                          <h4 className="text-base font-black mt-0.5">
                            Recommander l&apos;ensemble de la plateforme SANDRINO
                          </h4>
                        </div>
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="px-2.5 py-1 rounded-lg bg-white/10 text-slate-200 font-bold">
                            {generalLink?.clicksCount || 0} clic(s) enregistrés
                          </span>
                          {isDisabled && (
                            <span className="px-2.5 py-1 rounded-lg bg-red-500/20 text-red-200 font-bold">
                              Désactivé
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-white/10 border border-white/15 font-mono text-xs text-slate-100 break-all">
                        {generalUrl}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={isDisabled}
                          onClick={() => handleCopyShareUrl(generalUrl, 'general')}
                          className="rounded-xl text-xs font-bold"
                        >
                          {isCopied ? (
                            <>
                              <Check size={14} className="mr-1.5" />
                              Lien copié !
                            </>
                          ) : (
                            <>
                              <Copy size={14} className="mr-1.5" />
                              Copier le lien
                            </>
                          )}
                        </Button>

                        {!isDisabled && (
                          <a
                            href={buildWhatsAppShareUrl('SANDRINO', generalUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#25D366] text-white text-xs font-bold hover:opacity-95 transition-opacity"
                          >
                            <MessageCircle size={14} />
                            Partager sur WhatsApp
                          </a>
                        )}

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isDisabled}
                          onClick={() =>
                            handleShareNative('la plateforme SANDRINO', generalUrl, 'general')
                          }
                          className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs font-bold"
                        >
                          <Share2 size={14} className="mr-1.5" />
                          Partager
                        </Button>
                      </div>
                    </div>
                  );
                })()}

                {/* MES LIENS GÉNÉRÉS PAR PRODUIT / SERVICE / ABONNEMENT */}
                <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <h4 className="text-sm sm:text-base font-black text-brand-navy">
                        Mes liens créés ({linksPayload?.productLinks.length || 0})
                      </h4>
                      <p className="text-xs text-brand-navy/60">
                        Chaque lien indique le produit associé, sa date de création et sa disponibilité.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={loadLinks}
                      disabled={loadingLinks}
                      className="rounded-xl text-xs self-start sm:self-center"
                    >
                      <RefreshCw
                        size={13}
                        className={`mr-1.5 ${loadingLinks ? 'animate-spin' : ''}`}
                      />
                      Actualiser
                    </Button>
                  </div>

                  {!linksPayload || linksPayload.productLinks.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-brand-navy/65">
                      Aucun lien produit ou service créé pour le moment. Choisissez une offre ci-dessous pour générer votre premier lien dédié.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {linksPayload.productLinks.map((link: AffiliateLinkRecord) => {
                        const shareUrl = buildAffiliateShareUrl(
                          link.targetPath,
                          link.referralCode
                        );
                        const copyKey = `link:${link.id}`;
                        const isCopied = copiedLinkKey === copyKey;
                        const canUse =
                          link.isActive && link.productAvailable === 'available';

                        return (
                          <div
                            key={link.id}
                            className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <strong className="text-sm text-brand-navy">
                                    {link.targetName}
                                  </strong>
                                  <span
                                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                                      link.productAvailable === 'available'
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        : 'bg-slate-200 text-slate-700 border-slate-300'
                                    }`}
                                  >
                                    {link.productAvailable === 'available'
                                      ? 'Disponible'
                                      : 'Indisponible'}
                                  </span>
                                  {!link.isActive && (
                                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                                      Désactivé par l&apos;admin
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-3 text-[11px] text-brand-navy/60">
                                  <span>{link.targetCategory || link.targetType}</span>
                                  <span>·</span>
                                  <span>
                                    Créé le{' '}
                                    {new Date(link.createdAt).toLocaleDateString('fr-FR', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                    })}
                                  </span>
                                  <span>·</span>
                                  <span>
                                    <strong>{link.validClicksCount}</strong> clic(s) valides (
                                    {link.clicksCount} total)
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="p-2.5 rounded-xl bg-white border border-slate-200 font-mono text-[11px] text-brand-navy/85 break-all">
                              {shareUrl}
                            </div>

                            {!link.isActive && link.disabledReason && (
                              <p className="text-[11px] text-red-700 font-medium">
                                Motif de désactivation : {link.disabledReason}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={!canUse}
                                onClick={() => handleCopyShareUrl(shareUrl, copyKey)}
                                className="rounded-xl text-xs font-bold"
                              >
                                {isCopied ? (
                                  <>
                                    <Check size={13} className="mr-1.5" />
                                    Lien copié !
                                  </>
                                ) : (
                                  <>
                                    <Copy size={13} className="mr-1.5" />
                                    Copier le lien
                                  </>
                                )}
                              </Button>

                              {canUse && (
                                <a
                                  href={buildWhatsAppShareUrl(link.targetName, shareUrl)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#25D366] text-white text-xs font-bold hover:opacity-95 transition-opacity"
                                >
                                  <MessageCircle size={13} />
                                  Partager sur WhatsApp
                                </a>
                              )}

                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!canUse}
                                onClick={() =>
                                  handleShareNative(link.targetName, shareUrl, copyKey)
                                }
                                className="rounded-xl text-xs font-bold bg-white"
                              >
                                <Share2 size={13} className="mr-1.5" />
                                Partager
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* CATALOGUE ÉLIGIBLE POUR GÉNÉRER UN NOUVEAU LIEN */}
                <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <h4 className="text-sm sm:text-base font-black text-brand-navy">
                        Générer un lien pour un produit, service ou abonnement
                      </h4>
                      <p className="text-xs text-brand-navy/60">
                        Sélectionnez une offre du catalogue réel SANDRINO pour créer votre lien dédié.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'Tout' },
                          { id: 'product', label: 'Produits & Ebooks' },
                          { id: 'service', label: 'Services' },
                          { id: 'subscription', label: 'Abonnements DOCS' },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setCatalogFilter(f.id)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                            catalogFilter === f.id
                              ? 'bg-brand-navy text-white border-brand-navy'
                              : 'bg-slate-50 text-brand-navy/75 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative">
                    <Search
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/45"
                    />
                    <input
                      type="text"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder="Rechercher un ebook, une formation, un service ou un abonnement..."
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-brand-green"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(linksPayload?.eligibleCatalog || [])
                      .filter((item) => {
                        if (catalogFilter !== 'all' && item.targetType !== catalogFilter) {
                          return false;
                        }
                        const q = catalogSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          item.targetName.toLowerCase().includes(q) ||
                          item.category.toLowerCase().includes(q)
                        );
                      })
                      .map((item) => {
                        const key = `${item.targetType}:${item.targetId}`;
                        const existing = item.existingLink;
                        const generatedUrl = existing
                          ? buildAffiliateShareUrl(
                              existing.targetPath,
                              existing.referralCode
                            )
                          : '';
                        const copyKey = `cat:${key}`;
                        const isCopied = copiedLinkKey === copyKey;

                        return (
                          <div
                            key={key}
                            className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-green">
                                  {item.category}
                                </span>
                                <span className="text-xs font-black text-brand-navy tabular-nums">
                                  {item.price.toLocaleString('fr-FR')} FCFA
                                </span>
                              </div>
                              <h5 className="text-xs sm:text-sm font-bold text-brand-navy">
                                {item.targetName}
                              </h5>
                            </div>

                            {existing ? (
                              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80">
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  disabled={!existing.isActive}
                                  onClick={() => handleCopyShareUrl(generatedUrl, copyKey)}
                                  className="rounded-xl text-[11px] font-bold"
                                >
                                  {isCopied ? (
                                    <>
                                      <Check size={12} className="mr-1" />
                                      Copié !
                                    </>
                                  ) : (
                                    <>
                                      <Copy size={12} className="mr-1" />
                                      Copier le lien
                                    </>
                                  )}
                                </Button>
                                {existing.isActive && (
                                  <a
                                    href={buildWhatsAppShareUrl(
                                      item.targetName,
                                      generatedUrl
                                    )}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#25D366] text-white text-[11px] font-bold"
                                  >
                                    <MessageCircle size={12} />
                                    WhatsApp
                                  </a>
                                )}
                              </div>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={generatingKey === key}
                                onClick={() =>
                                  handleGenerateItemLink(item.targetType, item.targetId)
                                }
                                className="rounded-xl text-xs font-bold bg-white self-start"
                              >
                                {generatingKey === key ? (
                                  <>
                                    <Loader2 size={13} className="mr-1.5 animate-spin" />
                                    Génération...
                                  </>
                                ) : (
                                  <>
                                    <Plus size={13} className="mr-1.5" />
                                    Générer le lien
                                  </>
                                )}
                              </Button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                  <strong>Suivi actif :</strong> vos clics sont enregistrés avec protection anti-spam et vos commandes attribuées sur une fenêtre de{' '}
                  <strong>{linksPayload?.attributionWindowDays || 30} jours</strong> génèrent automatiquement des commissions selon le barème en vigueur dès validation du paiement par l&apos;administration.
                </div>
              </div>
            )}
          </div>
        ) : activeSection === 'overview' || activeSection === 'stats' ? (
          /* PARTIE 7 : TABLEAU DE BORD AFFILIATION COMPLET & STATISTIQUES PERSONNELLES */
          <div className="p-5 sm:p-8 rounded-3xl bg-brand-grey/40 border border-brand-grey space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-2xl bg-brand-navy text-brand-green flex items-center justify-center shrink-0">
                  {activeSection === 'stats' ? <BarChart3 size={18} /> : <LayoutDashboard size={18} />}
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-brand-navy tracking-tight">
                    {activeSection === 'stats'
                      ? "Mes statistiques d'affiliation"
                      : 'Tableau de bord affiliation'}
                  </h3>
                  <p className="text-xs text-brand-navy/65 mt-0.5">
                    Performances réelles en FCFA · Données vérifiées côté serveur
                    {part7Data?.referralCode ? ` · Code : ${part7Data.referralCode}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
                {status === 'active' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => loadPart7()}
                    disabled={loadingPart7}
                    className="rounded-xl text-xs bg-white"
                  >
                    <RefreshCw size={13} className={`mr-1.5 ${loadingPart7 ? 'animate-spin' : ''}`} />
                    Actualiser
                  </Button>
                )}
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${statusMeta.badgeClass}`}
                >
                  {statusMeta.icon}
                  {statusMeta.label}
                </span>
              </div>
            </div>

            {status !== 'active' ? (
              <div className="p-6 rounded-2xl bg-white border border-amber-200 text-xs sm:text-sm text-brand-navy/80 space-y-3">
                <p>
                  {status === 'suspended'
                    ? "Votre compte affilié est actuellement suspendu. L'accès au tableau de bord analytique détaillé et aux statistiques personnelles est restreint."
                    : "Votre tableau de bord complet d'affiliation s'active dès que votre compte affilié est approuvé par l'administration."}
                </p>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => setActiveSection('registration')}
                  className="rounded-xl text-xs font-bold"
                >
                  Consulter mon inscription
                </Button>
              </div>
            ) : (
              <>
                {/* 1. INDICATEURS CLÉS DE PERFORMANCE (13 INDICATEURS EN FCFA — COMMANDES IMPAYÉES SÉPARÉES) */}
                <div className="space-y-3">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                      {
                        label: 'Total des clics',
                        value: String(part7Data?.kpis.totalClicks ?? part4Data?.stats.totalClicks ?? 0),
                        sub: `${part7Data?.kpis.validClicks ?? part4Data?.stats.validClicks ?? 0} clics valides`,
                        tone: 'text-brand-navy',
                      },
                      {
                        label: 'Visiteurs uniques',
                        value: part7Data?.kpis.visitorsDataAvailable
                          ? String(part7Data?.kpis.uniqueVisitorsCount ?? 0)
                          : 'N/D',
                        sub: 'Visiteurs distincts identifiés',
                        tone: 'text-brand-navy',
                      },
                      {
                        label: 'Commandes attribuées',
                        value: String(part7Data?.kpis.attributedOrdersCount ?? 0),
                        sub: `${part7Data?.kpis.pendingPaymentOrdersCount ?? 0} en attente paiement · ${part7Data?.kpis.cancelledOrdersCount ?? 0} annulée(s)`,
                        tone: 'text-brand-navy',
                      },
                      {
                        label: 'Ventes confirmées',
                        value: String(part7Data?.kpis.confirmedSalesCount ?? 0),
                        sub: `Taux de conversion : ${part7Data?.kpis.conversionRatePercent ?? 0}%`,
                        tone: 'text-emerald-700',
                      },
                    ].map((card) => (
                      <div
                        key={card.label}
                        className="p-4 rounded-2xl bg-white border border-slate-200 space-y-1"
                      >
                        <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                          {card.label}
                        </span>
                        <span className={`text-xl font-black block tabular-nums ${card.tone}`}>
                          {card.value}
                        </span>
                        <span className="text-[11px] text-brand-navy/60 block">{card.sub}</span>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
                    {[
                      {
                        label: 'CA ventes confirmées',
                        value: `${(part7Data?.kpis.confirmedSalesVolumeFcfa ?? 0).toLocaleString(
                          'fr-FR'
                        )} FCFA`,
                        sub: 'Payées uniquement (hors impayées)',
                        tone: 'text-brand-navy',
                      },
                      {
                        label: 'Total commissions générées',
                        value: `${(
                          part7Data?.kpis.totalCommissionsGeneratedFcfa ?? 0
                        ).toLocaleString('fr-FR')} FCFA`,
                        sub: 'Cumul net validé / en validation',
                        tone: 'text-brand-navy',
                      },
                      {
                        label: 'En attente de validation',
                        value: `${(part7Data?.kpis.awaitingValidationFcfa ?? 0).toLocaleString(
                          'fr-FR'
                        )} FCFA`,
                        sub: 'En revue administrative',
                        tone: 'text-amber-700',
                      },
                      {
                        label: 'Commissions validées',
                        value: `${(part7Data?.kpis.validatedFcfa ?? 0).toLocaleString(
                          'fr-FR'
                        )} FCFA`,
                        sub: 'Délai de sécurité en cours',
                        tone: 'text-blue-700',
                      },
                      {
                        label: 'Disponible pour retrait',
                        value: `${(part7Data?.kpis.netWithdrawableFcfa ?? 0).toLocaleString(
                          'fr-FR'
                        )} FCFA`,
                        sub:
                          (part7Data?.kpis.negativeAdjustmentsFcfa ?? 0) < 0
                            ? `Retenues : ${(
                                part7Data?.kpis.negativeAdjustmentsFcfa ?? 0
                              ).toLocaleString('fr-FR')} FCFA`
                            : 'Solde prêt',
                        tone: 'text-emerald-700',
                      },
                      {
                        label: 'Commissions déjà payées',
                        value: `${(part7Data?.kpis.paidFcfa ?? 0).toLocaleString('fr-FR')} FCFA`,
                        sub: `${(
                          part7Data?.kpis.cancelledCommissionsFcfa ?? 0
                        ).toLocaleString('fr-FR')} FCFA annulées`,
                        tone: 'text-slate-700',
                      },
                    ].map((card) => (
                      <div
                        key={card.label}
                        className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-1"
                      >
                        <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55 block leading-tight">
                          {card.label}
                        </span>
                        <span className={`text-base font-black block tabular-nums ${card.tone}`}>
                          {card.value}
                        </span>
                        <span className="text-[10px] text-brand-navy/55 block leading-snug">
                          {card.sub}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. GRAPHIQUES & FILTRES TEMPORELS (DONNÉES RÉELLES UNIQUEMENT) */}
                <AffiliateChartsPanel
                  title="Évolution de vos performances"
                  subtitle="Suivez l'évolution réelle de vos clics, commandes attribuées, ventes confirmées et commissions en FCFA."
                  period={part7Period}
                  granularity={part7Granularity}
                  customStartDate={part7CustomStart}
                  customEndDate={part7CustomEnd}
                  onChangePeriod={(p) => {
                    setPart7Period(p);
                    if (p !== 'custom') {
                      loadPart7({ period: p });
                    }
                  }}
                  onChangeGranularity={(g) => {
                    setPart7Granularity(g);
                    loadPart7({ granularity: g });
                  }}
                  onChangeCustomStartDate={setPart7CustomStart}
                  onChangeCustomEndDate={setPart7CustomEnd}
                  onApplyCustomRange={() => loadPart7({ period: 'custom' })}
                  onRefresh={() => loadPart7()}
                  loading={loadingPart7}
                  hasAnyActivityInRange={Boolean(part7Data?.hasAnyActivityInRange)}
                  timeSeries={part7Data?.timeSeries || []}
                />

                {/* 3. MES MEILLEURES OFFRES (SANS AUCUNE DONNÉE CLIENT PRIVÉE) */}
                <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-black text-brand-navy flex items-center gap-2">
                        <Award size={16} className="text-brand-green" />
                        Mes meilleures offres
                      </h4>
                      <p className="text-[11px] text-brand-navy/60">
                        Performance détaillée par produit, service ou abonnement promu (aucune information client privée n&apos;est affichée).
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setActiveSection('catalog')}
                      className="rounded-xl text-xs bg-white self-start sm:self-center"
                    >
                      Catalogue &amp; liens
                    </Button>
                  </div>

                  {!part7Data || part7Data.bestOffers.length === 0 ? (
                    <p className="text-xs text-brand-navy/60 py-3">
                      Aucune activité sur vos offres pour cette période. Partagez vos liens pour voir apparaître vos meilleures performances.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-brand-navy/55">
                            <th className="py-2 pr-3">Offre promue</th>
                            <th className="py-2 px-2 text-right">Clics</th>
                            <th className="py-2 px-2 text-right">Commandes attr.</th>
                            <th className="py-2 px-2 text-right">Ventes confirmées</th>
                            <th className="py-2 px-2 text-right">Montant ventes</th>
                            <th className="py-2 pl-2 text-right">Commissions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {part7Data.bestOffers.map((off) => (
                            <tr
                              key={`${off.targetType}:${off.targetId}`}
                              className="hover:bg-slate-50/80"
                            >
                              <td className="py-2.5 pr-3">
                                <strong className="text-brand-navy block">{off.targetName}</strong>
                                <span className="text-[10px] text-brand-navy/55 uppercase">
                                  {off.targetType === 'product'
                                    ? 'Produit'
                                    : off.targetType === 'service'
                                      ? 'Service'
                                      : off.targetType === 'subscription'
                                        ? 'Abonnement'
                                        : 'Lien général'}
                                </span>
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-brand-navy font-semibold">
                                {off.clicksCount}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-brand-navy">
                                {off.attributedOrdersCount}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums font-bold text-emerald-700">
                                {off.confirmedSalesCount}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-brand-navy">
                                {off.confirmedSalesVolumeFcfa.toLocaleString('fr-FR')} FCFA
                              </td>
                              <td className="py-2.5 pl-2 text-right tabular-nums font-black text-emerald-700">
                                {off.commissionsGeneratedFcfa.toLocaleString('fr-FR')} FCFA
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* 4. OBJECTIFS PERSONNELS (MOTIVATIONNELS UNIQUEMENT) & CLASSEMENT PUBLIC */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* OBJECTIFS PERSONNELS */}
                  <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-black text-brand-navy flex items-center gap-2">
                          <Target size={16} className="text-brand-green" />
                          Objectifs personnels
                        </h4>
                        <p className="text-[11px] text-brand-navy/60">
                          Outil de motivation personnel uniquement — aucun bonus ou paiement automatique.
                        </p>
                      </div>
                    </div>

                    {!part7Data?.goalsEnabled ? (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-brand-navy/65">
                        Les objectifs personnels sont actuellement désactivés par l&apos;administration du programme.
                      </div>
                    ) : (
                      <>
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const targetNum = Number(goalTargetValue);
                            if (!goalTitle.trim() || !Number.isFinite(targetNum) || targetNum <= 0) {
                              setErrorMsg('Renseignez un libellé et un objectif numérique supérieur à 0.');
                              return;
                            }
                            setSavingGoal(true);
                            setErrorMsg(null);
                            try {
                              await affiliationService.saveMemberPersonalGoal({
                                userId,
                                goalId: goalEditingId || undefined,
                                title: goalTitle.trim(),
                                metric: goalMetric,
                                targetValue: targetNum,
                                periodLabel: goalPeriodLabel.trim() || undefined,
                              });
                              setGoalEditingId(null);
                              setGoalTitle('');
                              setGoalTargetValue('');
                              setGoalPeriodLabel('');
                              setSuccessMsg('Objectif personnel enregistré.');
                              await loadPart7();
                            } catch (err: any) {
                              setErrorMsg(err?.message || "Impossible d'enregistrer cet objectif.");
                            } finally {
                              setSavingGoal(false);
                            }
                          }}
                          className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={goalTitle}
                              onChange={(e) => setGoalTitle(e.target.value)}
                              placeholder="Ex: 10 ventes confirmées ce mois"
                              maxLength={80}
                              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-brand-navy"
                            />
                            <select
                              value={goalMetric}
                              onChange={(e) => setGoalMetric(e.target.value as AffiliateGoalMetric)}
                              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-brand-navy font-semibold"
                            >
                              <option value="confirmed_sales">Ventes confirmées</option>
                              <option value="clicks">Clics valides</option>
                              <option value="commissions_fcfa">Commissions générées (FCFA)</option>
                            </select>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="number"
                              min={1}
                              value={goalTargetValue}
                              onChange={(e) => setGoalTargetValue(e.target.value)}
                              placeholder={
                                goalMetric === 'commissions_fcfa'
                                  ? 'Cible en FCFA (ex: 50000)'
                                  : 'Cible (ex: 10)'
                              }
                              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-brand-navy"
                            />
                            <input
                              type="text"
                              value={goalPeriodLabel}
                              onChange={(e) => setGoalPeriodLabel(e.target.value)}
                              placeholder="Échéance libre (ex: Ce mois)"
                              maxLength={40}
                              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-brand-navy"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="submit"
                              variant="primary"
                              size="sm"
                              disabled={savingGoal}
                              className="rounded-xl text-xs font-bold"
                            >
                              {savingGoal ? (
                                <Loader2 size={13} className="mr-1.5 animate-spin" />
                              ) : (
                                <Plus size={13} className="mr-1.5" />
                              )}
                              {goalEditingId ? 'Mettre à jour' : 'Ajouter un objectif'}
                            </Button>
                            {goalEditingId && (
                              <button
                                type="button"
                                onClick={() => {
                                  setGoalEditingId(null);
                                  setGoalTitle('');
                                  setGoalTargetValue('');
                                  setGoalPeriodLabel('');
                                }}
                                className="text-xs font-semibold text-brand-navy/65 hover:text-brand-navy"
                              >
                                Annuler
                              </button>
                            )}
                          </div>
                        </form>

                        {part7Data.goals.length === 0 ? (
                          <p className="text-xs text-brand-navy/60">
                            Aucun objectif défini pour le moment. Fixez un cap pour suivre votre progression !
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {part7Data.goals.map((goal: AffiliatePersonalGoalProgress) => (
                              <div
                                key={goal.id}
                                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <strong className="text-xs font-bold text-brand-navy block">
                                      {goal.title}
                                    </strong>
                                    <span className="text-[11px] text-brand-navy/60">
                                      {goal.currentValue.toLocaleString('fr-FR')} /{' '}
                                      {goal.targetValue.toLocaleString('fr-FR')}{' '}
                                      {goal.metric === 'commissions_fcfa'
                                        ? 'FCFA'
                                        : goal.metric === 'confirmed_sales'
                                          ? 'vente(s)'
                                          : 'clic(s)'}
                                      {goal.periodLabel ? ` · ${goal.periodLabel}` : ''}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span
                                      className={`px-2 py-0.5 rounded-lg text-[10px] font-black ${
                                        goal.achieved
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-brand-navy/10 text-brand-navy'
                                      }`}
                                    >
                                      {goal.progressPercent}%
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setGoalEditingId(goal.id);
                                        setGoalTitle(goal.title);
                                        setGoalMetric(goal.metric);
                                        setGoalTargetValue(String(goal.targetValue));
                                        setGoalPeriodLabel(goal.periodLabel || '');
                                      }}
                                      aria-label="Modifier objectif"
                                      className="p-1 text-brand-navy/60 hover:text-brand-navy"
                                    >
                                      <Edit3 size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await affiliationService.deleteMemberPersonalGoal({
                                            userId,
                                            goalId: goal.id,
                                          });
                                          await loadPart7();
                                        } catch (err: any) {
                                          setErrorMsg(
                                            err?.message || 'Suppression impossible.'
                                          );
                                        }
                                      }}
                                      aria-label="Supprimer objectif"
                                      className="p-1 text-red-600/70 hover:text-red-700"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </div>
                                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                                  <div
                                    className={`h-full transition-all ${
                                      goal.achieved ? 'bg-emerald-600' : 'bg-brand-green'
                                    }`}
                                    style={{ width: `${goal.progressPercent}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* CLASSEMENT DES AFFILIÉS (BASÉ SUR LES VENTES CONFIRMÉES RÉELLES) */}
                  <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-black text-brand-navy flex items-center gap-2">
                          <Trophy size={16} className="text-amber-500" />
                          Classement des affiliés
                        </h4>
                        <p className="text-[11px] text-brand-navy/60">
                          Basé exclusivement sur les ventes confirmées réelles (aucune donnée personnelle exposée).
                        </p>
                      </div>
                      {part7Data?.leaderboardEnabled && (
                        <select
                          value={part7LeaderboardSort}
                          onChange={(e) => {
                            const nextSort = e.target.value as AffiliateLeaderboardSortBy;
                            setPart7LeaderboardSort(nextSort);
                            loadPart7({ sortBy: nextSort });
                          }}
                          className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-[11px] font-bold text-brand-navy"
                        >
                          <option value="confirmed_sales_amount">Par volume confirmé (FCFA)</option>
                          <option value="confirmed_sales_count">Par nombre de ventes confirmées</option>
                          <option value="commissions_generated">Par commissions générées</option>
                        </select>
                      )}
                    </div>

                    {!part7Data?.leaderboardEnabled ? (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-brand-navy/65">
                        Le classement public des affiliés est actuellement masqué par l&apos;administration.
                      </div>
                    ) : (
                      <>
                        {/* Pseudonyme public optionnel */}
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setSavingAlias(true);
                            setErrorMsg(null);
                            try {
                              await affiliationService.updateMemberPublicDisplayName({
                                userId,
                                publicDisplayName: publicAliasInput,
                              });
                              setSuccessMsg('Votre nom public pour le classement a été mis à jour.');
                              await loadPart7();
                            } catch (err: any) {
                              setErrorMsg(err?.message || 'Mise à jour impossible.');
                            } finally {
                              setSavingAlias(false);
                            }
                          }}
                          className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                        >
                          <input
                            type="text"
                            value={publicAliasInput}
                            onChange={(e) => setPublicAliasInput(e.target.value)}
                            placeholder="Pseudonyme public (optionnel)"
                            maxLength={32}
                            className="flex-1 min-w-[150px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-brand-navy"
                          />
                          <Button
                            type="submit"
                            variant="outline"
                            size="sm"
                            disabled={savingAlias}
                            className="rounded-lg text-[11px] font-bold bg-white"
                          >
                            {savingAlias ? 'Enregistrement...' : 'Définir mon pseudo'}
                          </Button>
                        </form>

                        {part7Data.leaderboard.length === 0 ? (
                          <p className="text-xs text-brand-navy/60 py-3">
                            Aucune vente confirmée classée sur cette période pour le moment.
                          </p>
                        ) : (
                          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                            {part7Data.leaderboard.map((entry) => (
                              <div
                                key={`${entry.rank}-${entry.referralCode}`}
                                className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                                  entry.isSelf
                                    ? 'bg-emerald-50/80 border-emerald-300'
                                    : 'bg-slate-50 border-slate-200'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`h-7 w-7 rounded-lg flex items-center justify-center font-black text-xs shrink-0 ${
                                      entry.rank === 1
                                        ? 'bg-amber-400/25 text-amber-800'
                                        : entry.rank === 2
                                          ? 'bg-slate-200 text-slate-800'
                                          : entry.rank === 3
                                            ? 'bg-orange-100 text-orange-800'
                                            : 'bg-white border border-slate-200 text-brand-navy/70'
                                    }`}
                                  >
                                    #{entry.rank}
                                  </span>
                                  <div className="min-w-0">
                                    <strong className="text-brand-navy block truncate">
                                      {entry.displayName}{' '}
                                      {entry.isSelf ? '(Vous)' : ''}
                                    </strong>
                                    <span className="text-[11px] text-brand-navy/60">
                                      Code : {entry.referralCode} · {entry.confirmedSalesCount}{' '}
                                      vente(s) confirmée(s)
                                    </span>
                                  </div>
                                </div>
                                <div className="text-right shrink-0 tabular-nums">
                                  <strong className="text-brand-navy block">
                                    {entry.confirmedSalesVolumeFcfa.toLocaleString('fr-FR')} FCFA
                                  </strong>
                                  <span className="text-[10px] font-bold text-emerald-700">
                                    {entry.commissionsGeneratedFcfa.toLocaleString('fr-FR')} FCFA comm.
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* 5. HISTORIQUE DÉTAILLÉ DE MON AFFILIATION */}
                <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-black text-brand-navy flex items-center gap-2">
                        <History size={16} className="text-brand-green" />
                        Historique de mon affiliation
                      </h4>
                      <p className="text-[11px] text-brand-navy/60">
                        Journal chronologique de vos clics, commandes attribuées, ventes confirmées, commissions, paiements et ajustements.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search
                          size={13}
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-brand-navy/40"
                        />
                        <input
                          type="text"
                          value={historySearch}
                          onChange={(e) => setHistorySearch(e.target.value)}
                          placeholder="Rechercher..."
                          className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-brand-navy"
                        />
                      </div>
                      <select
                        value={historyTypeFilter}
                        onChange={(e) =>
                          setHistoryTypeFilter(
                            e.target.value as 'all' | AffiliateActivityEventType
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-brand-navy"
                      >
                        <option value="all">Tous les événements</option>
                        <option value="click">Clics</option>
                        <option value="order_attributed">Commandes attribuées</option>
                        <option value="sale_confirmed">Ventes confirmées</option>
                        <option value="commission_created">Commissions créées</option>
                        <option value="commission_validated">Commissions validées</option>
                        <option value="commission_available">Commissions disponibles</option>
                        <option value="commission_paid">Commissions payées</option>
                        <option value="commission_cancelled">Annulations / Remboursements</option>
                      </select>
                    </div>
                  </div>

                  {(() => {
                    const q = historySearch.trim().toLowerCase();
                    const filteredHistory = (part7Data?.activityHistory || []).filter((item) => {
                      if (historyTypeFilter !== 'all') {
                        if (historyTypeFilter === 'commission_cancelled') {
                          if (
                            item.type !== 'commission_cancelled' &&
                            item.type !== 'commission_refunded' &&
                            item.type !== 'commission_corrected' &&
                            item.type !== 'adjustment'
                          ) {
                            return false;
                          }
                        } else if (item.type !== historyTypeFilter) {
                          return false;
                        }
                      }
                      if (q) {
                        const hay =
                          `${item.title} ${item.detail} ${item.typeLabel} ${item.statusLabel} ${item.referenceCode || ''}`.toLowerCase();
                        if (!hay.includes(q)) return false;
                      }
                      return true;
                    });

                    if (filteredHistory.length === 0) {
                      return (
                        <p className="text-xs text-brand-navy/60 py-3">
                          Aucun événement enregistré correspondant aux filtres pour cette période.
                        </p>
                      );
                    }

                    return (
                      <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                        {filteredHistory.slice(0, 60).map((item) => (
                          <div
                            key={item.id}
                            className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[10px] font-black uppercase tracking-wider text-brand-navy/60">
                                  {item.typeLabel}
                                </span>
                                <span className="text-[10px] text-brand-navy/50">
                                  {new Date(item.occurredAt).toLocaleString('fr-FR')}
                                </span>
                              </div>
                              <strong className="text-brand-navy block truncate mt-0.5">
                                {item.title}
                              </strong>
                              <span className="text-[11px] text-brand-navy/60 block">
                                {item.detail}
                              </span>
                            </div>
                            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0">
                              {item.amountFcfa !== undefined && (
                                <strong
                                  className={`tabular-nums ${
                                    item.amountFcfa < 0 ? 'text-red-700' : 'text-brand-navy'
                                  }`}
                                >
                                  {item.amountFcfa.toLocaleString('fr-FR')} FCFA
                                </strong>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                                  item.statusTone === 'emerald'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : item.statusTone === 'blue'
                                      ? 'bg-blue-50 text-blue-800 border-blue-200'
                                      : item.statusTone === 'amber'
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : item.statusTone === 'purple'
                                          ? 'bg-purple-50 text-purple-800 border-purple-200'
                                          : item.statusTone === 'red'
                                            ? 'bg-red-50 text-red-700 border-red-200'
                                            : 'bg-white text-brand-navy/75 border-slate-200'
                                }`}
                              >
                                {item.statusLabel}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setActiveSection('link')}
                    className="rounded-xl text-xs font-bold"
                  >
                    <Link2 size={14} className="mr-1.5" />
                    Mes liens personnels
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveSection('sales')}
                    className="rounded-xl text-xs font-bold bg-white"
                  >
                    <ShoppingBag size={14} className="mr-1.5" />
                    Mes ventes affiliées
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveSection('commissions')}
                    className="rounded-xl text-xs font-bold bg-white"
                  >
                    <BadgePercent size={14} className="mr-1.5" />
                    Mes commissions
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : activeSection === 'catalog' ? (
          /* PARTIE 4 : CATALOGUE DES PRODUITS À PROMOUVOIR AVEC BARÈME DE COMMISSION */
          <div className="p-5 sm:p-8 rounded-3xl bg-brand-grey/40 border border-brand-grey space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-2xl bg-brand-navy text-brand-green flex items-center justify-center shrink-0">
                  <ShoppingBag size={18} />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-brand-navy tracking-tight">
                    Catalogue des produits à promouvoir
                  </h3>
                  <p className="text-xs text-brand-navy/65 mt-0.5">
                    Offres réelles SANDRINO avec commission exacte configurée par l&apos;administration
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={loadLinks}
                disabled={loadingLinks}
                className="rounded-xl text-xs bg-white self-start sm:self-center"
              >
                <RefreshCw size={13} className={`mr-1.5 ${loadingLinks ? 'animate-spin' : ''}`} />
                Actualiser
              </Button>
            </div>

            {status !== 'active' ? (
              <div className="p-6 rounded-2xl bg-white border border-amber-200 text-xs text-brand-navy/80">
                Activez d&apos;abord votre compte affilié pour accéder au catalogue promotionnel et générer vos liens.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
                  <div className="relative flex-1">
                    <Search
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/45"
                    />
                    <input
                      type="text"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder="Rechercher un produit, service ou abonnement..."
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:border-brand-green"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'Tout' },
                        { id: 'product', label: 'Produits & Ebooks' },
                        { id: 'service', label: 'Services' },
                        { id: 'subscription', label: 'Abonnements DOCS' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setCatalogFilter(f.id)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                          catalogFilter === f.id
                            ? 'bg-brand-navy text-white border-brand-navy'
                            : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(linksPayload?.eligibleCatalog || [])
                    .filter((item) => {
                      if (catalogFilter !== 'all' && item.targetType !== catalogFilter) return false;
                      const q = catalogSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        item.targetName.toLowerCase().includes(q) ||
                        item.category.toLowerCase().includes(q)
                      );
                    })
                    .map((item) => {
                      const key = `${item.targetType}:${item.targetId}`;
                      const isEligible = item.eligible !== false;
                      const existing = item.existingLink;
                      const shareUrl = existing
                        ? buildAffiliateShareUrl(existing.targetPath, existing.referralCode)
                        : '';
                      const copyKey = `mcat:${key}`;
                      const isCopied = copiedLinkKey === copyKey;

                      return (
                        <div
                          key={key}
                          className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                            isEligible
                              ? 'bg-white border-slate-200'
                              : 'bg-slate-100/80 border-slate-200 opacity-75'
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-brand-green">
                                {item.category}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                                  isEligible
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-slate-200 text-slate-700 border-slate-300'
                                }`}
                              >
                                {isEligible ? 'Éligible' : 'Exclu du programme'}
                              </span>
                            </div>

                            <h4 className="text-sm font-black text-brand-navy">
                              {item.targetName}
                            </h4>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                              <span className="text-brand-navy/65">
                                Prix client :{' '}
                                <strong className="text-brand-navy tabular-nums">
                                  {item.price.toLocaleString('fr-FR')} FCFA
                                </strong>
                              </span>
                              <span className="px-2.5 py-1 rounded-xl bg-brand-navy text-brand-green font-black text-[11px] tabular-nums">
                                Commission : {item.commissionLabel || 'Barème standard'}
                              </span>
                            </div>
                          </div>

                          {isEligible ? (
                            existing ? (
                              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  disabled={!existing.isActive}
                                  onClick={() => handleCopyShareUrl(shareUrl, copyKey)}
                                  className="rounded-xl text-[11px] font-bold"
                                >
                                  {isCopied ? (
                                    <>
                                      <Check size={12} className="mr-1" />
                                      Lien copié !
                                    </>
                                  ) : (
                                    <>
                                      <Copy size={12} className="mr-1" />
                                      Copier mon lien
                                    </>
                                  )}
                                </Button>
                                {existing.isActive && (
                                  <a
                                    href={buildWhatsAppShareUrl(item.targetName, shareUrl)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#25D366] text-white text-[11px] font-bold"
                                  >
                                    <MessageCircle size={12} />
                                    WhatsApp
                                  </a>
                                )}
                              </div>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={generatingKey === key}
                                onClick={() =>
                                  handleGenerateItemLink(item.targetType, item.targetId)
                                }
                                className="rounded-xl text-xs font-bold bg-slate-50 self-start"
                              >
                                {generatingKey === key ? (
                                  <>
                                    <Loader2 size={13} className="mr-1.5 animate-spin" />
                                    Génération...
                                  </>
                                ) : (
                                  <>
                                    <Plus size={13} className="mr-1.5" />
                                    Créer mon lien affilié
                                  </>
                                )}
                              </Button>
                            )
                          ) : (
                            <span className="text-[11px] text-slate-600 italic">
                              Cette offre n&apos;est actuellement pas ouverte aux commissions.
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        ) : activeSection === 'sales' ? (
          /* PARTIE 5 : MES VENTES AFFILIÉES (ZÉRO DONNÉE ACHETEUR & SANS SOLDE DE COMMISSION GAGNÉ) */
          <div className="p-5 sm:p-8 rounded-3xl bg-brand-grey/40 border border-brand-grey space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-2xl bg-brand-navy text-brand-green flex items-center justify-center shrink-0">
                  <ShoppingBag size={18} />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-brand-navy tracking-tight">
                    Mes ventes affiliées
                  </h3>
                  <p className="text-xs text-brand-navy/65 mt-0.5">
                    Suivi réel des commandes attribuées à vos liens (données acheteurs protégées)
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={loadPart4}
                disabled={loadingPart4}
                className="rounded-xl text-xs bg-white self-start sm:self-center"
              >
                <RefreshCw size={13} className={`mr-1.5 ${loadingPart4 ? 'animate-spin' : ''}`} />
                Actualiser
              </Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                {
                  label: 'Commandes attribuées',
                  val: part4Data?.stats.attributedSalesCount ?? 0,
                  tone: 'text-brand-navy',
                },
                {
                  label: 'En attente paiement',
                  val: part4Data?.stats.pendingPaymentSalesCount ?? 0,
                  tone: 'text-amber-700',
                },
                {
                  label: 'En vérification',
                  val: part4Data?.stats.verifyingSalesCount ?? 0,
                  tone: 'text-blue-700',
                },
                {
                  label: 'Confirmées',
                  val: part4Data?.stats.paidSalesCount ?? 0,
                  tone: 'text-emerald-700',
                },
                {
                  label: 'Annulées / Remboursées',
                  val: part4Data?.stats.cancelledRefundedSalesCount ?? 0,
                  tone: 'text-red-700',
                },
              ].map((kpi) => (
                <div key={kpi.label} className="p-3.5 rounded-2xl bg-white border border-slate-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                    {kpi.label}
                  </span>
                  <span className={`text-xl font-black mt-1 block tabular-nums ${kpi.tone}`}>
                    {kpi.val}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Toutes (${part4Data?.sales.length ?? 0})` },
                  {
                    id: 'pending_payment',
                    label: `En attente de paiement (${part4Data?.stats.pendingPaymentSalesCount ?? 0})`,
                  },
                  {
                    id: 'verifying',
                    label: `En vérification (${part4Data?.stats.verifyingSalesCount ?? 0})`,
                  },
                  {
                    id: 'paid',
                    label: `Confirmées (${part4Data?.stats.paidSalesCount ?? 0})`,
                  },
                  {
                    id: 'cancelled',
                    label: `Annulées / Remboursées (${part4Data?.stats.cancelledRefundedSalesCount ?? 0})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSalesFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                    salesFilter === tab.id
                      ? 'bg-brand-navy text-white border-brand-navy'
                      : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {(() => {
              const filteredSales = (part4Data?.sales || []).filter((s) => {
                if (salesFilter === 'pending_payment') {
                  return s.paymentStatus === 'pending_payment';
                }
                if (salesFilter === 'verifying') {
                  return (
                    s.paymentStatus === 'payment_declared' ||
                    s.paymentStatus === 'payment_verifying'
                  );
                }
                if (salesFilter === 'paid') return s.paymentStatus === 'paid';
                if (salesFilter === 'cancelled') {
                  return (
                    s.paymentStatus === 'rejected' ||
                    s.paymentStatus === 'cancelled' ||
                    s.paymentStatus === 'refunded'
                  );
                }
                return true;
              });

              if (filteredSales.length === 0) {
                return (
                  <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center space-y-2 text-xs text-brand-navy/65">
                    <ShoppingBag size={26} className="mx-auto text-brand-navy/30" />
                    <p className="font-bold text-brand-navy">Aucune vente dans cette catégorie</p>
                    <p>
                      Les commandes générées via vos liens apparaîtront ici avec l&apos;évolution réelle de leur paiement Mobile Money.
                    </p>
                  </div>
                );
              }

              return (
                <div className="space-y-3">
                  {filteredSales.map((sale) => {
                    const paymentBadge =
                      sale.paymentStatus === 'paid'
                        ? {
                            label: 'Paiement confirmé par l’administration',
                            cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                          }
                        : sale.paymentStatus === 'refunded'
                          ? {
                              label: 'Commande remboursée',
                              cls: 'bg-purple-50 text-purple-800 border-purple-200',
                            }
                          : sale.paymentStatus === 'rejected' || sale.paymentStatus === 'cancelled'
                            ? {
                                label: 'Commande annulée',
                                cls: 'bg-red-50 text-red-700 border-red-200',
                              }
                            : sale.paymentStatus === 'payment_verifying'
                              ? {
                                  label: 'Paiement en cours de vérification',
                                  cls: 'bg-blue-50 text-blue-800 border-blue-200',
                                }
                              : sale.paymentStatus === 'payment_declared'
                                ? {
                                    label: 'Paiement déclaré par le client',
                                    cls: 'bg-sky-50 text-sky-800 border-sky-200',
                                  }
                                : {
                                    label: 'Commande en attente de paiement',
                                    cls: 'bg-amber-50 text-amber-800 border-amber-200',
                                  };

                    return (
                      <div
                        key={sale.attributionId}
                        className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="text-sm text-brand-navy">{sale.orderNumber}</strong>
                              <span
                                className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold border ${paymentBadge.cls}`}
                              >
                                {paymentBadge.label}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-brand-navy/80 mt-1">
                              {sale.itemsSummary}
                            </p>
                          </div>

                          <div className="text-left sm:text-right shrink-0">
                            <span className="text-[11px] text-brand-navy/55 block">
                              Montant de la commande
                            </span>
                            <strong className="text-sm font-black text-brand-navy tabular-nums">
                              {sale.totalAmount.toLocaleString('fr-FR')} FCFA
                            </strong>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-brand-navy/65">
                          <div className="flex flex-wrap items-center gap-3">
                            <span>
                              Code utilisé :{' '}
                              <strong className="text-brand-navy">{sale.referralCode}</strong>
                            </span>
                            <span>·</span>
                            <span>
                              Attribuée le {new Date(sale.attributedAt).toLocaleString('fr-FR')}
                            </span>
                            {sale.paymentConfirmedAt && (
                              <>
                                <span>·</span>
                                <span className="text-emerald-700 font-semibold">
                                  Paiement confirmé le{' '}
                                  {new Date(sale.paymentConfirmedAt).toLocaleDateString('fr-FR')}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        ) : activeSection === 'commissions' ? (
          /* PARTIE 6 : MES COMMISSIONS & GRAND LIVRE AFFILIÉ */
          <div className="p-5 sm:p-8 rounded-3xl bg-brand-grey/40 border border-brand-grey space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-2xl bg-brand-navy text-brand-green flex items-center justify-center shrink-0">
                  <BadgePercent size={18} />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-brand-navy tracking-tight">
                    Mes commissions
                  </h3>
                  <p className="text-xs text-brand-navy/65 mt-0.5">
                    Suivi détaillé des commissions générées après paiement réel confirmé
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={loadPart4}
                disabled={loadingPart4}
                className="rounded-xl text-xs bg-white self-start sm:self-center"
              >
                <RefreshCw size={13} className={`mr-1.5 ${loadingPart4 ? 'animate-spin' : ''}`} />
                Actualiser
              </Button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                {
                  label: 'Total généré',
                  val: `${(part4Data?.walletSummary?.totalGeneratedFcfa ?? 0).toLocaleString('fr-FR')} FCFA`,
                  sub: 'Hors annulées/remboursées',
                  tone: 'text-brand-navy',
                },
                {
                  label: 'En attente validation',
                  val: `${(
                    part4Data?.walletSummary?.awaitingValidationFcfa ??
                    part4Data?.stats.awaitingValidationCommissionFcfa ??
                    0
                  ).toLocaleString('fr-FR')} FCFA`,
                  sub: 'Paiement client confirmé',
                  tone: 'text-amber-700',
                },
                {
                  label: 'Validées (délai sécurité)',
                  val: `${(
                    part4Data?.walletSummary?.validatedFcfa ??
                    part4Data?.stats.validatedCommissionFcfa ??
                    0
                  ).toLocaleString('fr-FR')} FCFA`,
                  sub:
                    (part4Data?.config.commissionSafetyDelayDays ?? 0) > 0
                      ? `Délai : ${part4Data?.config.commissionSafetyDelayDays} j`
                      : 'Déblocage immédiat',
                  tone: 'text-teal-700',
                },
                {
                  label: 'Disponible pour retrait',
                  val: `${(
                    part4Data?.walletSummary?.netWithdrawableFcfa ??
                    part4Data?.stats.availableCommissionFcfa ??
                    0
                  ).toLocaleString('fr-FR')} FCFA`,
                  sub:
                    (part4Data?.walletSummary?.negativeAdjustmentsFcfa ?? 0) < 0
                      ? `Brut : ${(part4Data?.walletSummary?.availableFcfa ?? 0).toLocaleString('fr-FR')} FCFA`
                      : 'Prêt pour futur retrait',
                  tone: 'text-emerald-700',
                },
                {
                  label: 'Commissions payées',
                  val: `${(
                    part4Data?.walletSummary?.paidFcfa ??
                    part4Data?.stats.paidCommissionFcfa ??
                    0
                  ).toLocaleString('fr-FR')} FCFA`,
                  sub: 'Versées au membre',
                  tone: 'text-slate-700',
                },
              ].map((card) => (
                <div key={card.label} className="p-4 rounded-2xl bg-white border border-slate-200 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                    {card.label}
                  </span>
                  <span className={`text-base sm:text-lg font-black block tabular-nums ${card.tone}`}>
                    {card.val}
                  </span>
                  <span className="text-[10px] text-brand-navy/55 block">{card.sub}</span>
                </div>
              ))}
            </div>

            {part4Data && (part4Data.adjustments || []).length > 0 && (
              <div className="p-4 rounded-2xl bg-red-50/80 border border-red-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <strong className="text-red-900 flex items-center gap-1.5">
                    <ShieldAlert size={15} className="text-red-600 shrink-0" />
                    Régularisations sur commissions déjà payées (
                    {(part4Data.walletSummary?.negativeAdjustmentsFcfa ?? 0).toLocaleString('fr-FR')} FCFA)
                  </strong>
                  <span className="text-[11px] text-red-800 font-semibold">
                    Déduites automatiquement du solde disponible pour retrait
                  </span>
                </div>
                <div className="space-y-1.5">
                  {part4Data.adjustments.map((adj) => (
                    <div
                      key={adj.id}
                      className="p-2.5 rounded-xl bg-white border border-red-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px]"
                    >
                      <div>
                        <strong className="text-brand-navy">
                          {adj.targetName} ({adj.orderNumber})
                        </strong>
                        <p className="text-brand-navy/70">{adj.reason}</p>
                      </div>
                      <div className="text-left sm:text-right shrink-0">
                        <strong className="text-red-700 tabular-nums">
                          {adj.adjustmentAmountFcfa.toLocaleString('fr-FR')} FCFA
                        </strong>
                        <span className="block text-[10px] text-brand-navy/50">
                          {new Date(adj.createdAt).toLocaleDateString('fr-FR')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55">
                  Filtrer par période
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'Toutes périodes' },
                      { id: 'today', label: "Aujourd'hui" },
                      { id: '7d', label: '7 jours' },
                      { id: '30d', label: '30 jours' },
                      { id: 'custom', label: 'Dates perso' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setCommPeriod(p.id)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-colors ${
                        commPeriod === p.id
                          ? 'bg-brand-navy text-white border-brand-navy'
                          : 'bg-slate-50 text-brand-navy/75 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {commPeriod === 'custom' && (
                <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                  <label className="flex items-center gap-1.5">
                    <span className="font-bold text-brand-navy/70">Du :</span>
                    <input
                      type="date"
                      value={commDateFrom}
                      onChange={(e) => setCommDateFrom(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span className="font-bold text-brand-navy/70">Au :</span>
                    <input
                      type="date"
                      value={commDateTo}
                      onChange={(e) => setCommDateTo(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200"
                    />
                  </label>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                {(
                  [
                    { id: 'all', label: 'Toutes' },
                    { id: 'awaiting_validation', label: 'En attente validation' },
                    { id: 'validated', label: 'Validées (délai)' },
                    { id: 'available', label: 'Disponibles' },
                    { id: 'withdrawing', label: 'En retrait' },
                    { id: 'paid', label: 'Payées' },
                    { id: 'cancelled', label: 'Annulées' },
                    { id: 'cancelled_refund', label: 'Remboursées' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCommFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                      commFilter === tab.id
                        ? 'bg-brand-navy text-white border-brand-navy'
                        : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const now = new Date();
              const todayStartMs = new Date(
                now.getFullYear(),
                now.getMonth(),
                now.getDate()
              ).getTime();

              const filtered = (part4Data?.commissions || []).filter((c) => {
                if (commFilter !== 'all') {
                  if (commFilter === 'cancelled') {
                    if (c.status !== 'cancelled' && c.status !== 'rejected') return false;
                  } else if (c.status !== commFilter) {
                    return false;
                  }
                }

                const cMs = Date.parse(c.createdAt);
                if (commPeriod === 'today' && Number.isFinite(cMs) && cMs < todayStartMs) {
                  return false;
                }
                if (
                  commPeriod === '7d' &&
                  Number.isFinite(cMs) &&
                  Date.now() - cMs > 7 * 86_400_000
                ) {
                  return false;
                }
                if (
                  commPeriod === '30d' &&
                  Number.isFinite(cMs) &&
                  Date.now() - cMs > 30 * 86_400_000
                ) {
                  return false;
                }
                if (commPeriod === 'custom') {
                  if (commDateFrom) {
                    const fromMs = Date.parse(`${commDateFrom}T00:00:00`);
                    if (Number.isFinite(fromMs) && Number.isFinite(cMs) && cMs < fromMs) {
                      return false;
                    }
                  }
                  if (commDateTo) {
                    const toMs = Date.parse(`${commDateTo}T23:59:59.999`);
                    if (Number.isFinite(toMs) && Number.isFinite(cMs) && cMs > toMs) {
                      return false;
                    }
                  }
                }
                return true;
              });

              if (filtered.length === 0) {
                return (
                  <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center space-y-2 text-xs text-brand-navy/65">
                    <BadgePercent size={26} className="mx-auto text-brand-navy/30" />
                    <p className="font-bold text-brand-navy">
                      Aucune commission dans cette catégorie
                    </p>
                    <p>
                      Une commission n&apos;est créée qu&apos;après confirmation réelle du paiement Mobile Money par l&apos;administration.
                    </p>
                  </div>
                );
              }

              return (
                <div className="space-y-3">
                  {filtered.map((comm: AffiliateCommissionRecord) => {
                    const statusBadge =
                      comm.status === 'available'
                        ? {
                            label: 'Disponible pour retrait',
                            cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                          }
                        : comm.status === 'validated'
                          ? {
                              label: 'Validée (délai de sécurité)',
                              cls: 'bg-teal-50 text-teal-800 border-teal-200',
                            }
                          : comm.status === 'withdrawing'
                            ? {
                                label: 'En cours de retrait',
                                cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
                              }
                            : comm.status === 'paid'
                              ? {
                                  label: 'Payée',
                                  cls: 'bg-slate-800 text-white border-slate-800',
                                }
                              : comm.status === 'awaiting_validation'
                                ? {
                                    label: 'En attente de validation',
                                    cls: 'bg-blue-50 text-blue-800 border-blue-200',
                                  }
                                : comm.status === 'cancelled_refund'
                                  ? {
                                      label: 'Annulée après remboursement',
                                      cls: 'bg-purple-50 text-purple-800 border-purple-200',
                                    }
                                  : comm.status === 'pending_payment'
                                    ? {
                                        label: 'En attente de paiement client',
                                        cls: 'bg-amber-50 text-amber-800 border-amber-200',
                                      }
                                    : comm.status === 'rejected'
                                      ? {
                                          label: 'Refusée',
                                          cls: 'bg-red-50 text-red-700 border-red-200',
                                        }
                                      : {
                                          label: 'Annulée',
                                          cls: 'bg-slate-100 text-slate-700 border-slate-300',
                                        };

                    const isVoided =
                      comm.status === 'cancelled' ||
                      comm.status === 'cancelled_refund' ||
                      comm.status === 'rejected';
                    const wasAmountModified =
                      typeof comm.originalCommissionAmount === 'number' &&
                      comm.originalCommissionAmount !== comm.commissionAmount;
                    const latestAudit =
                      comm.auditHistory && comm.auditHistory.length > 0
                        ? comm.auditHistory[comm.auditHistory.length - 1]
                        : null;

                    return (
                      <div
                        key={comm.id}
                        className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="text-sm text-brand-navy">
                                {comm.targetName}
                              </strong>
                              <span
                                className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold border ${statusBadge.cls}`}
                              >
                                {statusBadge.label}
                              </span>
                            </div>
                            <p className="text-[11px] text-brand-navy/65 mt-1">
                              Commande <strong>{comm.orderNumber}</strong> · Base payée :{' '}
                              {comm.orderAmount.toLocaleString('fr-FR')} FCFA
                              {(comm.refundedOrderAmount ?? 0) > 0
                                ? ` (remboursé : ${comm.refundedOrderAmount?.toLocaleString('fr-FR')} FCFA)`
                                : ''}{' '}
                              · Barème appliqué :{' '}
                              <strong>
                                {comm.commissionMode === 'percentage'
                                  ? `${comm.commissionRateOrFixed}%`
                                  : `${comm.commissionRateOrFixed.toLocaleString('fr-FR')} FCFA fixe`}
                              </strong>
                            </p>
                          </div>

                          <div className="text-left sm:text-right shrink-0">
                            {wasAmountModified && (
                              <span className="block text-[11px] text-slate-400 line-through tabular-nums">
                                {comm.originalCommissionAmount?.toLocaleString('fr-FR')} FCFA
                              </span>
                            )}
                            <strong
                              className={`text-base font-black tabular-nums ${
                                comm.status === 'available' ||
                                comm.status === 'validated' ||
                                comm.status === 'paid'
                                  ? 'text-emerald-700'
                                  : isVoided
                                    ? 'text-slate-400 line-through'
                                    : 'text-brand-navy'
                              }`}
                            >
                              {comm.commissionAmount.toLocaleString('fr-FR')} FCFA
                            </strong>
                            <span className="block text-[10px] text-brand-navy/50">
                              Vente du {new Date(comm.createdAt).toLocaleDateString('fr-FR')}
                            </span>
                          </div>
                        </div>

                        {comm.status === 'validated' && comm.availableAt && (
                          <div className="p-2.5 rounded-xl bg-teal-50 border border-teal-200 text-[11px] text-teal-900 flex items-center gap-2">
                            <Clock size={13} className="shrink-0" />
                            <span>
                              Commission validée : sera disponible pour retrait le{' '}
                              <strong>{new Date(comm.availableAt).toLocaleString('fr-FR')}</strong>.
                            </span>
                          </div>
                        )}

                        {comm.status === 'paid' && comm.paidAt && (
                          <div className="text-[11px] text-brand-navy/65">
                            Versée le {new Date(comm.paidAt).toLocaleDateString('fr-FR')}
                          </div>
                        )}

                        {comm.rejectionReason && (
                          <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-800">
                            <strong>Motif :</strong> {comm.rejectionReason}
                          </div>
                        )}

                        {!comm.rejectionReason &&
                          latestAudit &&
                          (latestAudit.action === 'corrected' ||
                            latestAudit.action === 'partial_refund') &&
                          latestAudit.reason && (
                            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                              <strong>Ajustement :</strong> {latestAudit.reason}
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        ) : activeSection === 'withdrawals' ? (
          <MemberWithdrawalsPanel
            userId={userId}
            onWalletUpdated={() => {
              loadPart4();
              loadPart7();
            }}
          />
        ) : (
          /* CONTENU DES AUTRES RUBRIQUES STRUCTURELLES (SUPPORTS, CONDITIONS) */
          <div className="p-6 sm:p-8 rounded-3xl bg-brand-grey/50 border border-brand-grey space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-2xl bg-brand-navy text-brand-green flex items-center justify-center shrink-0">
                  {currentSection.icon}
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-brand-navy tracking-tight">
                    {currentSection.title}
                  </h3>
                  <p className="text-xs text-brand-navy/65 mt-0.5">
                    {currentSection.subtitle}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-slate-200 text-[11px] font-bold text-brand-navy/75 self-start sm:self-center shrink-0">
                <Clock size={12} className="text-brand-green" />
                Espace informatif
              </span>
            </div>

            <p className="text-xs sm:text-sm text-brand-navy/80 leading-relaxed">
              {currentSection.description}
            </p>

            {activeSection === 'terms' && programSettings && (
              <div className="space-y-3">
                {programSettings.programTermsText && (
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 text-xs text-brand-navy/85 space-y-1">
                    <strong className="block text-brand-navy">
                      Conditions officielles configurées par l&apos;administration
                    </strong>
                    <p className="whitespace-pre-line leading-relaxed text-brand-navy/75">
                      {programSettings.programTermsText}
                    </p>
                  </div>
                )}
                {programSettings.acceptanceCriteriaText && (
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 text-xs text-brand-navy/85 space-y-1">
                    <strong className="block text-brand-navy">Critères d&apos;acceptation</strong>
                    <p className="whitespace-pre-line leading-relaxed text-brand-navy/75">
                      {programSettings.acceptanceCriteriaText}
                    </p>
                  </div>
                )}
                <div className="flex flex-wrap gap-3 text-[11px] text-brand-navy/75">
                  <span className="px-3 py-1 rounded-xl bg-white border border-slate-200">
                    Fenêtre d&apos;attribution :{' '}
                    <strong>{programSettings.attributionWindowDays} jours</strong>
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-white border border-slate-200">
                    Seuil minimum de retrait :{' '}
                    <strong>
                      {programSettings.minWithdrawalAmountFcfa.toLocaleString('fr-FR')} FCFA
                    </strong>
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {currentSection.highlights.map((item) => (
                <div
                  key={item}
                  className="p-4 rounded-2xl bg-white border border-slate-200/80 text-xs font-semibold text-brand-navy/80"
                >
                  {item}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* RAPPEL SÉCURITÉ & ISOLATION */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-start gap-3 text-xs text-brand-navy/75">
          <ShieldCheck size={17} className="text-brand-green shrink-0 mt-0.5" />
          <span>
            <strong>Confidentialité &amp; sécurité :</strong> cet espace est strictement personnel et réservé à votre compte connecté. Vous ne pouvez consulter que vos propres informations d&apos;affiliation et aucun mot de passe, code PIN ou code OTP Mobile Money ne vous sera jamais demandé.
          </span>
        </div>
      </div>
    </div>
  );
};
