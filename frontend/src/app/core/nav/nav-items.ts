import { Roles } from '../auth/roles';

export interface NavItem {
  label: string;
  icon: string;
  route: string;
  roles?: string[];
  group: string;
}

/** Single source of truth for the sidebar. Roles mirror the route guards. */
export const ALL_NAV: NavItem[] = [
  { label: 'Dashboard', icon: 'pi pi-th-large', route: '/dashboard', group: 'Workspace', roles: Roles.officeDashboard },
  { label: 'My dashboard', icon: 'pi pi-th-large', route: '/teacher/dashboard', group: 'Workspace', roles: Roles.teach },
  { label: 'My dashboard', icon: 'pi pi-th-large', route: '/student/dashboard', group: 'Workspace', roles: ['Student'] },
  { label: 'Family', icon: 'pi pi-home', route: '/parent/dashboard', group: 'Workspace', roles: ['Parent'] },
  { label: 'Calendar', icon: 'pi pi-calendar', route: '/calendar', group: 'Workspace', roles: Roles.academics },

  { label: 'Enquiry desk', icon: 'pi pi-inbox', route: '/enquiries', group: 'Admissions & People', roles: Roles.admissions },
  { label: 'Registrations', icon: 'pi pi-id-card', route: '/registrations', group: 'Admissions & People', roles: Roles.admissions },
  { label: 'Admissions', icon: 'pi pi-user-plus', route: '/admissions', group: 'Admissions & People', roles: Roles.admissions },
  { label: 'Students', icon: 'pi pi-users', route: '/students', group: 'Admissions & People', roles: Roles.students },
  { label: 'Staff & HR', icon: 'pi pi-id-card', route: '/staff', group: 'Admissions & People', roles: Roles.staff },
  { label: 'Leave', icon: 'pi pi-calendar-plus', route: '/leave', group: 'Admissions & People', roles: Roles.leave },

  { label: 'Classes & allocation', icon: 'pi pi-sitemap', route: '/academics', group: 'Academics', roles: Roles.academics },
  { label: 'Timetable', icon: 'pi pi-table', route: '/timetable', group: 'Academics', roles: Roles.academics },
  { label: 'Substitutions', icon: 'pi pi-users', route: '/substitutions', group: 'Academics', roles: Roles.substitutions },
  { label: 'Lesson plans', icon: 'pi pi-calendar', route: '/lesson-plans', group: 'Academics', roles: Roles.academics },
  { label: 'Class diary', icon: 'pi pi-book', route: '/diary', group: 'Academics', roles: Roles.academics },
  { label: 'Attendance', icon: 'pi pi-check-square', route: '/attendance', group: 'Academics', roles: Roles.academics },
  { label: 'Homework', icon: 'pi pi-book', route: '/homework', group: 'Academics', roles: Roles.academics },
  { label: 'Exams & results', icon: 'pi pi-file', route: '/examinations', group: 'Academics', roles: Roles.academics },

  { label: 'Fees', icon: 'pi pi-wallet', route: '/fees', group: 'Finance', roles: Roles.fees },
  { label: 'Accounting', icon: 'pi pi-book', route: '/accounting', group: 'Finance', roles: Roles.accounting },
  { label: 'Payroll', icon: 'pi pi-briefcase', route: '/payroll', group: 'Finance', roles: Roles.payroll },

  { label: 'Transport', icon: 'pi pi-map', route: '/transport', group: 'Operations', roles: Roles.transport },
  { label: 'Library', icon: 'pi pi-bookmark', route: '/library', group: 'Operations', roles: Roles.library },
  { label: 'Inventory', icon: 'pi pi-box', route: '/inventory', group: 'Operations', roles: Roles.inventory },
  { label: 'Messages', icon: 'pi pi-send', route: '/communications', group: 'Operations', roles: Roles.messages },
  { label: 'Announcements', icon: 'pi pi-megaphone', route: '/announcements', group: 'Operations', roles: Roles.announcements },
  { label: 'Website CMS', icon: 'pi pi-globe', route: '/cms', group: 'Operations', roles: Roles.leadership },

  { label: 'Analytics', icon: 'pi pi-chart-bar', route: '/analytics', group: 'Reports & Administration', roles: Roles.leadership },
  { label: 'Audit', icon: 'pi pi-history', route: '/audit', group: 'Reports & Administration', roles: Roles.schoolControl },
  { label: 'Organization & campuses', icon: 'pi pi-sitemap', route: '/organization', group: 'Reports & Administration', roles: Roles.leadership },
  { label: 'Settings', icon: 'pi pi-cog', route: '/settings', group: 'Reports & Administration', roles: Roles.leadership },
  { label: 'Integrations', icon: 'pi pi-link', route: '/integrations', group: 'Reports & Administration', roles: Roles.schoolControl },
];

export const GROUP_COLORS: Record<string, string> = {
  'Workspace': '#fbbf24', 'Admissions & People': '#22d3ee', 'Academics': '#34d399',
  'Finance': '#fb923c', 'Operations': '#a3e635', 'Reports & Administration': '#c4b5fd'
};

export function groupColor(name: string): string {
  return GROUP_COLORS[name] ?? '#c7d2fe';
}

export function navGroupsFor(userRoles: string[]): { name: string; items: NavItem[] }[] {
  const items = ALL_NAV.filter(i => !i.roles || i.roles.some(r => userRoles.includes(r)));
  const groups: { name: string; items: NavItem[] }[] = [];
  for (const item of items) {
    const g = groups.find(x => x.name === item.group);
    if (g) g.items.push(item); else groups.push({ name: item.group, items: [item] });
  }
  return groups;
}
