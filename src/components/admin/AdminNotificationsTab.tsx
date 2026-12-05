import React, { useEffect, useMemo, useState } from 'react';
import { adminService } from '../../lib/adminService';
import {
  AdminNotification,
  AdminNotificationType,
  DEFAULT_NOTIFICATION_SETTINGS,
  NotificationSettings,
} from '../../types/sandrino';
import { Button } from '../ui/Button';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Megaphone,
  Sliders,
  MailCheck,
  MailOpen,
  ShieldAlert,
  Trash2,
} from 'lucide-react';

interface AdminNotificationsTabProps {
  adminEmail: string;
  onUnreadCountChange?: (count: number) => void;
}

const ADMIN_NOTIF_TYPE_LABELS: Record<AdminNotificationType, string> = {
  payment_submitted: 'Paiements soumis',
  member_registered: 'Nouveaux membres',
  renewal_requested: 'Renouvellements',
  payment_rejected: 'Paiements refusés',
  subscription_expiring: 'Expirations',
  doc_generation_error: 'Erreurs IA',
  support_ticket: 'Assistance',
  referral_registered: 'Parrainages inscrits',
  referral_reward_granted: 'Récompenses parrainage',
  referral_fraud_alert: 'Alertes fraude parrainage',
  loyalty_reward_granted: 'Récompenses fidélité',
  affiliate_application: 'Demandes affiliation',
  affiliate_withdrawal_requested: 'Demandes de retrait affilié',
};

export const AdminNotificationsTab: React.FC<AdminNotificationsTabProps> = ({
  adminEmail,
  onUnreadCountChange,
}) => {
  const [items, setItems] = useState<AdminNotification[]>([]);
  const [settings, setSettings] = useState<NotificationSettings>({
    ...DEFAULT_NOTIFICATION_SETTINGS,
  });
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [deletingAllRead, setDeletingAllRead] = useState(false);

  const [typeFilter, setTypeFilter] = useState<'all' | AdminNotificationType>('all');
  const [onlyUnread, setOnlyUnread] = useState(false);

  const [announceTitle, setAnnounceTitle] = useState('');
  const [announceMessage, setAnnounceMessage] = useState('');

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [notifRes, settingsRes] = await Promise.all([
        adminService.getAdminNotifications(adminEmail),
        adminService.getNotificationSettings(adminEmail),
      ]);
      setItems(notifRes.items);
      setSettings(settingsRes);
      onUnreadCountChange?.(notifRes.unreadCount);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de charger les notifications administratives.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [adminEmail]);

  const unreadCount = useMemo(() => items.filter((n) => !n.isRead).length, [items]);
  const readCount = useMemo(() => items.filter((n) => n.isRead).length, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((n) => {
      if (typeFilter !== 'all' && n.type !== typeFilter) return false;
      if (onlyUnread && n.isRead) return false;
      return true;
    });
  }, [items, typeFilter, onlyUnread]);

  const handleToggleRead = async (notif: AdminNotification) => {
    setTogglingId(notif.id);
    setErrorMsg(null);
    try {
      const res = await adminService.toggleAdminNotificationRead(
        adminEmail,
        notif.id,
        !notif.isRead
      );
      setItems((prev) =>
        prev.map((item) => (item.id === notif.id ? res.notification : item))
      );
      onUnreadCountChange?.(res.unreadCount);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la mise à jour de la notification.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    setErrorMsg(null);
    try {
      await adminService.markAllAdminNotificationsRead(adminEmail);
      setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
      onUnreadCountChange?.(0);
      setSuccessMsg('Toutes les notifications administratives ont été marquées comme lues.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de tout marquer comme lu.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDeleteAllRead = async () => {
    if (readCount === 0) return;
    setDeletingAllRead(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await adminService.deleteReadAdminNotifications(adminEmail);
      setItems(res.items);
      onUnreadCountChange?.(res.unreadCount);
      setSuccessMsg(
        `${res.deletedCount} notification(s) déjà lue(s) supprimée(s) du centre administrateur.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de supprimer les notifications déjà lues.');
    } finally {
      setDeletingAllRead(false);
    }
  };

  const handleDeleteOneRead = async (notif: AdminNotification) => {
    if (!notif.isRead) return;
    setDeletingId(notif.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await adminService.deleteReadAdminNotificationById(adminEmail, notif.id);
      setItems((prev) => prev.filter((item) => item.id !== notif.id));
      onUnreadCountChange?.(res.unreadCount);
      setSuccessMsg('Notification déjà lue supprimée.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de supprimer cette notification.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearAllNotifications = async () => {
    if (items.length === 0) return;
    setDeletingAllRead(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await adminService.clearAllAdminNotifications(adminEmail);
      setItems([]);
      onUnreadCountChange?.(0);
      setSuccessMsg(`${res.deletedCount} notification(s) supprimée(s).`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de vider les notifications.');
    } finally {
      setDeletingAllRead(false);
    }
  };

  const handleBroadcastFeature = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!announceTitle.trim() || !announceMessage.trim()) {
      setErrorMsg("Veuillez renseigner un titre et un message pour l'annonce.");
      return;
    }

    setSendingBroadcast(true);
    try {
      const sentCount = await adminService.broadcastFeatureAnnouncement(
        adminEmail,
        announceTitle.trim(),
        announceMessage.trim()
      );
      setAnnounceTitle('');
      setAnnounceMessage('');
      if (sentCount > 0) {
        setSuccessMsg(
          `Annonce diffusée à ${sentCount} compte(s) membre(s) dans leur centre de notifications.`
        );
      } else {
        setSuccessMsg(
          "Annonce enregistrée mais aucun membre destinataire actif trouvé ou les annonces membres sont désactivées dans les paramètres."
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur lors de la diffusion de l'annonce.");
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await adminService.updateNotificationSettings(adminEmail, {
        ...settings,
        externalPaidSmsOrEmailEnabled: false,
      });
      setSettings(updated);
      setSuccessMsg('Paramètres de notifications enregistrés.');
    } catch (err: any) {
      setErrorMsg(err?.message || "Impossible d'enregistrer les paramètres.");
    } finally {
      setSavingSettings(false);
    }
  };

  const updateFlag = (key: keyof NotificationSettings, value: boolean) => {
    setSettings((prev) => ({ ...prev, [key]: value, externalPaidSmsOrEmailEnabled: false }));
  };

  return (
    <div className="space-y-8">
      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2.5">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-center gap-2.5">
          <AlertCircle size={16} className="text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 1. CENTRE DE NOTIFICATIONS ADMINISTRATEUR */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight flex items-center gap-2.5">
              <Bell size={22} className="text-brand-green shrink-0" />
              Centre de notifications administrateur
            </h2>
            <p className="text-xs text-brand-navy/60 mt-1 tabular-nums">
              {unreadCount} alerte(s) non lue(s) sur {items.length} notification(s) enregistrée(s).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyUnread((v) => !v)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap shrink-0 ${
                onlyUnread
                  ? 'bg-brand-navy text-white border-brand-navy'
                  : 'bg-brand-grey/60 text-brand-navy border-brand-grey hover:bg-brand-grey'
              }`}
            >
              {onlyUnread ? 'Afficher toutes' : `Non lues uniquement (${unreadCount})`}
            </button>
            <Button
              type="button"
              onClick={handleMarkAllRead}
              disabled={markingAll || unreadCount === 0}
              variant="outline"
              size="sm"
              className="rounded-xl text-xs whitespace-nowrap shrink-0"
            >
              {markingAll ? (
                <Loader2 size={14} className="animate-spin mr-1.5" />
              ) : (
                <CheckCheck size={14} className="mr-1.5 text-brand-green" />
              )}
              Tout marquer comme lu
            </Button>
            <Button
              type="button"
              onClick={handleDeleteAllRead}
              disabled={deletingAllRead || readCount === 0}
              variant="outline"
              size="sm"
              className="rounded-xl text-xs font-bold text-red-600 border-red-200 hover:bg-red-50 whitespace-nowrap shrink-0 disabled:opacity-45"
            >
              {deletingAllRead ? (
                <Loader2 size={14} className="animate-spin mr-1.5" />
              ) : (
                <Trash2 size={14} className="mr-1.5" />
              )}
              Supprimer les déjà lues ({readCount})
            </Button>
            <Button
              type="button"
              onClick={handleClearAllNotifications}
              disabled={deletingAllRead || items.length === 0}
              variant="outline"
              size="sm"
              className="rounded-xl text-xs font-bold text-red-700 border-red-300 bg-red-50/60 hover:bg-red-100 whitespace-nowrap shrink-0 disabled:opacity-45"
            >
              <Trash2 size={14} className="mr-1.5" />
              Tout vider ({items.length})
            </Button>
          </div>
        </div>

        {/* Filtres par catégorie d'alerte */}
        <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-brand-grey">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              typeFilter === 'all'
                ? 'bg-brand-navy text-white'
                : 'bg-brand-grey/50 text-brand-navy/70 hover:text-brand-navy'
            }`}
          >
            Toutes ({items.length})
          </button>
          {(Object.keys(ADMIN_NOTIF_TYPE_LABELS) as AdminNotificationType[]).map((t) => {
            const count = items.filter((n) => n.type === t).length;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  typeFilter === t
                    ? 'bg-brand-navy text-white'
                    : 'bg-brand-grey/50 text-brand-navy/70 hover:text-brand-navy'
                }`}
              >
                {ADMIN_NOTIF_TYPE_LABELS[t]} ({count})
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center text-xs text-brand-navy/60 gap-2">
            <Loader2 size={18} className="animate-spin text-brand-green" />
            Chargement des alertes administrateur...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-2xl bg-slate-50 border border-dashed border-brand-grey">
            <Bell size={28} className="mx-auto text-brand-navy/25 mb-2" />
            <p className="text-xs font-bold text-brand-navy">Aucune notification correspondante</p>
            <p className="text-xs text-brand-navy/55 mt-1">
              Les événements réels (paiements, inscriptions, support, expirations, erreurs IA) s&apos;afficheront ici.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-brand-grey border border-brand-grey rounded-2xl overflow-hidden">
            {filteredItems.map((notif) => (
              <div
                key={notif.id}
                className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 transition-colors ${
                  notif.isRead ? 'bg-white' : 'bg-emerald-50/40'
                }`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-brand-navy/55">
                    <span className="font-bold text-brand-navy/80">
                      {ADMIN_NOTIF_TYPE_LABELS[notif.type] || notif.type}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(notif.createdAt).toLocaleString('fr-FR')}
                    </span>
                    {!notif.isRead && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-bold text-brand-green">Non lue</span>
                      </>
                    )}
                  </div>
                  <h3 className="text-sm font-extrabold text-brand-navy">{notif.title}</h3>
                  <p className="text-xs text-brand-navy/75 leading-relaxed">{notif.message}</p>
                  {(notif.targetUserName || notif.targetUserEmail || notif.referenceId) && (
                    <div className="text-[11px] text-brand-navy/55 flex flex-wrap items-center gap-2 pt-0.5">
                      {notif.targetUserName && <span>Membre : {notif.targetUserName}</span>}
                      {notif.targetUserEmail && (
                        <>
                          {notif.targetUserName && <span aria-hidden="true">·</span>}
                          <span>{notif.targetUserEmail}</span>
                        </>
                      )}
                      {notif.referenceId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">Réf. {notif.referenceId}</span>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="shrink-0 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={togglingId === notif.id || deletingId === notif.id}
                    onClick={() => handleToggleRead(notif)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-brand-grey bg-white hover:bg-brand-grey/50 text-xs font-bold text-brand-navy transition-colors whitespace-nowrap shrink-0"
                  >
                    {togglingId === notif.id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : notif.isRead ? (
                      <MailOpen size={13} className="text-brand-navy/60" />
                    ) : (
                      <MailCheck size={13} className="text-brand-green" />
                    )}
                    {notif.isRead ? 'Marquer comme non lu' : 'Marquer comme lu'}
                  </button>

                  {notif.isRead && (
                    <button
                      type="button"
                      disabled={deletingId === notif.id}
                      onClick={() => handleDeleteOneRead(notif)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-xs font-bold text-red-600 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                      title="Supprimer cette notification déjà lue"
                    >
                      {deletingId === notif.id ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Trash2 size={13} />
                      )}
                      Supprimer
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. DIFFUSER UNE NOUVEAUTÉ SANDRINO DOCS */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
        <div>
          <h3 className="text-lg sm:text-xl font-black text-brand-navy uppercase tracking-tight flex items-center gap-2">
            <Megaphone size={20} className="text-brand-green shrink-0" />
            Diffuser une nouveauté SANDRINO DOCS
          </h3>
          <p className="text-xs text-brand-navy/60 mt-1">
            Informez tous les membres inscrits d&apos;une nouvelle fonctionnalité ou mise à jour directement dans leur centre de notifications.
          </p>
        </div>

        <form onSubmit={handleBroadcastFeature} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-brand-navy/75 mb-1.5">
              Titre de l&apos;annonce *
            </label>
            <input
              type="text"
              required
              value={announceTitle}
              onChange={(e) => setAnnounceTitle(e.target.value)}
              placeholder="Ex : Nouveau modèle de Business Plan disponible dans SANDRINO DOCS"
              className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-green"
            />
          </div>
          <div>
            <label className="block font-bold text-brand-navy/75 mb-1.5">
              Contenu de la nouveauté *
            </label>
            <textarea
              rows={3}
              required
              value={announceMessage}
              onChange={(e) => setAnnounceMessage(e.target.value)}
              placeholder="Décrivez brièvement l'amélioration disponible pour vos membres..."
              className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-green"
            />
          </div>
          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={sendingBroadcast}
              variant="secondary"
              size="sm"
              className="rounded-xl text-xs font-bold whitespace-nowrap shrink-0"
            >
              {sendingBroadcast ? (
                <>
                  <Loader2 size={14} className="animate-spin mr-1.5" />
                  Diffusion en cours...
                </>
              ) : (
                <>
                  <Megaphone size={14} className="mr-1.5" />
                  Publier l&apos;annonce aux membres
                </>
              )}
            </Button>
          </div>
        </form>
      </div>

      {/* 3. PARAMÈTRES DES NOTIFICATIONS */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6 text-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-brand-grey">
          <div>
            <h3 className="text-lg sm:text-xl font-black text-brand-navy uppercase tracking-tight flex items-center gap-2">
              <Sliders size={20} className="text-brand-green shrink-0" />
              Paramètres des notifications
            </h3>
            <p className="text-xs text-brand-navy/60 mt-1">
              Activez ou désactivez chaque famille d&apos;alertes internes et les seuils d&apos;expiration.
            </p>
          </div>
          <Button
            type="submit"
            disabled={savingSettings}
            variant="primary"
            size="sm"
            className="rounded-xl text-xs font-bold whitespace-nowrap shrink-0"
          >
            {savingSettings ? (
              <>
                <Loader2 size={14} className="animate-spin mr-1.5" />
                Enregistrement...
              </>
            ) : (
              'Enregistrer les paramètres'
            )}
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Colonne Membres */}
          <div className="space-y-3">
            <h4 className="font-black text-brand-navy uppercase tracking-wide text-xs">
              Notifications membres
            </h4>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.memberPaymentsEnabled}
                onChange={(e) => updateFlag('memberPaymentsEnabled', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Paiements (confirmations &amp; refus)</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.memberSubscriptionsEnabled}
                onChange={(e) => updateFlag('memberSubscriptionsEnabled', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Abonnements (activation &amp; expiration)</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.memberCreditsEnabled}
                onChange={(e) => updateFlag('memberCreditsEnabled', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Crédits (ajouts &amp; consommations)</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.memberDocumentsEnabled}
                onChange={(e) => updateFlag('memberDocumentsEnabled', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Documents (création &amp; échec IA)</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.memberAnnouncementsEnabled}
                onChange={(e) => updateFlag('memberAnnouncementsEnabled', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Nouveautés SANDRINO DOCS</span>
            </label>
          </div>

          {/* Colonne Admin */}
          <div className="space-y-3">
            <h4 className="font-black text-brand-navy uppercase tracking-wide text-xs">
              Notifications administrateur
            </h4>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.adminPaymentsEnabled}
                onChange={(e) => updateFlag('adminPaymentsEnabled', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Soumissions &amp; refus de paiement</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.adminRegistrationsEnabled}
                onChange={(e) => updateFlag('adminRegistrationsEnabled', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Nouvelles inscriptions membres</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.adminRenewalsEnabled}
                onChange={(e) => updateFlag('adminRenewalsEnabled', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Demandes de renouvellement</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.adminExpirationsEnabled}
                onChange={(e) => updateFlag('adminExpirationsEnabled', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Abonnements proches de l&apos;expiration</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.adminGenerationErrorsEnabled}
                onChange={(e) => updateFlag('adminGenerationErrorsEnabled', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Erreurs techniques de génération IA</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.adminSupportEnabled}
                onChange={(e) => updateFlag('adminSupportEnabled', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Nouveaux messages / tickets d&apos;assistance</span>
            </label>
          </div>

          {/* Colonne Seuils */}
          <div className="space-y-3">
            <h4 className="font-black text-brand-navy uppercase tracking-wide text-xs">
              Seuils d&apos;alerte automatiques
            </h4>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.expiryAlert7Days}
                onChange={(e) => updateFlag('expiryAlert7Days', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Rappel J-7 avant expiration</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.expiryAlert3Days}
                onChange={(e) => updateFlag('expiryAlert3Days', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Rappel J-3 avant expiration</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.expiryAlertSameDay}
                onChange={(e) => updateFlag('expiryAlertSameDay', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Rappel le jour même &amp; à expiration</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-brand-navy/85">
              <input
                type="checkbox"
                checked={settings.exhaustedCreditsAlert}
                onChange={(e) => updateFlag('exhaustedCreditsAlert', e.target.checked)}
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>Alerte lorsque les crédits atteignent 0</span>
            </label>

            <div className="mt-4 p-3.5 rounded-2xl bg-slate-50 border border-brand-grey flex items-start gap-2.5 text-[11px] text-brand-navy/70">
              <ShieldAlert size={15} className="text-brand-navy shrink-0 mt-0.5" />
              <span>
                Envoi externe payant (API SMS / passerelle payante) désactivé : toutes les alertes fonctionnent en interne sans coût supplémentaire ni clé API requise.
              </span>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
