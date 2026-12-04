import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import {
  AdminAffiliateReportType,
  AdminAffiliateReportsPayload,
  AffiliateWithdrawalReceiptPayload,
  DocsPaymentRequest,
} from '../src/types/sandrino.js';

function resolveFonts(): { regular: string; bold: string; isBuiltin?: boolean } {
  const candidates = [
    {
      regular: '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
      bold: '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
    },
    {
      regular: '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
      bold: '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    },
  ];
  for (const c of candidates) {
    if (fs.existsSync(c.regular) && fs.existsSync(c.bold)) {
      return c;
    }
  }
  return { regular: 'Helvetica', bold: 'Helvetica-Bold', isBuiltin: true };
}

export async function generateValidatedPaymentReceiptPdfBuffer(
  payment: DocsPaymentRequest
): Promise<Buffer> {
  if (payment.status !== 'validated') {
    throw new Error(
      'Aucun reçu ne peut être généré avant la validation effective du paiement par l’administration.'
    );
  }

  const receiptNumber =
    payment.receiptNumber ||
    `REC-DOCS-${payment.id.replace(/^PAY-DOCS-/, '')}`;

  return await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `Reçu Officiel ${receiptNumber} - SANDRINO DOCS`,
        Author: 'SANDRINO — SANDRINO DOCS',
        Subject: `Reçu de paiement confirmé ${payment.transactionRef}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    const fonts = resolveFonts();
    let fontRegular = fonts.regular;
    let fontBold = fonts.bold;
    if (!fonts.isBuiltin) {
      doc.registerFont('ReceiptRegular', fonts.regular);
      doc.registerFont('ReceiptBold', fonts.bold);
      fontRegular = 'ReceiptRegular';
      fontBold = 'ReceiptBold';
    }

    const navy = '#0B1730';
    const green = '#16A36A';
    const slate = '#475569';
    const lightBg = '#F4F6F8';
    const borderCol = '#CBD5E1';
    const emeraldBg = '#ECFDF5';
    const emeraldText = '#065F46';

    // Top Header Band
    doc.rect(0, 0, doc.page.width, 118).fill(navy);

    // Vector SANDRINO DOCS Logo Mark
    doc.roundedRect(48, 30, 52, 52, 10).fill(green);
    doc.roundedRect(55, 37, 16, 22, 3).fill('#FFFFFF');
    doc.rect(75, 37, 18, 4).fill('#FFFFFF');
    doc.rect(75, 45, 18, 4).fill('#FFFFFF');
    doc.rect(75, 53, 12, 4).fill('#FFFFFF');
    doc
      .font(fontBold)
      .fontSize(9)
      .fillColor('#FFFFFF')
      .text('DOCS', 52, 66, { width: 44, align: 'center' });

    // Brand Title & Platform Name
    doc
      .font(fontBold)
      .fontSize(20)
      .fillColor('#FFFFFF')
      .text('SANDRINO DOCS', 114, 34);
    doc
      .font(fontRegular)
      .fontSize(10)
      .fillColor('#CBD5E1')
      .text('Plateforme SANDRINO — Module Officiel de Documents Numériques', 114, 60);

    // Receipt Tag on Right
    doc
      .font(fontBold)
      .fontSize(11)
      .fillColor(green)
      .text('REÇU DE PAIEMENT CONFIRMÉ', 340, 36, { width: 207, align: 'right' });
    doc
      .font(fontBold)
      .fontSize(12)
      .fillColor('#FFFFFF')
      .text(receiptNumber, 340, 54, { width: 207, align: 'right' });

    let y = 144;

    // Status Banner (Strictly Confirmed / Validated)
    doc.roundedRect(48, y, 499, 44, 8).fillAndStroke(emeraldBg, '#A7F3D0');
    doc
      .font(fontBold)
      .fontSize(11)
      .fillColor(emeraldText)
      .text('STATUT DU PAIEMENT : CONFIRMÉ ET VALIDÉ', 66, y + 10);
    doc
      .font(fontRegular)
      .fontSize(9)
      .fillColor(emeraldText)
      .text(
        `Validé par l'administration (${
          payment.validatedBy &&
          payment.validatedBy.trim().toLowerCase() !== 'petitsandrino1@gmail.com'
            ? payment.validatedBy
            : 'Administration SANDRINO'
        }) le ${
          payment.validatedAt
            ? new Date(payment.validatedAt).toLocaleString('fr-FR')
            : new Date().toLocaleString('fr-FR')
        }`,
        66,
        y + 25
      );

    y += 66;

    // Member & Transaction Two-Column Info Box
    doc.roundedRect(48, y, 499, 124, 10).fillAndStroke(lightBg, borderCol);

    doc
      .font(fontBold)
      .fontSize(9)
      .fillColor(slate)
      .text('MEMBRE BÉNÉFICIAIRE', 66, y + 16);
    doc
      .font(fontBold)
      .fontSize(13)
      .fillColor(navy)
      .text(payment.userName || payment.payerName || 'Membre SANDRINO', 66, y + 32, {
        width: 220,
      });
    doc
      .font(fontRegular)
      .fontSize(9.5)
      .fillColor(slate)
      .text(`Payeur déclaré : ${payment.payerName}`, 66, y + 54, { width: 220 })
      .text(`Téléphone Mobile Money : ${payment.senderPhone}`, 66, y + 70, { width: 220 })
      .text(`E-mail : ${payment.userEmail || '—'}`, 66, y + 86, { width: 220 })
      .text(`ID Membre : ${payment.userId}`, 66, y + 102, { width: 220 });

    doc
      .font(fontBold)
      .fontSize(9)
      .fillColor(slate)
      .text('RÉFÉRENCES DE TRANSACTION', 310, y + 16);
    doc
      .font(fontRegular)
      .fontSize(9.5)
      .fillColor(navy)
      .text(`N° de reçu : ${receiptNumber}`, 310, y + 34, { width: 220 })
      .text(`Réf. Mobile Money : ${payment.transactionRef}`, 310, y + 52, { width: 220 })
      .text(`N° demande : ${payment.id}`, 310, y + 70, { width: 220 })
      .text(`N° commande : ${payment.orderNumber}`, 310, y + 88, { width: 220 })
      .text(
        `Date du paiement : ${
          payment.paymentDate
            ? new Date(payment.paymentDate).toLocaleDateString('fr-FR')
            : new Date(payment.submittedAt).toLocaleDateString('fr-FR')
        }`,
        310,
        y + 104,
        { width: 220 }
      );

    y += 148;

    // Details Table Header
    doc.roundedRect(48, y, 499, 32, 6).fill(navy);
    doc
      .font(fontBold)
      .fontSize(9.5)
      .fillColor('#FFFFFF')
      .text('FORFAIT ACHETÉ', 64, y + 10, { width: 210 })
      .text('MOYEN DE PAIEMENT', 280, y + 10, { width: 120 })
      .text('MONTANT PAYÉ', 415, y + 10, { width: 116, align: 'right' });

    y += 38;

    // Table Row
    doc.roundedRect(48, y, 499, 64, 6).fillAndStroke('#FFFFFF', borderCol);
    doc
      .font(fontBold)
      .fontSize(11)
      .fillColor(navy)
      .text(payment.planName, 64, y + 14, { width: 210 });
    doc
      .font(fontRegular)
      .fontSize(9)
      .fillColor(slate)
      .text(
        `+${payment.creditsToGrant} crédit(s) de création · ${
          payment.validityDays ? `Validité ${payment.validityDays} jours` : 'Usage unique'
        }`,
        64,
        y + 34,
        { width: 210 }
      );

    doc
      .font(fontBold)
      .fontSize(10.5)
      .fillColor(navy)
      .text(payment.paymentMethod, 280, y + 16, { width: 125 });
    doc
      .font(fontRegular)
      .fontSize(8.5)
      .fillColor(slate)
      .text(`Soumis le ${new Date(payment.submittedAt).toLocaleDateString('fr-FR')}`, 280, y + 34, {
        width: 125,
      });

    doc
      .font(fontBold)
      .fontSize(14)
      .fillColor(green)
      .text(`${payment.amountPaid.toLocaleString('fr-FR')} FCFA`, 405, y + 20, {
        width: 126,
        align: 'right',
      });

    y += 88;

    // Total Highlight Strip
    doc.roundedRect(280, y, 267, 46, 8).fill(navy);
    doc
      .font(fontBold)
      .fontSize(10)
      .fillColor('#CBD5E1')
      .text('TOTAL RÉGLÉ CONFIRMÉ', 298, y + 16);
    doc
      .font(fontBold)
      .fontSize(15)
      .fillColor(green)
      .text(`${payment.amountPaid.toLocaleString('fr-FR')} FCFA`, 415, y + 14, {
        width: 116,
        align: 'right',
      });

    y += 82;

    // Official Authenticity Footer Note
    doc
      .moveTo(48, y)
      .lineTo(547, y)
      .strokeColor(borderCol)
      .lineWidth(1)
      .stroke();

    y += 16;
    doc
      .font(fontBold)
      .fontSize(9.5)
      .fillColor(navy)
      .text('Document officiel généré par la plateforme SANDRINO (SANDRINO DOCS)', 48, y);
    y += 16;
    doc
      .font(fontRegular)
      .fontSize(8.5)
      .fillColor(slate)
      .text(
        `Ce reçu atteste de la réception et de la validation effective du paiement référencé ${payment.transactionRef} (${receiptNumber}). Il est émis exclusivement après confirmation manuelle par l'administration officielle SANDRINO.`,
        48,
        y,
        { width: 499, lineGap: 3 }
      );

    doc.end();
  });
}

export async function generateAffiliateWithdrawalReceiptPdfBuffer(
  receipt: AffiliateWithdrawalReceiptPayload
): Promise<Buffer> {
  return await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `Reçu Retrait Affilié ${receipt.receiptNumber} - SANDRINO AFFILIATION`,
        Author: 'SANDRINO AFFILIATION',
        Subject: `Paiement de commissions affilié ${receipt.requestNumber}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    const fonts = resolveFonts();
    let fontRegular = fonts.regular;
    let fontBold = fonts.bold;
    if (!fonts.isBuiltin) {
      doc.registerFont('AffRecRegular', fonts.regular);
      doc.registerFont('AffRecBold', fonts.bold);
      fontRegular = 'AffRecRegular';
      fontBold = 'AffRecBold';
    }

    const navy = '#0B1730';
    const green = '#16A36A';
    const slate = '#475569';
    const lightBg = '#F4F6F8';
    const borderCol = '#CBD5E1';
    const emeraldBg = '#ECFDF5';
    const emeraldText = '#065F46';

    doc.rect(0, 0, doc.page.width, 118).fill(navy);

    doc.roundedRect(48, 30, 52, 52, 10).fill(green);
    doc
      .font(fontBold)
      .fontSize(16)
      .fillColor('#FFFFFF')
      .text('S', 48, 42, { width: 52, align: 'center' });
    doc
      .font(fontBold)
      .fontSize(7.5)
      .fillColor('#FFFFFF')
      .text('AFFIL.', 48, 65, { width: 52, align: 'center' });

    doc
      .font(fontBold)
      .fontSize(19)
      .fillColor('#FFFFFF')
      .text('SANDRINO AFFILIATION', 114, 34);
    doc
      .font(fontRegular)
      .fontSize(10)
      .fillColor('#CBD5E1')
      .text('Justificatif Officiel de Paiement des Commissions Affilié', 114, 60);

    doc
      .font(fontBold)
      .fontSize(10.5)
      .fillColor(green)
      .text('PAIEMENT EFFECTUÉ', 340, 36, { width: 207, align: 'right' });
    doc
      .font(fontBold)
      .fontSize(11.5)
      .fillColor('#FFFFFF')
      .text(receipt.receiptNumber, 340, 54, { width: 207, align: 'right' });

    let y = 144;

    doc.roundedRect(48, y, 499, 46, 8).fillAndStroke(emeraldBg, '#A7F3D0');
    doc
      .font(fontBold)
      .fontSize(11)
      .fillColor(emeraldText)
      .text('STATUT : PAIEMENT MOBILE MONEY CONFIRMÉ', 66, y + 10);
    doc
      .font(fontRegular)
      .fontSize(9)
      .fillColor(emeraldText)
      .text(
        `Versé le ${new Date(receipt.paidAt).toLocaleString('fr-FR')} · Validé par ${receipt.paidConfirmedBy}`,
        66,
        y + 26
      );

    y += 66;

    doc.roundedRect(48, y, 499, 128, 10).fillAndStroke(lightBg, borderCol);

    doc
      .font(fontBold)
      .fontSize(9)
      .fillColor(slate)
      .text('AFFILIÉ BÉNÉFICIAIRE', 66, y + 16);
    doc
      .font(fontBold)
      .fontSize(13)
      .fillColor(navy)
      .text(receipt.affiliateName, 66, y + 32, { width: 225 });
    doc
      .font(fontRegular)
      .fontSize(9.5)
      .fillColor(slate)
      .text(`Titulaire compte : ${receipt.accountHolderName}`, 66, y + 54, { width: 225 })
      .text(`Mode : ${receipt.payoutMethodUsed}`, 66, y + 70, { width: 225 })
      .text(`Numéro bénéficiaire : ${receipt.beneficiaryNumberUsed}`, 66, y + 86, { width: 225 })
      .text(`Code affilié : ${receipt.referralCode || receipt.affiliateCodeId}`, 66, y + 102, {
        width: 225,
      });

    doc
      .font(fontBold)
      .fontSize(9)
      .fillColor(slate)
      .text('RÉFÉRENCES DU RETRAIT', 310, y + 16);
    doc
      .font(fontRegular)
      .fontSize(9.5)
      .fillColor(navy)
      .text(`N° de reçu : ${receipt.receiptNumber}`, 310, y + 34, { width: 220 })
      .text(`N° de demande : ${receipt.requestNumber}`, 310, y + 52, { width: 220 })
      .text(`Réf. transaction : ${receipt.transactionRef || 'Non renseignée'}`, 310, y + 70, {
        width: 220,
      })
      .text(
        `Demandé le : ${new Date(receipt.requestedAt).toLocaleString('fr-FR')}`,
        310,
        y + 88,
        { width: 220 }
      )
      .text(
        `Confirmé le : ${new Date(receipt.paidConfirmedAt).toLocaleString('fr-FR')}`,
        310,
        y + 104,
        { width: 220 }
      );

    y += 150;

    doc.roundedRect(48, y, 499, 32, 6).fill(navy);
    doc
      .font(fontBold)
      .fontSize(9.5)
      .fillColor('#FFFFFF')
      .text('NATURE DU VERSEMENT', 64, y + 10, { width: 220 })
      .text('MONTANT DEMANDÉ', 290, y + 10, { width: 110, align: 'right' })
      .text('MONTANT PAYÉ', 415, y + 10, { width: 116, align: 'right' });

    y += 38;

    doc.roundedRect(48, y, 499, 64, 6).fillAndStroke('#FFFFFF', borderCol);
    doc
      .font(fontBold)
      .fontSize(10.5)
      .fillColor(navy)
      .text('Retrait de commissions validées', 64, y + 14, { width: 220 });
    doc
      .font(fontRegular)
      .fontSize(9)
      .fillColor(slate)
      .text(`${receipt.payoutMethodUsed} · ${receipt.beneficiaryNumberUsed}`, 64, y + 34, {
        width: 220,
      });

    doc
      .font(fontBold)
      .fontSize(11)
      .fillColor(navy)
      .text(`${receipt.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA`, 290, y + 22, {
        width: 110,
        align: 'right',
      });

    doc
      .font(fontBold)
      .fontSize(14)
      .fillColor(green)
      .text(`${receipt.amountPaidFcfa.toLocaleString('fr-FR')} FCFA`, 405, y + 20, {
        width: 126,
        align: 'right',
      });

    y += 88;

    if (receipt.adminComment) {
      doc.roundedRect(48, y, 499, 44, 6).fillAndStroke(lightBg, borderCol);
      doc
        .font(fontBold)
        .fontSize(8.5)
        .fillColor(slate)
        .text('NOTE ADMINISTRATIVE :', 64, y + 10);
      doc
        .font(fontRegular)
        .fontSize(9)
        .fillColor(navy)
        .text(receipt.adminComment, 64, y + 23, { width: 468 });
      y += 58;
    }

    doc.roundedRect(280, y, 267, 46, 8).fill(navy);
    doc
      .font(fontBold)
      .fontSize(10)
      .fillColor('#CBD5E1')
      .text('TOTAL VERSÉ À L’AFFILIÉ', 298, y + 16);
    doc
      .font(fontBold)
      .fontSize(15)
      .fillColor(green)
      .text(`${receipt.amountPaidFcfa.toLocaleString('fr-FR')} FCFA`, 415, y + 14, {
        width: 116,
        align: 'right',
      });

    y += 76;

    doc
      .moveTo(48, y)
      .lineTo(547, y)
      .strokeColor(borderCol)
      .lineWidth(1)
      .stroke();

    y += 16;
    doc
      .font(fontBold)
      .fontSize(9.5)
      .fillColor(navy)
      .text('Reçu officiel émis par SANDRINO AFFILIATION', 48, y);
    y += 15;
    doc
      .font(fontRegular)
      .fontSize(8.5)
      .fillColor(slate)
      .text(
        `Ce justificatif confirme le versement manuel effectué par l'administrateur SANDRINO (${receipt.paidConfirmedBy}) pour la demande ${receipt.requestNumber}. Aucun code PIN ou secret Mobile Money n'est collecté par la plateforme.`,
        48,
        y,
        { width: 499, lineGap: 3 }
      );

    doc.end();
  });
}

export async function generateAffiliateProgramReportPdfBuffer(
  report: AdminAffiliateReportsPayload,
  reportType: AdminAffiliateReportType = 'summary'
): Promise<Buffer> {
  return await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 42,
      info: {
        Title: `Rapport SANDRINO AFFILIATION (${reportType})`,
        Author: 'SANDRINO — Administration Affiliation',
        Subject: `Rapport administratif généré le ${report.generatedAt}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    const fonts = resolveFonts();
    let fontRegular = fonts.regular;
    let fontBold = fonts.bold;
    if (!fonts.isBuiltin) {
      doc.registerFont('ReceiptRegular', fonts.regular);
      doc.registerFont('ReceiptBold', fonts.bold);
      fontRegular = 'ReceiptRegular';
      fontBold = 'ReceiptBold';
    }

    const navy = '#0B1730';
    const green = '#16A36A';
    const slate = '#475569';
    const borderCol = '#CBD5E1';
    const lightBg = '#F4F6F8';

    const reportLabels: Record<AdminAffiliateReportType, string> = {
      summary: 'Rapport global consolidé',
      affiliates: 'Rapport des affiliés actifs et dossiers',
      registrations: 'Rapport des inscriptions et activations',
      clicks: 'Rapport du suivi des clics',
      sales: 'Rapport des ventes et du chiffre d’affaires attribué',
      commissions: 'Rapport des commissions affiliées',
      withdrawals: 'Rapport des demandes de retrait',
      payouts: 'Rapport des paiements effectués',
    };

    doc.rect(0, 0, doc.page.width, 96).fill(navy);
    doc
      .font(fontBold)
      .fontSize(17)
      .fillColor('#FFFFFF')
      .text('SANDRINO AFFILIATION — RAPPORT ADMINISTRATIF', 42, 26);
    doc
      .font(fontRegular)
      .fontSize(10)
      .fillColor(green)
      .text(reportLabels[reportType] || reportLabels.summary, 42, 50);
    doc
      .font(fontRegular)
      .fontSize(8.5)
      .fillColor('#CBD5E1')
      .text(
        `Généré le ${new Date(report.generatedAt).toLocaleString('fr-FR')} · Période : ${report.filters.period} · Statut : ${report.filters.status}`,
        42,
        68
      );

    let y = 114;
    const ensureSpace = (needed: number) => {
      if (y + needed > doc.page.height - 56) {
        doc.addPage();
        y = 44;
      }
    };

    // Synthèse chiffrée réelle
    doc.roundedRect(42, y, 511, 78, 8).fillAndStroke(lightBg, borderCol);
    doc
      .font(fontBold)
      .fontSize(9.5)
      .fillColor(navy)
      .text('SYNTHÈSE DES DONNÉES RÉELLES FILTRÉES', 54, y + 10);

    const kpis = [
      `Affiliés : ${report.totals.affiliatesCount} (${report.totals.activeAffiliatesCount} actifs)`,
      `Clics : ${report.totals.totalClicks} (${report.totals.validClicks} valides)`,
      `Ventes payées : ${report.totals.paidOrdersCount} / ${report.totals.attributedOrdersCount}`,
      `CA attribué : ${report.totals.attributedRevenueFcfa.toLocaleString('fr-FR')} FCFA`,
      `Commissions validées : ${report.totals.validatedCommissionsFcfa.toLocaleString('fr-FR')} FCFA`,
      `Paiements effectués : ${report.totals.payoutsPaidFcfa.toLocaleString('fr-FR')} FCFA (${report.totals.payoutsCount})`,
    ];
    kpis.forEach((line, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      doc
        .font(fontRegular)
        .fontSize(8.5)
        .fillColor(slate)
        .text(line, 54 + col * 252, y + 28 + row * 15, { width: 244 });
    });

    y += 94;

    const renderSectionRows = (
      title: string,
      rows: Array<{ left: string; middle: string; right: string }>
    ) => {
      ensureSpace(44);
      doc.font(fontBold).fontSize(10).fillColor(navy).text(title, 42, y);
      y += 16;
      if (rows.length === 0) {
        doc
          .font(fontRegular)
          .fontSize(8.5)
          .fillColor(slate)
          .text('Aucune donnée enregistrée sur cette sélection.', 42, y);
        y += 18;
        return;
      }
      for (const r of rows.slice(0, 45)) {
        ensureSpace(24);
        doc
          .moveTo(42, y)
          .lineTo(553, y)
          .strokeColor('#E2E8F0')
          .lineWidth(0.5)
          .stroke();
        y += 5;
        doc.font(fontBold).fontSize(8).fillColor(navy).text(r.left, 42, y, { width: 195 });
        doc.font(fontRegular).fontSize(8).fillColor(slate).text(r.middle, 242, y, { width: 185 });
        doc
          .font(fontBold)
          .fontSize(8)
          .fillColor(navy)
          .text(r.right, 432, y, { width: 121, align: 'right' });
        y += 15;
      }
      y += 10;
    };

    if (reportType === 'summary' || reportType === 'affiliates' || reportType === 'registrations') {
      renderSectionRows(
        reportType === 'registrations'
          ? `Inscriptions & activations (${report.affiliates.length})`
          : `Affiliés (${report.affiliates.length})`,
        report.affiliates.map((a) => ({
          left: `${a.fullName} (${a.referralCode || a.affiliateCodeId || 'Sans code'})`,
          middle: `${a.status} · ${a.clicksCount} clics · ${a.paidSalesCount} ventes`,
          right: `${a.commissionsFcfa.toLocaleString('fr-FR')} FCFA`,
        }))
      );
    }

    if (reportType === 'clicks') {
      renderSectionRows(
        `Suivi des clics (${report.clicks.length})`,
        report.clicks.map((c) => ({
          left: `${c.referralCode} · ${c.affiliateName}`,
          middle: `${c.targetName} (${c.status})`,
          right: new Date(c.createdAt).toLocaleDateString('fr-FR'),
        }))
      );
    }

    if (reportType === 'summary' || reportType === 'sales') {
      renderSectionRows(
        `Ventes attribuées (${report.sales.length})`,
        report.sales.map((s) => ({
          left: `${s.orderNumber} · ${s.referralCode}`,
          middle: `${s.affiliateName} · ${s.paymentStatus}`,
          right: `${s.totalAmountFcfa.toLocaleString('fr-FR')} FCFA`,
        }))
      );
    }

    if (reportType === 'summary' || reportType === 'commissions') {
      renderSectionRows(
        `Commissions (${report.commissions.length})`,
        report.commissions.map((c) => ({
          left: `${c.orderNumber} · ${c.targetName}`,
          middle: `${c.affiliateName} · ${c.status}`,
          right: `${c.amountFcfa.toLocaleString('fr-FR')} FCFA`,
        }))
      );
    }

    if (reportType === 'summary' || reportType === 'withdrawals' || reportType === 'payouts') {
      const wRows =
        reportType === 'payouts'
          ? report.withdrawals.filter((w) => w.status === 'paid')
          : report.withdrawals;
      renderSectionRows(
        reportType === 'payouts'
          ? `Paiements effectués (${wRows.length})`
          : `Demandes de retrait (${wRows.length})`,
        wRows.map((w) => ({
          left: `${w.requestNumber}${w.receiptNumber ? ` / ${w.receiptNumber}` : ''}`,
          middle: `${w.affiliateName} · ${w.payoutMethod} · ${w.status}`,
          right: `${(w.amountPaidFcfa ?? w.amountRequestedFcfa).toLocaleString('fr-FR')} FCFA`,
        }))
      );
    }

    doc.end();
  });
}

