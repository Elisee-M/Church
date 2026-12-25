export type EmailAction = {
  label: string;
  url: string;
};

export type EmailLayoutOptions = {
  title: string;
  previewText?: string;
  heading: string;
  intro?: string;
  bodyHtml: string;
  action?: EmailAction;
  footerNote?: string;
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Blocks javascript: and other unsafe URL schemes in email links. */
export function safeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "#";
  } catch {
    return "#";
  }
}

const BRAND = "#1F6FE5";
const TEXT = "#111827";
const MUTED = "#4B5563";
const SURFACE = "#F4F5F7";
const BORDER = "#E7E9EE";

/**
 * Responsive, table-based Genzura email shell with inline styles for wide
 * email-client support. All interpolated content is escaped.
 */
export function renderEmailLayout({
  title,
  previewText,
  heading,
  intro,
  bodyHtml,
  action,
  footerNote,
}: EmailLayoutOptions): string {
  const preview = escapeHtml(previewText ?? title);
  const actionHtml = action
    ? `<tr>
        <td align="center" style="padding:24px 0 8px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td align="center" bgcolor="${BRAND}" style="border-radius:8px;">
                <a href="${escapeHtml(safeUrl(action.url))}" target="_blank" rel="noopener noreferrer"
                   style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;line-height:20px;color:#FFFFFF;text-decoration:none;border-radius:8px;">
                  ${escapeHtml(action.label)}
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>${escapeHtml(title)}</title>
  <style>
    @media only screen and (max-width: 620px) {
      .email-container { width: 100% !important; }
      .email-padding { padding: 24px 20px !important; }
      .email-heading { font-size: 22px !important; line-height: 28px !important; }
      .email-button { display: block !important; width: auto !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:${SURFACE};color:${TEXT};-webkit-text-size-adjust:100%;">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${preview}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${SURFACE}">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" class="email-container" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="width:600px;max-width:600px;border:1px solid ${BORDER};border-radius:16px;overflow:hidden;">
          <tr>
            <td height="4" bgcolor="${BRAND}" style="height:4px;line-height:4px;font-size:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:28px 40px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="10" height="28" bgcolor="${BRAND}" style="width:10px;height:28px;border-radius:3px;">&nbsp;</td>
                  <td style="padding-left:12px;font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:700;letter-spacing:-0.02em;color:${TEXT};">Genzura</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="email-padding" style="padding:28px 40px 36px;">
              <h1 class="email-heading" style="margin:0 0 12px;font-family:Arial,Helvetica,sans-serif;font-size:26px;line-height:32px;font-weight:700;letter-spacing:-0.02em;color:${TEXT};">${escapeHtml(heading)}</h1>
              ${intro ? `<p style="margin:0 0 20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:${MUTED};">${escapeHtml(intro)}</p>` : ""}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${bodyHtml}
                ${actionHtml}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 40px 28px;border-top:1px solid ${BORDER};background-color:${SURFACE};">
              <p style="margin:0 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:${MUTED};">
                <strong style="color:${TEXT};">Genzura</strong> · Property Management Made Simple
              </p>
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:${MUTED};">
                ${escapeHtml(footerNote ?? "This is an automated message. Please do not reply to this email.")}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
