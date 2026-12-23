/**
 * Sends plain-text mail over SMTP. Returns 'sent', or 'not_configured' when
 * SMTP_HOST or a recipient is missing. Throws if the SMTP server refuses.
 */
function createMailer(config) {
  let transport;
  return async function send({ subject, text, replyTo }) {
    if (!config.smtp || !config.notifyEmail) return 'not_configured';
    if (!transport) {
      // Loaded only when email is switched on
      const nodemailer = require('nodemailer');
      const { host, port, user, pass } = config.smtp;
      transport = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        requireTLS: port !== 465 && !!user, // never send a password unencrypted
        auth: user ? { user, pass } : undefined,
        connectionTimeout: 10_000,
        socketTimeout: 20_000,
      });
    }
    await transport.sendMail({ from: config.smtp.from, to: config.notifyEmail, replyTo, subject, text });
    return 'sent';
  };
}

module.exports = { createMailer };
