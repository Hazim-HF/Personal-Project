const nodemailer = require("nodemailer");

// Sends transactional email. Picks the first transport that is configured:
//   1. Gmail SMTP  - GMAIL_USER + GMAIL_APP_PASSWORD (a Google App Password,
//                    not the account's normal password).
//   2. Resend      - RESEND_API_KEY (https://resend.com).
//   3. Console     - nothing set (local dev): the email is printed instead so
//                    the flow can still be tested end-to-end.

let gmailTransport = null;

function getGmailTransport() {
  if (!gmailTransport) {
    gmailTransport = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.GMAIL_USER,
        // Google shows App Passwords with spaces; SMTP wants them without.
        pass: process.env.GMAIL_APP_PASSWORD.replace(/\s+/g, ""),
      },
    });
  }
  return gmailTransport;
}

async function sendEmail({ to, subject, html, text }) {
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    const fromName = process.env.EMAIL_FROM_NAME || "Hazim Fitri";
    await getGmailTransport().sendMail({
      from: `${fromName} <${process.env.GMAIL_USER}>`,
      to,
      subject,
      html,
      text,
    });
    return;
  }

  if (process.env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, html, text }),
    });

    if (!res.ok) {
      throw new Error(`Resend failed (${res.status}): ${await res.text()}`);
    }
    return;
  }

  console.log(`[mailer] no email transport configured - email to ${to}:\n${subject}\n${text}`);
}

module.exports = { sendEmail };
