import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import {
  DEFAULT_PAYMENT_SETTINGS,
  PaymentSettings,
  Order,
  OrderItem,
  PaymentDeclaration,
  PurchasedProduct,
  ProductDigitalFile,
  MemberNotification,
  SUBSCRIPTION_PLANS,
} from '../types/sandrino';
import { subscriptionService } from './subscriptionService';
import { productService } from './productService';

const LOCAL_ORDERS_KEY = 'sandrino_orders';
const LOCAL_DECLARATIONS_KEY = 'sandrino_payment_declarations';
const LOCAL_PURCHASES_KEY = 'sandrino_purchased_products';
const LOCAL_NOTIFS_KEY = 'sandrino_member_notifications';
const LOCAL_PAYMENT_SETTINGS_KEY = 'sandrino_payment_settings';

const isValidUuid = (id?: string | null): boolean =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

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

export const deliveryService = {
  async getPaymentSettings(): Promise<PaymentSettings> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('payment_settings')
          .select('settings')
          .eq('id', 'default')
          .maybeSingle();

        if (!error && data?.settings) {
          const merged = { ...DEFAULT_PAYMENT_SETTINGS, ...data.settings };
          try {
            localStorage.setItem(LOCAL_PAYMENT_SETTINGS_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch('/api/payment-settings', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json?.settings) {
          const merged = { ...DEFAULT_PAYMENT_SETTINGS, ...json.settings };
          try {
            localStorage.setItem(LOCAL_PAYMENT_SETTINGS_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        }
      }
    } catch {
      // fallback below
    }

    try {
      const raw = localStorage.getItem(LOCAL_PAYMENT_SETTINGS_KEY);
      if (raw) {
        return { ...DEFAULT_PAYMENT_SETTINGS, ...JSON.parse(raw) };
      }
    } catch {
      // ignore
    }

    return DEFAULT_PAYMENT_SETTINGS;
  },

  getLocalPaymentSettingsSync(): PaymentSettings {
    try {
      const raw = localStorage.getItem(LOCAL_PAYMENT_SETTINGS_KEY);
      if (raw) {
        return { ...DEFAULT_PAYMENT_SETTINGS, ...JSON.parse(raw) };
      }
    } catch {
      // ignore
    }
    return DEFAULT_PAYMENT_SETTINGS;
  },

  async createOrder(params: {
    userId: string;
    userEmail?: string;
    userName?: string;
    items: OrderItem[];
    totalAmount: number;
    paymentMethod?: string;
  }): Promise<Order> {
    const now = new Date().toISOString();
    const orderNumber = `SND-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
    const localId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const newOrder: Order = {
      id: localId,
      orderNumber,
      userId: params.userId,
      userEmail: params.userEmail,
      userName: params.userName,
      items: params.items,
      totalAmount: Math.max(0, Math.round(params.totalAmount)),
      orderStatus: 'pending',
      paymentStatus: 'pending_payment',
      paymentMethod: params.paymentMethod,
      createdAt: now,
      updatedAt: now,
    };

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && isValidUuid(params.userId) && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'cette commande'));
    }

    if (ready && isSupabaseAvailable() && isValidUuid(params.userId)) {
      const { data, error } = await supabase
        .from('orders')
        .insert([
          {
            order_number: orderNumber,
            user_id: params.userId,
            items: params.items,
            total_amount: newOrder.totalAmount,
            order_status: 'pending',
            payment_status: 'pending_payment',
            payment_method: params.paymentMethod || null,
            created_at: now,
            updated_at: now,
          },
        ])
        .select()
        .single();

      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'cette commande'));
      }
      if (data) {
        newOrder.id = data.id;
      }
    }

    const list = readLocalList<Order>(LOCAL_ORDERS_KEY);
    list.unshift(newOrder);
    writeLocalList(LOCAL_ORDERS_KEY, list);

    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order: newOrder }),
    }).catch(() => {});

    return newOrder;
  },

  async submitPaymentDeclaration(params: {
    order: Order;
    paymentMethod: string;
    senderPhone: string;
    amountSent: number;
    transactionRef?: string;
    paymentDate: string;
    receiptFile?: File | null;
  }): Promise<PaymentDeclaration> {
    const now = new Date().toISOString();
    let receiptUrl: string | undefined;

    if (params.receiptFile) {
      if (isSupabaseAvailable() && isValidUuid(params.order.userId)) {
        try {
          const ext = params.receiptFile.name.split('.').pop() || 'png';
          const path = `receipts/${params.order.userId}/${Date.now()}.${ext}`;
          const { error: uploadErr } = await supabase.storage
            .from('private_receipts')
            .upload(path, params.receiptFile);
          if (!uploadErr) {
            receiptUrl = path;
          }
        } catch {
          // ignore storage upload failure
        }
      } else {
        receiptUrl = params.receiptFile.name;
      }
    }

    const declaration: PaymentDeclaration = {
      id: `decl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      orderId: params.order.id,
      orderNumber: params.order.orderNumber,
      userId: params.order.userId,
      userEmail: params.order.userEmail,
      userName: params.order.userName,
      paymentMethod: params.paymentMethod,
      senderPhone: params.senderPhone.trim(),
      amountSent: params.amountSent,
      transactionRef: params.transactionRef?.trim() || undefined,
      paymentDate: params.paymentDate,
      receiptUrl,
      status: 'payment_declared',
      createdAt: now,
    };

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && isValidUuid(params.order.userId) && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'cette déclaration de paiement'));
    }

    if (ready && isSupabaseAvailable() && isValidUuid(params.order.userId)) {
      const { data, error } = await supabase
        .from('payment_declarations')
        .insert([
          {
            order_id: params.order.id,
            order_number: params.order.orderNumber,
            user_id: params.order.userId,
            user_email: params.order.userEmail || null,
            payment_method: params.paymentMethod,
            sender_phone: declaration.senderPhone,
            amount_sent: declaration.amountSent,
            transaction_ref: declaration.transactionRef || null,
            payment_date: params.paymentDate,
            receipt_url: receiptUrl || null,
            status: 'payment_declared',
          },
        ])
        .select()
        .single();

      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'cette déclaration de paiement'));
      }
      if (data) {
        declaration.id = data.id;
      }
    }

    const declarations = readLocalList<PaymentDeclaration>(LOCAL_DECLARATIONS_KEY);
    declarations.unshift(declaration);
    writeLocalList(LOCAL_DECLARATIONS_KEY, declarations);

    // Update local order status
    const orders = readLocalList<Order>(LOCAL_ORDERS_KEY);
    const updatedOrders = orders.map((o) =>
      o.id === params.order.id || o.orderNumber === params.order.orderNumber
        ? {
            ...o,
            paymentStatus: 'payment_declared' as const,
            paymentMethod: params.paymentMethod,
            paymentDetails: {
              senderPhone: declaration.senderPhone,
              transactionRef: declaration.transactionRef,
              paymentDate: declaration.paymentDate,
              receiptUrl,
            },
            updatedAt: now,
          }
        : o
    );
    writeLocalList(LOCAL_ORDERS_KEY, updatedOrders);

    fetch('/api/payment-declarations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ declaration }),
    }).catch(() => {});

    await this.createNotification({
      userId: params.order.userId,
      orderId: params.order.id,
      type: 'info',
      title: `Paiement déclaré (${params.order.orderNumber})`,
      message: `Votre déclaration ${params.paymentMethod} de ${params.amountSent.toLocaleString('fr-FR')} FCFA a bien été transmise pour validation.`,
    });

    return declaration;
  },

  async getMemberOrders(userId: string): Promise<Order[]> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      try {
        const { data, error } = await supabase
          .from('orders')
          .select('*')
          .eq('user_id', userId)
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
      const res = await fetch(`/api/orders?userId=${encodeURIComponent(userId)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json.orders)) {
          list = json.orders as Order[];
        }
      }
    } catch {
      // ignore
    }

    const local = readLocalList<Order>(LOCAL_ORDERS_KEY).filter((o) => o.userId === userId);
    for (const item of local) {
      if (!list.some((o) => o.orderNumber === item.orderNumber || o.id === item.id)) {
        list.push(item);
      }
    }

    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async deleteOrder(order: Order, userId: string): Promise<void> {
    if (!userId || order.userId !== userId) {
      throw new Error('Vous ne pouvez supprimer que vos propres commandes.');
    }

    try {
      await fetch(
        `/api/orders/${encodeURIComponent(order.id)}?userId=${encodeURIComponent(
          userId
        )}&orderNumber=${encodeURIComponent(order.orderNumber)}`,
        { method: 'DELETE' }
      );
    } catch {
      // non-fatal across Vercel lambdas; Supabase deletion below is authoritative
    }

    const nextOrders = readLocalList<Order>(LOCAL_ORDERS_KEY).filter(
      (o) => o.id !== order.id && o.orderNumber !== order.orderNumber
    );
    writeLocalList(LOCAL_ORDERS_KEY, nextOrders);

    const nextDecls = readLocalList<PaymentDeclaration>(LOCAL_DECLARATIONS_KEY).filter(
      (d) => d.orderId !== order.id && d.orderNumber !== order.orderNumber
    );
    writeLocalList(LOCAL_DECLARATIONS_KEY, nextDecls);

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && isValidUuid(userId) && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression de cette commande'));
    }

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      const { error: declErr } = await supabase
        .from('payment_declarations')
        .delete()
        .eq('order_number', order.orderNumber)
        .eq('user_id', userId);
      if (declErr) {
        throw new Error(formatSupabaseWriteError(declErr, 'la suppression de cette commande'));
      }
      const { error: ordErr } = await supabase
        .from('orders')
        .delete()
        .eq('order_number', order.orderNumber)
        .eq('user_id', userId);
      if (ordErr) {
        throw new Error(formatSupabaseWriteError(ordErr, 'la suppression de cette commande'));
      }
    }
  },

  async getPurchasedProducts(userId: string): Promise<PurchasedProduct[]> {
    const ready = await ensureSupabaseReady();
    let catalogProducts: Array<{ id: string; files?: ProductDigitalFile[]; filePath?: string; fileUrl?: string; fileName?: string }> = [];
    try {
      catalogProducts = await productService.getAllProducts();
    } catch {
      catalogProducts = productService.getLocalProductsSync();
    }
    const catalogById = new Map(catalogProducts.map((c) => [c.id, c]));

    const enrichPurchased = (item: PurchasedProduct): PurchasedProduct => {
      const cat = catalogById.get(item.productId);
      const rowFiles = Array.isArray(item.files) && item.files.length > 0 ? item.files : undefined;
      const catFiles = cat?.files && cat.files.length > 0 ? cat.files : undefined;
      const resolvedFiles =
        catFiles && (!rowFiles || catFiles.length > rowFiles.length)
          ? catFiles
          : rowFiles ||
            (item.filePath || item.fileUrl
              ? [
                  {
                    id: `file-${item.id}`,
                    fileName: item.fileName || `${item.productName}.pdf`,
                    filePath: item.filePath || `products/${item.productId}.pdf`,
                    ...(item.fileUrl ? { fileUrl: item.fileUrl } : {}),
                  },
                ]
              : undefined);
      const firstFile = resolvedFiles?.[0];
      return {
        ...item,
        filePath: item.filePath || firstFile?.filePath || cat?.filePath,
        fileUrl: item.fileUrl || firstFile?.fileUrl || cat?.fileUrl,
        fileName: item.fileName || firstFile?.fileName || cat?.fileName,
        files: resolvedFiles,
      };
    };

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      try {
        const { data, error } = await supabase
          .from('purchased_products')
          .select('*')
          .eq('user_id', userId)
          .order('purchase_date', { ascending: false });

        if (!error && Array.isArray(data)) {
          const mapped: PurchasedProduct[] = data.map((p: any) =>
            enrichPurchased({
              id: p.id,
              userId: p.user_id,
              productId: p.product_id,
              productName: p.product_name,
              category: p.category,
              image: p.image,
              format: p.format,
              orderId: p.order_id,
              fileAvailable: Boolean(p.file_available),
              filePath: p.file_path,
              files: Array.isArray(p.digital_files) ? p.digital_files : undefined,
              purchaseDate: p.purchase_date,
            })
          );
          writeLocalList(LOCAL_PURCHASES_KEY, mapped);
          return mapped;
        }
      } catch {
        // fallback below
      }
    }

    return readLocalList<PurchasedProduct>(LOCAL_PURCHASES_KEY)
      .filter((p) => p.userId === userId)
      .map(enrichPurchased);
  },

  async unlockOrderItemsForMember(
    order: Order,
    adminEmail = ''
  ): Promise<void> {
    const now = new Date().toISOString();
    const ready = await ensureSupabaseReady(true);
    const purchases = readLocalList<PurchasedProduct>(LOCAL_PURCHASES_KEY);

    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la livraison de la commande'));
    }

    const productItems = order.items.filter((i) => i.type === 'product');
    let catalogList: Awaited<ReturnType<typeof productService.getAllProducts>> = [];
    let existingCloudPurchases: any[] = [];

    if (productItems.length > 0) {
      try {
        catalogList = await productService.getAllProducts();
      } catch {
        catalogList = productService.getLocalProductsSync();
      }
    }

    if (ready && isSupabaseAvailable() && productItems.length > 0 && isValidUuid(order.userId)) {
      const { data: purRows } = await supabase
        .from('purchased_products')
        .select('product_id, order_id')
        .eq('user_id', order.userId)
        .eq('order_id', order.id);
      existingCloudPurchases = Array.isArray(purRows) ? purRows : [];
    }

    for (const item of order.items) {
      if (item.type === 'product') {
        const alreadyCloud = existingCloudPurchases.some(
          (p) => p.product_id === item.id && p.order_id === order.id
        );
        const alreadyLocal = purchases.some(
          (p) => p.userId === order.userId && p.productId === item.id && p.orderId === order.id
        );
        if (!alreadyCloud && !alreadyLocal) {
          const found = catalogList.find((p) => p.id === item.id);
          const resolvedFiles: ProductDigitalFile[] | undefined =
            found?.files && found.files.length > 0
              ? found.files
              : found?.filePath || found?.fileUrl
              ? [
                  {
                    id: `file-${item.id}`,
                    fileName: found.fileName || `${item.title}.pdf`,
                    filePath: found.filePath || `products/${item.id}.pdf`,
                    ...(found.fileUrl ? { fileUrl: found.fileUrl } : {}),
                    ...(found.fileSize ? { fileSize: found.fileSize } : {}),
                  },
                ]
              : undefined;

          const entry: PurchasedProduct = {
            id: `pur-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            userId: order.userId,
            productId: item.id,
            productName: item.title,
            category: found?.category || 'Ressource numérique',
            image: item.image || found?.image || 'shop_banner',
            format: item.format || found?.format || 'PDF',
            orderId: order.id,
            fileAvailable: true,
            filePath: resolvedFiles?.[0]?.filePath || found?.filePath || `products/${item.id}.pdf`,
            fileUrl: resolvedFiles?.[0]?.fileUrl || found?.fileUrl,
            fileName: resolvedFiles?.[0]?.fileName || found?.fileName,
            files: resolvedFiles,
            purchaseDate: now,
          };
          purchases.unshift(entry);

          if (ready && isSupabaseAvailable() && isValidUuid(order.userId)) {
            const baseRow = {
              user_id: order.userId,
              product_id: item.id,
              product_name: item.title,
              category: entry.category,
              image: entry.image,
              format: entry.format,
              order_id: order.id,
              file_available: true,
              file_path: entry.filePath,
              purchase_date: now,
            };
            let { error: purchaseErr } = await supabase
              .from('purchased_products')
              .insert([{ ...baseRow, digital_files: entry.files || [] }]);
            if (
              purchaseErr &&
              (purchaseErr.code === '42703' ||
                purchaseErr.code === 'PGRST204' ||
                String(purchaseErr.message || '').toLowerCase().includes('digital_files'))
            ) {
              const retry = await supabase.from('purchased_products').insert([baseRow]);
              purchaseErr = retry.error;
            }
            if (purchaseErr) {
              throw new Error(
                formatSupabaseWriteError(purchaseErr, `la livraison du produit « ${item.title} »`)
              );
            }
          }
        }
      } else if (item.type === 'subscription') {
        await subscriptionService.activateFromValidatedOrder({
          adminEmail,
          orderId: order.id,
          orderNumber: order.orderNumber,
          userId: order.userId,
          userEmail: order.userEmail,
          userName: order.userName,
          planId: item.id,
        });
      }
    }

    writeLocalList(LOCAL_PURCHASES_KEY, purchases);
  },

  async downloadProductResource(
    product: PurchasedProduct,
    specificFile?: ProductDigitalFile
  ): Promise<void> {
    const targetPath = specificFile?.filePath || product.filePath;
    const targetUrl = specificFile?.fileUrl || product.fileUrl;
    const targetName =
      specificFile?.fileName || product.fileName || `${product.productName}.pdf`;

    if (isSupabaseAvailable() && targetPath) {
      try {
        const { data } = await supabase.storage
          .from('digital-products')
          .createSignedUrl(targetPath, 120, { download: targetName });
        if (data?.signedUrl) {
          const link = document.createElement('a');
          link.href = data.signedUrl;
          link.download = targetName;
          document.body.appendChild(link);
          link.click();
          link.remove();
          return;
        }
      } catch {
        // fallback to direct fileUrl or generated resource pack
      }
    }

    if (targetUrl) {
      const link = document.createElement('a');
      link.href = targetUrl;
      link.download = targetName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      return;
    }

    const content = [
      '====================================================================',
      'SANDRINO — RESSOURCE NUMÉRIQUE OFFICIELLE',
      '====================================================================',
      `Document : ${product.productName}`,
      `Fichier  : ${targetName}`,
      `Format   : ${product.format || 'Guide Numérique'}`,
      `Date     : ${new Date(product.purchaseDate).toLocaleDateString('fr-FR')}`,
      `Référence commande : ${product.orderId || 'Accès Membre'}`,
      '',
      'Merci pour votre confiance envers SANDRINO (Pétit SANDRINO).',
      'Support & accompagnement : contact@sandrino.tg | +22892395727',
      '====================================================================',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${product.productName.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },

  async createNotification(params: {
    userId: string;
    orderId?: string;
    type: MemberNotification['type'];
    title: string;
    message: string;
    category?: string;
  }): Promise<void> {
    if (!params.userId) return;
    const now = new Date().toISOString();
    const notif: MemberNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: params.userId,
      orderId: params.orderId,
      type: params.type,
      title: params.title,
      message: params.message,
      isRead: false,
      createdAt: now,
    };

    const list = readLocalList<MemberNotification>(LOCAL_NOTIFS_KEY);
    list.unshift(notif);
    writeLocalList(LOCAL_NOTIFS_KEY, list.slice(0, 100));

    const ready = await ensureSupabaseReady(true);
    if (ready && isSupabaseAvailable() && isValidUuid(params.userId)) {
      const { error } = await supabase.from('member_notifications').insert([
        {
          user_id: params.userId,
          order_id: params.orderId || null,
          type: params.type,
          category: params.category || (params.orderId ? 'orders' : 'system'),
          title: params.title,
          message: params.message,
          is_read: false,
          created_at: now,
        },
      ]);
      if (error) {
        console.warn('member_notifications insert warning:', error.message);
      }
    }
  },

  async getNotifications(userId: string): Promise<MemberNotification[]> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      try {
        const { data, error } = await supabase
          .from('member_notifications')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          const mapped: MemberNotification[] = data.map((n: any) => ({
            id: n.id,
            userId: n.user_id,
            orderId: n.order_id,
            type: n.type,
            title: n.title,
            message: n.message,
            isRead: Boolean(n.is_read),
            createdAt: n.created_at,
          }));
          writeLocalList(LOCAL_NOTIFS_KEY, mapped);
          return mapped;
        }
      } catch {
        // fallback below
      }
    }

    let list: MemberNotification[] = [];
    try {
      const res = await fetch(
        `/api/member-notifications?userId=${encodeURIComponent(userId)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json.items)) {
          list = json.items as MemberNotification[];
        }
      }
    } catch {
      // ignore
    }

    const local = readLocalList<MemberNotification>(LOCAL_NOTIFS_KEY).filter(
      (n) => n.userId === userId
    );
    for (const item of local) {
      if (!list.some((n) => n.id === item.id || (n.title === item.title && n.createdAt === item.createdAt))) {
        list.push(item);
      }
    }

    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async markAllNotificationsRead(userId: string): Promise<void> {
    const ready = await ensureSupabaseReady(true);
    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      const { error } = await supabase
        .from('member_notifications')
        .update({ is_read: true })
        .eq('user_id', userId);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'vos notifications'));
      }
    }

    const local = readLocalList<MemberNotification>(LOCAL_NOTIFS_KEY).map((n) =>
      n.userId === userId ? { ...n, isRead: true } : n
    );
    writeLocalList(LOCAL_NOTIFS_KEY, local);

    fetch('/api/member-notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    }).catch(() => {});
  },

  async toggleNotificationRead(
    userId: string,
    notificationId: string,
    isRead?: boolean
  ): Promise<boolean> {
    const localList = readLocalList<MemberNotification>(LOCAL_NOTIFS_KEY);
    let nextState = typeof isRead === 'boolean' ? isRead : true;
    const localUpdated = localList.map((n) => {
      if (n.id === notificationId && n.userId === userId) {
        nextState = typeof isRead === 'boolean' ? isRead : !n.isRead;
        return { ...n, isRead: nextState };
      }
      return n;
    });
    writeLocalList(LOCAL_NOTIFS_KEY, localUpdated);

    const ready = await ensureSupabaseReady(true);
    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      const { error } = await supabase
        .from('member_notifications')
        .update({ is_read: nextState })
        .eq('id', notificationId)
        .eq('user_id', userId);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'cette notification'));
      }
    }

    fetch(
      `/api/member-notifications/${encodeURIComponent(notificationId)}/toggle`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, isRead: nextState }),
      }
    ).catch(() => {});

    return nextState;
  },

  async deleteReadNotifications(userId: string): Promise<number> {
    const localList = readLocalList<MemberNotification>(LOCAL_NOTIFS_KEY);
    const remaining = localList.filter((n) => !(n.userId === userId && n.isRead));
    let deletedCount = localList.length - remaining.length;

    const ready = await ensureSupabaseReady(true);
    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      const { data: toDelete } = await supabase
        .from('member_notifications')
        .select('id')
        .eq('user_id', userId)
        .eq('is_read', true);

      const { error } = await supabase
        .from('member_notifications')
        .delete()
        .eq('user_id', userId)
        .eq('is_read', true);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression des notifications lues'));
      }
      if (Array.isArray(toDelete)) {
        deletedCount = Math.max(deletedCount, toDelete.length);
      }
    }

    writeLocalList(LOCAL_NOTIFS_KEY, remaining);

    fetch('/api/member-notifications/read', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    }).catch(() => {});

    return deletedCount;
  },

  async deleteReadNotificationById(userId: string, notificationId: string): Promise<void> {
    const ready = await ensureSupabaseReady(true);
    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      const { error } = await supabase
        .from('member_notifications')
        .delete()
        .eq('id', notificationId)
        .eq('user_id', userId);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression de cette notification'));
      }
    }

    const localList = readLocalList<MemberNotification>(LOCAL_NOTIFS_KEY);
    const remaining = localList.filter(
      (n) => !(n.id === notificationId && n.userId === userId)
    );
    writeLocalList(LOCAL_NOTIFS_KEY, remaining);

    fetch(
      `/api/member-notifications/${encodeURIComponent(notificationId)}`,
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      }
    ).catch(() => {});
  },
};
