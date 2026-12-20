import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'ip-paginator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (totalCount() > 0) {
      <nav class="ip-row" aria-label="Pagination" style="margin-top: var(--ip-space-3)">
        <span class="ip-muted">{{ from() }}–{{ to() }} of {{ totalCount() }}</span>
        <span class="ip-spacer"></span>
        <button type="button" class="ip-btn ip-btn-sm" [disabled]="page() <= 1" (click)="pageChange.emit(page() - 1)">Previous</button>
        <button type="button" class="ip-btn ip-btn-sm" [disabled]="page() >= pages()" (click)="pageChange.emit(page() + 1)">Next</button>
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
