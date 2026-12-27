import { Component } from '@angular/core';
import { MenuModule } from 'primeng/menu';
import { MenuItem } from 'primeng/api';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [MenuModule],
  template: `
    <aside>
      <div class="logo">
        <i class="pi pi-graduation-cap"></i>
        <div>EdPulse<small>School ERP</small></div>
      </div>
      <p-menu [model]="items"></p-menu>
      <div class="school"><i class="pi pi-building"></i> Bright Future International School</div>
    </aside>
  `,
  styles: [`
    aside { width: 230px; min-height: 100vh; display: flex; flex-direction: column;
      padding: 20px 12px; box-sizing: border-box; background: #fdfcf9; border-right: 1px solid #eee9df; }
    .logo { display: flex; gap: 10px; align-items: center; padding: 0 10px 20px;
      color: #14306b; font-size: 20px; font-weight: 700; }
    .logo .pi { font-size: 28px; }
    .logo small { display: block; font-size: 12px; color: #14213d; }
    .school { margin-top: auto; padding: 30px 14px 14px; border-top: 3px solid #b98a2e;
      border-radius: 0 90% 0 0; background: #f6f0e2; color: #14306b; font-weight: 600; }

    :host ::ng-deep .p-menu { width: 100%; border: 0; background: transparent; box-shadow: none; }
    :host ::ng-deep :is(.p-menu-item-content, .p-menuitem-content) { background: transparent; }
    :host ::ng-deep :is(.p-menu-item-link, .p-menuitem-link) {
      display: flex; gap: 12px; padding: 11px 14px; border-radius: 10px; color: #14213d; }
    :host ::ng-deep :is(.p-menu-item-link, .p-menuitem-link):hover { background: #eef1f8; }
    :host ::ng-deep :is(.p-menu-item-icon, .p-menuitem-icon,
      .p-menu-item-label, .p-menuitem-text) { color: inherit; }
    :host ::ng-deep a:is(.p-menu-item-link-active, .p-menuitem-link-active) {
      background: #14306b; color: #fff; }
  `]
})
export class SidebarComponent {
  items: MenuItem[] = [
    ['Dashboard', 'pi-home', '/dashboard'],
    ['Students', 'pi-users', '/students'],
    ['Staff', 'pi-user', '/staff'],
    ['Academics', 'pi-book', '/academics'],
    ['Fees', 'pi-indian-rupee', '/fees'],
    ['Transport', 'pi-truck', '/transport'],
    ['Library', 'pi-bookmark', '/library'],
    ['Hostel', 'pi-building', '/hostel'],
    ['Reports', 'pi-chart-bar', '/reports'],
    ['Settings', 'pi-cog', '/settings']
  ].map(([label, icon, routerLink]) => ({ label, icon: `pi ${icon}`, routerLink }));
}
