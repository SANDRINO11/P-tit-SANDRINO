import { CustomDocFieldDef, DocTemplate } from '../types/sandrino';

export type FormFieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'date'
  | 'number'
  | 'textarea'
  | 'select';

export interface FormFieldDef {
  name: string;
  label: string;
  type: FormFieldType;
  required?: boolean;
  placeholder?: string;
  helpText?: string;
  options?: string[];
  rows?: number;
  colSpan?: 1 | 2;
  prefillProfileKey?: 'full_name' | 'email' | 'phone';
}

export interface RepeatableColumnDef {
  name: string;
  label: string;
  type: 'text' | 'number' | 'textarea';
  required?: boolean;
  placeholder?: string;
  colSpan?: 1 | 2;
}

export interface FormSectionDef {
  id: string;
  title: string;
  description?: string;
  kind: 'fields' | 'repeatable';
  fields?: FormFieldDef[];
  arrayKey?: string;
  itemLabel?: string;
  addButtonLabel?: string;
  requiredAtLeastOne?: boolean;
  isInvoiceLines?: boolean;
  currencyFieldName?: string;
  columns?: RepeatableColumnDef[];
}

export interface DocumentFormSchema {
  templateId: string;
  introNote?: string;
  sections: FormSectionDef[];
}

const SCHEMAS: Record<string, DocumentFormSchema> = {
  // ==========================================================
  // A. EMPLOI ET CARRIÈRE
  // ==========================================================
  'cv-professionnel': {
    templateId: 'cv-professionnel',
    introNote:
      'Renseigne ton profil et ajoute autant d’expériences et de formations que nécessaire pour préparer un CV professionnel complet.',
    sections: [
      {
        id: 'cv-identite',
        title: 'Identité & Coordonnées',
        kind: 'fields',
        fields: [
          { name: 'nomComplet', label: 'Nom et prénom', type: 'text', required: true, placeholder: 'Ex: Koffi Mensah', prefillProfileKey: 'full_name' },
          { name: 'adresseVille', label: 'Adresse et ville', type: 'text', required: true, placeholder: 'Ex: Quartier Tokoin, Lomé, Togo' },
          { name: 'telephone', label: 'Téléphone', type: 'tel', required: true, placeholder: 'Ex: +228 90 00 00 00', prefillProfileKey: 'phone' },
          { name: 'email', label: 'Adresse e-mail', type: 'email', required: true, placeholder: 'Ex: koffi.mensah@email.com', prefillProfileKey: 'email' },
          { name: 'posteRecherche', label: 'Poste recherché', type: 'text', required: true, colSpan: 2, placeholder: 'Ex: Développeur Web / Assistant Comptable / Commercial' },
          { name: 'profilProfessionnel', label: 'Profil professionnel (résumé)', type: 'textarea', required: true, rows: 3, colSpan: 2, placeholder: 'Présente en quelques lignes ton expérience, tes points forts et ton objectif...' },
        ],
      },
      {
        id: 'cv-experiences',
        title: 'Expériences professionnelles',
        description: 'Ajoute chaque poste ou mission effectuée (du plus récent au plus ancien).',
        kind: 'repeatable',
        arrayKey: 'experiences',
        itemLabel: 'Expérience',
        addButtonLabel: 'Ajouter une expérience',
        requiredAtLeastOne: true,
        columns: [
          { name: 'poste', label: 'Poste occupé', type: 'text', required: true, placeholder: 'Ex: Chargé de communication' },
          { name: 'entreprise', label: 'Entreprise / Organisation', type: 'text', required: true, placeholder: 'Ex: Studio Horizon' },
          { name: 'periode', label: 'Période', type: 'text', required: true, placeholder: 'Ex: Janv. 2023 – Déc. 2025' },
          { name: 'missions', label: 'Missions et réalisations clés', type: 'textarea', required: true, colSpan: 2, placeholder: 'Décris tes responsabilités et résultats obtenus...' },
        ],
      },
      {
        id: 'cv-formations',
        title: 'Formations et diplômes',
        description: 'Ajoute tes diplômes, certificats ou parcours de formation.',
        kind: 'repeatable',
        arrayKey: 'formations',
        itemLabel: 'Formation',
        addButtonLabel: 'Ajouter une formation',
        requiredAtLeastOne: true,
        columns: [
          { name: 'diplome', label: 'Diplôme ou formation', type: 'text', required: true, placeholder: 'Ex: Licence en Informatique de Gestion' },
          { name: 'etablissement', label: 'Établissement', type: 'text', required: true, placeholder: 'Ex: Université de Lomé' },
          { name: 'annee', label: 'Année / Période', type: 'text', required: true, placeholder: 'Ex: 2021 – 2024' },
        ],
      },
      {
        id: 'cv-atouts',
        title: 'Compétences, Langues & Centres d’intérêt',
        kind: 'fields',
        fields: [
          { name: 'competences', label: 'Compétences', type: 'textarea', required: true, rows: 3, placeholder: 'Ex: Gestion de projet, Excel avancé, React, Relation client...' },
          { name: 'langues', label: 'Langues parlées', type: 'textarea', required: true, rows: 3, placeholder: 'Ex: Français (Courant), Anglais (Intermédiaire), Éwé (Natif)...' },
          { name: 'centresInteret', label: "Centres d'intérêt", type: 'text', required: false, colSpan: 2, placeholder: 'Ex: Veille technologique, entrepreneuriat, lecture, sport...' },
        ],
      },
      {
        id: 'cv-references',
        title: 'Références professionnelles (facultatif)',
        description: 'Personnes pouvant attester de ton sérieux professionnel, si souhaité.',
        kind: 'repeatable',
        arrayKey: 'references',
        itemLabel: 'Référence',
        addButtonLabel: 'Ajouter une référence',
        requiredAtLeastOne: false,
        columns: [
          { name: 'nom', label: 'Nom et prénom', type: 'text', placeholder: 'Ex: Mme Ama Koffi' },
          { name: 'fonction', label: 'Fonction & Entreprise', type: 'text', placeholder: 'Ex: Directrice RH - Entreprise X' },
          { name: 'contact', label: 'Téléphone ou e-mail', type: 'text', placeholder: 'Ex: +228 91 00 00 00' },
        ],
      },
    ],
  },

  'lettre-motivation': {
    templateId: 'lettre-motivation',
    sections: [
      {
        id: 'lm-candidat',
        title: 'Tes informations',
        kind: 'fields',
        fields: [
          { name: 'nomComplet', label: 'Nom et prénom', type: 'text', required: true, prefillProfileKey: 'full_name', placeholder: 'Ex: Ami Dogbe' },
          { name: 'coordonnees', label: 'Coordonnées (Adresse, téléphone, e-mail)', type: 'textarea', required: true, rows: 2, placeholder: 'Ex: Lomé · +228 90 00 00 00 · ami@email.com' },
        ],
      },
      {
        id: 'lm-cible',
        title: 'Entreprise et poste visés',
        kind: 'fields',
        fields: [
          { name: 'entreprise', label: "Nom de l'entreprise", type: 'text', required: true, placeholder: 'Ex: Société Atlantique Services' },
          { name: 'posteRecherche', label: 'Poste recherché', type: 'text', required: true, placeholder: 'Ex: Responsable Marketing Digital' },
          { name: 'objetCandidature', label: 'Objet de la candidature', type: 'text', required: true, colSpan: 2, placeholder: 'Ex: Candidature au poste de Responsable Marketing Digital' },
        ],
      },
      {
        id: 'lm-contenu',
        title: 'Arguments & Motivations',
        kind: 'fields',
        fields: [
          { name: 'experiencesCompetences', label: 'Expériences et compétences clés', type: 'textarea', required: true, rows: 4, colSpan: 2, placeholder: 'Indique tes expériences marquantes et compétences directement utiles pour ce poste...' },
          { name: 'motivations', label: 'Motivations pour rejoindre l’entreprise', type: 'textarea', required: true, rows: 4, colSpan: 2, placeholder: 'Explique pourquoi cette entreprise t’attire et ce que tu comptes lui apporter...' },
        ],
      },
    ],
  },

  'lettre-demande-emploi': {
    templateId: 'lettre-demande-emploi',
    sections: [
      {
        id: 'lde-candidat',
        title: 'Identité du demandeur',
        kind: 'fields',
        fields: [
          { name: 'nomComplet', label: 'Nom et prénom', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'coordonnees', label: 'Coordonnées complètes (Ville, téléphone, e-mail)', type: 'textarea', required: true, rows: 2 },
        ],
      },
      {
        id: 'lde-destinataire',
        title: 'Recruteur & Poste sollicité',
        kind: 'fields',
        fields: [
          { name: 'destinataire', label: 'Entreprise / Destinataire', type: 'text', required: true, placeholder: 'Ex: Direction des Ressources Humaines - Groupe X' },
          { name: 'posteSollicite', label: 'Poste ou fonction demandée', type: 'text', required: true, placeholder: 'Ex: Agent administratif / Technicien' },
          { name: 'disponibilite', label: 'Disponibilité', type: 'text', required: true, placeholder: 'Ex: Immédiate / À partir du 1er du mois prochain' },
          { name: 'objet', label: 'Objet de la demande', type: 'text', required: true, placeholder: 'Ex: Demande d’emploi au poste de...' },
        ],
      },
      {
        id: 'lde-corps',
        title: 'Qualifications et motivation',
        kind: 'fields',
        fields: [
          { name: 'qualifications', label: 'Parcours, diplômes et savoir-faire', type: 'textarea', required: true, rows: 3, colSpan: 2 },
          { name: 'motivation', label: 'Motivation et engagement', type: 'textarea', required: true, rows: 3, colSpan: 2 },
        ],
      },
    ],
  },

  'lettre-demission': {
    templateId: 'lettre-demission',
    sections: [
      {
        id: 'ldem-salarie',
        title: 'Informations du salarié',
        kind: 'fields',
        fields: [
          { name: 'nomComplet', label: 'Nom et prénom', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'coordonnees', label: 'Coordonnées (Adresse, téléphone, e-mail)', type: 'text', required: true },
          { name: 'posteOccupe', label: 'Poste actuellement occupé', type: 'text', required: true },
          { name: 'entreprise', label: "Nom de l'entreprise", type: 'text', required: true },
        ],
      },
      {
        id: 'ldem-details',
        title: 'Modalités du départ',
        kind: 'fields',
        fields: [
          { name: 'destinataire', label: 'Destinataire et fonction', type: 'text', required: true, placeholder: 'Ex: Madame la Directrice Générale' },
          { name: 'dateEntree', label: "Date d'entrée en fonction (facultatif)", type: 'text', placeholder: 'Ex: 12 mars 2022' },
          { name: 'dateDepart', label: 'Date de départ souhaitée / durée de préavis', type: 'text', required: true, placeholder: 'Ex: 30 juin 2026 (préavis de 1 mois respecté)' },
          { name: 'villeDate', label: 'Ville et date du courrier', type: 'text', required: true, placeholder: 'Ex: Lomé, le 22 mai 2026' },
          { name: 'messageTransition', label: 'Précisions sur la passation ou remerciements', type: 'textarea', rows: 3, colSpan: 2, placeholder: 'Ex: Je reste disponible pour faciliter la transition de mes dossiers en cours.' },
        ],
      },
    ],
  },

  'lettre-recommandation': {
    templateId: 'lettre-recommandation',
    sections: [
      {
        id: 'lr-auteur',
        title: 'Auteur de la recommandation',
        kind: 'fields',
        fields: [
          { name: 'nomRecommandant', label: 'Nom et prénom du recommandant', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'fonctionRecommandant', label: 'Fonction et organisation', type: 'text', required: true, placeholder: 'Ex: Chef de projet chez TechSolutions' },
          { name: 'coordonneesRecommandant', label: 'Coordonnées de contact', type: 'text', required: true, colSpan: 2, placeholder: 'Téléphone et e-mail professionnel' },
        ],
      },
      {
        id: 'lr-beneficiaire',
        title: 'Personne recommandée & Contexte',
        kind: 'fields',
        fields: [
          { name: 'nomRecommande', label: 'Nom et prénom de la personne recommandée', type: 'text', required: true },
          { name: 'lienCollaboration', label: 'Cadre et durée de la collaboration', type: 'text', required: true, placeholder: 'Ex: Stagiaire puis collaborateur pendant 2 ans' },
          { name: 'contexte', label: 'Finalité de la recommandation', type: 'text', required: true, colSpan: 2, placeholder: 'Ex: Candidature à un poste / Demande de master / Bourse' },
          { name: 'qualitesRealisations', label: 'Qualités humaines, compétences et résultats observés', type: 'textarea', required: true, rows: 4, colSpan: 2, placeholder: 'Décris des faits concrets, l’attitude au travail et les réalisations marquantes...' },
        ],
      },
    ],
  },

  'lettre-demande-stage': {
    templateId: 'lettre-demande-stage',
    sections: [
      {
        id: 'lds-candidat',
        title: 'Informations du stagiaire',
        kind: 'fields',
        fields: [
          { name: 'nomComplet', label: 'Nom et prénom', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'coordonnees', label: 'Coordonnées (Adresse, téléphone, e-mail)', type: 'text', required: true },
          { name: 'etablissementFiliere', label: 'Établissement et filière / niveau', type: 'text', required: true, colSpan: 2, placeholder: 'Ex: 3e année en Génie Logiciel - École Supérieure de Gestion' },
        ],
      },
      {
        id: 'lds-stage',
        title: 'Entreprise & Modalités du stage',
        kind: 'fields',
        fields: [
          { name: 'entrepriseVisee', label: 'Entreprise ou structure visée', type: 'text', required: true },
          { name: 'serviceVise', label: 'Domaine ou service souhaité', type: 'text', required: true, placeholder: 'Ex: Service Informatique / Comptabilité' },
          { name: 'periodeStage', label: 'Durée et période souhaitées', type: 'text', required: true, colSpan: 2, placeholder: 'Ex: Stage de 3 mois à partir de juillet 2026' },
          { name: 'objectifsCompetences', label: 'Compétences actuelles et objectifs du stage', type: 'textarea', required: true, rows: 4, colSpan: 2 },
        ],
      },
    ],
  },

  // ==========================================================
  // B. ENTREPRENEURIAT ET BUSINESS
  // ==========================================================
  'business-plan': {
    templateId: 'business-plan',
    sections: [
      {
        id: 'bp-identite',
        title: 'Présentation générale du projet',
        kind: 'fields',
        fields: [
          { name: 'nomProjet', label: 'Nom du projet', type: 'text', required: true, placeholder: 'Ex: AgroConnect Togo' },
          { name: 'secteurActivite', label: "Secteur d'activité", type: 'text', required: true, placeholder: 'Ex: Commerce numérique / Agroalimentaire / Services tech' },
          { name: 'localisation', label: 'Localisation', type: 'text', required: true, colSpan: 2, placeholder: 'Ex: Lomé, Togo (rayonnement régional)' },
          { name: 'descriptionProjet', label: 'Description du projet', type: 'textarea', required: true, rows: 3, colSpan: 2, placeholder: 'Décris clairement la nature de ton projet et sa vision...' },
        ],
      },
      {
        id: 'bp-marche',
        title: 'Problème, Cible & Offre',
        kind: 'fields',
        fields: [
          { name: 'problemeAResoudre', label: 'Problème à résoudre', type: 'textarea', required: true, rows: 3, colSpan: 2, placeholder: 'Quel besoin concret ou difficulté rencontres-tu sur le terrain ?' },
          { name: 'publicCible', label: 'Public cible', type: 'textarea', required: true, rows: 2, placeholder: 'Qui sont tes clients ou bénéficiaires principaux ?' },
          { name: 'produitsServices', label: 'Produits ou services proposés', type: 'textarea', required: true, rows: 2, placeholder: 'Liste tes offres principales et ce qui les distingue.' },
        ],
      },
      {
        id: 'bp-strategie',
        title: 'Objectifs, Budget & Stratégie',
        kind: 'fields',
        fields: [
          { name: 'objectifs', label: 'Objectifs (à court et moyen terme)', type: 'textarea', required: true, rows: 3, colSpan: 2 },
          { name: 'budgetPrevisionnel', label: 'Budget prévisionnel', type: 'textarea', required: true, rows: 3, placeholder: 'Investissement initial, principales charges, sources de revenus...' },
          { name: 'strategieCommerciale', label: 'Stratégie commerciale', type: 'textarea', required: true, rows: 3, placeholder: 'Comment vas-tu attirer et fidéliser tes clients ?' },
        ],
      },
    ],
  },

  'plan-marketing': {
    templateId: 'plan-marketing',
    sections: [
      {
        id: 'pm-base',
        title: 'Marque & Offre',
        kind: 'fields',
        fields: [
          { name: 'nomEntreprise', label: 'Nom de l’entreprise ou marque', type: 'text', required: true },
          { name: 'offrePromue', label: 'Produit ou service à promouvoir', type: 'text', required: true },
          { name: 'cibleClient', label: 'Analyse de la cible (clients idéaux)', type: 'textarea', required: true, rows: 3, colSpan: 2 },
          { name: 'positionnement', label: 'Positionnement et valeur ajoutée face à la concurrence', type: 'textarea', required: true, rows: 3, colSpan: 2 },
        ],
      },
      {
        id: 'pm-actions',
        title: 'Objectifs & Plan d’action',
        kind: 'fields',
        fields: [
          { name: 'objectifsChiffres', label: 'Objectifs marketing et ventes', type: 'textarea', required: true, rows: 3 },
          { name: 'canauxAcquisition', label: 'Canaux de communication et acquisition', type: 'textarea', required: true, rows: 3, placeholder: 'Ex: Facebook, WhatsApp Business, prospection terrain, partenariats...' },
          { name: 'budgetCalendrier', label: 'Budget marketing et calendrier d’action', type: 'textarea', required: true, rows: 3, colSpan: 2 },
        ],
      },
    ],
  },

  facture: {
    templateId: 'facture',
    introNote:
      'Ajoute autant de lignes de produits ou services que nécessaire : le montant total est calculé automatiquement.',
    sections: [
      {
        id: 'fac-parties',
        title: 'Vendeur & Client',
        kind: 'fields',
        fields: [
          { name: 'nomEntreprise', label: "Nom de l'entreprise (vendeur)", type: 'text', required: true, placeholder: 'Ex: SANDRINO Digital Services' },
          { name: 'coordonneesVendeur', label: 'Coordonnées du vendeur (adresse, tél, e-mail)', type: 'textarea', required: true, rows: 2, placeholder: 'Ex: Lomé · +228 92 39 57 27 · contact@entreprise.tg' },
          { name: 'infosClient', label: 'Informations du client (nom / société, adresse, contact)', type: 'textarea', required: true, rows: 2, colSpan: 2, placeholder: 'Ex: Entreprise TogoTech · Quartier Adidogomé · +228 90 00 00 00' },
          { name: 'numeroFacture', label: 'Numéro de facture', type: 'text', required: true, placeholder: 'Ex: FAC-2026-001' },
          { name: 'dateFacture', label: 'Date', type: 'date', required: true },
          { name: 'devise', label: 'Devise', type: 'select', required: true, options: ['FCFA', 'EUR (€)', 'USD ($)'] },
        ],
      },
      {
        id: 'fac-lignes',
        title: 'Désignation des produits ou services',
        description: 'Saisis chaque prestation ou article avec sa quantité et son prix unitaire.',
        kind: 'repeatable',
        arrayKey: 'lignesFacture',
        itemLabel: 'Ligne',
        addButtonLabel: 'Ajouter une ligne de produit / service',
        requiredAtLeastOne: true,
        isInvoiceLines: true,
        currencyFieldName: 'devise',
        columns: [
          { name: 'designation', label: 'Désignation du produit ou service', type: 'text', required: true, colSpan: 2, placeholder: 'Ex: Création de site vitrine professionnel' },
          { name: 'quantite', label: 'Quantité', type: 'number', required: true, placeholder: '1' },
          { name: 'prixUnitaire', label: 'Prix unitaire', type: 'number', required: true, placeholder: '50000' },
        ],
      },
      {
        id: 'fac-paiement',
        title: 'Conditions de paiement',
        kind: 'fields',
        fields: [
          { name: 'conditionsPaiement', label: 'Conditions et modalités de paiement', type: 'textarea', required: true, rows: 3, colSpan: 2, placeholder: 'Ex: Paiement à réception via T-Money / Moov Money ou virement bancaire sous 7 jours.' },
        ],
      },
    ],
  },

  devis: {
    templateId: 'devis',
    introNote:
      'Ajoute tes prestations ligne par ligne pour obtenir une estimation totale claire à proposer au client.',
    sections: [
      {
        id: 'dev-infos',
        title: 'Prestataire & Prospect',
        kind: 'fields',
        fields: [
          { name: 'nomEntreprise', label: "Nom de l'entreprise", type: 'text', required: true },
          { name: 'coordonneesPrestataire', label: 'Coordonnées du prestataire', type: 'textarea', required: true, rows: 2 },
          { name: 'infosClient', label: 'Informations du client', type: 'textarea', required: true, rows: 2, colSpan: 2 },
          { name: 'numeroDevis', label: 'Numéro du devis', type: 'text', required: true, placeholder: 'Ex: DEV-2026-014' },
          { name: 'dateDevis', label: 'Date d’émission', type: 'date', required: true },
          { name: 'dureeValidite', label: 'Durée de validité', type: 'text', required: true, placeholder: 'Ex: 30 jours' },
          { name: 'devise', label: 'Devise', type: 'select', required: true, options: ['FCFA', 'EUR (€)', 'USD ($)'] },
        ],
      },
      {
        id: 'dev-lignes',
        title: 'Prestations et chiffrage',
        kind: 'repeatable',
        arrayKey: 'lignesDevis',
        itemLabel: 'Prestation',
        addButtonLabel: 'Ajouter une prestation',
        requiredAtLeastOne: true,
        isInvoiceLines: true,
        currencyFieldName: 'devise',
        columns: [
          { name: 'designation', label: 'Désignation de la prestation', type: 'text', required: true, colSpan: 2, placeholder: 'Ex: Conception maquette & intégration' },
          { name: 'quantite', label: 'Quantité', type: 'number', required: true, placeholder: '1' },
          { name: 'prixUnitaire', label: 'Prix unitaire', type: 'number', required: true, placeholder: '25000' },
        ],
      },
      {
        id: 'dev-conditions',
        title: "Conditions d'exécution",
        kind: 'fields',
        fields: [
          { name: 'conditionsExecution', label: 'Délais de livraison et modalités d’acompte', type: 'textarea', required: true, rows: 3, colSpan: 2, placeholder: 'Ex: Acompte de 50 % à la signature, solde à la livraison.' },
        ],
      },
    ],
  },

  'recu-paiement': {
    templateId: 'recu-paiement',
    sections: [
      {
        id: 'recu-parties',
        title: 'Émetteur & Payeur',
        kind: 'fields',
        fields: [
          { name: 'nomEmetteur', label: 'Nom / Entreprise émettrice', type: 'text', required: true },
          { name: 'coordonneesEmetteur', label: 'Coordonnées de l’émetteur', type: 'text', required: true },
          { name: 'nomPayeur', label: 'Nom du client / payeur', type: 'text', required: true },
          { name: 'numeroRecu', label: 'Numéro de reçu', type: 'text', required: true, placeholder: 'Ex: REC-2026-008' },
        ],
      },
      {
        id: 'recu-reglement',
        title: 'Détails du règlement',
        kind: 'fields',
        fields: [
          { name: 'dateReglement', label: 'Date du paiement', type: 'date', required: true },
          { name: 'modePaiement', label: 'Mode de paiement', type: 'select', required: true, options: ['T-Money (Mixx by Yas)', 'Moov Money (Flooz)', 'Espèces', 'Virement bancaire', 'Autre'] },
          { name: 'montantRecu', label: 'Montant reçu', type: 'number', required: true, placeholder: 'Ex: 25000' },
          { name: 'devise', label: 'Devise', type: 'select', required: true, options: ['FCFA', 'EUR (€)', 'USD ($)'] },
          { name: 'objetPaiement', label: 'Objet du paiement (facture / service réglé)', type: 'textarea', required: true, rows: 2, colSpan: 2 },
          { name: 'referenceTransaction', label: 'Référence de transaction (facultatif)', type: 'text', colSpan: 2, placeholder: 'Ex: Référence SMS Mobile Money' },
        ],
      },
    ],
  },

  'presentation-projet': {
    templateId: 'presentation-projet',
    sections: [
      {
        id: 'pp-general',
        title: 'Identité du projet',
        kind: 'fields',
        fields: [
          { name: 'titreProjet', label: 'Titre du projet', type: 'text', required: true },
          { name: 'porteurProjet', label: 'Porteur ou organisation', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'contexteProblematique', label: 'Contexte et problématique adressée', type: 'textarea', required: true, rows: 3, colSpan: 2 },
          { name: 'solutionProposee', label: 'Solution proposée et valeur ajoutée', type: 'textarea', required: true, rows: 3, colSpan: 2 },
        ],
      },
      {
        id: 'pp-axes',
        title: 'Axes principaux du dossier',
        kind: 'repeatable',
        arrayKey: 'axesProjet',
        itemLabel: 'Axe',
        addButtonLabel: 'Ajouter un axe du projet',
        requiredAtLeastOne: true,
        columns: [
          { name: 'titre', label: 'Titre de l’axe / phase', type: 'text', required: true },
          { name: 'details', label: 'Actions et contenu prévu', type: 'textarea', required: true, colSpan: 2 },
        ],
      },
      {
        id: 'pp-impact',
        title: 'Impact & Besoins',
        kind: 'fields',
        fields: [
          { name: 'beneficiairesImpact', label: 'Bénéficiaires et impact attendu', type: 'textarea', required: true, rows: 2 },
          { name: 'besoinsEtapes', label: 'Moyens nécessaires et prochaines étapes', type: 'textarea', required: true, rows: 2 },
        ],
      },
    ],
  },

  'plan-affaires-simplifie': {
    templateId: 'plan-affaires-simplifie',
    sections: [
      {
        id: 'pas-essentiel',
        title: 'L’essentiel de l’activité',
        kind: 'fields',
        fields: [
          { name: 'nomActivite', label: "Nom de l'activité ou enseigne", type: 'text', required: true },
          { name: 'activitePrincipale', label: 'Activité principale', type: 'text', required: true },
          { name: 'zoneGeographique', label: 'Ville et zone d’activité', type: 'text', required: true },
          { name: 'clienteleVisee', label: 'Clientèle visée', type: 'text', required: true },
          { name: 'offreProposee', label: 'Offre de produits / services', type: 'textarea', required: true, rows: 3, colSpan: 2 },
          { name: 'coutsDemarrage', label: 'Estimation des coûts de démarrage et prix', type: 'textarea', required: true, rows: 2 },
          { name: 'objectifs6Mois', label: 'Objectifs à 6 mois', type: 'textarea', required: true, rows: 2 },
        ],
      },
    ],
  },

  // ==========================================================
  // C. DOCUMENTS ADMINISTRATIFS
  // ==========================================================
  'lettre-demande': {
    templateId: 'lettre-demande',
    sections: [
      {
        id: 'ca-expediteur',
        title: 'Expéditeur & Destinataire',
        kind: 'fields',
        fields: [
          { name: 'nomExpediteur', label: "Nom et prénom de l'expéditeur", type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'adresseExpediteur', label: 'Adresse', type: 'text', required: true },
          { name: 'telephoneExpediteur', label: 'Téléphone', type: 'tel', required: true, prefillProfileKey: 'phone' },
          { name: 'villeDate', label: 'Ville et date', type: 'text', required: true, placeholder: 'Ex: Lomé, le 22 novembre 2026' },
          { name: 'destinataire', label: 'Destinataire (nom ou organisme)', type: 'text', required: true },
          { name: 'fonctionDestinataire', label: 'Fonction du destinataire', type: 'text', required: true, placeholder: 'Ex: Monsieur le Maire / Directeur Général' },
        ],
      },
      {
        id: 'ca-demande',
        title: 'Objet et contenu de la demande',
        kind: 'fields',
        fields: [
          { name: 'objetLettre', label: 'Objet de la lettre', type: 'text', required: true, colSpan: 2 },
          { name: 'motifDemande', label: 'Motif de la demande', type: 'textarea', required: true, rows: 4, colSpan: 2 },
          { name: 'infosComplementaires', label: 'Informations complémentaires (facultatif)', type: 'textarea', rows: 3, colSpan: 2 },
        ],
      },
    ],
  },

  'lettre-reclamation': {
    templateId: 'lettre-reclamation',
    sections: [
      {
        id: 'crec-parties',
        title: 'Expéditeur & Service concerné',
        kind: 'fields',
        fields: [
          { name: 'nomExpediteur', label: "Nom et prénom de l'expéditeur", type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'adresseExpediteur', label: 'Adresse', type: 'text', required: true },
          { name: 'telephoneExpediteur', label: 'Téléphone', type: 'tel', required: true, prefillProfileKey: 'phone' },
          { name: 'villeDate', label: 'Ville et date', type: 'text', required: true },
          { name: 'destinataire', label: 'Destinataire / Organisme', type: 'text', required: true },
          { name: 'fonctionDestinataire', label: 'Fonction du destinataire', type: 'text', required: true, placeholder: 'Ex: Responsable du Service Client' },
        ],
      },
      {
        id: 'crec-dossier',
        title: 'Détails de la réclamation',
        kind: 'fields',
        fields: [
          { name: 'objetLettre', label: 'Objet de la réclamation et référence dossier', type: 'text', required: true, colSpan: 2 },
          { name: 'motifDemande', label: 'Exposé des faits et motif de la réclamation', type: 'textarea', required: true, rows: 4, colSpan: 2 },
          { name: 'infosComplementaires', label: 'Solution attendue et pièces jointes', type: 'textarea', required: true, rows: 3, colSpan: 2 },
        ],
      },
    ],
  },

  'lettre-autorisation': {
    templateId: 'lettre-autorisation',
    sections: [
      {
        id: 'caut-signataire',
        title: 'Signataire & Bénéficiaire',
        kind: 'fields',
        fields: [
          { name: 'nomExpediteur', label: 'Nom et prénom du signataire', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'adresseExpediteur', label: 'Adresse', type: 'text', required: true },
          { name: 'telephoneExpediteur', label: 'Téléphone', type: 'tel', required: true, prefillProfileKey: 'phone' },
          { name: 'villeDate', label: 'Ville et date', type: 'text', required: true },
          { name: 'destinataire', label: 'Personne ou structure autorisée (bénéficiaire)', type: 'text', required: true },
          { name: 'fonctionDestinataire', label: 'Qualité / Pièce d’identité ou fonction', type: 'text', required: true },
        ],
      },
      {
        id: 'caut-objet',
        title: 'Cadre de l’autorisation',
        kind: 'fields',
        fields: [
          { name: 'objetLettre', label: "Objet de l'autorisation", type: 'text', required: true, colSpan: 2 },
          { name: 'motifDemande', label: 'Actes autorisés et durée / date de validité', type: 'textarea', required: true, rows: 4, colSpan: 2 },
          { name: 'infosComplementaires', label: 'Réserves ou mentions complémentaires', type: 'textarea', rows: 2, colSpan: 2 },
        ],
      },
    ],
  },

  'lettre-invitation': {
    templateId: 'lettre-invitation',
    sections: [
      {
        id: 'cinv-parties',
        title: 'Organisateur & Invité',
        kind: 'fields',
        fields: [
          { name: 'nomExpediteur', label: 'Nom de l’organisateur / structure', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'adresseExpediteur', label: 'Adresse', type: 'text', required: true },
          { name: 'telephoneExpediteur', label: 'Téléphone', type: 'tel', required: true, prefillProfileKey: 'phone' },
          { name: 'villeDate', label: 'Ville et date', type: 'text', required: true },
          { name: 'destinataire', label: 'Nom du destinataire invité', type: 'text', required: true },
          { name: 'fonctionDestinataire', label: 'Fonction / Titre du destinataire', type: 'text', required: true },
        ],
      },
      {
        id: 'cinv-evenement',
        title: 'Détails de l’événement',
        kind: 'fields',
        fields: [
          { name: 'objetLettre', label: "Objet de l'invitation / Nom de l'événement", type: 'text', required: true, colSpan: 2 },
          { name: 'motifDemande', label: 'Date, heure, lieu et programme de l’événement', type: 'textarea', required: true, rows: 4, colSpan: 2 },
          { name: 'infosComplementaires', label: 'Modalités de confirmation de présence (RSVP)', type: 'textarea', rows: 2, colSpan: 2 },
        ],
      },
    ],
  },

  'lettre-demande-partenariat': {
    templateId: 'lettre-demande-partenariat',
    sections: [
      {
        id: 'cpart-parties',
        title: 'Expéditeur & Partenaire ciblé',
        kind: 'fields',
        fields: [
          { name: 'nomExpediteur', label: 'Nom / Organisation initiatrice', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'adresseExpediteur', label: 'Adresse', type: 'text', required: true },
          { name: 'telephoneExpediteur', label: 'Téléphone', type: 'tel', required: true, prefillProfileKey: 'phone' },
          { name: 'villeDate', label: 'Ville et date', type: 'text', required: true },
          { name: 'destinataire', label: 'Entreprise ou institution contactée', type: 'text', required: true },
          { name: 'fonctionDestinataire', label: 'Fonction du responsable destinataire', type: 'text', required: true },
        ],
      },
      {
        id: 'cpart-proposition',
        title: 'Proposition de collaboration',
        kind: 'fields',
        fields: [
          { name: 'objetLettre', label: 'Objet de la demande de partenariat', type: 'text', required: true, colSpan: 2 },
          { name: 'motifDemande', label: 'Présentation du projet et forme de partenariat souhaitée', type: 'textarea', required: true, rows: 4, colSpan: 2 },
          { name: 'infosComplementaires', label: 'Retombées positives pour les deux parties et proposition de rendez-vous', type: 'textarea', required: true, rows: 3, colSpan: 2 },
        ],
      },
    ],
  },

  'lettre-remerciement': {
    templateId: 'lettre-remerciement',
    sections: [
      {
        id: 'crem-parties',
        title: 'Expéditeur & Destinataire',
        kind: 'fields',
        fields: [
          { name: 'nomExpediteur', label: "Nom et prénom de l'expéditeur", type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'adresseExpediteur', label: 'Adresse', type: 'text', required: true },
          { name: 'telephoneExpediteur', label: 'Téléphone', type: 'tel', required: true, prefillProfileKey: 'phone' },
          { name: 'villeDate', label: 'Ville et date', type: 'text', required: true },
          { name: 'destinataire', label: 'Destinataire', type: 'text', required: true },
          { name: 'fonctionDestinataire', label: 'Fonction du destinataire', type: 'text', required: true },
        ],
      },
      {
        id: 'crem-contenu',
        title: 'Objet et message',
        kind: 'fields',
        fields: [
          { name: 'objetLettre', label: 'Objet de la lettre', type: 'text', required: true, colSpan: 2 },
          { name: 'motifDemande', label: 'Motif du remerciement et apport reçu', type: 'textarea', required: true, rows: 4, colSpan: 2 },
          { name: 'infosComplementaires', label: 'Perspective ou mot final (facultatif)', type: 'textarea', rows: 2, colSpan: 2 },
        ],
      },
    ],
  },

  // ==========================================================
  // D. ÉTUDES ET FORMATION
  // ==========================================================
  'rapport-stage': {
    templateId: 'rapport-stage',
    sections: [
      {
        id: 'rs-cadre',
        title: 'Cadre académique & Entreprise',
        kind: 'fields',
        fields: [
          { name: 'nomComplet', label: 'Nom et prénom', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'etablissementScolaire', label: 'Établissement scolaire / Université', type: 'text', required: true },
          { name: 'entrepriseAccueil', label: "Entreprise d'accueil", type: 'text', required: true },
          { name: 'periodeStage', label: 'Période du stage', type: 'text', required: true, placeholder: 'Ex: Du 1er juillet au 30 septembre 2026' },
          { name: 'serviceConcerne', label: 'Service concerné', type: 'text', required: true, colSpan: 2, placeholder: 'Ex: Direction Technique / Service Informatique' },
        ],
      },
      {
        id: 'rs-bilan',
        title: 'Missions, Compétences & Bilan',
        kind: 'fields',
        fields: [
          { name: 'missionsRealisees', label: 'Missions réalisées', type: 'textarea', required: true, rows: 4, colSpan: 2, placeholder: 'Décris les tâches effectuées et projets auxquels tu as participé...' },
          { name: 'competencesAcquises', label: 'Compétences acquises', type: 'textarea', required: true, rows: 3, colSpan: 2 },
          { name: 'difficultesRencontrees', label: 'Difficultés rencontrées et solutions apportées', type: 'textarea', required: true, rows: 3, colSpan: 2 },
          { name: 'remerciements', label: 'Remerciements', type: 'textarea', required: true, rows: 3, colSpan: 2, placeholder: 'Encadreur pédagogique, maître de stage, équipe d’accueil...' },
        ],
      },
    ],
  },

  'rapport-activite': {
    templateId: 'rapport-activite',
    sections: [
      {
        id: 'ra-cadre',
        title: 'Informations générales',
        kind: 'fields',
        fields: [
          { name: 'responsable', label: 'Nom du rédacteur / responsable', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'structure', label: 'Organisation / Département / Association', type: 'text', required: true },
          { name: 'periode', label: 'Période couverte par le rapport', type: 'text', required: true, colSpan: 2, placeholder: 'Ex: Trimestre 1 — Janvier à Mars 2026' },
        ],
      },
      {
        id: 'ra-bilan',
        title: 'Activités & Résultats',
        kind: 'fields',
        fields: [
          { name: 'objectifsInitiaux', label: 'Objectifs initiaux fixés', type: 'textarea', required: true, rows: 3, colSpan: 2 },
          { name: 'activitesMenees', label: 'Activités et actions réalisées', type: 'textarea', required: true, rows: 4, colSpan: 2 },
          { name: 'resultatsObtenus', label: 'Résultats et indicateurs marquants', type: 'textarea', required: true, rows: 3 },
          { name: 'recommandations', label: 'Difficultés & recommandations pour la suite', type: 'textarea', required: true, rows: 3 },
        ],
      },
    ],
  },

  expose: {
    templateId: 'expose',
    sections: [
      {
        id: 'exp-sujet',
        title: 'Sujet et problématique',
        kind: 'fields',
        fields: [
          { name: 'auteur', label: 'Nom de l’étudiant ou présentateur', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'matiere', label: 'Discipline / Matière / Contexte', type: 'text', required: true },
          { name: 'titreExpose', label: "Titre exact de l'exposé", type: 'text', required: true, colSpan: 2 },
          { name: 'problematique', label: 'Problématique centrale', type: 'textarea', required: true, rows: 3, colSpan: 2 },
        ],
      },
      {
        id: 'exp-plan',
        title: 'Parties du plan',
        description: 'Ajoute les grandes parties de ton exposé dans l’ordre de présentation.',
        kind: 'repeatable',
        arrayKey: 'partiesExpose',
        itemLabel: 'Partie',
        addButtonLabel: 'Ajouter une partie',
        requiredAtLeastOne: true,
        columns: [
          { name: 'titrePartie', label: 'Titre de la partie', type: 'text', required: true },
          { name: 'argumentsCles', label: 'Idées et exemples clés', type: 'textarea', required: true, colSpan: 2 },
        ],
      },
      {
        id: 'exp-conclusion',
        title: 'Conclusion souhaitée',
        kind: 'fields',
        fields: [
          { name: 'conclusion', label: 'Message de conclusion et ouverture', type: 'textarea', required: true, rows: 3, colSpan: 2 },
        ],
      },
    ],
  },

  'resume-document': {
    templateId: 'resume-document',
    sections: [
      {
        id: 'res-source',
        title: 'Document source à résumer',
        kind: 'fields',
        fields: [
          { name: 'titreSource', label: 'Titre du document original', type: 'text', required: true },
          { name: 'auteurSource', label: 'Auteur ou source (facultatif)', type: 'text' },
          { name: 'typeSource', label: 'Nature du document', type: 'select', required: true, options: ['Cours / Polycopié', 'Article / Étude', 'Livre / Ouvrage', 'Rapport officiel', 'Autre texte'] },
          { name: 'longueurSouhaitee', label: 'Format de résumé souhaité', type: 'select', required: true, options: ['Synthèse courte (1 page)', 'Fiche structurée par points', 'Résumé détaillé'] },
          { name: 'ideeCentrale', label: 'Thèse ou idée principale du texte', type: 'textarea', required: true, rows: 3, colSpan: 2 },
          { name: 'pointsCles', label: 'Extraits ou points essentiels à conserver', type: 'textarea', required: true, rows: 5, colSpan: 2, placeholder: 'Colle ici les idées, chapitres ou passages majeurs à synthétiser...' },
        ],
      },
    ],
  },

  'lettre-demande-bourse': {
    templateId: 'lettre-demande-bourse',
    sections: [
      {
        id: 'ldb-candidat',
        title: 'Profil du candidat',
        kind: 'fields',
        fields: [
          { name: 'nomComplet', label: 'Nom et prénom', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'coordonnees', label: 'Coordonnées complètes', type: 'text', required: true },
          { name: 'parcoursEtudes', label: 'Niveau actuel, filière et établissement', type: 'text', required: true, colSpan: 2 },
        ],
      },
      {
        id: 'ldb-programme',
        title: 'Programme de bourse & Motivation',
        kind: 'fields',
        fields: [
          { name: 'organismeBourse', label: 'Organisme / Programme de bourse visé', type: 'text', required: true },
          { name: 'formationVisee', label: 'Formation et établissement visés', type: 'text', required: true },
          { name: 'resultatsAcademiques', label: 'Résultats académiques et distinctions', type: 'textarea', required: true, rows: 3, colSpan: 2 },
          { name: 'projetProfessionnel', label: 'Projet d’études, projet professionnel et motivation', type: 'textarea', required: true, rows: 4, colSpan: 2 },
        ],
      },
    ],
  },

  'projet-academique': {
    templateId: 'projet-academique',
    sections: [
      {
        id: 'pa-cadre',
        title: 'Identification du projet académique',
        kind: 'fields',
        fields: [
          { name: 'auteurs', label: 'Nom(s) de l’étudiant ou du groupe', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'etablissementFiliere', label: 'Établissement et filière', type: 'text', required: true },
          { name: 'titreProjet', label: 'Titre ou thème du projet', type: 'text', required: true, colSpan: 2 },
          { name: 'problematique', label: 'Contexte et problématique de recherche', type: 'textarea', required: true, rows: 3, colSpan: 2 },
        ],
      },
      {
        id: 'pa-etapes',
        title: 'Méthodologie & Étapes',
        kind: 'repeatable',
        arrayKey: 'etapesMethodologie',
        itemLabel: 'Phase',
        addButtonLabel: 'Ajouter une phase méthodologique',
        requiredAtLeastOne: true,
        columns: [
          { name: 'phase', label: 'Nom de la phase', type: 'text', required: true },
          { name: 'travaux', label: 'Travaux, outils ou données prévues', type: 'textarea', required: true, colSpan: 2 },
        ],
      },
      {
        id: 'pa-resultats',
        title: 'Objectifs & Livrables attendus',
        kind: 'fields',
        fields: [
          { name: 'resultatsAttendus', label: 'Résultats et livrables finaux', type: 'textarea', required: true, rows: 3, colSpan: 2 },
        ],
      },
    ],
  },

  // ==========================================================
  // E. DOCUMENTS PERSONNELS
  // ==========================================================
  'lettre-personnelle': {
    templateId: 'lettre-personnelle',
    sections: [
      {
        id: 'lp-infos',
        title: 'Expéditeur & Destinataire',
        kind: 'fields',
        fields: [
          { name: 'nomComplet', label: 'Nom et prénom', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'villeDate', label: 'Ville et date', type: 'text', required: true },
          { name: 'destinataire', label: 'Destinataire', type: 'text', required: true },
          { name: 'lienDestinataire', label: 'Lien avec le destinataire (ami, parent, proche...)', type: 'text', required: true },
          { name: 'sujetPrincipal', label: 'Thème ou occasion de la lettre', type: 'text', required: true, colSpan: 2 },
          { name: 'messagePrincipal', label: 'Message et sentiments à exprimer', type: 'textarea', required: true, rows: 5, colSpan: 2 },
        ],
      },
    ],
  },

  discours: {
    templateId: 'discours',
    sections: [
      {
        id: 'dis-contexte',
        title: 'Cadre de l’intervention',
        kind: 'fields',
        fields: [
          { name: 'nomOrateur', label: 'Nom de l’orateur', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'occasion', label: 'Occasion ou événement', type: 'text', required: true, placeholder: 'Ex: Cérémonie de remise de diplômes, Mariage, Lancement...' },
          { name: 'publicPresent', label: 'Public visé', type: 'text', required: true },
          { name: 'tonSouhaite', label: 'Ton souhaité', type: 'select', required: true, options: ['Chaleureux et convivial', 'Solennel et officiel', 'Inspirant et motivant', 'Émouvant et sobre'] },
          { name: 'dureeEstimee', label: 'Durée souhaitée', type: 'text', required: true, colSpan: 2, placeholder: 'Ex: 3 à 5 minutes' },
        ],
      },
      {
        id: 'dis-fond',
        title: 'Messages & Anecdotes',
        kind: 'fields',
        fields: [
          { name: 'messagesCles', label: 'Idées principales et personnes à remercier', type: 'textarea', required: true, rows: 4, colSpan: 2 },
          { name: 'anecdotes', label: 'Souvenirs, citations ou hommage à inclure (facultatif)', type: 'textarea', rows: 3, colSpan: 2 },
        ],
      },
    ],
  },

  biographie: {
    templateId: 'biographie',
    sections: [
      {
        id: 'bio-identite',
        title: 'Identité & Parcours',
        kind: 'fields',
        fields: [
          { name: 'nomComplet', label: 'Nom et prénom', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'naissance', label: 'Date ou année de naissance (facultatif)', type: 'text', required: false, placeholder: 'Ex: Né en 1998' },
          { name: 'parcoursPersonnel', label: 'Parcours personnel', type: 'textarea', required: true, rows: 3, colSpan: 2, placeholder: 'Origines, valeurs fondatrices, étapes personnelles importantes...' },
          { name: 'parcoursProfessionnel', label: 'Parcours professionnel', type: 'textarea', required: true, rows: 3, colSpan: 2, placeholder: 'Études, métiers exercés, projets entrepreneuriaux ou engagements...' },
        ],
      },
      {
        id: 'bio-profil',
        title: 'Réalisations, Qualités & Style',
        kind: 'fields',
        fields: [
          { name: 'realisations', label: 'Réalisations marquantes', type: 'textarea', required: true, rows: 3, colSpan: 2 },
          { name: 'qualites', label: 'Qualités principales', type: 'textarea', required: true, rows: 2 },
          { name: 'objectifs', label: 'Objectifs et vision', type: 'textarea', required: true, rows: 2 },
          { name: 'stylePresentation', label: 'Style de présentation souhaité', type: 'select', required: true, colSpan: 2, options: ['Professionnel et sobre (3e personne)', 'Inspirant et narratif (1re personne)', 'Court format réseau / conférencier', 'Récit biographique détaillé'] },
        ],
      },
    ],
  },

  'presentation-personnelle': {
    templateId: 'presentation-personnelle',
    sections: [
      {
        id: 'ppr-contenu',
        title: 'Votre profil en bref',
        kind: 'fields',
        fields: [
          { name: 'nomComplet', label: 'Nom et prénom', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'titreActivite', label: 'Titre ou activité principale', type: 'text', required: true },
          { name: 'contexteUsage', label: 'Où sera utilisée cette présentation ?', type: 'text', required: true, colSpan: 2, placeholder: 'Ex: Page À propos, entretien, réseaux professionnels, présentation d’atelier' },
          { name: 'parcoursRapide', label: 'Parcours et expertise clé', type: 'textarea', required: true, rows: 3, colSpan: 2 },
          { name: 'valeursForces', label: 'Valeurs et points forts', type: 'textarea', required: true, rows: 2 },
          { name: 'propositionValeur', label: 'Ce que vous proposez ou recherchez', type: 'textarea', required: true, rows: 2 },
        ],
      },
    ],
  },

  'lettre-felicitations': {
    templateId: 'lettre-felicitations',
    sections: [
      {
        id: 'lf-contenu',
        title: 'Félicitations & Vœux',
        kind: 'fields',
        fields: [
          { name: 'nomExpediteur', label: "Nom de l'expéditeur", type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'nomDestinataire', label: 'Nom du destinataire', type: 'text', required: true },
          { name: 'evenementCelebre', label: 'Événement ou réussite célébrée', type: 'text', required: true, placeholder: 'Ex: Obtention du diplôme, promotion, création d’entreprise...' },
          { name: 'relation', label: 'Relation avec la personne', type: 'text', required: true },
          { name: 'qualitesSouligner', label: 'Qualités et efforts à saluer', type: 'textarea', required: true, rows: 3, colSpan: 2 },
          { name: 'voeuxSuite', label: 'Vœux pour la suite', type: 'textarea', required: true, rows: 2, colSpan: 2 },
        ],
      },
    ],
  },

  'lettre-condoleances': {
    templateId: 'lettre-condoleances',
    sections: [
      {
        id: 'lcond-contenu',
        title: 'Message de soutien',
        kind: 'fields',
        fields: [
          { name: 'nomExpediteur', label: "Nom de l'expéditeur", type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'nomDestinataire', label: 'Nom du destinataire / famille', type: 'text', required: true },
          { name: 'personneDisparue', label: 'Nom ou lien de la personne disparue', type: 'text', required: true },
          { name: 'relation', label: 'Votre lien avec la famille ou la personne', type: 'text', required: true },
          { name: 'hommage', label: 'Qualité ou souvenir respectueux (facultatif)', type: 'textarea', rows: 2, colSpan: 2 },
          { name: 'messageSoutien', label: 'Message de sympathie et de réconfort', type: 'textarea', required: true, rows: 4, colSpan: 2 },
        ],
      },
    ],
  },

  // ==========================================================
  // F. E-BOOK ET FORMATIONS
  // ==========================================================
  'e-book-complet': {
    templateId: 'e-book-complet',
    introNote:
      'Définis la promesse de ton E-book et organise librement la liste de ses chapitres.',
    sections: [
      {
        id: 'eb-identite',
        title: "Concept de l'E-book",
        kind: 'fields',
        fields: [
          { name: 'titreEbook', label: "Titre de l'E-book", type: 'text', required: true, placeholder: 'Ex: Réussir son projet numérique en Afrique' },
          { name: 'auteur', label: 'Nom de l’auteur ou marque', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'sousTitrePromesse', label: 'Sous-titre et promesse principale au lecteur', type: 'text', required: true, colSpan: 2 },
          { name: 'publicCible', label: 'Public cible', type: 'textarea', required: true, rows: 2, placeholder: 'À qui s’adresse précisément cet E-book ?' },
          { name: 'tonRedactionnel', label: 'Style et ton rédactionnel', type: 'select', required: true, options: ['Pédagogique et pratique', 'Inspirant et motivant', 'Expert et analytique', 'Direct et orienté action'] },
          { name: 'problemeBenefices', label: 'Problème traité et transformations apportées', type: 'textarea', required: true, rows: 3, colSpan: 2 },
        ],
      },
      {
        id: 'eb-chapitres',
        title: 'Plan détaillé des chapitres',
        description: 'Ajoute les chapitres de ton livre numérique et les idées clés de chacun.',
        kind: 'repeatable',
        arrayKey: 'chapitres',
        itemLabel: 'Chapitre',
        addButtonLabel: 'Ajouter un chapitre',
        requiredAtLeastOne: true,
        columns: [
          { name: 'titreChapitre', label: 'Titre du chapitre', type: 'text', required: true, placeholder: 'Ex: Chapitre 1 — Poser les bases de son projet' },
          { name: 'ideesCles', label: 'Notions clés, exemples ou exercices', type: 'textarea', required: true, colSpan: 2 },
        ],
      },
      {
        id: 'eb-cloture',
        title: 'Conclusion & Ressources finales',
        kind: 'fields',
        fields: [
          { name: 'appelAction', label: 'Conclusion et appel à l’action final (facultatif)', type: 'textarea', rows: 2, colSpan: 2, placeholder: 'Ex: Rejoindre un accompagnement, appliquer la check-list finale...' },
        ],
      },
    ],
  },

  'programme-formation': {
    templateId: 'programme-formation',
    introNote:
      'Construis un programme de formation professionnel module par module.',
    sections: [
      {
        id: 'pf-general',
        title: 'Présentation de la formation',
        kind: 'fields',
        fields: [
          { name: 'titreFormation', label: 'Titre de la formation', type: 'text', required: true },
          { name: 'formateur', label: 'Formateur ou organisme', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'niveauRequis', label: 'Niveau requis / Prérequis', type: 'select', required: true, options: ['Débutant (aucun prérequis)', 'Intermédiaire', 'Avancé', 'Tous niveaux'] },
          { name: 'dureeFormat', label: 'Durée totale et format', type: 'text', required: true, placeholder: 'Ex: 4 semaines · En ligne + exercices pratiques' },
          { name: 'publicCible', label: 'Public visé', type: 'textarea', required: true, rows: 2 },
          { name: 'objectifsPedagogiques', label: 'Objectifs pédagogiques (ce que l’apprenant saura faire)', type: 'textarea', required: true, rows: 2 },
        ],
      },
      {
        id: 'pf-modules',
        title: 'Modules de la formation',
        kind: 'repeatable',
        arrayKey: 'modulesFormation',
        itemLabel: 'Module',
        addButtonLabel: 'Ajouter un module',
        requiredAtLeastOne: true,
        columns: [
          { name: 'titreModule', label: 'Titre du module', type: 'text', required: true, placeholder: 'Ex: Module 1 — Fondamentaux' },
          { name: 'duree', label: 'Durée estimée', type: 'text', required: true, placeholder: 'Ex: 3 heures' },
          { name: 'contenuObjectifs', label: 'Contenu et objectifs du module', type: 'textarea', required: true, colSpan: 2 },
        ],
      },
      {
        id: 'pf-evaluation',
        title: 'Suivi & Évaluation',
        kind: 'fields',
        fields: [
          { name: 'modalitesEvaluation', label: 'Modalités d’évaluation et certification (facultatif)', type: 'textarea', rows: 2, colSpan: 2 },
        ],
      },
    ],
  },

  'support-cours': {
    templateId: 'support-cours',
    sections: [
      {
        id: 'sc-cadre',
        title: 'Cadre du support pédagogique',
        kind: 'fields',
        fields: [
          { name: 'titreCours', label: 'Titre du cours ou atelier', type: 'text', required: true },
          { name: 'formateur', label: 'Auteur / Formateur', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'thematique', label: 'Thématique / Matière', type: 'text', required: true },
          { name: 'objectifsSeance', label: 'Objectifs d’apprentissage', type: 'textarea', required: true, rows: 2 },
        ],
      },
      {
        id: 'sc-lecons',
        title: 'Leçons et exercices pratiques',
        kind: 'repeatable',
        arrayKey: 'lecons',
        itemLabel: 'Leçon',
        addButtonLabel: 'Ajouter une leçon',
        requiredAtLeastOne: true,
        columns: [
          { name: 'titreLecon', label: 'Titre de la leçon', type: 'text', required: true },
          { name: 'notionsCles', label: 'Explications et notions clés', type: 'textarea', required: true, colSpan: 2 },
          { name: 'exercice', label: 'Application ou exercice pratique', type: 'textarea', colSpan: 2 },
        ],
      },
      {
        id: 'sc-synthese',
        title: 'À retenir',
        kind: 'fields',
        fields: [
          { name: 'syntheseRetenir', label: 'Synthèse finale pour les apprenants', type: 'textarea', required: true, rows: 3, colSpan: 2 },
        ],
      },
    ],
  },

  'guide-pratique-pdf': {
    templateId: 'guide-pratique-pdf',
    sections: [
      {
        id: 'gp-base',
        title: 'Objet du guide pratique',
        kind: 'fields',
        fields: [
          { name: 'titreGuide', label: 'Titre du guide pratique', type: 'text', required: true },
          { name: 'auteur', label: 'Auteur', type: 'text', required: true, prefillProfileKey: 'full_name' },
          { name: 'besoinResolu', label: 'Problème ou besoin concret résolu', type: 'textarea', required: true, rows: 2, colSpan: 2 },
          { name: 'lecteurVise', label: 'Lecteur visé & prérequis éventuels', type: 'textarea', required: true, rows: 2, colSpan: 2 },
        ],
      },
      {
        id: 'gp-etapes',
        title: 'Étapes pratiques du guide',
        kind: 'repeatable',
        arrayKey: 'etapesGuide',
        itemLabel: 'Étape',
        addButtonLabel: 'Ajouter une étape pratique',
        requiredAtLeastOne: true,
        columns: [
          { name: 'titreEtape', label: 'Titre de l’étape', type: 'text', required: true },
          { name: 'actionsConcretes', label: 'Actions à réaliser et conseils', type: 'textarea', required: true, colSpan: 2 },
        ],
      },
    ],
  },
};

function buildFallbackSchema(template: DocTemplate): DocumentFormSchema {
  switch (template.categoryId) {
    case 'entrepreneuriat-business':
      return {
        templateId: template.id,
        sections: [
          {
            id: 'custom-biz',
            title: `Informations pour : ${template.name}`,
            kind: 'fields',
            fields: [
              { name: 'nomEntreprise', label: 'Nom du projet ou entreprise', type: 'text', required: true },
              { name: 'responsable', label: 'Porteur / Responsable', type: 'text', required: true, prefillProfileKey: 'full_name' },
              { name: 'objectifDocument', label: 'Objectif principal du document', type: 'textarea', required: true, rows: 3, colSpan: 2 },
              { name: 'detailsCles', label: 'Éléments chiffrés, offre et contenu clé', type: 'textarea', required: true, rows: 4, colSpan: 2 },
            ],
          },
        ],
      };
    case 'ebook-formations':
      return {
        templateId: template.id,
        sections: [
          {
            id: 'custom-ebook',
            title: `Structure pour : ${template.name}`,
            kind: 'fields',
            fields: [
              { name: 'titreOuvrage', label: 'Titre du contenu', type: 'text', required: true },
              { name: 'auteur', label: 'Auteur / Formateur', type: 'text', required: true, prefillProfileKey: 'full_name' },
              { name: 'publicCible', label: 'Public cible et objectifs', type: 'textarea', required: true, rows: 3, colSpan: 2 },
            ],
          },
          {
            id: 'custom-ebook-chapitres',
            title: 'Chapitres ou modules',
            kind: 'repeatable',
            arrayKey: 'sectionsContenu',
            itemLabel: 'Section',
            addButtonLabel: 'Ajouter une section',
            requiredAtLeastOne: true,
            columns: [
              { name: 'titre', label: 'Titre', type: 'text', required: true },
              { name: 'contenu', label: 'Points clés', type: 'textarea', required: true, colSpan: 2 },
            ],
          },
        ],
      };
    case 'documents-administratifs':
      return {
        templateId: template.id,
        sections: [
          {
            id: 'custom-admin',
            title: 'Expéditeur, Destinataire & Objet',
            kind: 'fields',
            fields: [
              { name: 'nomExpediteur', label: "Nom et prénom de l'expéditeur", type: 'text', required: true, prefillProfileKey: 'full_name' },
              { name: 'telephone', label: 'Téléphone', type: 'tel', required: true, prefillProfileKey: 'phone' },
              { name: 'destinataire', label: 'Destinataire et fonction', type: 'text', required: true },
              { name: 'villeDate', label: 'Ville et date', type: 'text', required: true },
              { name: 'objet', label: 'Objet du courrier', type: 'text', required: true, colSpan: 2 },
              { name: 'contenu', label: 'Motif et informations principales', type: 'textarea', required: true, rows: 4, colSpan: 2 },
            ],
          },
        ],
      };
    default:
      return {
        templateId: template.id,
        sections: [
          {
            id: 'custom-doc',
            title: `Informations nécessaires : ${template.name}`,
            kind: 'fields',
            fields: [
              { name: 'auteur', label: 'Nom et prénom', type: 'text', required: true, prefillProfileKey: 'full_name' },
              { name: 'coordonnees', label: 'Coordonnées', type: 'text', required: true, prefillProfileKey: 'phone' },
              { name: 'sujet', label: 'Sujet ou titre souhaité', type: 'text', required: true, colSpan: 2 },
              { name: 'contenuPrincipal', label: 'Informations clés à intégrer', type: 'textarea', required: true, rows: 5, colSpan: 2 },
            ],
          },
        ],
      };
  }
}

export function getDefaultFieldsForTemplate(template: DocTemplate): CustomDocFieldDef[] {
  const baseSchema = SCHEMAS[template.id] || buildFallbackSchema(template);
  const extracted: CustomDocFieldDef[] = [];
  baseSchema.sections.forEach((sec) => {
    if (sec.kind === 'fields' && Array.isArray(sec.fields)) {
      sec.fields.forEach((f) => {
        extracted.push({
          name: f.name,
          label: f.label,
          type: f.type,
          required: Boolean(f.required),
          placeholder: f.placeholder,
          options: f.options,
          colSpan: f.colSpan,
        });
      });
    }
  });
  return extracted;
}

export function getFormSchemaForTemplate(template: DocTemplate): DocumentFormSchema {
  const baseSchema = SCHEMAS[template.id] || buildFallbackSchema(template);

  if (Array.isArray(template.customFields) && template.customFields.length > 0) {
    const repeatableSections = baseSchema.sections.filter((s) => s.kind === 'repeatable');
    const mappedFields: FormFieldDef[] = template.customFields.map((cf) => ({
      name: cf.name,
      label: cf.label,
      type: cf.type,
      required: Boolean(cf.required),
      placeholder: cf.placeholder,
      options: cf.options,
      rows: cf.type === 'textarea' ? 3 : undefined,
      colSpan: cf.colSpan || (cf.type === 'textarea' ? 2 : 1),
    }));

    return {
      templateId: template.id,
      introNote: baseSchema.introNote,
      sections: [
        {
          id: `${template.id}-configured-fields`,
          title: `Champs configurés — ${template.name}`,
          kind: 'fields',
          fields: mappedFields,
        },
        ...repeatableSections,
      ],
    };
  }

  return baseSchema;
}
