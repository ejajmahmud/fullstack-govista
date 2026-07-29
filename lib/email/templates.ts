type Vars = Record<string, string | number>;

function render(template: string, vars: Vars): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, k: string) => String(vars[k] ?? ""));
}

function esc(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const ACTIVATION_HTML = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #0369a1; font-size: 24px; margin-bottom: 8px;">Aktivasi akun govista</h1>
  <p>Halo <strong>{{fullName}}</strong>,</p>
  <p>Terima kasih sudah mendaftar dan menyelesaikan kuesioner profil risiko. Untuk mengaktifkan akun Anda, klik tombol di bawah:</p>
  <p style="margin: 24px 0;">
    <a href="{{activationUrl}}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Aktivasi sekarang</a>
  </p>
  <p style="color: #64748b; font-size: 14px;">Atau salin link ini:<br><span style="word-break: break-all;">{{activationUrl}}</span></p>
  <p style="color: #64748b; font-size: 14px;">Link berlaku <strong>{{expiresInHours}} jam</strong>. Setelah itu, Anda perlu meminta link baru lewat halaman login.</p>
  <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;">
  <p style="color: #94a3b8; font-size: 12px;">Email ini dikirim otomatis. Jika Anda tidak merasa mendaftar, abaikan saja.</p>
</body></html>`;

const ACTIVATION_TEXT = `Halo {{fullName}},

Terima kasih sudah mendaftar di govista. Untuk mengaktifkan akun, buka link berikut:

{{activationUrl}}

Link berlaku {{expiresInHours}} jam.

Jika Anda tidak merasa mendaftar, abaikan email ini.`;

const KYC_APPROVED_HTML = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #047857; font-size: 24px; margin-bottom: 8px;">KYC Anda disetujui</h1>
  <p>Halo <strong>{{fullName}}</strong>,</p>
  <p>Verifikasi dokumen Anda telah <strong>disetujui</strong>. Akun Anda kini aktif dan dapat berlangganan paket layanan kami.</p>
  <p style="margin: 24px 0;">
    <a href="{{dashboardUrl}}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Buka dashboard</a>
  </p>
  <p style="color: #64748b; font-size: 14px;">Selamat datang di govista.</p>
</body></html>`;

const KYC_APPROVED_TEXT = `Halo {{fullName}},

KYC Anda telah disetujui. Akun aktif sekarang.

Buka dashboard: {{dashboardUrl}}

Selamat datang di govista.`;

const KYC_REJECTED_HTML = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #b91c1c; font-size: 24px; margin-bottom: 8px;">KYC perlu diperbaiki</h1>
  <p>Halo <strong>{{fullName}}</strong>,</p>
  <p>Dokumen verifikasi Anda belum dapat kami setujui. Berikut catatan dari tim kami:</p>
  <blockquote style="border-left: 3px solid #fecaca; background: #fef2f2; margin: 16px 0; padding: 12px 16px; color: #7f1d1d; font-size: 14px;">{{rejectionReason}}</blockquote>
  <p>Dokumen yang perlu diperbaiki: <strong>{{rejectedDocs}}</strong></p>
  <p style="margin: 24px 0;">
    <a href="{{retryUrl}}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Unggah ulang</a>
  </p>
  <p style="color: #64748b; font-size: 14px;">Bila ada pertanyaan, balas email ini atau hubungi support.</p>
</body></html>`;

const KYC_REJECTED_TEXT = `Halo {{fullName}},

Dokumen KYC Anda belum dapat disetujui.

Catatan: {{rejectionReason}}
Dokumen yang perlu diperbaiki: {{rejectedDocs}}

Unggah ulang di: {{retryUrl}}`;

const PASSWORD_RESET_HTML = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #0369a1; font-size: 24px; margin-bottom: 8px;">Password Anda direset</h1>
  <p>Halo <strong>{{fullName}}</strong>,</p>
  <p>Admin govista telah mereset password akun Anda. Berikut password sementara Anda:</p>
  <p style="margin: 24px 0; padding: 16px; background: #f1f5f9; border: 1px dashed #94a3b8; border-radius: 6px; font-family: 'Courier New', monospace; font-size: 18px; font-weight: 700; text-align: center; letter-spacing: 1px;">{{tempPassword}}</p>
  <p>Silakan login dan segera ganti password Anda di halaman profil.</p>
  <p style="margin: 24px 0;">
    <a href="{{loginUrl}}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Login sekarang</a>
  </p>
  <p style="color: #64748b; font-size: 14px;">Jika Anda tidak meminta reset, segera hubungi support.</p>
</body></html>`;

const PASSWORD_RESET_TEXT = `Halo {{fullName}},

Password akun govista Anda telah direset oleh admin.

Password sementara: {{tempPassword}}

Login: {{loginUrl}}

Segera ganti password Anda setelah login.`;

const PASSWORD_RESET_REQUEST_HTML = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #0369a1; font-size: 24px; margin-bottom: 8px;">Reset password govista</h1>
  <p>Halo <strong>{{fullName}}</strong>,</p>
  <p>Kami menerima permintaan reset password untuk akun Anda. Klik tombol di bawah untuk mengatur password baru:</p>
  <p style="margin: 24px 0;">
    <a href="{{resetUrl}}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Reset password</a>
  </p>
  <p style="color: #64748b; font-size: 14px;">Atau salin link ini:<br><span style="word-break: break-all;">{{resetUrl}}</span></p>
  <p style="color: #64748b; font-size: 14px;">Link berlaku <strong>{{expiresInMinutes}} menit</strong>. Setelah itu, Anda perlu meminta link baru.</p>
  <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;">
  <p style="color: #94a3b8; font-size: 12px;">Jika Anda tidak meminta reset password, abaikan email ini. Password Anda tidak akan berubah.</p>
</body></html>`;

const PASSWORD_RESET_REQUEST_TEXT = `Halo {{fullName}},

Kami menerima permintaan reset password untuk akun govista Anda. Buka link berikut untuk mengatur password baru:

{{resetUrl}}

Link berlaku {{expiresInMinutes}} menit.

Jika Anda tidak meminta reset password, abaikan email ini.`;

const ACCOUNT_SUSPENDED_HTML = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #b91c1c; font-size: 24px; margin-bottom: 8px;">Akun ditangguhkan</h1>
  <p>Halo <strong>{{fullName}}</strong>,</p>
  <p>Akun govista Anda telah ditangguhkan oleh admin.</p>
  {{reasonBlock}}
  <p>Bila Anda merasa ini adalah kekeliruan, silakan hubungi <a href="mailto:support@govista.local">support@govista.local</a>.</p>
</body></html>`;

const ACCOUNT_SUSPENDED_TEXT = `Halo {{fullName}},

Akun govista Anda telah ditangguhkan.

{{reasonText}}

Hubungi support@govista.local bila ini kekeliruan.`;

const ACCOUNT_REINSTATED_HTML = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #047857; font-size: 24px; margin-bottom: 8px;">Akun diaktifkan kembali</h1>
  <p>Halo <strong>{{fullName}}</strong>,</p>
  <p>Akun Anda telah diaktifkan kembali. Anda dapat login dan menggunakan layanan govista seperti biasa.</p>
  <p style="margin: 24px 0;">
    <a href="{{loginUrl}}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Login sekarang</a>
  </p>
</body></html>`;

const ACCOUNT_REINSTATED_TEXT = `Halo {{fullName}},

Akun govista Anda telah diaktifkan kembali. Login: {{loginUrl}}`;

export class EmailTemplates {
  static activation(vars: { fullName: string; activationUrl: string; expiresInHours: number }) {
    return {
      subject: "Aktivasi akun govista",
      html: render(ACTIVATION_HTML, vars),
      text: render(ACTIVATION_TEXT, vars),
    };
  }

  static passwordReset(vars: { fullName: string; tempPassword: string; loginUrl: string }) {
    return {
      subject: "Password govista Anda telah direset",
      html: render(PASSWORD_RESET_HTML, vars),
      text: render(PASSWORD_RESET_TEXT, vars),
    };
  }

  static passwordResetRequest(vars: {
    fullName: string;
    resetUrl: string;
    expiresInMinutes: number;
  }) {
    return {
      subject: "Reset password govista",
      html: render(PASSWORD_RESET_REQUEST_HTML, vars),
      text: render(PASSWORD_RESET_REQUEST_TEXT, vars),
    };
  }

  static accountSuspended(vars: { fullName: string; reason?: string }) {
    const reasonBlock = vars.reason
      ? `<blockquote style="border-left: 3px solid #fecaca; background: #fef2f2; margin: 16px 0; padding: 12px 16px; color: #7f1d1d; font-size: 14px;">${vars.reason}</blockquote>`
      : "";
    const reasonText = vars.reason ? `Alasan: ${vars.reason}` : "";
    return {
      subject: "Akun govista Anda ditangguhkan",
      html: render(ACCOUNT_SUSPENDED_HTML, { fullName: vars.fullName, reasonBlock }),
      text: render(ACCOUNT_SUSPENDED_TEXT, { fullName: vars.fullName, reasonText }),
    };
  }

  static accountReinstated(vars: { fullName: string; loginUrl: string }) {
    return {
      subject: "Akun govista Anda diaktifkan kembali",
      html: render(ACCOUNT_REINSTATED_HTML, vars),
      text: render(ACCOUNT_REINSTATED_TEXT, vars),
    };
  }

  static invoiceSent(vars: {
    fullName: string;
    invoiceNo: string;
    amountFormatted: string;
    dueDate: string;
    paymentUrl: string;
    dashboardUrl: string;
  }) {
    const html = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #0369a1; font-size: 24px; margin-bottom: 8px;">Invoice baru — ${vars.invoiceNo}</h1>
  <p>Halo <strong>${esc(vars.fullName)}</strong>,</p>
  <p>Invoice performance fee Anda telah diterbitkan.</p>
  <table style="width:100%; border-collapse:collapse; margin: 16px 0; font-size: 14px;">
    <tr><td style="padding:6px 0; color:#64748b;">No. Invoice</td><td style="padding:6px 0; font-weight:600; text-align:right;">${vars.invoiceNo}</td></tr>
    <tr><td style="padding:6px 0; color:#64748b;">Total tagihan</td><td style="padding:6px 0; font-weight:600; text-align:right;">${vars.amountFormatted}</td></tr>
    <tr><td style="padding:6px 0; color:#64748b;">Jatuh tempo</td><td style="padding:6px 0; font-weight:600; text-align:right; color: #b91c1c;">${vars.dueDate}</td></tr>
  </table>
  <p style="margin: 24px 0;">
    <a href="${vars.paymentUrl}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Bayar sekarang</a>
  </p>
</body></html>`;
    const text = `Halo ${vars.fullName},\n\nInvoice ${vars.invoiceNo} (${vars.amountFormatted}) jatuh tempo ${vars.dueDate}.\nBayar: ${vars.paymentUrl}`;
    return { subject: `Invoice ${vars.invoiceNo} — ${vars.amountFormatted}`, html, text };
  }

  static invoicePaid(vars: {
    fullName: string;
    invoiceNo: string;
    amountFormatted: string;
    paidAt: string;
    dashboardUrl: string;
  }) {
    const html = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #047857; font-size: 24px;">Pembayaran invoice diterima</h1>
  <p>Halo <strong>${esc(vars.fullName)}</strong>,</p>
  <p>Pembayaran <strong>${vars.amountFormatted}</strong> untuk ${vars.invoiceNo} telah kami terima ${vars.paidAt}.</p>
  <p><a href="${vars.dashboardUrl}" style="display:inline-block; background:#0ea5e9; color:white; padding:12px 24px; border-radius:6px; text-decoration:none; font-weight:600;">Lihat invoice</a></p>
</body></html>`;
    const text = `Halo ${vars.fullName},\n\nInvoice ${vars.invoiceNo} (${vars.amountFormatted}) telah lunas pada ${vars.paidAt}.\nLihat: ${vars.dashboardUrl}`;
    return { subject: `Invoice ${vars.invoiceNo} lunas`, html, text };
  }

  static purchasePaid(vars: {
    fullName: string;
    purchaseNo: string;
    packageName: string;
    amountFormatted: string;
    startDate: string;
    endDate: string;
    dashboardUrl: string;
  }) {
    const html = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #047857; font-size: 24px; margin-bottom: 8px;">Pembayaran berhasil</h1>
  <p>Halo <strong>${esc(vars.fullName)}</strong>,</p>
  <p>Pembayaran untuk paket <strong>${vars.packageName}</strong> telah kami terima.</p>
  <table style="width:100%; border-collapse:collapse; margin: 16px 0; font-size: 14px;">
    <tr><td style="padding:6px 0; color:#64748b;">No. Pesanan</td><td style="padding:6px 0; font-weight:600; text-align:right;">${vars.purchaseNo}</td></tr>
    <tr><td style="padding:6px 0; color:#64748b;">Total</td><td style="padding:6px 0; font-weight:600; text-align:right;">${vars.amountFormatted}</td></tr>
    <tr><td style="padding:6px 0; color:#64748b;">Mulai</td><td style="padding:6px 0; font-weight:600; text-align:right;">${vars.startDate}</td></tr>
    <tr><td style="padding:6px 0; color:#64748b;">Berakhir</td><td style="padding:6px 0; font-weight:600; text-align:right;">${vars.endDate}</td></tr>
  </table>
  <p style="margin: 24px 0;">
    <a href="${vars.dashboardUrl}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Buka langganan saya</a>
  </p>
  <p style="color: #64748b; font-size: 14px;">Terima kasih atas kepercayaan Anda kepada govista.</p>
</body></html>`;
    const text = `Halo ${vars.fullName},

Pembayaran untuk ${vars.packageName} berhasil diterima.

No. Pesanan: ${vars.purchaseNo}
Total: ${vars.amountFormatted}
Mulai: ${vars.startDate}
Berakhir: ${vars.endDate}

Buka langganan: ${vars.dashboardUrl}

Terima kasih.`;
    return { subject: `Pembayaran ${vars.purchaseNo} berhasil — ${vars.packageName}`, html, text };
  }

  static subscriptionExpiryReminder(vars: {
    fullName: string;
    packageName: string;
    endDate: string;
    daysLeft: number;
    renewUrl: string;
  }) {
    const soon = vars.daysLeft <= 1 ? "besok" : `${vars.daysLeft} hari lagi`;
    const html = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #b45309; font-size: 24px; margin-bottom: 8px;">Langganan segera berakhir</h1>
  <p>Halo <strong>${esc(vars.fullName)}</strong>,</p>
  <p>Langganan <strong>${esc(vars.packageName)}</strong> Anda akan berakhir <strong>${soon}</strong> (${esc(vars.endDate)}).</p>
  <p>Perpanjang sekarang agar akses signal &amp; analisa tidak terputus. Perpanjangan menyambung dari tanggal berakhir — sisa masa Anda tidak hangus.</p>
  <p style="margin: 24px 0;">
    <a href="${vars.renewUrl}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Perpanjang langganan</a>
  </p>
  <p style="color: #64748b; font-size: 14px;">Abaikan email ini jika Anda tidak berniat memperpanjang.</p>
</body></html>`;
    const text = `Halo ${vars.fullName},

Langganan ${vars.packageName} Anda akan berakhir ${soon} (${vars.endDate}).
Perpanjang sekarang agar akses tidak terputus (sisa masa tidak hangus):
${vars.renewUrl}`;
    return { subject: `Langganan ${vars.packageName} berakhir ${soon}`, html, text };
  }

  static purchaseProofReceived(vars: {
    fullName: string;
    purchaseNo: string;
    packageName: string;
    amountFormatted: string;
    dashboardUrl: string;
  }) {
    const html = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #0369a1; font-size: 24px; margin-bottom: 8px;">Bukti pembayaran diterima</h1>
  <p>Halo <strong>${esc(vars.fullName)}</strong>,</p>
  <p>Kami sudah menerima bukti transfer Anda untuk pembelian <strong>${vars.packageName}</strong> (${vars.purchaseNo}, ${vars.amountFormatted}). Tim kami akan memverifikasi pembayaran dalam 1×24 jam kerja.</p>
  <p style="margin: 24px 0;">
    <a href="${vars.dashboardUrl}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Lihat status pembelian</a>
  </p>
  <p style="color: #64748b; font-size: 14px;">Anda akan menerima email konfirmasi begitu pembayaran disetujui dan paket aktif.</p>
</body></html>`;
    const text = `Halo ${vars.fullName},\n\nBukti transfer Anda untuk ${vars.packageName} (${vars.purchaseNo}, ${vars.amountFormatted}) sudah kami terima. Verifikasi 1×24 jam kerja.\n\nLihat status: ${vars.dashboardUrl}`;
    return {
      subject: `Bukti pembayaran ${vars.purchaseNo} diterima`,
      html,
      text,
    };
  }

  static purchaseManualRejected(vars: {
    fullName: string;
    purchaseNo: string;
    packageName: string;
    amountFormatted: string;
    reason: string;
    retryUrl: string;
  }) {
    const html = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #b91c1c; font-size: 24px; margin-bottom: 8px;">Bukti pembayaran ditolak</h1>
  <p>Halo <strong>${esc(vars.fullName)}</strong>,</p>
  <p>Bukti transfer untuk pembelian <strong>${vars.packageName}</strong> (${vars.purchaseNo}, ${vars.amountFormatted}) belum dapat kami verifikasi.</p>
  <blockquote style="border-left: 3px solid #fecaca; background: #fef2f2; margin: 16px 0; padding: 12px 16px; color: #7f1d1d; font-size: 14px;">${vars.reason}</blockquote>
  <p>Silakan lakukan pembelian baru dan unggah bukti pembayaran yang valid, atau hubungi support bila ini kekeliruan.</p>
  <p style="margin: 24px 0;">
    <a href="${vars.retryUrl}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Lihat pembelian saya</a>
  </p>
</body></html>`;
    const text = `Halo ${vars.fullName},\n\nBukti transfer ${vars.purchaseNo} untuk ${vars.packageName} (${vars.amountFormatted}) belum dapat diverifikasi.\n\nCatatan: ${vars.reason}\n\nLihat: ${vars.retryUrl}`;
    return {
      subject: `Bukti pembayaran ${vars.purchaseNo} ditolak`,
      html,
      text,
    };
  }

  static kycApproved(vars: { fullName: string; dashboardUrl: string }) {
    return {
      subject: "KYC Anda disetujui — selamat datang di govista",
      html: render(KYC_APPROVED_HTML, vars),
      text: render(KYC_APPROVED_TEXT, vars),
    };
  }

  static kycRejected(vars: {
    fullName: string;
    rejectionReason: string;
    rejectedDocs: string;
    retryUrl: string;
  }) {
    return {
      subject: "KYC perlu diperbaiki",
      html: render(KYC_REJECTED_HTML, vars),
      text: render(KYC_REJECTED_TEXT, vars),
    };
  }

  static supportReply(vars: {
    fullName: string;
    ticketNo: string;
    subject: string;
    threadUrl: string;
  }) {
    const html = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #0369a1; font-size: 24px; margin-bottom: 8px;">Balasan baru pada tiket ${esc(vars.ticketNo)}</h1>
  <p>Halo <strong>${esc(vars.fullName)}</strong>,</p>
  <p>Ada balasan baru pada tiket dukungan Anda <strong>${esc(vars.subject)}</strong>.</p>
  <p style="margin: 24px 0;">
    <a href="${esc(vars.threadUrl)}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Buka percakapan</a>
  </p>
</body></html>`;
    const text = `Halo ${vars.fullName},\n\nAda balasan baru pada tiket ${vars.ticketNo} (${vars.subject}).\nBuka: ${vars.threadUrl}`;
    return { subject: `Balasan tiket ${vars.ticketNo}`, html, text };
  }

  static supportTicketCreated(vars: {
    ticketNo: string;
    subject: string;
    category: string;
    clientName: string;
    queueUrl: string;
  }) {
    const html = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #0369a1; font-size: 24px; margin-bottom: 8px;">Tiket dukungan baru — ${esc(vars.ticketNo)}</h1>
  <p>Tiket baru dari <strong>${esc(vars.clientName)}</strong> perlu ditangani.</p>
  <p style="margin: 24px 0;">
    <a href="${esc(vars.queueUrl)}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Buka antrean</a>
  </p>
</body></html>`;
    const text = `Tiket baru ${vars.ticketNo} dari ${vars.clientName}: ${vars.subject} [${vars.category}].\nAntrean: ${vars.queueUrl}`;
    return { subject: `Tiket baru ${vars.ticketNo} — ${vars.subject}`, html, text };
  }

  static supportResolved(vars: {
    fullName: string;
    ticketNo: string;
    subject: string;
    threadUrl: string;
  }) {
    const html = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #047857; font-size: 24px; margin-bottom: 8px;">Tiket ${esc(vars.ticketNo)} selesai</h1>
  <p>Halo <strong>${esc(vars.fullName)}</strong>,</p>
  <p>Tiket dukungan Anda <strong>${esc(vars.subject)}</strong> telah kami tandai selesai. Beri penilaian atas layanan kami:</p>
  <p style="margin: 24px 0;">
    <a href="${esc(vars.threadUrl)}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Beri penilaian</a>
  </p>
</body></html>`;
    const text = `Halo ${vars.fullName},\n\nTiket ${vars.ticketNo} (${vars.subject}) telah selesai.\nBeri penilaian: ${vars.threadUrl}`;
    return { subject: `Tiket ${vars.ticketNo} selesai`, html, text };
  }
}

export class WhatsAppTemplates {
  static welcome(fullName: string, portalUrl: string): string {
    return `Halo ${fullName}, terima kasih telah mendaftar di *govista*. 🎉\n\nLangkah berikutnya: lengkapi kuesioner profil risiko, lalu aktifkan akun Anda lewat tautan yang kami kirim ke email Anda.\n\nMasuk ke portal: ${portalUrl}`;
  }

  static agentWelcome(fullName: string, portalUrl: string): string {
    return `Halo ${fullName}, selamat bergabung sebagai *agent govista*. 🎉\n\nAktifkan akun Anda lewat tautan yang kami kirim ke email Anda, lalu masuk untuk melihat link referral dan rekap penjualan Anda.\n\nMasuk ke portal: ${portalUrl}`;
  }

  static kycApproved(fullName: string, dashboardUrl: string): string {
    return `Halo ${fullName}, KYC Anda di govista *disetujui*. Akun aktif sekarang. Login: ${dashboardUrl}`;
  }

  static kycRejected(fullName: string, reason: string, rejectedDocs: string, retryUrl: string): string {
    return `Halo ${fullName}, KYC govista belum dapat disetujui.\n\nCatatan: ${reason}\nDokumen perlu diperbaiki: ${rejectedDocs}\n\nUnggah ulang: ${retryUrl}`;
  }

  static passwordReset(fullName: string, tempPassword: string, loginUrl: string): string {
    return `Halo ${fullName}, password govista Anda telah direset oleh admin.\n\nPassword sementara: *${tempPassword}*\n\nLogin: ${loginUrl}\n\nSegera ganti password setelah login.`;
  }

  static passwordResetRequest(fullName: string, resetUrl: string, expiresInMinutes: number): string {
    return `Halo ${fullName}, kami menerima permintaan reset password untuk akun govista Anda.\n\nReset password: ${resetUrl}\n\nLink berlaku ${expiresInMinutes} menit. Jika Anda tidak meminta, abaikan pesan ini.`;
  }

  static accountSuspended(fullName: string, reason?: string): string {
    const reasonLine = reason ? `\nAlasan: ${reason}` : "";
    return `Halo ${fullName}, akun govista Anda telah *ditangguhkan*.${reasonLine}\n\nHubungi support@govista.local bila ini kekeliruan.`;
  }

  static accountReinstated(fullName: string, loginUrl: string): string {
    return `Halo ${fullName}, akun govista Anda telah *diaktifkan kembali*. Login: ${loginUrl}`;
  }

  static kycSubmitted(fullName: string, statusUrl: string): string {
    return `Halo ${fullName}, dokumen KYC Anda *telah kami terima*. Tim kami akan memverifikasi dalam 1–2 hari kerja.\n\nPantau status: ${statusUrl}`;
  }

  static purchasePaid(
    fullName: string,
    purchaseNo: string,
    packageName: string,
    amountFormatted: string,
    endDate: string,
    dashboardUrl: string
  ): string {
    return `Halo ${fullName},\n\nPembayaran untuk *${packageName}* berhasil. ✅\n\nNo. Pesanan: ${purchaseNo}\nTotal: ${amountFormatted}\nBerakhir: ${endDate}\n\nLihat langganan: ${dashboardUrl}`;
  }

  static subscriptionExpiryReminder(
    fullName: string,
    packageName: string,
    endDate: string,
    daysLeft: number,
    renewUrl: string
  ): string {
    const soon = daysLeft <= 1 ? "besok" : `${daysLeft} hari lagi`;
    return `Halo ${fullName},\n\nLangganan *${packageName}* Anda berakhir ${soon} (${endDate}). ⏳\n\nPerpanjang sekarang agar akses tidak terputus — sisa masa tidak hangus:\n${renewUrl}`;
  }

  static invoiceSent(
    fullName: string,
    invoiceNo: string,
    amountFormatted: string,
    dueDate: string,
    paymentUrl: string
  ): string {
    return `Halo ${fullName},\n\nInvoice *${invoiceNo}* sebesar *${amountFormatted}* telah diterbitkan.\nJatuh tempo: ${dueDate}\n\nBayar: ${paymentUrl}`;
  }

  static invoicePaid(fullName: string, invoiceNo: string, amountFormatted: string): string {
    return `Halo ${fullName}, pembayaran invoice *${invoiceNo}* (${amountFormatted}) sudah kami terima. Terima kasih. ✅`;
  }

  static purchaseProofReceived(
    fullName: string,
    purchaseNo: string,
    packageName: string,
    dashboardUrl: string
  ): string {
    return `Halo ${fullName}, bukti transfer untuk *${packageName}* (${purchaseNo}) sudah kami terima. Verifikasi maksimal 1×24 jam kerja.\n\nLihat status: ${dashboardUrl}`;
  }

  static purchaseManualRejected(
    fullName: string,
    purchaseNo: string,
    reason: string,
    retryUrl: string
  ): string {
    return `Halo ${fullName}, bukti transfer *${purchaseNo}* belum dapat kami verifikasi.\n\nCatatan: ${reason}\n\nLihat: ${retryUrl}`;
  }

  static supportReply(fullName: string, ticketNo: string, subject: string, threadUrl: string): string {
    return `Halo ${fullName}, ada balasan baru pada tiket *${ticketNo}* (${subject}).\n\nBuka: ${threadUrl}`;
  }

  static supportTicketCreated(ticketNo: string, clientName: string, subject: string, queueUrl: string): string {
    return `Tiket dukungan baru *${ticketNo}* dari ${clientName}: ${subject}.\n\nAntrean: ${queueUrl}`;
  }

  static supportResolved(fullName: string, ticketNo: string, subject: string, threadUrl: string): string {
    return `Halo ${fullName}, tiket *${ticketNo}* (${subject}) telah *selesai*. Beri penilaian Anda: ${threadUrl}`;
  }
}
