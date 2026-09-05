// Service d'envoi d'emails pluggable. Sans configuration SMTP, le lien de
// réinitialisation est écrit dans la console (mode développement) plutôt
// que réellement envoyé.

function smtpConfigure() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

async function envoyerEmailReinitialisation(email, lien) {
  if (smtpConfigure()) {
    try {
      const nodemailer = require('nodemailer');
      const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_PORT === '465',
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      });
      await transport.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: email,
        subject: 'Réinitialisation de ton mot de passe — Succès Concours',
        text: `Clique sur ce lien pour réinitialiser ton mot de passe : ${lien}\n\nCe lien expire dans 15 minutes.`,
      });
      return { envoye: true };
    } catch (err) {
      console.error("Erreur d'envoi d'email :", err);
      return { envoye: false };
    }
  }

  console.log(`[DEV] Lien de réinitialisation pour ${email} : ${lien}`);
  return { envoye: false, dev: true };
}

module.exports = { envoyerEmailReinitialisation };
