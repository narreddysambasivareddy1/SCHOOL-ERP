using SchoolERP.Domain.Enums;

namespace SchoolERP.Domain.Entities;

public abstract class BaseEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public string? CreatedBy { get; set; }
    public string? UpdatedBy { get; set; }
    public bool IsDeleted { get; set; }
}

public abstract class TenantEntity : BaseEntity
{
    public Guid TenantId { get; set; }
    public Tenant? Tenant { get; set; }
}

public class Tenant : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public ICollection<School> Schools { get; set; } = [];
}

public class School : TenantEntity
{
    public string Name { get; set; } = string.Empty;
    public string? LogoUrl { get; set; }
    public string? PrimaryColor { get; set; }
    public string TimeZone { get; set; } = "Asia/Kolkata";
    public string DefaultLanguage { get; set; } = "en";
    public string Locale { get; set; } = "en-IN";
    public string Currency { get; set; } = "INR";
    public ICollection<Campus> Campuses { get; set; } = [];
    public ICollection<AcademicYear> AcademicYears { get; set; } = [];
}

public class Campus : TenantEntity
{
    public Guid SchoolId { get; set; }
    public School? School { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Address { get; set; }
    public bool IsActive { get; set; } = true;
}

public class AcademicYear : TenantEntity
{
    public Guid SchoolId { get; set; }
    public School? School { get; set; }
    public string Name { get; set; } = string.Empty;
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public bool IsCurrent { get; set; }
}

public class User : TenantEntity
{
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public bool MfaEnabled { get; set; }
    public DateTime? LastLoginAt { get; set; }
    public ICollection<UserRole> UserRoles { get; set; } = [];
}

public class Role : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public ICollection<UserRole> UserRoles { get; set; } = [];
}

public class UserRole : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public Guid RoleId { get; set; }
    public Role? Role { get; set; }
    public Guid? SchoolId { get; set; }
    // Null means organization-wide or school-wide access; a value scopes this role to one campus.
    public Guid? CampusId { get; set; }
    public Campus? Campus { get; set; }
    public DateTime? ExpiresAt { get; set; }
    public string? GrantedBy { get; set; }
}

public class Student : TenantEntity
{
    public Guid SchoolId { get; set; }
    public School? School { get; set; }
    public string StudentCode { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public DateOnly DateOfBirth { get; set; }
    public string? PhotoUrl { get; set; }
    public StudentStatus Status { get; set; } = StudentStatus.Active;
    public Guid? UserId { get; set; }
    public User? User { get; set; }
    public ICollection<StudentEnrollment> Enrollments { get; set; } = [];
    public ICollection<StudentGuardian> Guardians { get; set; } = [];
}

public class StudentEnrollment : TenantEntity
{
    public Guid StudentId { get; set; }
    public Student? Student { get; set; }
    public Guid AcademicYearId { get; set; }
    public AcademicYear? AcademicYear { get; set; }
    public Guid ClassId { get; set; }
    public Class? Class { get; set; }
    public Guid SectionId { get; set; }
    public Section? Section { get; set; }
    public string? RollNumber { get; set; }
    public Guid? CampusId { get; set; }
    public Campus? Campus { get; set; }
    public DateOnly EffectiveFrom { get; set; }
    public DateOnly? EffectiveTo { get; set; }
}

public class Guardian : TenantEntity
{
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string? Email { get; set; }
    public Guid? UserId { get; set; }
    public User? User { get; set; }
    public ICollection<StudentGuardian> Students { get; set; } = [];
}

public class StudentGuardian : TenantEntity
{
    public Guid StudentId { get; set; }
    public Student? Student { get; set; }
    public Guid GuardianId { get; set; }
    public Guardian? Guardian { get; set; }
    public string Relationship { get; set; } = string.Empty;
    public bool IsPrimary { get; set; }
    public bool CanPickup { get; set; }
    public bool ReceivesNotifications { get; set; } = true;
}

public class Class : TenantEntity
{
    public Guid SchoolId { get; set; }
    public School? School { get; set; }
    public string Name { get; set; } = string.Empty;
    public int SortOrder { get; set; }
    /// <summary>Optional school stage: Pre-primary, Primary, Middle, High or Senior secondary.</summary>
    public string? Stage { get; set; }
    public ICollection<Section> Sections { get; set; } = [];
}

public class Section : TenantEntity
{
    public Guid ClassId { get; set; }
    public Class? Class { get; set; }
    public string Name { get; set; } = string.Empty;
    public int Capacity { get; set; }
}

public class Subject : TenantEntity
{
    public Guid SchoolId { get; set; }
    public School? School { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public bool IsLanguage { get; set; }
}

public class TeacherAssignment : TenantEntity
{
    public Guid AcademicYearId { get; set; }
    public AcademicYear? AcademicYear { get; set; }
    public Guid EmployeeId { get; set; }
    public Employee? Employee { get; set; }
    public Guid SubjectId { get; set; }
    public Subject? Subject { get; set; }
    public Guid ClassId { get; set; }
    public Class? Class { get; set; }
    public Guid SectionId { get; set; }
    public Section? Section { get; set; }
    public bool CanTakeAttendance { get; set; } = true;
    public bool CanSetHomework { get; set; } = true;
    public bool CanEnterMarks { get; set; } = true;
    public bool IsActive { get; set; } = true;
    public string? PeriodSlot { get; set; }
    public string? ElectiveGroup { get; set; }
}

public class Employee : TenantEntity
{
    public Guid SchoolId { get; set; }
    public School? School { get; set; }
    public string EmployeeCode { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string? Phone { get; set; }
    public string? PhotoUrl { get; set; }
    public Guid? DepartmentId { get; set; }
    public Department? Department { get; set; }
    public Guid? DesignationId { get; set; }
    public Designation? Designation { get; set; }
    public DateOnly JoiningDate { get; set; }
    public EmployeeStatus Status { get; set; } = EmployeeStatus.Active;
    public Guid? UserId { get; set; }
    public User? User { get; set; }
    public decimal BasicSalary { get; set; }
}

public class Department : TenantEntity
{
    public Guid SchoolId { get; set; }
    public string Name { get; set; } = string.Empty;
}

public class Designation : TenantEntity
{
    public Guid SchoolId { get; set; }
    public string Name { get; set; } = string.Empty;
}

public class CalendarEvent : TenantEntity
{
    public Guid SchoolId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public DateOnly EventDate { get; set; }
    public string Kind { get; set; } = "Event";
    public bool RequiresConsent { get; set; }
}

public class AuditEvent : TenantEntity
{
    public string Actor { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public string EntityType { get; set; } = string.Empty;
    public string? EntityId { get; set; }
    public string? OldValues { get; set; }
    public string? NewValues { get; set; }
    public string? IpAddress { get; set; }
    public DateTime OccurredAt { get; set; } = DateTime.UtcNow;
}

// ── Platform Admin (software provider level, not tenant-bound) ──────────────
public class PlatformAdmin : BaseEntity
{
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public DateTime? LastLoginAt { get; set; }
}

/// <summary>Provider-level audit trail. School operational audits stay on <see cref="AuditEvent"/>.</summary>
public class PlatformAuditLog : BaseEntity
{
    public string Actor { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public string EntityType { get; set; } = string.Empty;
    public string? EntityId { get; set; }
    public string? Details { get; set; }
    public string? IpAddress { get; set; }
    public DateTime OccurredAt { get; set; } = DateTime.UtcNow;
}

public class PlatformSetting : BaseEntity
{
    public string Key { get; set; } = string.Empty;
    public string Value { get; set; } = string.Empty;
}

/// <summary>Catalog of SaaS plans. This is administration only and does not record payments.</summary>
public class SubscriptionPlan : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int? MaxStudents { get; set; }
    public int? MaxUsers { get; set; }
    public int? MaxSchools { get; set; }
    public int? MaxCampuses { get; set; }
    public bool IsActive { get; set; } = true;
}

/// <summary>Assignment of a plan to an organization. History is retained; no payment is implied.</summary>
public class OrganizationSubscription : TenantEntity
{
    public Guid PlanId { get; set; }
    public SubscriptionPlan? Plan { get; set; }
    public string Status { get; set; } = "Active";
    public DateTime StartsAt { get; set; } = DateTime.UtcNow;
    public DateTime? ExpiresAt { get; set; }
    public bool IsCurrent { get; set; } = true;
    public string? Notes { get; set; }
    public string AssignedBy { get; set; } = string.Empty;
}

// ── Invitation tokens ───────────────────────────────────────────────────────
public class UserInvitation : TenantEntity
{
    public string Email { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public Guid? SchoolId { get; set; }
    public Guid? CampusId { get; set; }
    public string RoleName { get; set; } = string.Empty;
    public string TokenHash { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
    public DateTime? AcceptedAt { get; set; }
    public Guid? AcceptedByUserId { get; set; }
    public string InvitedBy { get; set; } = string.Empty;
}

// ── Password reset tokens ───────────────────────────────────────────────────
public class PasswordResetToken : TenantEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
    public DateTime? UsedAt { get; set; }
    public string? IpAddress { get; set; }
}

// ── Website CMS ─────────────────────────────────────────────────────────────
public class CmsPage : TenantEntity
{
    public Guid SchoolId { get; set; }
    public Guid? CampusId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string? MetaDescription { get; set; }
    public string? ContentJson { get; set; }
    public string Status { get; set; } = "Draft"; // Draft, Published, Archived
    public DateTime? PublishedAt { get; set; }
    public DateTime? ScheduledAt { get; set; }
    public string? PublishedBy { get; set; }
    public int Revision { get; set; } = 1;
    public ICollection<CmsPageRevision> Revisions { get; set; } = [];
}

public class CmsPageRevision : TenantEntity
{
    public Guid PageId { get; set; }
    public CmsPage? Page { get; set; }
    public string? ContentJson { get; set; }
    public int Revision { get; set; }
    public string SavedBy { get; set; } = string.Empty;
}

public class CmsBanner : TenantEntity
{
    public Guid SchoolId { get; set; }
    public Guid? CampusId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Subtitle { get; set; }
    public string? ImageUrl { get; set; }
    public string? LinkUrl { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}

public class CmsGalleryItem : TenantEntity
{
    public Guid SchoolId { get; set; }
    public Guid? CampusId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Caption { get; set; }
    public string MediaUrl { get; set; } = string.Empty;
    public string MediaType { get; set; } = "Image"; // Image, Video, Embed
    public string? ThumbnailUrl { get; set; }
    public string? Album { get; set; }
    public bool IsHidden { get; set; }
    public int SortOrder { get; set; }
}

public class CmsEvent : TenantEntity
{
    public Guid SchoolId { get; set; }
    public Guid? CampusId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? ImageUrl { get; set; }
    public DateOnly EventDate { get; set; }
    public string? Location { get; set; }
    public string Status { get; set; } = "Draft";
    public DateTime? PublishedAt { get; set; }
}

public class CmsNavMenu : TenantEntity
{
    public Guid SchoolId { get; set; }
    public string Location { get; set; } = "Primary"; // Primary, Footer
    public ICollection<CmsNavItem> Items { get; set; } = [];
}

public class CmsNavItem : TenantEntity
{
    public Guid MenuId { get; set; }
    public CmsNavMenu? Menu { get; set; }
    public string Label { get; set; } = string.Empty;
    public string? Url { get; set; }
    public Guid? PageId { get; set; }
    public int SortOrder { get; set; }
    public Guid? ParentId { get; set; }
}

public class CmsBranding : TenantEntity
{
    public Guid SchoolId { get; set; }
    public string? LogoUrl { get; set; }
    public string? FaviconUrl { get; set; }
    public string? PrimaryColor { get; set; }
    public string? SecondaryColor { get; set; }
    public string? FontFamily { get; set; }
    public string? HeroTagline { get; set; }
    public string? AboutText { get; set; }
    public string? ContactEmail { get; set; }
    public string? ContactPhone { get; set; }
    public string? Address { get; set; }
    public string? FacebookUrl { get; set; }
    public string? TwitterUrl { get; set; }
    public string? YoutubeUrl { get; set; }
    public string? InstagramUrl { get; set; }
}
