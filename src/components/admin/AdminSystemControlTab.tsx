import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileText,
  HardDrive,
  Loader2,
  Mail,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import { Button } from '../ui/Button';

interface ServiceProbeStatus {
  id: string;
  label: string;
  status: 'operational' | 'needs_config' | 'degraded' | 'unavailable';
  summary: string;
  details: string;
}

interface SystemErrorEntry {
  id: string;
  category: string;
  severity: 'warning' | 'error' | 'critical';
  source: string;
  errorCode?: string;
  message: string;
  userId?: string;
  details?: string;
  createdAt: string;
}

interface SystemHealthAuditPayload {
  checkedAt: string;
  environmentMode: 'production' | 'development';
  appUrl: string;
  services: ServiceProbeStatus[];
  operationalFeatures: string[];
  needsConfiguration: string[];
  backupStatus: {
    hasLocalBackups: boolean;
    localBackupCount: number;
    lastBackupAt: string | null;
    lastRestoreAt: string | null;
    recentBackups: Array<{ fileName: string; sizeBytes: number; createdAt: string }>;
    storeFilesPresent: number;
    storeFilesTotal: number;
  };
  recentErrors: SystemErrorEntry[];
  metrics: {
    generatedDocsCount: number;
    totalPaymentsCount: number;
    pendingPaymentsCount: number;
    validatedPaymentsCount: number;
    recentAiErrorsCount: number;
  };
}

interface AdminSystemControlTabProps {
  adminEmail: string;
}

function getServiceIcon(id: string): React.ReactNode {
  switch (id) {
    case 'database':
      return <Database size={18} />;
    case 'ai':
      return <Sparkles size={18} />;
    case 'pdf':
    case 'docx':
      return <FileText size={18} />;
    case 'mobile_money':
      return <ShieldCheck size={18} />;
    case 'email':
      return <Mail size={18} />;
    default:
      return <Server size={18} />;
  }
}

function renderProbeBadge(status: ServiceProbeStatus['status']): React.ReactNode {
  switch (status) {
    case 'operational':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold">
          <CheckCircle2 size={12} />
          Opérationnel
        </span>
      );
    case 'needs_config':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-[11px] font-bold">
          <Wrench size={12} />
          Configuration requise
        </span>
      );
    case 'degraded':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-[11px] font-bold">
          <AlertTriangle size={12} />
          Dégradé
        </span>
      );
    case 'unavailable':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-100 text-red-800 text-[11px] font-bold">
          <AlertCircle size={12} />
          Indisponible
        </span>
      );
  }
}

async function parseJsonResponseSafely<T>(res: Response, fallbackError: string): Promise<T> {
  const rawText = await res.text();
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error(`${fallbackError} (Réponse vide du serveur — HTTP ${res.status}).`);
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    if (
      res.status === 404 ||
      res.status >= 502 ||
      trimmed.startsWith('The page') ||
      trimmed.startsWith('<!DOCTYPE') ||
      trimmed.startsWith('<html')
    ) {
      throw new Error(
        `Le serveur backend (/api) n'a pas répondu correctement (HTTP ${res.status} : « ${trimmed.slice(0, 48)} »). Assurez-vous que l'application tourne bien sur son serveur Node.js (npm start / server.ts) et non sur un hébergement statique seul, ou actualisez si le serveur redémarre.`
      );
    }
    throw new Error(`${fallbackError} (Réponse non JSON — HTTP ${res.status} : « ${trimmed.slice(0, 70)} »).`);
  }
}

export const AdminSystemControlTab: React.FC<AdminSystemControlTabProps> = ({ adminEmail }) => {
  const [audit, setAudit] = useState<SystemHealthAuditPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [clearingErrors, setClearingErrors] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/admin/system/health-audit?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      );
      const data = await parseJsonResponseSafely<{
        ok?: boolean;
        error?: string;
        audit?: SystemHealthAuditPayload;
      }>(res, 'Impossible de charger le contrôle système.');
      if (!res.ok || !data.ok || !data.audit) {
        throw new Error(data.error || 'Impossible de charger le contrôle système.');
      }
      setAudit(data.audit);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la vérification système.');
    } finally {
      setLoading(false);
    }
  }, [adminEmail]);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  const handleDownloadBackup = async () => {
    setDownloadingBackup(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `/api/admin/system/backup?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) {
        const errData = await parseJsonResponseSafely<{ error?: string }>(
          res,
          'Échec du téléchargement de la sauvegarde.'
        );
        throw new Error(errData.error || 'Échec du téléchargement de la sauvegarde.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sandrino-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setSuccessMsg('Sauvegarde complète générée et téléchargée avec contrôle d’intégrité.');
      await loadAudit();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de télécharger la sauvegarde.');
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleRestoreFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoring(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/admin/system/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail,
          snapshot: parsed,
        }),
      });
      const data = await parseJsonResponseSafely<{
        ok?: boolean;
        error?: string;
        restoredCount?: number;
      }>(res, 'Restauration refusée : fichier invalide.');
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Restauration refusée : fichier invalide.');
      }
      setSuccessMsg(
        `Restauration réussie sur disque (${data.restoredCount ?? 0} fichier(s) restaurés). Une sauvegarde de sécurité préalable a été conservée. Redémarrez le serveur Node pour recharger l’ensemble des modules en mémoire.`
      );
      await loadAudit();
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'Le fichier de sauvegarde est invalide ou corrompu.'
      );
    } finally {
      setRestoring(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleClearErrors = async () => {
    setClearingErrors(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/system/errors/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail }),
      });
      const data = await parseJsonResponseSafely<{ ok?: boolean; error?: string }>(
        res,
        'Suppression impossible.'
      );
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Suppression impossible.');
      }
      setSuccessMsg('Journal des erreurs techniques récentes effacé.');
      await loadAudit();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors du nettoyage du journal.');
    } finally {
      setClearingErrors(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-green inline-flex items-center gap-1.5 mb-1">
            <Server size={14} />
            Contrôle final &amp; Mise en production
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight">
            Santé de la plateforme &amp; Sauvegardes
          </h2>
          <p className="text-xs text-brand-navy/65 mt-1">
            Vérification réelle en direct de l&apos;état de chaque service SANDRINO et SANDRINO DOCS.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={loadAudit}
          disabled={loading}
          className="rounded-xl shrink-0"
        >
          {loading ? (
            <Loader2 size={14} className="animate-spin mr-2" />
          ) : (
            <RefreshCw size={14} className="mr-2" />
          )}
          Relancer les tests en direct
        </Button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-start gap-2.5">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-start gap-2.5">
          <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {loading && !audit ? (
        <div className="bg-white p-12 rounded-3xl border border-brand-grey text-center text-sm text-brand-navy/60">
          <Loader2 size={24} className="animate-spin mx-auto text-brand-green mb-3" />
          Exécution des vérifications en direct...
        </div>
      ) : audit ? (
        <>
          {/* État réel des services */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {audit.services.map((srv) => (
              <div
                key={srv.id}
                className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-brand-navy text-white flex items-center justify-center shrink-0">
                      {getServiceIcon(srv.id)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs font-black text-brand-navy uppercase tracking-wide truncate">
                        {srv.label}
                      </h3>
                      <p className="text-xs font-semibold text-brand-navy/80 mt-0.5">
                        {srv.summary}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-brand-grey/70">
                  {renderProbeBadge(srv.status)}
                </div>
                <p className="text-[11px] text-brand-navy/65 leading-relaxed">
                  {srv.details}
                </p>
              </div>
            ))}
          </div>

          {/* Bilan Opérationnel vs Configuration requise */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-brand-navy uppercase tracking-tight flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600" />
                  Fonctionnalités opérationnelles ({audit.operationalFeatures.length})
                </h3>
              </div>
              <ul className="space-y-2 text-xs text-brand-navy/80">
                {audit.operationalFeatures.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-brand-navy uppercase tracking-tight flex items-center gap-2">
                  <Wrench size={16} className="text-amber-600" />
                  À configurer pour la mise en production ({audit.needsConfiguration.length})
                </h3>
              </div>
              {audit.needsConfiguration.length === 0 ? (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
                  Toutes les connexions externes principales et configurations de production sont actives.
                </div>
              ) : (
                <ul className="space-y-2.5 text-xs text-brand-navy/85">
                  {audit.needsConfiguration.map((item) => (
                    <li
                      key={item}
                      className="p-3 rounded-xl bg-amber-50 border border-amber-200/80 flex items-start gap-2"
                    >
                      <AlertTriangle size={14} className="text-amber-700 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="pt-3 border-t border-brand-grey grid grid-cols-2 gap-3 text-[11px] text-brand-navy/70">
                <div>
                  <span className="font-bold block text-brand-navy">Mode serveur</span>
                  {audit.environmentMode === 'production' ? 'Production' : 'Développement'}
                </div>
                <div>
                  <span className="font-bold block text-brand-navy">URL publique (APP_URL)</span>
                  <span className="break-all">{audit.appUrl}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Sauvegarde & Restauration */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-brand-grey">
              <div>
                <h3 className="text-base font-black text-brand-navy uppercase tracking-tight flex items-center gap-2">
                  <HardDrive size={18} className="text-brand-green" />
                  Sauvegarde &amp; Restauration des données
                </h3>
                <p className="text-xs text-brand-navy/65 mt-1">
                  Exportez une archive complète chiffrée par empreinte SHA-256 ou restaurez un état antérieur vérifié.
                  Les sauvegardes automatiques externes nécessitent une planification sur votre hébergeur ou Supabase.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleDownloadBackup}
                  disabled={downloadingBackup}
                  className="rounded-xl text-xs font-bold"
                >
                  {downloadingBackup ? (
                    <Loader2 size={14} className="animate-spin mr-1.5" />
                  ) : (
                    <Download size={14} className="mr-1.5" />
                  )}
                  Télécharger une sauvegarde
                </Button>
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-brand-navy/25 bg-white text-brand-navy text-xs font-bold hover:bg-brand-grey cursor-pointer transition-colors">
                  {restoring ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Upload size={14} />
                  )}
                  <span>Restaurer un fichier .json</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleRestoreFileSelected}
                    disabled={restoring}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-brand-grey/50 border border-brand-grey">
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                  Modules cache initialisés
                </span>
                <div className="text-lg font-black text-brand-navy tabular-nums mt-1">
                  {audit.backupStatus.storeFilesPresent} / {audit.backupStatus.storeFilesTotal}
                </div>
                <p className="text-[11px] text-brand-navy/60 mt-1 leading-snug">
                  Les autres modules se créent automatiquement à la 1ère utilisation (données durables dans Supabase).
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-brand-grey/50 border border-brand-grey">
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                  Dernière sauvegarde manuelle
                </span>
                <div className="text-xs font-bold text-brand-navy mt-1.5 tabular-nums">
                  {audit.backupStatus.lastBackupAt
                    ? new Date(audit.backupStatus.lastBackupAt).toLocaleString('fr-FR')
                    : 'Aucune sauvegarde encore effectuée'}
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-brand-grey/50 border border-brand-grey">
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                  Archives locales serveur
                </span>
                <div className="text-lg font-black text-brand-navy tabular-nums mt-1">
                  {audit.backupStatus.localBackupCount} archive(s)
                </div>
              </div>
            </div>
          </div>

          {/* Journal des erreurs techniques récentes */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-brand-grey">
              <div>
                <h3 className="text-base font-black text-brand-navy uppercase tracking-tight flex items-center gap-2">
                  <AlertTriangle size={18} className="text-amber-600" />
                  Journal des erreurs techniques récentes ({audit.recentErrors.length})
                </h3>
                <p className="text-xs text-brand-navy/60 mt-0.5">
                  Les détails techniques sensibles sont réservés uniquement à l&apos;administration.
                </p>
              </div>
              {audit.recentErrors.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleClearErrors}
                  disabled={clearingErrors}
                  className="rounded-xl text-xs"
                >
                  {clearingErrors ? (
                    <Loader2 size={13} className="animate-spin mr-1.5" />
                  ) : (
                    <Trash2 size={13} className="mr-1.5" />
                  )}
                  Vider le journal
                </Button>
              )}
            </div>

            {audit.recentErrors.length === 0 ? (
              <div className="p-6 rounded-2xl bg-brand-grey/40 text-center text-xs text-brand-navy/60">
                Aucune erreur technique récente enregistrée.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {audit.recentErrors.map((err) => (
                  <div
                    key={err.id}
                    className="p-3.5 rounded-2xl bg-brand-grey/40 border border-brand-grey text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md font-bold uppercase text-[10px] ${
                            err.severity === 'critical'
                              ? 'bg-red-100 text-red-800'
                              : err.severity === 'warning'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {err.category}
                        </span>
                        <span className="font-bold text-brand-navy">{err.source}</span>
                      </div>
                      <span className="text-[11px] text-brand-navy/55 tabular-nums">
                        {new Date(err.createdAt).toLocaleString('fr-FR')}
                      </span>
                    </div>
                    <p className="text-brand-navy/85 font-medium">{err.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
};
