import type { I18nStore } from '../dialogue/I18nStore';
import type {
  CropDefinition,
  DaySettlementReport,
  FarmToolKind,
  MarketPriceEntry,
} from '../types/contracts';

export type SimModalKind = 'market' | 'sell_box' | 'settlement' | null;

export interface SimulationHudSnapshot {
  month: number;
  day: number;
  daysPerMonth: number;
  dayProgress: number;
  dayDurationSeconds: number;
  dayElapsedSeconds: number;
  money: number;
  currentQuota: number;
  stamina: number;
  maxStamina: number;
  activeTool: FarmToolKind;
  activeCropId: string;
  crops: Record<string, CropDefinition>;
  inventory: Record<string, number>;
  sellBox: Record<string, number>;
  marketEntries: MarketPriceEntry[];
  sellBoxEstimatedPayout: number;
  firstSaleCompleted: boolean;
  totalSoldCount: number;
  runStatus: 'playing' | 'auction_lost';
  clockPaused: boolean;
}

export interface SimulationHudCallbacks {
  onSelectTool: (tool: FarmToolKind) => void;
  onBuySeeds: (cropId: string, quantity: number) => void;
  onDepositSellBox: (itemId: string, quantity: number) => void;
  onWithdrawSellBox: (itemId: string, quantity: number) => void;
  onEndDay: () => void;
  onTogglePause: () => void;
  onNewRun: () => void;
  onModalChanged?: (openModal: SimModalKind) => void;
}

export interface SimulationHudViewOptions {
  parent: HTMLElement;
  i18n: I18nStore;
  callbacks: SimulationHudCallbacks;
}

/**
 * Reusable HTML/CSS overlay for farming/economy simulation:
 * top-left status & daylight clock, bottom-center tool hotbar, Market Tab modal,
 * Sell Box modal, and End-of-Day / Auction Settlement modal.
 */
export class SimulationHudView {
  readonly element: HTMLDivElement;

  private readonly i18n: I18nStore;
  private readonly callbacks: SimulationHudCallbacks;

  private readonly statusCardEl: HTMLDivElement;
  private readonly hotbarEl: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private readonly modalBackdropEl: HTMLDivElement;
  private readonly modalPanelEl: HTMLDivElement;

  private snapshot: SimulationHudSnapshot | null = null;
  private activeModal: SimModalKind = null;
  private lastReport: DaySettlementReport | null = null;
  private lastHotbarKey = '';
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: SimulationHudViewOptions) {
    this.i18n = options.i18n;
    this.callbacks = options.callbacks;

    this.element = document.createElement('div');
    this.element.className = 'stapler-sim-hud';
    options.parent.appendChild(this.element);

    this.statusCardEl = document.createElement('div');
    this.statusCardEl.className = 'stapler-sim-status';
    this.statusCardEl.dataset.testid = 'sim-status';

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'stapler-sim-toast';
    this.toastEl.hidden = true;

    this.hotbarEl = document.createElement('div');
    this.hotbarEl.className = 'stapler-sim-hotbar';
    this.hotbarEl.dataset.testid = 'sim-hotbar';

    this.modalBackdropEl = document.createElement('div');
    this.modalBackdropEl.className = 'stapler-sim-modal-backdrop';
    this.modalBackdropEl.hidden = true;

    this.modalPanelEl = document.createElement('div');
    this.modalPanelEl.className = 'stapler-sim-modal';
    this.modalPanelEl.dataset.testid = 'sim-modal';
    this.modalBackdropEl.appendChild(this.modalPanelEl);

    this.modalBackdropEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === this.modalBackdropEl && this.activeModal !== 'settlement') {
        this.closeModals();
      }
    });
    this.hotbarEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.statusCardEl.addEventListener('pointerdown', (e) => e.stopPropagation());

    this.element.append(
      this.statusCardEl,
      this.toastEl,
      this.hotbarEl,
      this.modalBackdropEl,
    );
  }

  getActiveModal(): SimModalKind {
    return this.activeModal;
  }

  isModalOpen(): boolean {
    return this.activeModal !== null;
  }

  isBlockingGameplay(): boolean {
    return this.activeModal !== null;
  }

  openMarketModal(): void {
    this.activeModal = this.activeModal === 'market' ? null : 'market';
    this.syncModalVisibility();
    this.renderModal();
  }

  openSellBoxModal(): void {
    this.activeModal = 'sell_box';
    this.syncModalVisibility();
    this.renderModal();
  }

  openSettlementModal(report: DaySettlementReport): void {
    this.lastReport = report;
    this.activeModal = 'settlement';
    this.syncModalVisibility();
    this.renderModal();
  }

  closeModals(): void {
    if (this.activeModal === null) return;
    this.activeModal = null;
    this.syncModalVisibility();
  }

  showToast(message: string): void {
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
    }
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    this.toastTimer = setTimeout(() => {
      this.toastEl.hidden = true;
      this.toastTimer = null;
    }, 2400);
  }

  update(snapshot: SimulationHudSnapshot): void {
    this.snapshot = snapshot;
    this.renderStatus(snapshot);
    this.renderHotbar(snapshot);
    if (this.activeModal !== null) {
      this.renderModal();
    }
  }

  dispose(): void {
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.element.remove();
  }

  private syncModalVisibility(): void {
    this.modalBackdropEl.hidden = this.activeModal === null;
    this.callbacks.onModalChanged?.(this.activeModal);
  }

  private t(key: string, fallback: string): string {
    return this.i18n.getUi(key, fallback);
  }

  private renderStatus(snap: SimulationHudSnapshot): void {
    const remainingSec = Math.max(
      0,
      Math.ceil(snap.dayDurationSeconds - snap.dayElapsedSeconds),
    );
    const mins = Math.floor(remainingSec / 60);
    const secs = (remainingSec % 60).toString().padStart(2, '0');
    const pct = Math.round(snap.dayProgress * 100);
    const isDusk = snap.dayProgress >= 0.75;
    const daysLeft = Math.max(0, snap.daysPerMonth - snap.day + 1);
    const staminaPct = Math.round(
      (snap.stamina / Math.max(1, snap.maxStamina)) * 100,
    );

    const activeCrop = snap.crops[snap.activeCropId];
    const produceCount = activeCrop ? (snap.inventory[activeCrop.produceItemId] ?? 0) : 0;
    const boxedCount = activeCrop ? (snap.sellBox[activeCrop.produceItemId] ?? 0) : 0;
    const seedCount = activeCrop ? (snap.inventory[activeCrop.seedItemId] ?? 0) : 0;

    this.statusCardEl.innerHTML = '';

    const topRow = document.createElement('div');
    topRow.className = 'stapler-sim-row';

    const calBadge = document.createElement('span');
    calBadge.className = 'stapler-sim-badge';
    calBadge.dataset.testid = 'sim-calendar';
    calBadge.textContent = `${this.t('hud_month', 'Month')} ${snap.month} · ${this.t('hud_day', 'Day')} ${snap.day}/${snap.daysPerMonth}`;

    const clockLabel = document.createElement('span');
    clockLabel.className = `stapler-sim-clock ${isDusk ? 'is-dusk' : ''}`;
    clockLabel.dataset.testid = 'sim-clock';
    clockLabel.textContent = snap.clockPaused
      ? `${this.t('hud_paused_clock', 'Paused')} (${mins}:${secs})`
      : `${mins}:${secs}`;

    topRow.append(calBadge, clockLabel);

    const clockBar = document.createElement('div');
    clockBar.className = 'stapler-sim-bar-track';
    const clockFill = document.createElement('div');
    clockFill.className = `stapler-sim-bar-fill ${isDusk ? 'is-dusk' : 'is-day'}`;
    clockFill.style.width = `${pct}%`;
    clockBar.appendChild(clockFill);

    const econRow = document.createElement('div');
    econRow.className = 'stapler-sim-row';
    const moneyEl = document.createElement('span');
    moneyEl.className = 'stapler-sim-money';
    moneyEl.dataset.testid = 'sim-money';
    moneyEl.textContent = `${snap.money}g`;

    const quotaEl = document.createElement('span');
    quotaEl.className = 'stapler-sim-quota';
    quotaEl.dataset.testid = 'sim-quota';
    quotaEl.textContent = `${this.t('hud_quota', 'Quota')}: ${snap.currentQuota}g (${daysLeft}d)`;
    econRow.append(moneyEl, quotaEl);

    const stamLabel = document.createElement('div');
    stamLabel.className = 'stapler-sim-row stapler-sim-small';
    stamLabel.innerHTML = `<span>${this.t('hud_stamina', 'Stamina')}</span><span data-testid="sim-stamina">${snap.stamina}/${snap.maxStamina}</span>`;

    const stamBar = document.createElement('div');
    stamBar.className = 'stapler-sim-bar-track';
    const stamFill = document.createElement('div');
    stamFill.className = 'stapler-sim-bar-fill is-stamina';
    stamFill.style.width = `${staminaPct}%`;
    stamBar.appendChild(stamFill);

    const bagRow = document.createElement('div');
    bagRow.className = 'stapler-sim-bag';
    bagRow.dataset.testid = 'sim-bag';
    const cropLabel = activeCrop
      ? this.t(activeCrop.nameKey, activeCrop.id)
      : 'Crop';
    bagRow.textContent = `${this.t('hud_seeds', 'Seeds')}: ${seedCount} · ${cropLabel}: ${produceCount} · ${this.t('hud_sellbox', 'Sell Box')}: ${boxedCount}`;

    this.statusCardEl.append(topRow, clockBar, econRow, stamLabel, stamBar, bagRow);
  }

  private renderHotbar(snap: SimulationHudSnapshot): void {
    const activeCrop = snap.crops[snap.activeCropId];
    const seedCount = activeCrop ? (snap.inventory[activeCrop.seedItemId] ?? 0) : 0;
    const hotbarKey = `${snap.activeTool}|${seedCount}|${this.activeModal ?? 'none'}`;
    if (hotbarKey === this.lastHotbarKey) {
      return;
    }
    this.lastHotbarKey = hotbarKey;

    this.hotbarEl.innerHTML = '';

    const tools: Array<{ id: FarmToolKind; key: string; label: string }> = [
      { id: 'smart', key: '1', label: this.t('tool_smart', 'Smart') },
      { id: 'hoe', key: '2', label: this.t('tool_hoe', 'Hoe') },
      { id: 'seed', key: '3', label: `${this.t('tool_seed', 'Seeds')} (${seedCount})` },
      { id: 'water', key: '4', label: this.t('tool_water', 'Water') },
      { id: 'harvest', key: '5', label: this.t('tool_harvest', 'Harvest') },
    ];

    for (const tool of tools) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.testid = `tool-${tool.id}`;
      btn.className = `stapler-sim-tool-btn ${snap.activeTool === tool.id ? 'is-active' : ''}`;
      btn.textContent = `[${tool.key}] ${tool.label}`;
      btn.onclick = () => this.callbacks.onSelectTool(tool.id);
      this.hotbarEl.appendChild(btn);
    }

    const sep = document.createElement('div');
    sep.className = 'stapler-sim-sep';
    this.hotbarEl.appendChild(sep);

    const marketBtn = document.createElement('button');
    marketBtn.type = 'button';
    marketBtn.dataset.testid = 'btn-market';
    marketBtn.className = `stapler-sim-action-btn ${this.activeModal === 'market' ? 'is-active' : ''}`;
    marketBtn.textContent = `[M] ${this.t('hud_market', 'Market')}`;
    marketBtn.onclick = () => this.openMarketModal();

    const endDayBtn = document.createElement('button');
    endDayBtn.type = 'button';
    endDayBtn.dataset.testid = 'btn-end-day';
    endDayBtn.className = 'stapler-sim-action-btn';
    endDayBtn.textContent = this.t('hud_end_day', 'End Day');
    endDayBtn.onclick = () => this.callbacks.onEndDay();

    const pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.dataset.testid = 'btn-pause';
    pauseBtn.className = 'stapler-sim-action-btn';
    pauseBtn.textContent = `[Esc] ${this.t('hud_pause', 'Pause')}`;
    pauseBtn.onclick = () => this.callbacks.onTogglePause();

    this.hotbarEl.append(marketBtn, endDayBtn, pauseBtn);
  }

  private renderModal(): void {
    const snap = this.snapshot;
    if (!snap || this.activeModal === null) return;

    this.modalPanelEl.innerHTML = '';
    if (this.activeModal === 'market') {
      this.renderMarketModal(snap);
    } else if (this.activeModal === 'sell_box') {
      this.renderSellBoxModal(snap);
    } else if (this.activeModal === 'settlement' && this.lastReport) {
      this.renderSettlementModal(snap, this.lastReport);
    }
  }

  private renderMarketModal(snap: SimulationHudSnapshot): void {
    const header = this.buildModalHeader(
      this.t('market_title', 'Market Board'),
      () => this.closeModals(),
    );
    this.modalPanelEl.appendChild(header);

    const subtitle = document.createElement('div');
    subtitle.className = 'stapler-sim-modal-sub';
    subtitle.textContent = `${this.t('hud_day', 'Day')} ${snap.day} · ${this.t('market_sub', 'Prices randomize daily. Buy seeds or inspect Sell Box rates.')}`;
    this.modalPanelEl.appendChild(subtitle);

    const list = document.createElement('div');
    list.className = 'stapler-sim-modal-list';

    for (const entry of snap.marketEntries) {
      const crop = snap.crops[entry.cropId];
      if (!crop) continue;

      const row = document.createElement('div');
      row.className = 'stapler-sim-modal-row';

      const info = document.createElement('div');
      info.className = 'stapler-sim-modal-info';
      const arrow =
        entry.trend === 'up'
          ? `▲ +${entry.delta}g`
          : entry.trend === 'down'
            ? `▼ ${entry.delta}g`
            : '— 0g';

      const nameEl = document.createElement('div');
      nameEl.className = 'stapler-sim-modal-name';
      nameEl.textContent = `${this.t(crop.nameKey, crop.id)} — ${entry.price}g (${arrow})`;

      const rangeEl = document.createElement('div');
      rangeEl.className = 'stapler-sim-modal-detail';
      const heldSeeds = snap.inventory[crop.seedItemId] ?? 0;
      const heldProduce = snap.inventory[crop.produceItemId] ?? 0;
      rangeEl.textContent = `${this.t('market_range', 'Range')}: ${crop.minSellPrice}g–${crop.maxSellPrice}g · ${this.t('hud_seeds', 'Seeds')}: ${heldSeeds} · ${this.t('market_held', 'In Bag')}: ${heldProduce}`;
      info.append(nameEl, rangeEl);

      const actions = document.createElement('div');
      actions.className = 'stapler-sim-modal-actions';

      const buy1 = document.createElement('button');
      buy1.type = 'button';
      buy1.dataset.testid = `buy-seed-1-${crop.id}`;
      buy1.className = 'stapler-btn stapler-btn-primary';
      buy1.disabled = snap.money < crop.seedCost;
      buy1.textContent = `+1 ${this.t('market_seed_btn', 'Seed')} (${crop.seedCost}g)`;
      buy1.onclick = () => this.callbacks.onBuySeeds(crop.id, 1);

      const buy5 = document.createElement('button');
      buy5.type = 'button';
      buy5.dataset.testid = `buy-seed-5-${crop.id}`;
      buy5.className = 'stapler-btn';
      buy5.disabled = snap.money < crop.seedCost * 5;
      buy5.textContent = `+5 (${crop.seedCost * 5}g)`;
      buy5.onclick = () => this.callbacks.onBuySeeds(crop.id, 5);

      actions.append(buy1, buy5);
      row.append(info, actions);
      list.appendChild(row);
    }

    const footer = document.createElement('div');
    footer.className = 'stapler-sim-modal-footer';
    footer.textContent = `${this.t('sellbox_est', 'Estimated Sell Box payout tonight')}: ${snap.sellBoxEstimatedPayout}g`;

    this.modalPanelEl.append(list, footer);
  }

  private renderSellBoxModal(snap: SimulationHudSnapshot): void {
    const header = this.buildModalHeader(
      this.t('sellbox_title', 'Shipping Sell Box'),
      () => this.closeModals(),
    );
    this.modalPanelEl.appendChild(header);

    const sub = document.createElement('div');
    sub.className = 'stapler-sim-modal-sub';
    sub.textContent = this.t(
      'sellbox_sub',
      'Items inside the Sell Box ship automatically at the end of the day at today’s market price.',
    );
    this.modalPanelEl.appendChild(sub);

    const list = document.createElement('div');
    list.className = 'stapler-sim-modal-list';

    for (const crop of Object.values(snap.crops)) {
      const held = snap.inventory[crop.produceItemId] ?? 0;
      const boxed = snap.sellBox[crop.produceItemId] ?? 0;
      const price =
        snap.marketEntries.find((m) => m.cropId === crop.id)?.price ??
        crop.baseSellPrice;

      const row = document.createElement('div');
      row.className = 'stapler-sim-modal-row';

      const info = document.createElement('div');
      info.className = 'stapler-sim-modal-info';
      const nameEl = document.createElement('div');
      nameEl.className = 'stapler-sim-modal-name';
      nameEl.textContent = `${this.t(crop.nameKey, crop.id)} · ${price}g ${this.t('sellbox_each', 'each')}`;

      const detailEl = document.createElement('div');
      detailEl.className = 'stapler-sim-modal-detail';
      detailEl.textContent = `${this.t('market_held', 'In Bag')}: ${held} · ${this.t('hud_sellbox', 'Sell Box')}: ${boxed} (${boxed * price}g)`;
      info.append(nameEl, detailEl);

      const actions = document.createElement('div');
      actions.className = 'stapler-sim-modal-actions';

      const dep1 = document.createElement('button');
      dep1.type = 'button';
      dep1.dataset.testid = `sellbox-deposit-1-${crop.id}`;
      dep1.className = 'stapler-btn stapler-btn-primary';
      dep1.disabled = held <= 0;
      dep1.textContent = this.t('sellbox_deposit_1', 'Put 1');
      dep1.onclick = () => this.callbacks.onDepositSellBox(crop.produceItemId, 1);

      const depAll = document.createElement('button');
      depAll.type = 'button';
      depAll.dataset.testid = `sellbox-deposit-all-${crop.id}`;
      depAll.className = 'stapler-btn';
      depAll.disabled = held <= 0;
      depAll.textContent = this.t('sellbox_deposit_all', 'Put All');
      depAll.onclick = () => this.callbacks.onDepositSellBox(crop.produceItemId, held);

      const take1 = document.createElement('button');
      take1.type = 'button';
      take1.dataset.testid = `sellbox-withdraw-1-${crop.id}`;
      take1.className = 'stapler-btn';
      take1.disabled = boxed <= 0;
      take1.textContent = this.t('sellbox_take_1', 'Take 1');
      take1.onclick = () => this.callbacks.onWithdrawSellBox(crop.produceItemId, 1);

      actions.append(dep1, depAll, take1);
      row.append(info, actions);
      list.appendChild(row);
    }

    const footer = document.createElement('div');
    footer.className = 'stapler-sim-modal-footer';
    footer.textContent = `${this.t('sellbox_est', 'Estimated Sell Box payout tonight')}: ${snap.sellBoxEstimatedPayout}g`;

    this.modalPanelEl.append(list, footer);
  }

  private renderSettlementModal(
    snap: SimulationHudSnapshot,
    report: DaySettlementReport,
  ): void {
    const titleText = report.monthEnded
      ? report.quotaPassed
        ? this.t('settle_month_cleared', 'Monthly Quota Paid!')
        : this.t('settle_auction_lost', 'Farm Sold at Auction')
      : `${this.t('settle_day_complete', 'Day Complete')} — ${this.t('hud_month', 'Month')} ${report.monthCompleted} · ${this.t('hud_day', 'Day')} ${report.dayCompleted}`;

    const header = document.createElement('div');
    header.className = 'stapler-pause-header';
    const h2 = document.createElement('h2');
    h2.textContent = titleText;
    header.appendChild(h2);
    this.modalPanelEl.appendChild(header);

    if (report.justReachedMvpGoal) {
      const mvpBanner = document.createElement('div');
      mvpBanner.className = 'stapler-sim-mvp-banner';
      mvpBanner.dataset.testid = 'mvp-goal-banner';
      mvpBanner.textContent = this.t(
        'mvp_goal_banner',
        'First Onion Sold! — Milestone 1 MVP Goal Reached!',
      );
      this.modalPanelEl.appendChild(mvpBanner);
    }

    const list = document.createElement('div');
    list.className = 'stapler-sim-modal-list';

    if (report.soldItems.length === 0) {
      const emptyRow = document.createElement('div');
      emptyRow.className = 'stapler-sim-modal-row';
      emptyRow.textContent = this.t('settle_none_sold', 'No crops were shipped in the Sell Box tonight.');
      list.appendChild(emptyRow);
    } else {
      for (const item of report.soldItems) {
        const crop = snap.crops[item.cropId];
        const cropName = crop ? this.t(crop.nameKey, crop.id) : item.cropId;
        const row = document.createElement('div');
        row.className = 'stapler-sim-modal-row';
        row.textContent = `${cropName} × ${item.quantity} @ ${item.unitPrice}g = +${item.subtotal}g`;
        list.appendChild(row);
      }
    }

    const summary = document.createElement('div');
    summary.className = 'stapler-sim-modal-row';
    summary.textContent = `${this.t('settle_crops_grown', 'Crops grown overnight')}: ${report.cropsGrown} · ${this.t('settle_balance', 'Cash Balance')}: ${report.moneyAfter}g`;
    list.appendChild(summary);

    if (report.monthEnded) {
      const quotaRow = document.createElement('div');
      quotaRow.className = 'stapler-sim-modal-row';
      quotaRow.textContent = report.quotaPassed
        ? `${this.t('settle_paid_quota', 'Paid Monthly Bank Quota')}: -${report.quotaPaid}g · ${this.t('settle_next_quota', 'Next Month Quota')}: ${report.nextQuota}g`
        : this.t(
            'settle_failed_quota',
            'You did not have enough gold to cover the bank’s monthly deadline. Your homestead was auctioned.',
          );
      list.appendChild(quotaRow);
    }

    const footer = document.createElement('div');
    footer.className = 'stapler-sim-modal-footer';

    if (snap.runStatus === 'auction_lost') {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.dataset.testid = 'sim-new-run';
      retryBtn.className = 'stapler-btn stapler-btn-primary';
      retryBtn.textContent = this.t('settle_new_run', 'Start New Run');
      retryBtn.onclick = () => {
        this.closeModals();
        this.callbacks.onNewRun();
      };
      footer.appendChild(retryBtn);
    } else {
      const contBtn = document.createElement('button');
      contBtn.type = 'button';
      contBtn.dataset.testid = 'sim-continue-day';
      contBtn.className = 'stapler-btn stapler-btn-primary';
      contBtn.textContent = report.justReachedMvpGoal
        ? this.t('settle_continue_farming', 'Continue Farming')
        : this.t('settle_next_morning', 'Start Next Day');
      contBtn.onclick = () => this.closeModals();
      footer.appendChild(contBtn);
    }

    this.modalPanelEl.append(list, footer);
  }

  private buildModalHeader(titleText: string, onClose: () => void): HTMLDivElement {
    const header = document.createElement('div');
    header.className = 'stapler-pause-header';
    const h2 = document.createElement('h2');
    h2.textContent = titleText;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'stapler-btn';
    closeBtn.textContent = this.t('modal_close', 'Close');
    closeBtn.onclick = onClose;
    header.append(h2, closeBtn);
    return header;
  }
}
