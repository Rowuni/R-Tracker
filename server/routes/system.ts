import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { searchProfileSchema } from '../../shared/profile';
import { backupSchema, settingsSchema } from '../../shared/schema';
import { autoBackupUpdateSchema, experimentalCodeSchema, notificationConfigSchema, uninstallRequestSchema, updateConfigSchema, type ExtensionStatus } from '../../shared/system';
import { demoBackup } from '../demo';
import type { Auth } from '../auth';
import type { Desktop } from '../desktop';
import { RuleError } from '../errors';
import { idOf, respond, sendData } from '../http';
import type { EventsRepo } from '../repos/events-repo';
import type { ProfileRepo } from '../repos/profile-repo';
import type { SettingsRepo } from '../repos/settings-repo';
import type { ApplicationsService } from '../services/applications-service';
import type { Services } from '../services';
import type { BackupService } from '../services/backup-service';
import { extensionLastSeen } from './extension';

export function eventsRouter(events: EventsRepo, service: ApplicationsService): Router {
  const router = Router();
  router.get('/', respond(() => events.findAll()));
  router.delete('/:id', respond((req) => {
    service.removeEvent(idOf(req));
    return { deleted: true };
  }));
  return router;
}

export function settingsRouter(settings: SettingsRepo): Router {
  const router = Router();
  router.get('/', respond(() => settings.get()));
  router.put('/', respond((req) => settings.set(settingsSchema.partial().parse(req.body))));
  return router;
}

export function profileRouter(profile: ProfileRepo): Router {
  const router = Router();
  router.get('/', respond(() => profile.get()));
  router.put('/', respond((req) => profile.set(searchProfileSchema.parse(req.body))));
  return router;
}

const resetSchema = z.object({ confirm: z.literal('SUPPRIMER') });

const restoreFileSchema = z.object({ name: z.string().min(1).max(100) });
const dismissSchema = restoreFileSchema.extend({ savedAt: z.string().max(40).optional() });

export function backupRouter(backup: BackupService, settings: SettingsRepo, desktop: Desktop): Router {
  const { autoBackup } = desktop;
  const router = Router();
  router.get('/', respond(() => backup.export()));
  router.post('/restore', respond((req) => {
    const content = backupSchema.parse(req.body);
    autoBackup.snapshot();
    return backup.restore(content);
  }));
  router.post('/reset', respond((req) => {
    resetSchema.parse(req.body);
    autoBackup.snapshot();
    backup.reset();
    return { reset: true };
  }));
  router.get('/auto', respond(() => autoBackup.status()));
  router.put('/auto', respond((req) => autoBackup.configure(autoBackupUpdateSchema.parse(req.body))));
  router.post('/auto/run', respond(() => ({ unchanged: autoBackup.saveNow().unchanged, status: autoBackup.status() })));
  router.post('/auto/restore', respond((req) => autoBackup.restoreFile(restoreFileSchema.parse(req.body).name)));
  router.get('/auto/sync', respond(() => ({ offer: autoBackup.offer() })));
  router.post('/auto/sync/dismiss', respond((req) => {
    const { name, savedAt } = dismissSchema.parse(req.body);
    autoBackup.dismiss(name, savedAt);
    return { offer: autoBackup.offer() };
  }));
  router.post('/auto/open', respond(() => {
    desktop.openBackupFolder();
    return { opened: true };
  }));
  router.get('/sample', respond(() => ({ active: backup.sampleActive() })));
  router.post('/sample', respond(() => backup.loadSample(demoBackup(new Date(), settings.get().language))));
  router.post('/sample/tour', respond(() => backup.loadTourSample(demoBackup(new Date(), settings.get().language))));
  router.delete('/sample/tour', respond(() => ({ removed: backup.removeTourSample() })));
  router.delete('/sample', respond(() => {
    backup.clearSample();
    return { active: false };
  }));
  return router;
}

const enabledSchema = z.object({ enabled: z.boolean() });

const EXTENSION_ARCHIVE = 'r-tracker-extension.zip';

export function systemRouter(desktop: Desktop, services: Services, auth: Auth): Router {
  const router = Router();
  router.get('/updates', respond(() => desktop.updates.status()));
  router.put('/updates', respond((req) => desktop.updates.configure(updateConfigSchema.partial().parse(req.body))));
  router.post('/updates/check', respond(() => desktop.updates.check(true)));
  // Répondre avant de redémarrer : l'interface attend la nouvelle version.
  const thenRestart = (install: (req: Request) => Promise<{ version: string }>): RequestHandler => async (req, res) => {
    sendData(res, await install(req));
    res.on('finish', () => setTimeout(() => desktop.restart?.(), 100));
  };
  router.post('/updates/install', thenRestart(() => desktop.installUpdate()));
  router.get('/experimental', respond(() => desktop.experimental.status()));
  router.post('/experimental/find', respond(async (req) => {
    const { version } = await desktop.experimental.find(experimentalCodeSchema.parse(req.body).code);
    return { version };
  }));
  router.post('/experimental/install', thenRestart((req) => desktop.installExperimental(experimentalCodeSchema.parse(req.body).code)));
  router.post('/experimental/leave', thenRestart(() => desktop.leaveExperimental()));
  const extension = (): ExtensionStatus => ({ lastSeenAt: extensionLastSeen(services), downloadUrl: `/${EXTENSION_ARCHIVE}`, pairingCode: auth.pairingCode() });
  router.get('/extension', respond(extension));
  router.post('/extension/pairing', respond(() => {
    auth.renewPairingCode();
    return extension();
  }));
  router.get('/', respond(() => desktop.status()));
  router.put('/notifications', respond((req) => {
    desktop.notifier.configure(notificationConfigSchema.partial().parse(req.body));
    return desktop.status();
  }));
  router.post('/notifications/test', respond(async () => ({ sent: await desktop.notifier.test() })));
  router.put('/autostart', respond((req) => {
    desktop.setAutostart(enabledSchema.parse(req.body).enabled);
    return desktop.status();
  }));
  router.put('/keep-running', respond((req) => {
    desktop.setKeepRunning(enabledSchema.parse(req.body).enabled);
    return desktop.status();
  }));
  router.post('/log/open', respond(() => {
    desktop.openErrorLog();
    return { opened: true };
  }));
  // Répondre avant d'arrêter : l'interface annonce ce qui se passe. Les données ne partent qu'avec « SUPPRIMER ».
  router.post('/uninstall', (req, res) => {
    const { run, ...started } = desktop.uninstall(uninstallRequestSchema.parse(req.body));
    sendData(res, started);
    res.once('close', () => setTimeout(() => void run().catch((error: unknown) => console.error('[désinstallation]', error)), 100));
  });
  router.post('/quit', (_req, res) => {
    const { quit } = desktop;
    if (!quit) throw new RuleError('L’application ne peut pas être arrêtée d’ici.');
    sendData(res, { quitting: true });
    res.on('finish', () => setTimeout(quit, 100));
  });
  return router;
}
