import * as THREE from 'three';
import type {
  EngineMode,
  FacingDirection,
  GameManifest,
  UserSettings,
  Vec2,
} from '../types/contracts';
import { AssetManager } from './AssetManager';
import { EventBus } from './EventBus';
import { GameState } from './GameState';
import { ModeFsm, clampSimulationDt } from './ModeFsm';
import { SceneManager, type SceneBuiltHook, type SceneSpawnRequest } from './SceneManager';
import { AudioManager } from '../audio/AudioManager';
import { DialogueRunner } from '../dialogue/DialogueRunner';
import { I18nStore } from '../dialogue/I18nStore';
import {
  extractScriptAssets,
  parseDialogueScript,
  type DialogueStatement,
} from '../dialogue/ScriptParser';
import {
  SaveManager,
  createDefaultSettings,
  type SaveStorageAdapter,
} from '../persistence/SaveManager';
import { PaperSprite, computeSpriteCellAspect } from '../render/PaperSprite';
import { PropLoader } from '../render/PropLoader';
import { SvgTextureLoader } from '../render/SvgTextureLoader';
import { ViewportManager } from '../render/ViewportManager';
import { FarmGridRenderer } from '../render/FarmGridRenderer';
import {
  FarmSimulation,
  canHoverTargetTile,
  getTileActionReach,
  isTileWithinReach,
} from '../simulation/FarmSimulation';
import { UIOverlay } from '../ui/UIOverlay';
import type { InteractableTarget, TriggerFiredEvent } from '../navigation/InteractionSystem';

export interface EngineFrameStats {
  x: number;
  z: number;
  facing: FacingDirection;
  fps: number;
  mode: EngineMode;
  environmentId: string;
}

export interface EngineAppOptions {
  container: HTMLElement;
  manifest: GameManifest;
  storageAdapter?: SaveStorageAdapter;
  /** @deprecated Use declarative Tiled objects/primitives instead for portability. */
  onSceneBuilt?: SceneBuiltHook;
  onStatsTick?: (stats: EngineFrameStats) => void;
  backgroundColor?: string;
  enableDevHud?: boolean;
  devHudTitle?: string;
}

/**
 * Top-level reusable Stapler Engine runtime. Bootstraps purely from a typed
 * `GameManifest`, orchestrating the `ModeFsm`, `SceneManager`, `DialogueRunner`,
 * `I18nStore`, `AudioManager`, `SaveManager`, and responsive HTML/CSS `UIOverlay`.
 */
export class EngineApp {
  readonly bus = new EventBus();
  readonly assets = new AssetManager();
  readonly state: GameState;
  readonly fsm: ModeFsm;
  readonly i18n: I18nStore;
  readonly audio: AudioManager;
  readonly saves: SaveManager;
  readonly viewport: ViewportManager;
  readonly threeScene = new THREE.Scene();

  private readonly container: HTMLElement;
  private readonly manifest: GameManifest;
  private readonly svgLoader: SvgTextureLoader;
  private readonly propLoader: PropLoader;
  private readonly onSceneBuilt?: SceneBuiltHook;
  private readonly onStatsTick?: (stats: EngineFrameStats) => void;
  private readonly enableDevHud: boolean;
  private readonly devHudTitle?: string;

  private playerSprite: PaperSprite | null = null;
  private sceneManager: SceneManager | null = null;
  private dialogueRunner: DialogueRunner | null = null;
  private ui: UIOverlay | null = null;
  private simulation: FarmSimulation | null = null;
  private farmGridRenderer: FarmGridRenderer | null = null;

  private readonly scriptCache = new Map<string, DialogueStatement[]>();
  private readonly preloadedImageUrls = new Set<string>();
  private settings: UserSettings;
  private activeDialogueNpcId: string | null = null;
  private activeDialogueScriptId: string | null = null;
  private activeVnFallback: { environmentId: string; spawnId?: string } | null = null;
  private pauseReturnMode: 'EXPLORE' | 'DIALOGUE' = 'EXPLORE';
  private bgmBeforePause: string | null = null;
  private lastNearestTarget: InteractableTarget | null = null;
  private pendingAsyncAction = false;
  private zoneDrag: {
    startCol: number;
    startRow: number;
    endCol: number;
    endRow: number;
    mode: 'add' | 'remove';
  } | null = null;

  private rafId: number | null = null;
  private lastTime = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fpsDisplay = 60;
  private lastHudClockHalfSec = -1;
  private disposed = false;

  constructor(options: EngineAppOptions) {
    this.container = options.container;
    this.manifest = options.manifest;
    this.onSceneBuilt = options.onSceneBuilt;
    this.onStatsTick = options.onStatsTick;
    this.enableDevHud = options.enableDevHud ?? false;
    this.devHudTitle = options.devHudTitle;

    this.state = new GameState(this.bus);
    this.fsm = new ModeFsm(this.bus, 'BOOT');
    this.i18n = new I18nStore(this.manifest.defaultLocale);
    this.settings = createDefaultSettings(this.manifest.defaultLocale);

    this.audio = new AudioManager({
      tracks: this.manifest.audio,
      maxConcurrentSfx: this.manifest.maxConcurrentSfx,
    });

    this.saves = new SaveManager({
      gameId: this.manifest.gameId,
      defaultLocale: this.manifest.defaultLocale,
      maxSaveSlots: this.manifest.maxSaveSlots ?? 10,
      enableAutosave: this.manifest.enableAutosave ?? true,
      adapter: options.storageAdapter,
    });

    this.viewport = new ViewportManager({
      container: options.container,
      maxDpr: this.manifest.engineConfig?.maxDpr ?? 2,
    });

    this.threeScene.background = new THREE.Color(options.backgroundColor ?? '#232631');
    this.svgLoader = new SvgTextureLoader(this.assets);
    this.propLoader = new PropLoader(this.assets);
    if (this.manifest.simulation) {
      this.simulation = new FarmSimulation(this.manifest.simulation);
    }
  }

  getMode(): EngineMode {
    return this.fsm.getMode();
  }

  getSettings(): UserSettings {
    return { ...this.settings };
  }

  async start(): Promise<void> {
    // 1. Load saved settings & locale bundles
    this.settings = await this.saves.loadSettings();
    this.audio.applySettings(this.settings);

    if (this.manifest.locales) {
      await Promise.all(
        Object.entries(this.manifest.locales).map(async ([code, url]) => {
          try {
            await this.i18n.loadLocale(code, url);
          } catch (err) {
            console.warn(`[EngineApp] Failed to load locale "${code}":`, err);
          }
        }),
      );
    }
    if (!this.i18n.setLocale(this.settings.language)) {
      this.i18n.setLocale(this.manifest.defaultLocale);
      this.settings.language = this.i18n.getActiveLocale();
    }

    // 2. Build persistent protagonist sprite
    const playerSpec = this.manifest.sprites[this.manifest.playerSpriteId];
    if (!playerSpec) {
      throw new Error(`Missing playerSpriteId "${this.manifest.playerSpriteId}" in GameManifest.`);
    }
    const playerUrl = playerSpec.pngUrl ?? playerSpec.svgUrl;
    if (!playerUrl) {
      throw new Error(`Sprite "${playerSpec.id}" is missing pngUrl or svgUrl.`);
    }
    const playerTex = await this.svgLoader.load(playerUrl, {
      width: playerSpec.renderWidth,
      height: playerSpec.renderHeight,
      scope: 'persistent',
      pixelArt: playerSpec.pixelArt,
    });
    this.playerSprite = new PaperSprite({
      texture: playerTex,
      worldHeight: playerSpec.worldHeight,
      aspectRatio: computeSpriteCellAspect(
        playerSpec.renderWidth,
        playerSpec.renderHeight,
        playerSpec.columns,
        playerSpec.rows,
      ),
      alphaTest: 0.5,
      groundOffset: playerSpec.groundOffset ?? 0.06,
      columns: playerSpec.columns,
      rows: playerSpec.rows,
      animations: playerSpec.animations,
    });
    this.threeScene.add(this.playerSprite.root);
    this.assets.registerObject3D(this.playerSprite.root, 'persistent');

    // 3. Wire UIOverlay & DialogueRunner
    this.ui = new UIOverlay({
      container: this.container,
      i18n: this.i18n,
      supportedLocales: this.manifest.supportedLocales,
      slotIds: this.saves.getSlotIds(),
      portraits: this.manifest.portraits,
      cgs: this.manifest.cgs,
      theme: this.manifest.uiTheme,
      devHud: this.enableDevHud
        ? {
            title: this.devHudTitle,
            callbacks: {
              onTogglePause: () => {
                const mode = this.getMode();
                if (mode === 'EXPLORE' || mode === 'DIALOGUE') {
                  void this.openPauseMenu();
                } else if (mode === 'PAUSED') {
                  this.resumeFromPause();
                }
              },
              onToggleLighting: () => this.toggleDynamicLighting(),
              onToggleCameraFollow: () => this.toggleCameraFollow(),
              onToggleCameraLight: () => this.toggleCameraLight(),
              onToggleDebug: () => this.toggleDebugOverlay(),
            },
          }
        : undefined,
      onDialogueAdvance: () => this.dialogueRunner?.advance(),
      titleScreen: this.manifest.titleScreen
        ? {
            config: this.manifest.titleScreen,
            callbacks: {
              onPressStart: () => {
                void this.audio.unlock();
              },
              onContinue: () => this.continueMostRecentSave(),
              onNewGame: () => this.startNewGame(),
              onLoadSlot: (slotId) => this.loadFromSlot(slotId),
              onEraseSlot: (slotId) => this.eraseSlot(slotId),
              onSettingsChanged: (next) => this.updateSettings(next),
            },
          }
        : undefined,
      splash: this.manifest.splash
        ? {
            config: this.manifest.splash,
            onUnlockRequested: () => {
              void this.audio.unlock();
            },
          }
        : undefined,
      pauseCallbacks: {
        onResume: () => this.resumeFromPause(),
        onSaveSlot: (slotId) => this.saveToSlot(slotId),
        onLoadSlot: (slotId) => this.loadFromSlot(slotId),
        onEraseSlot: (slotId) => this.eraseSlot(slotId),
        onSettingsChanged: (next) => this.updateSettings(next),
        onExit: () => void this.returnToTitle(),
      },
      simulationCallbacks: this.simulation
        ? {
            onSelectTool: (tool) => {
              this.ui?.simulationHud?.notifyPlayerActivity();
              this.selectSimulationTool(tool);
            },
            onSelectSlot: (slotIndex) => {
              this.ui?.simulationHud?.notifyPlayerActivity();
              this.selectSimulationSlot(slotIndex);
            },
            onToggleZoneMode: () => {
              this.ui?.simulationHud?.notifyPlayerActivity();
              this.toggleZoneMode();
            },
            onClickInventorySlot: (slotIndex, button) => {
              this.simulation?.clickInventorySlot(slotIndex, button);
              this.syncSimulationHud();
            },
            onCancelHeldItem: () => {
              this.simulation?.returnHeldItem();
              this.syncSimulationHud();
            },
            onSelectCrop: (cropId) => {
              this.simulation?.setActiveCropId(cropId);
              this.syncSimulationHud();
            },
            onBuySeeds: (cropId, qty) => {
              if (!this.simulation) return;
              const res = this.simulation.buySeeds(cropId, qty);
              if (res.ok) {
                this.ui?.simulationHud?.showToast(
                  `${this.i18n.getUi('toast_bought_seeds', 'Bought seeds')} (-${res.cost}g)`,
                );
              } else if (res.reason === 'inventory_full') {
                this.ui?.simulationHud?.showToast(
                  this.i18n.getUi('toast_inventory_full', 'Bag is full!'),
                );
              } else {
                this.ui?.simulationHud?.showToast(
                  this.i18n.getUi('toast_not_enough_gold', 'Not enough gold!'),
                );
              }
              this.syncSimulationHud();
            },
            onDepositSellBox: (itemId, qty) => {
              if (!this.simulation) return;
              if (this.simulation.depositToSellBox(itemId, qty)) {
                this.ui?.simulationHud?.showToast(
                  this.i18n.getUi('toast_deposited_sellbox', 'Placed in Sell Box'),
                );
              }
              this.syncSimulationHud();
            },
            onWithdrawSellBox: (itemId, qty) => {
              if (!this.simulation) return;
              const hadItems = this.simulation.getSellBoxCount(itemId) > 0;
              if (!this.simulation.withdrawFromSellBox(itemId, qty) && hadItems) {
                this.ui?.simulationHud?.showToast(
                  this.i18n.getUi('toast_inventory_full', 'Bag is full!'),
                );
              }
              this.syncSimulationHud();
            },
            onEndDay: () => {
              this.triggerEndOfDay();
            },
            onTogglePause: () => {
              const mode = this.getMode();
              if (mode === 'EXPLORE' || mode === 'DIALOGUE') {
                void this.openPauseMenu();
              } else if (mode === 'PAUSED') {
                this.resumeFromPause();
              }
            },
            onNewRun: () => {
              if (!this.simulation) return;
              this.zoneDrag = null;
              this.simulation.reset();
              const active = this.sceneManager?.getActive();
              if (active) {
                const parsed = active.builtMap.parsed;
                if (parsed.farmableTiles) {
                  this.simulation.bindFarmableGrid(parsed.width, parsed.height, parsed.farmableTiles);
                }
                if (parsed.initialWeeds) {
                  this.simulation.bindInitialWeeds(parsed.width, parsed.height, parsed.initialWeeds);
                }
                if (parsed.initialObstacles) {
                  this.simulation.bindInitialObstacles(parsed.width, parsed.height, parsed.initialObstacles);
                }
                this.syncAllTileObstaclesToNavGrid(active);
              }
              this.farmGridRenderer?.setZonePreview(null, 'add', this.simulation.grid);
              this.farmGridRenderer?.sync(this.simulation.grid);
              this.syncSimulationHud();
              this.refreshSimulationMoverLock();
            },
            onModalChanged: () => {
              this.refreshSimulationMoverLock();
              this.syncSimulationHud();
            },
          }
        : undefined,
    });
    this.ui.setEngineState(this.fsm.getMode(), this.state.environmentId);
    this.bus.on('mode:changed', ({ to }) => {
      this.ui?.setEngineState(to, this.state.environmentId);
    });
    this.bus.on('scene:loaded', ({ environmentId }) => {
      this.ui?.setEngineState(this.fsm.getMode(), environmentId);
    });

    this.dialogueRunner = new DialogueRunner(this.state, {
      onStateChanged: (snap) => this.ui?.dialogue.render(snap),
      onSfx: (soundId) => void this.audio.playSfx(soundId),
      onVoice: (voiceId) => void this.audio.playVoice(voiceId),
      onBgm: ({ trackId, fadeSec }) => {
        if (trackId === null) {
          this.audio.stopBgm();
        } else {
          void this.audio.playBgm(trackId, fadeSec);
        }
      },
      onComplete: ({ transition }) => {
        const npcId = this.activeDialogueNpcId;
        const scriptId = this.activeDialogueScriptId;
        const vnFallback = this.activeVnFallback;
        this.activeDialogueNpcId = null;
        this.activeDialogueScriptId = null;
        this.activeVnFallback = null;
        this.audio.stopVoice();

        if (npcId) {
          this.sceneManager?.getActive()?.npcController.endInteraction(npcId);
        }
        if (scriptId) {
          this.bus.emit('dialogue:ended', { scriptId });
        }

        if (transition) {
          void this.transitionToEnvironment(transition.environmentId, {
            spawnId: transition.spawnId,
            facing: transition.facing,
          });
        } else if (vnFallback) {
          void this.transitionToEnvironment(vnFallback.environmentId, {
            spawnId: vnFallback.spawnId,
          });
        } else if (this.fsm.getMode() === 'DIALOGUE') {
          this.fsm.transition('EXPLORE');
          this.sceneManager?.getActive()?.mover.setEnabled(true, { interactCooldownSec: 0.25 });
        }
      },
    });

    // 4. Wire SceneManager
    this.sceneManager = new SceneManager({
      threeScene: this.threeScene,
      domElement: this.viewport.renderer.domElement,
      manifest: this.manifest,
      assets: this.assets,
      svgLoader: this.svgLoader,
      propLoader: this.propLoader,
      playerSprite: this.playerSprite,
      engineConfig: this.manifest.engineConfig,
      onSceneBuilt: this.onSceneBuilt,
      onNearestInteractableChanged: (target) => {
        this.lastNearestTarget = target;
        this.refreshInteractPrompt();
      },
      onFloorHover: (tile) => this.handleFloorHover(tile),
      onFloorPointerDown: (tile, button, playerPos) =>
        this.handleFloorPointerDown(tile, button, playerPos),
      onFloorPointerUp: (tile, button) => this.handleFloorPointerUp(tile, button),
      onFloorClick: (tile, playerPos) => this.handleFloorClick(tile, playerPos),
      onSpaceFallback: (playerPos, facingVec) => this.handleSpaceFallback(playerPos, facingVec),
      onTriggerFired: (evt, sourceNpcId) => this.handleTriggerFired(evt, sourceNpcId),
    });

    window.addEventListener('keydown', this.onGlobalKeyDown);
    this.viewport.renderer.domElement.addEventListener('wheel', this.onCanvasWheel, {
      passive: true,
    });

    // 5. Show optional boot splash while preloading title BGM & initial scene
    if (this.ui.splash) {
      this.ui.splash.open();
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    }

    const preloadBgmPromise = this.manifest.titleScreen?.bgmId
      ? this.audio.preloadTrack(this.manifest.titleScreen.bgmId)
      : Promise.resolve();

    if (this.manifest.titleScreen) {
      await Promise.all([this.enterTitleScreen(), preloadBgmPromise]);
    } else {
      await Promise.all([
        this.transitionToEnvironment(this.manifest.initialEnvironmentId, {
          spawnId: this.manifest.initialSpawnId,
        }),
        preloadBgmPromise,
      ]);
    }

    this.ui.splash?.setReady(true);

    if (this.rafId === null) {
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  async enterTitleScreen(options: { skipPressStart?: boolean } = {}): Promise<void> {
    const titleCfg = this.manifest.titleScreen;
    if (!titleCfg || !this.ui || !this.sceneManager) return;

    this.ui.pauseMenu.close();
    this.ui.simulationHud?.setVisible(false);
    this.ui.setInteractPrompt(null);
    this.dialogueRunner?.stop();
    this.activeDialogueNpcId = null;
    this.activeDialogueScriptId = null;
    this.activeVnFallback = null;
    this.lastNearestTarget = null;
    this.bgmBeforePause = null;

    if (titleCfg.backdrop === 'scene' && titleCfg.sceneEnvironmentId) {
      this.fsm.transition('LOADING');
      const active = await this.sceneManager.loadEnvironment(titleCfg.sceneEnvironmentId, {});
      active.mover.setEnabled(false, { snapToIdle: true });
      if (this.playerSprite) {
        this.playerSprite.root.visible = false;
      }
      await this.attachFarmGridRenderer(active);
      if (
        active.envConfig.camera &&
        (titleCfg.cameraOffset || titleCfg.lookAtOffset || titleCfg.cameraFov !== undefined)
      ) {
        active.fixedCamera.applyConfig({
          ...active.envConfig.camera,
          ...(titleCfg.cameraOffset ? { offset: titleCfg.cameraOffset } : {}),
          ...(titleCfg.lookAtOffset ? { lookAtOffset: titleCfg.lookAtOffset } : {}),
          ...(titleCfg.cameraFov !== undefined ? { fov: titleCfg.cameraFov } : {}),
        });
      }
      const focusX = titleCfg.cameraFocus?.[0] ?? active.builtMap.parsed.width * 0.5;
      const focusZ = titleCfg.cameraFocus?.[1] ?? active.builtMap.parsed.height * 0.5;
      active.fixedCamera.snapTo(focusX, focusZ);
    } else {
      this.sceneManager.unloadCurrent();
      if (this.playerSprite) {
        this.playerSprite.root.visible = false;
      }
    }

    this.fsm.transition('TITLE');
    if (titleCfg.bgmId) {
      void this.audio.playBgm(titleCfg.bgmId, 0.35);
    }
    const saves = await this.saves.listSaves();
    this.ui.titleScreen?.open(this.settings, saves, {
      skipPressStart: options.skipPressStart,
    });
  }

  async startNewGame(): Promise<void> {
    this.ui?.titleScreen?.close();
    this.state.reset();
    this.simulation?.reset();
    this.ui?.simulationHud?.setVisible(true);
    await this.transitionToEnvironment(
      this.manifest.initialEnvironmentId,
      { spawnId: this.manifest.initialSpawnId },
      { skipAutosave: true },
    );
  }

  async continueMostRecentSave(): Promise<void> {
    const saves = await this.saves.listSaves();
    let newestSlot: number | 'autosave' | null = null;
    let newestTs = -1;
    for (const [slotId, data] of saves.entries()) {
      const ts = Date.parse(data.savedAt);
      const score = Number.isFinite(ts) ? ts : 0;
      if (newestSlot === null || score > newestTs) {
        newestSlot = slotId;
        newestTs = score;
      }
    }
    if (newestSlot !== null) {
      await this.loadFromSlot(newestSlot);
    } else {
      await this.startNewGame();
    }
  }

  async returnToTitle(): Promise<void> {
    if (this.manifest.titleScreen) {
      await this.enterTitleScreen({ skipPressStart: true });
    } else {
      this.ui?.pauseMenu.close();
      await this.startNewGame();
    }
  }

  async transitionToEnvironment(
    environmentId: string,
    spawnReq: SceneSpawnRequest = {},
    options: { skipAutosave?: boolean } = {},
  ): Promise<void> {
    if (!this.sceneManager || !this.ui || !this.dialogueRunner) return;

    const envCfg = this.manifest.environments[environmentId];
    if (!envCfg) {
      throw new Error(`Unknown environment "${environmentId}" in GameManifest.`);
    }

    const prevMode = this.fsm.getMode();
    if (prevMode === 'PAUSED') {
      this.ui.pauseMenu.close();
    }
    if (prevMode === 'DIALOGUE') {
      this.dialogueRunner.stop();
    }
    this.activeDialogueNpcId = null;
    this.activeDialogueScriptId = null;
    this.activeVnFallback = null;

    this.sceneManager.getActive()?.mover.setEnabled(false, { snapToIdle: true });
    this.farmGridRenderer = null;
    this.fsm.transition('LOADING');
    this.ui.setInteractPrompt(null);
    this.lastNearestTarget = null;

    const roomTitle = this.i18n.getEnvironmentTitle(envCfg.titleKey);
    if (!this.ui.splash?.isActive()) {
      this.ui.loading.show(`${this.i18n.getUi('loading_prefix', 'Loading')} ${roomTitle}...`);
    }

    if (envCfg.kind === 'vn') {
      if (!envCfg.entryScriptId) {
        throw new Error(`VN environment "${environmentId}" is missing required entryScriptId.`);
      }

      this.sceneManager.unloadCurrent();
      if (this.playerSprite) {
        this.playerSprite.root.visible = false;
      }

      this.state.environmentId = environmentId;
      this.state.environmentTitleKey = envCfg.titleKey;

      if (envCfg.bgmId) {
        void this.audio.playBgm(envCfg.bgmId);
      }

      const statements = await this.loadScript(envCfg.entryScriptId);
      if (statements) {
        await this.preloadScriptAssets(statements);
      }

      this.ui.loading.hide();
      this.fsm.transition('DIALOGUE');

      if (!options.skipAutosave && prevMode !== 'BOOT' && this.saves.enableAutosave) {
        await this.saveToSlot('autosave');
      }

      this.bus.emit('scene:loaded', { environmentId });

      if (statements) {
        this.activeDialogueScriptId = envCfg.entryScriptId;
        this.activeVnFallback = envCfg.nextEnvironmentId
          ? { environmentId: envCfg.nextEnvironmentId, spawnId: envCfg.nextSpawnId }
          : null;
        this.bus.emit('dialogue:started', { scriptId: envCfg.entryScriptId });
        this.dialogueRunner.start(statements);
      } else if (envCfg.nextEnvironmentId) {
        void this.transitionToEnvironment(envCfg.nextEnvironmentId, {
          spawnId: envCfg.nextSpawnId,
        });
      }
      return;
    }

    if (this.playerSprite) {
      this.playerSprite.root.visible = true;
    }

    const active = await this.sceneManager.loadEnvironment(environmentId, spawnReq);
    await this.attachFarmGridRenderer(active);
    this.syncSimulationHud();
    this.viewport.attachCamera(active.fixedCamera.camera);
    this.ui.devHud?.syncState({
      dynamicLighting: active.lighting.isDynamicLightingEnabled(),
      followPlayer: active.fixedCamera.isFollowingPlayer(),
      cameraLight: this.sceneManager.isCameraLightEnabled(),
      debugVisible: this.sceneManager.isDebugVisible(),
    });

    const pos = this.playerSprite!.getPosition();
    this.state.environmentId = environmentId;
    this.state.environmentTitleKey = active.envConfig.titleKey;
    this.state.setPlayerState(pos.x, pos.z, this.playerSprite!.getFacing());

    if (active.envConfig.bgmId) {
      void this.audio.playBgm(active.envConfig.bgmId);
    }

    // Render 1 warm-up frame to compile shaders before revealing the scene
    this.viewport.renderer.render(this.threeScene, active.fixedCamera.camera);

    const shouldPlayEntryScript =
      Boolean(envCfg.entryScriptId) &&
      (!envCfg.entryScriptOnceFlag || this.state.getFlag(envCfg.entryScriptOnceFlag) !== true);

    if (shouldPlayEntryScript && envCfg.entryScriptId) {
      const entryStatements = await this.loadScript(envCfg.entryScriptId);
      if (entryStatements) {
        await this.preloadScriptAssets(entryStatements);
        if (envCfg.entryScriptOnceFlag) {
          this.state.setFlag(envCfg.entryScriptOnceFlag, true);
        }

        this.ui.loading.hide();
        active.mover.setEnabled(false, { snapToIdle: true });
        this.fsm.transition('DIALOGUE');

        if (!options.skipAutosave && prevMode !== 'BOOT' && this.saves.enableAutosave) {
          await this.saveToSlot('autosave');
        }

        this.bus.emit('scene:loaded', { environmentId, spawnId: spawnReq.spawnId });
        this.activeDialogueScriptId = envCfg.entryScriptId;
        this.bus.emit('dialogue:started', { scriptId: envCfg.entryScriptId });
        this.dialogueRunner.start(entryStatements);
        return;
      }
    }

    this.ui.loading.hide();
    this.fsm.transition('EXPLORE');
    this.ui.simulationHud?.notifyPlayerActivity();
    active.mover.setEnabled(true);

    if (!options.skipAutosave && prevMode !== 'BOOT' && this.saves.enableAutosave) {
      await this.saveToSlot('autosave');
    }

    this.bus.emit('scene:loaded', { environmentId, spawnId: spawnReq.spawnId });
  }

  async startDialogue(scriptId: string, npcId?: string): Promise<void> {
    if (!this.dialogueRunner || this.fsm.getMode() !== 'EXPLORE' || this.pendingAsyncAction) return;
    this.pendingAsyncAction = true;
    this.sceneManager?.getActive()?.mover.setEnabled(false, { snapToIdle: true });
    this.ui?.setInteractPrompt(null);
    let started = false;
    try {
      const statements = await this.loadScript(scriptId);
      if (!statements || this.fsm.getMode() !== 'EXPLORE') return;
      await this.preloadScriptAssets(statements);
      if (this.fsm.getMode() !== 'EXPLORE') return;

      this.activeDialogueNpcId = npcId ?? null;
      this.activeDialogueScriptId = scriptId;
      this.fsm.transition('DIALOGUE');
      this.bus.emit('dialogue:started', { scriptId });
      started = true;
      this.dialogueRunner.start(statements);
    } finally {
      this.pendingAsyncAction = false;
      if (!started && this.fsm.getMode() === 'EXPLORE') {
        this.sceneManager?.getActive()?.mover.setEnabled(true);
        this.refreshInteractPrompt();
      }
    }
  }

  async openPauseMenu(): Promise<void> {
    const mode = this.fsm.getMode();
    if (!this.ui || (mode !== 'EXPLORE' && mode !== 'DIALOGUE')) return;
    this.simulation?.returnHeldItem();
    this.pauseReturnMode = mode;
    if (mode === 'EXPLORE') {
      this.sceneManager?.getActive()?.mover.setEnabled(false, { snapToIdle: false });
      this.ui.setInteractPrompt(null);
    }
    this.fsm.transition('PAUSED');
    if (this.manifest.pauseBgmId) {
      this.bgmBeforePause = this.audio.getActiveBgmId();
      void this.audio.playBgm(this.manifest.pauseBgmId, 0.25);
    }
    const saves = await this.saves.listSaves();
    const summary = this.simulation
      ? [
          `${this.i18n.getUi('hud_month', 'Month')} ${this.simulation.getMonth()}`,
          `${this.i18n.getUi('hud_day', 'Day')} ${this.simulation.getDay()}/${this.simulation.config.daysPerMonth}`,
          `${this.simulation.getMoney()}g`,
          ...(this.simulation.isQuotaEnabled()
            ? [`${this.i18n.getUi('hud_quota', 'Quota')}: ${this.simulation.getCurrentQuota()}g`]
            : []),
        ].join(' · ')
      : null;
    this.ui.pauseMenu.open(this.settings, saves, summary);
  }

  resumeFromPause(): void {
    if (!this.ui || this.fsm.getMode() !== 'PAUSED') return;
    this.ui.pauseMenu.close();
    const targetMode = this.pauseReturnMode;
    this.fsm.transition(targetMode);
    if (this.manifest.pauseBgmId && this.bgmBeforePause) {
      const restoreTrack = this.bgmBeforePause;
      this.bgmBeforePause = null;
      void this.audio.playBgm(restoreTrack, 0.35);
    }
    if (targetMode === 'EXPLORE') {
      this.refreshSimulationMoverLock();
      this.refreshInteractPrompt();
    }
  }

  async saveToSlot(slotId: number | 'autosave'): Promise<void> {
    if (this.sceneManager?.getActive() && this.playerSprite) {
      const pos = this.playerSprite.getPosition();
      this.state.setPlayerState(pos.x, pos.z, this.playerSprite.getFacing());
    }
    if (this.simulation) {
      this.state.simulationSnapshot = this.simulation.toSnapshot();
    }
    const payload = this.state.toSaveSlotData(slotId);
    await this.saves.save(slotId, payload);
    this.bus.emit('save:completed', { slotId });

    if (this.ui?.pauseMenu.isOpen()) {
      const saves = await this.saves.listSaves();
      this.ui.pauseMenu.updateSaves(saves);
    }
  }

  async loadFromSlot(slotId: number | 'autosave'): Promise<void> {
    const data = await this.saves.load(slotId);
    if (!data) return;

    this.ui?.titleScreen?.close();
    this.ui?.simulationHud?.setVisible(true);
    this.state.applySaveSlotData(data);
    if (this.simulation && data.simulation) {
      this.simulation.loadSnapshot(data.simulation);
    }
    const position: Vec2 = { x: data.player.x, z: data.player.z };
    await this.transitionToEnvironment(
      data.environmentId,
      { position, facing: data.player.facing },
      { skipAutosave: true },
    );
  }

  async eraseSlot(slotId: number | 'autosave'): Promise<void> {
    await this.saves.erase(slotId);
    if (this.ui?.pauseMenu.isOpen() || this.ui?.titleScreen?.isOpen()) {
      const saves = await this.saves.listSaves();
      this.ui.pauseMenu.updateSaves(saves);
      this.ui.titleScreen?.updateSaves(saves);
    }
  }

  updateSettings(next: UserSettings): void {
    this.settings = { ...next };
    this.audio.applySettings(this.settings);
    this.i18n.setLocale(this.settings.language);
    this.ui?.dialogue.refreshLocale();
    this.refreshInteractPrompt();
    this.syncSimulationHud();
    if (this.ui?.titleScreen?.isOpen()) {
      this.ui.titleScreen.render();
    }
    void this.saves.saveSettings(this.settings);
    this.bus.emit('settings:changed', { ...this.settings });
  }

  // Runtime dev/HUD helper toggles
  toggleDynamicLighting(): boolean {
    const active = this.sceneManager?.getActive();
    if (!active || !this.playerSprite) return true;
    const next = !active.lighting.isDynamicLightingEnabled();
    active.lighting.setDynamicLighting(next);
    this.playerSprite.setFlatLighting(!next);
    for (const s of active.npcSprites) s.setFlatLighting(!next);
    for (const s of active.decorSprites) s.setFlatLighting(!next);
    return next;
  }

  toggleCameraFollow(): boolean {
    const active = this.sceneManager?.getActive();
    if (!active) return true;
    const next = !active.fixedCamera.isFollowingPlayer();
    active.fixedCamera.setFollowPlayer(next);
    return next;
  }

  toggleCameraLight(): boolean {
    if (!this.sceneManager) return false;
    const next = !this.sceneManager.isCameraLightEnabled();
    this.sceneManager.setCameraLightEnabled(next);
    return next;
  }

  toggleDebugOverlay(): boolean {
    if (!this.sceneManager) return false;
    const next = !this.sceneManager.isDebugVisible();
    this.sceneManager.setDebugVisible(next);
    return next;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.onGlobalKeyDown);
    this.viewport.renderer.domElement.removeEventListener('wheel', this.onCanvasWheel);
    this.sceneManager?.unloadCurrent();
    this.ui?.dispose();
    this.audio.dispose();
    this.assets.disposeAll();
    this.viewport.dispose();
    this.bus.clear();
  }

  private handleTriggerFired(evt: TriggerFiredEvent, sourceNpcId?: string): void {
    if (this.fsm.getMode() !== 'EXPLORE' || this.pendingAsyncAction) return;
    this.bus.emit('trigger:fired', evt);

    const active = this.sceneManager?.getActive();
    const resolvedNpcId =
      sourceNpcId ?? (active?.npcController.getNpcPosition(evt.id) ? evt.id : undefined);

    if (evt.action && this.simulation && this.ui?.simulationHud) {
      if (evt.action === 'sell_box') {
        this.ui.simulationHud.openSellBoxModal();
        return;
      }
      if (evt.action === 'sleep') {
        this.triggerEndOfDay();
        return;
      }
      if (evt.action === 'market') {
        this.ui.simulationHud.openMarketModal();
        return;
      }
    }

    if (evt.scriptId) {
      void this.startDialogue(evt.scriptId, resolvedNpcId);
      return;
    }

    if (evt.targetEnv) {
      void this.transitionToEnvironment(evt.targetEnv, {
        spawnId: evt.targetSpawnId,
        facing: evt.facing,
      });
    }
  }

  private async loadScript(scriptId: string): Promise<DialogueStatement[] | null> {
    const cached = this.scriptCache.get(scriptId);
    if (cached) return cached;

    const url = this.manifest.scripts?.[scriptId];
    if (!url) {
      console.warn(`[EngineApp] Script "${scriptId}" is not registered in manifest.scripts.`);
      return null;
    }
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`[EngineApp] Failed to fetch script "${scriptId}" from "${url}" (${res.status}).`);
      return null;
    }
    const source = await res.text();
    const parsed = parseDialogueScript(source);
    this.scriptCache.set(scriptId, parsed);
    return parsed;
  }

  private async preloadScriptAssets(statements: readonly DialogueStatement[]): Promise<void> {
    if (typeof Image === 'undefined') return;
    const refs = extractScriptAssets(statements);
    const urls = new Set<string>();

    for (const { character, pose } of refs.portraits) {
      const url =
        this.manifest.portraits?.[character]?.[pose] ??
        this.manifest.portraits?.[character]?.default;
      if (url) urls.add(url);
    }

    for (const cgId of refs.cgIds) {
      const entry = this.manifest.cgs?.[cgId];
      const url = typeof entry === 'string' ? entry : entry?.url;
      if (url) urls.add(url);
    }

    await Promise.all(Array.from(urls).map((url) => this.preloadImage(url)));
  }

  private preloadImage(url: string): Promise<void> {
    if (this.preloadedImageUrls.has(url) || typeof Image === 'undefined') {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const img = new Image();
      let settled = false;
      const done = (ok: boolean): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ok) this.preloadedImageUrls.add(url);
        resolve();
      };
      const timer = setTimeout(() => done(false), 2500);
      img.onload = () => done(true);
      img.onerror = () => done(false);
      img.src = url;
    });
  }

  private refreshInteractPrompt(): void {
    if (!this.ui) return;
    if (this.fsm.getMode() !== 'EXPLORE' || !this.lastNearestTarget) {
      this.ui.setInteractPrompt(null);
      return;
    }
    const labelKey = this.lastNearestTarget.label ?? this.lastNearestTarget.id;
    const label = this.i18n.getUi(labelKey, labelKey);
    const actionPrefix = this.i18n.getUi('interact_prompt_prefix', 'Space / Click —');
    this.ui.setInteractPrompt(`${actionPrefix} ${label}`);
  }

  private readonly onGlobalKeyDown = (e: KeyboardEvent): void => {
    if (this.ui?.splash?.isShowing()) {
      if (!e.repeat && this.ui.splash.handleKeyDown()) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      return;
    }

    const mode = this.fsm.getMode();

    if (mode === 'TITLE' && !e.repeat) {
      if (this.ui?.titleScreen?.handleKeyDown(e.code)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      return;
    }

    if (e.code === 'Escape' && !e.repeat) {
      if (mode === 'DIALOGUE' && this.ui?.dialogue.isUiHidden()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.ui.dialogue.setUiHidden(false);
        return;
      }
      if (mode === 'EXPLORE' && this.ui?.simulationHud?.isModalOpen()) {
        if (this.ui.simulationHud.getActiveModal() !== 'settlement') {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.ui.simulationHud.closeModals();
        }
        return;
      }
      if (mode === 'EXPLORE' && (this.simulation?.isZoneMode() || this.simulation?.getActiveTool() === 'zone')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (this.simulation.usesSlottedHotbar()) {
          this.setZoneModeEnabled(false);
        } else {
          this.selectSimulationTool(this.simulation.getDefaultTool());
        }
        return;
      }
      if (mode === 'EXPLORE' || mode === 'DIALOGUE') {
        e.preventDefault();
        e.stopImmediatePropagation();
        void this.openPauseMenu();
      } else if (mode === 'PAUSED') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!this.ui?.pauseMenu.handleBack()) {
          this.resumeFromPause();
        }
      }
      return;
    }

    if (mode === 'EXPLORE' && this.simulation && this.ui?.simulationHud && !e.repeat) {
      if (this.simulation.usesSlottedHotbar()) {
        if (e.code.startsWith('Digit')) {
          const digit = Number(e.code.slice(5));
          if (Number.isInteger(digit) && digit >= 1 && digit <= this.simulation.getHotbarSlotsCount()) {
            this.ui.simulationHud.notifyPlayerActivity();
            this.selectSimulationSlot(digit - 1);
            return;
          }
        }
        if (e.code === 'KeyZ' && this.simulation.isZoningEnabled()) {
          e.preventDefault();
          this.ui.simulationHud.notifyPlayerActivity();
          this.toggleZoneMode();
          return;
        }
      } else {
        const smartEnabled = this.simulation.isSmartToolEnabled();
        const toolByKey: Record<string, 'smart' | 'hoe' | 'seed' | 'water' | 'harvest' | 'zone'> =
          smartEnabled
            ? {
                Digit1: 'smart',
                Digit2: 'hoe',
                Digit3: 'seed',
                Digit4: 'water',
                Digit5: 'harvest',
                ...(this.simulation.isZoningEnabled() ? { Digit6: 'zone', KeyZ: 'zone' } : {}),
              }
            : {
                Digit1: 'hoe',
                Digit2: 'seed',
                Digit3: 'water',
                Digit4: 'harvest',
                ...(this.simulation.isZoningEnabled() ? { Digit5: 'zone', KeyZ: 'zone' } : {}),
              };
        const selectedTool = toolByKey[e.code];
        if (selectedTool) {
          this.selectSimulationTool(selectedTool);
          return;
        }
      }
      if (e.code === 'KeyI' && this.ui.simulationHud.getActiveModal() !== 'settlement') {
        e.preventDefault();
        this.ui.simulationHud.openInventoryModal();
        return;
      }
      if (e.code === 'KeyM' && this.ui.simulationHud.getActiveModal() !== 'settlement') {
        e.preventDefault();
        this.ui.simulationHud.openMarketModal();
        return;
      }
    }

    if (mode === 'DIALOGUE' && e.code === 'KeyH' && !e.repeat) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.ui?.dialogue.toggleUiHidden();
      return;
    }

    if (mode === 'DIALOGUE' && (e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.ui?.dialogue.handleAdvanceInput();
    }
  };

  private syncAllTileObstaclesToNavGrid(
    active: import('./SceneManager').ActiveSceneRuntime,
  ): void {
    if (!this.simulation) return;
    const { parsed, navGrid } = active.builtMap;
    for (let row = 0; row < parsed.height; row += 1) {
      for (let col = 0; col < parsed.width; col += 1) {
        const baseBlocked = (parsed.collisionFlags[row * parsed.width + col] ?? 0) !== 0;
        const simBlocked = this.simulation.isTileWalkBlocked(col, row);
        navGrid.setTileBlocked(col, row, baseBlocked || simBlocked);
      }
    }
  }

  private async attachFarmGridRenderer(
    active: import('./SceneManager').ActiveSceneRuntime,
  ): Promise<void> {
    if (!this.simulation) return;
    const { parsed, navGrid } = active.builtMap;
    const zoningCfg = this.simulation.config.zoning;
    if (
      !parsed.farmableTiles &&
      !parsed.initialWeeds &&
      !parsed.initialObstacles &&
      !zoningCfg?.enabled
    ) {
      return;
    }

    if (parsed.farmableTiles) {
      this.simulation.bindFarmableGrid(parsed.width, parsed.height, parsed.farmableTiles);
    }
    if (zoningCfg?.enabled) {
      const allowedSet = new Set(zoningCfg.allowedFloorGids);
      const mask = new Uint8Array(parsed.width * parsed.height);
      for (let row = 0; row < parsed.height; row += 1) {
        for (let col = 0; col < parsed.width; col += 1) {
          const i = row * parsed.width + col;
          const gid = parsed.floorGids[i] ?? 0;
          if (!allowedSet.has(gid)) continue;
          if (navGrid.isBlockedAt(col + 0.5, row + 0.5, 0.35, { ignoreCircles: true })) continue;
          mask[i] = 1;
        }
      }
      this.simulation.bindZoneableMask(parsed.width, parsed.height, mask);
    }
    if (parsed.initialWeeds) {
      this.simulation.bindInitialWeeds(parsed.width, parsed.height, parsed.initialWeeds);
    }
    if (parsed.initialObstacles) {
      this.simulation.bindInitialObstacles(parsed.width, parsed.height, parsed.initialObstacles);
    }
    this.syncAllTileObstaclesToNavGrid(active);
    this.farmGridRenderer = new FarmGridRenderer({
      assets: this.assets,
      svgLoader: this.svgLoader,
      propLoader: this.propLoader,
      sprites: this.manifest.sprites,
      crops: this.simulation.config.crops,
      obstacles: this.simulation.config.obstacles,
      weedSpriteId: this.simulation.config.weedSpriteId,
    });
    await Promise.all([
      this.farmGridRenderer.preloadCropTextures(),
      this.farmGridRenderer.preloadObstacleModels(),
    ]);
    this.farmGridRenderer.setActiveTool(this.simulation.getActiveTool());
    this.farmGridRenderer.sync(this.simulation.grid);
    active.sceneRoot.add(this.farmGridRenderer.group);
  }

  private readonly onCanvasWheel = (e: WheelEvent): void => {
    if (this.fsm.getMode() !== 'EXPLORE') return;
    if (!this.simulation?.usesSlottedHotbar()) return;
    if (this.ui?.simulationHud?.isBlockingGameplay()) return;
    if (Math.abs(e.deltaY) < 1 && Math.abs(e.deltaX) < 1) return;
    this.ui?.simulationHud?.notifyPlayerActivity();
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    this.simulation.cycleHotbarSlot(delta > 0 ? 1 : -1);
    this.zoneDrag = null;
    this.farmGridRenderer?.setZonePreview(null, 'add', this.simulation.grid);
    this.syncSimulationHud();
    this.sceneManager?.getActive()?.mover.refreshHover();
  };

  private selectSimulationSlot(slotIndex: number): void {
    if (!this.simulation) return;
    this.simulation.setActiveSlotIndex(slotIndex);
    this.zoneDrag = null;
    this.farmGridRenderer?.setZonePreview(null, 'add', this.simulation.grid);
    this.syncSimulationHud();
    this.sceneManager?.getActive()?.mover.refreshHover();
  }

  private toggleZoneMode(): void {
    if (!this.simulation) return;
    this.setZoneModeEnabled(!this.simulation.isZoneMode());
  }

  private setZoneModeEnabled(enabled: boolean): void {
    if (!this.simulation) return;
    this.simulation.setZoneMode(enabled);
    if (!this.simulation.isZoneMode()) {
      this.zoneDrag = null;
      this.farmGridRenderer?.setZonePreview(null, 'add', this.simulation.grid);
    } else {
      this.farmGridRenderer?.setHoveredTile(null, null);
      this.ui?.simulationHud?.showToast(
        this.i18n.getUi(
          'toast_zone_hint',
          'Zone Mode: Left-drag to add farmland · Right-drag to remove',
        ),
      );
    }
    this.syncSimulationHud();
    this.sceneManager?.getActive()?.mover.refreshHover();
  }

  private selectSimulationTool(tool: import('../types/contracts').FarmToolKind): void {
    if (!this.simulation) return;
    this.simulation.setActiveTool(tool);
    if (tool !== 'zone') {
      this.zoneDrag = null;
      this.farmGridRenderer?.setZonePreview(null, 'add', this.simulation.grid);
    } else {
      this.farmGridRenderer?.setHoveredTile(null, null);
      this.ui?.simulationHud?.showToast(
        this.i18n.getUi(
          'toast_zone_hint',
          'Zone Mode: Left-drag to add farmland · Right-drag to remove',
        ),
      );
    }
    this.syncSimulationHud();
    this.sceneManager?.getActive()?.mover.refreshHover();
  }

  private handleFloorHover(
    tile: { col: number; row: number; x: number; z: number } | null,
  ): void {
    if (!this.simulation || !this.farmGridRenderer) return;
    if (this.simulation.getActiveTool() === 'zone' && this.simulation.isZoningEnabled()) {
      this.farmGridRenderer.setHoveredTile(null, null);
      if (this.zoneDrag && tile) {
        this.zoneDrag.endCol = tile.col;
        this.zoneDrag.endRow = tile.row;
        this.farmGridRenderer.setZonePreview(
          {
            col0: this.zoneDrag.startCol,
            row0: this.zoneDrag.startRow,
            col1: this.zoneDrag.endCol,
            row1: this.zoneDrag.endRow,
          },
          this.zoneDrag.mode,
          this.simulation.grid,
        );
      } else if (tile) {
        this.farmGridRenderer.setZonePreview(
          { col0: tile.col, row0: tile.row, col1: tile.col, row1: tile.row },
          'add',
          this.simulation.grid,
        );
      } else {
        this.farmGridRenderer.setZonePreview(null, 'add', this.simulation.grid);
      }
      return;
    }

    const playerPos = this.playerSprite?.getPosition() ?? null;
    if (
      tile &&
      canHoverTargetTile(
        this.simulation.grid,
        tile.col,
        tile.row,
        playerPos,
        this.manifest.controlMode,
      )
    ) {
      this.farmGridRenderer.setHoveredTile(tile.col, tile.row);
    } else {
      this.farmGridRenderer.setHoveredTile(null, null);
    }
  }

  private handleFloorPointerDown(
    tile: { col: number; row: number; x: number; z: number },
    button: number,
    _playerPos: Vec2,
  ): boolean {
    this.ui?.simulationHud?.notifyPlayerActivity();
    if (!this.simulation || !this.simulation.isZoningEnabled()) return false;
    if (this.simulation.getActiveTool() !== 'zone') return false;
    if (button !== 0 && button !== 2) return false;

    const mode: 'add' | 'remove' = button === 2 ? 'remove' : 'add';
    this.zoneDrag = {
      startCol: tile.col,
      startRow: tile.row,
      endCol: tile.col,
      endRow: tile.row,
      mode,
    };
    this.farmGridRenderer?.setZonePreview(
      { col0: tile.col, row0: tile.row, col1: tile.col, row1: tile.row },
      mode,
      this.simulation.grid,
    );
    return true;
  }

  private handleFloorPointerUp(
    tile: { col: number; row: number; x: number; z: number } | null,
    _button: number,
  ): void {
    if (!this.zoneDrag || !this.simulation) return;
    const drag = this.zoneDrag;
    this.zoneDrag = null;
    const endCol = tile ? tile.col : drag.endCol;
    const endRow = tile ? tile.row : drag.endRow;

    const res = this.simulation.applyZoneRect(
      drag.startCol,
      drag.startRow,
      endCol,
      endRow,
      drag.mode,
    );
    this.farmGridRenderer?.sync(this.simulation.grid);
    if (tile && this.simulation.getActiveTool() === 'zone') {
      this.farmGridRenderer?.setZonePreview(
        { col0: tile.col, row0: tile.row, col1: tile.col, row1: tile.row },
        'add',
        this.simulation.grid,
      );
    } else {
      this.farmGridRenderer?.setZonePreview(null, 'add', this.simulation.grid);
    }
    this.syncSimulationHud();

    const centerCol = (drag.startCol + endCol) / 2;
    const centerRow = (drag.startRow + endRow) / 2;
    if (res.changed > 0) {
      const msg =
        drag.mode === 'add'
          ? `${this.i18n.getUi('toast_zoned_add', 'Zoned farmland')}: +${res.changed}`
          : `${this.i18n.getUi('toast_zoned_remove', 'Removed farmland')}: -${res.changed}`;
      this.showTileFeedback(
        centerCol,
        centerRow,
        msg,
        drag.mode === 'add' ? 'good' : 'info',
        0.55,
      );
    } else if (drag.mode === 'add' && res.skippedBlocked > 0) {
      this.showTileFeedback(
        centerCol,
        centerRow,
        this.i18n.getUi('toast_zone_blocked', 'Clear weeds & obstacles before zoning!'),
        'warn',
        0.55,
      );
    } else if (drag.mode === 'remove' && res.skippedCrops > 0) {
      this.showTileFeedback(
        centerCol,
        centerRow,
        this.i18n.getUi('toast_zone_has_crop', 'Harvest crops before removing a farm plot.'),
        'warn',
        0.55,
      );
    }
  }

  private handleFloorClick(
    tile: { col: number; row: number; x: number; z: number },
    playerPos: Vec2,
  ): boolean {
    this.ui?.simulationHud?.notifyPlayerActivity();
    const isDirectAction = this.manifest.controlMode === 'direct_action';
    const mover = this.sceneManager?.getActive()?.mover;

    if (!this.simulation) {
      return isDirectAction;
    }

    const canTargetTile =
      this.simulation.grid.isFarmable(tile.col, tile.row) ||
      this.simulation.grid.hasWeed(tile.col, tile.row) ||
      this.simulation.grid.hasObstacle(tile.col, tile.row);
    const center = { x: tile.col + 0.5, z: tile.row + 0.5 };
    const reach = getTileActionReach(this.manifest.controlMode);
    if (canTargetTile && isTileWithinReach(tile.col, tile.row, playerPos, reach)) {
      if (isDirectAction) {
        mover?.faceToward(center.x, center.z);
      }
      this.executePlotActionAt(tile.col, tile.row);
      return true;
    }

    if (isDirectAction) {
      if (mover) {
        this.handleSpaceFallback(playerPos, mover.getLastFacingVec());
      }
      return true;
    }

    if (!canTargetTile) {
      return false;
    }
    if (!mover) return false;
    return mover.walkToAndExecute(center, 1.45, () => {
      this.executePlotActionAt(tile.col, tile.row);
    });
  }

  private handleSpaceFallback(playerPos: Vec2, facingVec: Vec2): boolean {
    this.ui?.simulationHud?.notifyPlayerActivity();
    if (!this.simulation) return false;
    const candidates = [
      {
        col: Math.floor(playerPos.x + facingVec.x * 0.8),
        row: Math.floor(playerPos.z + facingVec.z * 0.8),
      },
      {
        col: Math.floor(playerPos.x + facingVec.x * 1.15),
        row: Math.floor(playerPos.z + facingVec.z * 1.15),
      },
      {
        col: Math.floor(playerPos.x),
        row: Math.floor(playerPos.z),
      },
    ];
    for (const c of candidates) {
      if (
        this.simulation.grid.hasObstacle(c.col, c.row) ||
        this.simulation.grid.hasWeed(c.col, c.row) ||
        this.simulation.grid.isFarmable(c.col, c.row)
      ) {
        this.executePlotActionAt(c.col, c.row);
        return true;
      }
    }
    return false;
  }

  private executePlotActionAt(col: number, row: number): void {
    if (!this.simulation) return;
    const res = this.simulation.performPlotAction(col, row);
    this.farmGridRenderer?.sync(this.simulation.grid);
    this.syncSimulationHud();
    this.sceneManager?.getActive()?.mover.refreshHover();

    if (res.ok) {
      if (res.action === 'clear_weed' || res.action === 'break_obstacle') {
        this.playerSprite?.playOneShotAnimation('attack_01');
        const active = this.sceneManager?.getActive();
        if (active) {
          const { parsed, navGrid } = active.builtMap;
          const idx = row * parsed.width + col;
          const baseBlocked = (parsed.collisionFlags[idx] ?? 0) !== 0;
          navGrid.setTileBlocked(
            col,
            row,
            baseBlocked || this.simulation.isTileWalkBlocked(col, row),
          );
        }
        if (res.action === 'break_obstacle' && res.obstacleId) {
          const def = this.simulation.config.obstacles?.[res.obstacleId];
          const label = def ? this.i18n.getUi(def.nameKey, res.obstacleId) : res.obstacleId;
          this.showTileFeedback(
            col,
            row,
            `${label} ${this.i18n.getUi('toast_obstacle_cleared', 'cleared!')}`,
            'good',
          );
        }
      } else if (res.action === 'hit_obstacle') {
        this.playerSprite?.playOneShotAnimation('attack_01');
        this.farmGridRenderer?.triggerObstacleHit(col, row);
      } else if (res.action === 'harvest' && res.itemId) {
        const crop = this.simulation.findCropByProduce(res.itemId);
        const name = crop ? this.i18n.getUi(crop.nameKey, crop.id) : res.itemId;
        this.showTileFeedback(col, row, `+${res.quantity ?? 1} ${name}`, 'good');
      } else if (res.action === 'seed') {
        this.showTileFeedback(col, row, this.i18n.getUi('toast_planted', 'Planted seed'), 'good', 0.65);
      } else if (res.action === 'water') {
        this.showTileFeedback(col, row, this.i18n.getUi('toast_watered', 'Watered plot'), 'info', 0.65);
      } else if (res.action === 'hoe') {
        this.showTileFeedback(col, row, this.i18n.getUi('toast_tilled', 'Tilled soil'), 'info', 0.65);
      }
      this.bus.emit('sim:updated', {
        day: this.simulation.getDay(),
        month: this.simulation.getMonth(),
        money: this.simulation.getMoney(),
        stamina: this.simulation.getStamina(),
      });
    } else if (res.reason === 'wrong_tool') {
      if (res.requiredTool === 'pickaxe') {
        this.showTileFeedback(
          col,
          row,
          this.i18n.getUi('toast_use_pickaxe', 'Switch to the Pickaxe to clear this!'),
          'warn',
        );
      } else if (res.requiredTool === 'hoe') {
        this.showTileFeedback(
          col,
          row,
          this.i18n.getUi('toast_use_hoe', 'Use the Hoe to clear this!'),
          'warn',
        );
      } else {
        this.showTileFeedback(
          col,
          row,
          this.i18n.getUi('toast_use_sickle', 'Use the Sickle to clear this!'),
          'warn',
        );
      }
    } else if (res.reason === 'low_stamina') {
      this.showTileFeedback(
        col,
        row,
        this.i18n.getUi('toast_low_stamina', 'Not enough stamina! Sleep at the Barn.'),
        'warn',
      );
    } else if (res.reason === 'no_seeds') {
      this.showTileFeedback(
        col,
        row,
        this.i18n.getUi('toast_no_seeds', 'Out of seeds! Buy more in Market [M].'),
        'warn',
      );
    } else if (res.reason === 'inventory_full') {
      this.showTileFeedback(
        col,
        row,
        this.i18n.getUi('toast_inventory_full', 'Bag is full!'),
        'warn',
      );
    }
  }

  private showTileFeedback(
    col: number,
    row: number,
    message: string,
    tone: 'info' | 'warn' | 'good' = 'info',
    worldY = 0.95,
  ): void {
    const hud = this.ui?.simulationHud;
    if (!hud) return;
    const active = this.sceneManager?.getActive();
    const canvas = this.viewport?.renderer.domElement;
    if (!active || !canvas) {
      hud.showToast(message);
      return;
    }
    const worldPos = new THREE.Vector3(col + 0.5, worldY, row + 0.5);
    worldPos.project(active.fixedCamera.camera);
    const canvasRect = canvas.getBoundingClientRect();
    const hudRect = hud.element.getBoundingClientRect();
    const screenX = (worldPos.x * 0.5 + 0.5) * canvasRect.width + (canvasRect.left - hudRect.left);
    const screenY = (-worldPos.y * 0.5 + 0.5) * canvasRect.height + (canvasRect.top - hudRect.top);
    hud.showFloatingMessage(message, screenX, screenY, tone);
  }

  private triggerEndOfDay(): void {
    if (!this.simulation || this.simulation.getRunStatus() !== 'playing') return;
    const report = this.simulation.endDay();
    this.onDaySettled(report);
  }

  private onDaySettled(report: import('../types/contracts').DaySettlementReport): void {
    if (!this.simulation) return;
    this.lastHudClockHalfSec = -1;
    this.farmGridRenderer?.sync(this.simulation.grid);
    this.syncSimulationHud();
    this.ui?.simulationHud?.openSettlementModal(report);
    this.refreshSimulationMoverLock();
    this.bus.emit('sim:day_settled', report);
  }

  private refreshSimulationMoverLock(): void {
    const mover = this.sceneManager?.getActive()?.mover;
    if (!mover) return;
    const modalBlocking = this.ui?.simulationHud?.isBlockingGameplay() ?? false;
    mover.setEnabled(this.fsm.getMode() === 'EXPLORE' && !modalBlocking, {
      snapToIdle: modalBlocking,
    });
  }

  private syncSimulationHud(): void {
    if (!this.simulation || !this.ui?.simulationHud) return;
    this.farmGridRenderer?.setActiveTool(this.simulation.getActiveTool());
    const activeEnv = this.sceneManager?.getActive()?.envConfig;
    const modalBlocking = this.ui.simulationHud.isBlockingGameplay();
    this.ui.simulationHud.update({
      month: this.simulation.getMonth(),
      day: this.simulation.getDay(),
      daysPerMonth: this.simulation.config.daysPerMonth,
      dayProgress: this.simulation.getDayProgress(),
      dayDurationSeconds: this.simulation.config.dayDurationSeconds,
      dayElapsedSeconds: this.simulation.getDayElapsedSeconds(),
      money: this.simulation.getMoney(),
      quotaEnabled: this.simulation.isQuotaEnabled(),
      currentQuota: this.simulation.getCurrentQuota(),
      stamina: this.simulation.getStamina(),
      maxStamina: this.simulation.getMaxStamina(),
      health: this.simulation.getHealth(),
      maxHealth: this.simulation.getMaxHealth(),
      activeTool: this.simulation.getActiveTool(),
      activeCropId: this.simulation.getActiveCropId(),
      smartToolEnabled: this.simulation.isSmartToolEnabled(),
      zoningEnabled: this.simulation.isZoningEnabled(),
      zonedPlotCount: this.simulation.grid.getZonedCount(),
      crops: this.simulation.config.crops,
      inventory: this.simulation.getInventoryMap(),
      ...(this.simulation.usesSlottedHotbar()
        ? {
            slots: this.simulation.getInventorySlots(),
            hotbarSlots: this.simulation.getHotbarSlotsCount(),
            activeSlotIndex: this.simulation.getActiveSlotIndex(),
            zoneMode: this.simulation.isZoneMode(),
            items: this.simulation.getItemsCatalog(),
            heldItem: this.simulation.getHeldItem(),
            inventoryRevision: this.simulation.getInventoryRevision(),
          }
        : {}),
      sellBox: this.simulation.getSellBoxMap(),
      marketEntries: this.simulation.getMarketEntries(),
      sellBoxEstimatedPayout: this.simulation.estimateSellBoxPayout(),
      firstSaleCompleted: this.simulation.hasCompletedFirstSale(),
      totalSoldCount: this.simulation.getTotalSoldCount(),
      runStatus: this.simulation.getRunStatus(),
      clockPaused: this.fsm.getMode() !== 'EXPLORE' || activeEnv?.pausesClock === true || modalBlocking,
    });
  }

  private readonly tick = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.tick);

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = clampSimulationDt(rawDt);

    const mode = this.fsm.getMode();
    const active = this.sceneManager?.getActive();

    this.ui?.splash?.update(dt);

    if (mode === 'EXPLORE' || mode === 'DIALOGUE') {
      this.state.addPlaytime(dt);
    }

    if (mode === 'DIALOGUE') {
      this.dialogueRunner?.update(dt);
      this.ui?.dialogue.update(dt);
    }

    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.4) {
      this.fpsDisplay = Math.round(this.fpsFrames / Math.max(0.001, this.fpsAccum));
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (mode === 'TITLE') {
      if (active) {
        this.farmGridRenderer?.update(dt);
        const titleCfg = this.manifest.titleScreen;
        const focusX = titleCfg?.cameraFocus?.[0] ?? active.builtMap.parsed.width * 0.5;
        const focusZ = titleCfg?.cameraFocus?.[1] ?? active.builtMap.parsed.height * 0.5;
        active.fixedCamera.updateDrift(
          dt,
          focusX,
          focusZ,
          titleCfg?.cameraDriftRadius ?? 1.8,
          titleCfg?.cameraDriftSpeed ?? 0.18,
        );
        this.viewport.renderer.render(this.threeScene, active.fixedCamera.camera);
      }
      return;
    }

    if (active && this.playerSprite) {
      if (mode === 'EXPLORE') {
        active.mover.update(dt);
      }

      if (mode !== 'PAUSED' && mode !== 'LOADING') {
        this.playerSprite.update(dt);
        this.farmGridRenderer?.update(dt);
        if (mode === 'EXPLORE' && this.simulation) {
          const modalOpen = this.ui?.simulationHud?.isBlockingGameplay() ?? false;
          const clockPaused = active.envConfig.pausesClock === true || modalOpen;
          if (modalOpen || active.mover.isMoving()) {
            this.ui?.simulationHud?.notifyPlayerActivity();
          } else {
            this.ui?.simulationHud?.tickIdle(dt);
          }
          const autoReport = this.simulation.tickClock(dt, clockPaused);
          if (autoReport) {
            this.lastHudClockHalfSec = -1;
            this.onDaySettled(autoReport);
          } else if (!clockPaused) {
            const halfSec = Math.floor(this.simulation.getDayElapsedSeconds() * 2);
            if (halfSec !== this.lastHudClockHalfSec) {
              this.lastHudClockHalfSec = halfSec;
              this.syncSimulationHud();
            }
          }
        }
        const pos = this.playerSprite.getPosition();
        this.state.setPlayerState(pos.x, pos.z, this.playerSprite.getFacing());
        active.npcController.update(dt, { mode, playerPos: pos, playerRadius: 0.28 });
        active.fixedCamera.update(
          dt,
          pos.x,
          pos.z,
          active.builtMap.parsed.width * 0.5,
          active.builtMap.parsed.height * 0.5,
        );
        if (mode === 'EXPLORE') {
          active.mover.refreshHoverIfMoved();
        }
      }

      this.viewport.renderer.render(this.threeScene, active.fixedCamera.camera);

      const pos = this.playerSprite.getPosition();
      const stats: EngineFrameStats = {
        x: pos.x,
        z: pos.z,
        facing: this.playerSprite.getFacing(),
        fps: this.fpsDisplay,
        mode,
        environmentId: active.environmentId,
      };
      this.ui?.devHud?.updateStats(stats);
      this.onStatsTick?.(stats);
    } else if (this.state.environmentId) {
      const stats: EngineFrameStats = {
        x: this.state.playerX,
        z: this.state.playerZ,
        facing: this.state.playerFacing,
        fps: this.fpsDisplay,
        mode,
        environmentId: this.state.environmentId,
      };
      this.ui?.devHud?.updateStats(stats);
      this.onStatsTick?.(stats);
    }
  };
}
