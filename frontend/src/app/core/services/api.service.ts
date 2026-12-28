import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PagedResult<T> { items: T[]; totalCount: number; page: number; pageSize: number; }

@Injectable({ providedIn: 'root' })
export class ApiService {
  private base = environment.apiUrl;

  constructor(private http: HttpClient) {}

  resolveSchool(code: string) { return this.http.get<any>(`${this.base}/tenants/resolve/${encodeURIComponent(code)}`); }
  getParentChildren() { return this.http.get<any[]>(`${this.base}/parents/children`); }

  // School
  getSchool(schoolId: string) { return this.http.get<any>(`${this.base}/schools/${schoolId}`); }
  getCampuses(schoolId: string) { return this.http.get<Array<{ id: string; name: string; address: string | null; isActive: boolean }>>(`${this.base}/schools/${schoolId}/campuses`); }
  createCampus(schoolId: string, body: { name: string; address?: string | null; isActive?: boolean }) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/campuses`, body);
  }
  updateCampus(schoolId: string, campusId: string, body: { name: string; address?: string | null; isActive: boolean }) {
    return this.http.put<any>(`${this.base}/schools/${schoolId}/campuses/${campusId}`, body);
  }
  getOrganizationSchools() { return this.http.get<any[]>(`${this.base}/org/schools`); }
  createOrganizationSchool(body: any) { return this.http.post<any>(`${this.base}/org/schools`, body); }
  updateOrganizationSchool(id: string, body: any) { return this.http.put<any>(`${this.base}/org/schools/${id}`, body); }
  deleteOrganizationSchool(id: string) { return this.http.delete<any>(`${this.base}/org/schools/${id}`); }
  getOrganizationDashboard() { return this.http.get<any>(`${this.base}/org/dashboard`); }
  getImportDatasets(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/import/datasets`); }
  downloadImportTemplate(schoolId: string, key: string) { return this.http.get(`${this.base}/schools/${schoolId}/import/templates/${key}`, { responseType: 'blob' }); }
  runImport(schoolId: string, key: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/import/${key}`, body); }
  getMaintenanceStatus() { return this.http.get<any>(`${this.base}/maintenance/status`); }
  resetData(body: { mode: string; confirm: string }) { return this.http.post<any>(`${this.base}/maintenance/reset`, body); }
  loadSampleSchool(body: { confirm: string }) { return this.http.post<any>(`${this.base}/maintenance/sample-school`, body); }
  downloadBackup(name: string) { return this.http.get(`${this.base}/maintenance/backups/${encodeURIComponent(name)}`, { responseType: 'blob' }); }
  getOrganizationOverview() { return this.http.get<any>(`${this.base}/org/overview`); }
  getOrganizationProfile() { return this.http.get<any>(`${this.base}/org/profile`); }
  getOrganizationUsers(schoolId?: string) {
    const params = schoolId ? new HttpParams().set('schoolId', schoolId) : undefined;
    return this.http.get<any[]>(`${this.base}/org/users`, { params });
  }
  getOrganizationRoles() { return this.http.get<any[]>(`${this.base}/org/roles`); }
  createOrganizationUser(body: any) { return this.http.post<any>(`${this.base}/org/users`, body); }
  sendOrganizationInvitation(body: any) { return this.http.post<any>(`${this.base}/org/invitations`, body); }
  getOrganizationInvitations() { return this.http.get<any[]>(`${this.base}/org/invitations`); }
  acceptInvitation(body: { token: string; password: string }) { return this.http.post<any>(`${this.base}/org/invitations/accept`, body); }
  forgotPassword(body: { email: string; schoolCode: string }) { return this.http.post<any>(`${this.base}/org/password/forgot`, body); }
  resetPassword(body: { token: string; newPassword: string }) { return this.http.post<any>(`${this.base}/org/password/reset`, body); }

  private platformAuth(token: string) { return { headers: { Authorization: `Bearer ${token}` } }; }
  platformLogin(body: { email: string; password: string }) { return this.http.post<any>(`${this.base}/platform/auth/login`, body); }
  getPlatformDashboard(token: string) { return this.http.get<any>(`${this.base}/platform/dashboard`, this.platformAuth(token)); }
  getPlatformOrganizations(token: string, params?: { search?: string; status?: string; page?: number; pageSize?: number }) {
    let httpParams = new HttpParams();
    if (params?.search) httpParams = httpParams.set('search', params.search);
    if (params?.status) httpParams = httpParams.set('status', params.status);
    if (params?.page) httpParams = httpParams.set('page', params.page);
    if (params?.pageSize) httpParams = httpParams.set('pageSize', params.pageSize);
    return this.http.get<any>(`${this.base}/platform/organizations`, { ...this.platformAuth(token), params: httpParams });
  }
  getPlatformOrganization(token: string, id: string) { return this.http.get<any>(`${this.base}/platform/organizations/${id}`, this.platformAuth(token)); }
  createPlatformOrganization(token: string, body: any) { return this.http.post<any>(`${this.base}/platform/organizations`, body, this.platformAuth(token)); }
  updatePlatformOrganization(token: string, id: string, body: any) { return this.http.put<any>(`${this.base}/platform/organizations/${id}`, body, this.platformAuth(token)); }
  suspendPlatformOrganization(token: string, id: string) { return this.http.post<any>(`${this.base}/platform/organizations/${id}/suspend`, {}, this.platformAuth(token)); }
  activatePlatformOrganization(token: string, id: string) { return this.http.post<any>(`${this.base}/platform/organizations/${id}/activate`, {}, this.platformAuth(token)); }
  getPlatformCampuses(token: string, params?: { organizationId?: string; search?: string; status?: string; page?: number; pageSize?: number }) {
    let httpParams = new HttpParams();
    if (params?.organizationId) httpParams = httpParams.set('organizationId', params.organizationId);
    if (params?.search) httpParams = httpParams.set('search', params.search);
    if (params?.status) httpParams = httpParams.set('status', params.status);
    if (params?.page) httpParams = httpParams.set('page', params.page);
    if (params?.pageSize) httpParams = httpParams.set('pageSize', params.pageSize);
    return this.http.get<any>(`${this.base}/platform/campuses`, { ...this.platformAuth(token), params: httpParams });
  }
  createPlatformSchool(token: string, organizationId: string, body: any) { return this.http.post<any>(`${this.base}/platform/organizations/${organizationId}/schools`, body, this.platformAuth(token)); }
  updatePlatformSchool(token: string, organizationId: string, schoolId: string, body: any) { return this.http.put<any>(`${this.base}/platform/organizations/${organizationId}/schools/${schoolId}`, body, this.platformAuth(token)); }
  createPlatformCampus(token: string, organizationId: string, schoolId: string, body: any) { return this.http.post<any>(`${this.base}/platform/organizations/${organizationId}/schools/${schoolId}/campuses`, body, this.platformAuth(token)); }
  updatePlatformCampus(token: string, campusId: string, body: any) { return this.http.put<any>(`${this.base}/platform/campuses/${campusId}`, body, this.platformAuth(token)); }
  suspendPlatformCampus(token: string, campusId: string) { return this.http.post<any>(`${this.base}/platform/campuses/${campusId}/suspend`, {}, this.platformAuth(token)); }
  activatePlatformCampus(token: string, campusId: string) { return this.http.post<any>(`${this.base}/platform/campuses/${campusId}/activate`, {}, this.platformAuth(token)); }
  getPlatformAdministrators(token: string, params?: { organizationId?: string; search?: string; status?: string }) {
    let httpParams = new HttpParams();
    if (params?.organizationId) httpParams = httpParams.set('organizationId', params.organizationId);
    if (params?.search) httpParams = httpParams.set('search', params.search);
    if (params?.status) httpParams = httpParams.set('status', params.status);
    return this.http.get<any>(`${this.base}/platform/administrators`, { ...this.platformAuth(token), params: httpParams });
  }
  invitePlatformAdministrator(token: string, organizationId: string, body: any) { return this.http.post<any>(`${this.base}/platform/organizations/${organizationId}/invitations`, body, this.platformAuth(token)); }
  resendPlatformInvitation(token: string, organizationId: string, invitationId: string) { return this.http.post<any>(`${this.base}/platform/organizations/${organizationId}/invitations/${invitationId}/resend`, {}, this.platformAuth(token)); }
  suspendPlatformAdministrator(token: string, organizationId: string, userId: string) { return this.http.post<any>(`${this.base}/platform/organizations/${organizationId}/administrators/${userId}/suspend`, {}, this.platformAuth(token)); }
  activatePlatformAdministrator(token: string, organizationId: string, userId: string) { return this.http.post<any>(`${this.base}/platform/organizations/${organizationId}/administrators/${userId}/activate`, {}, this.platformAuth(token)); }
  getPlatformAdministratorActivity(token: string, organizationId: string, userId: string) { return this.http.get<any>(`${this.base}/platform/organizations/${organizationId}/administrators/${userId}/activity`, this.platformAuth(token)); }
  resetPlatformAdministrator(token: string, organizationId: string, adminEmail: string) { return this.http.post<any>(`${this.base}/platform/organizations/${organizationId}/reset-admin`, { adminEmail }, this.platformAuth(token)); }
  getPlatformLeads(token: string, query: { status?: string; search?: string; dueOnly?: boolean }) {
    let params = new HttpParams();
    if (query.status) params = params.set('status', query.status);
    if (query.search) params = params.set('search', query.search);
    if (query.dueOnly) params = params.set('dueOnly', 'true');
    return this.http.get<any[]>(`${this.base}/platform/leads`, { ...this.platformAuth(token), params });
  }
  getPlatformLeadStats(token: string) { return this.http.get<any>(`${this.base}/platform/leads/stats`, this.platformAuth(token)); }
  getPlatformLead(token: string, id: string) { return this.http.get<any>(`${this.base}/platform/leads/${id}`, this.platformAuth(token)); }
  createPlatformLead(token: string, body: any) { return this.http.post<any>(`${this.base}/platform/leads`, body, this.platformAuth(token)); }
  updatePlatformLead(token: string, id: string, body: any) { return this.http.put<any>(`${this.base}/platform/leads/${id}`, body, this.platformAuth(token)); }
  addPlatformLeadNote(token: string, id: string, body: any) { return this.http.post<any>(`${this.base}/platform/leads/${id}/notes`, body, this.platformAuth(token)); }
  getPlatformAdmins(token: string) { return this.http.get<any[]>(`${this.base}/platform/admins`, this.platformAuth(token)); }
  createPlatformAdmin(token: string, body: any) { return this.http.post<any>(`${this.base}/platform/admins`, body, this.platformAuth(token)); }
  suspendPlatformAdmin(token: string, id: string) { return this.http.post<any>(`${this.base}/platform/admins/${id}/suspend`, {}, this.platformAuth(token)); }
  activatePlatformAdmin(token: string, id: string) { return this.http.post<any>(`${this.base}/platform/admins/${id}/activate`, {}, this.platformAuth(token)); }
  getPlatformPlans(token: string) { return this.http.get<any[]>(`${this.base}/platform/subscriptions/plans`, this.platformAuth(token)); }
  savePlatformPlan(token: string, body: any, id?: string) {
    return id
      ? this.http.put<any>(`${this.base}/platform/subscriptions/plans/${id}`, body, this.platformAuth(token))
      : this.http.post<any>(`${this.base}/platform/subscriptions/plans`, body, this.platformAuth(token));
  }
  getPlatformSubscriptions(token: string, params?: { status?: string; page?: number; pageSize?: number }) {
    let httpParams = new HttpParams();
    if (params?.status) httpParams = httpParams.set('status', params.status);
    if (params?.page) httpParams = httpParams.set('page', params.page);
    if (params?.pageSize) httpParams = httpParams.set('pageSize', params.pageSize);
    return this.http.get<any>(`${this.base}/platform/subscriptions`, { ...this.platformAuth(token), params: httpParams });
  }
  assignPlatformSubscription(token: string, organizationId: string, body: any) { return this.http.post<any>(`${this.base}/platform/organizations/${organizationId}/subscription`, body, this.platformAuth(token)); }
  getPlatformSubscriptionHistory(token: string, organizationId: string) { return this.http.get<any>(`${this.base}/platform/organizations/${organizationId}/subscription/history`, this.platformAuth(token)); }
  getPlatformAudit(token: string, params?: { page?: number; pageSize?: number; search?: string }) {
    let httpParams = new HttpParams();
    if (params?.page) httpParams = httpParams.set('page', params.page);
    if (params?.pageSize) httpParams = httpParams.set('pageSize', params.pageSize);
    if (params?.search) httpParams = httpParams.set('search', params.search);
    return this.http.get<any>(`${this.base}/platform/audit`, { ...this.platformAuth(token), params: httpParams });
  }
  getPlatformSettings(token: string) { return this.http.get<any>(`${this.base}/platform/settings`, this.platformAuth(token)); }
  updatePlatformSettings(token: string, body: any) { return this.http.put<any>(`${this.base}/platform/settings`, body, this.platformAuth(token)); }

  getCmsDashboard(schoolId: string) { return this.http.get<any>(`${this.base}/schools/${schoolId}/cms/dashboard`); }
  getCmsBranding(schoolId: string) { return this.http.get<any>(`${this.base}/schools/${schoolId}/cms/branding`); }
  saveCmsBranding(schoolId: string, body: any) { return this.http.put<any>(`${this.base}/schools/${schoolId}/cms/branding`, body); }
  getCmsPages(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/cms/pages`); }
  getCmsPage(schoolId: string, id: string) { return this.http.get<any>(`${this.base}/schools/${schoolId}/cms/pages/${id}`); }
  createCmsPage(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/cms/pages`, body); }
  updateCmsPage(schoolId: string, id: string, body: any) { return this.http.put<any>(`${this.base}/schools/${schoolId}/cms/pages/${id}`, body); }
  publishCmsPage(schoolId: string, id: string, body: any = {}) { return this.http.post<any>(`${this.base}/schools/${schoolId}/cms/pages/${id}/publish`, body); }
  unpublishCmsPage(schoolId: string, id: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/cms/pages/${id}/unpublish`, {}); }
  archiveCmsPage(schoolId: string, id: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/cms/pages/${id}/archive`, {}); }
  submitCmsPageForReview(schoolId: string, id: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/cms/pages/${id}/submit-review`, {}); }
  approveCmsPage(schoolId: string, id: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/cms/pages/${id}/approve`, {}); }
  getCmsPageRevisions(schoolId: string, id: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/cms/pages/${id}/revisions`); }
  restoreCmsPageRevision(schoolId: string, id: string, revisionId: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/cms/pages/${id}/revisions/${revisionId}/restore`, {}); }
  getCmsBanners(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/cms/banners`); }
  createCmsBanner(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/cms/banners`, body); }
  deleteCmsBanner(schoolId: string, id: string) { return this.http.delete<any>(`${this.base}/schools/${schoolId}/cms/banners/${id}`); }
  getCmsGallery(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/cms/gallery`); }
  createCmsGalleryItem(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/cms/gallery`, body); }
  hideCmsGalleryItem(schoolId: string, id: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/cms/gallery/${id}/hide`, {}); }
  restoreCmsGalleryItem(schoolId: string, id: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/cms/gallery/${id}/restore`, {}); }
  getCmsEvents(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/cms/events`); }
  createCmsEvent(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/cms/events`, body); }
  publishCmsEvent(schoolId: string, id: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/cms/events/${id}/publish`, {}); }
  getCmsNavigation(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/cms/navigation`); }
  saveCmsNavigation(schoolId: string, location: string, items: any[]) { return this.http.put<any>(`${this.base}/schools/${schoolId}/cms/navigation/${encodeURIComponent(location)}`, { location, items }); }
  getAcademicYears(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/academic-years`); }
  getClasses(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/classes`); }
  getSubjects(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/subjects`); }
  getDepartments(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/departments`); }
  getDesignations(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/designations`); }

  // Students
  getStudents(schoolId: string, academicYearId: string, page = 1, pageSize = 25, search = ''): Observable<PagedResult<any>> {
    let params = new HttpParams().set('academicYearId', academicYearId).set('page', page).set('pageSize', pageSize);
    if (search) params = params.set('search', search);
    return this.http.get<PagedResult<any>>(`${this.base}/schools/${schoolId}/students`, { params });
  }
  createStudent(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/students`, body); }
  getStudent(schoolId: string, id: string) { return this.http.get<any>(`${this.base}/schools/${schoolId}/students/${id}`); }
  getMyStudent(schoolId: string) { return this.http.get<{ id: string; studentCode: string; firstName: string; lastName: string }>(`${this.base}/schools/${schoolId}/students/me`); }

  // Employees
  getEmployees(schoolId: string, page = 1, pageSize = 25, search = ''): Observable<PagedResult<any>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (search) params = params.set('search', search);
    return this.http.get<PagedResult<any>>(`${this.base}/schools/${schoolId}/employees`, { params });
  }
  createEmployee(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/employees`, body); }
  updateEmployee(schoolId: string, id: string, body: any) { return this.http.put<any>(`${this.base}/schools/${schoolId}/employees/${id}`, body); }
  addGuardian(schoolId: string, studentId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/students/${studentId}/guardians`, body); }
  updateGuardian(schoolId: string, studentId: string, guardianId: string, body: any) { return this.http.put<any>(`${this.base}/schools/${schoolId}/students/${studentId}/guardians/${guardianId}`, body); }
  updateStudent(schoolId: string, id: string, body: any) { return this.http.put<any>(`${this.base}/schools/${schoolId}/students/${id}`, body); }
  updateSchool(schoolId: string, body: any) { return this.http.put<any>(`${this.base}/schools/${schoolId}`, body); }
  getFeeStructures(schoolId: string, academicYearId: string) {
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/fees/structures`, { params: { academicYearId } });
  }
  saveFeeStructure(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/fees/structures`, body); }
  getFeeCategories(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/fees/categories`); }
  saveFeeCategory(schoolId: string, name: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/fees/categories`, { name }); }
  saveAcademicYear(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/academic-years`, body); }
  updateAcademicYear(schoolId: string, id: string, body: any) { return this.http.put<any>(`${this.base}/schools/${schoolId}/academic-years/${id}`, body); }
  saveClass(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/classes`, body); }
  updateClass(schoolId: string, id: string, body: any) { return this.http.put<any>(`${this.base}/schools/${schoolId}/classes/${id}`, body); }
  saveSection(schoolId: string, classId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/classes/${classId}/sections`, body); }
  updateSection(schoolId: string, id: string, body: any) { return this.http.put<any>(`${this.base}/schools/${schoolId}/sections/${id}`, body); }
  saveSubject(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/subjects`, body); }
  updateSubject(schoolId: string, id: string, body: any) { return this.http.put<any>(`${this.base}/schools/${schoolId}/subjects/${id}`, body); }
  requestAttendanceCorrection(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/attendance/corrections`, body); }
  getAttendanceCorrections(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/attendance/corrections`, { params: { status: 'Pending' } }); }
  approveAttendanceCorrection(schoolId: string, id: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/attendance/corrections/${id}/approve`, {}); }
  rejectAttendanceCorrection(schoolId: string, id: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/attendance/corrections/${id}/reject`, {}); }
  getVehicles(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/transport/vehicles`); }
  getCalendar(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/calendar`); }
  saveCalendarEvent(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/calendar`, body); }
  saveVehicle(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/transport/vehicles`, body); }

  // Attendance
  getAttendance(schoolId: string, classId: string, sectionId: string, date: string) {
    return this.http.get<any>(`${this.base}/schools/${schoolId}/attendance`, { params: { classId, sectionId, date } });
  }
  getAttendanceOverview(schoolId: string, academicYearId: string, date: string) {
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/attendance/overview`, { params: { academicYearId, date } });
  }
  getAttendanceRoster(schoolId: string, academicYearId: string, classId: string, sectionId: string) {
    return this.http.get<{ studentId: string; studentCode: string; firstName: string; lastName: string }[]>(
      `${this.base}/schools/${schoolId}/attendance/roster`, { params: { academicYearId, classId, sectionId } });
  }
  markAttendance(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/attendance`, body); }

  // Fees
  getStudentPayments(schoolId: string, studentId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/fees/student/${studentId}`); }
  getFeeSchedule(schoolId: string, studentId: string, academicYearId: string) {
    return this.http.get<{ items: { category: string; amount: number }[]; total: number; paid: number; outstanding: number }>(
      `${this.base}/schools/${schoolId}/fees/student/${studentId}/schedule`, { params: { academicYearId } });
  }
  getFeeDues(schoolId: string, academicYearId: string, classId?: string) {
    const params: Record<string, string> = { academicYearId };
    if (classId) params['classId'] = classId;
    return this.http.get<{
      students: { studentId: string; studentCode: string; studentName: string; className: string; sectionName: string; scheduled: number; paid: number; outstanding: number }[];
      totalScheduled: number; totalPaid: number; totalOutstanding: number;
    }>(`${this.base}/schools/${schoolId}/fees/dues`, { params });
  }
  recordPayment(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/fees/record`, body); }

  // Transport
  getRoutes(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/transport/routes`); }
  getActiveTrips(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/transport/trips/active`); }

  // Library
  getLibraryBooks(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/library/books`); }
  saveLibraryBook(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/library/books`, body); }
  getLibraryIssues(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/library/issues`); }
  issueLibraryBook(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/library/issues`, body); }
  returnLibraryBook(schoolId: string, issueId: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/library/issues/${issueId}/return`, {}); }

  // Inventory
  getInventoryCategories(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/inventory/categories`); }
  saveInventoryCategory(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/inventory/categories`, body); }
  getInventoryItems(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/inventory/items`); }
  saveInventoryItem(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/inventory/items`, body); }
  saveInventoryMovement(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/inventory/movements`, body); }

  // Homework
  getHomework(schoolId: string, sectionId?: string) {
    let params = new HttpParams();
    if (sectionId) params = params.set('sectionId', sectionId);
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/homework`, { params });
  }

  // Examinations
  getExaminations(schoolId: string, academicYearId: string) {
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/examinations`, { params: { academicYearId } });
  }

  // Teacher assignments
  getTeacherAssignments(schoolId: string, academicYearId: string) {
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/teacher-assignments`, { params: { academicYearId } });
  }

  // Dashboard
  getDashboardStats(schoolId: string, academicYearId: string) {
    return this.http.get<any>(`${this.base}/schools/${schoolId}/dashboard`, { params: { academicYearId } });
  }
  getClassDistribution(schoolId: string, academicYearId: string) {
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/dashboard/class-distribution`, { params: { academicYearId } });
  }

  // Audit
  getAuditLog(page = 1, pageSize = 50, entityType?: string, actor?: string) {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (entityType) params = params.set('entityType', entityType);
    if (actor) params = params.set('actor', actor);
    return this.http.get<any>(`${this.base}/audit`, { params });
  }

  // Leave
  getLeaveTypes(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/leave/types`); }
  getLeaveRequests(schoolId: string, status?: string) {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/leave/requests`, { params });
  }
  getLeaveBalance(schoolId: string, employeeId?: string) { return this.http.get<any>(`${this.base}/schools/${schoolId}/leave/balance`, { params: employeeId ? { employeeId } : {} }); }
  applyLeave(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/leave/apply`, body); }
  approveLeave(schoolId: string, leaveId: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/leave/${leaveId}/approve`, {}); }
  rejectLeave(schoolId: string, leaveId: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/leave/${leaveId}/reject`, {}); }

  // Examinations
  createExamination(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/examinations`, body); }
  enterMarks(schoolId: string, examId: string, entries: any[]) { return this.http.post<any>(`${this.base}/schools/${schoolId}/examinations/${examId}/marks`, entries); }
  publishExam(schoolId: string, examId: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/examinations/${examId}/publish`, {}); }
  getMarksSheet(schoolId: string, examId: string, classId: string, sectionId: string, subjectId: string) { return this.http.get<any>(`${this.base}/schools/${schoolId}/examinations/${examId}/marks-sheet`, { params: { classId, sectionId, subjectId } }); }
  getStudentResults(schoolId: string, examId: string, studentId: string) { return this.http.get<any>(`${this.base}/schools/${schoolId}/examinations/${examId}/results/${studentId}`); }

  createHomework(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/homework`, body); }
  submitHomework(schoolId: string, homeworkId: string) { return this.http.post<any>(`${this.base}/schools/${schoolId}/homework/${homeworkId}/submit`, {}); }

  getStudentAttendance(schoolId: string, studentId: string, from: string, to: string) {
    return this.http.get<any>(`${this.base}/schools/${schoolId}/attendance/student/${studentId}`, { params: { from, to } });
  }

  getIntegrations(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/integrations`); }
  updateIntegration(schoolId: string, key: string, body: any) {
    return this.http.put<any>(`${this.base}/schools/${schoolId}/integrations/${key}`, body);
  }
  testIntegration(schoolId: string, key: string, body: any = {}) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/integrations/${key}/test`, body);
  }

  getAnnouncements(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/communications/announcements`); }
  sendAnnouncement(schoolId: string, body: any) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/communications/announcements`, body);
  }
  getNotificationOutbox(schoolId: string) {
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/communications/outbox`);
  }

  createOnlineFeeOrder(schoolId: string, body: { studentId: string; amount: number }) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/fees/online-order`, body);
  }
  getTransportMap(schoolId: string) {
    return this.http.get<any>(`${this.base}/schools/${schoolId}/transport/map`);
  }

  getPayrollRuns(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/payroll/runs`); }
  createPayrollRun(schoolId: string, year: number, month: number) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/payroll/runs`, { year, month });
  }
  finalizePayroll(schoolId: string, runId: string) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/payroll/runs/${runId}/finalize`, {});
  }
  getPayslips(schoolId: string, runId: string) {
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/payroll/runs/${runId}/payslips`);
  }

  getAccountingAccounts(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/accounting/accounts`); }
  createAccountingAccount(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/accounting/accounts`, body); }
  getAccountingCashAccounts(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/accounting/cash-accounts`); }
  createAccountingCashAccount(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/accounting/cash-accounts`, body); }
  getAccountingJournals(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/accounting/journals`); }
  createAccountingJournal(schoolId: string, body: any) { return this.http.post<any>(`${this.base}/schools/${schoolId}/accounting/journals`, body); }
  getAccountingTrialBalance(schoolId: string) { return this.http.get<any[]>(`${this.base}/schools/${schoolId}/accounting/trial-balance`); }

  getPublicCms(schoolCode: string) {
    return this.http.get<any>(`${this.base}/public/${encodeURIComponent(schoolCode)}/cms`);
  }

  requestEnquiryOtp(schoolCode: string, body: any) {
    return this.http.post<any>(`${this.base}/public/${encodeURIComponent(schoolCode)}/enquiries/otp`, body);
  }
  verifyEnquiryOtp(schoolCode: string, body: { challengeId: string; otp: string }) {
    return this.http.post<any>(`${this.base}/public/${encodeURIComponent(schoolCode)}/enquiries/otp/verify`, body);
  }
  getEnquiries(schoolId: string, status?: string, kind?: string) {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    if (kind) params = params.set('kind', kind);
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/enquiries`, { params });
  }
  getEnquiry(schoolId: string, id: string) {
    return this.http.get<any>(`${this.base}/schools/${schoolId}/enquiries/${id}`);
  }
  getEnquiryStaff(schoolId: string) {
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/enquiries/staff`);
  }
  assignEnquiry(schoolId: string, id: string, assignedToUserId: string) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/enquiries/${id}/assign`, { assignedToUserId });
  }
  updateEnquiryStatus(schoolId: string, id: string, status: string, followUpOn?: string) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/enquiries/${id}/status`, { status, followUpOn: followUpOn || null });
  }
  addEnquiryNote(schoolId: string, id: string, note: string, action = 'Call') {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/enquiries/${id}/notes`, { note, action });
  }

  getRegistrationSummary(schoolId: string, academicYearId?: string) {
    let params = new HttpParams();
    if (academicYearId) params = params.set('academicYearId', academicYearId);
    return this.http.get<any>(`${this.base}/schools/${schoolId}/registrations/summary`, { params });
  }
  getRegistrations(schoolId: string, filters: Record<string, string | number | undefined> = {}) {
    let params = new HttpParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && `${value}` !== '') params = params.set(key, `${value}`);
    });
    return this.http.get<{ items: any[]; total: number; page: number; pageSize: number }>(`${this.base}/schools/${schoolId}/registrations`, { params });
  }
  getRegistration(schoolId: string, id: string) {
    return this.http.get<any>(`${this.base}/schools/${schoolId}/registrations/${id}`);
  }
  createRegistration(schoolId: string, body: any) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/registrations`, body);
  }
  updateRegistration(schoolId: string, id: string, body: any) {
    return this.http.put<any>(`${this.base}/schools/${schoolId}/registrations/${id}`, body);
  }
  cancelRegistration(schoolId: string, id: string) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/registrations/${id}/cancel`, {});
  }
  payRegistrationFee(schoolId: string, id: string, amount: number, method = 'Cash') {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/registrations/${id}/fee`, { amount, method });
  }
  registrationAcknowledgement(schoolId: string, id: string) {
    return this.http.get(`${this.base}/schools/${schoolId}/registrations/${id}/acknowledgement`, { responseType: 'text' });
  }
  registrationReceipt(schoolId: string, id: string) {
    return this.http.get(`${this.base}/schools/${schoolId}/registrations/${id}/receipt`, { responseType: 'text' });
  }
  rejectRegistrationDocument(schoolId: string, documentId: string, reason: string) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/registrations/documents/${documentId}/reject`, { reason });
  }
  confirmRegistration(schoolId: string, id: string) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/registrations/${id}/confirm`, {});
  }
  getAdmissionForm(schoolId: string, id: string) {
    return this.http.get(`${this.base}/schools/${schoolId}/registrations/${id}/admission-form`, { responseType: 'text' });
  }
  issueBonafide(schoolId: string, id: string) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/registrations/${id}/bonafide`, {});
  }
  registrationDocuments(schoolId: string, id: string) {
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/registrations/${id}/documents`);
  }
  registrationDocumentFile(schoolId: string, documentId: string) {
    return this.http.get(`${this.base}/schools/${schoolId}/registrations/documents/${documentId}/file`, { responseType: 'blob' });
  }
  uploadRegistrationDocument(schoolId: string, id: string, file: File, kind: string) {
    const data = new FormData();
    data.append('file', file);
    data.append('kind', kind);
    return this.http.post<any>(`${this.base}/schools/${schoolId}/registrations/${id}/documents`, data);
  }
  verifyRegistrationDocument(schoolId: string, documentId: string) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/registrations/documents/${documentId}/verify`, {});
  }
  previewStudentImport(schoolId: string, academicYearId: string, file: File) {
    const data = new FormData();
    data.append('file', file);
    return this.http.post<any>(`${this.base}/schools/${schoolId}/registrations/import/preview`, data, { params: { academicYearId } });
  }
  commitStudentImport(schoolId: string, academicYearId: string, file: File) {
    const data = new FormData();
    data.append('file', file);
    return this.http.post<any>(`${this.base}/schools/${schoolId}/registrations/import/commit`, data, { params: { academicYearId } });
  }
  setStudentStatus(schoolId: string, id: string, status: string) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/students/${id}/status`, { status });
  }
  setStudentPhoto(schoolId: string, id: string, photoUrl: string) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/students/${id}/photo`, { photoUrl });
  }
  setEmployeeStatus(schoolId: string, id: string, status: string) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/employees/${id}/status`, { status });
  }
  setEmployeePhoto(schoolId: string, id: string, photoUrl: string) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/employees/${id}/photo`, { photoUrl });
  }
  createTeacherAssignment(schoolId: string, body: any) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/teacher-assignments`, body);
  }
  deactivateTeacherAssignment(schoolId: string, id: string) {
    return this.http.delete<void>(`${this.base}/schools/${schoolId}/teacher-assignments/${id}`);
  }

  getTimetableSettings(schoolId: string) {
    return this.http.get<any>(`${this.base}/schools/${schoolId}/timetable/settings`);
  }
  saveTimetableSettings(schoolId: string, diaryDeadline: string, weeklyPlanDeadline?: string) {
    return this.http.put<any>(`${this.base}/schools/${schoolId}/timetable/settings`, { diaryDeadline, weeklyPlanDeadline });
  }
  getPeriods(schoolId: string, academicYearId: string) {
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/timetable/periods`, { params: { academicYearId } });
  }
  savePeriod(schoolId: string, body: any) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/timetable/periods`, body);
  }
  deletePeriod(schoolId: string, academicYearId: string, id: string) {
    return this.http.delete<void>(`${this.base}/schools/${schoolId}/timetable/periods/${id}`, { params: { academicYearId } });
  }
  getTimetableGrid(schoolId: string, academicYearId: string, sectionId: string, date?: string) {
    let params = new HttpParams().set('academicYearId', academicYearId).set('sectionId', sectionId);
    if (date) params = params.set('date', date);
    return this.http.get<any>(`${this.base}/schools/${schoolId}/timetable/grid`, { params });
  }
  saveTimetableSlot(schoolId: string, body: any) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/timetable/slots`, body);
  }
  clearTimetableSlot(schoolId: string, id: string) {
    return this.http.delete<void>(`${this.base}/schools/${schoolId}/timetable/slots/${id}`);
  }
  getOpsToday(schoolId: string, academicYearId: string) {
    return this.http.get<any>(`${this.base}/schools/${schoolId}/ops-today`, { params: { academicYearId } });
  }
  getSubstitutions(schoolId: string, date: string) {
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/substitutions`, { params: { date } });
  }
  getAvailableSubstitutes(schoolId: string, academicYearId: string, date: string, periodId: string) {
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/substitutions/available`, { params: { academicYearId, date, periodId } });
  }
  assignSubstitute(schoolId: string, id: string, substituteEmployeeId: string) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/substitutions/${id}/assign`, { substituteEmployeeId });
  }
  getLessonPlans(schoolId: string, weekStart: string, sectionId?: string) {
    let params = new HttpParams().set('weekStart', weekStart);
    if (sectionId) params = params.set('sectionId', sectionId);
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/lesson-plans`, { params });
  }
  saveLessonPlan(schoolId: string, body: any) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/lesson-plans`, body);
  }
  getDiaries(schoolId: string, date: string, sectionId?: string) {
    let params = new HttpParams().set('date', date);
    if (sectionId) params = params.set('sectionId', sectionId);
    return this.http.get<any[]>(`${this.base}/schools/${schoolId}/diaries`, { params });
  }
  saveDiary(schoolId: string, body: any) {
    return this.http.post<any>(`${this.base}/schools/${schoolId}/diaries`, body);
  }
  uploadDiaryScan(
    schoolId: string, academicYearId: string, date: string, classId: string, sectionId: string,
    subjectId: string | null, file: File, employeeId?: string
  ) {
    const data = new FormData();
    data.append('academicYearId', academicYearId);
    data.append('date', date);
    data.append('classId', classId);
    data.append('sectionId', sectionId);
    if (subjectId) data.append('subjectId', subjectId);
    if (employeeId) data.append('employeeId', employeeId);
    data.append('file', file);
    return this.http.post<any>(`${this.base}/schools/${schoolId}/diaries/scan`, data);
  }
  getDiaryScan(schoolId: string, diaryId: string) {
    return this.http.get(`${this.base}/schools/${schoolId}/diaries/${diaryId}/scan`, { responseType: 'blob' });
  }
  getDiaryCompliance(schoolId: string, academicYearId: string, date?: string) {
    let params = new HttpParams().set('academicYearId', academicYearId);
    if (date) params = params.set('date', date);
    return this.http.get<any>(`${this.base}/schools/${schoolId}/diaries/compliance`, { params });
  }
  remindDiary(schoolId: string, academicYearId: string, date?: string) {
    let params = new HttpParams().set('academicYearId', academicYearId);
    if (date) params = params.set('date', date);
    return this.http.post<any>(`${this.base}/schools/${schoolId}/diaries/remind`, {}, { params });
  }
}
