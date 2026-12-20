import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock } from 'lucide-react';
import { Service } from '../../types/sandrino';
import { resolveMediaUrl } from '../../lib/mediaAssets';
import { Button } from '../ui/Button';

interface ServiceCardProps {
  service: Service;
}

export const ServiceCard: React.FC<ServiceCardProps> = ({ service }) => {
  const imageSrc = resolveMediaUrl(service.image);

  return (
    <article className="group flex flex-col h-full rounded-3xl bg-white border border-brand-grey overflow-hidden hover:border-brand-green/50 hover:shadow-lg transition-all duration-200">
      <Link
        to={`/services/${service.id}`}
        className="block relative bg-white overflow-hidden border-b border-brand-grey/60"
      >
        <img
          src={imageSrc}
          alt={service.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          className="w-full h-auto max-h-[420px] object-contain mx-auto block group-hover:scale-[1.02] transition-transform duration-300"
        />
      </Link>

      <div className="p-6 flex flex-col flex-grow justify-between gap-5">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 mb-2">
            <span className="text-brand-green">{service.category}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock size={12} />
              {service.duration}
            </span>
          </div>

          <Link to={`/services/${service.id}`} className="block">
            <h3 className="text-base sm:text-lg font-extrabold text-brand-navy leading-snug group-hover:text-brand-green transition-colors mb-2.5">
              {service.title}
            </h3>
          </Link>

          <p className="text-xs sm:text-sm text-brand-navy/70 leading-relaxed whitespace-pre-wrap break-words">
            {service.shortDescription}
          </p>
        </div>

        <div className="pt-4 border-t border-brand-grey flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/45 block">
              À partir de
            </span>
            {service.originalPrice && service.originalPrice > service.price && (
              <div className="flex items-center gap-1.5 leading-none mt-0.5 mb-0.5">
                <span className="text-xs font-semibold text-brand-navy/45 line-through tabular-nums">
                  {service.originalPrice.toLocaleString('fr-FR')} FCFA
                </span>
                <span className="text-[10px] font-black text-red-600 tabular-nums">
                  -{Math.round(((service.originalPrice - service.price) / service.originalPrice) * 100)}%
                </span>
              </div>
            )}
            <span className="text-lg font-black text-brand-navy tabular-nums">
              {service.price.toLocaleString('fr-FR')} FCFA
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link to={`/services/${service.id}`}>
              <Button variant="outline" size="sm" className="rounded-xl text-xs whitespace-nowrap">
                Détails
              </Button>
            </Link>
            <Link to={`/checkout?type=service&id=${encodeURIComponent(service.id)}`}>
              <Button variant="primary" size="sm" className="rounded-xl text-xs whitespace-nowrap">
                Commander
                <ArrowRight size={13} className="ml-1.5" />
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
};
