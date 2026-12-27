# ED PULSE — MASTER SAAS BUSINESS ARCHITECTURE & IMPLEMENTATION PROMPT

## 1. YOUR ROLE

Act as a Principal SaaS Architect, Enterprise Software Engineer, DevOps Architect, Cloud Infrastructure Engineer and Product Designer.

Your assignment is to transform the existing SCHOOL-ERP repository into a commercially deployable, enterprise-grade, cloud-independent School ERP product under the EdPulse brand.

This is an existing project with significant development already completed. You MUST inspect and preserve the existing application, database, features, business logic, authentication, UI and Git history.

**Do not create a replacement project. Do not rebuild everything from scratch.**

You are responsible for auditing, planning, implementing, testing and documenting the complete solution.

## 2. BUSINESS VISION

EdPulse will be a commercial School ERP software company.

The company will have:

- A main corporate website showcasing products and services.
- A product information and pricing section.
- Sales enquiry and demo request functionality.
- A sales team with controlled demonstration access.
- A central platform administration portal.
- Dedicated ERP installations for individual customer schools.
- Customer onboarding and licence management.
- Software updates, technical support and maintenance services.

The product must support different hosting arrangements.

### Hosting providers

1. Amazon Web Services (AWS).
2. Microsoft Azure.
3. Google Cloud Platform (GCP).
4. Customer-owned on-premises infrastructure.

Do not make the application dependent on any single cloud provider.

## 3. MANDATORY DEPLOYMENT BUSINESS MODEL

Support BOTH deployment ownership models.

### Model A: Customer-managed infrastructure

The customer owns and pays for its infrastructure.

Examples:
- Customer AWS account.
- Customer Azure subscription.
- Customer GCP project.
- Customer-owned Windows or Linux server.

EdPulse provides:
- ERP installation package.
- Deployment assistance.
- Licence activation.
- Application upgrades.
- Technical support.
- Optional managed maintenance.

### Model B: EdPulse-managed infrastructure

EdPulse owns or manages the hosting infrastructure.

EdPulse provides:
- Hosting.
- Application deployment.
- Database management.
- Backups and restoration.
- Monitoring.
- Application upgrades.
- Security maintenance.
- Technical support.

The customer purchases the ERP subscription and hosting service.

The system must support both models without maintaining separate ERP codebases.

## 4. DEDICATED CUSTOMER ARCHITECTURE

This is a strict architectural requirement.

Every customer school must receive:

- Its own application deployment.
- Its own PostgreSQL database.
- Its own database credentials.
- Its own storage configuration.
- Its own backup and restoration process.
- Its own domain or subdomain.
- Its own licence configuration.
- Its own deployment and upgrade history.

Example:

- demo.edpulse.in
- schoola.edpulse.in
- schoolb.edpulse.in
- schoolc.edpulse.in

A school must never access another school's database, files, users or information.

Use separate infrastructure resources wherever practical. Clearly document the isolation guarantees and remaining shared infrastructure risks.

Do not implement shared-database multi-tenancy as a substitute for the selected dedicated deployment model.

## 5. CENTRAL ED PULSE PLATFORM

Design a central management platform separate from individual customer ERP installations.

Required capabilities:

### Company administration
- Platform Super Admin.
- Organization and customer management.
- Product and package management.
- Subscription and licence management.
- Deployment management.
- Version and release management.
- Infrastructure inventory.
- Customer support management.
- Usage and operational reporting.

### Customer onboarding
- Register prospective schools.
- Approve customers.
- Select deployment ownership model.
- Select cloud provider or on-premises hosting.
- Create customer deployment records.
- Generate installation configuration.
- Track deployment status.
- Activate customer licences.

### Licence management
- Licence issuance and activation.
- Subscription expiry.
- Renewal management.
- Feature entitlements.
- School and campus limits.
- User limits.
- Secure offline grace period.
- Licence validation and audit logs.

Customer ERP installations must continue operating during temporary outages of the central platform, subject to valid licence and agreed grace-period policies.

Never allow a temporary licensing service outage to unexpectedly disable a school's essential educational operations.

## 6. SALES DEMONSTRATION PLATFORM

Build a separate demonstration environment.

Required features:

- Demo school configuration.
- Sample student records.
- Sample staff records.
- Sample fees and accounting transactions.
- Sample attendance.
- Sample examinations and results.
- Sample transport information.
- Demo School Admin account.
- Demo Teacher account.
- Demo Accountant account.
- Demo Parent account.
- Demo Student account.

Salespeople must have controlled access to demo installations.

Requirements:
- Never expose real customer data.
- Demo data must be resettable.
- Provide demo access expiry.
- Prevent demo users from accessing platform administration.
- Clearly label demo transactions and communications.
- Disable real payment and messaging operations unless explicitly configured and authorized.

## 7. CLOUD-INDEPENDENT TECHNICAL ARCHITECTURE

Inspect and reuse the existing technology stack.

Preferred architecture:

- Frontend: Existing Angular application.
- Backend: Existing ASP.NET Core application.
- Database: PostgreSQL.
- Containerization: Docker.
- Local development: Docker Desktop.
- Deployment: Docker Compose initially, with an extensible path to orchestrated deployment.
- Reverse proxy: Nginx or an equivalent supported web server.
- Source control: Existing GitHub repository.
- CI/CD: GitHub Actions.

Create provider-independent interfaces for:

- File storage.
- Email delivery.
- SMS delivery.
- Payment gateways.
- Backup storage.
- Monitoring.
- Licence validation.
- Deployment automation.

Implement provider adapters where required:

- AWS S3.
- Azure Blob Storage.
- Google Cloud Storage.
- Local/on-premises file storage.

Avoid hard-coded cloud-provider credentials, service URLs or proprietary dependencies in business logic.

Use configuration and environment variables for deployment-specific settings.

## 8. WINDOWS AND LINUX SUPPORT

The product must support customer infrastructure choices.

Linux:
- Docker Engine.
- Docker Compose.
- Linux-based containers.

Windows:
- IIS-based deployment where appropriate.
- ASP.NET Core hosting.
- Windows-compatible PostgreSQL configuration.
- Windows service management.
- Documented deployment procedures.

Do not assume that Docker Desktop is supported on Windows Server.

Do not assume that Linux containers can run natively on every Windows Server installation.

Document the actual requirements and limitations of each deployment method.

## 9. EXISTING AWS ENVIRONMENT

An existing Windows Server 2025 Datacenter EC2 instance is available.

Preserve its existing services.

Important existing components:
- IIS.
- Existing edpulse.in domain and website.
- PostgreSQL 17 on port 5433.
- PostgreSQL 19 on port 5432.
- Existing Windows services.
- Existing application configuration.

Do not:
- Reinstall Windows.
- Replace the existing EC2.
- Create another AWS account.
- Delete or reset PostgreSQL installations.
- Change existing database passwords.
- Change existing .env files.
- Remove existing IIS websites.
- Change DNS records without approval.
- Expose database ports publicly.

The existing Windows EC2 must not be assumed to support Linux containers until the necessary virtualization and container capabilities are verified.

AWS ECS/Fargate may be evaluated for future Linux-container hosting, but the architecture must also support Azure, GCP and on-premises deployments.

## 10. DATABASE AND DATA PRESERVATION

The existing SCHOOL-ERP project contains a working PostgreSQL schema and restored development data.

Requirements:
- Preserve existing migrations.
- Preserve existing tables and relationships.
- Preserve existing business records.
- Verify migration compatibility.
- Provide repeatable customer database initialization.
- Support backup and restoration.
- Support database upgrades.
- Never destroy customer data during application upgrades.

Do not run destructive database migrations without an explicit backup and documented approval.

Do not replace the existing database with a newly invented schema.

## 11. EXISTING ERP FUNCTIONALITY

Inspect all existing modules.

Preserve and complete the existing ERP functionality, including:

- Student management.
- Admissions.
- Staff and HR.
- Attendance.
- Fees.
- Accounting.
- Payroll.
- Examinations.
- Homework.
- Library.
- Inventory.
- Transport.
- Communication.
- Leave management.
- Organization administration.
- Campus management.
- Website CMS.
- Platform administration.
- Parent and student portals.

Each module must have complete frontend-to-database workflows, appropriate role permissions, validation, error handling and auditability.

Do not replace real functionality with mock data, static screens or simulated success messages.

## 12. UI AND USER EXPERIENCE

Maintain a premium, professional, commercial SaaS experience.

Requirements:
- Consistent design system.
- Modern dashboard.
- Responsive desktop, tablet and mobile layouts.
- Role-specific navigation.
- Consistent typography and spacing.
- Meaningful charts and statistics backed by real data.
- Loading, error, empty and success states.
- Accessible forms and controls.
- Professional login and onboarding experience.

Apply the design consistently across all modules.

Do not stop after redesigning the dashboard.

## 13. SECURITY AND RELIABILITY

Implement:
- Secure authentication.
- Role-based access control.
- Strong customer isolation.
- Secure secrets management.
- HTTPS.
- Database least-privilege access.
- Audit logging.
- Rate limiting.
- Secure file uploads.
- Backup verification.
- Disaster recovery procedures.
- Dependency vulnerability checks.

Never commit real credentials, passwords, JWT secrets, API keys or private certificates.

## 14. IMPLEMENTATION PHASES

Execute the work in the following order.

### Phase 1 — Existing repository audit
- Inspect all branches and current implementation.
- Identify the actual application architecture.
- Inspect Dockerfiles and docker-compose.yml.
- Inspect database migrations.
- Inspect existing .env configuration.
- Identify existing functionality and incomplete features.
- Identify provider-specific dependencies.
- Identify security and deployment gaps.

Deliver a factual audit report.

### Phase 2 — Architecture foundation
- Establish portable deployment configuration.
- Define dedicated customer installation structure.
- Define central platform responsibilities.
- Define licensing architecture.
- Define cloud-provider abstraction interfaces.
- Define customer-managed and company-managed deployment procedures.

### Phase 3 — Portable deployment package
- Build versioned application images.
- Standardize environment configuration.
- Create installation scripts.
- Create upgrade scripts.
- Create rollback procedures.
- Create backup and restoration scripts.
- Create health checks.

### Phase 4 — Demo deployment
- Create an independent demo database.
- Configure demo users and sample data.
- Deploy the demonstration ERP.
- Verify all major business workflows.
- Implement demo reset procedures.

### Phase 5 — Central platform
- Implement customer onboarding.
- Implement deployment records.
- Implement licence management.
- Implement release management.
- Implement operational monitoring.

### Phase 6 — Customer provisioning
- Automate dedicated application deployment.
- Automate dedicated database provisioning.
- Automate customer configuration.
- Automate secure initial administrator setup.
- Implement deployment status reporting.

### Phase 7 — Provider validation
Test the same release package on:
- AWS.
- Azure.
- GCP.
- On-premises Linux.
- On-premises Windows using the supported Windows deployment method.

Document any provider-specific installation differences.

### Phase 8 — Production readiness
- Complete automated tests.
- Complete security checks.
- Verify backups and restoration.
- Verify upgrade and rollback.
- Verify customer isolation.
- Verify licensing during central-service outages.
- Produce final operational documentation.

## 15. NON-NEGOTIABLE WORKING RULES

1. Inspect before modifying.
2. Preserve existing source code and functionality.
3. Do not start a new project.
4. Do not delete existing .env files.
5. Do not change database passwords.
6. Do not overwrite existing customer data.
7. Do not invent completed functionality.
8. Do not claim deployment success without actual verification.
9. Do not replace real API integrations with mocks.
10. Do not make AWS mandatory.
11. Do not create separate codebases for each provider.
12. Do not make central-platform availability mandatory for normal school operations.
13. Do not perform destructive operations without approval.
14. Maintain backward compatibility wherever practical.
15. Commit changes in small, understandable stages.
16. Run tests after each implementation phase.
17. Maintain a clear implementation status report.

## 16. REQUIRED DELIVERABLES

Create and maintain these documents:

- docs/EDPULSE-BUSINESS-ARCHITECTURE.md
- docs/EDPULSE-TECHNICAL-ARCHITECTURE.md
- docs/CUSTOMER-DEPLOYMENT-GUIDE.md
- docs/CUSTOMER-ONBOARDING-GUIDE.md
- docs/CLOUD-PROVIDER-COMPATIBILITY.md
- docs/LICENSING-ARCHITECTURE.md
- docs/DATABASE-BACKUP-AND-RECOVERY.md
- docs/PRODUCTION-READINESS-CHECKLIST.md
- docs/IMPLEMENTATION-STATUS.md

For every phase, report:
- Completed work.
- Incomplete work.
- Files changed.
- Database changes.
- Tests executed.
- Test results.
- Deployment verification.
- Remaining risks.
- Next implementation steps.

Provide a percentage based on verified completion, not estimated progress.

## 17. START NOW

First inspect the complete existing repository and current Git branch.

Do not immediately modify application code.

Produce:
1. Existing architecture report.
2. Business architecture gap analysis.
3. Technical deployment gap analysis.
4. Database and migration assessment.
5. Cloud portability assessment.
6. Prioritized implementation plan.
7. Risk assessment.
8. Exact files that require modification.

After presenting the audit, begin implementing the approved architecture incrementally, preserving all existing work.

**FINAL OBJECTIVE**

Build EdPulse into a commercially deployable, cloud-independent School ERP business.

One codebase. One product. Multiple dedicated customer installations. AWS, Azure, GCP and on-premises support. Customer-managed and company-managed hosting. Professional sales demo. Central platform management. Secure customer data. Reliable upgrades, backups and support.

The final result must be a working commercial product, not merely an architecture document or a collection of attractive dashboards.