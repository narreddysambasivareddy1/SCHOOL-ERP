import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';

@Component({
  selector: 'app-cms-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="cms-page">
      <header><div><span>WEBSITE CMS</span><h1>Content management</h1></div></header>
      @if (error()) { <div class="notice error">{{ error() }}</div> }
      @if (success()) { <div class="notice success">{{ success() }}</div> }
      <div class="stats">
        <article><span>Pages</span><strong>{{ dashboard()?.pages ?? 0 }}</strong></article>
        <article><span>Published</span><strong>{{ dashboard()?.publishedPages ?? 0 }}</strong></article>
        <article><span>Banners</span><strong>{{ dashboard()?.banners ?? 0 }}</strong></article>
        <article><span>Gallery</span><strong>{{ dashboard()?.galleryItems ?? 0 }}</strong></article>
      </div>
      <div class="workspace">
        <section class="panel">
          <h2>Pages</h2>
          @for (page of pages(); track page.id) {
            <article class="page-row"><div><strong>{{ page.title }}</strong><small>/{{ page.slug }} · {{ page.status }}</small></div>
              @if (page.status === 'Draft') { <button class="secondary" (click)="submitReview(page)">Submit review</button> }
              @if (page.status === 'InReview') { <button (click)="approve(page)">Approve</button> }
              @if (page.status === 'Approved') { <button (click)="publish(page)">Publish</button> }
              @if (page.status === 'Published') { <button class="secondary" (click)="unpublish(page)">Unpublish</button> }
            </article>
          } @empty { <p class="muted">No CMS pages exist yet.</p> }
        </section>
        <aside class="panel"><h2>New page</h2>
          <form (ngSubmit)="createPage()">
            <label>Title<input [(ngModel)]="draft.title" name="title" required /></label>
            <label>Slug<input [(ngModel)]="draft.slug" name="slug" required /></label>
            <label>Content<textarea [(ngModel)]="draft.contentJson" name="content" rows="8"></textarea></label>
            <button [disabled]="saving()">Create draft</button>
          </form>
        </aside>
      </div>
      <div class="content-grid">
        <section class="panel">
          <h2>Banners</h2>
          @for (banner of banners(); track banner.id) {
            <article class="asset-row"><div><strong>{{ banner.title }}</strong><small>{{ banner.isActive ? 'Active' : 'Inactive' }}</small></div><button class="secondary" (click)="deleteBanner(banner)">Delete</button></article>
          } @empty { <p class="muted">No banners configured.</p> }
          <form (ngSubmit)="createBanner()">
            <label>Title<input [(ngModel)]="bannerDraft.title" name="bannerTitle" required /></label>
            <label>Public image URL<input [(ngModel)]="bannerDraft.imageUrl" name="bannerImage" /></label>
            <button>Add banner</button>
          </form>
        </section>
        <section class="panel">
          <h2>Gallery</h2>
          @for (item of gallery(); track item.id) {
            <article class="asset-row"><div><strong>{{ item.title }}</strong><small>{{ item.mediaType }} · {{ item.isHidden ? 'Hidden' : 'Visible' }}</small></div>
              @if (item.isHidden) { <button (click)="restoreGallery(item)">Restore</button> } @else { <button class="secondary" (click)="hideGallery(item)">Hide</button> }
            </article>
          } @empty { <p class="muted">No public gallery media.</p> }
          <form (ngSubmit)="createGallery()">
            <label>Title<input [(ngModel)]="galleryDraft.title" name="galleryTitle" required /></label>
            <label>Media URL<input [(ngModel)]="galleryDraft.mediaUrl" name="galleryUrl" required /></label>
            <label>Type<select [(ngModel)]="galleryDraft.mediaType" name="galleryType"><option>Image</option><option>Video</option><option>Embed</option></select></label>
            <button>Add media</button>
          </form>
        </section>
        <section class="panel">
          <h2>Events</h2>
          @for (event of events(); track event.id) {
            <article class="asset-row"><div><strong>{{ event.title }}</strong><small>{{ event.eventDate }} · {{ event.status }}</small></div>
              @if (event.status !== 'Published') { <button (click)="publishEvent(event)">Publish</button> }
            </article>
          } @empty { <p class="muted">No CMS events.</p> }
          <form (ngSubmit)="createEvent()">
            <label>Title<input [(ngModel)]="eventDraft.title" name="eventTitle" required /></label>
            <label>Event date<input type="date" [(ngModel)]="eventDraft.eventDate" name="eventDate" required /></label>
            <label>Location<input [(ngModel)]="eventDraft.location" name="eventLocation" /></label>
            <button>Add event</button>
          </form>
        </section>
      </div>
    </section>
  `,
  styles: [`
    :host{display:block}.cms-page{max-width:1500px;margin:auto}header{padding:22px;border:1px solid var(--edu-line,#e5eaf3);border-radius:18px;background:var(--edu-surface,#fff)}header span,.muted{color:var(--edu-muted,#758197);font-size:11px}h1,h2{margin:6px 0}.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:14px 0}.stats article,.panel{border:1px solid var(--edu-line,#e5eaf3);border-radius:16px;background:var(--edu-surface,#fff);padding:16px}.stats article{display:grid}.stats strong{font-size:24px}.workspace{display:grid;grid-template-columns:1.6fr .8fr;gap:14px}.content-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-top:14px}.page-row,.asset-row{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--edu-line,#edf0f5);padding:12px 0}.page-row div,.asset-row div{display:grid}.page-row small,.asset-row small{color:var(--edu-muted,#758197);margin-top:3px}label{display:grid;gap:6px;margin:10px 0;font-size:12px;font-weight:700}input,textarea,select{width:100%;box-sizing:border-box;border:1px solid var(--edu-line,#dfe5ef);border-radius:10px;padding:10px;background:var(--edu-bg,#f8fafc)}button{border:0;border-radius:9px;padding:9px 12px;background:var(--primary,#5865e8);color:#fff;font-weight:750}.secondary{background:#eef0f5;color:#4e5a70}.notice{margin:10px 0;padding:10px;border-radius:10px}.error{background:#fff0f0;color:#a33}.success{background:#e9f7ef;color:#19734b}@media(max-width:1000px){.content-grid{grid-template-columns:1fr 1fr}}@media(max-width:800px){.stats{grid-template-columns:repeat(2,1fr)}.workspace,.content-grid{grid-template-columns:1fr}}
  `]
})
export class CmsAdminComponent implements OnInit {
  dashboard = signal<any>(null);
  pages = signal<any[]>([]);
  banners = signal<any[]>([]);
  gallery = signal<any[]>([]);
  events = signal<any[]>([]);
  navigation = signal<any[]>([]);
  error = signal('');
  success = signal('');
  saving = signal(false);
  draft = { title: '', slug: '', contentJson: '' };
  bannerDraft = { title: '', subtitle: '', imageUrl: '', linkUrl: '', sortOrder: 0, isActive: true };
  galleryDraft = { title: '', caption: '', mediaUrl: '', mediaType: 'Image', thumbnailUrl: '', album: '', sortOrder: 0 };
  eventDraft = { title: '', description: '', imageUrl: '', eventDate: new Date().toISOString().substring(0, 10), location: '' };
  constructor(private ctx: SchoolContextService, private api: ApiService) {}
  ngOnInit() { this.load(); }
  load() {
    if (!this.ctx.schoolId) { this.error.set('Select a school before managing CMS content.'); return; }
    this.api.getCmsDashboard(this.ctx.schoolId).subscribe({ next: d => this.dashboard.set(d), error: () => this.error.set('CMS dashboard could not be loaded.') });
    this.api.getCmsPages(this.ctx.schoolId).subscribe({ next: p => this.pages.set(p ?? []), error: () => this.error.set('CMS pages could not be loaded.') });
    this.api.getCmsBanners(this.ctx.schoolId).subscribe({ next: r => this.banners.set(r ?? []) });
    this.api.getCmsGallery(this.ctx.schoolId).subscribe({ next: r => this.gallery.set(r ?? []) });
    this.api.getCmsEvents(this.ctx.schoolId).subscribe({ next: r => this.events.set(r ?? []) });
    this.api.getCmsNavigation(this.ctx.schoolId).subscribe({ next: r => this.navigation.set(r ?? []) });
  }
  createPage() {
    if (!this.ctx.schoolId || this.saving()) return;
    this.saving.set(true); this.error.set('');
    this.api.createCmsPage(this.ctx.schoolId, this.draft).subscribe({
      next: () => { this.saving.set(false); this.success.set('Draft page created.'); this.draft = { title: '', slug: '', contentJson: '' }; this.load(); },
      error: err => { this.saving.set(false); this.error.set(err?.error?.error || 'Page could not be created.'); }
    });
  }
  publish(page: any) {
    this.api.publishCmsPage(this.ctx.schoolId!, page.id).subscribe({ next: () => { this.success.set('Page published.'); this.load(); }, error: err => this.error.set(err?.error?.error || 'Page could not be published.') });
  }
  unpublish(page: any) {
    this.api.unpublishCmsPage(this.ctx.schoolId!, page.id).subscribe({ next: () => { this.success.set('Page moved to draft.'); this.load(); }, error: err => this.error.set(err?.error?.error || 'Page could not be unpublished.') });
  }
  submitReview(page: any) {
    this.api.submitCmsPageForReview(this.ctx.schoolId!, page.id).subscribe({ next: () => { this.success.set('Page submitted for review.'); this.load(); }, error: err => this.error.set(err?.error?.error || 'Could not submit page.') });
  }
  approve(page: any) {
    this.api.approveCmsPage(this.ctx.schoolId!, page.id).subscribe({ next: () => { this.success.set('Page approved.'); this.load(); }, error: err => this.error.set(err?.error?.error || 'Could not approve page.') });
  }
  createBanner() {
    this.api.createCmsBanner(this.ctx.schoolId!, this.bannerDraft).subscribe({ next: () => { this.success.set('Banner created.'); this.bannerDraft = { title: '', subtitle: '', imageUrl: '', linkUrl: '', sortOrder: 0, isActive: true }; this.load(); }, error: err => this.error.set(err?.error?.error || 'Banner could not be created.') });
  }
  deleteBanner(banner: any) {
    this.api.deleteCmsBanner(this.ctx.schoolId!, banner.id).subscribe({ next: () => { this.success.set('Banner deleted.'); this.load(); }, error: err => this.error.set(err?.error?.error || 'Banner could not be deleted.') });
  }
  createGallery() {
    this.api.createCmsGalleryItem(this.ctx.schoolId!, this.galleryDraft).subscribe({ next: () => { this.success.set('Gallery media added.'); this.galleryDraft = { title: '', caption: '', mediaUrl: '', mediaType: 'Image', thumbnailUrl: '', album: '', sortOrder: 0 }; this.load(); }, error: err => this.error.set(err?.error?.error || 'Gallery media could not be added.') });
  }
  hideGallery(item: any) {
    this.api.hideCmsGalleryItem(this.ctx.schoolId!, item.id).subscribe({ next: () => this.load(), error: err => this.error.set(err?.error?.error || 'Media could not be hidden.') });
  }
  restoreGallery(item: any) {
    this.api.restoreCmsGalleryItem(this.ctx.schoolId!, item.id).subscribe({ next: () => this.load(), error: err => this.error.set(err?.error?.error || 'Media could not be restored.') });
  }
  createEvent() {
    this.api.createCmsEvent(this.ctx.schoolId!, this.eventDraft).subscribe({ next: () => { this.success.set('Event created.'); this.eventDraft = { title: '', description: '', imageUrl: '', eventDate: new Date().toISOString().substring(0, 10), location: '' }; this.load(); }, error: err => this.error.set(err?.error?.error || 'Event could not be created.') });
  }
  publishEvent(event: any) {
    this.api.publishCmsEvent(this.ctx.schoolId!, event.id).subscribe({ next: () => { this.success.set('Event published.'); this.load(); }, error: err => this.error.set(err?.error?.error || 'Event could not be published.') });
  }
}
