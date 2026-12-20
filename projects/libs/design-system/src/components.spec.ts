import { TestBed } from '@angular/core/testing';
import { Paginator } from './paginator';
import { StatusBadge } from './status-badge';

describe('design system', () => {
  it('colours status words', async () => {
    const fixture = TestBed.createComponent(StatusBadge);
    fixture.componentRef.setInput('status', 'Suspended');
    await fixture.whenStable();
    const badge = fixture.nativeElement.querySelector('.ip-badge') as HTMLElement;
    expect(badge.classList).toContain('warning');
    expect(badge.textContent).toBe('Suspended');
  });

  it('shows the range and disables Next on the last page', async () => {
    const fixture = TestBed.createComponent(Paginator);
    fixture.componentRef.setInput('page', 3);
    fixture.componentRef.setInput('pageSize', 20);
    fixture.componentRef.setInput('totalCount', 45);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('41–45 of 45');
    const [previous, next] = Array.from(element.querySelectorAll('button'));
    expect(previous.disabled).toBe(false);
    expect(next.disabled).toBe(true);
  });
});
