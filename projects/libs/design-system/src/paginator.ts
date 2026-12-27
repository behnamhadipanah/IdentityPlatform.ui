import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '@ip/shared';

@Component({
  selector: 'ip-paginator',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (totalCount() > 0) {
      <nav class="ip-row" [attr.aria-label]="'Pagination' | t" style="margin-top: var(--ip-space-3)">
        <span class="ip-muted">{{ '{from}–{to} of {total}' | t: { from: from(), to: to(), total: totalCount() } }}</span>
        <span class="ip-spacer"></span>
        <button type="button" class="ip-btn ip-btn-sm" [disabled]="page() <= 1" (click)="pageChange.emit(page() - 1)">{{ 'Previous' | t }}</button>
        <button type="button" class="ip-btn ip-btn-sm" [disabled]="page() >= pages()" (click)="pageChange.emit(page() + 1)">{{ 'Next' | t }}</button>
      </nav>
    }
  `,
})
export class Paginator {
  readonly page = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly totalCount = input.required<number>();
  readonly pageChange = output<number>();

  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize())));
  protected readonly from = computed(() => (this.page() - 1) * this.pageSize() + 1);
  protected readonly to = computed(() => Math.min(this.totalCount(), this.page() * this.pageSize()));
}
