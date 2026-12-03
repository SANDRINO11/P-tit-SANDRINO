import React, { useMemo } from 'react';
import { BarChart3, CheckCircle2, Clock, CreditCard, TrendingUp, Users } from 'lucide-react';
import { Order, PaymentDeclaration, UserSubscription } from '../../types/sandrino';
import { MemberProfile } from '../../lib/adminService';

interface AnalyticsViewProps {
  orders: Order[];
  declarations: PaymentDeclaration[];
  members: MemberProfile[];
  subscriptions: UserSubscription[];
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  orders,
  declarations,
  members,
  subscriptions,
}) => {
  const stats = useMemo(() => {
    const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
    const totalRevenue = paidOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const pendingRevenue = orders
      .filter((o) => o.paymentStatus === 'pending_payment' || o.paymentStatus === 'payment_declared')
      .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

    const tmoneyCount = declarations.filter((d) =>
      d.paymentMethod.toLowerCase().includes('t-money') || d.paymentMethod.toLowerCase().includes('yas')
    ).length;
    const moovCount = declarations.filter((d) =>
      d.paymentMethod.toLowerCase().includes('moov')
    ).length;

    const itemCounts = new Map<string, { title: string; count: number; revenue: number }>();
    for (const order of orders) {
      for (const item of order.items) {
        const prev = itemCounts.get(item.id) || { title: item.title, count: 0, revenue: 0 };
        prev.count += item.quantity;
        if (order.paymentStatus === 'paid') {
          prev.revenue += item.price * item.quantity;
        }
        itemCounts.set(item.id, prev);
      }
    }

    const topItems = Array.from(itemCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const paidSubs = subscriptions.filter((s) => s.planId !== 'free' && s.status === 'active').length;

    return {
      totalRevenue,
      pendingRevenue,
      paidCount: paidOrders.length,
      pendingDeclCount: declarations.filter((d) => d.status === 'payment_declared').length,
      tmoneyCount,
      moovCount,
      topItems,
      paidSubs,
    };
  }, [orders, declarations, subscriptions]);

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
        <div className="flex items-center gap-3 mb-2">
          <BarChart3 size={22} className="text-brand-green" />
          <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight">
            Analytique &amp; Revenus
          </h2>
        </div>
        <p className="text-xs text-brand-navy/60">
          Suivi en temps réel des ventes, paiements Mobile Money et adhésions membres.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          <div className="p-5 rounded-2xl bg-brand-navy text-white">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/60 block">
              Chiffre d&apos;affaires validé
            </span>
            <div className="text-2xl font-black mt-1 tabular-nums text-brand-green">
              {stats.totalRevenue.toLocaleString('fr-FR')} FCFA
            </div>
            <span className="text-[11px] text-white/60 mt-1 block">
              {stats.paidCount} commande(s) payée(s)
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-brand-grey/70 border border-brand-grey">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 flex items-center gap-1.5">
              <Clock size={12} />
              En attente de validation
            </span>
            <div className="text-2xl font-black mt-1 tabular-nums text-brand-navy">
              {stats.pendingRevenue.toLocaleString('fr-FR')} FCFA
            </div>
            <span className="text-[11px] text-amber-700 font-medium mt-1 block">
              {stats.pendingDeclCount} déclaration(s) à vérifier
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-brand-grey/70 border border-brand-grey">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 flex items-center gap-1.5">
              <Users size={12} />
              Membres inscrits
            </span>
            <div className="text-2xl font-black mt-1 tabular-nums text-brand-navy">
              {members.length}
            </div>
            <span className="text-[11px] text-brand-green font-medium mt-1 block">
              {members.filter((m) => m.status === 'active').length} actif(s) · {members.filter((m) => m.status !== 'active').length} inactif(s)
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-brand-grey/70 border border-brand-grey">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 flex items-center gap-1.5">
              <CreditCard size={12} />
              Répartition Mobile Money
            </span>
            <div className="text-lg font-black mt-1 tabular-nums text-brand-navy">
              T-Money : {stats.tmoneyCount} · Moov : {stats.moovCount}
            </div>
            <span className="text-[11px] text-brand-navy/60 mt-1 block">
              Total déclarations : {declarations.length}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
          <div className="flex items-center gap-2 mb-5">
            <TrendingUp size={18} className="text-brand-green" />
            <h3 className="text-sm font-black text-brand-navy uppercase tracking-wider">
              Offres les plus commandées
            </h3>
          </div>

          {stats.topItems.length === 0 ? (
            <p className="text-xs text-brand-navy/50 py-8 text-center">
              Aucune commande enregistrée pour le moment.
            </p>
          ) : (
            <div className="divide-y divide-brand-grey">
              {stats.topItems.map((item, idx) => (
                <div key={idx} className="py-3.5 flex items-center justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-brand-navy truncate">{item.title}</div>
                    <div className="text-brand-navy/50 mt-0.5 tabular-nums">
                      {item.count} commande(s)
                    </div>
                  </div>
                  <div className="font-black text-brand-green tabular-nums shrink-0">
                    {item.revenue.toLocaleString('fr-FR')} FCFA
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
          <div className="flex items-center gap-2 mb-5">
            <CheckCircle2 size={18} className="text-brand-green" />
            <h3 className="text-sm font-black text-brand-navy uppercase tracking-wider">
              Dernières transactions validées
            </h3>
          </div>

          {orders.filter((o) => o.paymentStatus === 'paid').length === 0 ? (
            <p className="text-xs text-brand-navy/50 py-8 text-center">
              Aucune transaction validée pour le moment.
            </p>
          ) : (
            <div className="divide-y divide-brand-grey">
              {orders
                .filter((o) => o.paymentStatus === 'paid')
                .slice(0, 5)
                .map((order) => (
                  <div key={order.id} className="py-3.5 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-mono font-bold text-brand-navy">{order.orderNumber}</div>
                      <div className="text-brand-navy/55 mt-0.5">
                        {order.paymentMethod || 'Mobile Money'} ·{' '}
                        {new Date(order.updatedAt).toLocaleDateString('fr-FR')}
                      </div>
                    </div>
                    <span className="font-black text-brand-navy tabular-nums">
                      {order.totalAmount.toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
