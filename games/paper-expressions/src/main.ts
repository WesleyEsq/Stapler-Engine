import { EngineApp, validateGameManifest } from '@stapler/engine';
import rawManifest from '../game.manifest.json';
import './style.css';

async function bootstrap(): Promise<void> {
  const viewportEl = document.getElementById('viewport');
  if (!viewportEl) {
    throw new Error('Missing #viewport element');
  }

  const app = new EngineApp({
    container: viewportEl,
    manifest: validateGameManifest(rawManifest),
    enableDevHud: true,
    devHudTitle: 'Paper expressions — Dev HUD',
  });

  await app.start();
}

bootstrap().catch((err) => {
  console.error('[Paper expressions] Bootstrap failed:', err);
});
