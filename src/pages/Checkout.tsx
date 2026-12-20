import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  Loader2,
  Phone,
  PlayCircle,
  ShieldCheck,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useShopCart } from '../context/ShopCartContext';
import { productService } from '../lib/productService';
import { serviceService } from '../lib/serviceService';
import { deliveryService } from '../lib/deliveryService';
import { subscriptionService } from '../lib/subscriptionService';
import { referralLoyaltyService } from '../lib/referralLoyaltyService';
import { affiliationService } from '../lib/affiliationService';
import { growthFeaturesService } from '../lib/growthFeaturesService';
import {
  DEFAULT_PAYMENT_SETTINGS,
  DocsPaymentRequest,
  MemberLoyaltyDiscount,
  PaymentSettings,
  Order,
  OrderItem,
  Product,
  ProductBundle,
  PromoCodeItem,
  Service,
  SubscriptionPlan,
  formatCreditsCount,
  formatDaysCount,
  sanitizeExternalPaymentUrl,
} from '../types/sandrino';
import { resolveMediaUrl } from '../lib/mediaAssets';
import { PageBanner } from '../components/ui/PageBanner';
import { Button } from '../components/ui/Button';
import {
  ProductPreOrderPreview,
  buildThreePreviewPages,
  sanitizeExternalVideoUrl,
} from '../components/shop/ProductPreOrderPreview';

export const Checkout = () => {
  const [searchParams] = useSearchParams();
  const { user, profile } = useAuth();
  const { cart, clearCart } = useShopCart();

  const checkoutMode = searchParams.get('mode') || '';
  const itemType = (searchParams.get('type') as 'product' | 'service' | 'subscription' | 'bundle') || 'product';
  const itemId = searchParams.get('id') || '';
  const resumeOrderNumber = searchParams.get('order') || '';

  const [loading, setLoading] = useState(true);
  const [orderItem, setOrderItem] = useState<OrderItem | null>(null);
  const [multiItems, setMultiItems] = useState<OrderItem[]>([]);
  const [selectedBundle, setSelectedBundle] = useState<ProductBundle | null>(null);
  const [existingOrder, setExistingOrder] = useState<Order | null>(null);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(() =>
    deliveryService.getLocalPaymentSettingsSync()
  );

  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [loyaltyDiscount, setLoyaltyDiscount] = useState<MemberLoyaltyDiscount | null>(null);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ promo: PromoCodeItem; discountAmount: number } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);

  // Mobile Money Declaration state
  const [paymentMethod, setPaymentMethod] = useState<'Mixx by Yas Togo' | 'Flooz Togo'>(
    'Mixx by Yas Togo'
  );
  const [payerName, setPayerName] = useState(profile?.full_name || '');
  const [senderPhone, setSenderPhone] = useState(profile?.phone || '');
  const [amountPaid, setAmountPaid] = useState<string>('');
  const [transactionRef, setTransactionRef] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [savingPending, setSavingPending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedPendingOrder, setSavedPendingOrder] = useState<Order | null>(null);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [submittedDocsPayment, setSubmittedDocsPayment] = useState<DocsPaymentRequest | null>(null);

  useEffect(() => {
    if (profile?.phone && !senderPhone) {
      setSenderPhone(profile.phone);
    }
    if (profile?.full_name && !payerName) {
      setPayerName(profile.full_name);
    }
  }, [profile]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const settingsPromise = deliveryService.getPaymentSettings();

        if (resumeOrderNumber && user) {
          const [settings, orders] = await Promise.all([
            settingsPromise,
            deliveryService.getMemberOrders(user.id),
          ]);
          if (!active) return;
          setPaymentSettings(settings);
          const foundOrder = orders.find(
            (o) => o.orderNumber === resumeOrderNumber || o.id === resumeOrderNumber
          );
          if (foundOrder) {
            setExistingOrder(foundOrder);
            if (foundOrder.items.length > 0) {
              setOrderItem(foundOrder.items[0]);
              setAmountPaid(String(foundOrder.totalAmount));
              if (foundOrder.items[0].type === 'product') {
                const prod = await productService.getProductById(foundOrder.items[0].id);
                if (prod && active) setSelectedProduct(prod);
              } else if (foundOrder.items[0].type === 'service') {
                const serv = await serviceService.getServiceById(foundOrder.items[0].id);
                if (serv && active) setSelectedService(serv);
              } else if (foundOrder.items[0].type === 'subscription') {
                const plansList = await subscriptionService.getAllPlans(false);
                const foundPlan = plansList.find((pl) => pl.id === foundOrder.items[0].id);
                if (foundPlan && active) setSelectedPlan(foundPlan);
              }
            }
          }
          return;
        }

        let itemPromise: Promise<void> = Promise.resolve();
        if (itemType === 'product' && itemId) {
          itemPromise = productService.getProductById(itemId).then((prod) => {
            if (prod && active) {
              setSelectedProduct(prod);
              setOrderItem({
                id: prod.id,
                title: prod.name,
                type: 'product',
                price: prod.price,
                quantity: 1,
                image: prod.image,
                format: prod.format,
              });
              setAmountPaid(String(prod.price));
            }
          });
        } else if (itemType === 'service' && itemId) {
          itemPromise = serviceService.getServiceById(itemId).then((serv) => {
            if (serv && active) {
              setSelectedService(serv);
              setOrderItem({
                id: serv.id,
                title: serv.title,
                type: 'service',
                price: serv.price,
                quantity: 1,
                image: serv.image,
                format: serv.duration,
              });
              setAmountPaid(String(serv.price));
            }
          });
        } else if (itemType === 'subscription' && itemId) {
          itemPromise = Promise.all([
            subscriptionService.getAllPlans(false),
            user ? referralLoyaltyService.getDiscountPreview(user.id, itemId) : Promise.resolve(null),
          ]).then(([plansList, discount]) => {
            const foundPlan = plansList.find((pl) => pl.id === itemId && pl.isActive && pl.price > 0);
            if (foundPlan && active) {
              setSelectedPlan(foundPlan);
              setLoyaltyDiscount(discount);
              const discountedPrice = discount
                ? Math.max(0, Math.round(foundPlan.price * (1 - discount.discountPercent / 100)))
                : foundPlan.price;
              setOrderItem({
                id: foundPlan.id,
                title: foundPlan.name,
                type: 'subscription',
                price: foundPlan.price,
                quantity: 1,
                format: `${formatCreditsCount(foundPlan.credits)} · ${
                  foundPlan.isSingleUse || !foundPlan.validityDays
                    ? 'Une seule utilisation'
                    : formatDaysCount(foundPlan.validityDays)
                }`,
              });
              setAmountPaid(String(discountedPrice));
            }
          });
        } else if (checkoutMode === 'cart') {
          const itemsFromCart: OrderItem[] = cart.map((c) => ({
            id: c.id,
            title: c.title,
            type: c.type,
            price: c.price,
            quantity: c.quantity || 1,
            image: c.image,
            format: c.format,
          }));
          if (itemsFromCart.length > 0 && active) {
            setMultiItems(itemsFromCart);
            setOrderItem(itemsFromCart[0]);
            const total = itemsFromCart.reduce((sum, i) => sum + i.price * i.quantity, 0);
            setAmountPaid(String(total));
          }
        } else if (itemType === 'bundle' && itemId) {
          itemPromise = growthFeaturesService.listBundles(false).then((bundles) => {
            const pack = bundles.find((b) => b.id === itemId);
            if (pack && active) {
              setSelectedBundle(pack);
              const packItems: OrderItem[] = pack.items.map((it) => ({
                id: it.id,
                title: it.title,
                type: it.type,
                price: it.price,
                quantity: 1,
              }));
              setMultiItems(packItems);
              setOrderItem({
                id: pack.id,
                title: pack.title,
                type: packItems[0]?.type || 'product',
                price: pack.price,
                quantity: 1,
                image: pack.image,
                format: `Pack (${pack.items.length} offres)`,
              });
              setAmountPaid(String(pack.price));
            }
          });
        }

        const [settings] = await Promise.all([settingsPromise, itemPromise]);
        if (!active) return;
        setPaymentSettings(settings);
        if (!settings.tmoneyEnabled && settings.moovEnabled) {
          setPaymentMethod('Flooz Togo');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [checkoutMode, itemType, itemId, resumeOrderNumber, user]);

  const basePrice = existingOrder
    ? existingOrder.totalAmount
    : selectedBundle
    ? selectedBundle.price
    : multiItems.length > 0
    ? multiItems.reduce((sum, it) => sum + it.price * it.quantity, 0)
    : orderItem?.price || 0;
  const loyaltyDiscountAmount =
    !existingOrder && itemType === 'subscription' && loyaltyDiscount
      ? Math.max(0, basePrice - Math.round(basePrice * (1 - loyaltyDiscount.discountPercent / 100)))
      : 0;
  const promoDiscountAmount = !existingOrder && appliedPromo ? appliedPromo.discountAmount : 0;
  const finalTotal = Math.max(0, basePrice - loyaltyDiscountAmount - promoDiscountAmount);
  const isSubscriptionFlow =
    itemType === 'subscription' || orderItem?.type === 'subscription';

  const handleApplyPromo = async () => {
    setPromoError(null);
    if (!promoCodeInput.trim()) return;
    setCheckingPromo(true);
    try {
      const res = await growthFeaturesService.validatePromoCode(
        promoCodeInput.trim(),
        Math.max(0, basePrice - loyaltyDiscountAmount)
      );
      if (!res.valid || !res.promo) {
        setAppliedPromo(null);
        setPromoError(res.error || 'Code promo invalide.');
      } else {
        setAppliedPromo({
          promo: res.promo,
          discountAmount: res.discountAmount || 0,
        });
        const newTotal = Math.max(0, basePrice - loyaltyDiscountAmount - (res.discountAmount || 0));
        setAmountPaid(String(newTotal));
      }
    } finally {
      setCheckingPromo(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!user) {
      setErrorMsg('Veuillez vous connecter pour finaliser votre commande.');
      return;
    }
    if (!orderItem && !existingOrder) {
      setErrorMsg('Aucun article sélectionné.');
      return;
    }
    if (isSubscriptionFlow && payerName.trim().length < 2) {
      setErrorMsg('Veuillez saisir votre nom complet.');
      return;
    }
    if (!senderPhone.trim() || senderPhone.replace(/\D/g, '').length < 8) {
      setErrorMsg('Veuillez saisir un numéro Mobile Money valide.');
      return;
    }
    if (isSubscriptionFlow && transactionRef.trim().length < 3) {
      setErrorMsg('Veuillez saisir la référence de transaction reçue par SMS.');
      return;
    }

    const numericAmountPaid = Math.round(Number(amountPaid) || finalTotal);
    if (numericAmountPaid <= 0) {
      setErrorMsg('Veuillez indiquer le montant exact envoyé.');
      return;
    }

    setSubmitting(true);
    try {
      let docsPayment: DocsPaymentRequest | null = null;
      const targetSubItem =
        existingOrder?.items.find((i) => i.type === 'subscription') ||
        (orderItem?.type === 'subscription' ? orderItem : null);

      if (targetSubItem) {
        docsPayment = await subscriptionService.submitDocsPayment({
          orderNumber: existingOrder?.orderNumber,
          userId: user.id,
          userEmail: user.email || undefined,
          userName: profile?.full_name || payerName.trim(),
          payerName: payerName.trim() || profile?.full_name || 'Membre SANDRINO',
          senderPhone: senderPhone.trim(),
          planId: targetSubItem.id,
          amountPaid: numericAmountPaid,
          paymentMethod,
          transactionRef: transactionRef.trim(),
          paymentDate,
          receiptFile,
        });
      }

      const targetOrder =
        existingOrder ||
        (await deliveryService.createOrder({
          userId: user.id,
          userEmail: user.email || undefined,
          userName: payerName.trim() || profile?.full_name || 'Membre SANDRINO',
          items: multiItems.length > 0 ? multiItems : orderItem ? [orderItem] : [],
          totalAmount: finalTotal,
          paymentMethod,
        }));

      if (appliedPromo?.promo?.code) {
        fetch('/api/promo-codes/consume', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: appliedPromo.promo.code }),
        }).catch(() => {});
      }
      if (checkoutMode === 'cart') {
        clearCart();
      }

      // Aligner le numéro de commande si créé via submitDocsPayment
      if (docsPayment && !existingOrder) {
        targetOrder.orderNumber = docsPayment.orderNumber;
      }

      await deliveryService.submitPaymentDeclaration({
        order: targetOrder,
        paymentMethod,
        senderPhone: senderPhone.trim(),
        amountSent: numericAmountPaid,
        transactionRef: transactionRef.trim() || undefined,
        paymentDate,
        receiptFile,
      });

      const finalizedOrder: Order = {
        ...targetOrder,
        paymentStatus: 'payment_declared',
        paymentMethod,
        paymentDetails: {
          senderPhone: senderPhone.trim(),
          transactionRef: transactionRef.trim() || undefined,
          paymentDate,
        },
      };

      if (orderItem && !existingOrder && !targetSubItem) {
        fetch('/api/orders/verify-price', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: orderItem.type,
            id: orderItem.id,
          }),
        }).catch(() => {});
      }

      fetch('/api/orders/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber: finalizedOrder.orderNumber,
          customerName: payerName.trim() || profile?.full_name || user.email,
          customerEmail: user.email,
          amount: numericAmountPaid,
          paymentMethod,
          senderPhone: senderPhone.trim(),
          transactionRef: transactionRef.trim(),
        }),
      }).catch(() => {});

      if (existingOrder) {
        void affiliationService.markOrderPaymentDeclared({
          orderNumber: finalizedOrder.orderNumber,
          buyerUserId: user.id,
          paymentMethod,
          transactionRef: transactionRef.trim() || undefined,
        });
      }

      void affiliationService.attributeOrderToAffiliate({
        orderId: finalizedOrder.id,
        orderNumber: finalizedOrder.orderNumber,
        buyerUserId: user.id,
        buyerEmail: user.email || undefined,
        buyerPhone: senderPhone.trim() || profile?.phone || undefined,
        initialPaymentStatus: 'payment_declared',
        paymentMethod,
        transactionRef: transactionRef.trim() || undefined,
        items: finalizedOrder.items,
        totalAmount: finalizedOrder.totalAmount,
      });

      setSubmittedDocsPayment(docsPayment);
      setCompletedOrder(finalizedOrder);
    } catch (err: any) {
      setErrorMsg(err?.message || "Impossible d'enregistrer votre déclaration de paiement.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSavePendingOrder = async () => {
    setErrorMsg(null);
    if (!user) {
      setErrorMsg('Veuillez vous connecter pour enregistrer votre commande.');
      return;
    }
    if (!orderItem) {
      setErrorMsg('Aucun article sélectionné.');
      return;
    }
    setSavingPending(true);
    try {
      const created = await deliveryService.createOrder({
        userId: user.id,
        userEmail: user.email || undefined,
        userName: payerName.trim() || profile?.full_name || 'Membre SANDRINO',
        items: [orderItem],
        totalAmount: finalTotal,
        paymentMethod,
      });

      void affiliationService.attributeOrderToAffiliate({
        orderId: created.id,
        orderNumber: created.orderNumber,
        buyerUserId: user.id,
        buyerEmail: user.email || undefined,
        buyerPhone: senderPhone.trim() || profile?.phone || undefined,
        initialPaymentStatus: 'pending_payment',
        paymentMethod,
        items: created.items,
        totalAmount: created.totalAmount,
      });

      setSavedPendingOrder(created);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible d’enregistrer cette commande en attente.');
    } finally {
      setSavingPending(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] bg-brand-grey flex flex-col items-center justify-center p-6">
        <Loader2 className="animate-spin text-brand-green mb-3" size={32} />
        <p className="text-xs font-bold uppercase tracking-wider text-brand-navy/60">
          Préparation de la commande...
        </p>
      </div>
    );
  }

  if (savedPendingOrder) {
    return (
      <section className="py-16 bg-brand-grey min-h-screen">
        <div className="mx-auto max-w-2xl px-6">
          <div className="bg-white p-8 sm:p-10 rounded-3xl border border-brand-grey shadow-sm text-center space-y-6">
            <div className="h-16 w-16 rounded-full bg-slate-100 text-brand-navy flex items-center justify-center mx-auto">
              <CreditCard size={32} />
            </div>

            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-brand-navy/60 block mb-2">
                Commande enregistrée · EN ATTENTE DE PAIEMENT
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-brand-navy uppercase tracking-tight">
                Commande {savedPendingOrder.orderNumber}
              </h1>
              <p className="text-sm text-brand-navy/70 mt-2 leading-relaxed">
                Votre commande de{' '}
                <strong className="tabular-nums">
                  {savedPendingOrder.totalAmount.toLocaleString('fr-FR')} FCFA
                </strong>{' '}
                a été enregistrée sans paiement pour l&apos;instant. Vous pourrez déclarer votre transfert Mobile Money à tout moment depuis votre Espace Membre.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => {
                  setExistingOrder(savedPendingOrder);
                  setSavedPendingOrder(null);
                }}
                className="rounded-2xl"
              >
                Finaliser le paiement maintenant
              </Button>
              <Link to="/dashboard?tab=orders">
                <Button variant="outline" size="lg" className="w-full sm:w-auto rounded-2xl">
                  Voir dans mes commandes
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (!orderItem && !existingOrder) {
    return (
      <>
        <PageBanner
          image="shop_banner"
          compact
          kicker="Commande & Paiement"
          title={
            <>
              VOTRE <span className="text-emerald-400">PANIER EST VIDE</span>
            </>
          }
          subtitle="Choisissez une ressource dans la boutique, un service ou une formule SANDRINO DOCS pour passer commande."
        />
        <div className="min-h-[55vh] bg-brand-grey flex flex-col items-center justify-center p-6 text-center">
          <div className="flex flex-wrap gap-3 justify-center">
            <Link to="/subscriptions">
              <Button variant="secondary">Formules SANDRINO DOCS</Button>
            </Link>
            <Link to="/shop">
              <Button variant="outline">Explorer la boutique</Button>
            </Link>
            <Link to="/services">
              <Button variant="outline">Voir les services</Button>
            </Link>
          </div>
        </div>
      </>
    );
  }

  if (completedOrder) {
    const cleanWa = (paymentSettings.whatsappNumber || '').replace(/[^0-9]/g, '');
    const waText = encodeURIComponent(
      `Bonjour SANDRINO, je viens de soumettre ma confirmation de paiement ${
        submittedDocsPayment ? submittedDocsPayment.id : completedOrder.orderNumber
      } (${(submittedDocsPayment?.amountPaid || completedOrder.totalAmount).toLocaleString('fr-FR')} FCFA via ${paymentMethod}). Nom : ${
        payerName || profile?.full_name || 'Membre'
      } · Tél : ${senderPhone} · Réf : ${transactionRef || 'N/A'}.`
    );

    return (
      <section className="py-16 bg-brand-grey min-h-screen">
        <div className="mx-auto max-w-2xl px-6">
          <div className="bg-white p-8 sm:p-10 rounded-3xl border border-brand-grey shadow-sm text-center space-y-6">
            <div className="h-16 w-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <CheckCircle2 size={36} />
            </div>

            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-amber-700 block mb-2">
                Demande enregistrée · Statut EN ATTENTE
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-brand-navy uppercase tracking-tight">
                {submittedDocsPayment ? submittedDocsPayment.id : `Commande ${completedOrder.orderNumber}`}
              </h1>
              <p className="text-sm text-brand-navy/70 mt-2 leading-relaxed">
                Votre confirmation de paiement de{' '}
                <strong className="tabular-nums">
                  {(submittedDocsPayment?.amountPaid || completedOrder.totalAmount).toLocaleString('fr-FR')} FCFA
                </strong>{' '}
                via <strong>{paymentMethod}</strong> a bien été transmise. Vos crédits et votre abonnement seront activés automatiquement dès validation par l&apos;administration.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-brand-grey/60 border border-brand-grey text-left text-xs space-y-2.5">
              {submittedDocsPayment && (
                <div className="flex justify-between gap-4">
                  <span className="text-brand-navy/60">Identifiant transaction :</span>
                  <span className="font-mono font-black text-brand-navy">{submittedDocsPayment.id}</span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-brand-navy/60">Formule / Article :</span>
                <span className="font-bold text-brand-navy text-right">
                  {completedOrder.items[0]?.title}
                </span>
              </div>
              {payerName && (
                <div className="flex justify-between gap-4">
                  <span className="text-brand-navy/60">Nom du payeur :</span>
                  <span className="font-bold text-brand-navy">{payerName}</span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-brand-navy/60">Numéro d&apos;envoi :</span>
                <span className="font-mono font-bold text-brand-navy">{senderPhone}</span>
              </div>
              {transactionRef && (
                <div className="flex justify-between gap-4">
                  <span className="text-brand-navy/60">Référence :</span>
                  <span className="font-mono font-bold text-brand-navy">{transactionRef}</span>
                </div>
              )}
              <div className="flex justify-between gap-4 pt-2 border-t border-brand-grey">
                <span className="text-brand-navy/60">Statut actuel :</span>
                <span className="font-black uppercase text-amber-700">EN ATTENTE DE VALIDATION</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap gap-3 justify-center pt-2">
              <Link to={isSubscriptionFlow ? '/dashboard?tab=docs' : '/dashboard'}>
                <Button variant="primary" size="lg" className="w-full sm:w-auto rounded-2xl">
                  Suivre dans mon Espace Membre
                </Button>
              </Link>

              {cleanWa && (
                <a
                  href={`https://wa.me/${cleanWa}?text=${waText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button
                    variant="secondary"
                    size="lg"
                    className="w-full sm:w-auto rounded-2xl bg-[#25D366] hover:bg-[#20be5c]"
                  >
                    <Phone size={16} className="mr-2" />
                    Notifier sur WhatsApp
                  </Button>
                </a>
              )}

              {paymentSettings.smsAlertNumber && (
                <a href={`sms:${paymentSettings.smsAlertNumber}?body=${waText}`}>
                  <Button variant="outline" size="lg" className="w-full sm:w-auto rounded-2xl">
                    <Phone size={16} className="mr-2" />
                    Envoyer par SMS
                  </Button>
                </a>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  const isMixx = paymentMethod === 'Mixx by Yas Togo';
  const activeMerchantNumber = isMixx
    ? paymentSettings.tmoneyNumber
    : paymentSettings.moovNumber;
  const activeMerchantName = isMixx
    ? paymentSettings.tmoneyName
    : paymentSettings.moovName;
  const activeInstructions = isMixx
    ? paymentSettings.tmoneyInstructions
    : paymentSettings.moovInstructions;

  const availableOperators: Array<{
    method: 'Mixx by Yas Togo' | 'Flooz Togo';
    subtitle: string;
    enabled: boolean;
    hasNumber: boolean;
  }> = [
    {
      method: 'Mixx by Yas Togo',
      subtitle: 'Yas Togo (T-Money) · Transfert Mobile Money',
      enabled: paymentSettings.tmoneyEnabled,
      hasNumber: Boolean(paymentSettings.tmoneyNumber?.trim()),
    },
    {
      method: 'Flooz Togo',
      subtitle: 'Moov Africa Togo · Transfert Flooz',
      enabled: paymentSettings.moovEnabled,
      hasNumber: Boolean(paymentSettings.moovNumber?.trim()),
    },
  ];

  const enabledOperators = availableOperators.filter((op) => op.enabled);
  const currentOperatorConfigured = Boolean(activeMerchantNumber?.trim()) && enabledOperators.some((o) => o.method === paymentMethod);
  const safeExternalPayUrl = sanitizeExternalPaymentUrl(
    selectedProduct?.externalPaymentUrl ||
      selectedService?.externalPaymentUrl ||
      selectedPlan?.externalPaymentUrl
  );
  const cleanSupportWa = (paymentSettings.whatsappNumber || '').replace(/[^0-9]/g, '');

  return (
    <>
      <PageBanner
        image="shop_banner"
        imageAlt="Finalisation de commande SANDRINO"
        compact
        align="left"
        topBreadcrumb={
          <Link
            to={itemType === 'service' ? '/services' : itemType === 'subscription' ? '/subscriptions' : '/shop'}
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 hover:text-emerald-400 transition-colors"
          >
            <ArrowLeft size={15} />
            Retour au catalogue
          </Link>
        }
        kicker={safeExternalPayUrl ? 'Paiement Togo & International' : 'Paiement Manuel Mobile Money'}
        title={
          isSubscriptionFlow ? (
            <>
              ACTIVER VOTRE <span className="text-emerald-400">ABONNEMENT DOCS</span>
            </>
          ) : (
            <>
              FINALISER VOTRE <span className="text-emerald-400">COMMANDE</span>
            </>
          )
        }
        subtitle={
          safeExternalPayUrl
            ? 'Au Togo, réglez par Mixx by Yas Togo ou Moov Money Flooz. Hors du Togo, utilisez le lien de paiement international dédié.'
            : 'Effectuez votre transfert Mixx by Yas Togo ou Moov Money Flooz et déclarez votre paiement pour validation immédiate.'
        }
      />
      <section className="py-10 sm:py-14 bg-brand-grey min-h-screen">
        <div className="mx-auto max-w-6xl px-6">
          {/* Prominent Togo vs International Payment Guidance Banner */}
          <div
            role="region"
            aria-label="Instructions de paiement selon votre pays"
            className="mb-8 rounded-3xl bg-brand-navy text-white border border-emerald-500/30 shadow-md overflow-hidden"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/10">
              {/* Hors du Togo */}
              <div className="p-6 sm:p-7 space-y-3">
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-black uppercase tracking-wider">
                  <Globe size={16} className="shrink-0" />
                  <span>Vous êtes hors du Togo ?</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                  Si vous habitez <strong className="text-white">hors du Togo</strong>, utilisez directement le{' '}
                  <strong className="text-emerald-300">lien de paiement en ligne</strong> pour effectuer votre achat de{' '}
                  <strong className="text-white tabular-nums">
                    {finalTotal.toLocaleString('fr-FR')} FCFA
                  </strong>
                  .
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {safeExternalPayUrl ? (
                    <a
                      href={safeExternalPayUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-green hover:bg-emerald-600 text-white text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap"
                    >
                      <Globe size={15} className="shrink-0" />
                      <span>Ouvrir le lien de paiement</span>
                      <ExternalLink size={13} className="shrink-0" />
                    </a>
                  ) : cleanSupportWa ? (
                    <a
                      href={`https://wa.me/${cleanSupportWa}?text=${encodeURIComponent(
                        `Bonjour SANDRINO, je suis hors du Togo et je souhaite obtenir le lien de paiement pour : ${
                          orderItem?.title || existingOrder?.items[0]?.title || 'ma commande'
                        } (${finalTotal.toLocaleString('fr-FR')} FCFA).`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-green hover:bg-emerald-600 text-white text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap"
                    >
                      <Phone size={14} className="shrink-0" />
                      <span>Demander le lien sur WhatsApp</span>
                    </a>
                  ) : (
                    <Link
                      to="/contact"
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-green hover:bg-emerald-600 text-white text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap"
                    >
                      <Globe size={14} className="shrink-0" />
                      <span>Demander le lien de paiement</span>
                    </Link>
                  )}

                  {safeExternalPayUrl && cleanSupportWa && (
                    <a
                      href={`https://wa.me/${cleanSupportWa}?text=${encodeURIComponent(
                        `Bonjour SANDRINO, je suis hors du Togo et je viens de payer en ligne pour : ${
                          orderItem?.title || existingOrder?.items[0]?.title || 'ma commande'
                        } (${finalTotal.toLocaleString('fr-FR')} FCFA).`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold transition-colors whitespace-nowrap"
                    >
                      <Phone size={14} className="text-emerald-400 shrink-0" />
                      <span>Confirmer sur WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Au Togo */}
              <div className="p-6 sm:p-7 space-y-3 bg-white/5">
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-black uppercase tracking-wider">
                  <CreditCard size={16} className="shrink-0" />
                  <span>Vous êtes au Togo ?</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                  Si vous êtes <strong className="text-white">au Togo</strong>, suivez simplement les{' '}
                  <strong className="text-emerald-300">instructions Mobile Money ci-dessous</strong>{' '}
                  (Mixx by Yas Togo ou Flooz Togo) puis soumettez votre formulaire de confirmation.
                </p>
                <a
                  href="#instructions-paiement-togo"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <ShieldCheck size={14} className="text-emerald-400 shrink-0" />
                  <span>Voir les instructions ci-dessous</span>
                </a>
              </div>
            </div>
          </div>

          {!user && (
            <div className="mb-8 p-6 rounded-3xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs sm:text-sm text-amber-950">
                <strong>Connexion requise :</strong> Connectez-vous ou créez votre compte membre en quelques secondes pour soumettre votre paiement et activer votre formule.
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link to="/login">
                  <Button variant="primary" size="sm" className="rounded-xl text-xs">
                    Se connecter
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="secondary" size="sm" className="rounded-xl text-xs">
                    Créer un compte
                  </Button>
                </Link>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Mobile Money Declaration Form */}
            <div className="lg:col-span-7 space-y-6">
              <div
                id="instructions-paiement-togo"
                className="scroll-mt-24 bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm"
              >
                <div className="flex items-center gap-2.5 text-brand-green text-xs font-bold uppercase tracking-wider mb-2">
                  <CreditCard size={16} />
                  Clients au Togo · Paiement Mobile Money
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight mb-6">
                  Confirmation du transfert Mobile Money
                </h2>

            {errorMsg && (
              <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2.5">
                <AlertCircle size={16} className="shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmitPayment} className="space-y-6">
              {/* Step 1: Select Operator */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-2">
                  1. Choisissez votre moyen de paiement
                </label>
                {enabledOperators.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800">
                    Aucun moyen de paiement Mobile Money n&apos;est activé actuellement. Contactez l&apos;administrateur.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {enabledOperators.map((op) => (
                      <button
                        key={op.method}
                        type="button"
                        onClick={() => setPaymentMethod(op.method)}
                        className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                          paymentMethod === op.method
                            ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
                            : 'bg-brand-grey/50 text-brand-navy border-brand-grey hover:bg-brand-grey'
                        }`}
                      >
                        <div className="text-xs font-black uppercase tracking-wide">{op.method}</div>
                        <div
                          className={`text-[11px] mt-1 ${
                            paymentMethod === op.method ? 'text-brand-green' : 'text-brand-navy/60'
                          }`}
                        >
                          {op.subtitle}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Step 2: Distinct Operator Details + Specific Instructions */}
              <div className="p-5 rounded-2xl bg-brand-navy text-white space-y-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-green block">
                  2. Coordonnées de transfert · {paymentMethod}
                </span>

                {!currentOperatorConfigured ? (
                  <p className="text-xs text-amber-300">
                    Le numéro de réception pour {paymentMethod} n&apos;est pas encore configuré par l&apos;administrateur.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-xs text-white/70">Bénéficiaire</div>
                        <div className="text-base font-extrabold">{activeMerchantName || 'Non défini'}</div>
                      </div>
                      <div>
                        <div className="text-xs text-white/70">Numéro {paymentMethod}</div>
                        <div className="text-lg font-mono font-black text-brand-green tabular-nums">
                          {activeMerchantNumber}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-white/70">Montant à envoyer</div>
                        <div className="text-lg font-black tabular-nums">
                          {finalTotal.toLocaleString('fr-FR')} FCFA
                        </div>
                      </div>
                    </div>

                    {activeInstructions && (
                      <div className="pt-3 border-t border-white/15 text-xs text-slate-200 leading-relaxed">
                        <strong className="text-brand-green uppercase tracking-wider text-[10px] block mb-1">
                          Instructions {isMixx ? 'Mixx by Yas Togo' : 'Flooz Togo'} :
                        </strong>
                        {activeInstructions}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Step 3: Confirmation Fields (All 6 fields required by Part 10) */}
              <div className="space-y-4">
                <span className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70">
                  3. Remplissez votre formulaire de confirmation
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-brand-navy/70 mb-1.5">
                      Votre nom complet <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={payerName}
                      onChange={(e) => setPayerName(e.target.value)}
                      placeholder="Nom et prénom"
                      className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-brand-navy/70 mb-1.5">
                      Votre numéro de téléphone <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={senderPhone}
                      onChange={(e) => setSenderPhone(e.target.value)}
                      placeholder="Ex: +22890000000"
                      className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-brand-navy/70 mb-1.5">
                      Montant payé (FCFA) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={amountPaid}
                      onChange={(e) => setAmountPaid(e.target.value)}
                      className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-sm font-bold tabular-nums text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-brand-navy/70 mb-1.5">
                      Moyen de paiement
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={paymentMethod}
                      className="w-full px-4 py-3 rounded-2xl bg-brand-grey/70 border border-brand-grey text-sm font-bold text-brand-navy cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-brand-navy/70 mb-1.5">
                      Date du paiement
                    </label>
                    <input
                      type="date"
                      required
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-brand-navy/70 mb-1.5">
                    Référence de transaction {isSubscriptionFlow ? <span className="text-red-500">*</span> : '(recommandé)'}
                  </label>
                  <input
                    type="text"
                    required={isSubscriptionFlow}
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="Ex: TXN-20261126-8492"
                    className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-sm font-mono text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-brand-navy/70 mb-1.5">
                    Capture d&apos;écran du reçu (facultatif)
                  </label>
                  <label className="flex items-center justify-center gap-2.5 w-full px-4 py-3.5 rounded-2xl bg-brand-grey/60 border border-dashed border-brand-navy/25 text-xs font-bold text-brand-navy/70 hover:border-brand-green cursor-pointer transition-colors">
                    <Upload size={16} className="text-brand-green" />
                    <span>
                      {receiptFile ? receiptFile.name : 'Joindre une capture du SMS de confirmation (PNG, JPG, PDF)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="sr-only"
                      onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-3">
                <Button
                  type="submit"
                  disabled={submitting || savingPending || !user || !currentOperatorConfigured}
                  variant="secondary"
                  size="lg"
                  className="w-full h-14 rounded-2xl text-sm font-black uppercase tracking-wider"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={16} className="animate-spin mr-2" />
                      Enregistrement en cours...
                    </>
                  ) : (
                    'Soumettre ma demande de paiement'
                  )}
                </Button>

                {!existingOrder && user && (
                  <Button
                    type="button"
                    disabled={submitting || savingPending}
                    variant="outline"
                    size="sm"
                    onClick={handleSavePendingOrder}
                    className="w-full h-11 rounded-2xl text-xs font-bold"
                  >
                    {savingPending ? (
                      <>
                        <Loader2 size={14} className="animate-spin mr-1.5" />
                        Création de la commande...
                      </>
                    ) : (
                      'Enregistrer la commande et payer plus tard'
                    )}
                  </Button>
                )}
              </div>
            </form>
              </div>
            </div>

          {/* Right: Order / Formula Summary */}
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-24">
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
              <h2 className="text-base font-black text-brand-navy uppercase tracking-wider">
                Récapitulatif
              </h2>

              {multiItems.length > 1 ? (
                <div className="space-y-2.5 pb-5 border-b border-brand-grey">
                  <span className="text-[10px] font-black uppercase tracking-wider text-brand-green block">
                    {selectedBundle
                      ? `Pack : ${selectedBundle.title} (${multiItems.length} offres)`
                      : `Panier groupé (${multiItems.length} articles)`}
                  </span>
                  {multiItems.map((it) => (
                    <div key={`${it.type}-${it.id}`} className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-brand-navy truncate">{it.title}</span>
                      <span className="tabular-nums font-bold text-brand-navy/70 shrink-0">
                        {it.price.toLocaleString('fr-FR')} FCFA
                      </span>
                    </div>
                  ))}
                </div>
              ) : orderItem && (
                <div className="flex items-start gap-4 pb-5 border-b border-brand-grey">
                  {orderItem.image && (
                    <img
                      src={resolveMediaUrl(orderItem.image)}
                      alt={orderItem.title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      className="w-20 h-auto max-h-24 rounded-xl object-contain bg-white border border-brand-grey shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-grow">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-brand-green block">
                      {orderItem.type === 'product'
                        ? 'Ressource numérique'
                        : orderItem.type === 'service'
                        ? 'Service professionnel'
                        : 'Abonnement SANDRINO DOCS'}
                    </span>
                    <h3 className="text-sm font-extrabold text-brand-navy leading-snug mt-0.5">
                      {orderItem.title}
                    </h3>
                    {orderItem.format && (
                      <span className="text-[11px] text-brand-navy/55 block mt-0.5">
                        {orderItem.format}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {!existingOrder && (
                <div className="space-y-2 pb-4 border-b border-brand-grey">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-brand-navy flex items-center gap-1.5">
                    <Tag size={13} className="text-brand-green" />
                    Code promo / Vente flash
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoCodeInput}
                      onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                      placeholder="EX: PROMO20"
                      className="flex-1 px-3 py-2 rounded-xl bg-brand-grey/60 border border-brand-grey text-xs font-mono uppercase text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={checkingPromo}
                      onClick={handleApplyPromo}
                      className="rounded-xl text-xs whitespace-nowrap"
                    >
                      {checkingPromo ? '...' : 'Appliquer'}
                    </Button>
                  </div>
                  {promoError && <p className="text-[11px] font-bold text-red-600">{promoError}</p>}
                  {appliedPromo && (
                    <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
                      <span>Code {appliedPromo.promo.code} appliqué (-{appliedPromo.discountAmount.toLocaleString('fr-FR')} FCFA)</span>
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedPromo(null);
                          setPromoCodeInput('');
                          setAmountPaid(String(Math.max(0, basePrice - loyaltyDiscountAmount)));
                        }}
                        className="text-red-500 hover:underline cursor-pointer"
                      >
                        Retirer
                      </button>
                    </div>
                  )}
                </div>
              )}

              {selectedPlan && selectedPlan.features.length > 0 && (
                <div className="space-y-2 pb-4 border-b border-brand-grey">
                  <span className="text-[10px] font-black uppercase tracking-wider text-brand-navy/55 block">
                    Avantages inclus après validation
                  </span>
                  <ul className="space-y-1.5 text-xs text-brand-navy/80">
                    {selectedPlan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 size={14} className="text-brand-green shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-brand-navy/70">
                  <span>Montant de l&apos;offre</span>
                  <span className="tabular-nums font-bold flex items-center gap-2">
                    {((selectedProduct?.originalPrice ?? selectedService?.originalPrice) || 0) >
                      basePrice && (
                      <span className="line-through text-brand-navy/40 font-semibold">
                        {(
                          selectedProduct?.originalPrice ??
                          selectedService?.originalPrice ??
                          0
                        ).toLocaleString('fr-FR')}{' '}
                        FCFA
                      </span>
                    )}
                    <span>{basePrice.toLocaleString('fr-FR')} FCFA</span>
                  </span>
                </div>
                {loyaltyDiscount && loyaltyDiscountAmount > 0 && (
                  <div className="flex justify-between text-brand-green font-bold">
                    <span>{loyaltyDiscount.label}</span>
                    <span className="tabular-nums">
                      -{loyaltyDiscountAmount.toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                )}
                {appliedPromo && promoDiscountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Code promo {appliedPromo.promo.code}</span>
                    <span className="tabular-nums">
                      -{promoDiscountAmount.toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-base font-black text-brand-navy pt-3 border-t border-brand-grey">
                  <span>Total à payer</span>
                  <span className="tabular-nums text-brand-green">
                    {finalTotal.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
              </div>

              {selectedProduct &&
                (buildThreePreviewPages(selectedProduct).length > 0 ||
                  Boolean(sanitizeExternalVideoUrl(selectedProduct.explanationVideoUrl))) && (
                  <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5 text-xs">
                    <span className="font-extrabold text-brand-navy block">
                      Rassurez-vous avant de commander :
                    </span>
                    <p className="text-brand-navy/70 leading-relaxed">
                      {buildThreePreviewPages(selectedProduct).length > 0
                        ? 'Visualisez l’aperçu des premières pages du produit'
                        : 'Visualisez la présentation vidéo du produit'}
                      {buildThreePreviewPages(selectedProduct).length > 0 &&
                      sanitizeExternalVideoUrl(selectedProduct.explanationVideoUrl)
                        ? ' ainsi que sa vidéo explicative'
                        : ''}{' '}
                      avant de valider votre commande.
                    </p>
                    <button
                      type="button"
                      onClick={() => setPreviewModalOpen(true)}
                      className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-brand-navy hover:bg-brand-navy/90 text-white font-bold transition-colors cursor-pointer"
                    >
                      {buildThreePreviewPages(selectedProduct).length > 0 ? (
                        <>
                          <BookOpen size={14} />
                          Voir l&apos;aperçu des pages
                        </>
                      ) : (
                        <>
                          <PlayCircle size={14} />
                          Voir la vidéo explicative
                        </>
                      )}
                      {buildThreePreviewPages(selectedProduct).length > 0 &&
                        sanitizeExternalVideoUrl(selectedProduct.explanationVideoUrl) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <PlayCircle size={14} />
                            Vidéo
                          </>
                        )}
                    </button>
                  </div>
                )}

              <div className="p-4 rounded-2xl bg-brand-grey/50 flex items-start gap-2.5 text-[11px] text-brand-navy/65">
                <ShieldCheck size={16} className="text-brand-green shrink-0 mt-0.5" />
                <span>
                  Votre demande passe d&apos;abord au statut <strong>EN ATTENTE</strong>. Dès confirmation du transfert par l&apos;administrateur,{' '}
                  {isSubscriptionFlow
                    ? 'votre abonnement et vos crédits sont activés automatiquement.'
                    : orderItem?.type === 'service'
                    ? 'votre accompagnement est activé dans votre espace membre.'
                    : 'le téléchargement de vos fichiers est débloqué dans votre espace membre.'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {previewModalOpen && selectedProduct && (
        <div className="fixed inset-0 z-50 bg-brand-navy/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-brand-grey rounded-[2rem] max-w-3xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-7 shadow-2xl border border-brand-grey space-y-5">
            <div className="flex items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-brand-grey">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-green block">
                  Aperçu avant commande
                </span>
                <h3 className="text-base font-black text-brand-navy truncate">
                  {selectedProduct.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                className="p-2 rounded-xl text-brand-navy/60 hover:bg-brand-grey shrink-0"
                aria-label="Fermer l'aperçu"
              >
                <X size={20} />
              </button>
            </div>

            <ProductPreOrderPreview product={selectedProduct} compact />
          </div>
        </div>
      )}
      </section>
    </>
  );
};
