namespace SchoolERP.API.Authorization;

public static class RoleNames
{
    public const string Leadership = "SchoolAdmin,OrganizationAdmin,CampusAdmin,PlatformSuperAdmin";
    public const string Hr = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,HRManager";
    public const string AdmissionsWrite = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,AdmissionOfficer";
    public const string AdmissionsDesk = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,AdmissionOfficer,FrontOffice";
    public const string StudentDirectory = "SchoolAdmin,OrganizationAdmin,CampusAdmin,PlatformSuperAdmin,AdmissionOfficer,FrontOffice,Teacher,AttendanceOfficer,Accountant";
    public const string EmployeeDirectory = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,HRManager,Teacher,AttendanceOfficer";
    public const string Teaching = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,Teacher";
    public const string OfficeDashboard = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,Accountant,HRManager,AdmissionOfficer,TransportManager,FrontOffice";
    public const string Communications = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,Teacher,AttendanceOfficer";
    public const string AttendanceStaff = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,Teacher,AttendanceOfficer";
    public const string FeesStaff = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,Accountant";
    public const string Payroll = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,HRManager,PayrollOfficer";
    public const string LeaveApply = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,HRManager,Teacher,AttendanceOfficer";
    public const string LeaveDecide = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,HRManager";
    public const string TransportWrite = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,TransportManager";
    public const string Substitutions = "SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,HRManager";
}
