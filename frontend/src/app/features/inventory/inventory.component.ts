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
    <div class="page-header"><div><div class="eyebrow">INVENTORY</div><h1>Inventory</h1><p>Products, stock, purchases, and movements.</p></div></div>
    @if (error()) { <div class="alert" role="alert">{{ error() }}</div> }
    <section class="card">
      <div class="panel-head"><div><h2>Stock</h2><p>{{ items().length }} items</p></div></div>
      @if (loading()) { <div class="empty">Loading inventory...</div> } @else if (items().length === 0) { <div class="empty">No inventory items have been added.</div> }
      @for (item of items(); track item.id) {
        <div class="row"><div><strong>{{ item.name }}</strong><small>{{ item.category }} · {{ item.sku || 'No SKU' }}</small></div><span [class.low]="item.stock <= item.reorderLevel">{{ item.stock }} {{ item.unit }}</span></div>
      }
      @if (canManage) {
        <form class="form" (ngSubmit)="saveCategory()"><input name="categoryName" [(ngModel)]="categoryName" placeholder="New category" required><button type="submit">Add category</button></form>
        <form class="form item-form" (ngSubmit)="saveItem()">
          <select name="categoryId" [(ngModel)]="item.categoryId" required><option value="">Select category</option>@for (category of categories(); track category.id) { <option [value]="category.id">{{ category.name }}</option> }</select>
          <input name="itemName" [(ngModel)]="item.name" placeholder="Item name" required>
          <input name="openingStock" type="number" min="0" [(ngModel)]="item.openingStock" placeholder="Opening stock">
          <input name="reorderLevel" type="number" min="0" [(ngModel)]="item.reorderLevel" placeholder="Reorder level">
          <button type="submit">Add item</button>
        </form>
        <form class="form movement-form" (ngSubmit)="saveMovement()">
          <select name="itemId" [(ngModel)]="movement.itemId" required><option value="">Select item</option>@for (stockItem of items(); track stockItem.id) { <option [value]="stockItem.id">{{ stockItem.name }}</option> }</select>
          <select name="movementType" [(ngModel)]="movement.movementType"><option>In</option><option>Out</option></select>
          <input name="quantity" type="number" min="0.01" step="0.01" [(ngModel)]="movement.quantity" required>
          <input name="reference" [(ngModel)]="movement.reference" placeholder="Reference">
          <button type="submit">Record movement</button>
        </form>
      }
    </section>
  `,
  styles: [`
    h1,h2,p { margin:0 } h1{color:var(--ink)} h2{color:var(--ink);font-size:16px} p{color:var(--muted)}
    .card{border:1px solid var(--line);border-radius:14px;background:var(--surface);padding:18px;box-shadow:var(--shadow-sm)}
    .panel-head{margin-bottom:12px}.row{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--line);color:var(--ink)}
    .row div{display:grid}.row small{color:var(--muted)}.row span.low{color:var(--error);font-weight:800}
    .form{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;padding-top:12px;border-top:1px solid var(--line)}
    input,select{border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--ink);padding:9px}
    button{border:0;border-radius:8px;background:var(--primary);color:white;padding:9px 12px;cursor:pointer}
    .empty,.alert{color:var(--muted);padding:16px 0}.alert{color:var(--error)}
  `]
})
export class InventoryComponent implements OnInit {
  categories = signal<any[]>([]);
  items = signal<any[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  canManage = false;
  categoryName = '';
  item = { categoryId: '', name: '', sku: '', unit: 'Unit', openingStock: 0, reorderLevel: 0 };
  movement = { itemId: '', movementType: 'In', quantity: 1, reference: '' };

  constructor(private api: ApiService, private ctx: SchoolContextService, private auth: AuthService) {}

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

  saveCategory() {
    if (!this.ctx.schoolId || !this.categoryName.trim()) return;
    this.api.saveInventoryCategory(this.ctx.schoolId, { name: this.categoryName }).subscribe({
      next: () => { this.categoryName = ''; this.reload(); },
      error: e => this.error.set(e?.error?.error || 'Category could not be saved.')
    });
  }

  saveItem() {
    if (!this.ctx.schoolId || !this.item.categoryId || !this.item.name.trim()) return;
    this.api.saveInventoryItem(this.ctx.schoolId, this.item).subscribe({
      next: () => { this.item = { categoryId: '', name: '', sku: '', unit: 'Unit', openingStock: 0, reorderLevel: 0 }; this.reload(); },
      error: e => this.error.set(e?.error?.error || 'Item could not be saved.')
    });
  }

  saveMovement() {
    if (!this.ctx.schoolId || !this.movement.itemId) return;
    this.api.saveInventoryMovement(this.ctx.schoolId, this.movement).subscribe({
      next: () => { this.movement = { itemId: '', movementType: 'In', quantity: 1, reference: '' }; this.reload(); },
      error: e => this.error.set(e?.error?.error || 'Movement could not be recorded.')
    });
  }
}
