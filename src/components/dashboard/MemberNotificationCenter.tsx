import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Coins,
  CreditCard,
  Crown,
  FileText,
  Gift,
  Handshake,
  HelpCircle,
  MailOpen,
  Megaphone,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import { MemberNotification, MemberNotificationCategory } from '../../types/sandrino';
import { Button } from '../ui/Button';

interface MemberNotificationCenterProps {
  notifications: MemberNotification[];
  onToggleRead: (notificationId: string, nextRead: boolean) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDeleteReadNotifications: () => Promise<number>;
  onDeleteReadNotification: (notificationId: string) => Promise<void>;
}

const CATEGORY_OPTIONS: Array<{
  id: 'all' | MemberNotificationCategory;
  label: string;
}> = [
  { id: 'all', label: 'Toutes' },
  { id: 'paiements', label: 'Paiements' },
  { id: 'abonnements', label: 'Abonnements' },
  { id: 'credits', label: 'Crédits' },
  { id: 'documents', label: 'Documents' },
  { id: 'nouveautes', label: 'Nouveautés' },
  { id: 'parrainage', label: 'Parrainage' },
  { id: 'fidelite', label: 'Fidélité' },
  { id: 'affiliation', label: 'Affiliation' },
  { id: 'support', label: 'Assistance' },
];

function inferNotificationCategory(n: MemberNotification): MemberNotificationCategory {
  if (n.category) return n.category;
  if (
    n.type === 'affiliate_applied' ||
    n.type === 'affiliate_approved' ||
    n.type === 'affiliate_rejected' ||
    n.type === 'affiliate_suspended' ||
    n.type === 'affiliate_reactivated'
  ) {
    return 'affiliation';
  }
  if (n.type === 'referral_joined' || n.type === 'referral_reward_earned') return 'parrainage';
  if (n.type === 'loyalty_goal_reached' || n.type === 'loyalty_tier_upgraded') return 'fidelite';
  if (n.type === 'bonus_credits_added') return 'credits';
  if (n.type === 'payment_validated' || n.type === 'payment_rejected') return 'paiements';
  if (
    n.type === 'subscription_activated' ||
    n.type === 'subscription_expiring_soon' ||
    n.type === 'subscription_expired'
  ) {
    return 'abonnements';
  }
  if (n.type === 'credits_added' || n.type === 'credits_consumed' || n.type === 'credits_exhausted') {
    return 'credits';
  }
  if (n.type === 'doc_generated' || n.type === 'doc_failed') return 'documents';
  if (n.type === 'feature_announcement') return 'nouveautes';
  if (n.type === 'support_reply') return 'support';
  return 'paiements';
}

function getNotificationIcon(n: MemberNotification): React.ReactNode {
  switch (n.type) {
    case 'affiliate_applied':
    case 'affiliate_approved':
    case 'affiliate_reactivated':
      return <Handshake size={16} className="text-brand-green shrink-0" />;
    case 'affiliate_rejected':
    case 'affiliate_suspended':
      return <XCircle size={16} className="text-red-600 shrink-0" />;
    case 'referral_joined':
    case 'referral_reward_earned':
      return <Gift size={16} className="text-brand-green shrink-0" />;
    case 'bonus_credits_added':
      return <Coins size={16} className="text-emerald-600 shrink-0" />;
    case 'loyalty_goal_reached':
    case 'loyalty_tier_upgraded':
      return <Trophy size={16} className="text-amber-600 shrink-0" />;
    case 'payment_validated':
      return <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />;
    case 'payment_rejected':
    case 'doc_failed':
      return <XCircle size={16} className="text-red-600 shrink-0" />;
    case 'subscription_activated':
    case 'subscription_expiring_soon':
    case 'subscription_expired':
      return <Crown size={16} className="text-amber-600 shrink-0" />;
    case 'credits_added':
    case 'credits_consumed':
    case 'credits_exhausted':
      return <Coins size={16} className="text-brand-green shrink-0" />;
    case 'doc_generated':
      return <FileText size={16} className="text-brand-navy shrink-0" />;
    case 'feature_announcement':
      return <Megaphone size={16} className="text-indigo-600 shrink-0" />;
    case 'support_reply':
      return <HelpCircle size={16} className="text-blue-600 shrink-0" />;
    case 'order_update':
      return <Sparkles size={16} className="text-emerald-600 shrink-0" />;
    default:
      return <CreditCard size={16} className="text-brand-navy/60 shrink-0" />;
  }
}

export const MemberNotificationCenter: React.FC<MemberNotificationCenterProps> = ({
  notifications,
  onToggleRead,
  onMarkAllRead,
  onDeleteReadNotifications,
  onDeleteReadNotification,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | MemberNotificationCategory>('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [deletingAllRead, setDeletingAllRead] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const readCount = useMemo(
    () => notifications.filter((n) => n.isRead).length,
    [notifications]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notifications.filter((n) => {
      const cat = inferNotificationCategory(n);
      if (selectedCategory !== 'all' && cat !== selectedCategory) return false;
      if (readFilter === 'unread' && n.isRead) return false;
      if (readFilter === 'read' && !n.isRead) return false;

      if (dateFrom) {
        const day = n.createdAt.slice(0, 10);
        if (day < dateFrom) return false;
      }
      if (dateTo) {
        const day = n.createdAt.slice(0, 10);
        if (day > dateTo) return false;
      }
      if (q) {
        const hay = `${n.title} ${n.message} ${n.orderId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notifications, selectedCategory, readFilter, searchQuery, dateFrom, dateTo]);

  const handleToggle = async (n: MemberNotification) => {
    setTogglingId(n.id);
    setFeedbackMsg(null);
    try {
      await onToggleRead(n.id, !n.isRead);
    } finally {
      setTogglingId(null);
    }
  };

  const handleReadAll = async () => {
    setMarkingAll(true);
    setFeedbackMsg(null);
    try {
      await onMarkAllRead();
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDeleteAllRead = async () => {
    if (readCount === 0) return;
    setDeletingAllRead(true);
    setFeedbackMsg(null);
    try {
      const count = await onDeleteReadNotifications();
      setFeedbackMsg(
        count > 0
          ? `${count} notification(s) déjà lue(s) supprimée(s).`
          : 'Aucune notification déjà lue à supprimer.'
      );
    } finally {
      setDeletingAllRead(false);
    }
  };

  const handleDeleteOneRead = async (n: MemberNotification) => {
    if (!n.isRead) return;
    setDeletingId(n.id);
    setFeedbackMsg(null);
    try {
      await onDeleteReadNotification(n.id);
      setFeedbackMsg('Notification déjà lue supprimée.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-brand-grey">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-green inline-flex items-center gap-1.5 mb-1">
            <Bell size={14} />
            Centre de notifications membre
          </span>
          <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
            Notifications ({notifications.length})
          </h2>
          <p className="text-xs text-brand-navy/60 mt-1 tabular-nums">
            <strong className="text-brand-navy">{unreadCount}</strong> non lue{unreadCount > 1 ? 's' : ''} ·{' '}
            <strong className="text-brand-navy">{readCount}</strong> déjà lue{readCount > 1 ? 's' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unreadCount > 0 && (
            <Button
              type="button"
              onClick={handleReadAll}
              disabled={markingAll}
              variant="outline"
              size="sm"
              className="rounded-xl text-xs font-bold shrink-0"
            >
              <CheckCheck size={14} className="mr-1.5" />
              Tout marquer comme lu
            </Button>
          )}
          <Button
            type="button"
            onClick={handleDeleteAllRead}
            disabled={deletingAllRead || readCount === 0}
            variant="outline"
            size="sm"
            className="rounded-xl text-xs font-bold text-red-600 border-red-200 hover:bg-red-50 shrink-0 disabled:opacity-45"
          >
            <Trash2 size={14} className="mr-1.5" />
            Supprimer les déjà lues ({readCount})
          </Button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Category & Filter Bar */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-brand-navy text-white'
                  : 'bg-brand-grey/60 text-brand-navy/75 hover:bg-brand-grey'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-navy/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une notification..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-brand-grey/50 border border-brand-grey text-xs text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
            />
          </div>

          <select
            value={readFilter}
            onChange={(e) => setReadFilter(e.target.value as 'all' | 'unread' | 'read')}
            className="px-3 py-2 rounded-xl bg-brand-grey/50 border border-brand-grey text-xs font-semibold text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
          >
            <option value="all">Statut : Toutes</option>
            <option value="unread">Non lues uniquement ({unreadCount})</option>
            <option value="read">Déjà lues</option>
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Date de début"
            className="px-3 py-2 rounded-xl bg-brand-grey/50 border border-brand-grey text-xs text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Date de fin"
            className="px-3 py-2 rounded-xl bg-brand-grey/50 border border-brand-grey text-xs text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
          />
        </div>
      </div>

      {/* Notifications List */}
      {filtered.length === 0 ? (
        <div className="py-12 px-4 rounded-2xl bg-brand-grey/35 border border-dashed border-brand-grey text-center space-y-2">
          <Bell size={28} className="text-brand-navy/25 mx-auto" />
          <p className="text-xs font-bold text-brand-navy/70">
            Aucune notification ne correspond à vos filtres.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((n) => {
            const cat = inferNotificationCategory(n);
            const categoryLabel =
              CATEGORY_OPTIONS.find((c) => c.id === cat)?.label || 'Information';

            return (
              <div
                key={n.id}
                className={`p-4 rounded-2xl border text-xs transition-colors ${
                  n.isRead
                    ? 'bg-brand-grey/30 border-brand-grey text-brand-navy/80'
                    : 'bg-emerald-50/55 border-emerald-200 border-l-2 border-l-brand-green text-brand-navy'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5">{getNotificationIcon(n)}</div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm font-extrabold text-brand-navy">
                          {n.title}
                        </strong>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55">
                          · {categoryLabel}
                        </span>
                        {!n.isRead && (
                          <span className="inline-block w-2 h-2 rounded-full bg-brand-green" title="Non lue" />
                        )}
                      </div>
                      <p className="leading-relaxed text-brand-navy/85">{n.message}</p>
                      <div className="text-[11px] text-brand-navy/50 font-mono tabular-nums pt-0.5">
                        {new Date(n.createdAt).toLocaleString('fr-FR', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
                    <button
                      type="button"
                      disabled={togglingId === n.id || deletingId === n.id}
                      onClick={() => handleToggle(n)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-brand-grey bg-white text-[11px] font-bold text-brand-navy hover:border-brand-green disabled:opacity-50"
                    >
                      <MailOpen size={12} />
                      {n.isRead ? 'Marquer comme non lu' : 'Marquer comme lu'}
                    </button>

                    {n.isRead && (
                      <button
                        type="button"
                        disabled={deletingId === n.id}
                        onClick={() => handleDeleteOneRead(n)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-200 bg-white text-[11px] font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                        title="Supprimer cette notification déjà lue"
                      >
                        <Trash2 size={12} />
                        Supprimer
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
