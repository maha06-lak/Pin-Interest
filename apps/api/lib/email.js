const nodemailer = require('nodemailer');

let transporterPromise = null;

async function getTransporter() {
  if (transporterPromise) {
    return transporterPromise;
  }

  transporterPromise = (async () => {
    // Check if custom SMTP is defined in env
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      console.log('Using custom SMTP configuration for emails.');
      return nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_PORT === '465',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
    }

    // Otherwise, create an Ethereal test account for dev
    console.log('No SMTP config found. Creating an Ethereal Email test account...');
    try {
      const testAccount = await nodemailer.createTestAccount();
      console.log(`Ethereal test account created: User=${testAccount.user}`);
      return nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
    } catch (error) {
      console.error('Failed to create Ethereal test account. Falling back to console logger.', error);
      return null;
    }
  })();

  return transporterPromise;
}

async function sendEmail({ to, subject, html, text }) {
  const transporter = await getTransporter();
  const from = process.env.SMTP_FROM || '"Pinspire" <noreply@pinspire.app>';

  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from,
        to,
        subject,
        text,
        html,
      });

      console.log(`Email sent successfully to ${to}. Message ID: ${info.messageId}`);
      
      const previewUrl = nodemailer.getTestMessageUrl(info);
      if (previewUrl) {
        console.log(`\n\x1b[36m[Email Preview URL]: ${previewUrl}\x1b[0m\n`);
      }
      return info;
    } catch (error) {
      console.error(`Failed to send email to ${to}:`, error);
    }
  }

  // Fallback console log
  console.log('\n========================================');
  console.log(`[MOCK EMAIL SENT (Fallback)]`);
  console.log(`From: ${from}`);
  console.log(`To: ${to}`);
  console.log(`Subject: ${subject}`);
  console.log(`Body (text): ${text}`);
  console.log('========================================\n');
  return null;
}

async function sendWelcomeEmail(email, name) {
  const subject = 'Welcome to Pinspire! 🎨';
  const text = `Hi ${name},\n\nThank you for joining Pinspire! We're excited to have you on board. Start sharing your moodboards and exploring inspiration.\n\nWarmly,\nThe Pinspire Team`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h1 style="color: #d946ef; margin: 0; font-size: 32px; font-weight: 700; tracking-tight">Pinspire</h1>
        <p style="color: #64748b; margin: 4px 0 0 0; font-size: 14px;">Your visual story home</p>
      </div>
      <div style="color: #334155; line-height: 1.6; font-size: 16px;">
        <p>Hi <strong>${name}</strong>,</p>
        <p>Thank you for joining Pinspire! We're thrilled to have you as part of our creative community.</p>
        <p>With Pinspire, you can share moodboards, save stand-out ideas, and explore inspiration from other visual artists.</p>
        <div style="text-align: center; margin: 32px 0;">
          <a href="http://localhost:5173" style="background-color: #d946ef; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 9999px; font-weight: 600; display: inline-block; transition: background-color 0.2s;">Explore Feed</a>
        </div>
        <p>Have questions? Just reply to this email, we're here to help.</p>
        <p>Warmly,<br/>The Pinspire Team</p>
      </div>
      <div style="border-top: 1px solid #e2e8f0; padding-top: 16px; margin-top: 32px; text-align: center; font-size: 12px; color: #94a3b8;">
        <p>&copy; 2026 Pinspire. All rights reserved.</p>
      </div>
    </div>
  `;

  return sendEmail({ to: email, subject, text, html });
}

async function sendLoginNotificationEmail(email, name, userAgent) {
  const subject = 'Pinspire Alert: New sign-in detected 🔐';
  const text = `Hi ${name},\n\nA new sign-in was detected on your Pinspire account.\n\nTime: ${new Date().toLocaleString()}\nDevice: ${userAgent}\n\nIf this wasn't you, please change your password immediately.\n\nBest regards,\nThe Pinspire Team`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h1 style="color: #d946ef; margin: 0; font-size: 32px; font-weight: 700; tracking-tight">Pinspire</h1>
        <p style="color: #64748b; margin: 4px 0 0 0; font-size: 14px;">Security Alert</p>
      </div>
      <div style="color: #334155; line-height: 1.6; font-size: 16px;">
        <p>Hi <strong>${name}</strong>,</p>
        <p>This is a quick security notification that a new sign-in was detected on your Pinspire account.</p>
        <div style="background-color: #f8fafc; border-radius: 12px; padding: 20px; margin: 24px 0; border: 1px solid #f1f5f9;">
          <p style="margin: 0 0 8px 0; font-weight: 600; color: #1e293b;">Sign-in Details:</p>
          <p style="margin: 0 0 6px 0; font-size: 14px; color: #475569;"><strong>Time:</strong> ${new Date().toLocaleString()}</p>
          <p style="margin: 0; font-size: 14px; color: #475569;"><strong>Device/Browser:</strong> ${userAgent}</p>
        </div>
        <p>If this was you, you can safely ignore this email. If you did not perform this login, we highly recommend changing your password immediately to secure your account.</p>
        <p>Best regards,<br/>The Pinspire Team</p>
      </div>
      <div style="border-top: 1px solid #e2e8f0; padding-top: 16px; margin-top: 32px; text-align: center; font-size: 12px; color: #94a3b8;">
        <p>&copy; 2026 Pinspire. All rights reserved.</p>
      </div>
    </div>
  `;

  return sendEmail({ to: email, subject, text, html });
}

module.exports = {
  sendWelcomeEmail,
  sendLoginNotificationEmail,
};
