import { z } from 'zod';

/* ------------------------------------------------------------------ */
/* Sauvegardes automatiques                                            */
/* ------------------------------------------------------------------ */

const AUTO_BACKUP_KEEP_MAX = 60;

/** Réglages propres à cet ordinateur : jamais inclus dans une sauvegarde (le dossier n'existerait pas ailleurs). */
export const autoBackupConfigSchema = z.object({
  enabled: z.boolean(),
  /** Dossier choisi ; null : dossier par défaut, à côté de la base. */
  dir: z.string().trim().min(1).max(500).nullable(),
  /** Nombre de copies conservées. */
  keep: z.number().int().min(1).max(AUTO_BACKUP_KEEP_MAX),
});
export type AutoBackupConfig = z.infer<typeof autoBackupConfigSchema>;

export const DEFAULT_AUTO_BACKUP: Readonly<AutoBackupConfig> = { enabled: true, dir: null, keep: 7 };

export interface BackupFile {
  name: string;
  /** Date d'écriture (ISO). */
  savedAt: string;
  size: number;
  /** Candidatures contenues ; null si le fichier est illisible. */
  applications: number | null;
  /** Ordinateur qui a fait la copie, quand ce n'est pas celui-ci. */
  device: string | null;
}

/** Ordinateur qui a écrit une copie, et la copie venue d'ailleurs sur laquelle ses données reposent. */
export const copyOriginSchema = z.object({
  id: z.string().max(64),
  /** Écrit par un autre ordinateur, montré tel quel : sans caractères invisibles ni d'inversion de sens, et court. */
  name: z.string().transform((name) => name.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, 64)),
  /** Empreinte des données reprises d'un autre ordinateur ; null s'il n'en a jamais repris. */
  basedOn: z.string().max(128).nullable(),
});
export type CopyOrigin = z.infer<typeof copyOriginSchema>;

/** Copie plus récente que les données d'ici, faite sur un autre ordinateur qui partage le dossier. */
export interface SyncOffer {
  name: string;
  /** Nom de l'autre ordinateur. */
  device: string;
  savedAt: string;
  applications: number;
  /** Les données d'ici ont aussi changé de leur côté : les reprendre remplacerait ces changements. */
  conflict: boolean;
}

/** Dossier synchronisé détecté sur cet ordinateur (OneDrive, Dropbox…). */
export interface FolderSuggestion {
  label: string;
  path: string;
}

export interface AutoBackupStatus extends AutoBackupConfig {
  /** Dossier réellement utilisé ; null si aucun n'est disponible (base en mémoire, démonstration). */
  folder: string | null;
  defaultFolder: string | null;
  files: BackupFile[];
  lastError: string | null;
  suggestions: FolderSuggestion[];
}

/* ------------------------------------------------------------------ */
/* Notifications et lancement                                          */
/* ------------------------------------------------------------------ */

export const notificationConfigSchema = z.object({
  enabled: z.boolean(),
  /** Heure du récapitulatif du matin (0-23). */
  hour: z.number().int().min(0).max(23),
  /** Rappel une heure avant un entretien ou un appel prévu à une heure précise. */
  beforeInterview: z.boolean(),
});
export type NotificationConfig = z.infer<typeof notificationConfigSchema>;

export const DEFAULT_NOTIFICATIONS: Readonly<NotificationConfig> = { enabled: true, hour: 9, beforeInterview: true };

export interface SystemStatus {
  /** Fichier de la base, pour savoir où sont les données. */
  dataFile: string;
  /** Exécutable autonome (sinon : lancé depuis le code source). */
  packaged: boolean;
  notifications: NotificationConfig & { supported: boolean };
  /** Lancement à l'ouverture de session : possible seulement pour l'exécutable. */
  autostart: { available: boolean; enabled: boolean };
  /** L'application peut être arrêtée depuis l'interface (exécutable lancé en arrière-plan). */
  canQuit: boolean;
  /** Un journal des erreurs est tenu (pas en démonstration). */
  errorLog: boolean;
  version: string;
}

/* ------------------------------------------------------------------ */
/* Mises à jour                                                        */
/* ------------------------------------------------------------------ */

export const updateConfigSchema = z.object({ enabled: z.boolean() });
export type UpdateConfig = z.infer<typeof updateConfigSchema>;

export interface ReleaseInfo {
  version: string;
  /** Page de la version sur GitHub, avec ses fichiers à télécharger. */
  url: string;
  publishedAt: string | null;
}

export interface UpdateStatus {
  current: string;
  /** Vérification automatique, une fois par semaine. */
  enabled: boolean;
  checkedAt: string | null;
  latest: ReleaseInfo | null;
  /** Une version plus récente que celle-ci est publiée. */
  available: boolean;
  /** La dernière vérification a échoué (pas de réseau…). */
  failed: boolean;
  /** La nouvelle version peut être installée d'ici (exécutable d'un système pour lequel elle est publiée). */
  installable: boolean;
}

/* ------------------------------------------------------------------ */
/* Extension de navigateur                                             */
/* ------------------------------------------------------------------ */

export interface ExtensionStatus {
  /** Dernier contact de l'extension avec l'application ; null si elle n'a jamais été utilisée. */
  lastSeenAt: string | null;
  /** Archive de l'extension servie par l'application (absente en développement tant que rien n'est construit). */
  downloadUrl: string;
}
