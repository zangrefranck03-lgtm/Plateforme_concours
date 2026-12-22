ALTER TABLE paiements ADD COLUMN IF NOT EXISTS message_preuve TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS paiements_preuve_unique
  ON paiements (md5(message_preuve)) WHERE statut <> 'echoue';
