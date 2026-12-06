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
              @if (page.status !== 'Published') { <button (click)="publish(page)">Publish</button> }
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
    </section>
  `,
  styles: [`
    :host{display:block}.cms-page{max-width:1500px;margin:auto}header{padding:22px;border:1px solid var(--edu-line,#e5eaf3);border-radius:18px;background:var(--edu-surface,#fff)}header span,.muted{color:var(--edu-muted,#758197);font-size:11px}h1,h2{margin:6px 0}.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:14px 0}.stats article,.panel{border:1px solid var(--edu-line,#e5eaf3);border-radius:16px;background:var(--edu-surface,#fff);padding:16px}.stats article{display:grid}.stats strong{font-size:24px}.workspace{display:grid;grid-template-columns:1.6fr .8fr;gap:14px}.page-row{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--edu-line,#edf0f5);padding:12px 0}.page-row div{display:grid}.page-row small{color:var(--edu-muted,#758197);margin-top:3px}label{display:grid;gap:6px;margin:10px 0;font-size:12px;font-weight:700}input,textarea{width:100%;box-sizing:border-box;border:1px solid var(--edu-line,#dfe5ef);border-radius:10px;padding:10px;background:var(--edu-bg,#f8fafc)}button{border:0;border-radius:9px;padding:9px 12px;background:var(--primary,#5865e8);color:#fff;font-weight:750}.secondary{background:#eef0f5;color:#4e5a70}.notice{margin:10px 0;padding:10px;border-radius:10px}.error{background:#fff0f0;color:#a33}.success{background:#e9f7ef;color:#19734b}@media(max-width:800px){.stats{grid-template-columns:repeat(2,1fr)}.workspace{grid-template-columns:1fr}}
  `]
})
export class CmsAdminComponent implements OnInit {
  dashboard = signal<any>(null);
  pages = signal<any[]>([]);
  error = signal('');
  success = signal('');
  saving = signal(false);
  draft = { title: '', slug: '', contentJson: '' };
  constructor(private ctx: SchoolContextService, private api: ApiService) {}
  ngOnInit() { this.load(); }
  load() {
    if (!this.ctx.schoolId) { this.error.set('Select a school before managing CMS content.'); return; }
    this.api.getCmsDashboard(this.ctx.schoolId).subscribe({ next: d => this.dashboard.set(d), error: () => this.error.set('CMS dashboard could not be loaded.') });
    this.api.getCmsPages(this.ctx.schoolId).subscribe({ next: p => this.pages.set(p ?? []), error: () => this.error.set('CMS pages could not be loaded.') });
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
}
