import { z } from 'zod';

const AUTO_BACKUP_KEEP_MAX = 60;

/** Jamais inclus dans une sauvegarde. */
export const autoBackupConfigSchema = z.object({
  enabled: z.boolean(),
  dir: z.string().trim().min(1).max(500).nullable(),
  keep: z.number().int().min(1).max(AUTO_BACKUP_KEEP_MAX),
});
export type AutoBackupConfig = z.infer<typeof autoBackupConfigSchema>;

/** allowNetwork : confirmation d'un dossier réseau, jamais enregistrée. */
export const autoBackupUpdateSchema = autoBackupConfigSchema.partial().extend({ allowNetwork: z.boolean().optional() });
export type AutoBackupUpdate = z.infer<typeof autoBackupUpdateSchema>;

export const DEFAULT_AUTO_BACKUP: Readonly<AutoBackupConfig> = { enabled: true, dir: null, keep: 7 };

export interface BackupFile {
  name: string;
  savedAt: string;
  size: number;
  applications: number | null;
  device: string | null;
}

export const copyOriginSchema = z.object({
  id: z.string().max(64),
  /** Vient d'un autre ordinateur : ni caractères invisibles ni inversion de sens. */
  name: z.string().transform((name) => name.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, 64)),
  basedOn: z.string().max(128).nullable(),
});
export type CopyOrigin = z.infer<typeof copyOriginSchema>;

export interface SyncOffer {
  name: string;
  device: string;
  savedAt: string;
  applications: number;
  conflict: boolean;
}

export interface FolderSuggestion {
  label: string;
  path: string;
}

export interface AutoBackupStatus extends AutoBackupConfig {
  folder: string | null;
  defaultFolder: string | null;
  files: BackupFile[];
  lastError: string | null;
  suggestions: FolderSuggestion[];
}

export const notificationConfigSchema = z.object({
  enabled: z.boolean(),
  /** Heure du récapitulatif du matin (0-23). */
  hour: z.number().int().min(0).max(23),
  beforeInterview: z.boolean(),
});
export type NotificationConfig = z.infer<typeof notificationConfigSchema>;

export const DEFAULT_NOTIFICATIONS: Readonly<NotificationConfig> = { enabled: true, hour: 9, beforeInterview: true };

/**
 * Comment l'application se retire : son programme de désinstallation (Windows), la corbeille
 * (macOS, fichier AppImage), ou une commande à taper (paquet .deb, qui demande des droits).
 */
export type UninstallMethod = 'uninstaller' | 'trash' | 'package';

export interface UninstallStatus {
  available: boolean;
  method: UninstallMethod | null;
  /** Commande à taper pour retirer le paquet (méthode « package »). */
  command: string | null;
  /** Dossier des données de R-Tracker : base, sauvegardes par défaut, réglages de la fenêtre, journal. */
  dataFolder: string;
  /** Dossier de sauvegarde choisi par l'utilisateur, hors du dossier des données. */
  backupFolder: string | null;
  /** Copies de cet ordinateur dans ce dossier : seules celles-là peuvent être supprimées. */
  backupCopies: number;
}

/** À taper pour supprimer aussi les données, comme pour « Tout supprimer ». */
export const DELETE_DATA_CONFIRMATION = 'SUPPRIMER';

export const uninstallRequestSchema = z.object({
  deleteData: z.boolean(),
  /** Copies de cet ordinateur dans le dossier de sauvegarde choisi ; sans effet si les données sont gardées. */
  deleteBackups: z.boolean().default(false),
  confirm: z.string().max(50).optional(),
});
export type UninstallRequest = z.infer<typeof uninstallRequestSchema>;

export interface UninstallStarted {
  uninstalling: true;
  method: UninstallMethod;
  command: string | null;
}

export interface SystemStatus {
  dataFile: string;
  packaged: boolean;
  notifications: NotificationConfig & { supported: boolean };
  autostart: { available: boolean; enabled: boolean };
  /** Application de bureau : fermer la fenêtre laisse R-Tracker près de l'horloge. */
  keepRunning: { available: boolean; enabled: boolean };
  uninstall: UninstallStatus;
  canQuit: boolean;
  errorLog: boolean;
  version: string;
}

export const updateConfigSchema = z.object({ enabled: z.boolean() });
export type UpdateConfig = z.infer<typeof updateConfigSchema>;

export interface ReleaseInfo {
  version: string;
  url: string;
  publishedAt: string | null;
}

export interface UpdateStatus {
  current: string;
  enabled: boolean;
  checkedAt: string | null;
  latest: ReleaseInfo | null;
  available: boolean;
  failed: boolean;
  installable: boolean;
}

/** Version d'essai, donnée par un code. */
export interface ExperimentalStatus {
  /** Faux là où l'application ne sait pas s'installer elle-même. */
  available: boolean;
  current: string;
  /** La version en cours est une version expérimentale. */
  active: boolean;
  /** Son code est retenu : inutile de le retaper pour chercher la suivante. */
  remembered: boolean;
}

export const experimentalCodeSchema = z.object({ code: z.string().trim().min(1).max(100).optional() });

export interface ExtensionStatus {
  lastSeenAt: string | null;
  downloadUrl: string;
  /** À copier dans l'extension, une fois par navigateur. */
  pairingCode: string;
}
