export * from './types/contracts';
export { AssetManager } from './core/AssetManager';
export { EventBus } from './core/EventBus';
export type { EngineEvents } from './core/EventBus';
export { GameState } from './core/GameState';
export { ModeFsm, clampSimulationDt, MAX_SIMULATION_DT } from './core/ModeFsm';
export { SceneManager } from './core/SceneManager';
export type {
  SceneSpawnRequest,
  ActiveSceneRuntime,
  SceneBuiltContext,
  SceneBuiltHook,
  SceneManagerOptions,
} from './core/SceneManager';
export { EngineApp } from './core/EngineApp';
export type { EngineFrameStats, EngineAppOptions } from './core/EngineApp';
export { ManifestValidationError, validateGameManifest } from './core/ManifestValidator';

export { ViewportManager, attachViewportDragGuard } from './render/ViewportManager';
export type { ViewportOptions } from './render/ViewportManager';
export {
  SvgTextureLoader,
  applyTextureSampling,
  buildTextureCacheKey,
} from './render/SvgTextureLoader';
export type { SvgRasterizeOptions } from './render/SvgTextureLoader';
export { PaperSprite } from './render/PaperSprite';
export type { PaperSpriteOptions } from './render/PaperSprite';
export { LightingRig } from './render/LightingRig';
export { FixedCamera } from './render/FixedCamera';
export {
  TileMapBuilder,
  parseTiledMap,
  wallSegmentToAabbs,
  buildFloorEdgeOverhangGeometry,
  createEdgeOverhangMaskTexture,
} from './render/TileMapBuilder';
export type { FloorTilesetAtlas, TileMapBuildOptions, BuiltTileMap } from './render/TileMapBuilder';
export { PropLoader } from './render/PropLoader';
export type { PropSpawnOptions, SpawnedProp } from './render/PropLoader';
export { DebugOverlay } from './render/DebugOverlay';
export type { DebugOverlayOptions } from './render/DebugOverlay';

export { NavGrid, NAV_WALKABLE, NAV_BLOCKED, circleIntersectsAabb } from './navigation/NavGrid';
export { Pathfinder } from './navigation/Pathfinder';
export type { PathfinderOptions } from './navigation/Pathfinder';
export { InteractionSystem, getTargetPos } from './navigation/InteractionSystem';
export type {
  InteractableTarget,
  WalkOverZone,
  TriggerFiredEvent,
} from './navigation/InteractionSystem';
export { NpcController } from './navigation/NpcController';
export type { NpcAgentOptions, NpcUpdateContext } from './navigation/NpcController';
export { MovementController } from './navigation/MovementController';
export type { MovementControllerOptions } from './navigation/MovementController';

export { parseDialogueScript, extractScriptAssets, ScriptParseError } from './dialogue/ScriptParser';
export type { DialogueStatement, ExtractedScriptAssets } from './dialogue/ScriptParser';
export { DialogueRunner } from './dialogue/DialogueRunner';
export type {
  ActivePortrait,
  ActiveCg,
  ActiveDialogueLine,
  DialogueTransitionRequest,
  DialogueStateSnapshot,
  DialogueRunnerCallbacks,
} from './dialogue/DialogueRunner';
export { I18nStore } from './dialogue/I18nStore';
export {
  TypewriterController,
  parseInlineDialogueText,
  stripInlineDialogueTags,
} from './dialogue/TypewriterText';
export type { InlineTextToken, TypewriterAdvanceResult } from './dialogue/TypewriterText';

export { AudioManager, SfxConcurrencyLimiter, resolveAudioCandidateUrls } from './audio/AudioManager';
export type { AudioFormat, AudioTrackManifestEntry, QueuedSfxRequest } from './audio/AudioManager';

export {
  SaveManager,
  MemoryStorageAdapter,
  IndexedDbStorageAdapter,
  createDefaultSettings,
} from './persistence/SaveManager';
export type {
  SaveStoreName,
  SaveStorageAdapter,
  SaveManagerOptions,
} from './persistence/SaveManager';

export { UIOverlay } from './ui/UIOverlay';
export type { UIOverlayOptions } from './ui/UIOverlay';
export { DevHudView } from './ui/DevHudView';
export type { DevHudCallbacks, DevHudSyncState, DevHudViewOptions } from './ui/DevHudView';
export { DialogueView } from './ui/DialogueView';
export type { DialogueViewOptions } from './ui/DialogueView';
export { PauseMenuView } from './ui/PauseMenuView';
export type { PauseMenuCallbacks, PauseMenuViewOptions } from './ui/PauseMenuView';
export { TitleScreenView, isPressToStartKeyCode } from './ui/TitleScreenView';
export type { TitleScreenCallbacks, TitleScreenViewOptions, TitleSubView } from './ui/TitleScreenView';
export { SplashSequencer } from './ui/SplashSequencer';
export type { SplashPhase, SplashInputResult } from './ui/SplashSequencer';
export { SplashView } from './ui/SplashView';
export type { SplashViewOptions } from './ui/SplashView';
export { LoadingView } from './ui/LoadingView';
export { SimulationHudView } from './ui/SimulationHudView';
export type { SimulationHudCallbacks, SimulationHudViewOptions } from './ui/SimulationHudView';
export { HudIdleTracker } from './ui/HudIdleTracker';

export { Inventory } from './simulation/Inventory';
export type { InventoryAddResult, InventoryOptions } from './simulation/Inventory';
export { FarmGrid, plotKey } from './simulation/FarmGrid';
export type { FarmPlotMutationReason, FarmPlotMutationResult, ZoneRectResult } from './simulation/FarmGrid';
export { MarketBoard } from './simulation/MarketBoard';
export {
  FarmSimulation,
  DIRECT_ACTION_TILE_REACH,
  POINT_AND_CLICK_TILE_REACH,
  getTileActionReach,
  isTileWithinReach,
  canHoverTargetTile,
} from './simulation/FarmSimulation';
export type { PlotActionReason, PlotActionResult, PurchaseResult } from './simulation/FarmSimulation';
export { FarmGridRenderer } from './render/FarmGridRenderer';
export type { FarmGridRendererOptions } from './render/FarmGridRenderer';
