import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import {
  AdminMemberActivityDetail,
  AdminNotification,
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_PAYMENT_SETTINGS,
  MemberRegistryRecord,
  NotificationSettings,
  PaymentSettings,
  Order,
  PaymentDeclaration,
  OrderStatus,
  UserSubscription,
} from '../types/sandrino';
import { deliveryService } from './deliveryService';
import { supportService } from './supportService';
import { subscriptionService } from './subscriptionService';
import { affiliationService } from './affiliationService';

export interface AuditLog {
  id: string;
  action: string;
  target_type: 'member' | 'order' | 'payment' | 'product' | 'service' | 'subscription' | 'support_ticket' | 'settings';
  target_id: string;
  admin_id: string;
  admin_email: string;
  details: unknown;
  created_at: string;
}

export interface MemberProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: 'member' | 'admin';
  status: 'active' | 'suspended';
  created_at: string;
  last_access_at?: string;
}

const LOCAL_ORDERS_KEY = 'sandrino_orders';
const LOCAL_DECLARATIONS_KEY = 'sandrino_payment_declarations';
const LOCAL_PAYMENT_SETTINGS_KEY = 'sandrino_payment_settings';
const LOCAL_USER_SUBS_KEY = 'sandrino_user_subscriptions';
const LOCAL_STORAGE_AUDIT_LOGS_KEY = 'sandrino_audit_logs';

function readLocalList<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    }
  } catch {
    // ignore
  }
  return [];
}

function writeLocalList<T>(key: string, items: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore
  }
}

function mapAdminNotificationRow(row: any): AdminNotification {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    targetUserId: row.target_user_id || undefined,
    targetUserName: row.target_user_name || undefined,
    targetUserEmail: row.target_user_email || undefined,
    referenceId: row.reference_id || undefined,
    isRead: Boolean(row.is_read),
    dedupeKey: row.dedupe_key || undefined,
    createdAt: row.created_at,
  };
}

export const adminService = {
  async getOverview() {
    const [members, orders, declarations] = await Promise.all([
      this.getMembers(),
      this.getAllOrders(),
      this.getAllPaymentDeclarations(),
    ]);

    const totalRevenue = orders
      .filter((o) => o.paymentStatus === 'paid')
      .reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0);

    const pendingDeclarations = declarations.filter(
      (d) => d.status === 'payment_declared'
    ).length;

    return {
      totalMembers: members.length,
      totalOrders: orders.length,
      pendingDeclarations,
      totalRevenue,
    };
  },

  async getMembers(adminEmail?: string): Promise<MemberProfile[]> {
    const ownerFallback: MemberProfile = {
      id: 'owner-admin-id',
      full_name: 'Pétit SANDRINO',
      email: 'petitsandrino1@gmail.com',
      phone: '+22892395727',
      role: 'admin',
      status: 'active',
      created_at: new Date().toISOString(),
    };

    const ready = await ensureSupabaseReady();
    const list: MemberProfile[] = [];
    let supabaseLoadedProfiles = false;

    if (!ready || !isSupabaseAvailable()) {
      try {
        const raw = localStorage.getItem('sandrino_local_accounts');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const cleanAccounts = parsed.filter((a: any) => {
              const id = String(a?.id || '').toLowerCase();
              const email = String(a?.email || '').toLowerCase();
              return (
                !id.startsWith('e2e-') &&
                !id.startsWith('p10-') &&
                !id.startsWith('test-aff-') &&
                !email.endsWith('@example.com') &&
                !email.endsWith('@test.local')
              );
            });
            if (cleanAccounts.length !== parsed.length) {
              localStorage.setItem('sandrino_local_accounts', JSON.stringify(cleanAccounts));
            }
            cleanAccounts.forEach((a: any) => {
              list.push({
                id: a.id,
                full_name: a.full_name || 'Membre',
                email: a.email || '',
                phone: a.phone || 'N/A',
                role:
                  (a.email || '').toLowerCase() === 'petitsandrino1@gmail.com'
                    ? 'admin'
                    : a.role || 'member',
                status: a.status || 'active',
                created_at: a.created_at || new Date().toISOString(),
              });
            });
          }
        }
      } catch {
        // ignore
      }
    } else {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          supabaseLoadedProfiles = true;
          data.forEach((p: any) => {
            list.push({
              id: p.id,
              full_name: p.full_name || 'Sans nom',
              email: p.email || 'N/A',
              phone: p.phone || 'N/A',
              role:
                (p.email || '').toLowerCase() === 'petitsandrino1@gmail.com'
                  ? 'admin'
                  : p.role || 'member',
              status: p.status || 'active',
              created_at: p.created_at,
              last_access_at: p.last_access_at || undefined,
            });
          });
        }
      } catch {
        // fallback below
      }
    }

    if (adminEmail && adminEmail.toLowerCase() === 'petitsandrino1@gmail.com') {
      try {
        const res = await fetch(
          `/api/admin/members-registry?adminEmail=${encodeURIComponent(adminEmail)}`,
          { cache: 'no-store' }
        );
        if (res.ok) {
          const json = await res.json();
          if (json?.ok && Array.isArray(json.members)) {
            (json.members as MemberRegistryRecord[]).forEach((rm) => {
              const existingIdx = list.findIndex(
                (m) =>
                  m.id === rm.userId ||
                  (rm.email && m.email.toLowerCase() === rm.email.toLowerCase())
              );
              if (existingIdx !== -1) {
                list[existingIdx] = {
                  ...list[existingIdx],
                  last_access_at: rm.lastAccessAt || list[existingIdx].last_access_at,
                  phone:
                    list[existingIdx].phone && list[existingIdx].phone !== 'N/A'
                      ? list[existingIdx].phone
                      : rm.phone || 'N/A',
                };
              } else if (!supabaseLoadedProfiles) {
                // Ne réinjecter depuis le registre /tmp que si Supabase n'a pas déjà fourni la liste autoritaire
                list.push({
                  id: rm.userId,
                  full_name: rm.fullName || 'Membre SANDRINO',
                  email: rm.email || '—',
                  phone: rm.phone || 'N/A',
                  role: rm.role,
                  status: rm.status,
                  created_at: rm.registeredAt,
                  last_access_at: rm.lastAccessAt,
                });
              }
            });
          }
        }
      } catch {
        // non-fatal
      }
    }

    if (!list.some((m) => m.email.toLowerCase() === 'petitsandrino1@gmail.com')) {
      list.unshift(ownerFallback);
    }

    return list;
  },

  async toggleMemberStatus(
    memberId: string,
    newStatus: 'active' | 'suspended',
    adminUser: { id: string; email: string }
  ) {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'ce membre'));
    }

    if (!isSupabaseAvailable()) {
      try {
        const raw = localStorage.getItem('sandrino_local_accounts');
        if (raw) {
          const accounts = JSON.parse(raw);
          if (Array.isArray(accounts)) {
            const updated = accounts.map((a: any) =>
              a.id === memberId ? { ...a, status: newStatus } : a
            );
            localStorage.setItem('sandrino_local_accounts', JSON.stringify(updated));
          }
        }
      } catch {
        // ignore
      }
    } else {
      const { error } = await supabase
        .from('profiles')
        .update({ status: newStatus })
        .eq('id', memberId);

      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'le statut de ce membre'));
      }
    }

    this.logAudit({
      action: `Statut membre modifié : ${newStatus}`,
      target_type: 'member',
      target_id: memberId,
      admin_id: adminUser.id,
      admin_email: adminUser.email,
      details: { newStatus },
    }).catch(() => {});

    return true;
  },

  async deleteMember(
    member: MemberProfile,
    adminUser: { id: string; email: string }
  ): Promise<void> {
    if (member.email.toLowerCase() === 'petitsandrino1@gmail.com') {
      throw new Error('Impossible de supprimer le compte propriétaire.');
    }

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression de ce compte'));
    }

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('profiles').delete().eq('id', member.id);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression de ce compte membre'));
      }
    }

    fetch(
      `/api/admin/members/${encodeURIComponent(member.id)}?adminEmail=${encodeURIComponent(
        adminUser.email
      )}`,
      { method: 'DELETE' }
    ).catch(() => {});

    try {
      const raw = localStorage.getItem('sandrino_local_accounts');
      if (raw) {
        const accounts = JSON.parse(raw);
        if (Array.isArray(accounts)) {
          const updated = accounts.filter(
            (a: any) => a.id !== member.id && (a.email || '').toLowerCase() !== member.email.toLowerCase()
          );
          localStorage.setItem('sandrino_local_accounts', JSON.stringify(updated));
        }
      }
    } catch {
      // ignore
    }

    this.logAudit({
      action: `Compte membre supprimé : ${member.email}`,
      target_type: 'member',
      target_id: member.id,
      admin_id: adminUser.id,
      admin_email: adminUser.email,
      details: { email: member.email, status: member.status },
    }).catch(() => {});
  },

  async deleteInactiveMember(
    member: MemberProfile,
    adminUser: { id: string; email: string }
  ): Promise<void> {
    if (member.status === 'active') {
      throw new Error('Seuls les comptes membres inactifs (suspendus) peuvent être supprimés ici.');
    }
    await this.deleteMember(member, adminUser);
  },

  async deleteAllInactiveMembers(
    inactiveMembers: MemberProfile[],
    adminUser: { id: string; email: string }
  ): Promise<number> {
    const targets = inactiveMembers.filter(
      (m) => m.status !== 'active' && m.email.toLowerCase() !== 'petitsandrino1@gmail.com'
    );
    if (targets.length === 0) return 0;

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression des comptes inactifs'));
    }

    const targetIds = targets.map((m) => m.id);
    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('profiles').delete().in('id', targetIds);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression des comptes inactifs'));
      }
    }

    for (const target of targets) {
      fetch(
        `/api/admin/members/${encodeURIComponent(target.id)}?adminEmail=${encodeURIComponent(
          adminUser.email
        )}`,
        { method: 'DELETE' }
      ).catch(() => {});
    }

    const targetIdSet = new Set(targetIds);
    const targetEmails = new Set(targets.map((m) => m.email.toLowerCase()));

    try {
      const raw = localStorage.getItem('sandrino_local_accounts');
      if (raw) {
        const accounts = JSON.parse(raw);
        if (Array.isArray(accounts)) {
          const updated = accounts.filter(
            (a: any) =>
              !targetIdSet.has(a.id) && !targetEmails.has((a.email || '').toLowerCase())
          );
          localStorage.setItem('sandrino_local_accounts', JSON.stringify(updated));
        }
      }
    } catch {
      // ignore
    }

    this.logAudit({
      action: `${targets.length} compte(s) membre(s) inactif(s) supprimé(s)`,
      target_type: 'member',
      target_id: 'bulk_inactive_members',
      admin_id: adminUser.id,
      admin_email: adminUser.email,
      details: { count: targets.length },
    }).catch(() => {});

    return targets.length;
  },

  async getAllOrders(adminEmail = 'petitsandrino1@gmail.com'): Promise<Order[]> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('orders')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          const mapped: Order[] = data.map((o: any) => ({
            id: o.id,
            orderNumber: o.order_number,
            userId: o.user_id,
            items: Array.isArray(o.items) ? o.items : [],
            totalAmount: Number(o.total_amount) || 0,
            orderStatus: o.order_status || 'pending',
            paymentStatus: o.payment_status || 'pending_payment',
            paymentMethod: o.payment_method || undefined,
            paymentDetails: o.payment_details || undefined,
            createdAt: o.created_at,
            updatedAt: o.updated_at,
          }));
          writeLocalList(LOCAL_ORDERS_KEY, mapped);
          return mapped;
        }
      } catch {
        // fallback below
      }
    }

    let list: Order[] = [];
    try {
      const res = await fetch(
        `/api/orders?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json.orders)) {
          list = json.orders as Order[];
        }
      }
    } catch {
      // ignore
    }

    const local = readLocalList<Order>(LOCAL_ORDERS_KEY);
    for (const item of local) {
      if (!list.some((o) => o.orderNumber === item.orderNumber || o.id === item.id)) {
        list.push(item);
      }
    }

    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async getAllPaymentDeclarations(
    adminEmail = 'petitsandrino1@gmail.com'
  ): Promise<PaymentDeclaration[]> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('payment_declarations')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          const mapped: PaymentDeclaration[] = data.map((d: any) => ({
            id: d.id,
            orderId: d.order_id,
            orderNumber: d.order_number,
            userId: d.user_id,
            userEmail: d.user_email,
            paymentMethod: d.payment_method,
            senderPhone: d.sender_phone,
            amountSent: Number(d.amount_sent) || 0,
            transactionRef: d.transaction_ref,
            paymentDate: d.payment_date,
            receiptUrl: d.receipt_url,
            status: d.status || 'payment_declared',
            adminNote: d.admin_note,
            createdAt: d.created_at,
          }));
          writeLocalList(LOCAL_DECLARATIONS_KEY, mapped);
          return mapped;
        }
      } catch {
        // fallback below
      }
    }

    let list: PaymentDeclaration[] = [];
    try {
      const res = await fetch(
        `/api/orders?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json.declarations)) {
          list = json.declarations as PaymentDeclaration[];
        }
      }
    } catch {
      // ignore
    }

    const local = readLocalList<PaymentDeclaration>(LOCAL_DECLARATIONS_KEY);
    for (const item of local) {
      if (!list.some((d) => d.id === item.id || (d.orderNumber === item.orderNumber && d.createdAt === item.createdAt))) {
        list.push(item);
      }
    }

    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async validatePaymentDeclaration(
    declaration: PaymentDeclaration,
    adminUser: { id: string; email: string }
  ): Promise<void> {
    const now = new Date().toISOString();
    const safeAdminLabel = 'Administration SANDRINO';
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la validation du paiement'));
    }

    if (ready && isSupabaseAvailable()) {
      const { error: declErr } = await supabase
        .from('payment_declarations')
        .update({ status: 'paid', admin_note: `Validé par ${safeAdminLabel}` })
        .eq('id', declaration.id);
      if (declErr) {
        throw new Error(formatSupabaseWriteError(declErr, 'la validation de cette déclaration'));
      }

      const { error: ordErr } = await supabase
        .from('orders')
        .update({ payment_status: 'paid', order_status: 'delivered', updated_at: now })
        .eq('order_number', declaration.orderNumber);
      if (ordErr) {
        throw new Error(formatSupabaseWriteError(ordErr, 'la mise à jour de la commande'));
      }
    }

    fetch(`/api/orders/${encodeURIComponent(declaration.orderId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adminEmail: adminUser.email,
        orderNumber: declaration.orderNumber,
        orderStatus: 'delivered',
        paymentStatus: 'paid',
        declarationId: declaration.id,
        adminNote: `Validé par ${safeAdminLabel}`,
      }),
    }).catch(() => {});

    const decls = readLocalList<PaymentDeclaration>(LOCAL_DECLARATIONS_KEY).map((d) =>
      d.id === declaration.id ? { ...d, status: 'paid' as const, adminNote: `Validé par ${safeAdminLabel}` } : d
    );
    writeLocalList(LOCAL_DECLARATIONS_KEY, decls);

    const orders = readLocalList<Order>(LOCAL_ORDERS_KEY);
    let targetOrder: Order | undefined;
    const updatedOrders = orders.map((o) => {
      if (o.id === declaration.orderId || o.orderNumber === declaration.orderNumber) {
        targetOrder = { ...o, paymentStatus: 'paid', orderStatus: 'delivered', updatedAt: now };
        return targetOrder;
      }
      return o;
    });
    writeLocalList(LOCAL_ORDERS_KEY, updatedOrders);

    if (!targetOrder) {
      const all = await this.getAllOrders(adminUser.email);
      targetOrder = all.find((o) => o.orderNumber === declaration.orderNumber || o.id === declaration.orderId);
    }

    if (targetOrder) {
      await deliveryService.unlockOrderItemsForMember(targetOrder, adminUser.email);
    }

    await deliveryService.createNotification({
      userId: declaration.userId,
      orderId: declaration.orderId,
      type: 'payment_validated',
      title: `Paiement validé (${declaration.orderNumber})`,
      message:
        'Votre paiement Mobile Money a été confirmé ! Vos ressources ou avantages sont maintenant disponibles dans votre espace membre.',
    });

    if (declaration.userEmail) {
      fetch('/api/orders/send-confirmation-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail: adminUser.email,
          to: declaration.userEmail,
          customerName: declaration.userName || 'Membre SANDRINO',
          orderNumber: declaration.orderNumber,
          amount: declaration.amountSent,
          paymentMethod: declaration.paymentMethod,
          items: targetOrder?.items || [],
        }),
      }).catch(() => {});
    }

    await affiliationService.syncOrderPaymentStatus({
      orderNumber: declaration.orderNumber,
      paymentStatus: 'paid',
      amountPaid: declaration.amountSent,
      adminEmail: adminUser.email,
    });

    this.logAudit({
      action: `Paiement validé pour ${declaration.orderNumber} (${declaration.amountSent.toLocaleString('fr-FR')} FCFA)`,
      target_type: 'payment',
      target_id: declaration.orderNumber,
      admin_id: adminUser.id,
      admin_email: adminUser.email,
      details: { paymentMethod: declaration.paymentMethod, senderPhone: declaration.senderPhone },
    }).catch(() => {});
  },

  async rejectPaymentDeclaration(
    declaration: PaymentDeclaration,
    reason: string,
    adminUser: { id: string; email: string }
  ): Promise<void> {
    const now = new Date().toISOString();
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'le refus du paiement'));
    }

    if (ready && isSupabaseAvailable()) {
      const { error: declErr } = await supabase
        .from('payment_declarations')
        .update({ status: 'rejected', admin_note: reason })
        .eq('id', declaration.id);
      if (declErr) {
        throw new Error(formatSupabaseWriteError(declErr, 'le refus de cette déclaration'));
      }

      const { error: ordErr } = await supabase
        .from('orders')
        .update({ payment_status: 'rejected', updated_at: now })
        .eq('order_number', declaration.orderNumber);
      if (ordErr) {
        throw new Error(formatSupabaseWriteError(ordErr, 'la mise à jour de la commande'));
      }
    }

    fetch(`/api/orders/${encodeURIComponent(declaration.orderId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adminEmail: adminUser.email,
        orderNumber: declaration.orderNumber,
        paymentStatus: 'rejected',
        declarationId: declaration.id,
        adminNote: reason,
      }),
    }).catch(() => {});

    const decls = readLocalList<PaymentDeclaration>(LOCAL_DECLARATIONS_KEY).map((d) =>
      d.id === declaration.id ? { ...d, status: 'rejected' as const, adminNote: reason } : d
    );
    writeLocalList(LOCAL_DECLARATIONS_KEY, decls);

    const orders = readLocalList<Order>(LOCAL_ORDERS_KEY).map((o) =>
      o.id === declaration.orderId || o.orderNumber === declaration.orderNumber
        ? { ...o, paymentStatus: 'rejected' as const, updatedAt: now }
        : o
    );
    writeLocalList(LOCAL_ORDERS_KEY, orders);

    await subscriptionService.rejectSubscriptionOrder(declaration.orderNumber, adminUser.email);

    await affiliationService.syncOrderPaymentStatus({
      orderNumber: declaration.orderNumber,
      paymentStatus: 'rejected',
      adminEmail: adminUser.email,
    });

    await deliveryService.createNotification({
      userId: declaration.userId,
      orderId: declaration.orderId,
      type: 'payment_rejected',
      title: `Vérification requise (${declaration.orderNumber})`,
      message: `Votre déclaration de paiement n'a pas pu être validée : ${reason || 'Merci de vérifier la référence et de nous contacter.'}`,
    });

    this.logAudit({
      action: `Paiement refusé pour ${declaration.orderNumber}`,
      target_type: 'payment',
      target_id: declaration.orderNumber,
      admin_id: adminUser.id,
      admin_email: adminUser.email,
      details: { reason },
    }).catch(() => {});
  },

  async deleteVerifiedDeclaration(
    declaration: PaymentDeclaration,
    adminUser: { id: string; email: string }
  ): Promise<void> {
    if (declaration.status !== 'paid' && declaration.status !== 'rejected') {
      throw new Error('Seuls les paiements déjà vérifiés (validés ou refusés) peuvent être supprimés.');
    }

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression de ce paiement'));
    }

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase
        .from('payment_declarations')
        .delete()
        .eq('id', declaration.id);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression de ce paiement'));
      }
    }

    const decls = readLocalList<PaymentDeclaration>(LOCAL_DECLARATIONS_KEY).filter(
      (d) => d.id !== declaration.id
    );
    writeLocalList(LOCAL_DECLARATIONS_KEY, decls);

    fetch(
      `/api/admin/payment-declarations/${encodeURIComponent(
        declaration.id
      )}?adminEmail=${encodeURIComponent(adminUser.email)}`,
      { method: 'DELETE' }
    ).catch(() => {});

    this.logAudit({
      action: `Paiement vérifié supprimé : ${declaration.orderNumber}`,
      target_type: 'payment',
      target_id: declaration.orderNumber,
      admin_id: adminUser.id,
      admin_email: adminUser.email,
      details: { status: declaration.status, amountSent: declaration.amountSent },
    }).catch(() => {});
  },

  async deleteAllVerifiedDeclarations(
    declarations: PaymentDeclaration[],
    adminUser: { id: string; email: string }
  ): Promise<number> {
    const targets = declarations.filter(
      (d) => d.status === 'paid' || d.status === 'rejected'
    );
    if (targets.length === 0) return 0;

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression des paiements vérifiés'));
    }

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase
        .from('payment_declarations')
        .delete()
        .in('status', ['paid', 'rejected']);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression des paiements vérifiés'));
      }
    }

    const targetIds = new Set(targets.map((d) => d.id));
    const remaining = readLocalList<PaymentDeclaration>(LOCAL_DECLARATIONS_KEY).filter(
      (d) => !targetIds.has(d.id) && d.status !== 'paid' && d.status !== 'rejected'
    );
    writeLocalList(LOCAL_DECLARATIONS_KEY, remaining);

    fetch(
      `/api/admin/payment-declarations?adminEmail=${encodeURIComponent(adminUser.email)}`,
      { method: 'DELETE' }
    ).catch(() => {});

    this.logAudit({
      action: `${targets.length} paiement(s) déjà vérifié(s) supprimé(s)`,
      target_type: 'payment',
      target_id: 'bulk_verified_declarations',
      admin_id: adminUser.id,
      admin_email: adminUser.email,
      details: { count: targets.length },
    }).catch(() => {});

    return targets.length;
  },

  async updateOrderStatus(
    order: Order,
    orderStatus: OrderStatus,
    adminUser: { id: string; email: string }
  ): Promise<void> {
    const now = new Date().toISOString();
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la commande'));
    }

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase
        .from('orders')
        .update({ order_status: orderStatus, updated_at: now })
        .eq('order_number', order.orderNumber);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'le statut de cette commande'));
      }
    }

    fetch(`/api/orders/${encodeURIComponent(order.id)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adminEmail: adminUser.email,
        orderNumber: order.orderNumber,
        orderStatus,
      }),
    }).catch(() => {});

    const orders = readLocalList<Order>(LOCAL_ORDERS_KEY).map((o) =>
      o.id === order.id || o.orderNumber === order.orderNumber
        ? { ...o, orderStatus, updatedAt: now }
        : o
    );
    writeLocalList(LOCAL_ORDERS_KEY, orders);

    if (orderStatus === 'delivered') {
      await deliveryService.unlockOrderItemsForMember(order, adminUser.email);
    }

    this.logAudit({
      action: `Statut commande ${order.orderNumber} -> ${orderStatus}`,
      target_type: 'order',
      target_id: order.orderNumber,
      admin_id: adminUser.id,
      admin_email: adminUser.email,
      details: { orderStatus },
    }).catch(() => {});
  },

  async deleteOrder(
    order: Order,
    adminUser: { id: string; email: string }
  ): Promise<void> {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression de cette commande'));
    }

    if (ready && isSupabaseAvailable()) {
      const { error: declErr } = await supabase
        .from('payment_declarations')
        .delete()
        .eq('order_number', order.orderNumber);
      if (declErr) {
        throw new Error(formatSupabaseWriteError(declErr, 'la suppression de la déclaration liée'));
      }

      const { error: ordErr } = await supabase
        .from('orders')
        .delete()
        .eq('order_number', order.orderNumber);
      if (ordErr) {
        throw new Error(formatSupabaseWriteError(ordErr, 'la suppression de cette commande'));
      }
    }

    fetch(
      `/api/orders/${encodeURIComponent(order.id)}?adminEmail=${encodeURIComponent(
        adminUser.email
      )}&orderNumber=${encodeURIComponent(order.orderNumber)}`,
      { method: 'DELETE' }
    ).catch(() => {});

    const nextOrders = readLocalList<Order>(LOCAL_ORDERS_KEY).filter(
      (o) => o.id !== order.id && o.orderNumber !== order.orderNumber
    );
    writeLocalList(LOCAL_ORDERS_KEY, nextOrders);

    const nextDecls = readLocalList<PaymentDeclaration>(LOCAL_DECLARATIONS_KEY).filter(
      (d) => d.orderId !== order.id && d.orderNumber !== order.orderNumber
    );
    writeLocalList(LOCAL_DECLARATIONS_KEY, nextDecls);

    this.logAudit({
      action: `Commande supprimée : ${order.orderNumber}`,
      target_type: 'order',
      target_id: order.orderNumber,
      admin_id: adminUser.id,
      admin_email: adminUser.email,
      details: { totalAmount: order.totalAmount, paymentStatus: order.paymentStatus },
    }).catch(() => {});
  },

  async getPaymentSettings(): Promise<PaymentSettings> {
    return deliveryService.getPaymentSettings();
  },

  async updatePaymentSettings(
    settings: PaymentSettings,
    adminUser: { id: string; email: string }
  ): Promise<PaymentSettings> {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'les paramètres Mobile Money'));
    }

    let merged = { ...DEFAULT_PAYMENT_SETTINGS, ...settings };

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('payment_settings').upsert({
        id: 'default',
        settings: merged,
        updated_at: new Date().toISOString(),
        updated_by: adminUser.email,
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'les paramètres Mobile Money'));
      }
    }

    try {
      const res = await fetch('/api/admin/payment-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail: adminUser.email,
          settings: merged,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && json?.settings) {
        merged = { ...DEFAULT_PAYMENT_SETTINGS, ...json.settings };
      }
    } catch {
      // non-fatal across Vercel lambdas; Supabase already persisted
    }

    try {
      localStorage.setItem(LOCAL_PAYMENT_SETTINGS_KEY, JSON.stringify(merged));
    } catch {
      // ignore
    }

    await supportService.updateSettings(
      {
        whatsappNumber: merged.whatsappNumber,
        supportEmail: merged.supportEmail,
      },
      adminUser
    );

    this.logAudit({
      action: 'Paramètres Mobile Money mis à jour',
      target_type: 'settings',
      target_id: 'payment_settings',
      admin_id: adminUser.id,
      admin_email: adminUser.email,
      details: {
        tmoneyEnabled: merged.tmoneyEnabled,
        tmoneyNumber: merged.tmoneyNumber,
        moovEnabled: merged.moovEnabled,
        moovNumber: merged.moovNumber,
      },
    }).catch(() => {});

    return merged;
  },

  async getAllSubscriptions(): Promise<UserSubscription[]> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('subscriptions')
          .select('*')
          .order('updated_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          return data.map((s: any) => ({
            id: s.id,
            userId: s.user_id,
            planId: s.plan_id,
            planName: s.plan_name,
            price: Number(s.price) || 0,
            status: s.status || 'active',
            startDate: s.start_date,
            expiryDate: s.expiry_date,
            features: Array.isArray(s.features) ? s.features : [],
          }));
        }
      } catch {
        // fallback below
      }
    }

    const list: UserSubscription[] = [];
    try {
      const raw = localStorage.getItem(LOCAL_USER_SUBS_KEY);
      if (raw) {
        const map = JSON.parse(raw) as Record<string, UserSubscription>;
        for (const sub of Object.values(map)) {
          if (!list.some((s) => s.userId === sub.userId)) {
            list.push(sub);
          }
        }
      }
    } catch {
      // ignore
    }

    return list;
  },

  async logAudit(log: Omit<AuditLog, 'id' | 'created_at'>) {
    const AUDIT_TTL_MS = 24 * 60 * 60 * 1000;
    const cutoffMs = Date.now() - AUDIT_TTL_MS;
    const cutoffIso = new Date(cutoffMs).toISOString();
    const safeAdminEmail =
      log.admin_email?.trim().toLowerCase() === 'petitsandrino1@gmail.com'
        ? 'Administration SANDRINO'
        : log.admin_email;
    const entry: AuditLog = {
      ...log,
      admin_email: safeAdminEmail,
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      created_at: new Date().toISOString(),
    };

    try {
      const list = readLocalList<AuditLog>(LOCAL_STORAGE_AUDIT_LOGS_KEY).filter((item) => {
        const ts = Date.parse(item.created_at);
        return Number.isFinite(ts) && ts >= cutoffMs;
      });
      list.unshift(entry);
      writeLocalList(LOCAL_STORAGE_AUDIT_LOGS_KEY, list.slice(0, 200));
    } catch {
      // ignore
    }

    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const safeAdminId =
        entry.admin_id && uuidRegex.test(entry.admin_id) ? entry.admin_id : null;
      try {
        await supabase.from('admin_audit_logs').delete().lt('created_at', cutoffIso);
      } catch {
        // non-fatal
      }
      try {
        await supabase.from('admin_audit_logs').insert([
          {
            action: entry.action,
            target_type: entry.target_type,
            target_id: entry.target_id,
            admin_id: safeAdminId,
            admin_email: entry.admin_email,
            details: entry.details,
            created_at: entry.created_at,
          },
        ]);
      } catch {
        // non-fatal
      }
    }
  },

  async getAuditLogs(): Promise<AuditLog[]> {
    const AUDIT_TTL_MS = 24 * 60 * 60 * 1000;
    const cutoffMs = Date.now() - AUDIT_TTL_MS;
    const cutoffIso = new Date(cutoffMs).toISOString();
    const filterRecent = (rows: AuditLog[]) =>
      rows.filter((item) => {
        const ts = Date.parse(item.created_at);
        return Number.isFinite(ts) && ts >= cutoffMs;
      });

    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      try {
        await supabase.from('admin_audit_logs').delete().lt('created_at', cutoffIso);
      } catch {
        // non-fatal cleanup
      }
      try {
        const { data, error } = await supabase
          .from('admin_audit_logs')
          .select('*')
          .gte('created_at', cutoffIso)
          .order('created_at', { ascending: false })
          .limit(100);

        if (!error && Array.isArray(data)) {
          return filterRecent(data as AuditLog[]);
        }
      } catch {
        // ignore
      }
    }

    const local = readLocalList<AuditLog>(LOCAL_STORAGE_AUDIT_LOGS_KEY);
    const recent = filterRecent(local);
    if (recent.length !== local.length) {
      writeLocalList(LOCAL_STORAGE_AUDIT_LOGS_KEY, recent);
    }
    return recent;
  },

  async getAdminNotifications(
    adminEmail: string
  ): Promise<{ items: AdminNotification[]; unreadCount: number }> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('admin_notifications')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(200);

        if (!error && Array.isArray(data)) {
          const items = data.map(mapAdminNotificationRow);
          return {
            items,
            unreadCount: items.filter((n) => !n.isRead).length,
          };
        }
      } catch {
        // fallback below
      }
    }

    const res = await fetch(
      `/api/admin/notifications?adminEmail=${encodeURIComponent(adminEmail)}`,
      { cache: 'no-store' }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || 'Impossible de charger les notifications administratives.');
    }
    return {
      items: (json.items || []) as AdminNotification[],
      unreadCount: Number(json.unreadCount) || 0,
    };
  },

  async toggleAdminNotificationRead(
    adminEmail: string,
    notificationId: string,
    isRead?: boolean
  ): Promise<{ notification: AdminNotification; unreadCount: number }> {
    const ready = await ensureSupabaseReady(true);
    let updatedNotif: AdminNotification | null = null;
    let unreadCount = 0;

    if (ready && isSupabaseAvailable()) {
      const { data: existing, error: fetchErr } = await supabase
        .from('admin_notifications')
        .select('*')
        .eq('id', notificationId)
        .maybeSingle();

      if (fetchErr) {
        throw new Error(formatSupabaseWriteError(fetchErr, 'cette notification'));
      }
      if (existing) {
        const nextRead = typeof isRead === 'boolean' ? isRead : !existing.is_read;
        const { data: updatedRow, error: updErr } = await supabase
          .from('admin_notifications')
          .update({ is_read: nextRead })
          .eq('id', notificationId)
          .select()
          .single();
        if (updErr) {
          throw new Error(formatSupabaseWriteError(updErr, 'cette notification'));
        }
        updatedNotif = mapAdminNotificationRow(updatedRow);
        const { count } = await supabase
          .from('admin_notifications')
          .select('id', { count: 'exact', head: true })
          .eq('is_read', false);
        unreadCount = Number(count) || 0;
      }
    }

    try {
      const res = await fetch(
        `/api/admin/notifications/${encodeURIComponent(notificationId)}/toggle`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ adminEmail, isRead }),
        }
      );
      const json = await res.json().catch(() => null);
      if (!updatedNotif && res.ok && json?.ok) {
        return {
          notification: json.notification as AdminNotification,
          unreadCount: Number(json.unreadCount) || 0,
        };
      }
    } catch {
      // ignore if Supabase already updated
    }

    if (updatedNotif) {
      return { notification: updatedNotif, unreadCount };
    }
    throw new Error('Impossible de mettre à jour cette notification.');
  },

  async markAllAdminNotificationsRead(adminEmail: string): Promise<void> {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'les notifications'));
    }

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase
        .from('admin_notifications')
        .update({ is_read: true })
        .eq('is_read', false);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'les notifications'));
      }
    }

    fetch('/api/admin/notifications/read-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail }),
    }).catch(() => {});
  },

  async deleteReadAdminNotifications(
    adminEmail: string
  ): Promise<{ deletedCount: number; items: AdminNotification[]; unreadCount: number }> {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression des notifications'));
    }

    if (ready && isSupabaseAvailable()) {
      const { data: toDelete } = await supabase
        .from('admin_notifications')
        .select('id')
        .eq('is_read', true);

      const { error } = await supabase
        .from('admin_notifications')
        .delete()
        .eq('is_read', true);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression des notifications lues'));
      }

      fetch('/api/admin/notifications/read', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail }),
      }).catch(() => {});

      const fresh = await this.getAdminNotifications(adminEmail);
      return {
        deletedCount: Array.isArray(toDelete) ? toDelete.length : 0,
        items: fresh.items,
        unreadCount: fresh.unreadCount,
      };
    }

    const res = await fetch('/api/admin/notifications/read', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(
        json?.error || 'Impossible de supprimer les notifications déjà lues.'
      );
    }
    return {
      deletedCount: Number(json.deletedCount) || 0,
      items: (json.items || []) as AdminNotification[],
      unreadCount: Number(json.unreadCount) || 0,
    };
  },

  async deleteReadAdminNotificationById(
    adminEmail: string,
    notificationId: string
  ): Promise<{ unreadCount: number }> {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression de cette notification'));
    }

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase
        .from('admin_notifications')
        .delete()
        .eq('id', notificationId);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression de cette notification'));
      }

      fetch(`/api/admin/notifications/${encodeURIComponent(notificationId)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail }),
      }).catch(() => {});

      const { count } = await supabase
        .from('admin_notifications')
        .select('id', { count: 'exact', head: true })
        .eq('is_read', false);
      return { unreadCount: Number(count) || 0 };
    }

    const res = await fetch(
      `/api/admin/notifications/${encodeURIComponent(notificationId)}`,
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail }),
      }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(
        json?.error || 'Impossible de supprimer cette notification déjà lue.'
      );
    }
    return {
      unreadCount: Number(json.unreadCount) || 0,
    };
  },

  async clearAllAdminNotifications(adminEmail: string): Promise<{ deletedCount: number }> {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'le vidage des notifications'));
    }

    if (ready && isSupabaseAvailable()) {
      const { data: existing } = await supabase
        .from('admin_notifications')
        .select('id');
      const { error } = await supabase
        .from('admin_notifications')
        .delete()
        .neq('id', '__never__');
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'le vidage des notifications'));
      }

      fetch('/api/admin/notifications/all', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail }),
      }).catch(() => {});

      return { deletedCount: Array.isArray(existing) ? existing.length : 0 };
    }

    const res = await fetch('/api/admin/notifications/all', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || 'Impossible de vider les notifications administratives.');
    }
    return { deletedCount: Number(json.deletedCount) || 0 };
  },

  async broadcastFeatureAnnouncement(
    adminEmail: string,
    title: string,
    message: string
  ): Promise<number> {
    const cleanTitle = String(title || '').trim();
    const cleanMessage = String(message || '').trim();
    if (!cleanTitle || !cleanMessage) {
      throw new Error("Titre et message obligatoires pour diffuser une annonce.");
    }

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), "l'annonce aux membres"));
    }

    if (ready && isSupabaseAvailable()) {
      const { data: profiles, error: profErr } = await supabase
        .from('profiles')
        .select('id, status')
        .eq('status', 'active');

      if (profErr) {
        throw new Error(formatSupabaseWriteError(profErr, 'la liste des membres'));
      }

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const recipients = (profiles || []).filter((p: any) => p?.id && uuidRegex.test(String(p.id)));
      if (recipients.length === 0) {
        return 0;
      }

      const nowIso = new Date().toISOString();
      const rows = recipients.map((p: any) => ({
        user_id: p.id,
        type: 'feature_announcement',
        category: 'announcements',
        title: cleanTitle,
        message: cleanMessage,
        is_read: false,
        created_at: nowIso,
      }));

      const { error: insErr } = await supabase.from('member_notifications').insert(rows);
      if (insErr) {
        throw new Error(formatSupabaseWriteError(insErr, "la diffusion de l'annonce"));
      }

      fetch('/api/admin/notifications/broadcast-feature', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail, title: cleanTitle, message: cleanMessage }),
      }).catch(() => {});

      return rows.length;
    }

    const res = await fetch('/api/admin/notifications/broadcast-feature', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail, title: cleanTitle, message: cleanMessage }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || "Impossible de diffuser l'annonce aux membres.");
    }
    return Number(json.sentCount) || 0;
  },

  async getNotificationSettings(adminEmail: string): Promise<NotificationSettings> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('notification_settings')
          .select('settings')
          .eq('id', 'default')
          .maybeSingle();
        if (!error && data?.settings) {
          return { ...DEFAULT_NOTIFICATION_SETTINGS, ...data.settings };
        }
      } catch {
        // fallback below
      }
    }

    const res = await fetch(
      `/api/admin/notification-settings?adminEmail=${encodeURIComponent(adminEmail)}`,
      { cache: 'no-store' }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      return { ...DEFAULT_NOTIFICATION_SETTINGS };
    }
    return { ...DEFAULT_NOTIFICATION_SETTINGS, ...json.settings };
  },

  async updateNotificationSettings(
    adminEmail: string,
    settings: Partial<NotificationSettings>
  ): Promise<NotificationSettings> {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'les paramètres de notification'));
    }

    const current = await this.getNotificationSettings(adminEmail);
    const merged: NotificationSettings = { ...current, ...settings };

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('notification_settings').upsert({
        id: 'default',
        settings: merged,
        updated_at: new Date().toISOString(),
        updated_by: adminEmail,
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'les paramètres de notification'));
      }
    }

    try {
      const res = await fetch('/api/admin/notification-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail, settings: merged }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && json?.settings) {
        return json.settings as NotificationSettings;
      }
    } catch {
      // non-fatal across Vercel lambdas
    }

    return merged;
  },

  async getAdminMemberActivity(
    userId: string,
    adminEmail: string
  ): Promise<AdminMemberActivityDetail> {
    const res = await fetch(
      `/api/admin/members/${encodeURIComponent(userId)}/activity?adminEmail=${encodeURIComponent(adminEmail)}`,
      { cache: 'no-store' }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.detail) {
      throw new Error(json?.error || 'Impossible de charger la fiche membre 360°.');
    }
    return json.detail as AdminMemberActivityDetail;
  },
};
