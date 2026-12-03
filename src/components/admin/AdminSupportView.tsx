import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import {
  supportService,
  SupportTicket,
  SupportMessage,
  TicketStatus,
  SupportPriority,
  SUPPORT_CATEGORIES,
  DOCS_SUPPORT_CATEGORIES,
  FAQ_CATEGORIES,
  FaqItem,
  SupportAttachment,
  EncodedAttachmentInput,
  readFileAsSupportAttachment,
  CommunicationSettings,
  DEFAULT_COMMUNICATION_SETTINGS,
} from '../../lib/supportService';
import { adminService } from '../../lib/adminService';
import { Button } from '../ui/Button';
import {
  MessageSquare,
  Search,
  Clock,
  CheckCircle2,
  AlertCircle,
  Lock,
  Unlock,
  X,
  Send,
  Phone,
  User,
  ShieldCheck,
  Loader2,
  Save,
  Settings,
  Tag,
  RefreshCw,
  Paperclip,
  Download,
  FileText,
  StickyNote,
  AlertTriangle,
  BookOpen,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Edit3,
  Eye,
  EyeOff,
  Receipt,
} from 'lucide-react';

type AdminSupportTab = 'tickets' | 'faq';

const STATUS_META: Record<TicketStatus, { label: string; badgeClass: string }> = {
  new: {
    label: 'Nouvelle demande',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  pending: {
    label: 'En attente',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  in_progress: {
    label: 'En cours de traitement',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
  },
  answered: {
    label: 'Réponse envoyée',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-300',
  },
  resolved: {
    label: 'Résolue',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-300',
  },
  closed: {
    label: 'Fermée',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

const PRIORITY_META: Record<SupportPriority, { label: string; badgeClass: string }> = {
  urgent: {
    label: 'Urgente',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
  },
  normal: {
    label: 'Normale',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  low: {
    label: 'Faible',
    badgeClass: 'bg-slate-50 text-slate-500 border-slate-200',
  },
};

export const AdminSupportView: React.FC = () => {
  const { user, profile } = useAuth();
  const adminEmail = user?.email || 'petitsandrino1@gmail.com';
  const adminName = profile?.full_name || 'Administration SANDRINO';

  const [activeTab, setActiveTab] = useState<AdminSupportTab>('tickets');

  // Tickets state
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [ticketMessages, setTicketMessages] = useState<SupportMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'untreated' | TicketStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | SupportPriority>('all');

  // Reply & internal notes
  const [replyText, setReplyText] = useState('');
  const [replyAttachment, setReplyAttachment] = useState<EncodedAttachmentInput | null>(null);
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const replyFileInputRef = useRef<HTMLInputElement | null>(null);

  // Attachment download
  const [downloadingAttId, setDownloadingAttId] = useState<string | null>(null);

  // FAQ Admin CRUD
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [loadingFaqs, setLoadingFaqs] = useState(false);
  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);
  const [faqCategory, setFaqCategory] = useState<string>(FAQ_CATEGORIES[0]);
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [faqPublished, setFaqPublished] = useState(true);
  const [savingFaq, setSavingFaq] = useState(false);

  // Communication Settings
  const [settings, setSettings] = useState<CommunicationSettings>(DEFAULT_COMMUNICATION_SETTINGS);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [tempWhatsapp, setTempWhatsapp] = useState(DEFAULT_COMMUNICATION_SETTINGS.whatsappNumber);
  const [tempEmail, setTempEmail] = useState(DEFAULT_COMMUNICATION_SETTINGS.supportEmail);
  const [tempWhatsappEnabled, setTempWhatsappEnabled] = useState(
    DEFAULT_COMMUNICATION_SETTINGS.whatsappEnabled
  );
  const [tempCategories, setTempCategories] = useState<string[]>(
    DEFAULT_COMMUNICATION_SETTINGS.categories
  );
  const [newCategoryInput, setNewCategoryInput] = useState('');

  const loadData = async () => {
    setLoading(true);
    setLoadingFaqs(true);
    try {
      const [ticketsRes, commSettings, faqItems] = await Promise.all([
        supportService.getAllTicketsAdmin(adminEmail),
        supportService.getSettings(),
        supportService.getAdminFaqs(adminEmail),
      ]);
      setTickets(ticketsRes.tickets);
      setSettings(commSettings);
      setFaqs(faqItems);

      setTempWhatsapp(commSettings.whatsappNumber);
      setTempEmail(commSettings.supportEmail);
      setTempWhatsappEnabled(commSettings.whatsappEnabled);
      setTempCategories(
        commSettings.categories?.length ? commSettings.categories : DOCS_SUPPORT_CATEGORIES
      );

      if (selectedTicket) {
        const updatedSelected = ticketsRes.tickets.find((t) => t.id === selectedTicket.id);
        if (updatedSelected) {
          setSelectedTicket(updatedSelected);
        }
      }
    } catch (err: any) {
      setActionError(err?.message || 'Erreur lors du chargement du support.');
    } finally {
      setLoading(false);
      setLoadingFaqs(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [adminEmail]);

  useEffect(() => {
    if (actionSuccess) {
      const t = setTimeout(() => setActionSuccess(null), 4000);
      return () => clearTimeout(t);
    }
  }, [actionSuccess]);

  const handleSelectTicket = async (ticket: SupportTicket) => {
    setSelectedTicket(ticket);
    setLoadingMessages(true);
    setActionError(null);
    try {
      const msgs = await supportService.getTicketMessages(ticket.id, { adminEmail });
      setTicketMessages(msgs);
    } catch (err: any) {
      setActionError(err?.message || 'Erreur lors du chargement de la conversation.');
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleReplyFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const encoded = await readFileAsSupportAttachment(file);
      setReplyAttachment(encoded);
      setActionError(null);
    } catch (err: any) {
      setActionError(err?.message || 'Pièce jointe refusée.');
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadAttachment = async (att: SupportAttachment) => {
    setDownloadingAttId(att.id);
    setActionError(null);
    try {
      await supportService.downloadProtectedAttachment(att.id, att.fileName, { adminEmail });
    } catch (err: any) {
      setActionError(err?.message || 'Impossible de télécharger ce fichier.');
    } finally {
      setDownloadingAttId(null);
    }
  };

  const handleSendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !user) return;
    if (!replyText.trim() && !replyAttachment) return;

    setIsSendingReply(true);
    setActionError(null);

    try {
      const { ticket: updatedTicket, message: msg } = await supportService.replyToTicket({
        ticketId: selectedTicket.id,
        ticketNumber: selectedTicket.ticketNumber,
        senderRole: 'admin',
        senderName: adminName,
        senderId: user.id,
        adminEmail,
        message: replyText.trim() || '(Pièce jointe transmise)',
        attachment: replyAttachment,
        targetUserId: selectedTicket.userId,
        ticketSubject: selectedTicket.subject,
      });

      adminService.logAudit({
        action: `Réponse au ticket ${selectedTicket.ticketNumber}`,
        target_type: 'support_ticket',
        target_id: selectedTicket.id,
        admin_id: user.id,
        admin_email: adminEmail,
        details: { ticketNumber: selectedTicket.ticketNumber, subject: selectedTicket.subject },
      });

      setTicketMessages((prev) => [...prev, msg]);
      setReplyText('');
      setReplyAttachment(null);
      setSelectedTicket(updatedTicket);
      setTickets((prev) =>
        prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t))
      );
      setActionSuccess(
        `Réponse transmise (${selectedTicket.senderEmail}). Le membre a été notifié.`
      );
    } catch (err: any) {
      setActionError(err?.message || "Erreur lors de l'envoi de la réponse.");
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleUpdateTicket = async (patch: {
    status?: TicketStatus;
    priority?: SupportPriority;
  }) => {
    if (!selectedTicket || !user) return;
    setActionError(null);
    try {
      const updated = await supportService.updateTicketAdmin(
        selectedTicket.id,
        adminEmail,
        patch
      );

      adminService.logAudit({
        action: `Mise à jour ticket ${selectedTicket.ticketNumber}`,
        target_type: 'support_ticket',
        target_id: selectedTicket.id,
        admin_id: user.id,
        admin_email: adminEmail,
        details: patch,
      });

      setSelectedTicket(updated);
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setActionSuccess('Demande mise à jour avec succès.');
    } catch (err: any) {
      setActionError(err?.message || 'Impossible de mettre à jour la demande.');
    }
  };

  const handleAddInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !noteInput.trim()) return;
    setSavingNote(true);
    setActionError(null);
    try {
      const createdNote = await supportService.addInternalNote(
        selectedTicket.id,
        adminEmail,
        adminName,
        noteInput.trim()
      );
      const updatedTicket: SupportTicket = {
        ...selectedTicket,
        internalNotes: [...(selectedTicket.internalNotes || []), createdNote],
      };
      setSelectedTicket(updatedTicket);
      setTickets((prev) =>
        prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t))
      );
      setNoteInput('');
      setActionSuccess('Note interne enregistrée (invisible pour le membre).');
    } catch (err: any) {
      setActionError(err?.message || "Impossible d'ajouter la note interne.");
    } finally {
      setSavingNote(false);
    }
  };

  const persistCategoriesNow = async (nextCategories: string[], labelMessage: string) => {
    if (!user) return;
    setTempCategories(nextCategories);
    setSavingSettings(true);
    try {
      const updated = await supportService.updateSettings(
        {
          whatsappNumber: tempWhatsapp.trim() || settings.whatsappNumber,
          whatsappEnabled: tempWhatsappEnabled,
          supportEmail: tempEmail.trim() || settings.supportEmail || 'contact@sandrino.tg',
          categories: nextCategories.length > 0 ? nextCategories : DOCS_SUPPORT_CATEGORIES,
        },
        { id: user.id, email: adminEmail }
      );
      setSettings(updated);
      setTempCategories(updated.categories || nextCategories);
      setActionSuccess(labelMessage);
    } catch (err: any) {
      setActionError(err?.message || "Erreur d'enregistrement automatique des catégories.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingSettings(true);
    try {
      const cleanCategories = tempCategories.map((c) => c.trim()).filter(Boolean);
      const updated = await supportService.updateSettings(
        {
          whatsappNumber: tempWhatsapp.trim(),
          whatsappEnabled: tempWhatsappEnabled,
          supportEmail: tempEmail.trim() || 'contact@sandrino.tg',
          categories: cleanCategories.length > 0 ? cleanCategories : DOCS_SUPPORT_CATEGORIES,
        },
        { id: user.id, email: adminEmail }
      );
      setSettings(updated);
      setShowSettingsModal(false);
      setActionSuccess('Paramètres de communication enregistrés.');
    } catch (err: any) {
      setActionError(err?.message || "Erreur d'enregistrement des paramètres.");
    } finally {
      setSavingSettings(false);
    }
  };

  // FAQ CRUD handlers
  const resetFaqForm = () => {
    setEditingFaqId(null);
    setFaqCategory(FAQ_CATEGORIES[0]);
    setFaqQuestion('');
    setFaqAnswer('');
    setFaqPublished(true);
  };

  const handleEditFaq = (item: FaqItem) => {
    setEditingFaqId(item.id);
    setFaqCategory(item.category);
    setFaqQuestion(item.question);
    setFaqAnswer(item.answer);
    setFaqPublished(item.isPublished);
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!faqQuestion.trim() || !faqAnswer.trim()) return;
    setSavingFaq(true);
    setActionError(null);
    try {
      await supportService.saveAdminFaq(adminEmail, {
        id: editingFaqId || undefined,
        category: faqCategory,
        question: faqQuestion.trim(),
        answer: faqAnswer.trim(),
        isPublished: faqPublished,
      });
      const updatedFaqs = await supportService.getAdminFaqs(adminEmail);
      setFaqs(updatedFaqs);
      resetFaqForm();
      setActionSuccess(editingFaqId ? 'Question FAQ mise à jour.' : 'Question FAQ ajoutée.');
    } catch (err: any) {
      setActionError(err?.message || "Impossible d'enregistrer la question FAQ.");
    } finally {
      setSavingFaq(false);
    }
  };

  const handleToggleFaqPublish = async (item: FaqItem) => {
    try {
      await supportService.saveAdminFaq(adminEmail, {
        id: item.id,
        category: item.category,
        question: item.question,
        answer: item.answer,
        sortOrder: item.sortOrder,
        isPublished: !item.isPublished,
      });
      const updatedFaqs = await supportService.getAdminFaqs(adminEmail);
      setFaqs(updatedFaqs);
    } catch (err: any) {
      setActionError(err?.message || 'Impossible de modifier la visibilité.');
    }
  };

  const handleDeleteFaq = async (faqId: string) => {
    try {
      await supportService.deleteAdminFaq(adminEmail, faqId);
      setFaqs((prev) => prev.filter((f) => f.id !== faqId));
      if (editingFaqId === faqId) resetFaqForm();
      setActionSuccess('Question FAQ supprimée.');
    } catch (err: any) {
      setActionError(err?.message || 'Impossible de supprimer la question FAQ.');
    }
  };

  const handleMoveFaq = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= faqs.length) return;
    const reordered = [...faqs];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setFaqs(reordered);
    try {
      const saved = await supportService.reorderAdminFaqs(
        adminEmail,
        reordered.map((f) => f.id)
      );
      setFaqs(saved);
    } catch (err: any) {
      setActionError(err?.message || "Impossible de réorganiser la FAQ.");
    }
  };

  const availableCategories = useMemo(() => {
    const set = new Set<string>([
      ...DOCS_SUPPORT_CATEGORIES,
      ...SUPPORT_CATEGORIES,
      ...(settings.categories || []),
    ]);
    tickets.forEach((t) => {
      if (t.category) set.add(t.category);
    });
    return Array.from(set);
  }, [settings.categories, tickets]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets
      .filter((t) => {
        const matchesSearch =
          !q ||
          t.ticketNumber.toLowerCase().includes(q) ||
          t.senderName.toLowerCase().includes(q) ||
          t.senderEmail.toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q) ||
          (t.transactionRef && t.transactionRef.toLowerCase().includes(q)) ||
          (t.orderId && t.orderId.toLowerCase().includes(q));

        const matchesStatus =
          statusFilter === 'all'
            ? true
            : statusFilter === 'untreated'
            ? t.status === 'new' || t.status === 'pending' || t.status === 'in_progress'
            : t.status === statusFilter;

        const matchesCategory = categoryFilter === 'all' || t.category === categoryFilter;
        const matchesPriority = priorityFilter === 'all' || (t.priority || 'normal') === priorityFilter;

        return matchesSearch && matchesStatus && matchesCategory && matchesPriority;
      })
      .sort((a, b) => {
        const pRank = (p?: SupportPriority) => (p === 'urgent' ? 0 : p === 'normal' ? 1 : 2);
        const diff = pRank(a.priority) - pRank(b.priority);
        if (diff !== 0) return diff;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [tickets, searchQuery, statusFilter, categoryFilter, priorityFilter]);

  const counts = useMemo(() => {
    const untreated = tickets.filter(
      (t) => t.status === 'new' || t.status === 'pending' || t.status === 'in_progress'
    ).length;
    const urgent = tickets.filter(
      (t) => t.priority === 'urgent' && t.status !== 'closed' && t.status !== 'resolved'
    ).length;
    const resolvedOrClosed = tickets.filter(
      (t) => t.status === 'resolved' || t.status === 'closed'
    ).length;
    return {
      total: tickets.length,
      untreated,
      urgent,
      resolvedOrClosed,
    };
  }, [tickets]);

  const renderStatusBadge = (status: TicketStatus) => {
    const meta = STATUS_META[status] || STATUS_META.new;
    return (
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold border whitespace-nowrap ${meta.badgeClass}`}
      >
        {meta.label}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {actionSuccess && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
          <button type="button" onClick={() => setActionSuccess(null)}>
            <X size={14} />
          </button>
        </motion.div>
      )}

      {actionError && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>{actionError}</span>
          </div>
          <button type="button" onClick={() => setActionError(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Top Header */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-brand-grey shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight">
            Support DOCS &amp; Réclamations
          </h2>
          <p className="text-xs text-brand-navy/60 mt-1">
            Traitez les demandes des membres, gérez les priorités, ajoutez des notes internes et administrez la FAQ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            onClick={() => setShowSettingsModal(true)}
            variant="outline"
            size="sm"
            className="rounded-xl text-xs font-bold whitespace-nowrap"
          >
            <Settings size={14} className="mr-1.5" />
            Paramètres WhatsApp &amp; E-mail
          </Button>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-brand-navy bg-brand-grey hover:bg-brand-grey/80 transition-colors whitespace-nowrap"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Actualiser
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-brand-grey shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab('tickets')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
            activeTab === 'tickets'
              ? 'bg-brand-navy text-white'
              : 'text-brand-navy/70 hover:bg-brand-grey/60'
          }`}
        >
          <MessageSquare size={14} />
          Demandes &amp; Réclamations ({counts.untreated} non traitées)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('faq')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
            activeTab === 'faq'
              ? 'bg-brand-navy text-white'
              : 'text-brand-navy/70 hover:bg-brand-grey/60'
          }`}
        >
          <BookOpen size={14} />
          Gestion de la FAQ ({faqs.length})
        </button>
      </div>

      {/* TAB 1: TICKETS */}
      {activeTab === 'tickets' && (
        <>
          {/* Metric Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setPriorityFilter('all');
              }}
              className={`text-left p-5 rounded-3xl border transition-all ${
                statusFilter === 'all' && priorityFilter === 'all'
                  ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
                  : 'bg-white text-brand-navy border-brand-grey hover:bg-brand-grey/30'
              }`}
            >
              <span className="text-[11px] font-bold uppercase tracking-wider opacity-75 block">
                Total Demandes
              </span>
              <div className="text-2xl font-black mt-1 tabular-nums">{counts.total}</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter('untreated');
                setPriorityFilter('all');
              }}
              className={`text-left p-5 rounded-3xl border transition-all ${
                statusFilter === 'untreated'
                  ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                  : 'bg-white text-brand-navy border-amber-200 hover:bg-amber-50/40'
              }`}
            >
              <span
                className={`text-[11px] font-bold uppercase tracking-wider block ${
                  statusFilter === 'untreated' ? 'text-white/90' : 'text-amber-700'
                }`}
              >
                Non traitées
              </span>
              <div className="text-2xl font-black mt-1 tabular-nums">{counts.untreated}</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setPriorityFilter('urgent');
              }}
              className={`text-left p-5 rounded-3xl border transition-all ${
                priorityFilter === 'urgent'
                  ? 'bg-red-600 text-white border-red-600 shadow-sm'
                  : 'bg-white text-brand-navy border-red-200 hover:bg-red-50/40'
              }`}
            >
              <span
                className={`text-[11px] font-bold uppercase tracking-wider block ${
                  priorityFilter === 'urgent' ? 'text-white/90' : 'text-red-700'
                }`}
              >
                Urgentes actives
              </span>
              <div className="text-2xl font-black mt-1 tabular-nums">{counts.urgent}</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter('resolved');
                setPriorityFilter('all');
              }}
              className={`text-left p-5 rounded-3xl border transition-all ${
                statusFilter === 'resolved'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  : 'bg-white text-brand-navy border-emerald-200 hover:bg-emerald-50/40'
              }`}
            >
              <span
                className={`text-[11px] font-bold uppercase tracking-wider block ${
                  statusFilter === 'resolved' ? 'text-white/90' : 'text-emerald-700'
                }`}
              >
                Résolues / Fermées
              </span>
              <div className="text-2xl font-black mt-1 tabular-nums">
                {counts.resolvedOrClosed}
              </div>
            </button>
          </div>

          {/* Main Split View */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left List */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white p-4 rounded-3xl border border-brand-grey shadow-sm space-y-3">
                <div className="relative">
                  <Search size={14} className="absolute left-3.5 top-3 text-brand-navy/40" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher ticket, membre, e-mail, transaction..."
                    className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-brand-grey border border-brand-grey text-xs text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="px-2.5 py-2 rounded-xl bg-brand-grey border border-brand-grey text-[11px] font-semibold text-brand-navy focus:bg-white focus:outline-none"
                  >
                    <option value="all">Catégories</option>
                    {availableCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as 'all' | 'untreated' | TicketStatus)
                    }
                    className="px-2.5 py-2 rounded-xl bg-brand-grey border border-brand-grey text-[11px] font-semibold text-brand-navy focus:bg-white focus:outline-none"
                  >
                    <option value="all">Tous statuts</option>
                    <option value="untreated">Non traitées</option>
                    <option value="new">Nouvelle demande</option>
                    <option value="pending">En attente</option>
                    <option value="in_progress">En cours</option>
                    <option value="answered">Réponse envoyée</option>
                    <option value="resolved">Résolue</option>
                    <option value="closed">Fermée</option>
                  </select>

                  <select
                    value={priorityFilter}
                    onChange={(e) =>
                      setPriorityFilter(e.target.value as 'all' | SupportPriority)
                    }
                    className="px-2.5 py-2 rounded-xl bg-brand-grey border border-brand-grey text-[11px] font-semibold text-brand-navy focus:bg-white focus:outline-none"
                  >
                    <option value="all">Priorités</option>
                    <option value="urgent">Urgente</option>
                    <option value="normal">Normale</option>
                    <option value="low">Faible</option>
                  </select>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-brand-grey shadow-sm p-3 max-h-[680px] overflow-y-auto space-y-2">
                {loading ? (
                  <div className="text-center py-12">
                    <Loader2 size={24} className="animate-spin text-brand-green mx-auto mb-2" />
                    <p className="text-xs text-brand-navy/60">Chargement des demandes...</p>
                  </div>
                ) : filteredTickets.length === 0 ? (
                  <div className="text-center py-12 px-4 text-xs text-brand-navy/55">
                    Aucune demande trouvée avec ces filtres.
                  </div>
                ) : (
                  filteredTickets.map((ticket) => {
                    const isSelected = selectedTicket?.id === ticket.id;
                    const isUrgent = ticket.priority === 'urgent';
                    return (
                      <div
                        key={ticket.id}
                        onClick={() => handleSelectTicket(ticket)}
                        className={`p-4 rounded-2xl cursor-pointer transition-all border ${
                          isSelected
                            ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
                            : isUrgent
                            ? 'bg-red-50/40 border-red-200 hover:bg-red-50 text-brand-navy'
                            : 'bg-white border-brand-grey hover:bg-brand-grey/40 text-brand-navy'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                          <span
                            className={`font-mono text-[10px] font-bold tabular-nums ${
                              isSelected ? 'text-brand-green' : 'text-brand-navy/65'
                            }`}
                          >
                            {ticket.ticketNumber}
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {isUrgent && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-black uppercase">
                                <AlertTriangle size={9} />
                                Urgent
                              </span>
                            )}
                            {renderStatusBadge(ticket.status)}
                          </div>
                        </div>

                        <h4
                          className={`text-xs font-bold line-clamp-1 ${
                            isSelected ? 'text-white' : 'text-brand-navy'
                          }`}
                        >
                          {ticket.subject}
                        </h4>

                        <div
                          className={`text-[11px] mt-1 flex items-center justify-between gap-2 ${
                            isSelected ? 'text-white/75' : 'text-brand-navy/55'
                          }`}
                        >
                          <span className="truncate">
                            {ticket.senderName} · {ticket.category}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {new Date(ticket.updatedAt).toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                            })}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Detail Panel */}
            <div className="lg:col-span-7">
              {selectedTicket ? (
                <div className="bg-white rounded-3xl border border-brand-grey shadow-sm overflow-hidden flex flex-col">
                  {/* Ticket Header & Controls */}
                  <div className="p-5 sm:p-6 bg-brand-grey/40 border-b border-brand-grey space-y-4">
                    <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-brand-navy tabular-nums">
                            {selectedTicket.ticketNumber}
                          </span>
                          {renderStatusBadge(selectedTicket.status)}
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              PRIORITY_META[selectedTicket.priority || 'normal'].badgeClass
                            }`}
                          >
                            Priorité : {PRIORITY_META[selectedTicket.priority || 'normal'].label}
                          </span>
                          <span className="text-xs text-brand-navy/75 font-medium">
                            · {selectedTicket.category}
                          </span>
                        </div>
                        <h3 className="text-base sm:text-lg font-bold text-brand-navy mt-1.5">
                          {selectedTicket.subject}
                        </h3>
                      </div>

                      {/* Controls: Status, Priority, Close/Reopen */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          value={selectedTicket.status}
                          onChange={(e) =>
                            handleUpdateTicket({ status: e.target.value as TicketStatus })
                          }
                          aria-label="Statut de la demande"
                          className="px-3 py-1.5 rounded-xl bg-white border border-brand-grey text-xs font-bold text-brand-navy focus:outline-none"
                        >
                          <option value="new">Nouvelle demande</option>
                          <option value="pending">En attente</option>
                          <option value="in_progress">En cours de traitement</option>
                          <option value="answered">Réponse envoyée</option>
                          <option value="resolved">Résolue</option>
                          <option value="closed">Fermée</option>
                        </select>

                        <select
                          value={selectedTicket.priority || 'normal'}
                          onChange={(e) =>
                            handleUpdateTicket({
                              priority: e.target.value as SupportPriority,
                            })
                          }
                          aria-label="Priorité de la demande"
                          className="px-3 py-1.5 rounded-xl bg-white border border-brand-grey text-xs font-bold text-brand-navy focus:outline-none"
                        >
                          <option value="low">Priorité : Faible</option>
                          <option value="normal">Priorité : Normale</option>
                          <option value="urgent">Priorité : Urgente</option>
                        </select>

                        {selectedTicket.status === 'closed' ? (
                          <button
                            type="button"
                            onClick={() => handleUpdateTicket({ status: 'in_progress' })}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 whitespace-nowrap"
                          >
                            <Unlock size={12} />
                            Rouvrir
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleUpdateTicket({ status: 'closed' })}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-700 text-white text-xs font-bold hover:bg-slate-800 whitespace-nowrap"
                          >
                            <Lock size={12} />
                            Clôturer
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Member Info & Transaction Ref */}
                    <div className="p-3.5 bg-white rounded-2xl border border-brand-grey flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-brand-grey flex items-center justify-center text-brand-navy shrink-0">
                          <User size={14} />
                        </div>
                        <div>
                          <div className="font-bold text-brand-navy">
                            {selectedTicket.senderName}
                            {selectedTicket.userId ? (
                              <span className="ml-2 font-mono text-[10px] font-normal text-brand-navy/50">
                                ID: {selectedTicket.userId}
                              </span>
                            ) : (
                              <span className="ml-2 text-[10px] text-amber-700">Visiteur</span>
                            )}
                          </div>
                          <a
                            href={`mailto:${selectedTicket.senderEmail}`}
                            className="text-[11px] text-brand-green hover:underline"
                          >
                            {selectedTicket.senderEmail}
                          </a>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-brand-navy/65 tabular-nums">
                        {selectedTicket.senderPhone && (
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Phone size={12} />
                            {selectedTicket.senderPhone}
                          </span>
                        )}
                        {selectedTicket.transactionRef && (
                          <span className="inline-flex items-center gap-1 font-mono text-brand-navy font-semibold">
                            <Receipt size={12} />
                            {selectedTicket.transactionRef}
                          </span>
                        )}
                        <span>
                          Créée le{' '}
                          {new Date(selectedTicket.createdAt).toLocaleDateString('fr-FR', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>

                    {/* Ticket Attachments */}
                    {selectedTicket.attachments && selectedTicket.attachments.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-brand-navy/60">
                          Pièces jointes :
                        </span>
                        {selectedTicket.attachments.map((att) => (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => handleDownloadAttachment(att)}
                            disabled={downloadingAttId === att.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-brand-grey text-xs font-semibold text-brand-navy hover:border-brand-green hover:text-brand-green"
                          >
                            {downloadingAttId === att.id ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Download size={12} />
                            )}
                            <span className="max-w-[200px] truncate">{att.fileName}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Conversation Thread */}
                  <div className="p-5 sm:p-6 space-y-4 max-h-[380px] overflow-y-auto bg-brand-white/40">
                    {loadingMessages ? (
                      <div className="text-center py-10">
                        <Loader2 size={24} className="animate-spin text-brand-green mx-auto mb-2" />
                        <p className="text-xs text-brand-navy/60">Chargement des échanges...</p>
                      </div>
                    ) : ticketMessages.length === 0 ? (
                      <div className="text-center py-8 text-xs text-brand-navy/50">
                        Aucun message enregistré.
                      </div>
                    ) : (
                      ticketMessages.map((msg) => {
                        const isAdmin = msg.senderRole === 'admin';
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}
                          >
                            <div className="flex items-center gap-2 mb-1 text-[11px]">
                              {isAdmin ? (
                                <>
                                  <span className="text-brand-navy/40 tabular-nums">
                                    {new Date(msg.createdAt).toLocaleString('fr-FR', {
                                      day: '2-digit',
                                      month: '2-digit',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                  <span className="inline-flex items-center gap-1 font-bold text-brand-green">
                                    <ShieldCheck size={13} />
                                    {msg.senderName}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="font-bold text-brand-navy">
                                    {msg.senderName}
                                  </span>
                                  <span className="text-brand-navy/40 tabular-nums">
                                    {new Date(msg.createdAt).toLocaleString('fr-FR', {
                                      day: '2-digit',
                                      month: '2-digit',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </>
                              )}
                            </div>

                            <div
                              className={`max-w-xl p-4 rounded-2xl text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                                isAdmin
                                  ? 'bg-[#0B1730] text-white rounded-tr-sm shadow-sm'
                                  : 'bg-white border border-brand-grey text-brand-navy rounded-tl-sm shadow-sm'
                              }`}
                            >
                              {msg.message}
                              {msg.attachments && msg.attachments.length > 0 && (
                                <div className="mt-2.5 pt-2 border-t border-current/15 flex flex-wrap gap-2">
                                  {msg.attachments.map((att) => (
                                    <button
                                      key={att.id}
                                      type="button"
                                      onClick={() => handleDownloadAttachment(att)}
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                                        isAdmin
                                          ? 'bg-white/15 text-white hover:bg-white/25'
                                          : 'bg-brand-grey text-brand-navy hover:bg-brand-green hover:text-white'
                                      }`}
                                    >
                                      <Download size={12} />
                                      <span className="max-w-[180px] truncate">{att.fileName}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Admin Public Reply Form */}
                  <div className="p-5 bg-white border-t border-brand-grey">
                    <form onSubmit={handleSendAdminReply} className="space-y-3">
                      <textarea
                        rows={3}
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={`Répondre officiellement à ${selectedTicket.senderName}...`}
                        className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-xs sm:text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none resize-y"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <input
                            ref={replyFileInputRef}
                            type="file"
                            accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.doc,.docx"
                            onChange={handleReplyFilePick}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => replyFileInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-grey text-xs font-semibold text-brand-navy hover:bg-brand-grey/80 whitespace-nowrap"
                          >
                            <Paperclip size={13} />
                            Joindre un fichier
                          </button>
                          {replyAttachment && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800">
                              <FileText size={12} />
                              <span className="max-w-[160px] truncate">
                                {replyAttachment.fileName}
                              </span>
                              <button
                                type="button"
                                onClick={() => setReplyAttachment(null)}
                                className="hover:text-red-600"
                              >
                                <X size={12} />
                              </button>
                            </span>
                          )}
                        </div>

                        <Button
                          type="submit"
                          disabled={isSendingReply || (!replyText.trim() && !replyAttachment)}
                          variant="primary"
                          size="sm"
                          className="rounded-xl text-xs font-bold whitespace-nowrap"
                        >
                          {isSendingReply ? (
                            <>
                              <Loader2 size={14} className="animate-spin mr-1.5" />
                              Envoi...
                            </>
                          ) : (
                            <>
                              <Send size={14} className="mr-1.5" />
                              Envoyer la réponse
                            </>
                          )}
                        </Button>
                      </div>
                    </form>
                  </div>

                  {/* Admin-Only Internal Notes Section */}
                  <div className="p-5 bg-amber-50/50 border-t border-amber-200/80 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-900">
                        <StickyNote size={14} className="text-amber-700" />
                        Notes internes (Admin uniquement — invisibles pour le membre)
                      </span>
                      <span className="text-[11px] text-amber-800/75 tabular-nums">
                        {selectedTicket.internalNotes?.length || 0} note(s)
                      </span>
                    </div>

                    {selectedTicket.internalNotes && selectedTicket.internalNotes.length > 0 && (
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {selectedTicket.internalNotes.map((note) => (
                          <div
                            key={note.id}
                            className="p-3 rounded-xl bg-white border border-amber-200 text-xs text-brand-navy"
                          >
                            <div className="flex items-center justify-between text-[10px] text-amber-900/70 mb-1 font-semibold">
                              <span>{note.authorName}</span>
                              <span className="tabular-nums">
                                {new Date(note.createdAt).toLocaleString('fr-FR', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <p className="whitespace-pre-wrap">{note.content}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={handleAddInternalNote} className="flex gap-2">
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Ajouter une note interne de suivi..."
                        className="flex-grow px-3.5 py-2 rounded-xl bg-white border border-amber-300 text-xs text-brand-navy focus:outline-none focus:border-amber-500"
                      />
                      <Button
                        type="submit"
                        disabled={savingNote || !noteInput.trim()}
                        variant="outline"
                        size="sm"
                        className="rounded-xl text-xs font-bold whitespace-nowrap bg-white border-amber-300 text-amber-900 hover:bg-amber-100"
                      >
                        {savingNote ? 'Ajout...' : 'Ajouter note'}
                      </Button>
                    </form>
                  </div>
                </div>
              ) : (
                <div className="h-[680px] bg-white rounded-3xl border border-dashed border-brand-grey flex flex-col items-center justify-center p-8 text-center text-brand-navy/45">
                  <MessageSquare size={46} className="mb-3 text-brand-navy/20" />
                  <h3 className="text-base font-bold text-brand-navy mb-1">
                    Sélectionnez une demande
                  </h3>
                  <p className="text-xs text-brand-navy/60 max-w-sm">
                    Consultez les échanges, téléchargez les justificatifs, ajustez la priorité ou ajoutez des notes internes.
                  </p>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* TAB 2: FAQ MANAGEMENT */}
      {activeTab === 'faq' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Add / Edit FAQ Form */}
          <div className="lg:col-span-5 bg-white p-6 rounded-3xl border border-brand-grey shadow-sm h-fit">
            <div className="flex items-center justify-between pb-3 border-b border-brand-grey mb-5">
              <h3 className="text-base font-black uppercase text-brand-navy">
                {editingFaqId ? 'Modifier la question' : 'Ajouter une question FAQ'}
              </h3>
              {editingFaqId && (
                <button
                  type="button"
                  onClick={resetFaqForm}
                  className="text-xs font-bold text-brand-navy/60 hover:text-brand-navy"
                >
                  Annuler édition
                </button>
              )}
            </div>

            <form onSubmit={handleSaveFaq} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                  Catégorie FAQ
                </label>
                <select
                  value={faqCategory}
                  onChange={(e) => setFaqCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey border border-brand-grey text-xs text-brand-navy focus:bg-white focus:outline-none"
                >
                  {FAQ_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                  Question
                </label>
                <input
                  type="text"
                  value={faqQuestion}
                  onChange={(e) => setFaqQuestion(e.target.value)}
                  placeholder="Ex: Comment exporter mon document en PDF ?"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey border border-brand-grey text-xs text-brand-navy focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                  Réponse détaillée
                </label>
                <textarea
                  rows={5}
                  value={faqAnswer}
                  onChange={(e) => setFaqAnswer(e.target.value)}
                  placeholder="Expliquez clairement la procédure aux membres..."
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey border border-brand-grey text-xs text-brand-navy focus:bg-white focus:outline-none resize-y"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-brand-navy cursor-pointer">
                <input
                  type="checkbox"
                  checked={faqPublished}
                  onChange={(e) => setFaqPublished(e.target.checked)}
                  className="rounded border-brand-grey text-brand-green focus:ring-brand-green"
                />
                Publiée et visible dans l&apos;espace membre
              </label>

              <Button
                type="submit"
                disabled={savingFaq || !faqQuestion.trim() || !faqAnswer.trim()}
                variant="primary"
                size="sm"
                className="w-full rounded-xl text-xs font-bold"
              >
                {savingFaq ? (
                  <Loader2 size={14} className="animate-spin mr-1.5" />
                ) : (
                  <Plus size={14} className="mr-1.5" />
                )}
                {editingFaqId ? 'Enregistrer les modifications' : 'Ajouter à la FAQ'}
              </Button>
            </form>
          </div>

          {/* FAQ List */}
          <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
            <h3 className="text-base font-black uppercase text-brand-navy">
              Questions configurées ({faqs.length})
            </h3>

            {loadingFaqs ? (
              <div className="text-center py-12">
                <Loader2 size={24} className="animate-spin text-brand-green mx-auto" />
              </div>
            ) : faqs.length === 0 ? (
              <p className="text-xs text-brand-navy/60 py-8 text-center">
                Aucune question FAQ enregistrée.
              </p>
            ) : (
              <div className="space-y-3">
                {faqs.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`p-4 rounded-2xl border ${
                      item.isPublished
                        ? 'border-brand-grey bg-white'
                        : 'border-slate-200 bg-slate-50 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-brand-green">
                            {item.category}
                          </span>
                          {!item.isPublished && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                              Masquée
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-brand-navy">{item.question}</h4>
                        <p className="text-xs text-brand-navy/70 whitespace-pre-line">
                          {item.answer}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveFaq(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg text-brand-navy/60 hover:bg-brand-grey disabled:opacity-30"
                          title="Monter"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveFaq(idx, 1)}
                          disabled={idx === faqs.length - 1}
                          className="p-1.5 rounded-lg text-brand-navy/60 hover:bg-brand-grey disabled:opacity-30"
                          title="Descendre"
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleFaqPublish(item)}
                          className="p-1.5 rounded-lg text-brand-navy/60 hover:bg-brand-grey"
                          title={item.isPublished ? 'Masquer' : 'Publier'}
                        >
                          {item.isPublished ? <Eye size={14} /> : <EyeOff size={14} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditFaq(item)}
                          className="p-1.5 rounded-lg text-brand-navy/60 hover:bg-brand-grey"
                          title="Modifier"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteFaq(item.id)}
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50"
                          title="Supprimer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: COMMUNICATION & WHATSAPP SETTINGS */}
      <AnimatePresence>
        {showSettingsModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-brand-grey max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-4 border-b border-brand-grey mb-6">
                <div>
                  <h3 className="text-lg font-black uppercase text-brand-navy tracking-tight">
                    Paramètres de communication
                  </h3>
                  <p className="text-xs text-brand-navy/60 mt-0.5">
                    Configurez le numéro WhatsApp officiel et l&apos;e-mail de contact.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="p-2 text-brand-navy/40 hover:text-brand-navy rounded-xl hover:bg-brand-grey"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveSettings} className="space-y-5">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                    Numéro WhatsApp configuré
                  </label>
                  <input
                    type="text"
                    value={tempWhatsapp}
                    onChange={(e) => setTempWhatsapp(e.target.value)}
                    placeholder="+228..."
                    className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-xs sm:text-sm text-brand-navy font-mono focus:bg-white focus:border-brand-green focus:outline-none"
                  />
                  <p className="text-[11px] text-brand-navy/55 mt-1">
                    Laissez vide ou désactivez l&apos;option ci-dessous pour masquer le bouton WhatsApp aux membres.
                  </p>
                </div>

                <div className="flex items-center justify-between p-4 bg-brand-grey rounded-2xl">
                  <div>
                    <div className="text-xs font-bold text-brand-navy">Bouton WhatsApp actif</div>
                    <p className="text-[11px] text-brand-navy/60">
                      Afficher le contact direct WhatsApp aux membres
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tempWhatsappEnabled}
                      onChange={(e) => setTempWhatsappEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-green" />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                    Adresse e-mail du support
                  </label>
                  <input
                    type="email"
                    value={tempEmail}
                    onChange={(e) => setTempEmail(e.target.value)}
                    required
                    className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-xs sm:text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-brand-grey">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70">
                      Catégories proposées
                    </label>
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={() =>
                        void persistCategoriesNow(
                          DOCS_SUPPORT_CATEGORIES,
                          'Catégories DOCS par défaut enregistrées.'
                        )
                      }
                      className="text-[10px] font-bold text-brand-green hover:underline"
                    >
                      Catégories DOCS par défaut
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {tempCategories.map((cat) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-brand-grey text-xs font-medium text-brand-navy"
                      >
                        <Tag size={11} className="text-brand-green" />
                        {cat}
                        {tempCategories.length > 1 && (
                          <button
                            type="button"
                            disabled={savingSettings}
                            onClick={() => {
                              const nextCats = tempCategories.filter((c) => c !== cat);
                              void persistCategoriesNow(
                                nextCats,
                                `Catégorie « ${cat} » supprimée et enregistrée.`
                              );
                            }}
                            aria-label={`Supprimer ${cat}`}
                            className="text-brand-navy/45 hover:text-red-500"
                          >
                            <X size={11} />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={newCategoryInput}
                      onChange={(e) => setNewCategoryInput(e.target.value)}
                      placeholder="Ajouter une catégorie..."
                      className="flex-grow px-3 py-2 rounded-xl bg-brand-grey border border-brand-grey text-xs text-brand-navy focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={() => {
                        const v = newCategoryInput.trim();
                        if (v && !tempCategories.includes(v)) {
                          const nextCats = [...tempCategories, v];
                          setNewCategoryInput('');
                          void persistCategoriesNow(
                            nextCats,
                            `Catégorie « ${v} » ajoutée et enregistrée.`
                          );
                        } else {
                          setNewCategoryInput('');
                        }
                      }}
                      className="px-3 py-2 rounded-xl bg-brand-navy text-white text-xs font-bold"
                    >
                      Ajouter
                    </button>
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowSettingsModal(false)}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-brand-navy/70 hover:bg-brand-grey"
                  >
                    Annuler
                  </button>
                  <Button
                    type="submit"
                    disabled={savingSettings}
                    variant="primary"
                    size="sm"
                    className="rounded-xl text-xs font-bold"
                  >
                    {savingSettings ? (
                      <>
                        <Loader2 size={14} className="animate-spin mr-1.5" />
                        Enregistrement...
                      </>
                    ) : (
                      <>
                        <Save size={14} className="mr-1.5" />
                        Enregistrer
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
