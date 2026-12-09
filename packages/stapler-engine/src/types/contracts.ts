export type EngineMode = 'BOOT' | 'LOADING' | 'TITLE' | 'EXPLORE' | 'DIALOGUE' | 'PAUSED';

export type ControlMode = 'point_and_click' | 'direct_action';

export type PauseMenuLayout = 'tabs' | 'hierarchical';

export type SimHudLayout = 'classic' | 'top_icons' | 'bottom_hotbar';

export type SimHudClockPlacement = 'top_left' | 'bottom_left' | 'bottom_left_idle';

export type TitleBackdropKind = 'scene' | 'image' | 'color';

export interface TitleCreditEntry {
  categoryKey?: string;
  roleKey: string;
  name: string;
}

export interface TitleScreenConfig {
  backdrop: TitleBackdropKind;
  /** Environment ID rendered live behind the title menu when `backdrop === 'scene'`. */
  sceneEnvironmentId?: string;
  /** World `(x, z)` center for title camera framing / gentle drift. */
  cameraFocus?: [number, number];
  /** Optional dedicated camera offset `[x, y, z]` for scenic title framing. */
  cameraOffset?: [number, number, number];
  /** Optional dedicated lookAt offset `[x, y, z]` for scenic title framing. */
  lookAtOffset?: [number, number, number];
  /** Optional dedicated camera FOV for title framing. */
  cameraFov?: number;
  /** Optional world-unit radius for gentle title camera drift (default 1.8). */
  cameraDriftRadius?: number;
  /** Optional drift speed in radians/sec (default 0.18). */
  cameraDriftSpeed?: number;
  /** Artwork URL when `backdrop === 'image'`. */
  imageUrl?: string;
  imageFit?: CgFitMode;
  backdropColor?: string;
  /** Optional title logo image URL rendered above the menu instead of plain text. */
  logoUrl?: string;
  logoPixelArt?: boolean;
  /** Optional CSS width override for `logoUrl` (default `'clamp(320px, 44vw, 440px)'`). */
  logoWidth?: string;
  /** Optional CSS max-height override for `logoUrl` (default `'clamp(185px, 32vh, 275px)'`). */
  logoMaxHeight?: string;
  /** UI locale key for the game title heading. */
  titleKey: string;
  /** Optional UI locale key for a short tagline or splash line beneath the title. */
  subtitleKey?: string;
  /** Subtitle presentation (`'banner'` default pill vs `'splash'` playful tilted pulsing line). */
  subtitleStyle?: 'banner' | 'splash';
  /** Optional subtle footer version string (e.g. `"v0.2"`). */
  versionText?: string;
  /** When `true`, shows a "Click or Press Any Key to Start" prompt first (unlocking audio) before revealing menu buttons. */
  pressToStart?: boolean;
  /** Optional UI locale key for the press-to-start prompt. */
  pressToStartKey?: string;
  /** Optional BGM track ID from `manifest.audio` played on the title screen. */
  bgmId?: string;
  /** Optional declarative credits entries shown in a Level 2 Credits panel. */
  credits?: TitleCreditEntry[];
}

export type AssetScope = 'persistent' | 'scene';

export type FacingDirection = 'front' | 'back' | 'left' | 'right';

export interface EngineConfig {
  maxTiles: number;
  maxDimension: number;
  maxLights: number;
  maxShadowLights: number;
  maxDpr: number;
}

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  maxTiles: 4096,
  maxDimension: 64,
  maxLights: 8,
  maxShadowLights: 2,
  maxDpr: 2,
};

export interface LightConfig {
  type: 'directional' | 'point' | 'spot' | 'hemisphere';
  color: string;
  groundColor?: string;
  intensity: number;
  position?: [number, number, number];
  target?: [number, number, number];
  distance?: number;
  decay?: number;
  angle?: number;
  penumbra?: number;
  castShadow?: boolean;
  attachToCamera?: boolean;
}

export interface FogConfig {
  color: string;
  near: number;
  far: number;
}

export interface CameraConfig {
  fov: number;
  offset: [number, number, number];
  lookAtOffset: [number, number, number];
  followPlayer: boolean;
  followSmoothing?: number;
  bounds?: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
}

export interface WallConfig {
  north: number;
  south: number;
  east: number;
  west: number;
}

export type TriggerMode = 'enter' | 'interact';

export type PatrolMode = 'loop' | 'pingpong' | 'once';

export interface Vec2 {
  x: number;
  z: number;
}

export interface Aabb2D {
  id?: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleCollider2D {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface SpriteAnimationClip {
  row: number;
  frames: number;
  fps: number;
  loop: boolean;
}

export interface SpriteAnimationSpec {
  id: string;
  svgUrl?: string;
  pngUrl?: string;
  renderWidth: number;
  renderHeight: number;
  worldHeight: number;
  /** Optional sprite-sheet grid; defaults to 1x1 single frame. */
  columns?: number;
  rows?: number;
  /** Enables nearest-neighbor pixel-art filtering and disables mipmaps/canvas smoothing. */
  pixelArt?: boolean;
  /** World-unit vertical offset seating feet on y = 0 (defaults to 0.06 when omitted). */
  groundOffset?: number;
  animations?: Record<string, SpriteAnimationClip>;
}

export interface AudioTrackSpec {
  opus?: string;
  ogg?: string;
  mp3?: string;
  wav?: string;
  kind: 'bgm' | 'sfx' | 'voice';
}

export interface TiledWallSegment {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  thickness: number;
  height: number;
  textureId?: string;
  doubleSided: boolean;
  castShadow: boolean;
  blocksMovement: boolean;
}

export interface TiledSpawnDef {
  id: string;
  x: number;
  z: number;
  facing: FacingDirection;
}

export interface TiledTriggerDef {
  id: string;
  name: string;
  triggerMode: TriggerMode;
  bounds: Aabb2D;
  x: number;
  z: number;
  interactionRadius: number;
  targetEnv?: string;
  targetSpawnId?: string;
  facing?: FacingDirection;
  scriptId?: string;
  action?: string;
  label?: string;
  oneShot: boolean;
}

export interface TiledNpcDef {
  id: string;
  name: string;
  x: number;
  z: number;
  spriteId: string;
  scriptId?: string;
  label?: string;
  interactionRadius: number;
  solidRadius: number;
  patrolPath?: string;
  patrolMode: PatrolMode;
  moveSpeed: number;
  waitAtWaypointSec: number;
}

export interface TiledPropDef {
  id: string;
  name: string;
  x: number;
  z: number;
  modelUrl: string;
  scale: number;
  rotationY: number;
  castShadow: boolean;
  receiveShadow: boolean;
  blocksMovement: boolean;
  collider?: Aabb2D;
}

export interface TiledSpriteDef {
  id: string;
  name: string;
  x: number;
  z: number;
  spriteId: string;
  worldHeight?: number;
}

export type PrimitiveShapeKind = 'box' | 'plane' | 'sphere';

export interface TiledPrimitiveDef {
  id: string;
  name: string;
  shape: PrimitiveShapeKind;
  x: number;
  z: number;
  width: number;
  depth: number;
  heightY: number;
  /** Bottom Y elevation above y=0 floor (for 'plane', exact Y height of the quad). */
  elevationY: number;
  rotationY: number;
  color: string;
  roughness: number;
  emissive?: string;
  emissiveIntensity?: number;
  castShadow: boolean;
  receiveShadow: boolean;
  collider?: Aabb2D;
}

export interface ParsedTiledMap {
  width: number;
  height: number;
  tileWidth: number;
  tileHeight: number;
  /** Row-major floor GIDs (length = width * height); 0 = empty void tile. */
  floorGids: Uint32Array;
  /** Row-major collision flags (length = width * height); 1 = blocked. */
  collisionFlags: Uint8Array;
  /** Optional row-major farmable plot flags (length = width * height); 1 = farmable. */
  farmableTiles?: Uint8Array;
  /** Optional row-major initial clearable weed variants (length = width * height); 0 = none, 1..N = variant. */
  initialWeeds?: Uint8Array;
  /** Optional row-major initial destructible obstacle indices (1-based into simulation.obstaclePalette). */
  initialObstacles?: Uint8Array;
  walls: WallConfig;
  wallTextureId?: string;
  floorPrimaryColor?: string;
  floorSecondaryColor?: string;
  wallColor?: string;
  wallAccentColor?: string;
  interiorWalls: TiledWallSegment[];
  spawns: Record<string, TiledSpawnDef>;
  triggers: TiledTriggerDef[];
  npcs: TiledNpcDef[];
  props: TiledPropDef[];
  sprites: TiledSpriteDef[];
  primitives: TiledPrimitiveDef[];
  lights: LightConfig[];
  patrolPaths: Record<string, Vec2[]>;
}

export type FlagValue = boolean | number | string;

export type PortraitSlot = 'left' | 'center' | 'right';

export type CgFitMode = 'cover' | 'contain';

export type CgTransitionKind = 'fade' | 'cut';

export interface CgAssetSpec {
  url: string;
  fit?: CgFitMode;
  background?: string;
}

export type EnvironmentKind = 'explore' | 'vn';

export interface UserSettings {
  language: string;
  bgmVolume: number;
  sfxVolume: number;
  voiceVolume: number;
  bgmMuted: boolean;
  sfxMuted: boolean;
  voiceMuted: boolean;
}

export interface LocaleBundle {
  ui?: Record<string, string>;
  environments?: Record<string, string>;
  speakers: Record<string, string>;
  lines: Record<string, string>;
}

export type FarmToolKind = 'smart' | 'hoe' | 'seed' | 'water' | 'harvest' | 'pickaxe' | 'zone';

export type ObstacleToolKind = 'pickaxe' | 'hoe' | 'harvest';

export interface ObstacleDefinition {
  id: string;
  nameKey: string;
  modelUrl: string;
  scale?: number;
  maxHp: number;
  damagePerHit?: number;
  staminaCost: number;
  requiredTool?: ObstacleToolKind;
}

export interface ObstacleTileState {
  col: number;
  row: number;
  obstacleId: string;
  hp: number;
  maxHp: number;
}

export type ItemCategory =
  | 'tool'
  | 'seed'
  | 'produce'
  | 'weapon'
  | 'placeable'
  | 'consumable'
  | 'material';

export interface ItemDefinition {
  id: string;
  nameKey: string;
  descriptionKey?: string;
  category: ItemCategory;
  /** Optional pixel-art icon URL rendered inside hotbar & bag slots. */
  iconUrl?: string;
  /** Maximum stack size per slot (defaults to 1 for tools/weapons, or inventory.defaultMaxStack for stackables). */
  maxStack?: number;
  /** When category === 'tool', which farming/utility action this item performs. */
  toolKind?: Exclude<FarmToolKind, 'seed'>;
  /** When category === 'seed', CropDefinition ID planted on use. */
  cropId?: string;
  /** Prevents discarding/trashing starter tools while allowing slot rearrangement. */
  locked?: boolean;
}

export interface InventorySlot {
  itemId: string;
  quantity: number;
}

export interface InventoryConfig {
  /** Total bag slot count (default 32 = 4 rows x 8 columns). */
  slots: number;
  /** Row-0 hotbar slot count (default 8). */
  hotbarSlots: number;
  /** Default stack size for stackable items when ItemDefinition.maxStack is omitted (default 99). */
  defaultMaxStack?: number;
}

export interface StartingInventorySlotSpec {
  /** Optional 0-based slot index; when omitted, inserted into the first available slot. */
  slot?: number;
  itemId: string;
  quantity: number;
}

export interface FarmZoningConfig {
  /** Enables player-driven click-and-drag arable land zoning on the meadow grid. */
  enabled: boolean;
  /** Floor tile GIDs eligible to be zoned as arable farmland (e.g. grass GIDs). */
  allowedFloorGids: number[];
  /** Optional upper limit on simultaneously zoned plots. */
  maxZonedTiles?: number;
}

export type CropStageKind = 'empty' | 'seed' | 'sprout' | 'growing' | 'mature';

export interface CropDefinition {
  id: string;
  nameKey: string;
  seedItemId: string;
  seedNameKey: string;
  produceItemId: string;
  seedCost: number;
  baseSellPrice: number;
  minSellPrice: number;
  maxSellPrice: number;
  growthDays: number;
  harvestYield: number;
  stageSpriteId?: string;
  stageColors?: [string, string, string, string];
}

export interface SimulationConfig {
  dayDurationSeconds: number;
  daysPerMonth: number;
  startingMoney: number;
  maxStamina: number;
  startingStamina: number;
  maxHealth?: number;
  startingHealth?: number;
  /**
   * When `false`, skips monthly quota deductions and foreclosure auction checks.
   * Defaults to `true` when `monthlyQuotaBase > 0`, or `false` when omitted/0.
   */
  enableMonthlyQuota?: boolean;
  monthlyQuotaBase?: number;
  monthlyQuotaGrowth?: number;
  staminaCosts: {
    till: number;
    plant: number;
    water: number;
    harvest: number;
    clearWeed?: number;
  };
  /** Optional sprite ID from `manifest.sprites` rendered as standing cutout weeds/clutter. */
  weedSpriteId?: string;
  /** Optional declarative multi-hit destructible 3D obstacles (bushes, rocks, stumps). */
  obstacles?: Record<string, ObstacleDefinition>;
  /** 1-based mapping from Tiled `obstacles` layer cell values (1..N) to `obstacles` keys. */
  obstaclePalette?: string[];
  /**
   * When `false`, disables the context-sensitive `'smart'` (Auto) tool, defaults to `'hoe'`,
   * and binds number hotkeys directly to `1=Hoe, 2=Seeds, 3=Water, 4=Harvest, 5/Z=Zone`.
   * Defaults to `true` when omitted.
   */
  enableSmartTool?: boolean;
  /** Optional player-driven arable land zoning rules. */
  zoning?: FarmZoningConfig;
  /** Optional 32-slot / hotbar inventory configuration (defaults to 32 slots, 8 hotbar slots). */
  inventory?: InventoryConfig;
  /** Optional declarative item catalog used by the slotted bag, hotbar, and direct seed use. */
  items?: Record<string, ItemDefinition>;
  startingInventory: Record<string, number>;
  /** Optional explicit initial slot assignments (e.g. tools in slots 0..2, seeds in slot 3). */
  startingSlots?: StartingInventorySlotSpec[];
  crops: Record<string, CropDefinition>;
  defaultCropId?: string;
  rngSeed?: number;
  mvpGoalSales?: number;
}

export interface FarmPlotState {
  col: number;
  row: number;
  soil: 'untilled' | 'tilled';
  watered: boolean;
  cropId: string | null;
  growthDays: number;
}

export interface MarketPriceEntry {
  cropId: string;
  price: number;
  previousPrice: number;
  delta: number;
  trend: 'up' | 'down' | 'flat';
}

export interface DaySettlementItem {
  cropId: string;
  itemId: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface DaySettlementReport {
  dayCompleted: number;
  monthCompleted: number;
  soldItems: DaySettlementItem[];
  totalEarned: number;
  cropsGrown: number;
  totalSoldCount: number;
  justReachedMvpGoal: boolean;
  monthEnded: boolean;
  quotaEnabled: boolean;
  quotaPaid: number;
  quotaPassed: boolean;
  nextMonth: number;
  nextDay: number;
  nextQuota: number;
  moneyAfter: number;
}

export interface WeedTileState {
  col: number;
  row: number;
  variant: number;
}

export interface SimulationSnapshot {
  day: number;
  month: number;
  dayElapsedSeconds: number;
  money: number;
  stamina: number;
  health?: number;
  monthEarnings: number;
  currentQuota: number;
  totalSoldCount: number;
  firstSaleCompleted: boolean;
  runStatus: 'playing' | 'auction_lost';
  activeTool: FarmToolKind;
  activeCropId: string;
  inventory: Record<string, number>;
  slots?: Array<InventorySlot | null>;
  activeSlotIndex?: number;
  zoneMode?: boolean;
  sellBox: Record<string, number>;
  plots: FarmPlotState[];
  weeds?: WeedTileState[];
  weedsCleared?: number;
  obstacles?: ObstacleTileState[];
  obstaclesCleared?: number;
  marketRngState: number;
  marketPrices: Record<string, MarketPriceEntry>;
}

export interface SaveSlotData {
  schemaVersion: 1;
  slotId: number | 'autosave';
  savedAt: string;
  environmentId: string;
  environmentTitleKey: string;
  player: {
    x: number;
    z: number;
    facing: FacingDirection;
  };
  flags: Record<string, FlagValue>;
  playtimeSeconds: number;
  simulation?: SimulationSnapshot;
}

export type EdgeOverhangStyle = 'scalloped' | 'jagged' | 'soft';

export interface FloorEdgeOverhangRule {
  /** Floor tile GIDs whose texture spills over onto neighboring `overGids` tiles (e.g. grass). */
  fromGids: number[];
  /** Underlying floor tile GIDs whose borders receive the organic overhang (e.g. stone road, dirt). */
  overGids: number[];
  /** Overhang reach in world tiles (default `0.24`, clamped to `0.05..0.48`). */
  depth?: number;
  /** Organic edge silhouette style (`'scalloped'` default, `'jagged'`, or `'soft'`). */
  style?: EdgeOverhangStyle;
}

export interface FloorTilesetConfig {
  url: string;
  columns: number;
  rows: number;
  width: number;
  height: number;
  firstGid?: number;
  pixelArt?: boolean;
  /** Optional extruded gutter padding in pixels around each atlas cell to prevent mipmap edge bleeding. */
  tilePaddingPx?: number;
  /** Optional list of Tiled GIDs whose UVs receive deterministic random 90-degree rotations to break up repetition. */
  randomRotationGids?: number[];
  /** Optional ordered rules letting adjacent tiles (e.g. grass) overhang organically onto paths/stone. */
  edgeOverhangs?: FloorEdgeOverhangRule[];
}

export interface EnvironmentConfig {
  id: string;
  titleKey: string;
  /** `'explore'` (default) loads a 3D Tiled room; `'vn'` runs a full-screen dialogue/CG scene with no 3D map. */
  kind?: EnvironmentKind;
  mapUrl?: string;
  floorTileset?: FloorTilesetConfig;
  bgmId?: string;
  pausesClock?: boolean;
  /** Required for `kind: 'vn'`; optional auto-playing cutscene script on entering an `'explore'` room. */
  entryScriptId?: string;
  /** Optional story flag name ensuring an `'explore'` room's `entryScriptId` only plays once. */
  entryScriptOnceFlag?: string;
  /** Fallback destination if a `'vn'` scene's script ends without an explicit `@transition`. */
  nextEnvironmentId?: string;
  nextSpawnId?: string;
  dynamicLighting?: boolean;
  lights?: LightConfig[];
  /** Optional linear distance fog for soft atmospheric diorama depth. */
  fog?: FogConfig;
  camera?: CameraConfig;
}

export type SpeakerTabLayout = 'inline' | 'floating-tab';
export type BoxPatternKind = 'none' | 'dots' | 'scanlines';

export interface UiBoxVariantConfig {
  background?: string;
  textColor?: string;
  borderColor?: string;
  borderWidth?: string;
  borderStyle?: 'solid' | 'dashed';
  radius?: string;
  boxShadow?: string;
  fontFamily?: string;
  fontStyle?: 'normal' | 'italic';
  pattern?: BoxPatternKind;
  cornerStaple?: boolean;
  speakerBackground?: string;
  speakerTextColor?: string;
  speakerBorderColor?: string;
  speakerShadow?: string;
  hintColor?: string;
}

export interface UiFontFaceConfig {
  /** CSS font-family name registered via `@font-face` (e.g. `'SproutPixelBody'`). */
  family: string;
  /** Public URL to a `.ttf`, `.otf`, `.woff`, or `.woff2` font file. */
  url: string;
  weight?: string;
}

export interface UiNineSliceSpec {
  /** Public URL to the 9-slice sprite PNG. */
  url: string;
  /** Slice margin in source PNG pixels: uniform number or `[top, right, bottom, left]`. */
  slice: number | [number, number, number, number];
  /** Integer display scale for CSS `border-image-width` (default `3`). */
  scale?: number;
}

export interface UiStaminaGaugeSpec {
  /** Public URL to a horizontal sprite strip ordered from empty (frame 0) to full (`frames - 1`). */
  url: string;
  frames: number;
  frameWidth: number;
  frameHeight: number;
  /** Rendered pixel size in the HUD (default `32`). */
  displaySize?: number;
}

export interface UiStaminaBarSpec {
  /** 9-slice sprite for the recessed stamina bar track/frame. */
  track: UiNineSliceSpec;
  /** 9-slice sprite for the filled portion of the stamina bar. */
  fill: UiNineSliceSpec;
  /** Optional crisp pixel icon shown beside the stamina bar. */
  iconUrl?: string;
}

export interface UiCursorSpec {
  /** Public URL to a custom mouse cursor PNG (recommended `<= 32x32`). */
  url: string;
  /** Cursor hotspot `[x, y]` in pixels (default `[0, 0]`). */
  hotspot?: [number, number];
}

export interface UiHudIconsConfig {
  smart?: string;
  hoe?: string;
  seed?: string;
  water?: string;
  harvest?: string;
  pickaxe?: string;
  zone?: string;
  inventory?: string;
  market?: string;
  pause?: string;
}

export interface UiSpritesConfig {
  /** 9-slice sprite for primary panels (Pause Menu, Title Panel, HUD Status, Hotbar, Modals). */
  panel?: UiNineSliceSpec;
  /** 9-slice sprite for recessed cards and list rows. */
  card?: UiNineSliceSpec;
  /** 9-slice sprite for standard interactive buttons (unpressed). */
  button?: UiNineSliceSpec;
  /** 9-slice sprite for pressed interactive buttons (`:active`). */
  buttonPressed?: UiNineSliceSpec;
  /** 9-slice sprite for primary / active CTA buttons. */
  buttonPrimary?: UiNineSliceSpec;
  /** 9-slice sprite for toolbar icon slots (unselected). */
  slot?: UiNineSliceSpec;
  /** 9-slice sprite for active/selected toolbar icon slots. */
  slotActive?: UiNineSliceSpec;
  /** 9-slice sprite for dialogue boxes, interaction prompts, and HUD toasts. */
  dialogueBox?: UiNineSliceSpec;
  /** Optional 9-slice frame wrapping the Simulation HUD daylight sky window. */
  hudDialFrame?: UiNineSliceSpec;
  /** Optional crisp pixel icon shown beside currency amounts in Simulation HUD. */
  coinIconUrl?: string;
  /** Optional horizontal sprite strip for radial/stepped stamina indicator in Simulation HUD. */
  staminaGauge?: UiStaminaGaugeSpec;
  /** Optional 9-slice horizontal stamina progress bar (preferred over `staminaGauge` when both are set). */
  staminaBar?: UiStaminaBarSpec;
  /** Optional 9-slice horizontal health progress bar rendered beside/above the stamina bar. */
  healthBar?: UiStaminaBarSpec;
  /** Optional custom pixel-art cursor for canvas and UI overlay. */
  cursor?: UiCursorSpec;
  /** Optional custom image URLs for Simulation HUD tool & utility icons. */
  hudIcons?: UiHudIconsConfig;
  /** Whether `hudIcons` render with nearest-neighbor pixel art filtering (default `true`). */
  hudIconsPixelArt?: boolean;
}

export interface UiThemeConfig {
  /** @deprecated Use declarative UiThemeConfig tokens and boxVariants instead for portability. */
  customCssClass?: string;
  /** Optional declarative `@font-face` declarations loaded automatically by `UIOverlay`. */
  fontFaces?: UiFontFaceConfig[];
  fontFamily?: string;
  titleFontFamily?: string;
  speakerFontFamily?: string;
  /** Optional declarative 9-slice frames, HUD sprites, and custom cursor. */
  sprites?: UiSpritesConfig;
  /** Multiplier applied on top of responsive zoom-friendly dialogue text sizing (default 1.0). */
  dialogueTextScale?: number;
  dialogueMaxWidth?: string;
  dialogueMinHeight?: string;
  boxBackground?: string;
  boxTextColor?: string;
  boxBorderColor?: string;
  boxBorderWidth?: string;
  boxBorderStyle?: 'solid' | 'dashed';
  boxRadius?: string;
  boxShadow?: string;
  boxPattern?: BoxPatternKind;
  cornerStaple?: boolean;
  speakerLayout?: SpeakerTabLayout;
  speakerUppercase?: boolean;
  speakerBackground?: string;
  speakerTextColor?: string;
  speakerBorderColor?: string;
  speakerShadow?: string;
  hintColor?: string;
  accentColor?: string;
  /** Named dialogue box overrides triggered by `@box <styleName>` in `.dlg` scripts. */
  boxVariants?: Record<string, UiBoxVariantConfig>;
  /** Portrait stage height CSS value (default `clamp(250px, 48vh, 480px)`). */
  portraitHeight?: string;
  /** How far portrait bottoms tuck behind the top edge of the dialogue box (default `48px`). */
  portraitOverlap?: string;
  /** Brightness filter applied to non-speaking portraits (0..1, default `0.45`). */
  portraitInactiveBrightness?: number;
  /** Direction base portrait art faces by default so right-side portraits auto-mirror inward. */
  portraitDefaultFacing?: 'left' | 'right';
  /** Default image fit mode for full-screen CGs (`'contain'` preserves full framing, `'cover'` fills edge-to-edge). */
  cgDefaultFit?: CgFitMode;
  /** Letterbox/backdrop fill behind `'contain'` CGs (default `'#0f1118'`). */
  cgBackdropColor?: string;
  /** Crossfade duration in milliseconds for `@cg ... fade` transitions (default `360`). */
  cgTransitionMs?: number;
  /** Declarative Pause Menu & HUD theme overrides for game-matched styling. */
  pixelArtUi?: boolean;
  pauseMenuLayout?: PauseMenuLayout;
  simHudLayout?: SimHudLayout;
  /** Where the simulation clock/calendar sits (`'top_left'` default, `'bottom_left'` always-visible simple clock, or `'bottom_left_idle'` Animal Crossing style). */
  simHudClockPlacement?: SimHudClockPlacement;
  /** Seconds of player inactivity before `'bottom_left_idle'` clock fades in (default `1.5`). */
  simHudIdleClockDelaySec?: number;
  /** Whether numeric `100/100` readouts render beside Health & Stamina bars (default `true` in classic, `false` in bottom_hotbar). */
  simHudShowBarValues?: boolean;
  /** When `false`, hides the top-right utility dock buttons (`Bag`, `Market`, `Pause`); keyboard shortcuts still work. */
  simHudUtilityDock?: boolean;
  pauseBackdrop?: string;
  pausePanelBackground?: string;
  pausePanelTextColor?: string;
  pausePanelBorderColor?: string;
  pausePanelBorderWidth?: string;
  pausePanelRadius?: string;
  pausePanelShadow?: string;
  pauseCardBackground?: string;
  pauseCardBorderColor?: string;
  pauseMutedTextColor?: string;
  pausePrimaryBackground?: string;
  pausePrimaryTextColor?: string;
  pauseSubtitleKey?: string;
}

export type SplashExitTransition = 'slide_up' | 'fade';

export type SplashSlideLayout = 'vertical' | 'horizontal';

export interface SplashSlideConfig {
  /** Optional SVG or image URL displayed beside/above the slide title. */
  logoUrl?: string;
  /** Literal title text (used directly when `titleKey` is omitted). */
  title?: string;
  /** Optional UI locale key for the slide title. */
  titleKey?: string;
  /** Literal subtitle text beneath the title. */
  subtitle?: string;
  /** Optional UI locale key for the slide subtitle. */
  subtitleKey?: string;
  /** Slide lockup layout (`'vertical'` default or `'horizontal'` with logo left, text right). */
  layout?: SplashSlideLayout;
  /** Slide background color (default `'#000000'`). */
  backgroundColor?: string;
  /** Slide foreground text color (default `'#ffffff'`). */
  textColor?: string;
  /** Optional accent color for subtitle/loader (default `'#ff8430'`). */
  accentColor?: string;
  /** CSS height for `logoUrl` (default `'clamp(96px, 18vh, 168px)'`). */
  logoHeight?: string;
  /** Seconds before advancing automatically to the next slide (or exiting if `requireClickToContinue` is `false`). */
  durationSec?: number;
}

export interface SplashConfig {
  /** Ordered splash slides shown on cold boot (e.g. engine logo, studio logo). */
  slides: SplashSlideConfig[];
  /** When `true` (default), holds on the final slide until the player clicks or presses a key (unlocking Web Audio). */
  requireClickToContinue?: boolean;
  /** Literal prompt text on the final slide (default `'Click or press any key to continue'`). */
  promptText?: string;
  /** Optional UI locale key for the continue prompt. */
  promptKey?: string;
  /** Exit animation when dismissing the splash (`'slide_up'` default or `'fade'`). */
  exitTransition?: SplashExitTransition;
  /** Exit animation duration in milliseconds (default `520`). */
  exitDurationMs?: number;
  /** Whether clicking/pressing a key skips intermediate timed slides (default `true`). */
  skippable?: boolean;
}

export interface GameManifest {
  gameId: string;
  defaultLocale: string;
  supportedLocales: string[];
  initialEnvironmentId: string;
  initialSpawnId?: string;
  playerSpriteId: string;
  maxConcurrentSfx: number;
  maxSaveSlots?: number;
  enableAutosave?: boolean;
  defaultInteractionRadius?: number;
  defaultMoveSpeed?: number;
  /** Movement/action scheme (`'point_and_click'` default vs `'direct_action'` WASD + direct click/Space). */
  controlMode?: ControlMode;
  pauseBgmId?: string;
  /** Optional declarative Title Screen displayed on boot before entering gameplay. */
  titleScreen?: TitleScreenConfig;
  /** Optional boot splash sequence (e.g., engine/studio logos) shown while assets preload. */
  splash?: SplashConfig;
  engineConfig?: Partial<EngineConfig>;
  /** Optional game-level visual theme & box customization for the HTML/CSS UI overlay. */
  uiTheme?: UiThemeConfig;
  /** Optional farming / market / day-clock simulation configuration. */
  simulation?: SimulationConfig;
  environments: Record<string, EnvironmentConfig>;
  sprites: Record<string, SpriteAnimationSpec>;
  /** Optional map of characterId -> poseName -> portrait image/SVG URL. */
  portraits?: Record<string, Record<string, string>>;
  /** Optional map of cgId -> image URL or CgAssetSpec for full-screen VN CGs/backdrops. */
  cgs?: Record<string, string | CgAssetSpec>;
  /** Optional map of scriptId -> URL to .dlg script file. */
  scripts?: Record<string, string>;
  /** Optional map of localeCode -> URL to locale .json file. */
  locales?: Record<string, string>;
  audio: Record<string, AudioTrackSpec>;
}
