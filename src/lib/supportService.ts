import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import {
  DEFAULT_SUPPORT_FAQS,
  DOCS_SUPPORT_CATEGORIES,
  FAQ_CATEGORIES,
  FaqItem,
  SupportAttachment,
  SupportInternalNote,
  SupportTicketPriority,
  SupportTicketStatus,
} from '../types/sandrino';

export type SupportCategory = string;

export const SUPPORT_CATEGORIES: string[] = [
  ...DOCS_SUPPORT_CATEGORIES,
  'Commande ou Livraison',
  'Paiement Mobile Money',
  'Abonnement Membre',
  'Développement Web',
  'Entrepreneuriat & Accompagnement',
];

export { DOCS_SUPPORT_CATEGORIES, FAQ_CATEGORIES };
export type { FaqItem, SupportAttachment, SupportInternalNote };

export type TicketStatus = SupportTicketStatus;
export type SupportPriority = SupportTicketPriority;

export interface SupportMessage {
  id: string;
  ticketId: string;
  senderId?: string | null;
  senderRole: 'visitor' | 'member' | 'admin';
  senderName: string;
  message: string;
  attachments?: SupportAttachment[];
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  userId?: string | null;
  senderName: string;
  senderEmail: string;
  senderPhone?: string;
  category: SupportCategory;
  subject: string;
  transactionRef?: string;
  orderId?: string;
  status: TicketStatus;
  priority: SupportPriority;
  attachments?: SupportAttachment[];
  internalNotes?: SupportInternalNote[];
  createdAt: string;
  updatedAt: string;
  lastReplyAt?: string;
  lastReplyBy?: 'visitor' | 'member' | 'admin';
  messages?: SupportMessage[];
}

export interface CommunicationSettings {
  whatsappNumber: string;
  whatsappEnabled: boolean;
  supportEmail: string;
  workingHours?: string;
  categories: string[];
}

const LOCAL_TICKETS_KEY = 'sandrino_support_tickets';
const LOCAL_MESSAGES_KEY = 'sandrino_support_messages';
const LOCAL_COMM_SETTINGS_KEY = 'sandrino_communication_settings';
const FAQS_INIT_SETTINGS_ID = 'support_faqs_initialized';

export const DEFAULT_COMMUNICATION_SETTINGS: CommunicationSettings = {
  whatsappNumber: '+22892395727',
  whatsappEnabled: true,
  supportEmail: 'contact@sandrino.tg',
  workingHours: 'Lundi au Samedi : 08h00 - 19h00 (GMT)',
  categories: DOCS_SUPPORT_CATEGORIES,
};

const isValidUuid = (id: string | null | undefined): boolean => {
  if (!id) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
};

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function mapTicketRow(
  row: any,
  notesByTicket?: Map<string, SupportInternalNote[]>
): SupportTicket {
  const id = row.id;
  const ticketNumber = row.ticket_number;
  const notes =
    notesByTicket?.get(id) || notesByTicket?.get(ticketNumber) || undefined;
  return {
    id,
    ticketNumber,
    userId: row.user_id || null,
    senderName: row.sender_name,
    senderEmail: row.sender_email,
    senderPhone: row.sender_phone || undefined,
    category: row.category,
    subject: row.subject,
    transactionRef: row.transaction_ref || undefined,
    orderId: row.order_id || undefined,
    status: row.status as TicketStatus,
    priority: (row.priority || 'normal') as SupportPriority,
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    internalNotes: notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
  };
}

function mapMessageRow(row: any): SupportMessage {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    senderId: row.sender_id || null,
    senderRole: row.sender_role as SupportMessage['senderRole'],
    senderName: row.sender_name,
    message: row.message,
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    createdAt: row.created_at,
  };
}

async function resolveSupabaseTicketId(ticketIdOrNumber: string): Promise<string | null> {
  if (!isSupabaseAvailable()) return null;
  if (isValidUuid(ticketIdOrNumber)) return ticketIdOrNumber;
  try {
    const { data } = await supabase
      .from('support_tickets')
      .select('id')
      .eq('ticket_number', ticketIdOrNumber)
      .maybeSingle();
    return data?.id || null;
  } catch {
    return null;
  }
}

export interface EncodedAttachmentInput {
  fileName: string;
  mimeType: string;
  base64Data: string;
}

export async function readFileAsSupportAttachment(
  file: File
): Promise<EncodedAttachmentInput> {
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Le fichier joint ne doit pas dépasser 8 Mo.');
  }
  const allowedExts = ['.png', '.jpg', '.jpeg', '.webp', '.pdf', '.txt', '.doc', '.docx'];
  const dotIdx = file.name.lastIndexOf('.');
  const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
  if (!allowedExts.includes(ext)) {
    throw new Error(
      'Format non supporté. Utilisez PNG, JPG, WEBP, PDF, TXT ou DOCX.'
    );
  }
  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Impossible de lire le fichier sélectionné.'));
    reader.readAsDataURL(file);
  });
  return {
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    base64Data,
  };
}

export const supportService = {
  // 1. COMMUNICATION & WHATSAPP SETTINGS
  async getSettings(): Promise<CommunicationSettings> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('payment_settings')
          .select('settings')
          .eq('id', 'communication')
          .maybeSingle();

        if (!error && data?.settings) {
          const merged = {
            ...DEFAULT_COMMUNICATION_SETTINGS,
            ...data.settings,
          };
          try {
            localStorage.setItem(LOCAL_COMM_SETTINGS_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        }
      } catch {
        // Fallback below
      }
    }

    try {
      const res = await fetch('/api/support/settings', { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && json?.settings) {
        return {
          ...DEFAULT_COMMUNICATION_SETTINGS,
          ...json.settings,
        };
      }
    } catch {
      // fallback below
    }

    try {
      const stored = localStorage.getItem(LOCAL_COMM_SETTINGS_KEY);
      if (stored) {
        return {
          ...DEFAULT_COMMUNICATION_SETTINGS,
          ...JSON.parse(stored),
        };
      }
    } catch {
      // ignore
    }

    return DEFAULT_COMMUNICATION_SETTINGS;
  },

  async updateSettings(
    settings: Partial<CommunicationSettings>,
    adminUser?: { id: string; email: string }
  ): Promise<CommunicationSettings> {
    const adminEmail = adminUser?.email || 'petitsandrino1@gmail.com';
    const ready = await ensureSupabaseReady(true);
    const current = await this.getSettings();
    let updated: CommunicationSettings = {
      ...DEFAULT_COMMUNICATION_SETTINGS,
      ...current,
      ...settings,
    };

    if (isSupabaseConfigured) {
      if (!ready || !isSupabaseAvailable()) {
        throw new Error(
          "Connexion à la base de données indisponible. Impossible d'enregistrer ces paramètres."
        );
      }
      const { error } = await supabase.from('payment_settings').upsert({
        id: 'communication',
        settings: updated,
        updated_at: new Date().toISOString(),
        updated_by: adminEmail,
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'les paramètres de communication'));
      }
    }

    try {
      const res = await fetch('/api/admin/support/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail, settings: updated }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && json?.settings) {
        updated = {
          ...DEFAULT_COMMUNICATION_SETTINGS,
          ...json.settings,
        };
      }
    } catch {
      // keep updated
    }

    try {
      localStorage.setItem(LOCAL_COMM_SETTINGS_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }

    return updated;
  },

  // 2. CREATE A TICKET / RECLAMATION
  async createTicket(params: {
    senderName: string;
    senderEmail: string;
    senderPhone?: string;
    category: SupportCategory;
    subject: string;
    message: string;
    transactionRef?: string;
    orderId?: string;
    userId?: string | null;
    attachment?: EncodedAttachmentInput | null;
    website?: string;
  }): Promise<{ ticket: SupportTicket; message: SupportMessage }> {
    const ready = await ensureSupabaseReady(true);

    const res = await fetch('/api/support/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: params.userId || null,
        callerUserId: params.userId || undefined,
        senderName: params.senderName,
        senderEmail: params.senderEmail,
        senderPhone: params.senderPhone,
        category: params.category,
        subject: params.subject,
        message: params.message,
        transactionRef: params.transactionRef,
        orderId: params.orderId,
        attachment: params.attachment || null,
        website: params.website || '',
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.ticket || !json?.message) {
      throw new Error(json?.error || "Impossible d'enregistrer votre demande.");
    }

    let createdTicket = json.ticket as SupportTicket;
    let firstMsg = json.message as SupportMessage;

    if (ready && isSupabaseAvailable()) {
      const canUseUserUuid = isValidUuid(params.userId);
      const dbTicketId = isValidUuid(createdTicket.id) ? createdTicket.id : generateUuid();

      const { error: ticketErr } = await supabase.from('support_tickets').insert([
        {
          id: dbTicketId,
          ticket_number: createdTicket.ticketNumber,
          user_id: canUseUserUuid ? params.userId : null,
          sender_name: createdTicket.senderName,
          sender_email: createdTicket.senderEmail,
          sender_phone: createdTicket.senderPhone || null,
          category: createdTicket.category,
          subject: createdTicket.subject,
          order_id: createdTicket.orderId || null,
          transaction_ref: createdTicket.transactionRef || null,
          priority: createdTicket.priority || 'normal',
          status: 'new',
          attachments: createdTicket.attachments || [],
          created_at: createdTicket.createdAt,
          updated_at: createdTicket.updatedAt,
        },
      ]);

      if (!ticketErr) {
        const msgId = generateUuid();
        await supabase.from('support_messages').insert([
          {
            id: msgId,
            ticket_id: dbTicketId,
            sender_id: canUseUserUuid ? params.userId : null,
            sender_role: firstMsg.senderRole,
            sender_name: firstMsg.senderName,
            message: firstMsg.message,
            attachments: firstMsg.attachments || [],
            created_at: firstMsg.createdAt,
          },
        ]);
        createdTicket = { ...createdTicket, id: dbTicketId };
        firstMsg = { ...firstMsg, id: msgId, ticketId: dbTicketId };
      } else if (isSupabaseConfigured && canUseUserUuid) {
        throw new Error(formatSupabaseWriteError(ticketErr, 'votre demande de support'));
      }
    }

    try {
      const storedTickets = localStorage.getItem(LOCAL_TICKETS_KEY);
      const tickets: SupportTicket[] = storedTickets ? JSON.parse(storedTickets) : [];
      tickets.unshift(createdTicket);
      localStorage.setItem(LOCAL_TICKETS_KEY, JSON.stringify(tickets.slice(0, 200)));

      const storedMessages = localStorage.getItem(LOCAL_MESSAGES_KEY);
      const messages: SupportMessage[] = storedMessages ? JSON.parse(storedMessages) : [];
      messages.push(firstMsg);
      localStorage.setItem(LOCAL_MESSAGES_KEY, JSON.stringify(messages.slice(-500)));
    } catch {
      // ignore
    }

    return { ticket: createdTicket, message: firstMsg };
  },

  // 3. GET TICKETS FOR A SPECIFIC MEMBER ONLY
  async getMemberTickets(userId: string, _userEmail?: string): Promise<SupportTicket[]> {
    if (!userId) return [];
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      try {
        const { data, error } = await supabase
          .from('support_tickets')
          .select('*')
          .eq('user_id', userId)
          .order('updated_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          return data.map((row: any) => mapTicketRow(row));
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch(
        `/api/support/tickets?userId=${encodeURIComponent(userId)}&viewerUserId=${encodeURIComponent(userId)}`,
        { cache: 'no-store' }
      );
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && Array.isArray(json.tickets)) {
        return json.tickets as SupportTicket[];
      }
    } catch {
      // fallback
    }

    let list: SupportTicket[] = [];
    try {
      const stored = localStorage.getItem(LOCAL_TICKETS_KEY);
      if (stored) {
        const localList: SupportTicket[] = JSON.parse(stored);
        list = localList
          .filter((t) => t.userId === userId)
          .map((t) => ({ ...t, priority: t.priority || 'normal', internalNotes: undefined }));
      }
    } catch {
      // ignore
    }
    return list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  },

  // 4. GET ALL TICKETS FOR ADMIN
  async getAllTicketsAdmin(
    adminEmail: string
  ): Promise<{ tickets: SupportTicket[]; untreatedCount: number; urgentCount: number }> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const [{ data: ticketRows, error: ticketErr }, { data: noteRows }] = await Promise.all([
          supabase
            .from('support_tickets')
            .select('*')
            .order('updated_at', { ascending: false }),
          supabase
            .from('support_internal_notes')
            .select('*')
            .order('created_at', { ascending: true }),
        ]);

        if (!ticketErr && Array.isArray(ticketRows)) {
          const notesByTicket = new Map<string, SupportInternalNote[]>();
          (noteRows || []).forEach((n: any) => {
            const note: SupportInternalNote = {
              id: n.id,
              ticketId: n.ticket_id,
              authorEmail: n.author_email,
              authorName: n.author_name,
              content: n.content,
              createdAt: n.created_at,
            };
            const list = notesByTicket.get(n.ticket_id) || [];
            list.push(note);
            notesByTicket.set(n.ticket_id, list);
          });

          const tickets = ticketRows.map((r: any) => mapTicketRow(r, notesByTicket));
          const untreatedCount = tickets.filter((t) =>
            ['new', 'pending', 'in_progress'].includes(t.status)
          ).length;
          const urgentCount = tickets.filter(
            (t) =>
              t.priority === 'urgent' &&
              ['new', 'pending', 'in_progress'].includes(t.status)
          ).length;

          return { tickets, untreatedCount, urgentCount };
        }
      } catch {
        // fallback below
      }
    }

    const res = await fetch(
      `/api/admin/support/tickets?adminEmail=${encodeURIComponent(adminEmail)}`,
      { cache: 'no-store' }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || 'Impossible de charger les demandes administrateur.');
    }
    return {
      tickets: (json.tickets || []) as SupportTicket[],
      untreatedCount: Number(json.untreatedCount) || 0,
      urgentCount: Number(json.urgentCount) || 0,
    };
  },

  async getAllTickets(): Promise<SupportTicket[]> {
    try {
      const res = await this.getAllTicketsAdmin('petitsandrino1@gmail.com');
      return res.tickets;
    } catch {
      return [];
    }
  },

  // 5. GET CONVERSATION MESSAGES FOR AUTHORIZED CALLER
  async getTicketMessages(
    ticketId: string,
    auth?: { userId?: string; adminEmail?: string }
  ): Promise<SupportMessage[]> {
    if (!ticketId) return [];
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const dbTicketId = await resolveSupabaseTicketId(ticketId);
        if (dbTicketId) {
          const { data, error } = await supabase
            .from('support_messages')
            .select('*')
            .eq('ticket_id', dbTicketId)
            .order('created_at', { ascending: true });
          if (!error && Array.isArray(data)) {
            return data.map(mapMessageRow);
          }
        }
      } catch {
        // fallback below
      }
    }

    const params = new URLSearchParams();
    if (auth?.userId) params.set('userId', auth.userId);
    if (auth?.adminEmail) params.set('adminEmail', auth.adminEmail);
    const res = await fetch(
      `/api/support/tickets/${encodeURIComponent(ticketId)}/messages?${params.toString()}`,
      { cache: 'no-store' }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || 'Impossible de charger les échanges de cette demande.');
    }
    return (json.messages || []) as SupportMessage[];
  },

  // 6. SEND A REPLY (Member or Admin)
  async replyToTicket(params: {
    ticketId: string;
    ticketNumber?: string;
    senderRole: 'visitor' | 'member' | 'admin';
    senderName: string;
    senderId?: string;
    adminEmail?: string;
    message: string;
    attachment?: EncodedAttachmentInput | null;
    targetUserId?: string | null;
    ticketSubject?: string;
  }): Promise<{ ticket: SupportTicket; message: SupportMessage }> {
    const ready = await ensureSupabaseReady(true);

    if (ready && isSupabaseAvailable()) {
      const dbTicketId = await resolveSupabaseTicketId(params.ticketNumber || params.ticketId);
      if (dbTicketId) {
        const nowIso = new Date().toISOString();
        const msgId = generateUuid();
        const nextStatus: TicketStatus =
          params.senderRole === 'admin' ? 'answered' : 'in_progress';

        const { error: msgErr } = await supabase.from('support_messages').insert([
          {
            id: msgId,
            ticket_id: dbTicketId,
            sender_id:
              params.senderRole !== 'admin' && isValidUuid(params.senderId)
                ? params.senderId
                : null,
            sender_role: params.senderRole,
            sender_name: params.senderName,
            message: params.message,
            attachments: [],
            created_at: nowIso,
          },
        ]);

        if (msgErr) {
          throw new Error(formatSupabaseWriteError(msgErr, 'votre réponse'));
        }

        const { data: updatedTicketRow } = await supabase
          .from('support_tickets')
          .update({
            status: nextStatus,
            updated_at: nowIso,
          })
          .eq('id', dbTicketId)
          .select()
          .maybeSingle();

        // Synchronisation non bloquante du cache /api
        fetch(`/api/support/tickets/${encodeURIComponent(params.ticketId)}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: params.senderRole !== 'admin' ? params.senderId : undefined,
            adminEmail:
              params.senderRole === 'admin'
                ? params.adminEmail || 'petitsandrino1@gmail.com'
                : undefined,
            senderName: params.senderName,
            message: params.message,
            attachment: params.attachment || null,
          }),
        }).catch(() => {});

        const messageObj: SupportMessage = {
          id: msgId,
          ticketId: dbTicketId,
          senderId: params.senderId || null,
          senderRole: params.senderRole,
          senderName: params.senderName,
          message: params.message,
          attachments: [],
          createdAt: nowIso,
        };

        const ticketObj: SupportTicket = updatedTicketRow
          ? mapTicketRow(updatedTicketRow)
          : {
              id: dbTicketId,
              ticketNumber: params.ticketNumber || dbTicketId,
              senderName: params.senderName,
              senderEmail: '',
              category: 'Autre demande',
              subject: params.ticketSubject || '',
              status: nextStatus,
              priority: 'normal',
              createdAt: nowIso,
              updatedAt: nowIso,
            };

        return { ticket: ticketObj, message: messageObj };
      }
    }

    const res = await fetch(
      `/api/support/tickets/${encodeURIComponent(params.ticketId)}/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: params.senderRole !== 'admin' ? params.senderId : undefined,
          adminEmail:
            params.senderRole === 'admin'
              ? params.adminEmail || 'petitsandrino1@gmail.com'
              : undefined,
          senderName: params.senderName,
          message: params.message,
          attachment: params.attachment || null,
        }),
      }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.message || !json?.ticket) {
      throw new Error(json?.error || "Impossible d'envoyer votre message.");
    }
    return {
      ticket: json.ticket as SupportTicket,
      message: json.message as SupportMessage,
    };
  },

  // 7. UPDATE STATUS & PRIORITY (Admin only)
  async updateTicketAdmin(
    ticketId: string,
    adminEmail: string,
    patch: { status?: TicketStatus; priority?: SupportPriority }
  ): Promise<SupportTicket> {
    const ready = await ensureSupabaseReady(true);

    if (ready && isSupabaseAvailable()) {
      const dbTicketId = await resolveSupabaseTicketId(ticketId);
      if (dbTicketId) {
        const updatePayload: Record<string, any> = {
          updated_at: new Date().toISOString(),
        };
        if (patch.status) updatePayload.status = patch.status;
        if (patch.priority) updatePayload.priority = patch.priority;

        const { data, error } = await supabase
          .from('support_tickets')
          .update(updatePayload)
          .eq('id', dbTicketId)
          .select()
          .maybeSingle();

        if (error) {
          throw new Error(formatSupabaseWriteError(error, 'la mise à jour de cette demande'));
        }

        fetch(`/api/admin/support/tickets/${encodeURIComponent(ticketId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            adminEmail,
            status: patch.status,
            priority: patch.priority,
          }),
        }).catch(() => {});

        if (data) {
          return mapTicketRow(data);
        }
      }
    }

    const res = await fetch(`/api/admin/support/tickets/${encodeURIComponent(ticketId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adminEmail,
        status: patch.status,
        priority: patch.priority,
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.ticket) {
      throw new Error(json?.error || 'Impossible de mettre à jour cette demande.');
    }
    return json.ticket as SupportTicket;
  },

  async updateTicketStatus(
    ticketId: string,
    status: TicketStatus,
    adminUser?: { id: string; email: string }
  ): Promise<void> {
    await this.updateTicketAdmin(
      ticketId,
      adminUser?.email || 'petitsandrino1@gmail.com',
      { status }
    );
  },

  // 8. ADD INTERNAL ADMIN NOTE
  async addInternalNote(
    ticketId: string,
    adminEmail: string,
    authorName: string,
    content: string
  ): Promise<SupportInternalNote> {
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured) {
      if (!ready || !isSupabaseAvailable()) {
        throw new Error(
          "Connexion à la base de données indisponible. Impossible d'enregistrer cette note."
        );
      }

      const dbTicketId = (await resolveSupabaseTicketId(ticketId)) || ticketId;
      const nowIso = new Date().toISOString();
      const note: SupportInternalNote = {
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ticketId: dbTicketId,
        authorEmail: adminEmail,
        authorName,
        content,
        createdAt: nowIso,
      };

      const { error } = await supabase.from('support_internal_notes').insert({
        id: note.id,
        ticket_id: note.ticketId,
        author_email: note.authorEmail,
        author_name: note.authorName,
        content: note.content,
        created_at: note.createdAt,
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'cette note interne'));
      }

      fetch(`/api/admin/support/tickets/${encodeURIComponent(ticketId)}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail, authorName, content }),
      }).catch(() => {});

      return note;
    }

    const res = await fetch(
      `/api/admin/support/tickets/${encodeURIComponent(ticketId)}/notes`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail, authorName, content }),
      }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.note) {
      throw new Error(json?.error || "Impossible d'ajouter la note interne.");
    }
    return json.note as SupportInternalNote;
  },

  // 9. PROTECTED ATTACHMENT DOWNLOAD
  async downloadProtectedAttachment(
    attachmentId: string,
    fileName: string,
    auth: { userId?: string; adminEmail?: string }
  ): Promise<void> {
    const params = new URLSearchParams();
    if (auth.userId) params.set('userId', auth.userId);
    if (auth.adminEmail) params.set('adminEmail', auth.adminEmail);
    const res = await fetch(
      `/api/support/attachments/${encodeURIComponent(attachmentId)}?${params.toString()}`,
      { cache: 'no-store' }
    );
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      throw new Error(json?.error || 'Accès refusé ou fichier introuvable.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName || 'piece-jointe';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  },

  // 10. FAQ PUBLIC & ADMIN CRUD (Supabase authoritative)
  async getPublicFaqs(): Promise<FaqItem[]> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      try {
        const [{ data, error }, { data: initRow }] = await Promise.all([
          supabase
            .from('support_faqs')
            .select('*')
            .eq('is_published', true)
            .order('sort_order', { ascending: true }),
          supabase
            .from('payment_settings')
            .select('settings')
            .eq('id', FAQS_INIT_SETTINGS_ID)
            .maybeSingle(),
        ]);

        const initialized = Boolean((initRow?.settings as any)?.initialized);
        if (!error && Array.isArray(data) && (data.length > 0 || initialized)) {
          return data.map((row: any) => ({
            id: row.id,
            category: row.category,
            question: row.question,
            answer: row.answer,
            sortOrder: Number(row.sort_order) || 1,
            isPublished: row.is_published !== false,
            updatedAt: row.updated_at,
          }));
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch('/api/support/faq', { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && Array.isArray(json.items) && json.items.length > 0) {
        return json.items as FaqItem[];
      }
    } catch {
      // fallback below
    }

    return DEFAULT_SUPPORT_FAQS;
  },

  async getAdminFaqs(adminEmail: string): Promise<FaqItem[]> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      try {
        const [{ data, error }, { data: initRow }] = await Promise.all([
          supabase
            .from('support_faqs')
            .select('*')
            .order('sort_order', { ascending: true }),
          supabase
            .from('payment_settings')
            .select('settings')
            .eq('id', FAQS_INIT_SETTINGS_ID)
            .maybeSingle(),
        ]);

        const initialized = Boolean((initRow?.settings as any)?.initialized);
        if (!error && Array.isArray(data) && (data.length > 0 || initialized)) {
          return data.map((row: any) => ({
            id: row.id,
            category: row.category,
            question: row.question,
            answer: row.answer,
            sortOrder: Number(row.sort_order) || 1,
            isPublished: row.is_published !== false,
            updatedAt: row.updated_at,
          }));
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch(
        `/api/admin/support/faq?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      );
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && Array.isArray(json.items)) {
        return json.items as FaqItem[];
      }
    } catch {
      // fallback below
    }

    return DEFAULT_SUPPORT_FAQS;
  },

  async saveAdminFaq(
    adminEmail: string,
    input: {
      id?: string;
      category: string;
      question: string;
      answer: string;
      sortOrder?: number;
      isPublished?: boolean;
    }
  ): Promise<FaqItem> {
    const ready = await ensureSupabaseReady(true);
    const faqId = input.id || `faq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    let item: FaqItem = {
      id: faqId,
      category: input.category,
      question: input.question,
      answer: input.answer,
      sortOrder: input.sortOrder ?? 1,
      isPublished: input.isPublished !== false,
      updatedAt: now,
    };

    if (isSupabaseConfigured) {
      if (!ready || !isSupabaseAvailable()) {
        throw new Error(
          "Connexion à la base de données indisponible. Impossible d'enregistrer cette FAQ."
        );
      }

      const [{ data: existingRows, error: listErr }, { data: initRow, error: initErr }] =
        await Promise.all([
          supabase.from('support_faqs').select('id'),
          supabase
            .from('payment_settings')
            .select('settings')
            .eq('id', FAQS_INIT_SETTINGS_ID)
            .maybeSingle(),
        ]);

      if (listErr) {
        throw new Error(formatSupabaseWriteError(listErr, 'la FAQ existante'));
      }
      if (initErr) {
        throw new Error(formatSupabaseWriteError(initErr, 'la configuration FAQ'));
      }

      const initialized = Boolean((initRow?.settings as any)?.initialized);
      if (!initialized) {
        const existingIds = new Set((existingRows || []).map((r: any) => String(r.id)));
        const toSeed = DEFAULT_SUPPORT_FAQS.filter(
          (f) => f.id !== item.id && !existingIds.has(f.id)
        );
        if (toSeed.length > 0) {
          const { error: seedErr } = await supabase.from('support_faqs').upsert(
            toSeed.map((f) => ({
              id: f.id,
              category: f.category,
              question: f.question,
              answer: f.answer,
              sort_order: f.sortOrder,
              is_published: f.isPublished,
              updated_at: now,
            }))
          );
          if (seedErr) {
            throw new Error(formatSupabaseWriteError(seedErr, 'les questions FAQ existantes'));
          }
        }
      }

      const { error } = await supabase.from('support_faqs').upsert({
        id: item.id,
        category: item.category,
        question: item.question,
        answer: item.answer,
        sort_order: item.sortOrder,
        is_published: item.isPublished,
        updated_at: now,
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'cette question FAQ'));
      }

      try {
        await supabase.from('payment_settings').upsert({
          id: FAQS_INIT_SETTINGS_ID,
          settings: { initialized: true },
          updated_at: now,
          updated_by: adminEmail,
        });
      } catch {
        // non-fatal
      }
    }

    try {
      const url = input.id
        ? `/api/admin/support/faq/${encodeURIComponent(input.id)}`
        : '/api/admin/support/faq';
      const method = input.id ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, id: item.id, adminEmail }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && json?.item) {
        item = json.item as FaqItem;
      }
    } catch {
      // Supabase already persisted
    }

    return item;
  },

  async deleteAdminFaq(adminEmail: string, faqId: string): Promise<void> {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured) {
      if (!ready || !isSupabaseAvailable()) {
        throw new Error(
          'Connexion à la base de données indisponible. Impossible de supprimer cette FAQ.'
        );
      }

      const [{ data: existingRows, error: listErr }, { data: initRow, error: initErr }] =
        await Promise.all([
          supabase.from('support_faqs').select('id'),
          supabase
            .from('payment_settings')
            .select('settings')
            .eq('id', FAQS_INIT_SETTINGS_ID)
            .maybeSingle(),
        ]);

      if (listErr) {
        throw new Error(formatSupabaseWriteError(listErr, 'la FAQ existante'));
      }
      if (initErr) {
        throw new Error(formatSupabaseWriteError(initErr, 'la configuration FAQ'));
      }

      const initialized = Boolean((initRow?.settings as any)?.initialized);
      if (!initialized) {
        const existingIds = new Set((existingRows || []).map((r: any) => String(r.id)));
        const now = new Date().toISOString();
        const toSeed = DEFAULT_SUPPORT_FAQS.filter(
          (f) => f.id !== faqId && !existingIds.has(f.id)
        );
        if (toSeed.length > 0) {
          const { error: seedErr } = await supabase.from('support_faqs').upsert(
            toSeed.map((f) => ({
              id: f.id,
              category: f.category,
              question: f.question,
              answer: f.answer,
              sort_order: f.sortOrder,
              is_published: f.isPublished,
              updated_at: now,
            }))
          );
          if (seedErr) {
            throw new Error(formatSupabaseWriteError(seedErr, 'les questions FAQ existantes'));
          }
        }
      }

      const { error } = await supabase.from('support_faqs').delete().eq('id', faqId);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression de cette question FAQ'));
      }
      try {
        await supabase.from('payment_settings').upsert({
          id: FAQS_INIT_SETTINGS_ID,
          settings: { initialized: true },
          updated_at: new Date().toISOString(),
          updated_by: adminEmail,
        });
      } catch {
        // non-fatal
      }
    }

    try {
      await fetch(
        `/api/admin/support/faq/${encodeURIComponent(faqId)}?adminEmail=${encodeURIComponent(adminEmail)}`,
        { method: 'DELETE' }
      );
    } catch {
      // non-fatal ephemeral cache
    }
  },

  async reorderAdminFaqs(adminEmail: string, orderedIds: string[]): Promise<FaqItem[]> {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured) {
      if (!ready || !isSupabaseAvailable()) {
        throw new Error(
          "Connexion à la base de données indisponible. Impossible de réordonner la FAQ."
        );
      }

      const [{ data: existingRows, error: listErr }, { data: initRow, error: initErr }] =
        await Promise.all([
          supabase.from('support_faqs').select('id'),
          supabase
            .from('payment_settings')
            .select('settings')
            .eq('id', FAQS_INIT_SETTINGS_ID)
            .maybeSingle(),
        ]);

      if (!listErr && !initErr && !Boolean((initRow?.settings as any)?.initialized)) {
        const existingIds = new Set((existingRows || []).map((r: any) => String(r.id)));
        const now = new Date().toISOString();
        const toSeed = DEFAULT_SUPPORT_FAQS.filter((f) => !existingIds.has(f.id));
        if (toSeed.length > 0) {
          await supabase.from('support_faqs').upsert(
            toSeed.map((f) => ({
              id: f.id,
              category: f.category,
              question: f.question,
              answer: f.answer,
              sort_order: f.sortOrder,
              is_published: f.isPublished,
              updated_at: now,
            }))
          );
        }
        try {
          await supabase.from('payment_settings').upsert({
            id: FAQS_INIT_SETTINGS_ID,
            settings: { initialized: true },
            updated_at: now,
            updated_by: adminEmail,
          });
        } catch {
          // non-fatal
        }
      }

      await Promise.all(
        orderedIds.map((id, idx) =>
          supabase
            .from('support_faqs')
            .update({ sort_order: idx + 1, updated_at: new Date().toISOString() })
            .eq('id', id)
        )
      );
    }

    try {
      const res = await fetch('/api/admin/support/faq/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail, orderedIds }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && Array.isArray(json.items)) {
        return json.items as FaqItem[];
      }
    } catch {
      // fallback below
    }

    return await this.getAdminFaqs(adminEmail);
  },
};
