import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { TableModule } from 'primeng/table';
import { CardModule } from 'primeng/card';
import { environment } from '../../../environments/environment';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { AuthService } from '../../core/auth/auth.service';

interface Route { id: string; name: string; stops: { name: string; stopOrder: number; pickupTime: string }[]; }
interface ActiveTrip { id: string; route: string; vehicle: string; driver: string; startedAt: string; }

@Component({
  selector: 'app-transport',
  standalone: true,
  imports: [CommonModule, FormsModule, TableModule, CardModule],
  template: `
    <div class="page-header">
      <div>
        <div class="eyebrow">SCHOOL TRANSPORT</div>
        <h1>Transport</h1>
        <p>Active trips and routes.</p>
      </div>
    </div>

    @if (error()) {
      <div class="alert" role="alert">
        {{ error() }}
        <button type="button" class="retry" (click)="reload()">Try again</button>
      </div>
    }

    @if (loading()) {
      <div class="skeleton" aria-busy="true" aria-label="Loading transport">
        <span></span><span></span><span></span>
      </div>
    } @else {
      <div class="grid-2">
        <p-card header="Active Trips">
          @if (tripsLoaded() && trips().length > 0) {
            <p-table [value]="trips()" styleClass="p-datatable-sm">
              <ng-template pTemplate="header"><tr><th>Route</th><th>Vehicle</th><th>Driver</th><th>Status</th></tr></ng-template>
              <ng-template pTemplate="body" let-t>
                <tr>
                  <td>{{ t.route }}</td><td>{{ t.vehicle }}</td><td>{{ t.driver }}</td>
                  <td><span class="status-active"><i class="pi pi-check-circle" aria-hidden="true"></i> Active</span></td>
                </tr>
              </ng-template>
            </p-table>
          } @else if (tripsLoaded()) {
            <div class="empty">
              <i class="pi pi-car" aria-hidden="true"></i>
              <strong>No active trips</strong>
              <p>Active trips will appear here after vehicles are saved and a driver starts a route.</p>
            </div>
          } @else {
            <p class="muted">Active trips could not be loaded.</p>
          }
        </p-card>

        <p-card header="Routes">
          @if (routesLoaded() && routes().length > 0) {
            @for (r of routes(); track r.id) {
              <div class="route-item">
                <strong>{{ r.name }}</strong>
                <span class="muted"> · {{ r.stops.length }} stops</span>
              </div>
            }
          } @else if (routesLoaded()) {
            <div class="empty">
              <i class="pi pi-map" aria-hidden="true"></i>
              <strong>No routes yet</strong>
              <p>Route names and stops will appear here after routes are saved.</p>
            </div>
          } @else {
            <p class="muted">Routes could not be loaded.</p>
          }
        </p-card>
      </div>

      <p-card header="Vehicles" styleClass="mt-3">
        @if (vehicleError()) { <p class="alert inline" role="alert">{{ vehicleError() }}</p> }
        @if (vehiclesLoaded() && vehicles().length === 0) {
          <p class="muted">No vehicles saved for this school.</p>
        } @else if (!vehiclesLoaded()) {
          <p class="muted">Vehicles could not be loaded.</p>
        }
        @if (vehiclesLoaded()) {
          @for (v of vehicles(); track v.id) {
            <div class="route-item"><strong>{{ v.registrationNumber }}</strong> <span class="muted">· capacity {{ v.capacity }}</span></div>
          }
        }
        @if (canManage) {
          <form class="vehicle-form" (ngSubmit)="saveVehicle()">
            <input [(ngModel)]="vehicle.registrationNumber" name="registrationNumber" placeholder="Registration number" required />
            <input type="number" [(ngModel)]="vehicle.capacity" name="capacity" placeholder="Capacity" min="1" required />
            <button type="submit" [disabled]="savingVehicle()">Save vehicle</button>
          </form>
        }
      </p-card>
    }

    <p-card header="Map unavailable" styleClass="mt-3">
      <div class="empty">
        <i class="pi pi-map-marker" aria-hidden="true"></i>
        <strong>Map unavailable</strong>
        <p>The map is unavailable until a maps key is configured.</p>
      </div>
      @if (!loading()) {
        @for (r of map()?.routes || []; track r.id) {
          <div class="route-item">
            <strong>{{ r.name }}</strong>
            @for (s of r.stops; track s.stopOrder) {
              <div class="muted">{{ s.stopOrder }}. {{ s.name }} · {{ s.latitude }}, {{ s.longitude }}</div>
            }
          </div>
        }
      }
    </p-card>
  `,
  styles: [`
    h1 { font-size: 22px; color: var(--ink); }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .route-item { padding: 8px 0; border-bottom: 1px solid var(--line); color: var(--ink); }
    .route-item:last-child { border-bottom: none; }
    .muted { color: var(--muted); }
    .vehicle-form { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
    .vehicle-form input, .vehicle-form button { font: inherit; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); }
    .vehicle-form button { background: var(--primary); color: var(--surface); border: 0; cursor: pointer; font-weight: 700; }
    .vehicle-form button:disabled { cursor: default; opacity: 0.7; }
    .status-active { display: inline-flex; align-items: center; gap: 6px; padding: 4px 8px; border-radius: 999px; background: var(--success-soft); color: var(--success); font-weight: 700; }
    .alert { display: flex; gap: 12px; align-items: center; margin-bottom: 16px; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--warn); background: var(--surface); color: var(--warn); box-shadow: var(--shadow-sm); }
    .alert.inline { margin: 0 0 8px; }
    .retry { margin-left: auto; background: var(--surface); color: var(--warn); border: 1px solid var(--warn); border-radius: 8px; padding: 6px 10px; cursor: pointer; font: inherit; font-weight: 700; }
    .skeleton { display: grid; gap: 10px; }
    .skeleton span { display: block; height: 36px; border-radius: 8px; background: linear-gradient(90deg, var(--primary-soft), var(--surface), var(--primary-soft)); background-size: 200% 100%; animation: shine 1.2s ease infinite; }
    .empty { display: grid; justify-items: start; gap: 6px; padding: 8px 0 4px; }
    .empty i { color: var(--primary); }
    .empty strong { color: var(--ink); }
    .empty p { margin: 0; max-width: 62ch; color: var(--muted); }
    @keyframes shine { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    @media (max-width: 768px) { .grid-2 { grid-template-columns: 1fr; } }
  `]
})
export class TransportComponent implements OnInit {
  routes = signal<Route[]>([]);
  trips = signal<ActiveTrip[]>([]);
  map = signal<any>(null);
  vehicles = signal<any[]>([]);
  vehicleError = signal<string | null>(null);
  savingVehicle = signal(false);
  loading = signal(true);
  error = signal<string | null>(null);
  tripsLoaded = signal(false);
  routesLoaded = signal(false);
  vehiclesLoaded = signal(false);
  canManage = false;
  vehicle = { registrationNumber: '', capacity: 40 };

  constructor(private http: HttpClient, private api: ApiService, private ctx: SchoolContextService, private auth: AuthService) {}

  ngOnInit() {
    this.canManage = ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin'].some(r => this.auth.hasRole(r)) || this.auth.hasRole('TransportManager');
    this.reload();
  }

  reload() {
    if (!this.ctx.schoolId) {
      this.loading.set(false);
      this.tripsLoaded.set(false);
      this.routesLoaded.set(false);
      this.vehiclesLoaded.set(false);
      this.error.set('School context is missing.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.vehicleError.set(null);
    this.tripsLoaded.set(false);
    this.routesLoaded.set(false);
    this.vehiclesLoaded.set(false);
    let pending = 4;
    const finish = (failed?: string) => {
      if (failed && !this.error()) this.error.set(failed);
      pending -= 1;
      if (pending <= 0) this.loading.set(false);
    };

    this.http.get<Route[]>(`${environment.apiUrl}/schools/${this.ctx.schoolId}/transport/routes`)
      .subscribe({
        next: r => { this.routes.set(r ?? []); this.routesLoaded.set(true); finish(); },
        error: () => finish('Could not load transport.')
      });
    this.http.get<ActiveTrip[]>(`${environment.apiUrl}/schools/${this.ctx.schoolId}/transport/trips/active`)
      .subscribe({
        next: t => { this.trips.set(t ?? []); this.tripsLoaded.set(true); finish(); },
        error: () => finish('Could not load transport.')
      });
    this.api.getTransportMap(this.ctx.schoolId).subscribe({
      next: m => { this.map.set(m); finish(); },
      error: () => finish('Could not load transport.')
    });
    this.loadVehicles(finish);
  }

  loadVehicles(finish?: (failed?: string) => void) {
    this.api.getVehicles(this.ctx.schoolId).subscribe({
      next: rows => { this.vehicles.set(rows ?? []); this.vehiclesLoaded.set(true); finish?.(); },
      error: () => {
        if (finish) finish('Could not load transport.');
        else this.vehicleError.set('Could not load vehicles.');
      }
    });
  }

  saveVehicle() {
    if (!this.vehicle.registrationNumber || this.vehicle.capacity <= 0) return;
    this.savingVehicle.set(true);
    this.vehicleError.set(null);
    this.api.saveVehicle(this.ctx.schoolId, this.vehicle).subscribe({
      next: () => {
        this.savingVehicle.set(false);
        this.vehicle = { registrationNumber: '', capacity: 40 };
        this.loadVehicles();
      },
      error: (err) => { this.savingVehicle.set(false); this.vehicleError.set(err?.error?.error || 'Could not save the vehicle.'); }
    });
  }
}
