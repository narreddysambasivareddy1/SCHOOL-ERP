import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-inventory',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div><div class="eyebrow">OPERATIONS</div><h1>Inventory</h1><p>Stock levels, categories and stock movements. Items at or below their reorder level are flagged.</p></div>
    </div>
    @if (error()) { <div class="alert" role="alert">{{ error() }}</div> }

    <div class="tiles">
      <div class="tile" style="--c:#4d7c0f"><i class="pi pi-box" aria-hidden="true"></i><span class="t-label">Items</span><strong>{{ items().length }}</strong></div>
      <button type="button" class="tile" style="--c:#ef4444" [class.on]="lowOnly" (click)="lowOnly = !lowOnly"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i><span class="t-label">Low stock</span><strong>{{ lowCount() }}</strong></button>
      <div class="tile" style="--c:#0369a1"><i class="pi pi-tags" aria-hidden="true"></i><span class="t-label">Categories</span><strong>{{ categories().length }}</strong></div>
      <div class="tile" style="--c:#10b981"><i class="pi pi-check-circle" aria-hidden="true"></i><span class="t-label">Well stocked</span><strong>{{ items().length - lowCount() }}</strong></div>
    </div>

    <div class="cols">
      <div>
        <div class="bar">
          <div class="search"><i class="pi pi-search" aria-hidden="true"></i><input type="search" [(ngModel)]="query" placeholder="Search item, category or SKU" aria-label="Search inventory" /></div>
          <select [(ngModel)]="categoryFilter" aria-label="Category">
            <option value="">All categories</option>
            @for (c of categories(); track c.id) { <option [value]="c.name">{{ c.name }}</option> }
          </select>
          <button type="button" class="chip" [class.on]="lowOnly" (click)="lowOnly = !lowOnly">Low stock only</button>
        </div>
        <div class="list">
          @if (loading()) { @for (n of [1,2,3]; track n) { <div class="skeleton"></div> } }
          @else if (!shown().length) {
            <div class="empty"><i class="pi pi-box" aria-hidden="true"></i><strong>{{ items().length ? 'No items match these filters' : 'No inventory items yet' }}</strong><p>{{ items().length ? 'Clear the search or filters.' : 'Add a category, then your first item.' }}</p></div>
          }
          @for (it of shown(); track it.id) {
            <article class="rowc" [class.bad]="isLow(it)">
              <span class="ico"><i class="pi pi-box" aria-hidden="true"></i></span>
              <div class="who"><strong>{{ it.name }}</strong><small>{{ it.category }} · {{ it.sku || 'No SKU' }} · reorder at {{ it.reorderLevel }}</small></div>
              <span class="pill" [class.bad]="isLow(it)">{{ it.stock }} {{ it.unit }}{{ isLow(it) ? ' · low' : '' }}</span>
            </article>
          }
        </div>
      </div>

      @if (canManage) {
        <aside class="side">
          <div class="tabs" role="tablist">
            <button type="button" role="tab" [class.on]="tab() === 'move'" (click)="tab.set('move')">Stock in / out</button>
            <button type="button" role="tab" [class.on]="tab() === 'item'" (click)="tab.set('item')">New item</button>
            <button type="button" role="tab" [class.on]="tab() === 'cat'" (click)="tab.set('cat')">New category</button>
          </div>
          @if (notice()) { <div class="ok" role="status">{{ notice() }}</div> }

          @if (tab() === 'move') {
            <form class="fgrid" (ngSubmit)="saveMovement()">
              <label class="full">Item *
                <select name="itemId" [(ngModel)]="movement.itemId" required><option value="">Select item</option>@for (s of items(); track s.id) { <option [value]="s.id">{{ s.name }} ({{ s.stock }} {{ s.unit }})</option> }</select>
              </label>
              <label>Type
                <select name="movementType" [(ngModel)]="movement.movementType"><option value="In">Stock in</option><option value="Out">Stock out</option></select>
              </label>
              <label>Quantity *
                <input name="quantity" type="number" min="0.01" step="0.01" [(ngModel)]="movement.quantity" required>
              </label>
              <label class="full">Reference
                <input name="reference" [(ngModel)]="movement.reference" placeholder="Bill number, class or person">
              </label>
              <button class="go full" type="submit" [disabled]="!movement.itemId || !(movement.quantity > 0)">Record movement</button>
            </form>
          }
          @if (tab() === 'item') {
            <form class="fgrid" (ngSubmit)="saveItem()">
              <label class="full">Category *
                <select name="categoryId" [(ngModel)]="item.categoryId" required><option value="">Select category</option>@for (c of categories(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }</select>
                @if (!categories().length) { <small class="warnt">Add a category first.</small> }
              </label>
              <label class="full">Item name *
                <input name="itemName" [(ngModel)]="item.name" required placeholder="e.g. A4 paper ream">
              </label>
              <label>SKU
                <input name="sku" [(ngModel)]="item.sku" placeholder="Optional">
              </label>
              <label>Unit
                <input name="unit" [(ngModel)]="item.unit" placeholder="Unit, box, kg">
              </label>
              <label>Opening stock
                <input name="openingStock" type="number" min="0" [(ngModel)]="item.openingStock">
              </label>
              <label>Reorder level
                <input name="reorderLevel" type="number" min="0" [(ngModel)]="item.reorderLevel">
              </label>
              <button class="go full" type="submit" [disabled]="!item.categoryId || !item.name.trim()">Add item</button>
            </form>
          }
          @if (tab() === 'cat') {
            <form class="fgrid" (ngSubmit)="saveCategory()">
              <label class="full">Category name *
                <input name="categoryName" [(ngModel)]="categoryName" placeholder="e.g. Stationery, Sports" required>
              </label>
              <button class="go full" type="submit" [disabled]="!categoryName.trim()">Add category</button>
            </form>
          }
        </aside>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
    .tile { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; text-align: left; font: inherit; color: var(--ink);
      background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); }
    button.tile { cursor: pointer; }
    .tile.on { outline: 2px solid var(--c); background: color-mix(in srgb, var(--c) 8%, var(--surface)); }
    .tile i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 20px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .t-label { font-size: 12px; font-weight: 700; color: var(--muted); }
    .tile strong { font-size: 26px; line-height: 1; }
    .bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px; padding: 10px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; }
    .search { position: relative; flex: 1 1 240px; }
    .search i { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--muted); }
    .search input { width: 100%; padding-left: 36px; }
    .bar input, .bar select, .act input, .act select { height: 38px; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; background: var(--surface); color: var(--ink); min-width: 0; }
    .chip { height: 34px; padding: 0 12px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--ink); font-weight: 650; font-size: 12px; cursor: pointer; }
    .chip.on { background: var(--page-accent, var(--primary)); border-color: var(--page-accent, var(--primary)); color: #fff; }
    .cols { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 16px; align-items: start; }
    .list { display: grid; gap: 10px; }
    .rowc { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: 12px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c, #10b981); border-radius: 14px; padding: 12px 14px; box-shadow: var(--shadow-sm); }
    .rowc.warn { --c: #f59e0b; } .rowc.bad { --c: #ef4444; }
    .ico { width: 42px; height: 42px; border-radius: 12px; display: grid; place-items: center; color: #fff; font-size: 16px; background: var(--c, #10b981); }
    .who { display: grid; gap: 2px; min-width: 0; } .who small { color: var(--muted); font-size: 12px; }
    .pill { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background: #d1fae5; color: #047857; white-space: nowrap; }
    .pill.warn { background: #fef3c7; color: #b45309; } .pill.bad { background: #fee2e2; color: #b91c1c; }
    .mini { height: 34px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font-weight: 650; cursor: pointer; }
    .side { position: sticky; top: 12px; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--page-accent, #4d7c0f); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); }
    .tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
    .tabs button { padding: 7px 12px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--ink); font: inherit; font-size: 12px; font-weight: 650; cursor: pointer; }
    .tabs button.on { background: var(--page-accent, #4d7c0f); border-color: var(--page-accent, #4d7c0f); color: #fff; }
    .fgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-items: end; }
    .fgrid label { display: grid; gap: 5px; font-size: 12px; font-weight: 700; color: var(--muted); min-width: 0; }
    .fgrid .full { grid-column: 1 / -1; }
    .fgrid input, .fgrid select { width: 100%; box-sizing: border-box; height: 40px; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; background: var(--surface); color: var(--ink); font: inherit; font-size: 14px; font-weight: 400; }
    .warnt { color: var(--warn); }
    .ok { background: var(--success-soft); color: var(--success); padding: 8px 12px; border-radius: 10px; margin-bottom: 12px; font-size: 13px; }
    .rowc .pill { justify-self: end; }
    .act { display: grid; gap: 10px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); margin-bottom: 14px; }
    .act h2 { margin: 0; font-size: 14px; }
    .act form { display: grid; gap: 8px; }
    .go { height: 38px; border: 0; border-radius: 10px; background: var(--page-accent, var(--primary)); color: #fff; font-weight: 700; cursor: pointer; }
    .go:disabled { opacity: .55; cursor: not-allowed; }
    .empty { display: grid; justify-items: center; gap: 6px; padding: 32px 16px; text-align: center; color: var(--muted); background: var(--surface); border: 1px dashed var(--line); border-radius: 14px; }
    .empty i { font-size: 26px; color: var(--page-accent, var(--primary)); } .empty strong { color: var(--ink); } .empty p { margin: 0; }
    .skeleton { height: 64px; border-radius: 14px; background: linear-gradient(90deg, var(--line), var(--surface), var(--line)); background-size: 200% 100%; animation: shine 1.2s linear infinite; }
    @keyframes shine { to { background-position: -100% 0; } }
    .alert { background: var(--danger-soft); color: var(--danger); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; }
    h3.sec { margin: 0 0 8px; font-size: 13px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
    @media (max-width: 1000px) { .tiles { grid-template-columns: 1fr 1fr; } .cols { grid-template-columns: 1fr; } }
  `]
})
export class InventoryComponent implements OnInit {
  categories = signal<any[]>([]);
  items = signal<any[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  notice = signal<string | null>(null);
  tab = signal<'move' | 'item' | 'cat'>('move');
  query = '';
  categoryFilter = '';
  lowOnly = false;
  canManage = false;
  categoryName = '';
  item = { categoryId: '', name: '', sku: '', unit: 'Unit', openingStock: 0, reorderLevel: 0 };
  movement = { itemId: '', movementType: 'In', quantity: 1, reference: '' };

  constructor(private api: ApiService, private ctx: SchoolContextService, private auth: AuthService) {}

  isLow(i: any) { return Number(i.stock) <= Number(i.reorderLevel); }
  lowCount() { return this.items().filter(i => this.isLow(i)).length; }
  shown() {
    const q = this.query.trim().toLowerCase();
    return this.items().filter(i =>
      (!this.lowOnly || this.isLow(i)) && (!this.categoryFilter || i.category === this.categoryFilter) &&
      (!q || [i.name, i.category, i.sku].some(v => (v ?? '').toString().toLowerCase().includes(q))));
  }

  ngOnInit() {
    this.canManage = ['SchoolAdmin','OrganizationAdmin','CampusAdmin','PlatformSuperAdmin'].some(role => this.auth.hasRole(role));
    this.reload();
  }

  reload() {
    if (!this.ctx.schoolId) { this.error.set('School context is missing.'); this.loading.set(false); return; }
    this.loading.set(true);
    this.api.getInventoryCategories(this.ctx.schoolId).subscribe({
      next: categories => this.categories.set(categories),
      error: () => this.error.set('Inventory categories could not be loaded.')
    });
    this.api.getInventoryItems(this.ctx.schoolId).subscribe({
      next: items => { this.items.set(items); this.loading.set(false); },
      error: () => { this.error.set('Inventory could not be loaded.'); this.loading.set(false); }
    });
  }

  private done(msg: string) { this.error.set(null); this.notice.set(msg); this.reload(); }

  saveCategory() {
    if (!this.ctx.schoolId || !this.categoryName.trim()) return;
    this.api.saveInventoryCategory(this.ctx.schoolId, { name: this.categoryName }).subscribe({
      next: () => { this.categoryName = ''; this.done('Category added.'); },
      error: e => this.error.set(e?.error?.error || 'Category could not be saved.')
    });
  }

  saveItem() {
    if (!this.ctx.schoolId || !this.item.categoryId || !this.item.name.trim()) return;
    this.api.saveInventoryItem(this.ctx.schoolId, this.item).subscribe({
      next: () => { this.item = { categoryId: '', name: '', sku: '', unit: 'Unit', openingStock: 0, reorderLevel: 0 }; this.done('Item added.'); },
      error: e => this.error.set(e?.error?.error || 'Item could not be saved.')
    });
  }

  saveMovement() {
    if (!this.ctx.schoolId || !this.movement.itemId) return;
    this.api.saveInventoryMovement(this.ctx.schoolId, this.movement).subscribe({
      next: () => { this.movement = { itemId: '', movementType: 'In', quantity: 1, reference: '' }; this.done('Stock movement recorded.'); },
      error: e => this.error.set(e?.error?.error || 'Movement could not be recorded.')
    });
  }
}
