// Service d'envoi d'emails pluggable. Sans configuration SMTP, les emails
// (réinitialisation, vérification) sont écrits dans la console (mode
// développement) plutôt que réellement envoyés.

function smtpConfigure() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

async function creerTransport() {
  const nodemailer = require('nodemailer');
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_PORT === '465',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

async function envoyerEmailReinitialisation(email, lien) {
  if (process.env.NODE_ENV === 'test') {
    return { envoye: false, test: true };
  }
  if (!smtpConfigure()) {
    console.log(`[DEV] Lien de réinitialisation pour ${email} : ${lien}`);
    return { envoye: false, dev: true };
  }

  try {
    const transport = await creerTransport();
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

async function envoyerCodeVerification(email, code) {
  if (process.env.NODE_ENV === 'test') {
    return { envoye: false, test: true };
  }
  if (!smtpConfigure()) {
    console.log(`[DEV] Code de vérification pour ${email} : ${code}`);
    return { envoye: false, dev: true };
  }

  try {
    const transport = await creerTransport();
    await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: email,
      subject: 'Code de vérification — Succès Concours',
      text: `Ton code de vérification est : ${code}\n\nCe code expire dans 10 minutes.`,
    });
    return { envoye: true };
  } catch (err) {
    console.error("Erreur d'envoi d'email :", err);
    return { envoye: false };
  }
}

module.exports = { envoyerEmailReinitialisation, envoyerCodeVerification };
