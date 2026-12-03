import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const BASE = 'http://localhost:3000';
const ADMIN_EMAIL = 'petitsandrino1@gmail.com';
const ADMIN_ID = 'owner-admin-id';

async function waitForServer(timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/docs-ai/status`);
      if (res.ok) return;
    } catch {
      // wait
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('Server did not become ready in time.');
}

async function reqJson(
  urlPath: string,
  options: RequestInit = {}
): Promise<{ status: number; data: any; rawText: string; contentType: string }> {
  const res = await fetch(`${BASE}${urlPath}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const contentType = res.headers.get('content-type') || '';
  const rawText = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    data = null;
  }
  return { status: res.status, data, rawText, contentType };
}

async function reqBuf(urlPath: string): Promise<{ status: number; buf: Buffer; contentType: string }> {
  const res = await fetch(`${BASE}${urlPath}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return { status: res.status, buf, contentType: res.headers.get('content-type') || '' };
}

async function main() {
  await waitForServer();

  // 0. Static/File verification for Prerequisite 2 & zero secret leaks
  const cwd = process.cwd();
  const homeContent = fs.readFileSync(path.join(cwd, 'src/pages/Home.tsx'), 'utf-8');
  assert(!homeContent.includes('Derrière'), 'Home.tsx must NOT contain founder section');
  assert(!homeContent.includes('dde54a32-a773-452f-9c54-792cc3c6a042'), 'Home.tsx must NOT reference old founder photo');
  const aboutContent = fs.readFileSync(path.join(cwd, 'src/pages/About.tsx'), 'utf-8');
  assert(
    aboutContent.includes('founder_professional_portrait_1796142024837.jpg'),
    'About.tsx must import the professional founder portrait'
  );
  assert(!aboutContent.includes('dde54a32-a773-452f-9c54-792cc3c6a042'), 'About.tsx must NOT reference old founder photo');
  assert(
    fs.existsSync(path.join(cwd, 'src/assets/images/founder_professional_portrait_1796142024837.jpg')),
    'Professional founder portrait asset must exist on disk'
  );
  console.log('[PASS] Prerequisite 2: Home founder removed & About professional portrait active');

  // 1. Backup full live state BEFORE any test mutation
  const backupRes = await reqJson(`/api/admin/system/backup?adminEmail=${encodeURIComponent(ADMIN_EMAIL)}`);
  assert.equal(backupRes.status, 200, 'System backup must succeed before verification');
  const backupSnapshot = backupRes.data;
  assert(backupSnapshot && backupSnapshot.files, 'Backup snapshot must have files');

  const testNotes: string[] = [];

  try {
    // 2. Prerequisite 1: AI status, no secret leak, real document & image generation check
    const aiStatusRes = await reqJson('/api/docs-ai/status');
    assert.equal(aiStatusRes.status, 200, '/api/docs-ai/status must return 200');
    assert(!aiStatusRes.rawText.includes('AIza'), 'Status must not leak Gemini key');
    assert(!aiStatusRes.rawText.includes('gsk_'), 'Status must not leak Groq key');
    console.log(
      '[INFO] AI Providers Status:',
      JSON.stringify({ configured: aiStatusRes.data?.configured, providers: aiStatusRes.data?.providers })
    );

    if (aiStatusRes.data?.configured) {
      const testDocUserId = `p10-doc-user-${Date.now()}`;
      const grantRes = await reqJson('/api/admin/credits/grant-bonus', {
        method: 'POST',
        body: JSON.stringify({
          adminEmail: ADMIN_EMAIL,
          userId: testDocUserId,
          userEmail: 'doc-p10@example.com',
          userName: 'Test Doc P10',
          amount: 12,
          reason: 'Verification Part 10',
        }),
      });
      assert.equal(grantRes.status, 200, 'Grant bonus credits for doc test');

      const docGenRes = await reqJson('/api/docs-ai/prompt-document', {
        method: 'POST',
        body: JSON.stringify({
          userId: testDocUserId,
          userEmail: 'doc-p10@example.com',
          userName: 'Test Doc P10',
          docTypeId: 'guide-pratique',
          customTitle: 'Guide Pratique du Commerce Digital au Togo',
          prompt: 'Redige un court guide pratique en 3 parties sur la vente de produits numeriques au Togo.',
          tone: 'formel',
          language: 'Français',
          includeImages: true,
          maxTargetPages: 5,
        }),
      });
      if (docGenRes.status === 200 && docGenRes.data?.document) {
        const genDoc = docGenRes.data.document;
        const imgCount = Array.isArray(genDoc.sectionImages) ? genDoc.sectionImages.length : 0;
        const sources = (genDoc.sectionImages || []).map((i: any) => i.source);
        console.log(
          `[PASS] AI Doc generated (model=${genDoc.modelUsed}, pages=${genDoc.pageCount}, images=${imgCount}, sources=${sources.join(',')})`
        );
        if (imgCount > 0) {
          const firstImg = genDoc.sectionImages[0];
          const ownerImg = await reqBuf(
            `/api/doc-images/${encodeURIComponent(firstImg.id)}?userId=${encodeURIComponent(testDocUserId)}`
          );
          assert.equal(ownerImg.status, 200, 'Owner can fetch generated doc image');
          assert(ownerImg.buf.length > 500, 'Doc image buffer must be non-empty');
          const intruderImg = await reqBuf(
            `/api/doc-images/${encodeURIComponent(firstImg.id)}?userId=other-user`
          );
          assert.equal(intruderImg.status, 403, 'Other user blocked from private doc image (403)');
        }

        // Export PDF with custom colors
        const pdfExp = await reqJson(`/api/generated-docs/${encodeURIComponent(genDoc.id)}/export-pdf`, {
          method: 'POST',
          body: JSON.stringify({
            userId: testDocUserId,
            pageFormat: 'A4',
            presentationSettings: {
              ...(genDoc.presentationSettings || {}),
              accentColor: '#1E3A8A',
              pageBackgroundColor: '#FFFBEB',
              textColor: '#111827',
              includeCoverPage: true,
              includeSectionImages: true,
            },
          }),
        });
        assert.equal(pdfExp.status, 200, 'PDF export with custom colors must succeed');
        const pdfDownload = await reqBuf(
          `/api/pdf-exports/${encodeURIComponent(pdfExp.data.exportRecord.id)}/download?userId=${encodeURIComponent(testDocUserId)}`
        );
        assert.equal(pdfDownload.status, 200);
        assert(pdfDownload.buf.subarray(0, 4).toString() === '%PDF', 'Exported PDF must start with %PDF');
        testNotes.push(`AI doc gen + image ACL + PDF custom colors OK (model=${genDoc.modelUsed}, images=${imgCount})`);
      } else {
        console.log('[WARN] Live AI doc generation returned status', docGenRes.status, docGenRes.data?.error);
        testNotes.push(`Live AI call returned ${docGenRes.status}: ${docGenRes.data?.error || 'unknown'}`);
      }
    } else {
      console.log('[INFO] AI keys not configured in runtime environment');
    }

    // 3. PARTIE 10 Security checks — Ownership & Admin gates
    const u1 = `p10-aff1-${Date.now()}`;
    const u2 = `p10-aff2-${Date.now()}`;
    const buyerId = `p10-buyer-${Date.now()}`;
    const intruder = `p10-intruder-${Date.now()}`;

    // Omitted viewerUserId/callerUserId MUST return 403
    const ownershipChecks = [
      await reqJson(`/api/affiliation/me?userId=${u1}`),
      await reqJson(`/api/affiliation/me?userId=${u1}&viewerUserId=${intruder}`),
      await reqJson('/api/affiliation/apply', {
        method: 'POST',
        body: JSON.stringify({ userId: u1, fullName: 'Test' }),
      }),
      await reqJson(`/api/affiliation/links/me?userId=${u1}`),
      await reqJson('/api/affiliation/links/generate', {
        method: 'POST',
        body: JSON.stringify({ userId: u1, targetType: 'general', targetId: 'home' }),
      }),
      await reqJson('/api/affiliation/attribute-order', {
        method: 'POST',
        body: JSON.stringify({ buyerUserId: buyerId, orderId: 'o1', orderNumber: 'CMD-1', affiliateCode: 'X' }),
      }),
      await reqJson('/api/affiliation/orders/declare-payment', {
        method: 'POST',
        body: JSON.stringify({ buyerUserId: buyerId, orderNumber: 'CMD-1' }),
      }),
      await reqJson(`/api/affiliation/part4/me?userId=${u1}`),
      await reqJson(`/api/affiliation/part7/me?userId=${u1}`),
      await reqJson('/api/affiliation/part7/goals', {
        method: 'POST',
        body: JSON.stringify({ userId: u1, title: 'G', metric: 'clicks', targetValue: 10 }),
      }),
      await reqJson('/api/affiliation/part7/goals/g1?userId=' + u1, { method: 'DELETE' }),
      await reqJson('/api/affiliation/part7/display-name', {
        method: 'PUT',
        body: JSON.stringify({ userId: u1, publicDisplayName: 'Alias' }),
      }),
      await reqJson(`/api/affiliation/withdrawals/me?userId=${u1}`),
      await reqJson('/api/affiliation/withdrawals', {
        method: 'POST',
        body: JSON.stringify({ userId: u1, amountFcfa: 2000 }),
      }),
    ];
    for (const r of ownershipChecks) {
      assert.equal(r.status, 403, `Expected 403 for unverified ownership check, got ${r.status} (${r.rawText})`);
    }
    console.log('[PASS] S1: Strict ownership enforcement (14/14 unverified/spoofed calls returned 403)');

    // Admin & anti-forgery endpoints blocked for non-admin
    const adminBlockedChecks = [
      await reqJson('/api/affiliation/status', { method: 'POST', body: '{}' }),
      await reqJson('/api/affiliation/code', { method: 'POST', body: '{}' }),
      await reqJson('/api/affiliation/orders/update-affiliate', { method: 'POST', body: '{}' }),
      await reqJson('/api/affiliation/commissions/validate', { method: 'POST', body: '{}' }),
      await reqJson('/api/affiliation/commissions/modify', { method: 'POST', body: '{}' }),
      await reqJson('/api/affiliation/commissions/update', { method: 'POST', body: '{}' }),
      await reqJson(`/api/admin/affiliation/dossiers?adminEmail=intruder@example.com`),
      await reqJson(`/api/admin/affiliation/links?adminEmail=intruder@example.com`),
      await reqJson(`/api/admin/affiliation/part4/overview?adminEmail=intruder@example.com`),
      await reqJson(`/api/admin/affiliation/part7/overview?adminEmail=intruder@example.com`),
      await reqJson(`/api/admin/affiliation/withdrawals?adminEmail=intruder@example.com`),
      await reqJson(`/api/admin/affiliation/audit-log?adminEmail=intruder@example.com`),
      await reqJson(`/api/admin/affiliation/reports?adminEmail=intruder@example.com`),
    ];
    for (const r of adminBlockedChecks) {
      assert.equal(r.status, 403, `Expected 403 for non-admin endpoint, got ${r.status}`);
    }
    console.log('[PASS] S2: Admin & anti-tampering gates blocked (13/13 returned 403)');

    // 4. Full End-to-End Parts 1–9 Lifecycle
    // Forbidden fields on apply
    const badApply = await reqJson('/api/affiliation/apply', {
      method: 'POST',
      body: JSON.stringify({
        userId: u1,
        callerUserId: u1,
        fullName: 'Affilié Test Un',
        email: 'aff1.p10@example.com',
        phone: '+22890112233',
        country: 'Togo',
        city: 'Lomé',
        payoutMethod: 'T-Money',
        mobileMoneyNumber: '+22890112233',
        status: 'active',
        acceptTerms: true,
      }),
    });
    assert.equal(badApply.status, 403, 'Forged status:active on apply must return 403');

    const badPinApply = await reqJson('/api/affiliation/apply', {
      method: 'POST',
      body: JSON.stringify({
        userId: u1,
        callerUserId: u1,
        fullName: 'Affilié Test Un',
        email: 'aff1.p10@example.com',
        phone: '+22890112233',
        country: 'Togo',
        city: 'Lomé',
        payoutMethod: 'T-Money',
        mobileMoneyNumber: '+22890112233',
        pin: '1234',
        acceptTerms: true,
      }),
    });
    assert.equal(badPinApply.status, 400, 'Submitting PIN on apply must return 400');

    // Valid applications for u1 and u2
    const apply1 = await reqJson('/api/affiliation/apply', {
      method: 'POST',
      body: JSON.stringify({
        userId: u1,
        callerUserId: u1,
        fullName: 'Koffi Mensah',
        email: 'aff1.p10@example.com',
        phone: '+22890112233',
        country: 'Togo',
        city: 'Lomé',
        payoutMethod: 'T-Money',
        mobileMoneyNumber: '+22890112233',
        acceptTerms: true,
      }),
    });
    assert.equal(apply1.status, 201);
    assert.equal(apply1.data.status, 'pending');

    const apply2 = await reqJson('/api/affiliation/apply', {
      method: 'POST',
      body: JSON.stringify({
        userId: u2,
        callerUserId: u2,
        fullName: 'Afi Adjo',
        email: 'aff2.p10@example.com',
        phone: '+22891445566',
        country: 'Togo',
        city: 'Kara',
        payoutMethod: 'Moov Money',
        mobileMoneyNumber: '+22891445566',
        acceptTerms: true,
      }),
    });
    assert.equal(apply2.status, 201);

    // Approve both by admin
    const app1 = await reqJson(`/api/admin/affiliation/dossiers/${apply1.data.dossier.id}/review`, {
      method: 'POST',
      body: JSON.stringify({ action: 'approve', adminEmail: ADMIN_EMAIL, adminId: ADMIN_ID }),
    });
    assert.equal(app1.status, 200);
    assert.equal(app1.data.dossier.status, 'active');
    const code1 = app1.data.dossier.referralCode;
    assert(code1 && app1.data.dossier.affiliateCodeId, 'Unique affiliate codes assigned on approval');

    const app2 = await reqJson(`/api/admin/affiliation/dossiers/${apply2.data.dossier.id}/review`, {
      method: 'POST',
      body: JSON.stringify({ action: 'approve', adminEmail: ADMIN_EMAIL, adminId: ADMIN_ID }),
    });
    assert.equal(app2.status, 200);
    const code2 = app2.data.dossier.referralCode;
    assert.notEqual(code1, code2, 'Codes must be distinct');

    // Generate product link for u2 using a real catalog product
    const links2 = await reqJson(`/api/affiliation/links/me?userId=${u2}&viewerUserId=${u2}`);
    assert.equal(links2.status, 200);
    const firstEligibleProd = links2.data.eligibleCatalog.find(
      (c: any) => c.targetType === 'product' && c.eligible && c.price >= 2000
    ) || links2.data.eligibleCatalog.find((c: any) => c.targetType === 'product' && c.eligible);
    assert(firstEligibleProd, 'Must have an eligible product in catalog');

    const genLink2 = await reqJson('/api/affiliation/links/generate', {
      method: 'POST',
      body: JSON.stringify({
        userId: u2,
        callerUserId: u2,
        targetType: 'product',
        targetId: firstEligibleProd.targetId,
      }),
    });
    assert.equal(genLink2.status, 201);

    // Self-click blocked
    const selfClick = await reqJson('/api/affiliation/track-click', {
      method: 'POST',
      body: JSON.stringify({ code: code2, pathname: firstEligibleProd.targetPath, viewerUserId: u2 }),
    });
    assert.equal(selfClick.data.valid, false);
    assert.equal(selfClick.data.reason, 'SELF_CLICK_BLOCKED');

    // Visitor clicks code1 then clicks code2 -> last click (code2) must win!
    const visitorToken = `v-p10-${Date.now()}`;
    const c1 = await reqJson('/api/affiliation/track-click', {
      method: 'POST',
      body: JSON.stringify({ code: code1, pathname: '/', visitorToken, viewerUserId: buyerId }),
    });
    assert.equal(c1.data.valid, true);
    await new Promise((r) => setTimeout(r, 20));
    const c2 = await reqJson('/api/affiliation/track-click', {
      method: 'POST',
      body: JSON.stringify({
        code: code2,
        pathname: firstEligibleProd.targetPath,
        visitorToken,
        viewerUserId: buyerId,
      }),
    });
    assert.equal(c2.data.valid, true);

    // Self-purchase blocked (matching userId OR matching phone)
    const selfOrderByPhone = await reqJson('/api/affiliation/attribute-order', {
      method: 'POST',
      body: JSON.stringify({
        orderId: `ord-self-${Date.now()}`,
        orderNumber: `CMD-SELF-${Date.now()}`,
        buyerUserId: 'another-buyer',
        callerUserId: 'another-buyer',
        buyerEmail: 'other@example.com',
        buyerPhone: '+22891445566', // matches aff2 mobileMoneyNumber
        affiliateCode: code2,
        items: [{ id: firstEligibleProd.targetId, type: 'product', quantity: 1 }],
      }),
    });
    assert.equal(selfOrderByPhone.status, 403, 'Self-purchase by phone must be blocked');

    // Legit order attributed to last-click (code2 even if client hints code1, server checks visitorToken!)
    const orderNum = `CMD-P10-${Date.now()}`;
    const attrOrder = await reqJson('/api/affiliation/attribute-order', {
      method: 'POST',
      body: JSON.stringify({
        orderId: `ord-${Date.now()}`,
        orderNumber: orderNum,
        buyerUserId: buyerId,
        callerUserId: buyerId,
        buyerEmail: 'buyer.p10@example.com',
        buyerPhone: '+22899887766',
        affiliateCode: code1, // should be overridden by last valid click in visitorToken (code2)
        visitorToken,
        initialPaymentStatus: 'pending_payment',
        items: [{ id: firstEligibleProd.targetId, type: 'product', quantity: 2 }],
        totalAmount: firstEligibleProd.price * 2,
      }),
    });
    assert.equal(attrOrder.status, 201);
    assert.equal(attrOrder.data.attribution.referralCode, code2, 'Last valid click must win attribution');
    assert(attrOrder.data.attribution.ruleSnapshots.length > 0, 'Commission rule snapshot must be frozen');

    // Unpaid order -> 0 commissions
    let part4u2 = await reqJson(`/api/affiliation/part4/me?userId=${u2}&viewerUserId=${u2}`);
    assert.equal(part4u2.data.data.commissions.filter((c: any) => c.orderNumber === orderNum).length, 0);

    // Client declares payment -> still 0 commissions
    const declPay = await reqJson('/api/affiliation/orders/declare-payment', {
      method: 'POST',
      body: JSON.stringify({
        buyerUserId: buyerId,
        callerUserId: buyerId,
        orderNumber: orderNum,
        paymentMethod: 'T-Money',
        transactionRef: 'TM-P10-999',
      }),
    });
    assert.equal(declPay.status, 200);
    assert.equal(declPay.data.attribution.paymentStatus, 'payment_declared');
    part4u2 = await reqJson(`/api/affiliation/part4/me?userId=${u2}&viewerUserId=${u2}`);
    assert.equal(part4u2.data.data.commissions.filter((c: any) => c.orderNumber === orderNum).length, 0);

    // Admin confirms payment -> single commission created
    const sync1 = await reqJson('/api/admin/affiliation/orders/sync-payment', {
      method: 'POST',
      body: JSON.stringify({ orderNumber: orderNum, paymentStatus: 'paid', adminEmail: ADMIN_EMAIL }),
    });
    assert.equal(sync1.status, 200);
    assert.equal(sync1.data.updatedCommissions, 1);

    // Second sync -> 0 duplicate commission
    const sync2 = await reqJson('/api/admin/affiliation/orders/sync-payment', {
      method: 'POST',
      body: JSON.stringify({ orderNumber: orderNum, paymentStatus: 'paid', adminEmail: ADMIN_EMAIL }),
    });
    assert.equal(sync2.status, 200);
    assert.equal(sync2.data.updatedCommissions, 0, 'Duplicate payment confirmation must NOT duplicate commission');

    // Set safety delay 0 + min withdrawal 500 to ensure test fits any catalog price
    const cfgUpdate = await reqJson('/api/admin/affiliation/config', {
      method: 'PUT',
      body: JSON.stringify({
        adminEmail: ADMIN_EMAIL,
        config: { commissionSafetyDelayDays: 0, minWithdrawalAmountFcfa: 500 },
      }),
    });
    assert.equal(cfgUpdate.status, 200);

    // Approve commission -> available immediately
    part4u2 = await reqJson(`/api/affiliation/part4/me?userId=${u2}&viewerUserId=${u2}`);
    const comm = part4u2.data.data.commissions.find((c: any) => c.orderNumber === orderNum);
    assert(comm, 'Commission created');
    const revComm = await reqJson(`/api/admin/affiliation/commissions/${comm.id}/review`, {
      method: 'POST',
      body: JSON.stringify({ action: 'approve', adminEmail: ADMIN_EMAIL }),
    });
    assert.equal(revComm.status, 200);
    assert.equal(revComm.data.commission.status, 'available');

    const availFcfa = comm.commissionAmount;
    assert(availFcfa >= 500, `Commission amount (${availFcfa}) should be >= 500 for withdrawal test`);

    // Rejected withdrawal checks: PIN present, below min
    const wdPin = await reqJson('/api/affiliation/withdrawals', {
      method: 'POST',
      body: JSON.stringify({
        userId: u2,
        viewerUserId: u2,
        amountFcfa: availFcfa,
        payoutMethod: 'Moov Money',
        mobileMoneyNumber: '+22891445566',
        accountHolderName: 'Afi Adjo',
        pin: '9999',
      }),
    });
    assert.equal(wdPin.status, 400, 'PIN payload in withdrawal must be rejected');

    const wdBelow = await reqJson('/api/affiliation/withdrawals', {
      method: 'POST',
      body: JSON.stringify({
        userId: u2,
        viewerUserId: u2,
        amountFcfa: 200,
        payoutMethod: 'Moov Money',
        mobileMoneyNumber: '+22891445566',
        accountHolderName: 'Afi Adjo',
      }),
    });
    assert.equal(wdBelow.status, 400, 'Withdrawal below threshold must be rejected');

    // Concurrent race condition test on full balance
    const [raceA, raceB] = await Promise.all([
      reqJson('/api/affiliation/withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          userId: u2,
          viewerUserId: u2,
          amountFcfa: availFcfa,
          payoutMethod: 'Moov Money',
          mobileMoneyNumber: '+22891445566',
          accountHolderName: 'Afi Adjo',
        }),
      }),
      reqJson('/api/affiliation/withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          userId: u2,
          viewerUserId: u2,
          amountFcfa: availFcfa,
          payoutMethod: 'Moov Money',
          mobileMoneyNumber: '+22891445566',
          accountHolderName: 'Afi Adjo',
        }),
      }),
    ]);
    const okCount = [raceA, raceB].filter((r) => r.status === 200).length;
    const errCount = [raceA, raceB].filter((r) => r.status === 400).length;
    assert.equal(okCount, 1, 'Only ONE concurrent full-balance withdrawal may succeed');
    assert.equal(errCount, 1, 'Second concurrent withdrawal must fail with 400');
    const wdCreated = raceA.status === 200 ? raceA.data.withdrawal : raceB.data.withdrawal;

    // Reject withdrawal -> releases reserved balance
    const wdReject = await reqJson(`/api/admin/affiliation/withdrawals/${wdCreated.id}/review`, {
      method: 'POST',
      body: JSON.stringify({ action: 'reject', reason: 'Test libération solde', adminEmail: ADMIN_EMAIL }),
    });
    assert.equal(wdReject.status, 200);
    assert.equal(wdReject.data.withdrawal.reservedAmountFcfa, 0);

    // Re-request, approve, confirm manual payment with proof PNG
    const wd2Res = await reqJson('/api/affiliation/withdrawals', {
      method: 'POST',
      body: JSON.stringify({
        userId: u2,
        viewerUserId: u2,
        amountFcfa: availFcfa,
        payoutMethod: 'Moov Money',
        mobileMoneyNumber: '+22891445566',
        accountHolderName: 'Afi Adjo',
      }),
    });
    assert.equal(wd2Res.status, 200);
    const wd2Id = wd2Res.data.withdrawal.id;

    // Cannot confirm payment before approve
    const confirmEarly = await reqJson(`/api/admin/affiliation/withdrawals/${wd2Id}/confirm-payment`, {
      method: 'POST',
      body: JSON.stringify({
        amountPaidFcfa: availFcfa,
        payoutMethodUsed: 'Moov Money',
        beneficiaryNumberUsed: '+22891445566',
        paidAt: new Date().toISOString(),
        adminEmail: ADMIN_EMAIL,
      }),
    });
    assert.equal(confirmEarly.status, 400, 'Confirming payment before approval must fail');

    const wdApp = await reqJson(`/api/admin/affiliation/withdrawals/${wd2Id}/review`, {
      method: 'POST',
      body: JSON.stringify({ action: 'approve', adminEmail: ADMIN_EMAIL }),
    });
    assert.equal(wdApp.status, 200);

    // 1x1 valid PNG base64
    const tinyPngBase64 =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const wdPaid = await reqJson(`/api/admin/affiliation/withdrawals/${wd2Id}/confirm-payment`, {
      method: 'POST',
      body: JSON.stringify({
        amountPaidFcfa: availFcfa,
        payoutMethodUsed: 'Moov Money',
        beneficiaryNumberUsed: '+22891445566',
        paidAt: new Date().toISOString(),
        transactionRef: 'FLOOZ-P10-777',
        proofBase64: tinyPngBase64,
        proofFileName: 'preuve.png',
        adminEmail: ADMIN_EMAIL,
      }),
    });
    assert.equal(wdPaid.status, 200);
    assert.equal(wdPaid.data.withdrawal.status, 'paid');
    assert(wdPaid.data.withdrawal.receiptNumber, 'Receipt number must be generated');

    // Receipt PDF & proof ACL checks
    const recOwner = await reqBuf(`/api/affiliation/withdrawals/${wd2Id}/receipt?viewerUserId=${u2}`);
    assert.equal(recOwner.status, 200);
    assert(recOwner.buf.subarray(0, 4).toString() === '%PDF', 'Withdrawal receipt must be valid PDF');
    const recIntruder = await reqBuf(`/api/affiliation/withdrawals/${wd2Id}/receipt?viewerUserId=${intruder}`);
    assert.equal(recIntruder.status, 403, 'Intruder blocked from withdrawal receipt');

    const proofOwner = await reqBuf(`/api/affiliation/withdrawals/${wd2Id}/proof?viewerUserId=${u2}`);
    assert.equal(proofOwner.status, 200);
    const proofIntruder = await reqBuf(`/api/affiliation/withdrawals/${wd2Id}/proof?viewerUserId=${intruder}`);
    assert.equal(proofIntruder.status, 403, 'Intruder blocked from withdrawal proof');

    // Full refund on paid order -> records negative clawback adjustment without erasing payout history
    const refundRes = await reqJson('/api/admin/affiliation/orders/sync-payment', {
      method: 'POST',
      body: JSON.stringify({
        orderNumber: orderNum,
        paymentStatus: 'refunded',
        note: 'Test remboursement intégral P10',
        adminEmail: ADMIN_EMAIL,
      }),
    });
    assert.equal(refundRes.status, 200);
    const wdStateAfterRefund = await reqJson(`/api/affiliation/withdrawals/me?userId=${u2}&viewerUserId=${u2}`);
    assert(wdStateAfterRefund.data.data.walletSummary.negativeAdjustmentsFcfa < 0, 'Clawback recorded');

    // Suspend u1 -> blocks links, clicks, withdrawals
    const susp = await reqJson(`/api/admin/affiliation/dossiers/${apply1.data.dossier.id}/review`, {
      method: 'POST',
      body: JSON.stringify({ action: 'suspend', reason: 'Test suspension P10', adminEmail: ADMIN_EMAIL }),
    });
    assert.equal(susp.status, 200);
    const suspLink = await reqJson('/api/affiliation/links/generate', {
      method: 'POST',
      body: JSON.stringify({ userId: u1, callerUserId: u1, targetType: 'product', targetId: firstEligibleProd.targetId }),
    });
    assert.equal(suspLink.status, 403, 'Suspended affiliate cannot generate links');
    const suspClick = await reqJson('/api/affiliation/track-click', {
      method: 'POST',
      body: JSON.stringify({ code: code1, pathname: '/', visitorToken: `v-susp-${Date.now()}` }),
    });
    assert.equal(suspClick.data.reason, 'AFFILIATE_SUSPENDED');

    // Part 7 & Part 9 admin audit/reports export checks
    const repCsv = await reqBuf(`/api/admin/affiliation/reports/export?adminEmail=${encodeURIComponent(ADMIN_EMAIL)}&format=csv&reportType=summary`);
    assert.equal(repCsv.status, 200);
    const repPdf = await reqBuf(`/api/admin/affiliation/reports/export?adminEmail=${encodeURIComponent(ADMIN_EMAIL)}&format=pdf&reportType=summary`);
    assert.equal(repPdf.status, 200);
    assert(repPdf.buf.subarray(0, 4).toString() === '%PDF', 'Admin program report PDF valid');

    console.log('[PASS] S3: Full Parts 1–9 E2E lifecycle, race protection, receipts, refunds & reports verified!');
    if (testNotes.length) {
      console.log('[NOTES]', testNotes.join(' | '));
    }
  } finally {
    // Always restore clean pre-test state
    const restoreRes = await reqJson('/api/admin/system/restore', {
      method: 'POST',
      body: JSON.stringify({ adminEmail: ADMIN_EMAIL, snapshot: backupSnapshot }),
    });
    assert.equal(restoreRes.status, 200, 'System snapshot restore MUST succeed');
    console.log('[PASS] Pre-test snapshot restored cleanly (zero test residue left)');
  }
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
