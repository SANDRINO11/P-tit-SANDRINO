import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  supportService,
  SupportTicket,
  SupportMessage,
  SupportCategory,
  SUPPORT_CATEGORIES,
  DOCS_SUPPORT_CATEGORIES,
  FAQ_CATEGORIES,
  FaqItem,
  TicketStatus,
  SupportPriority,
  SupportAttachment,
  EncodedAttachmentInput,
  readFileAsSupportAttachment,
  CommunicationSettings,
  DEFAULT_COMMUNICATION_SETTINGS,
} from '../../lib/supportService';
import { Order } from '../../types/sandrino';
import { Button } from '../ui/Button';
import {
  MessageSquare,
  Plus,
  Send,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  Phone,
  ExternalLink,
  Loader2,
  ArrowLeft,
  Lock,
  HelpCircle,
  Search,
  Paperclip,
  Download,
  FileText,
  AlertTriangle,
  Receipt,
  BookOpen,
} from 'lucide-react';

interface MemberSupportViewProps {
  initialTicketId?: string | null;
  orders?: Order[];
}

type SupportSubTab = 'tickets' | 'new' | 'faq';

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

const PRIORITY_META: Record<SupportPriority, { label: string; className: string }> = {
  urgent: {
    label: 'Urgente',
    className: 'bg-red-50 text-red-700 border-red-200 font-bold',
  },
  normal: {
    label: 'Normale',
    className: 'bg-slate-50 text-slate-600 border-slate-200 font-medium',
  },
  low: {
    label: 'Faible',
    className: 'bg-slate-50 text-slate-500 border-slate-200 font-medium',
  },
};

export const MemberSupportView: React.FC<MemberSupportViewProps> = ({
  initialTicketId,
  orders = [],
}) => {
  const { user, profile } = useAuth();

  // Sub-navigation
  const [subTab, setSubTab] = useState<SupportSubTab>('tickets');

  // Tickets & conversation state
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [ticketMessages, setTicketMessages] = useState<SupportMessage[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // Filters on tickets
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'all' | TicketStatus>('all');

  // New claim / ticket form
  const [newCategory, setNewCategory] = useState<SupportCategory>(DOCS_SUPPORT_CATEGORIES[0]);
  const [newSubject, setNewSubject] = useState('');
  const [newEmail, setNewEmail] = useState(user?.email || '');
  const [newTransactionRef, setNewTransactionRef] = useState('');
  const [newOrderId, setNewOrderId] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [newAttachment, setNewAttachment] = useState<EncodedAttachmentInput | null>(null);
  const [isCreatingTicket, setIsCreatingTicket] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccessMsg, setCreateSuccessMsg] = useState<string | null>(null);
  const newFileInputRef = useRef<HTMLInputElement | null>(null);

  // Reply state
  const [replyText, setReplyText] = useState('');
  const [replyAttachment, setReplyAttachment] = useState<EncodedAttachmentInput | null>(null);
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const replyFileInputRef = useRef<HTMLInputElement | null>(null);

  // Attachment download feedback
  const [downloadingAttId, setDownloadingAttId] = useState<string | null>(null);
  const [attError, setAttError] = useState<string | null>(null);

  // Settings & FAQ state
  const [settings, setSettings] = useState<CommunicationSettings>(DEFAULT_COMMUNICATION_SETTINGS);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [loadingFaqs, setLoadingFaqs] = useState(false);
  const [faqSearch, setFaqSearch] = useState('');
  const [faqCategoryFilter, setFaqCategoryFilter] = useState<string>('all');
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);

  useEffect(() => {
    if (user?.email && !newEmail) {
      setNewEmail(user.email);
    }
  }, [user?.email]);

  const loadTicketsAndSettings = async () => {
    if (!user) return;
    setLoadingTickets(true);
    try {
      const [userTickets, commSettings] = await Promise.all([
        supportService.getMemberTickets(user.id, user.email || undefined),
        supportService.getSettings(),
      ]);
      setTickets(userTickets);
      setSettings(commSettings);

      if (initialTicketId) {
        const found = userTickets.find(
          (t) => t.id === initialTicketId || t.ticketNumber === initialTicketId
        );
        if (found) {
          setSubTab('tickets');
          handleSelectTicket(found);
        }
      }
    } catch (err) {
      console.error('Error loading member support data:', err);
    } finally {
      setLoadingTickets(false);
    }
  };

  const loadFaqs = async () => {
    setLoadingFaqs(true);
    try {
      const items = await supportService.getPublicFaqs();
      setFaqs(items);
      if (items.length > 0 && !openFaqId) {
        setOpenFaqId(items[0].id);
      }
    } catch {
      setFaqs([]);
    } finally {
      setLoadingFaqs(false);
    }
  };

  useEffect(() => {
    loadTicketsAndSettings();
    loadFaqs();
  }, [user]);

  const handleSelectTicket = async (ticket: SupportTicket) => {
    if (!user) return;
    setSelectedTicket(ticket);
    setLoadingMessages(true);
    setReplyError(null);
    setAttError(null);
    try {
      const msgs = await supportService.getTicketMessages(ticket.id, { userId: user.id });
      setTicketMessages(msgs);
    } catch (err: any) {
      setReplyError(err?.message || 'Impossible de charger les messages.');
      setTicketMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleAttachmentPick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'new' | 'reply'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const encoded = await readFileAsSupportAttachment(file);
      if (target === 'new') {
        setCreateError(null);
        setNewAttachment(encoded);
      } else {
        setReplyError(null);
        setReplyAttachment(encoded);
      }
    } catch (err: any) {
      const msg = err?.message || 'Fichier invalide.';
      if (target === 'new') {
        setCreateError(msg);
      } else {
        setReplyError(msg);
      }
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadAttachment = async (att: SupportAttachment) => {
    if (!user) return;
    setDownloadingAttId(att.id);
    setAttError(null);
    try {
      await supportService.downloadProtectedAttachment(att.id, att.fileName, {
        userId: user.id,
      });
    } catch (err: any) {
      setAttError(err?.message || 'Impossible de télécharger ce justificatif.');
    } finally {
      setDownloadingAttId(null);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setCreateError(null);
    setCreateSuccessMsg(null);

    const emailTrimmed = (newEmail || user.email || '').trim();
    if (!emailTrimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      setCreateError('Veuillez saisir une adresse e-mail valide pour le suivi.');
      return;
    }
    if (!newSubject.trim() || newSubject.trim().length < 4) {
      setCreateError("Veuillez préciser l'objet de votre demande (4 caractères minimum).");
      return;
    }
    if (!newMessage.trim() || newMessage.trim().length < 10) {
      setCreateError('Veuillez décrire votre demande en détail (10 caractères minimum).');
      return;
    }

    setIsCreatingTicket(true);
    try {
      const res = await supportService.createTicket({
        senderName: profile?.full_name || user.email?.split('@')[0] || 'Membre SANDRINO',
        senderEmail: emailTrimmed,
        senderPhone: profile?.phone || undefined,
        category: newCategory,
        subject: newSubject.trim(),
        transactionRef: newTransactionRef.trim() || undefined,
        orderId: newOrderId || undefined,
        message: newMessage.trim(),
        userId: user.id,
        attachment: newAttachment,
      });

      setNewSubject('');
      setNewTransactionRef('');
      setNewOrderId('');
      setNewMessage('');
      setNewAttachment(null);
      setCreateSuccessMsg(
        `Votre demande ${res.ticket.ticketNumber} a bien été enregistrée et transmise à l'équipe SANDRINO DOCS.`
      );
      await loadTicketsAndSettings();
      setSubTab('tickets');
      await handleSelectTicket(res.ticket);
    } catch (err: any) {
      setCreateError(err?.message || 'Impossible de créer la demande.');
    } finally {
      setIsCreatingTicket(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !user) return;
    if (!replyText.trim() && !replyAttachment) return;

    setIsSendingReply(true);
    setReplyError(null);

    try {
      const { ticket: updatedTicket, message: msg } = await supportService.replyToTicket({
        ticketId: selectedTicket.id,
        ticketNumber: selectedTicket.ticketNumber,
        senderRole: 'member',
        senderName: profile?.full_name || 'Membre',
        senderId: user.id,
        message: replyText.trim() || '(Pièce jointe transmise)',
        attachment: replyAttachment,
        targetUserId: selectedTicket.userId,
        ticketSubject: selectedTicket.subject,
      });

      setTicketMessages((prev) => [...prev, msg]);
      setReplyText('');
      setReplyAttachment(null);
      setSelectedTicket(updatedTicket);
      setTickets((prev) =>
        prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t))
      );
    } catch (err: any) {
      setReplyError(err?.message || "Erreur lors de l'envoi de votre message.");
    } finally {
      setIsSendingReply(false);
    }
  };

  const availableCategories = useMemo(() => {
    const merged = new Set<string>([
      ...DOCS_SUPPORT_CATEGORIES,
      ...(settings.categories?.length ? settings.categories : SUPPORT_CATEGORIES),
    ]);
    return Array.from(merged);
  }, [settings.categories]);

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      const matchesStatus =
        ticketStatusFilter === 'all' || t.status === ticketStatusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        t.ticketNumber.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.transactionRef && t.transactionRef.toLowerCase().includes(q))
      );
    });
  }, [tickets, ticketSearch, ticketStatusFilter]);

  const faqCategories = useMemo(() => {
    const set = new Set<string>(FAQ_CATEGORIES);
    faqs.forEach((f) => {
      if (f.category) set.add(f.category);
    });
    return Array.from(set);
  }, [faqs]);

  const filteredFaqs = useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    return faqs.filter((item) => {
      const matchesCat =
        faqCategoryFilter === 'all' || item.category === faqCategoryFilter;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [faqs, faqSearch, faqCategoryFilter]);

  const cleanWhatsAppNumber = settings.whatsappNumber.replace(/[^0-9]/g, '');
  const whatsAppUrl = cleanWhatsAppNumber
    ? `https://wa.me/${cleanWhatsAppNumber}?text=${encodeURIComponent(
        `Bonjour SANDRINO, je suis ${
          profile?.full_name || user?.email || 'un membre'
        } et je souhaite contacter l'assistance.`
      )}`
    : '';

  const renderStatusBadge = (status: TicketStatus) => {
    const meta = STATUS_META[status] || STATUS_META.new;
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border whitespace-nowrap ${meta.badgeClass}`}
      >
        {status === 'closed' ? (
          <Lock size={11} />
        ) : status === 'resolved' || status === 'answered' ? (
          <CheckCircle2 size={11} />
        ) : (
          <Clock size={11} />
        )}
        {meta.label}
      </span>
    );
  };

  const renderPriorityBadge = (priority: SupportPriority = 'normal') => {
    const meta = PRIORITY_META[priority] || PRIORITY_META.normal;
    if (priority === 'normal') return null;
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] uppercase tracking-wide border whitespace-nowrap ${meta.className}`}
      >
        {priority === 'urgent' && <AlertTriangle size={10} />}
        {meta.label}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-brand-grey shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-brand-green text-[11px] font-bold uppercase tracking-[0.18em] mb-1.5">
            <ShieldCheck size={14} />
            Centre d&apos;assistance SANDRINO DOCS
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight">
            Assistance et support
          </h2>
          <p className="text-xs sm:text-sm text-brand-navy/65 mt-1 max-w-2xl">
            Soumettez une réclamation, suivez l&apos;avancement de vos demandes avec justificatifs ou consultez la foire aux questions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {settings.whatsappEnabled && whatsAppUrl && (
            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] text-white text-xs font-bold hover:bg-[#20be5c] transition-colors whitespace-nowrap"
            >
              <Phone size={14} />
              Contacter sur WhatsApp
              <ExternalLink size={12} />
            </a>
          )}

          <Button
            onClick={() => {
              setSelectedTicket(null);
              setSubTab('new');
              setCreateError(null);
            }}
            variant="primary"
            size="sm"
            className="rounded-xl text-xs font-bold whitespace-nowrap"
          >
            <Plus size={14} className="mr-1.5" />
            Nouvelle demande
          </Button>
        </div>
      </div>

      {/* Flash Confirmation */}
      {createSuccessMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>{createSuccessMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setCreateSuccessMsg(null)}
            className="text-emerald-700 hover:text-emerald-950"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-brand-grey shadow-sm">
        <button
          type="button"
          onClick={() => setSubTab('tickets')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
            subTab === 'tickets'
              ? 'bg-brand-navy text-white'
              : 'text-brand-navy/70 hover:bg-brand-grey/60'
          }`}
        >
          <MessageSquare size={14} />
          Mes demandes ({tickets.length})
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedTicket(null);
            setSubTab('new');
          }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
            subTab === 'new'
              ? 'bg-brand-navy text-white'
              : 'text-brand-navy/70 hover:bg-brand-grey/60'
          }`}
        >
          <Plus size={14} />
          Nouvelle demande / Réclamation
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedTicket(null);
            setSubTab('faq');
          }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
            subTab === 'faq'
              ? 'bg-brand-navy text-white'
              : 'text-brand-navy/70 hover:bg-brand-grey/60'
          }`}
        >
          <BookOpen size={14} />
          Foire aux questions ({faqs.length})
        </button>
      </div>

      {/* TAB 1: MES DEMANDES & CONVERSATION */}
      {subTab === 'tickets' && (
        <>
          {selectedTicket ? (
            <div className="bg-white rounded-3xl border border-brand-grey shadow-sm overflow-hidden">
              {/* Ticket Detail Header */}
              <div className="p-5 sm:p-6 bg-brand-grey/40 border-b border-brand-grey space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTicket(null);
                        loadTicketsAndSettings();
                      }}
                      className="p-2 rounded-xl bg-white border border-brand-grey text-brand-navy hover:bg-brand-navy hover:text-white transition-colors shrink-0"
                      title="Retour à mes demandes"
                    >
                      <ArrowLeft size={16} />
                    </button>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-brand-navy/70 tabular-nums">
                          {selectedTicket.ticketNumber}
                        </span>
                        {renderStatusBadge(selectedTicket.status)}
                        {renderPriorityBadge(selectedTicket.priority)}
                        <span className="text-xs text-brand-navy/70 font-medium">
                          · {selectedTicket.category}
                        </span>
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-brand-navy mt-1.5">
                        {selectedTicket.subject}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-brand-navy/55 mt-1 tabular-nums">
                        <span>
                          Soumise le{' '}
                          {new Date(selectedTicket.createdAt).toLocaleDateString('fr-FR', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span>
                          · Dernière mise à jour le{' '}
                          {new Date(selectedTicket.updatedAt).toLocaleDateString('fr-FR', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {selectedTicket.transactionRef && (
                          <span className="inline-flex items-center gap-1 font-mono text-brand-navy/80">
                            · Réf. transaction : {selectedTicket.transactionRef}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Protected Ticket-level Attachments */}
                {selectedTicket.attachments && selectedTicket.attachments.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-brand-grey/70">
                    <span className="text-[11px] font-bold text-brand-navy/60 mr-1">
                      Pièces jointes :
                    </span>
                    {selectedTicket.attachments.map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => handleDownloadAttachment(att)}
                        disabled={downloadingAttId === att.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-brand-grey text-xs font-semibold text-brand-navy hover:border-brand-green hover:text-brand-green transition-colors"
                      >
                        {downloadingAttId === att.id ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Download size={13} />
                        )}
                        <span className="max-w-[200px] truncate">{att.fileName}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {attError && (
                <div className="mx-6 mt-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle size={14} />
                  <span>{attError}</span>
                </div>
              )}

              {/* Messages Thread */}
              <div className="p-5 sm:p-7 space-y-5 max-h-[480px] overflow-y-auto bg-brand-white/40">
                {loadingMessages ? (
                  <div className="text-center py-12">
                    <Loader2 size={24} className="animate-spin text-brand-green mx-auto mb-2" />
                    <p className="text-xs text-brand-navy/60">Chargement de la conversation...</p>
                  </div>
                ) : ticketMessages.length === 0 ? (
                  <div className="text-center py-8 text-xs text-brand-navy/50">
                    Aucun message dans cette conversation.
                  </div>
                ) : (
                  ticketMessages.map((msg) => {
                    const isAdmin = msg.senderRole === 'admin';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isAdmin ? 'items-start' : 'items-end'}`}
                      >
                        <div className="flex items-center gap-2 mb-1 text-[11px]">
                          {isAdmin ? (
                            <>
                              <span className="inline-flex items-center gap-1 font-bold text-brand-green">
                                <ShieldCheck size={13} />
                                {msg.senderName || 'Équipe SANDRINO DOCS'}
                              </span>
                              <span className="text-brand-navy/45 tabular-nums">
                                {new Date(msg.createdAt).toLocaleString('fr-FR', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="text-brand-navy/45 tabular-nums">
                                {new Date(msg.createdAt).toLocaleString('fr-FR', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              <span className="font-bold text-brand-navy">
                                Vous ({profile?.full_name || 'Membre'})
                              </span>
                            </>
                          )}
                        </div>

                        <div
                          className={`max-w-2xl p-4 rounded-2xl text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                            isAdmin
                              ? 'bg-[#0B1730] text-white rounded-tl-sm shadow-sm'
                              : 'bg-white border border-brand-grey text-brand-navy rounded-tr-sm shadow-sm'
                          }`}
                        >
                          {msg.message}

                          {msg.attachments && msg.attachments.length > 0 && (
                            <div className="mt-3 pt-2.5 border-t border-current/15 flex flex-wrap gap-2">
                              {msg.attachments.map((att) => (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() => handleDownloadAttachment(att)}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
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

              {/* Member Reply Composer */}
              <div className="p-5 sm:p-6 bg-white border-t border-brand-grey">
                {selectedTicket.status === 'closed' ? (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Lock size={16} className="text-slate-400 shrink-0" />
                      <span>
                        Cette demande est fermée. Si le problème persiste, créez une nouvelle demande.
                      </span>
                    </div>
                    <Button
                      onClick={() => {
                        setSelectedTicket(null);
                        setSubTab('new');
                      }}
                      variant="outline"
                      size="sm"
                      className="rounded-xl text-xs whitespace-nowrap shrink-0"
                    >
                      Nouvelle demande
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={handleSendReply} className="space-y-3">
                    {replyError && (
                      <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs flex items-center gap-2">
                        <AlertCircle size={14} />
                        <span>{replyError}</span>
                      </div>
                    )}

                    <textarea
                      rows={3}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Écrivez votre réponse ou ajoutez une précision..."
                      className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-xs sm:text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none transition-all resize-y"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <input
                          ref={replyFileInputRef}
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.doc,.docx"
                          onChange={(e) => handleAttachmentPick(e, 'reply')}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => replyFileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-grey hover:bg-brand-grey/80 text-xs font-semibold text-brand-navy transition-colors whitespace-nowrap"
                        >
                          <Paperclip size={13} />
                          Joindre un fichier
                        </button>
                        {replyAttachment && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800">
                            <FileText size={12} />
                            <span className="max-w-[160px] truncate">{replyAttachment.fileName}</span>
                            <button
                              type="button"
                              onClick={() => setReplyAttachment(null)}
                              className="text-emerald-700 hover:text-red-600"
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
                            Envoyer ma réponse
                          </>
                        )}
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          ) : (
            /* Tickets List View */
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-brand-navy uppercase tracking-wider">
                    Suivi de mes demandes ({filteredTickets.length})
                  </h3>
                  <p className="text-xs text-brand-navy/55 mt-0.5">
                    Historique privé rattaché exclusivement à votre compte membre.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-2.5 text-brand-navy/40" />
                    <input
                      type="text"
                      value={ticketSearch}
                      onChange={(e) => setTicketSearch(e.target.value)}
                      placeholder="Rechercher n°, sujet..."
                      className="pl-8 pr-3 py-2 rounded-xl bg-brand-grey border border-brand-grey text-xs text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none w-48"
                    />
                  </div>
                  <select
                    value={ticketStatusFilter}
                    onChange={(e) => setTicketStatusFilter(e.target.value as 'all' | TicketStatus)}
                    className="px-3 py-2 rounded-xl bg-brand-grey border border-brand-grey text-xs font-semibold text-brand-navy focus:bg-white focus:outline-none"
                  >
                    <option value="all">Tous les statuts</option>
                    <option value="new">Nouvelle demande</option>
                    <option value="pending">En attente</option>
                    <option value="in_progress">En cours de traitement</option>
                    <option value="answered">Réponse envoyée</option>
                    <option value="resolved">Résolue</option>
                    <option value="closed">Fermée</option>
                  </select>
                </div>
              </div>

              {loadingTickets ? (
                <div className="text-center py-14">
                  <Loader2 size={28} className="animate-spin text-brand-green mx-auto mb-2" />
                  <p className="text-xs text-brand-navy/60">Chargement de vos demandes...</p>
                </div>
              ) : filteredTickets.length === 0 ? (
                <div className="text-center py-14 px-4 border border-dashed border-brand-grey rounded-2xl bg-brand-grey/20">
                  <HelpCircle size={34} className="text-brand-navy/30 mx-auto mb-3" />
                  <h4 className="text-sm font-bold text-brand-navy mb-1">
                    {tickets.length === 0
                      ? "Aucune demande d'assistance pour le moment"
                      : 'Aucune demande ne correspond à votre filtre'}
                  </h4>
                  <p className="text-xs text-brand-navy/60 max-w-md mx-auto mb-5">
                    Soumettez une demande ou consultez notre FAQ pour obtenir une réponse rapide.
                  </p>
                  <Button
                    onClick={() => setSubTab('new')}
                    variant="primary"
                    size="sm"
                    className="rounded-xl text-xs font-bold"
                  >
                    <Plus size={14} className="mr-1.5" />
                    Soumettre une demande
                  </Button>
                </div>
              ) : (
                <div className="divide-y divide-brand-grey">
                  {filteredTickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      onClick={() => handleSelectTicket(ticket)}
                      className="py-4 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-brand-grey/40 px-3 -mx-3 rounded-2xl transition-colors group"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="w-10 h-10 rounded-2xl bg-brand-grey flex items-center justify-center text-brand-navy group-hover:bg-brand-green group-hover:text-white transition-colors shrink-0 mt-0.5">
                          <MessageSquare size={18} />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-[11px] font-bold text-brand-navy/70 tabular-nums">
                              {ticket.ticketNumber}
                            </span>
                            {renderStatusBadge(ticket.status)}
                            {renderPriorityBadge(ticket.priority)}
                            <span className="text-[11px] text-brand-navy/55">
                              · {ticket.category}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-brand-navy group-hover:text-brand-green transition-colors">
                            {ticket.subject}
                          </h4>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-brand-navy/50 tabular-nums">
                            <span>
                              Soumise le{' '}
                              {new Date(ticket.createdAt).toLocaleDateString('fr-FR', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                            <span>
                              · Mise à jour le{' '}
                              {new Date(ticket.updatedAt).toLocaleDateString('fr-FR', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {ticket.transactionRef && (
                              <span className="inline-flex items-center gap-1 font-mono text-brand-navy/70">
                                <Receipt size={11} />
                                {ticket.transactionRef}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                        <span className="text-xs font-bold text-brand-green group-hover:underline inline-flex items-center gap-1 whitespace-nowrap">
                          Ouvrir la discussion
                          <ChevronRight size={14} />
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* TAB 2: FORMULAIRE DE RÉCLAMATION */}
      {subTab === 'new' && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
          <div className="pb-4 border-b border-brand-grey mb-6">
            <h3 className="text-lg font-black uppercase text-brand-navy tracking-tight">
              Formulaire de demande ou réclamation
            </h3>
            <p className="text-xs text-brand-navy/60 mt-1">
              Chaque demande génère automatiquement un numéro unique et est rattachée à votre compte SANDRINO.
            </p>
          </div>

          {createError && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2 mb-5">
              <AlertCircle size={16} className="shrink-0" />
              <span>{createError}</span>
            </div>
          )}

          <form onSubmit={handleCreateTicket} className="space-y-5 max-w-3xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                  Catégorie du problème <span className="text-red-500">*</span>
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as SupportCategory)}
                  className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-xs sm:text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none transition-all"
                >
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                  Adresse e-mail de suivi <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="votre@email.com"
                  required
                  className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-xs sm:text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                Objet de la demande <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="Ex: Crédit non reçu après validation du paiement Mobile Money"
                required
                className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-xs sm:text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none transition-all"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                  Numéro de transaction (si nécessaire)
                </label>
                <input
                  type="text"
                  value={newTransactionRef}
                  onChange={(e) => setNewTransactionRef(e.target.value)}
                  placeholder="Ex: FLOOZ-892341 / TXN-..."
                  className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-xs sm:text-sm text-brand-navy font-mono focus:bg-white focus:border-brand-green focus:outline-none transition-all"
                />
              </div>

              {orders.length > 0 && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                    Commande associée (optionnel)
                  </label>
                  <select
                    value={newOrderId}
                    onChange={(e) => setNewOrderId(e.target.value)}
                    className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-xs sm:text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none transition-all"
                  >
                    <option value="">Aucune commande spécifique</option>
                    {orders.map((ord) => (
                      <option key={ord.id} value={ord.orderNumber}>
                        {ord.orderNumber} — {ord.totalAmount.toLocaleString('fr-FR')} FCFA
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                Description détaillée <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={5}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Décrivez précisément le problème rencontré, le document ou l'abonnement concerné..."
                required
                className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-xs sm:text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none transition-all resize-y"
              />
            </div>

            {/* Protected Proof / Screenshot Upload */}
            <div className="p-4 rounded-2xl bg-brand-grey/50 border border-brand-grey space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70">
                Capture d&apos;écran ou fichier justificatif (optionnel, max 8 Mo)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={newFileInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.doc,.docx"
                  onChange={(e) => handleAttachmentPick(e, 'new')}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => newFileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-brand-grey text-xs font-bold text-brand-navy hover:border-brand-green transition-colors"
                >
                  <Paperclip size={14} />
                  Choisir un fichier (PNG, JPG, PDF, DOCX)
                </button>
                {newAttachment && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                    <FileText size={14} />
                    <span className="max-w-[240px] truncate">{newAttachment.fileName}</span>
                    <button
                      type="button"
                      onClick={() => setNewAttachment(null)}
                      className="text-emerald-700 hover:text-red-600"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSubTab('tickets')}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-brand-navy/70 hover:bg-brand-grey transition-colors"
              >
                Annuler
              </button>
              <Button
                type="submit"
                disabled={isCreatingTicket}
                variant="primary"
                size="sm"
                className="rounded-xl text-xs font-bold whitespace-nowrap"
              >
                {isCreatingTicket ? (
                  <>
                    <Loader2 size={14} className="animate-spin mr-1.5" />
                    Enregistrement...
                  </>
                ) : (
                  <>
                    <Send size={14} className="mr-1.5" />
                    Soumettre ma réclamation
                  </>
                )}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: FOIRE AUX QUESTIONS (FAQ) */}
      {subTab === 'faq' && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-black uppercase text-brand-navy tracking-tight">
                Foire aux questions — SANDRINO DOCS
              </h3>
              <p className="text-xs text-brand-navy/60 mt-1">
                Réponses rapides sur la création, les crédits, les abonnements, le paiement Mobile Money et le téléchargement PDF.
              </p>
            </div>

            <div className="relative w-full md:w-72">
              <Search size={14} className="absolute left-3.5 top-3 text-brand-navy/40" />
              <input
                type="text"
                value={faqSearch}
                onChange={(e) => setFaqSearch(e.target.value)}
                placeholder="Rechercher dans la FAQ..."
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-brand-grey border border-brand-grey text-xs text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
              />
            </div>
          </div>

          {/* Category filter pills */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setFaqCategoryFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                faqCategoryFilter === 'all'
                  ? 'bg-brand-navy text-white'
                  : 'bg-brand-grey/60 text-brand-navy/70 hover:bg-brand-grey'
              }`}
            >
              Toutes ({faqs.length})
            </button>
            {faqCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFaqCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  faqCategoryFilter === cat
                    ? 'bg-brand-navy text-white'
                    : 'bg-brand-grey/60 text-brand-navy/70 hover:bg-brand-grey'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {loadingFaqs ? (
            <div className="text-center py-12">
              <Loader2 size={24} className="animate-spin text-brand-green mx-auto mb-2" />
              <p className="text-xs text-brand-navy/60">Chargement de la FAQ...</p>
            </div>
          ) : filteredFaqs.length === 0 ? (
            <div className="text-center py-12 px-4 border border-dashed border-brand-grey rounded-2xl text-xs text-brand-navy/55">
              Aucune question trouvée pour ce critère. Vous pouvez soumettre une demande directement à notre équipe.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredFaqs.map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-brand-grey overflow-hidden bg-white"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-brand-grey/30 transition-colors"
                    >
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-brand-green block mb-0.5">
                          {item.category}
                        </span>
                        <span className="text-sm font-bold text-brand-navy">
                          {item.question}
                        </span>
                      </div>
                      <ChevronDown
                        size={18}
                        className={`text-brand-navy/50 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180 text-brand-green' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-5 pt-2 text-xs sm:text-sm text-brand-navy/80 leading-relaxed border-t border-brand-grey/60 bg-brand-grey/15 whitespace-pre-line">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
