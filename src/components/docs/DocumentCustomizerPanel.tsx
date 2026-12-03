import React, { useMemo, useState } from 'react';
import { Check, ImagePlus, Palette, RotateCcw, Sliders, Trash2, UserCheck } from 'lucide-react';
import {
  DOC_ACCENT_PALETTE,
  DOC_PAGE_BACKGROUND_PALETTE,
  DOC_TEXT_COLOR_PALETTE,
  DocCustomizationSettings,
  DocFontChoice,
  DocFontSizeChoice,
  DocHeadingStyle,
  DocLineSpacingChoice,
  DocMarginsChoice,
  DocPresentationModel,
  DocTextAlignChoice,
  getDefaultCustomizationForDoc,
  inferDocVisualFamily,
  shouldUseCoverPage,
  shouldUseSectionPageBreaks,
} from '../../types/sandrino';
import { docsAiService } from '../../lib/docsAiService';

interface DocumentCustomizerPanelProps {
  templateId: string;
  categoryId?: string;
  content?: string;
  hasSectionImages?: boolean;
  availableModels: DocPresentationModel[];
  settings: DocCustomizationSettings;
  onChangeSettings: (next: DocCustomizationSettings) => void;
}

const FONT_OPTIONS: Array<{ value: DocFontChoice; label: string; sample: string }> = [
  { value: 'sans', label: 'Moderne (Sans Serif)', sample: 'Claire et dynamique' },
  { value: 'serif', label: 'Classique (Serif)', sample: 'Formelle et soignée' },
  { value: 'editorial', label: 'Éditoriale', sample: 'Chaleureuse et littéraire' },
  { value: 'clean', label: 'Épurée', sample: 'Neutre et ultra-lisible' },
];

export const DocumentCustomizerPanel = ({
  templateId,
  categoryId,
  content,
  hasSectionImages,
  availableModels,
  settings,
  onChangeSettings,
}: DocumentCustomizerPanelProps) => {
  const [showAllFamilies, setShowAllFamilies] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  const family = useMemo(
    () => inferDocVisualFamily(templateId, categoryId),
    [templateId, categoryId]
  );

  const familyLabel = useMemo(() => {
    switch (family) {
      case 'cv':
        return 'CV';
      case 'lettre':
        return 'Lettres';
      case 'facture':
        return 'Factures & Devis';
      default:
        return 'Rapports, Business plans & E-books';
    }
  }, [family]);

  const activeModels = useMemo(
    () => availableModels.filter((m) => m.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    [availableModels]
  );

  const displayedModels = useMemo(() => {
    if (showAllFamilies) return activeModels;
    const matched = activeModels.filter((m) => m.family === family);
    return matched.length > 0 ? matched : activeModels;
  }, [activeModels, family, showAllFamilies]);

  const handleSelectModel = (model: DocPresentationModel) => {
    onChangeSettings({
      ...settings,
      visualModelId: model.id,
      fontFamily: model.defaultFont,
      accentColor: model.defaultAccentColor,
    });
  };

  const handleResetDefaults = () => {
    onChangeSettings(
      getDefaultCustomizationForDoc(templateId, categoryId, availableModels, content)
    );
  };

  const resolvedCoverChecked = shouldUseCoverPage({
    templateId,
    categoryId,
    content,
    settings,
  });
  const resolvedSectionBreaksChecked = shouldUseSectionPageBreaks({
    templateId,
    categoryId,
    content,
    settings,
  });

  return (
    <div className="space-y-5">
      {/* Choix du modèle visuel */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-brand-navy uppercase tracking-tight flex items-center gap-2">
              <Palette size={18} className="text-brand-green" />
              Modèles visuels · {familyLabel}
            </h2>
            <p className="text-xs text-brand-navy/60 mt-0.5">
              Choisis une présentation adaptée à ton document : l&apos;aperçu A4 se met à jour instantanément.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAllFamilies(!showAllFamilies)}
            className="text-xs font-bold text-brand-green hover:underline self-start sm:self-center"
          >
            {showAllFamilies ? `Limiter aux modèles ${familyLabel}` : 'Voir tous les modèles'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {displayedModels.map((model) => {
            const isSelected = settings.visualModelId === model.id;
            return (
              <button
                key={model.id}
                type="button"
                onClick={() => handleSelectModel(model)}
                className={`text-left p-4 rounded-2xl border transition-all flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
                    : 'bg-brand-grey/40 text-brand-navy border-brand-grey hover:border-brand-green hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-sm">{model.name}</span>
                  {isSelected ? (
                    <span className="h-5 w-5 rounded-full bg-brand-green text-white flex items-center justify-center shrink-0">
                      <Check size={12} />
                    </span>
                  ) : (
                    <span
                      className="h-3.5 w-3.5 rounded-full shrink-0 border border-white/60"
                      style={{ backgroundColor: model.defaultAccentColor }}
                    />
                  )}
                </div>
                <p
                  className={`text-xs leading-relaxed ${
                    isSelected ? 'text-slate-300' : 'text-brand-navy/65'
                  }`}
                >
                  {model.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Options de personnalisation */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-extrabold text-brand-navy uppercase tracking-tight flex items-center gap-2">
            <Sliders size={17} className="text-brand-green" />
            Personnalisation de la mise en page
          </h3>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-navy/65 hover:text-brand-navy"
          >
            <RotateCcw size={13} />
            Réinitialiser
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          {/* Police */}
          <div>
            <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1.5">
              Police de caractères
            </label>
            <select
              value={settings.fontFamily}
              onChange={(e) =>
                onChangeSettings({ ...settings, fontFamily: e.target.value as DocFontChoice })
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey font-semibold text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
            >
              {FONT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} — {opt.sample}
                </option>
              ))}
            </select>
          </div>

          {/* Taille du texte */}
          <div>
            <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1.5">
              Taille du texte
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-brand-grey">
              {(
                [
                  { v: 'compact', l: 'Compact' },
                  { v: 'standard', l: 'Standard' },
                  { v: 'comfortable', l: 'Confort' },
                ] as Array<{ v: DocFontSizeChoice; l: string }>
              ).map((item) => (
                <button
                  key={item.v}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, fontSize: item.v })}
                  className={`py-2 rounded-lg font-bold transition-colors ${
                    settings.fontSize === item.v
                      ? 'bg-brand-navy text-white'
                      : 'text-brand-navy/70 hover:text-brand-navy'
                  }`}
                >
                  {item.l}
                </button>
              ))}
            </div>
          </div>

          {/* Style des titres */}
          <div>
            <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1.5">
              Style des titres
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-brand-grey">
              {(
                [
                  { v: 'standard', l: 'Sobre' },
                  { v: 'bordered', l: 'Souligné' },
                  { v: 'uppercase-accent', l: 'Bandeau' },
                ] as Array<{ v: DocHeadingStyle; l: string }>
              ).map((item) => (
                <button
                  key={item.v}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, headingStyle: item.v })}
                  className={`py-2 rounded-lg font-bold transition-colors ${
                    settings.headingStyle === item.v
                      ? 'bg-brand-navy text-white'
                      : 'text-brand-navy/70 hover:text-brand-navy'
                  }`}
                >
                  {item.l}
                </button>
              ))}
            </div>
          </div>

          {/* Espacement */}
          <div>
            <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1.5">
              Espacement des lignes
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-brand-grey">
              {(
                [
                  { v: 'compact', l: 'Serré' },
                  { v: 'normal', l: 'Équilibré' },
                  { v: 'relaxed', l: 'Aéré' },
                ] as Array<{ v: DocLineSpacingChoice; l: string }>
              ).map((item) => (
                <button
                  key={item.v}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, lineSpacing: item.v })}
                  className={`py-2 rounded-lg font-bold transition-colors ${
                    settings.lineSpacing === item.v
                      ? 'bg-brand-navy text-white'
                      : 'text-brand-navy/70 hover:text-brand-navy'
                  }`}
                >
                  {item.l}
                </button>
              ))}
            </div>
          </div>

          {/* Alignement */}
          <div>
            <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1.5">
              Alignement du texte
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-brand-grey">
              {(
                [
                  { v: 'left', l: 'Aligné à gauche' },
                  { v: 'justify', l: 'Justifié' },
                ] as Array<{ v: DocTextAlignChoice; l: string }>
              ).map((item) => (
                <button
                  key={item.v}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, textAlign: item.v })}
                  className={`py-2 rounded-lg font-bold transition-colors ${
                    settings.textAlign === item.v
                      ? 'bg-brand-navy text-white'
                      : 'text-brand-navy/70 hover:text-brand-navy'
                  }`}
                >
                  {item.l}
                </button>
              ))}
            </div>
          </div>

          {/* Marges A4 */}
          <div>
            <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1.5">
              Marges de page A4
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-brand-grey">
              {(
                [
                  { v: 'narrow', l: 'Étroites' },
                  { v: 'standard', l: 'Standard' },
                  { v: 'wide', l: 'Larges' },
                ] as Array<{ v: DocMarginsChoice; l: string }>
              ).map((item) => (
                <button
                  key={item.v}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, margins: item.v })}
                  className={`py-2 rounded-lg font-bold transition-colors ${
                    settings.margins === item.v
                      ? 'bg-brand-navy text-white'
                      : 'text-brand-navy/70 hover:text-brand-navy'
                  }`}
                >
                  {item.l}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Couleurs des pages, d'accentuation et du texte */}
        <div className="space-y-4 pt-2 border-t border-brand-grey">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-brand-navy/70 block">
                Couleur des pages du document
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-brand-navy cursor-pointer px-2.5 py-1 rounded-xl bg-brand-grey/60 border border-brand-grey hover:bg-white">
                <span>Couleur page libre :</span>
                <input
                  type="color"
                  value={settings.pageBackgroundColor || '#FFFFFF'}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, pageBackgroundColor: e.target.value })
                  }
                  className="h-5 w-7 rounded border-0 bg-transparent cursor-pointer p-0"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              {DOC_PAGE_BACKGROUND_PALETTE.map((swatch) => {
                const selected =
                  (settings.pageBackgroundColor || '#FFFFFF').toLowerCase() ===
                  swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() =>
                      onChangeSettings({ ...settings, pageBackgroundColor: swatch.hex })
                    }
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                      selected
                        ? 'bg-brand-navy text-white border-brand-navy'
                        : 'bg-brand-grey/50 text-brand-navy border-brand-grey hover:bg-white'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-slate-300 shrink-0"
                      style={{ backgroundColor: swatch.hex }}
                    />
                    <span>{swatch.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-brand-navy/70 block">
                Couleur d&apos;accentuation (titres &amp; bordures)
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-brand-navy cursor-pointer px-2.5 py-1 rounded-xl bg-brand-grey/60 border border-brand-grey hover:bg-white">
                <span>Couleur personnalisée :</span>
                <input
                  type="color"
                  value={settings.accentColor || '#0D1B2A'}
                  onChange={(e) => onChangeSettings({ ...settings, accentColor: e.target.value })}
                  className="h-5 w-7 rounded border-0 bg-transparent cursor-pointer p-0"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              {DOC_ACCENT_PALETTE.map((swatch) => {
                const selected = settings.accentColor.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => onChangeSettings({ ...settings, accentColor: swatch.hex })}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                      selected
                        ? 'bg-brand-navy text-white border-brand-navy'
                        : 'bg-brand-grey/50 text-brand-navy border-brand-grey hover:bg-white'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/50 shrink-0"
                      style={{ backgroundColor: swatch.hex }}
                    />
                    <span>{swatch.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-brand-navy/70 block">
                Couleur du texte
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-brand-navy cursor-pointer px-2.5 py-1 rounded-xl bg-brand-grey/60 border border-brand-grey hover:bg-white">
                <span>Couleur texte libre :</span>
                <input
                  type="color"
                  value={settings.textColor || '#1E293B'}
                  onChange={(e) => onChangeSettings({ ...settings, textColor: e.target.value })}
                  className="h-5 w-7 rounded border-0 bg-transparent cursor-pointer p-0"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              {DOC_TEXT_COLOR_PALETTE.map((swatch) => {
                const selected =
                  (settings.textColor || '#1E293B').toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => onChangeSettings({ ...settings, textColor: swatch.hex })}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                      selected
                        ? 'bg-brand-navy text-white border-brand-navy'
                        : 'bg-brand-grey/50 text-brand-navy border-brand-grey hover:bg-white'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-slate-300 shrink-0"
                      style={{ backgroundColor: swatch.hex }}
                    />
                    <span>{swatch.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Options de structure & pagination A4 */}
        <div className="space-y-2.5 pt-2 border-t border-brand-grey">
          <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-brand-navy">
            <input
              type="checkbox"
              checked={settings.showPageNumbers !== false}
              onChange={(e) =>
                onChangeSettings({ ...settings, showPageNumbers: e.target.checked })
              }
              className="h-4 w-4 rounded text-brand-green focus:ring-brand-green"
            />
            <span>Afficher les numéros de page en bas de chaque feuille A4</span>
          </label>

          <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-brand-navy">
            <input
              type="checkbox"
              checked={resolvedCoverChecked}
              onChange={(e) =>
                onChangeSettings({ ...settings, includeCoverPage: e.target.checked })
              }
              className="h-4 w-4 rounded text-brand-green focus:ring-brand-green"
            />
            <span>Page de présentation / couverture dédiée en début de document</span>
          </label>

          <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-brand-navy">
            <input
              type="checkbox"
              checked={resolvedSectionBreaksChecked}
              onChange={(e) =>
                onChangeSettings({ ...settings, sectionPageBreaks: e.target.checked })
              }
              className="h-4 w-4 rounded text-brand-green focus:ring-brand-green"
            />
            <span>
              Séparer chaque grande partie (##) sur sa propre page (nombre de pages adapté au volume)
            </span>
          </label>

          {hasSectionImages !== false && (
            <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-brand-navy">
              <input
                type="checkbox"
                checked={settings.includeSectionImages !== false}
                onChange={(e) =>
                  onChangeSettings({ ...settings, includeSectionImages: e.target.checked })
                }
                className="h-4 w-4 rounded text-brand-green focus:ring-brand-green"
              />
              <span>Afficher les illustrations IA générées dans chaque partie du document</span>
            </label>
          )}
        </div>
      </div>

      {/* Identité de l'auteur / émetteur & Logo (PARTIE 13) */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
        <div>
          <h3 className="text-base font-extrabold text-brand-navy uppercase tracking-tight flex items-center gap-2">
            <UserCheck size={17} className="text-brand-green" />
            Identité de l&apos;auteur / Émetteur &amp; Logo
          </h3>
          <p className="text-xs text-brand-navy/60 mt-0.5">
            Ces informations apparaissent automatiquement en en-tête de l&apos;aperçu, du PDF et du document Word (.docx).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
              Nom ou Entreprise
            </label>
            <input
              type="text"
              value={settings.authorName || ''}
              onChange={(e) =>
                onChangeSettings({ ...settings, authorName: e.target.value })
              }
              placeholder="Ex: Jean Kossi / Cabinet Horizon"
              className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey text-brand-navy font-semibold border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
            />
          </div>
          <div>
            <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
              E-mail de contact
            </label>
            <input
              type="email"
              value={settings.authorEmail || ''}
              onChange={(e) =>
                onChangeSettings({ ...settings, authorEmail: e.target.value })
              }
              placeholder="Ex: contact@entreprise.tg"
              className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey text-brand-navy font-semibold border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
            />
          </div>
          <div>
            <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
              Téléphone
            </label>
            <input
              type="text"
              value={settings.authorPhone || ''}
              onChange={(e) =>
                onChangeSettings({ ...settings, authorPhone: e.target.value })
              }
              placeholder="Ex: +228 90 00 00 00"
              className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey text-brand-navy font-semibold border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
            />
          </div>
          <div>
            <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
              Adresse / Ville
            </label>
            <input
              type="text"
              value={settings.authorAddress || ''}
              onChange={(e) =>
                onChangeSettings({ ...settings, authorAddress: e.target.value })
              }
              placeholder="Ex: Lomé, Togo"
              className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey text-brand-navy font-semibold border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="font-bold uppercase tracking-wider text-brand-navy/70 block text-xs">
            Logo professionnel (PNG ou JPG, max 1,5 Mo — optionnel)
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-brand-grey hover:bg-brand-navy hover:text-white text-brand-navy text-xs font-bold cursor-pointer transition-colors">
              <ImagePlus size={14} />
              <span>{settings.logoDataUrl ? 'Changer le logo' : 'Ajouter un logo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setLogoError(null);
                  try {
                    const dataUrl = await docsAiService.readLogoDataUrlForDoc(file);
                    onChangeSettings({ ...settings, logoDataUrl: dataUrl });
                  } catch (err: any) {
                    setLogoError(err?.message || 'Logo invalide.');
                  }
                }}
              />
            </label>

            {settings.logoDataUrl && (
              <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-brand-grey/50 border border-brand-grey">
                <img
                  src={settings.logoDataUrl}
                  alt="Aperçu du logo"
                  className="h-8 w-auto max-w-[96px] object-contain rounded"
                />
                <button
                  type="button"
                  onClick={() => {
                    setLogoError(null);
                    onChangeSettings({ ...settings, logoDataUrl: undefined });
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 hover:underline"
                >
                  <Trash2 size={12} />
                  Retirer
                </button>
              </div>
            )}
          </div>
          {logoError && (
            <p className="text-xs font-semibold text-red-600">{logoError}</p>
          )}
        </div>
      </div>
    </div>
  );
};
