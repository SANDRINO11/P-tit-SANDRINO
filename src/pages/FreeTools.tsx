import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Calculator,
  Mail,
  MessageSquare,
  FileSpreadsheet,
  Copy,
  Check,
  Download,
  Printer,
  Plus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Loader2,
  PenTool,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { retentionService } from '../lib/retentionService';
import {
  platformModulesService,
  type FreeCreationToolId,
} from '../lib/platformModulesService';
import { NavyPhotoBackdrop } from '../components/ui/NavyPhotoBackdrop';
import { Button } from '../components/ui/Button';

type ToolTab = 'margin' | 'signature' | 'bio' | 'invoice' | 'ai_create';

interface InvoiceLine {
  id: string;
  label: string;
  qty: number;
  unitPrice: number;
}

const VALID_TABS: ToolTab[] = ['margin', 'signature', 'bio', 'invoice', 'ai_create'];

const AI_CREATION_TOOLS: Array<{ id: FreeCreationToolId; label: string; placeholder: string }> = [
  {
    id: 'letter_pro',
    label: 'Lettre professionnelle',
    placeholder: 'Ex : Demande de partenariat commercial avec une entreprise locale à Lomé pour distribuer nos produits...',
  },
  {
    id: 'cover_letter',
    label: 'Lettre de motivation',
    placeholder: 'Ex : Candidature pour un poste de chargé marketing digital, 2 ans d’expérience, maîtrise réseaux sociaux...',
  },
  {
    id: 'pro_description',
    label: 'Description professionnelle',
    placeholder: 'Ex : Freelance en création de sites web modernes pour PME et commerces, basé à Lomé...',
  },
  {
    id: 'sales_copy',
    label: 'Texte commercial',
    placeholder: 'Ex : Lancement d’une formation pratique sur la vente en ligne par WhatsApp, tarif accessible...',
  },
  {
    id: 'pro_message',
    label: 'Message professionnel',
    placeholder: 'Ex : Message WhatsApp poli pour relancer un client qui a demandé un devis il y a 3 jours...',
  },
  {
    id: 'personal_pitch',
    label: 'Présentation personnelle',
    placeholder: 'Ex : Jeune entrepreneur en logistique urbaine, objectif présenter mon projet à des partenaires...',
  },
];

const formatFcfa = (value: number) =>
  `${Math.round(Number.isFinite(value) ? value : 0).toLocaleString('fr-FR')} FCFA`;

const escapeHtml = (input: string) =>
  String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const FreeTools = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialParam = searchParams.get('tab') as ToolTab | null;
  const [activeTab, setActiveTab] = useState<ToolTab>(
    initialParam && VALID_TABS.includes(initialParam) ? initialParam : 'margin'
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyError, setCopyError] = useState('');
  const trackedRef = useRef(false);

  const handleBack = () => {
    const historyIdx =
      typeof window !== 'undefined' && window.history.state && typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;
    if (historyIdx > 0) navigate(-1);
    else navigate('/');
  };

  useEffect(() => {
    const param = searchParams.get('tab') as ToolTab | null;
    if (param && VALID_TABS.includes(param)) {
      setActiveTab((prev) => (prev === param ? prev : param));
    }
  }, [searchParams]);

  const markToolUsed = () => {
    if (user?.id && !trackedRef.current) {
      trackedRef.current = true;
      void retentionService.recordAction(user.id, 'tool');
    }
  };

  useEffect(() => {
    if (user?.id) {
      markToolUsed();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleSelectTab = (tab: ToolTab) => {
    setActiveTab(tab);
    setCopyError('');
    setSearchParams({ tab }, { replace: true });
    markToolUsed();
  };

  const handleCopy = async (text: string, key: string) => {
    setCopyError('');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      markToolUsed();
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      setCopyError('Copie automatique indisponible sur ce navigateur : sélectionnez le texte manuellement.');
    }
  };

  // --- Tool 1: Calculateur de marge & prix FCFA ---
  const [costPrice, setCostPrice] = useState(5000);
  const [extraCosts, setExtraCosts] = useState(1000);
  const [targetMarginPct, setTargetMarginPct] = useState(40);
  const [monthlyQty, setMonthlyQty] = useState(30);

  const marginStats = useMemo(() => {
    const totalCost = Math.max(0, Number(costPrice) || 0) + Math.max(0, Number(extraCosts) || 0);
    const pct = Math.min(90, Math.max(1, Number(targetMarginPct) || 1));
    const sellingPrice = totalCost > 0 ? Math.ceil(totalCost / (1 - pct / 100) / 50) * 50 : 0;
    const unitProfit = sellingPrice - totalCost;
    const realMarginPct = sellingPrice > 0 ? (unitProfit / sellingPrice) * 100 : 0;
    const markupPct = totalCost > 0 ? (unitProfit / totalCost) * 100 : 0;
    const qty = Math.max(0, Number(monthlyQty) || 0);
    return {
      totalCost,
      sellingPrice,
      unitProfit,
      realMarginPct,
      markupPct,
      monthlyRevenue: sellingPrice * qty,
      monthlyProfit: unitProfit * qty,
    };
  }, [costPrice, extraCosts, targetMarginPct, monthlyQty]);

  // --- Tool 2: Générateur de signature e-mail pro ---
  const [sigName, setSigName] = useState('Afi Mensah');
  const [sigRole, setSigRole] = useState('Fondatrice & Consultante');
  const [sigCompany, setSigCompany] = useState('Atelier Nova');
  const [sigPhone, setSigPhone] = useState('+228 90 00 00 00');
  const [sigEmail, setSigEmail] = useState('contact@ateliernova.tg');
  const [sigWebsite, setSigWebsite] = useState('https://ateliernova.tg');
  const [sigCity, setSigCity] = useState('Lomé, Togo');

  const signaturePlain = useMemo(
    () =>
      [
        sigName,
        `${sigRole}${sigCompany ? ` — ${sigCompany}` : ''}`,
        sigPhone ? `Tél / WhatsApp : ${sigPhone}` : '',
        sigEmail ? `E-mail : ${sigEmail}` : '',
        sigWebsite ? `Site : ${sigWebsite}` : '',
        sigCity,
      ]
        .filter(Boolean)
        .join('\n'),
    [sigName, sigRole, sigCompany, sigPhone, sigEmail, sigWebsite, sigCity]
  );

  const signatureHtml = useMemo(() => {
    const cleanWeb = /^https?:\/\//i.test(sigWebsite.trim()) ? sigWebsite.trim() : '';
    return `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,sans-serif;color:#0F172A;font-size:13px;line-height:1.5;">
  <tr>
    <td style="border-left:3px solid #16A34A;padding-left:14px;">
      <div style="font-size:15px;font-weight:bold;color:#0F172A;">${escapeHtml(sigName)}</div>
      <div style="font-size:12px;color:#16A34A;font-weight:bold;margin-bottom:6px;">${escapeHtml(sigRole)}${sigCompany ? ` · ${escapeHtml(sigCompany)}` : ''}</div>
      ${sigPhone ? `<div>Tél / WhatsApp : <span style="font-weight:bold;">${escapeHtml(sigPhone)}</span></div>` : ''}
      ${sigEmail ? `<div>E-mail : <a href="mailto:${escapeHtml(sigEmail)}" style="color:#0F172A;text-decoration:none;">${escapeHtml(sigEmail)}</a></div>` : ''}
      ${cleanWeb ? `<div>Site : <a href="${escapeHtml(cleanWeb)}" style="color:#16A34A;text-decoration:none;">${escapeHtml(cleanWeb)}</a></div>` : ''}
      ${sigCity ? `<div style="color:#64748B;font-size:11px;margin-top:4px;">${escapeHtml(sigCity)}</div>` : ''}
    </td>
  </tr>
</table>`;
  }, [sigName, sigRole, sigCompany, sigPhone, sigEmail, sigWebsite, sigCity]);

  // --- Tool 3: Générateur de bio WhatsApp Business & réseaux ---
  const [bioName, setBioName] = useState('Boutique Élégance');
  const [bioActivity, setBioActivity] = useState('Vêtements et accessoires livrés à Lomé');
  const [bioPromise, setBioPromise] = useState('Qualité garantie & livraison le jour même');
  const [bioCta, setBioCta] = useState('Écrivez-nous sur WhatsApp pour commander');

  const bioVariants = useMemo(
    () => [
      {
        id: 'pro',
        label: 'Professionnelle & claire',
        text: `${bioName} — ${bioActivity}.\n${bioPromise}.\n${bioCta}.`,
      },
      {
        id: 'whatsapp',
        label: 'WhatsApp Business (courte)',
        text: `${bioName} | ${bioActivity}. ${bioPromise}. ${bioCta} !`,
      },
      {
        id: 'trust',
        label: 'Orientée confiance',
        text: `Bienvenue chez ${bioName}.\nSpécialiste : ${bioActivity}.\nNotre engagement : ${bioPromise}.\nBesoin d'un conseil ? ${bioCta}.`,
      },
      {
        id: 'social',
        label: 'Instagram / TikTok / Facebook',
        text: `${bioName}\n${bioActivity}\n${bioPromise}\n${bioCta}`,
      },
    ],
    [bioName, bioActivity, bioPromise, bioCta]
  );

  // --- Tool 4: Mini-facturier / Reçu rapide ---
  const [invNumber, setInvNumber] = useState(`FAC-${new Date().getFullYear()}-001`);
  const [invDate, setInvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [invType, setInvType] = useState<'FACTURE' | 'REÇU DE PAIEMENT'>('FACTURE');
  const [invSeller, setInvSeller] = useState('Mon Entreprise SARL');
  const [invSellerPhone, setInvSellerPhone] = useState('+228 90 00 00 00');
  const [invClient, setInvClient] = useState('Client Exemple');
  const [invNotes, setInvNotes] = useState('Merci pour votre confiance. Paiement par Mobile Money ou espèces.');
  const [invLines, setInvLines] = useState<InvoiceLine[]>([
    { id: 'line-1', label: 'Prestation / Produit', qty: 1, unitPrice: 15000 },
  ]);

  const invTotal = useMemo(
    () =>
      invLines.reduce(
        (sum, line) => sum + Math.max(0, Number(line.qty) || 0) * Math.max(0, Number(line.unitPrice) || 0),
        0
      ),
    [invLines]
  );

  const handleAddLine = () => {
    setInvLines((prev) => [
      ...prev,
      { id: `line-${Date.now()}`, label: 'Nouvelle ligne', qty: 1, unitPrice: 5000 },
    ]);
  };

  const handleUpdateLine = (id: string, patch: Partial<InvoiceLine>) => {
    setInvLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const handleRemoveLine = (id: string) => {
    setInvLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev));
  };

  const handleDownloadInvoiceHtml = () => {
    markToolUsed();
    const rowsHtml = invLines
      .map((line) => {
        const sub = (Number(line.qty) || 0) * (Number(line.unitPrice) || 0);
        return `<tr>
          <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;">${escapeHtml(line.label)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;text-align:center;">${Number(line.qty) || 0}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;text-align:right;">${escapeHtml(formatFcfa(line.unitPrice))}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;text-align:right;font-weight:bold;">${escapeHtml(formatFcfa(sub))}</td>
        </tr>`;
      })
      .join('');
    const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(invType)} ${escapeHtml(invNumber)}</title>
</head>
<body style="font-family:Arial,sans-serif;color:#0F172A;max-width:780px;margin:32px auto;padding:24px;border:1px solid #CBD5E1;border-radius:12px;">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #16A34A;padding-bottom:16px;margin-bottom:24px;">
    <div>
      <h1 style="margin:0;font-size:22px;">${escapeHtml(invSeller)}</h1>
      <p style="margin:4px 0 0;font-size:13px;color:#475569;">${escapeHtml(invSellerPhone)}</p>
    </div>
    <div style="text-align:right;">
      <div style="font-size:18px;font-weight:bold;color:#16A34A;">${escapeHtml(invType)}</div>
      <div style="font-size:13px;margin-top:4px;">N° ${escapeHtml(invNumber)}</div>
      <div style="font-size:13px;color:#475569;">Date : ${escapeHtml(invDate)}</div>
    </div>
  </div>
  <div style="margin-bottom:20px;font-size:14px;">
    <strong>Facturé à :</strong> ${escapeHtml(invClient)}
  </div>
  <table style="width:100%;border-collapse:collapse;font-size:13px;">
    <thead>
      <tr style="background:#0F172A;color:#FFFFFF;">
        <th style="padding:10px 12px;text-align:left;">Désignation</th>
        <th style="padding:10px 12px;text-align:center;">Qté</th>
        <th style="padding:10px 12px;text-align:right;">Prix unitaire</th>
        <th style="padding:10px 12px;text-align:right;">Total</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div style="text-align:right;margin-top:20px;font-size:18px;font-weight:bold;">
    TOTAL : <span style="color:#16A34A;">${escapeHtml(formatFcfa(invTotal))}</span>
  </div>
  <p style="margin-top:28px;font-size:12px;color:#64748B;border-top:1px solid #E2E8F0;padding-top:12px;">${escapeHtml(invNotes)}</p>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${invNumber.replace(/[^a-zA-Z0-9_-]/g, '_') || 'facture'}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // --- Tool 5 (Module 3): Outils gratuits de création IA (0 crédit SANDRINO DOCS) ---
  const [aiToolId, setAiToolId] = useState<FreeCreationToolId>('letter_pro');
  const [aiTone, setAiTone] = useState('Professionnel et clair');
  const [aiSender, setAiSender] = useState('');
  const [aiRecipient, setAiRecipient] = useState('');
  const [aiContext, setAiContext] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState<{ title: string; content: string; toolLabel: string } | null>(null);

  const selectedAiDef = AI_CREATION_TOOLS.find((t) => t.id === aiToolId) || AI_CREATION_TOOLS[0];

  const handleGenerateFreeAi = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiError('');
    setAiResult(null);
    setAiLoading(true);
    try {
      const res = await platformModulesService.generateFreeCreation({
        toolId: aiToolId,
        context: aiContext,
        tone: aiTone,
        senderName: aiSender,
        recipient: aiRecipient,
      });
      setAiResult({ title: res.title, content: res.content, toolLabel: res.toolLabel });
      markToolUsed();
    } catch (err: any) {
      setAiError(err?.message || 'Impossible de générer le texte pour le moment.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleDownloadAiTxt = () => {
    if (!aiResult) return;
    const blob = new Blob([`${aiResult.title}\n\n${aiResult.content}`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${aiResult.toolLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadAiHtml = () => {
    if (!aiResult) return;
    const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8" /><title>${escapeHtml(aiResult.title)}</title></head><body style="font-family:Arial,sans-serif;max-width:780px;margin:40px auto;padding:28px;color:#0F172A;line-height:1.65;"><h1 style="font-size:20px;border-bottom:2px solid #16A34A;padding-bottom:10px;">${escapeHtml(aiResult.title)}</h1><div style="white-space:pre-wrap;font-size:14px;margin-top:20px;">${escapeHtml(aiResult.content)}</div></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${aiResult.toolLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{ id: ToolTab; label: string; desc: string; icon: React.ReactNode }> = [
    {
      id: 'ai_create',
      label: 'Création IA gratuite',
      desc: '6 générateurs (0 crédit DOCS)',
      icon: <PenTool size={18} />,
    },
    {
      id: 'margin',
      label: 'Calculateur de marge',
      desc: 'Prix de vente & bénéfice FCFA',
      icon: <Calculator size={18} />,
    },
    {
      id: 'signature',
      label: 'Signature e-mail',
      desc: 'HTML prêt pour Gmail / Outlook',
      icon: <Mail size={18} />,
    },
    {
      id: 'bio',
      label: 'Bio WhatsApp & réseaux',
      desc: '4 variantes prêtes à copier',
      icon: <MessageSquare size={18} />,
    },
    {
      id: 'invoice',
      label: 'Mini-facturier / Reçu',
      desc: 'Créer, télécharger ou imprimer',
      icon: <FileSpreadsheet size={18} />,
    },
  ];

  return (
    <div className="min-h-screen bg-brand-grey pb-20">
      <section className="relative overflow-hidden bg-brand-navy text-white pt-10 pb-12 px-4 sm:px-6 border-b border-white/10 print:hidden">
        <NavyPhotoBackdrop imageKey="sandrino_docs" />
        <div className="relative z-10 mx-auto max-w-6xl">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold mb-5 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            Retour
          </button>
          {copyError && (
            <div className="mb-4 p-3 rounded-xl bg-amber-500/20 border border-amber-300/40 text-xs font-semibold text-amber-100">
              {copyError}
            </div>
          )}
          <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-[0.2em] mb-3">
            <Sparkles size={14} />
            100 % gratuit — sans compte requis
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight leading-tight">
            Outils Gratuits du Quotidien
          </h1>
          <p className="text-sm sm:text-base text-white/75 mt-3 max-w-2xl leading-relaxed">
            Quatre utilitaires concrets pour fixer vos prix en FCFA, soigner vos messages clients et préparer vos reçus en quelques secondes.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 -mt-6 print:mt-0 print:px-0">
        {/* Sélecteur d'outils */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-8 print:hidden">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`text-left p-4 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                  active
                    ? 'bg-brand-green text-white border-brand-green shadow-lg shadow-brand-green/20'
                    : 'bg-white text-brand-navy border-brand-grey hover:border-brand-green/60 shadow-sm'
                }`}
              >
                <div
                  className={`p-2 rounded-xl shrink-0 ${
                    active ? 'bg-white/20 text-white' : 'bg-brand-grey text-brand-green'
                  }`}
                >
                  {tab.icon}
                </div>
                <div className="min-w-0">
                  <div className="font-extrabold text-sm leading-snug">{tab.label}</div>
                  <div className={`text-[11px] mt-0.5 ${active ? 'text-white/85' : 'text-brand-navy/60'}`}>
                    {tab.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* OUTIL 5 (MODULE 3) : CRÉATION IA GRATUITE */}
        {activeTab === 'ai_create' && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <form
              onSubmit={handleGenerateFreeAi}
              className="lg:col-span-2 bg-white rounded-3xl border border-brand-grey p-6 sm:p-7 shadow-sm space-y-4"
            >
              <div>
                <div className="text-[11px] font-black uppercase tracking-wider text-brand-green mb-1">
                  Séparé de SANDRINO DOCS — 0 crédit consommé
                </div>
                <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                  Outils gratuits de création
                </h2>
                <p className="text-xs text-brand-navy/65 mt-1">
                  Sélectionnez un modèle, précisez vos informations et générez un texte professionnel prêt à copier ou télécharger.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                {AI_CREATION_TOOLS.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      setAiToolId(tool.id);
                      setAiError('');
                    }}
                    className={`text-left px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      aiToolId === tool.id
                        ? 'bg-brand-navy text-white border-brand-navy'
                        : 'bg-brand-grey/50 text-brand-navy border-brand-grey hover:border-brand-green'
                    }`}
                  >
                    {tool.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="space-y-1">
                  <span className="text-xs font-bold text-brand-navy">Expéditeur / Nom</span>
                  <input
                    value={aiSender}
                    onChange={(e) => setAiSender(e.target.value)}
                    placeholder="Optionnel"
                    className="w-full h-10 px-3 rounded-xl border border-brand-grey text-xs focus:outline-none focus:border-brand-green"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-bold text-brand-navy">Destinataire / Cible</span>
                  <input
                    value={aiRecipient}
                    onChange={(e) => setAiRecipient(e.target.value)}
                    placeholder="Optionnel"
                    className="w-full h-10 px-3 rounded-xl border border-brand-grey text-xs focus:outline-none focus:border-brand-green"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-brand-navy">Ton souhaité</span>
                <select
                  value={aiTone}
                  onChange={(e) => setAiTone(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-brand-grey text-xs font-semibold bg-white"
                >
                  <option value="Professionnel et clair">Professionnel et clair</option>
                  <option value="Formel et institutionnel">Formel et institutionnel</option>
                  <option value="Convaincant et commercial">Convaincant et commercial</option>
                  <option value="Chaleureux et direct">Chaleureux et direct</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-brand-navy">Informations nécessaires *</span>
                <textarea
                  required
                  minLength={10}
                  rows={4}
                  value={aiContext}
                  onChange={(e) => setAiContext(e.target.value)}
                  placeholder={selectedAiDef.placeholder}
                  className="w-full p-3 rounded-xl border border-brand-grey text-xs focus:outline-none focus:border-brand-green"
                />
              </label>
              <Button
                type="submit"
                variant="secondary"
                size="md"
                disabled={aiLoading}
                className="w-full rounded-xl text-xs font-extrabold"
              >
                {aiLoading ? (
                  <>
                    <Loader2 size={15} className="mr-1.5 animate-spin" />
                    Rédaction en cours...
                  </>
                ) : (
                  <>
                    <Sparkles size={15} className="mr-1.5" />
                    Générer gratuitement (0 crédit)
                  </>
                )}
              </Button>
            </form>

            <div className="lg:col-span-3 bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-brand-green">
                    Résultat généré
                  </div>
                  <h3 className="text-base font-black text-brand-navy">
                    {aiResult ? aiResult.title : selectedAiDef.label}
                  </h3>
                </div>
                {aiResult && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(aiResult.content, 'ai-create')}
                      className="h-9 px-3 rounded-xl bg-brand-grey hover:bg-brand-green hover:text-white text-brand-navy text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'ai-create' ? <Check size={14} /> : <Copy size={14} />}
                      {copiedKey === 'ai-create' ? 'Copié' : 'Copier'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadAiTxt}
                      className="h-9 px-3 rounded-xl border border-brand-grey hover:border-brand-green text-brand-navy text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download size={14} /> .TXT
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadAiHtml}
                      className="h-9 px-3 rounded-xl border border-brand-grey hover:border-brand-green text-brand-navy text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download size={14} /> .HTML
                    </button>
                  </div>
                )}
              </div>

              {aiError && (
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                  {aiError}
                </div>
              )}

              {aiResult ? (
                <div className="flex-1 p-5 rounded-2xl bg-brand-grey/45 border border-brand-grey text-sm text-brand-navy whitespace-pre-wrap leading-relaxed min-h-[280px]">
                  {aiResult.content}
                </div>
              ) : (
                <div className="flex-1 p-8 rounded-2xl bg-brand-grey/35 border border-dashed border-brand-navy/20 text-center flex flex-col items-center justify-center gap-2 min-h-[280px]">
                  <PenTool size={28} className="text-brand-navy/30" />
                  <p className="text-xs sm:text-sm font-semibold text-brand-navy/65 max-w-sm">
                    Remplissez le formulaire à gauche et lancez la création. Ce service est indépendant des crédits payants SANDRINO DOCS.
                  </p>
                </div>
              )}

              <div className="text-[11px] text-brand-navy/55 pt-2 border-t border-brand-grey flex flex-wrap items-center justify-between gap-2">
                <span>Pour des dossiers complets mis en page (PDF/DOCX), découvrez SANDRINO DOCS.</span>
                <Link to="/docs/catalogue" className="text-brand-green font-bold hover:underline">
                  Ouvrir SANDRINO DOCS →
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* OUTIL 1 : MARGE */}
        {activeTab === 'margin' && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3 bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-5">
              <div>
                <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                  Calculateur de marge &amp; prix de vente
                </h2>
                <p className="text-xs sm:text-sm text-brand-navy/65 mt-1">
                  Entrez votre coût d&apos;achat, vos frais annexes et la marge visée pour obtenir le juste prix en FCFA.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-brand-navy">Prix d&apos;achat / coût produit (FCFA)</span>
                  <input
                    type="number"
                    min={0}
                    value={costPrice}
                    onChange={(e) => setCostPrice(Number(e.target.value))}
                    className="w-full h-11 px-4 rounded-xl border border-brand-grey text-sm font-semibold focus:outline-none focus:border-brand-green tabular-nums"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-brand-navy">Frais (livraison, emballage, pub)</span>
                  <input
                    type="number"
                    min={0}
                    value={extraCosts}
                    onChange={(e) => setExtraCosts(Number(e.target.value))}
                    className="w-full h-11 px-4 rounded-xl border border-brand-grey text-sm font-semibold focus:outline-none focus:border-brand-green tabular-nums"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-brand-navy">Marge nette souhaitée ({targetMarginPct} %)</span>
                  <input
                    type="range"
                    min={5}
                    max={80}
                    value={targetMarginPct}
                    onChange={(e) => setTargetMarginPct(Number(e.target.value))}
                    className="w-full accent-brand-green mt-2"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-brand-navy">Ventes estimées par mois (unités)</span>
                  <input
                    type="number"
                    min={0}
                    value={monthlyQty}
                    onChange={(e) => setMonthlyQty(Number(e.target.value))}
                    className="w-full h-11 px-4 rounded-xl border border-brand-grey text-sm font-semibold focus:outline-none focus:border-brand-green tabular-nums"
                  />
                </label>
              </div>
            </div>

            <div className="relative overflow-hidden lg:col-span-2 bg-brand-navy text-white rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col justify-between gap-6">
              <NavyPhotoBackdrop imageKey="sandrino_docs" opacityClassName="opacity-25" />
              <div className="relative z-10 space-y-4">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Résultat recommandé
                </div>
                <div>
                  <div className="text-xs text-white/65">Prix de vente conseillé</div>
                  <div className="text-3xl sm:text-4xl font-black text-emerald-400 tabular-nums mt-1">
                    {formatFcfa(marginStats.sellingPrice)}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="p-3.5 rounded-2xl bg-white/8 border border-white/10">
                    <div className="text-[11px] text-white/60">Coût total</div>
                    <div className="text-sm font-extrabold tabular-nums mt-0.5">
                      {formatFcfa(marginStats.totalCost)}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white/8 border border-white/10">
                    <div className="text-[11px] text-white/60">Bénéfice / unité</div>
                    <div className="text-sm font-extrabold text-emerald-300 tabular-nums mt-0.5">
                      {formatFcfa(marginStats.unitProfit)}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white/8 border border-white/10">
                    <div className="text-[11px] text-white/60">Marge réelle</div>
                    <div className="text-sm font-extrabold tabular-nums mt-0.5">
                      {marginStats.realMarginPct.toFixed(1)} %
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white/8 border border-white/10">
                    <div className="text-[11px] text-white/60">Coefficient</div>
                    <div className="text-sm font-extrabold tabular-nums mt-0.5">
                      +{marginStats.markupPct.toFixed(0)} %
                    </div>
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/30">
                  <div className="text-xs text-emerald-200">
                    Projection sur <strong>{monthlyQty}</strong> ventes / mois :
                  </div>
                  <div className="text-base font-black text-white tabular-nums mt-1">
                    Chiffre d&apos;affaires : {formatFcfa(marginStats.monthlyRevenue)}
                  </div>
                  <div className="text-sm font-bold text-emerald-300 tabular-nums">
                    Bénéfice net estimé : {formatFcfa(marginStats.monthlyProfit)}
                  </div>
                </div>
              </div>
              <Link to="/docs/catalogue" className="relative z-10 block">
                <Button variant="secondary" size="md" className="w-full rounded-xl text-xs font-extrabold">
                  Aller plus loin avec SANDRINO DOCS
                  <ArrowRight size={14} className="ml-1.5" />
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* OUTIL 2 : SIGNATURE */}
        {activeTab === 'signature' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-4">
              <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                Générateur de signature e-mail pro
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1">
                  <span className="text-xs font-bold text-brand-navy">Nom complet</span>
                  <input value={sigName} onChange={(e) => setSigName(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green" />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-bold text-brand-navy">Poste / Métier</span>
                  <input value={sigRole} onChange={(e) => setSigRole(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green" />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-bold text-brand-navy">Entreprise / Marque</span>
                  <input value={sigCompany} onChange={(e) => setSigCompany(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green" />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-bold text-brand-navy">Téléphone / WhatsApp</span>
                  <input value={sigPhone} onChange={(e) => setSigPhone(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green" />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-bold text-brand-navy">Adresse e-mail</span>
                  <input value={sigEmail} onChange={(e) => setSigEmail(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green" />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-bold text-brand-navy">Site web (optionnel)</span>
                  <input value={sigWebsite} onChange={(e) => setSigWebsite(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green" />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-bold text-brand-navy">Ville &amp; pays</span>
                  <input value={sigCity} onChange={(e) => setSigCity(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green" />
                </label>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="text-xs font-bold uppercase tracking-wider text-brand-green">
                  Aperçu en direct
                </div>
                <div className="p-6 rounded-2xl bg-brand-grey/40 border border-brand-grey">
                  <div className="border-l-4 border-brand-green pl-4 space-y-1">
                    <div className="text-base font-extrabold text-brand-navy">{sigName || 'Votre nom'}</div>
                    <div className="text-xs font-bold text-brand-green">
                      {sigRole}
                      {sigCompany ? ` · ${sigCompany}` : ''}
                    </div>
                    {sigPhone && (
                      <div className="text-xs text-brand-navy/85">
                        Tél / WhatsApp : <strong>{sigPhone}</strong>
                      </div>
                    )}
                    {sigEmail && <div className="text-xs text-brand-navy/85">E-mail : {sigEmail}</div>}
                    {sigWebsite && <div className="text-xs text-brand-green">{sigWebsite}</div>}
                    {sigCity && <div className="text-[11px] text-brand-navy/55 pt-1">{sigCity}</div>}
                  </div>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="rounded-xl text-xs font-extrabold flex-1"
                  onClick={() => handleCopy(signatureHtml, 'sig-html')}
                >
                  {copiedKey === 'sig-html' ? <Check size={15} className="mr-1.5" /> : <Copy size={15} className="mr-1.5" />}
                  {copiedKey === 'sig-html' ? 'Code HTML copié !' : 'Copier le HTML'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  className="rounded-xl text-xs font-extrabold flex-1"
                  onClick={() => handleCopy(signaturePlain, 'sig-text')}
                >
                  {copiedKey === 'sig-text' ? <Check size={15} className="mr-1.5" /> : <Copy size={15} className="mr-1.5" />}
                  {copiedKey === 'sig-text' ? 'Texte copié !' : 'Copier en texte simple'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* OUTIL 3 : BIO */}
        {activeTab === 'bio' && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="lg:col-span-2 bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-4">
              <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                Générateur de bio pro
              </h2>
              <p className="text-xs text-brand-navy/65">
                Décrivez votre activité en 4 lignes : nous vous proposons 4 versions prêtes à coller.
              </p>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-brand-navy">Nom de votre marque / profil</span>
                <input value={bioName} onChange={(e) => setBioName(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green" />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-brand-navy">Ce que vous proposez</span>
                <textarea rows={2} value={bioActivity} onChange={(e) => setBioActivity(e.target.value)} className="w-full p-3 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green" />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-brand-navy">Votre avantage clé / promesse</span>
                <input value={bioPromise} onChange={(e) => setBioPromise(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green" />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-brand-navy">Appel à l&apos;action</span>
                <input value={bioCta} onChange={(e) => setBioCta(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green" />
              </label>
            </div>

            <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {bioVariants.map((variant) => (
                <div key={variant.id} className="bg-white rounded-3xl border border-brand-grey p-5 shadow-sm flex flex-col justify-between gap-4">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-brand-green mb-2">
                      {variant.label}
                    </div>
                    <p className="text-sm text-brand-navy whitespace-pre-line leading-relaxed">
                      {variant.text}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(variant.text, `bio-${variant.id}`)}
                    className="h-9 px-3 rounded-xl bg-brand-grey hover:bg-brand-green hover:text-white text-brand-navy text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copiedKey === `bio-${variant.id}` ? <Check size={14} /> : <Copy size={14} />}
                    {copiedKey === `bio-${variant.id}` ? 'Copié !' : 'Copier cette bio'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* OUTIL 4 : MINI-FACTURIER */}
        {activeTab === 'invoice' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-4 print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                  Mini-facturier / Reçu rapide
                </h2>
                <select
                  value={invType}
                  onChange={(e) => setInvType(e.target.value as 'FACTURE' | 'REÇU DE PAIEMENT')}
                  className="h-9 px-3 rounded-xl border border-brand-grey text-xs font-bold text-brand-navy"
                >
                  <option value="FACTURE">Facture</option>
                  <option value="REÇU DE PAIEMENT">Reçu de paiement</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs font-bold text-brand-navy">Numéro</span>
                  <input value={invNumber} onChange={(e) => setInvNumber(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-brand-grey text-sm" />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-bold text-brand-navy">Date</span>
                  <input type="date" value={invDate} onChange={(e) => setInvDate(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-brand-grey text-sm" />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-bold text-brand-navy">Votre entreprise / nom</span>
                  <input value={invSeller} onChange={(e) => setInvSeller(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-brand-grey text-sm" />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-bold text-brand-navy">Votre téléphone / WhatsApp</span>
                  <input value={invSellerPhone} onChange={(e) => setInvSellerPhone(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-brand-grey text-sm" />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-bold text-brand-navy">Client</span>
                  <input value={invClient} onChange={(e) => setInvClient(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-brand-grey text-sm" />
                </label>
              </div>

              <div className="space-y-2.5 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-brand-navy">Lignes facturées</span>
                  <button
                    type="button"
                    onClick={handleAddLine}
                    className="inline-flex items-center gap-1 text-xs font-bold text-brand-green hover:underline cursor-pointer"
                  >
                    <Plus size={14} /> Ajouter une ligne
                  </button>
                </div>
                {invLines.map((line) => (
                  <div key={line.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      value={line.label}
                      onChange={(e) => handleUpdateLine(line.id, { label: e.target.value })}
                      placeholder="Désignation"
                      className="col-span-5 h-9 px-2.5 rounded-lg border border-brand-grey text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      value={line.qty}
                      onChange={(e) => handleUpdateLine(line.id, { qty: Number(e.target.value) })}
                      aria-label="Quantité"
                      className="col-span-2 h-9 px-2 rounded-lg border border-brand-grey text-xs text-center tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      value={line.unitPrice}
                      onChange={(e) => handleUpdateLine(line.id, { unitPrice: Number(e.target.value) })}
                      aria-label="Prix unitaire"
                      className="col-span-4 h-9 px-2 rounded-lg border border-brand-grey text-xs text-right tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(line.id)}
                      aria-label="Supprimer la ligne"
                      className="col-span-1 h-9 flex items-center justify-center text-brand-navy/40 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-brand-navy">Note / conditions de paiement</span>
                <textarea rows={2} value={invNotes} onChange={(e) => setInvNotes(e.target.value)} className="w-full p-2.5 rounded-xl border border-brand-grey text-xs" />
              </label>

              <div className="flex flex-wrap gap-3 pt-2">
                <Button type="button" variant="secondary" size="md" className="rounded-xl text-xs font-extrabold flex-1" onClick={handleDownloadInvoiceHtml}>
                  <Download size={15} className="mr-1.5" />
                  Télécharger
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  className="rounded-xl text-xs font-extrabold flex-1"
                  onClick={() => {
                    markToolUsed();
                    window.print();
                  }}
                >
                  <Printer size={15} className="mr-1.5" />
                  Imprimer / PDF
                </Button>
              </div>
            </div>

            {/* Aperçu imprimable */}
            <div className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm print:border-0 print:shadow-none print:rounded-none">
              <div className="flex items-start justify-between gap-4 border-b-2 border-brand-green pb-4 mb-5">
                <div>
                  <h3 className="text-lg font-black text-brand-navy">{invSeller}</h3>
                  <p className="text-xs text-brand-navy/65">{invSellerPhone}</p>
                </div>
                <div className="text-right">
                  <div className="text-sm font-black text-brand-green uppercase">{invType}</div>
                  <div className="text-xs font-bold text-brand-navy mt-0.5">N° {invNumber}</div>
                  <div className="text-[11px] text-brand-navy/60">{invDate}</div>
                </div>
              </div>
              <div className="text-xs text-brand-navy/75 mb-4">
                Facturé à : <strong className="text-brand-navy">{invClient}</strong>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-brand-navy text-white">
                      <th className="py-2.5 px-3 text-left rounded-tl-lg">Désignation</th>
                      <th className="py-2.5 px-2 text-center">Qté</th>
                      <th className="py-2.5 px-2 text-right">P.U.</th>
                      <th className="py-2.5 px-3 text-right rounded-tr-lg">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invLines.map((line) => (
                      <tr key={line.id} className="border-b border-brand-grey">
                        <td className="py-2.5 px-3 text-brand-navy">{line.label}</td>
                        <td className="py-2.5 px-2 text-center tabular-nums">{line.qty}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums">
                          {Number(line.unitPrice || 0).toLocaleString('fr-FR')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                          {((Number(line.qty) || 0) * (Number(line.unitPrice) || 0)).toLocaleString('fr-FR')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-5 text-right text-lg font-black text-brand-navy tabular-nums">
                TOTAL : <span className="text-brand-green">{formatFcfa(invTotal)}</span>
              </div>
              <p className="mt-6 pt-3 border-t border-brand-grey text-[11px] text-brand-navy/60 leading-relaxed">
                {invNotes}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
