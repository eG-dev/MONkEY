import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, signal, ViewChild, viewChildren } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TuiButton } from '@taiga-ui/core';
import { TranslocoDirective } from '@jsverse/transloco';

import { AccountsService } from '../../services/accounts/accounts.service';
import { AuthenticationService } from '../../services/authentication/authentication.service';
import { LanguageService } from '../../services/language/language.service';
import { SharedAccount } from '../../models/accounts/shared-account';
import { LedgerEntry } from '../../models/accounts/ledger-entry';
import { LedgerHistory } from '../../models/accounts/ledger-history';
import { MissedAllowancePolicy } from '../../models/accounts/missed-allowance-policy';
import { CurrencyAmountPipe } from '../../pipes/currency-amount/currency-amount.pipe';
import { AmountTonePipe } from '../../pipes/amount-tone/amount-tone.pipe';
import { AccountAllowance, type AllowancePanelView } from '../account-allowance/account-allowance';
import { ModalDialog } from '../modal-dialog/modal-dialog';
import { AccountAvatar } from '../account-avatar/account-avatar';
import { AccountCreditRuns } from '../account-credit-runs/account-credit-runs';
import { AccountMembers } from '../account-members/account-members';
import { isSupportedStillImage } from './image-source';

type DetailsTab = 'overview' | 'bookings' | 'members';

const cropStageSize = 260;

@Component({
  selector: 'app-account-details',
  imports: [
    FormsModule,
    RouterLink,
    TuiButton,
    TranslocoDirective,
    CurrencyAmountPipe,
    AmountTonePipe,
    NgTemplateOutlet,
    ModalDialog,
    AccountAvatar,
    AccountAllowance,
    AccountCreditRuns,
    AccountMembers,
  ],
  templateUrl: './account-details.html',
  styleUrl: './account-details.scss',
})
export class AccountDetails {
  @ViewChild(AccountAllowance) private allowanceComponent?: AccountAllowance;
  protected readonly auth = inject(AuthenticationService);
  protected readonly language = inject(LanguageService);
  private readonly service = inject(AccountsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly parameters = toSignal(this.route.paramMap);
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');
  @ViewChild('cropStage') private cropStage?: ElementRef<HTMLElement>;
  @ViewChild('imageUpload') private imageUpload?: ElementRef<HTMLInputElement>;

  protected readonly account = signal<SharedAccount | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly interactive = signal(false);
  protected readonly error = signal('');
  protected readonly formError = signal('');
  protected readonly saved = signal('');
  protected readonly lifecycleDialog = signal<'delete' | 'reactivate' | null>(null);
  protected readonly lifecycleError = signal('');
  protected readonly missedPolicyRequired = signal(false);
  protected readonly missedPolicies = MissedAllowancePolicy;
  protected missedAllowancePolicy: MissedAllowancePolicy | null = null;
  protected readonly renaming = signal(false);
  protected readonly renameError = signal('');
  protected readonly imageDialog = signal(false);
  protected readonly imageError = signal('');
  protected readonly imagePreview = signal<string | null>(null);
  protected readonly imageDirty = signal(false);
  protected readonly imageLoading = signal(false);
  protected readonly cropSource = signal<string | null>(null);
  protected readonly cropWidth = signal(0);
  protected readonly cropHeight = signal(0);
  protected readonly cropZoom = signal(1);
  protected readonly cropX = signal(0);
  protected readonly cropY = signal(0);
  protected readonly cropping = signal(false);
  protected readonly cropStageSize = cropStageSize;
  protected readonly cropScale = computed(() => cropStageSize / Math.min(this.cropWidth(), this.cropHeight()) * this.cropZoom());
  private imageFile: File | null = null;
  private imageObjectUrl = '';
  private cropBitmap: ImageBitmap | null = null;
  private cropDrag: { id: number; x: number; y: number; startX: number; startY: number; width: number } | null = null;
  private imageSelection = 0;
  protected name = '';
  protected readonly source = signal<'deposit' | 'withdrawal'>('deposit');
  protected readonly confirmingOpening = signal(false);
  protected readonly transactionDialog = signal(false);
  protected readonly history = signal<LedgerEntry[]>([]);
  protected readonly historyTimezone = signal('UTC');
  protected readonly historyLoading = signal(true);
  protected readonly historyError = signal('');
  protected readonly historyPage = signal(0);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly allowanceView = signal<AllowancePanelView>({ state: null, loading: true, error: '' });
  protected readonly membersVisible = signal(true);
  protected readonly selectedTab = signal<DetailsTab>('overview');
  protected readonly tabs = computed<DetailsTab[]>(() => [
    'overview',
    ...(this.account()?.balance !== null ? ['bookings' as const] : []),
    ...(this.auth.isManager() && this.membersVisible() ? ['members' as const] : []),
  ]);
  protected readonly activeTab = computed(() => (this.tabs().includes(this.selectedTab()) ? this.selectedTab() : 'overview'));
  protected readonly allowanceOnly = signal(false);
  protected readonly historyTotal = signal(0);
  protected readonly historyPageCount = computed(() => Math.ceil(this.historyTotal() / 10));
  protected readonly hasFailedCredit = computed(() =>
    this.allowanceView().state?.recentExecutions.some((execution) => execution.status === 'failed') ?? false,
  );

  protected amount = '';
  protected comment = '';
  private openingKey = '';
  private openingPayload = '';
  private transactionKey = '';
  private transactionPayload = '';
  private historyPages: LedgerHistory[] = [];
  private loadedId: string | null = null;
  private historyRevision = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.imageSelection++;
      this.releaseCrop();
      this.releaseImagePreview();
    });
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    const initial = this.service.consume(`/accounts/${id}`);

    if (initial) {
      this.loadedId = id;
      this.account.set(initial.account);
      this.error.set(initial.error);
    }

    effect(() => {
      const currentId = this.parameters()?.get('id');

      if (currentId && currentId !== this.loadedId) {
        this.loadedId = currentId;
        void this.load(currentId);
      }
    });

    afterNextRender(() => {
      this.interactive.set(true);

      if (this.account()?.balance !== null) {
        void this.loadHistory();
      }
    });
  }

  protected selectTab(tab: DetailsTab, focus = false): void {
    this.selectedTab.set(tab);

    if (focus) {
      this.tabButtons().find((button) => button.nativeElement.id === `account-details-tab-${tab}`)?.nativeElement.focus();
    }
  }

  protected navigateTabs(event: KeyboardEvent, tab: DetailsTab): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      return;
    }

    event.preventDefault();
    const tabs = this.tabs();
    const index = tabs.indexOf(tab);
    const next = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? tabs.length - 1
        : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    this.selectTab(tabs[next], true);
  }

  protected toggleAllowanceOnly(): void {
    if (!this.interactive() || this.historyLoading()) {
      return;
    }

    this.allowanceOnly.update((value) => !value);
    this.historyPages = [];
    this.historyPage.set(0);
    this.nextCursor.set(null);
    void this.loadHistory();
  }

  protected openLifecycle(action: 'delete' | 'reactivate'): void {
    const account = this.account();

    if (!account || !this.auth.isManager() || !this.interactive() || this.busy()) {
      return;
    }

    if ((action === 'delete' && account.purgeAtUtc) || (action === 'reactivate' && !account.purgeAtUtc)) {
      return;
    }

    this.lifecycleError.set('');
    this.missedPolicyRequired.set(false);
    this.missedAllowancePolicy = null;
    this.lifecycleDialog.set(action);
  }

  protected async confirmLifecycle(): Promise<void> {
    const account = this.account();
    const action = this.lifecycleDialog();

    if (!account || !action || !this.auth.isManager() || !this.interactive() || this.busy()) {
      return;
    }

    if (action === 'reactivate' && this.missedPolicyRequired() && !this.missedAllowancePolicy) {
      this.lifecycleError.set('accounts.errors.missed_allowance_policy_required');
      return;
    }

    this.busy.set(true);
    this.lifecycleError.set('');

    try {
      if (action === 'delete') {
        await this.service.remove(account.id);
        this.lifecycleDialog.set(null);
        await this.router.navigate(['/accounts']);
      } else {
        await this.service.reactivate(account.id, this.missedAllowancePolicy);
        this.lifecycleDialog.set(null);
        await this.reload();
        this.saved.set('accounts.reactivated');
      }
    } catch (failure: unknown) {
      const error = this.service.errorKey(failure);

      if (error === 'accounts.errors.missed_allowance_policy_required') {
        this.missedPolicyRequired.set(true);
      }

      this.lifecycleError.set(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected openRename(): void {
    const account = this.account();

    if (!account || !this.auth.isManager() || account.purgeAtUtc || this.busy() || !this.interactive()) {
      return;
    }

    this.name = account.name;
    this.renameError.set('');
    this.renaming.set(true);
  }

  protected openImage(): void {
    const account = this.account();

    if (!account || !this.auth.isManager() || account.purgeAtUtc || this.busy() || !this.interactive()) {
      return;
    }

    this.releaseImagePreview();
    this.releaseCrop();
    this.imageFile = null;
    this.imagePreview.set(account.imageUrl);
    this.imageDirty.set(false);
    this.imageError.set('');
    this.imageDialog.set(true);
  }

  protected closeImage(): void {
    this.imageSelection++;
    this.imageDialog.set(false);
    this.imageLoading.set(false);
    this.cropping.set(false);
    this.releaseCrop();
    this.releaseImagePreview();
  }

  protected async chooseImage(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const selection = ++this.imageSelection;

    if (!file) {
      return;
    }

    this.imageError.set('');

    if (file.size > 20 * 1024 * 1024) {
      this.imageError.set('accounts.errors.image_too_large');
      return;
    }

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      this.imageError.set('accounts.errors.invalid_image');
      return;
    }

    this.imageLoading.set(true);

    try {
      if (!await isSupportedStillImage(file)) {
        if (selection === this.imageSelection && this.imageDialog()) {
          this.imageError.set('accounts.errors.invalid_image');
        }
        return;
      }

      if (selection !== this.imageSelection || !this.imageDialog()) {
        return;
      }

      const bitmap = await createImageBitmap(file);
      const valid = bitmap.width <= 16384 && bitmap.height <= 16384 && bitmap.width * bitmap.height <= 64_000_000;

      if (selection !== this.imageSelection || !this.imageDialog()) {
        bitmap.close();
        return;
      }

      if (!valid) {
        bitmap.close();
        this.imageError.set('accounts.errors.image_dimensions');
        return;
      }

      this.releaseCrop();
      this.cropBitmap = bitmap;
      this.cropWidth.set(bitmap.width);
      this.cropHeight.set(bitmap.height);
      this.cropZoom.set(1);
      this.cropX.set((cropStageSize - bitmap.width * this.cropScale()) / 2);
      this.cropY.set((cropStageSize - bitmap.height * this.cropScale()) / 2);
      this.cropSource.set(URL.createObjectURL(file));
      requestAnimationFrame(() => this.cropStage?.nativeElement.focus());
    } catch {
      if (selection === this.imageSelection && this.imageDialog()) {
        this.releaseCrop();
        this.imageError.set('accounts.errors.invalid_image');
      }
    } finally {
      if (selection === this.imageSelection) {
        this.imageLoading.set(false);
      }
    }
  }

  protected changeCropZoom(value: number): void {
    const previousScale = this.cropScale();
    const centerX = (cropStageSize / 2 - this.cropX()) / previousScale;
    const centerY = (cropStageSize / 2 - this.cropY()) / previousScale;

    this.cropZoom.set(Math.max(1, Math.min(4, value)));
    this.moveCrop(cropStageSize / 2 - centerX * this.cropScale(), cropStageSize / 2 - centerY * this.cropScale());
  }

  protected startCropDrag(event: PointerEvent): void {
    const stage = event.currentTarget as HTMLElement;

    if (this.cropping() || !event.isPrimary || event.button !== 0) {
      return;
    }

    this.cropDrag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: this.cropX(),
      startY: this.cropY(),
      width: stage.getBoundingClientRect().width,
    };
    stage.setPointerCapture(event.pointerId);
    stage.focus();
  }

  protected moveCropDrag(event: PointerEvent): void {
    const drag = this.cropDrag;

    if (drag && drag.id === event.pointerId && drag.width > 0) {
      const ratio = cropStageSize / drag.width;
      this.moveCrop(drag.startX + (event.clientX - drag.x) * ratio, drag.startY + (event.clientY - drag.y) * ratio);
    }
  }

  protected endCropDrag(event: PointerEvent): void {
    if (this.cropDrag?.id === event.pointerId) {
      this.cropDrag = null;
    }
  }

  protected cropKey(event: KeyboardEvent): void {
    if (this.cropping()) {
      return;
    }

    const step = event.shiftKey ? 40 : 10;

    switch (event.key) {
      case 'ArrowLeft':
        this.moveCrop(this.cropX() + step, this.cropY());
        break;
      case 'ArrowRight':
        this.moveCrop(this.cropX() - step, this.cropY());
        break;
      case 'ArrowUp':
        this.moveCrop(this.cropX(), this.cropY() + step);
        break;
      case 'ArrowDown':
        this.moveCrop(this.cropX(), this.cropY() - step);
        break;
      case '+':
      case '=':
        this.changeCropZoom(this.cropZoom() + 0.1);
        break;
      case '-':
        this.changeCropZoom(this.cropZoom() - 0.1);
        break;
      default:
        return;
    }

    event.preventDefault();
  }

  protected discardCrop(): void {
    this.imageSelection++;
    this.releaseCrop();
    this.imageError.set('');
    requestAnimationFrame(() => this.imageUpload?.nativeElement.focus());
  }

  protected async applyCrop(): Promise<void> {
    const bitmap = this.cropBitmap;

    if (!bitmap || this.cropping()) {
      return;
    }

    const selection = this.imageSelection;
    this.cropping.set(true);
    this.imageError.set('');

    try {
      const canvas = document.createElement('canvas');
      const sourceSize = cropStageSize / this.cropScale();
      const size = Math.max(1, Math.min(512, Math.round(sourceSize)));
      const context = canvas.getContext('2d');

      if (!context) {
        throw new Error('Canvas is unavailable');
      }

      canvas.width = size;
      canvas.height = size;
      context.drawImage(bitmap, -this.cropX() / this.cropScale(), -this.cropY() / this.cropScale(), sourceSize, sourceSize, 0, 0, size, size);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));

      if (selection !== this.imageSelection || !this.imageDialog()) {
        return;
      }

      if (!blob) {
        throw new Error('Image encoding failed');
      }

      const file = new File([blob], 'account-image.png', { type: 'image/png' });
      const url = URL.createObjectURL(blob);

      this.releaseImagePreview();
      this.imageFile = file;
      this.imageObjectUrl = url;
      this.imagePreview.set(this.imageObjectUrl);
      this.imageDirty.set(true);
      this.releaseCrop();
      requestAnimationFrame(() => this.imageUpload?.nativeElement.focus());
    } catch {
      if (selection === this.imageSelection && this.imageDialog()) {
        this.imageError.set('accounts.errors.image_processing_failed');
      }
    } finally {
      if (selection === this.imageSelection) {
        this.cropping.set(false);
      }
    }
  }

  private moveCrop(x: number, y: number): void {
    this.cropX.set(Math.min(0, Math.max(cropStageSize - this.cropWidth() * this.cropScale(), x)));
    this.cropY.set(Math.min(0, Math.max(cropStageSize - this.cropHeight() * this.cropScale(), y)));
  }

  private releaseCrop(): void {
    const source = this.cropSource();

    if (source) {
      URL.revokeObjectURL(source);
      this.cropSource.set(null);
    }

    this.cropBitmap?.close();
    this.cropBitmap = null;
    this.cropDrag = null;
  }

  protected removeImageDraft(): void {
    this.imageSelection++;
    this.releaseImagePreview();
    this.imageFile = null;
    this.imagePreview.set(null);
    this.imageDirty.set(true);
    this.imageError.set('');
  }

  protected async saveImage(): Promise<void> {
    const account = this.account();

    if (
      !account || account.purgeAtUtc || !this.imageDirty() || this.imageLoading() || this.cropSource() ||
      this.busy() || !this.interactive() || !this.auth.isManager()
    ) {
      return;
    }

    this.busy.set(true);
    this.imageError.set('');

    try {
      if (this.imageFile) {
        await this.service.replaceImage(account.id, this.imageFile);
      } else {
        await this.service.removeImage(account.id);
      }

      const updated = await this.service.find(account.id);

      if (this.account()?.id === account.id) {
        this.account.set(updated);
        this.saved.set('accounts.imageSaved');
        this.closeImage();
      }
    } catch (failure: unknown) {
      this.imageError.set(this.service.errorKey(failure));
    } finally {
      this.busy.set(false);
    }
  }

  private releaseImagePreview(): void {
    if (this.imageObjectUrl) {
      URL.revokeObjectURL(this.imageObjectUrl);
      this.imageObjectUrl = '';
    }
  }

  protected async saveName(): Promise<void> {
    const account = this.account();
    const name = this.name.trim();

    if (!account || account.purgeAtUtc || !this.renaming() || !this.auth.isManager() || this.busy() || !this.interactive()) {
      return;
    }

    if (!name || name.length > 40) {
      this.renameError.set('accounts.errors.invalid_account_name');
      return;
    }

    this.busy.set(true);
    this.renameError.set('');

    try {
      const updated = await this.service.update(account.id, name);

      if (this.account()?.id === account.id) {
        this.account.set(updated);
        this.renaming.set(false);
      }
    } catch (failure: unknown) {
      this.renameError.set(this.service.errorKey(failure));
    } finally {
      this.busy.set(false);
    }
  }

  protected chooseSource(source: 'deposit' | 'withdrawal'): void {
    this.source.set(source);
    this.formError.set('');
  }

  protected async postTransaction(): Promise<void> {
    const account = this.account();
    const source = this.source();

    if (!account || account.purgeAtUtc || !this.auth.isManager() || account.balance === null || this.busy() || !this.interactive()) {
      return;
    }

    const amount = this.canonicalAmount(this.amount, false);

    if (!amount || amount === '0.00') {
      this.formError.set('accounts.errors.invalid_transaction_amount');
      return;
    }

    const comment = this.comment.trim();
    const payload = JSON.stringify({ accountId: account.id, source, amount, comment });

    if (payload !== this.transactionPayload) {
      this.transactionPayload = payload;
      this.transactionKey = crypto.randomUUID();
    }

    this.busy.set(true);
    this.formError.set('');
    this.saved.set('');

    try {
      await this.service.postTransaction(account.id, source, amount, comment, this.transactionKey);

      if (this.account()?.id === account.id) {
        this.transactionPayload = '';
        this.amount = '';
        this.comment = '';
        this.transactionDialog.set(false);
        this.saved.set(source === 'deposit' ? 'accounts.depositSaved' : 'accounts.withdrawalSaved');
        const refreshed = await this.service.find(account.id);

        if (this.account()?.id === account.id) {
          this.account.set(refreshed);
          await this.loadHistory();
        }
      }
    } catch (failure: unknown) {
      this.formError.set(this.service.errorKey(failure));
    } finally {
      this.busy.set(false);
    }
  }

  protected confirmOpening(): void {
    if (!this.auth.isManager() || this.account()?.purgeAtUtc || this.busy() || !this.interactive()) {
      return;
    }

    if (this.canonicalAmount(this.amount, true) === null) {
      this.formError.set('accounts.errors.invalid_opening_amount');
      return;
    }

    this.formError.set('');
    this.confirmingOpening.set(true);
  }

  protected openingPreview(): string {
    return this.canonicalAmount(this.amount, true) ?? '0.00';
  }

  protected async postOpening(): Promise<void> {
    const account = this.account();
    const amount = this.canonicalAmount(this.amount, true);

    if (!account || account.purgeAtUtc || !this.auth.isManager() || account.balance !== null || amount === null || this.busy() || !this.interactive()) {
      return;
    }

    const comment = this.comment.trim();
    const payload = JSON.stringify({ accountId: account.id, amount, comment });

    if (payload !== this.openingPayload) {
      this.openingPayload = payload;
      this.openingKey = crypto.randomUUID();
    }

    this.busy.set(true);
    this.formError.set('');

    try {
      const entry = await this.service.postOpening(account.id, amount, comment, this.openingKey);

      if (this.account()?.id === account.id) {
        this.account.set({ ...account, balance: entry.amount, currency: entry.currency, openingEntry: entry });
        this.amount = '';
        this.comment = '';
        this.saved.set('accounts.openingSaved');
        await this.loadHistory();
      }
    } catch (failure: unknown) {
      this.formError.set(this.service.errorKey(failure));
    } finally {
      this.confirmingOpening.set(false);
      this.busy.set(false);
    }
  }

  protected historyDate(value: string, withTime = true): string {
    return new Intl.DateTimeFormat(this.language.locale(), {
      dateStyle: 'medium',
      timeStyle: withTime ? 'medium' : undefined,
      timeZone: this.historyTimezone(),
    }).format(new Date(value));
  }

  protected async nextHistory(): Promise<void> {
    const cursor = this.nextCursor();

    if (cursor && !this.historyLoading()) {
      await this.loadHistory(cursor, this.historyPage() + 1);
    }
  }

  protected previousHistory(): void {
    const page = this.historyPage() - 1;
    const cached = this.historyPages[page];

    if (cached && !this.historyLoading()) {
      this.historyTimezone.set(cached.timezone);
      this.history.set(cached.entries);
      this.nextCursor.set(cached.nextCursor);
      this.historyTotal.set(cached.totalCount);
      this.historyPage.set(page);
      this.historyError.set('');
    }
  }

  protected async reload(): Promise<void> {
    if (this.loadedId) {
      await this.load(this.loadedId);
    }
  }

  protected reloadAllowance(): void {
    void this.allowanceComponent?.load();
  }

  protected retryHistory(): void {
    void this.loadHistory();
  }

  private async load(id: string): Promise<void> {
    this.historyRevision++;
    this.account.set(null);
    this.allowanceView.set({ state: null, loading: true, error: '' });
    this.loading.set(true);
    this.history.set([]);
    this.historyError.set('');
    this.nextCursor.set(null);
    this.historyPage.set(0);
    this.historyTotal.set(0);
    this.selectedTab.set('overview');
    this.allowanceOnly.set(false);
    this.membersVisible.set(true);
    this.historyPages = [];
    this.error.set('');
    this.formError.set('');
    this.saved.set('');

    try {
      const account = await this.service.find(id);

      if (id === this.loadedId) {
        this.account.set(account);

        if (this.interactive() && account.balance !== null) {
          await this.loadHistory();
        }
      }
    } catch (failure: unknown) {
      if (id === this.loadedId) {
        this.error.set(this.service.errorKey(failure));
      }
    } finally {
      if (id === this.loadedId) {
        this.loading.set(false);
      }
    }
  }

  private canonicalAmount(value: string, signed: boolean): string | null {
    const decimal = new Intl.NumberFormat(this.language.locale()).formatToParts(1.1).find((part) => part.type === 'decimal')?.value ?? '.';
    const input = value.trim();
    const canonical = input.replace(decimal, '.');

    if (
      (decimal !== '.' && input.includes('.')) ||
      !/^-?[0-9]{1,17}(?:\.[0-9]{1,2})?$/.test(canonical) ||
      (!signed && canonical.startsWith('-'))
    ) {
      return null;
    }

    const negative = canonical.startsWith('-');
    const [whole, fraction = ''] = (negative ? canonical.slice(1) : canonical).split('.');
    const magnitude = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));

    if (magnitude > (negative ? 9223372036854775808n : 9223372036854775807n)) {
      return null;
    }

    return `${negative && magnitude !== 0n ? '-' : ''}${magnitude / 100n}.${(magnitude % 100n).toString().padStart(2, '0')}`;
  }

  private async loadHistory(cursor: string | null = null, page = 0): Promise<void> {
    const id = this.account()?.id;

    if (!id) {
      return;
    }

    const revision = ++this.historyRevision;
    const allowanceOnly = this.allowanceOnly();
    this.historyLoading.set(true);
    this.historyError.set('');

    try {
      let result: LedgerHistory;

      try {
        result = await this.service.history(id, cursor, allowanceOnly);
      } catch (failure: unknown) {
        if (!this.service.historyRetentionChanged(failure) || this.account()?.id !== id || revision !== this.historyRevision) {
          throw failure;
        }

        this.historyPages = [];
        this.history.set([]);
        this.nextCursor.set(null);
        this.historyPage.set(0);
        cursor = null;
        page = 0;
        result = await this.service.history(id, null, allowanceOnly);
      }

      if (this.account()?.id === id && revision === this.historyRevision) {
        this.historyTimezone.set(result.timezone);
        this.history.set(result.entries);
        this.nextCursor.set(result.nextCursor);
        this.historyTotal.set(result.totalCount);
        this.historyPage.set(page);

        if (page === 0 && cursor === null) {
          this.historyPages = [];
        }

        this.historyPages[page] = result;
      }
    } catch (failure: unknown) {
      if (this.account()?.id === id && revision === this.historyRevision) {
        this.historyError.set(this.service.errorKey(failure));
      }
    } finally {
      if (this.account()?.id === id && revision === this.historyRevision) {
        this.historyLoading.set(false);
      }
    }
  }
}
