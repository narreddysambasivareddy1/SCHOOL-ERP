# Running School ERP on a Windows server (no Docker)

For a Windows server that cannot run Docker (no virtualization, which is normal for AWS Windows instances). You work on the server over Remote Desktop (`mstsc`). The code lives on GitHub and on the server.

**What runs where**

| Part | How it runs | Address |
|---|---|---|
| Database | PostgreSQL 16, installed normally | `localhost:5432` (never open to the internet) |
| API and ERP web app | One process (the API serves the built web app), started by a scheduled task | `http://SERVER:8380` |
| Sales site | IIS (static files) | `http://SERVER:8300` |

Server size: 4 GB RAM is the minimum, 8 GB is comfortable (the web app build needs memory). 30 GB disk.

## One-time setup

Do these in an **Administrator PowerShell** on the server.

1. **Install the tools** (normal installers, accept the defaults):
   - Git for Windows: https://git-scm.com/download/win
   - .NET 10 **SDK** (x64): https://dotnet.microsoft.com/download/dotnet/10.0
   - Node.js 22 LTS: https://nodejs.org/en/download
   - PostgreSQL 16: https://www.enterprisedb.com/downloads/postgres-postgresql-downloads . Choose and remember the `postgres` administrator password. Keep port 5432.
   - Optional for working on the server: Visual Studio Code, and Claude Code.
2. **Get the code** (open a new PowerShell after installing so the tools are found):
   ```powershell
   cd C:\
   git clone https://github.com/narreddysambasivareddy1/SCHOOL-ERP.git
   cd C:\SCHOOL-ERP
   ```
3. **First run of the setup script.** It checks the tools and creates the settings file from a template:
   ```powershell
   .\scripts\windows\setup.ps1
   ```
   If PowerShell refuses to run scripts, run `Set-ExecutionPolicy -Scope Process Bypass` first, then try again.
4. **Fill in your settings yourself.** Open `C:\school-erp-config\server.env` in Notepad. Fill:
   - `SERVER_HOST`: the server's public IP address or name (no `http://`).
   - `POSTGRES_PASSWORD`: a new password for the application's database user (no `;` or `'`).
   - `JWT_SECRET`: long random text, at least 32 characters.

   Keep `SEED_SAMPLE_SCHOOL=true`, `NOTIFICATIONS_DEMO_MODE=true`, `NOTIFICATIONS_REAL_SEND=false`, `ALLOW_DATA_RESET=false` for a demo server. Leave the e-mail and WhatsApp values empty. This file is outside the repository and is never committed. Nobody else, including Claude, needs to see it.
5. **Run the setup script again.** It asks once for the `postgres` password (typed, never saved), creates the database and its user, turns on IIS, and opens Windows Firewall ports 8300 and 8380:
   ```powershell
   .\scripts\windows\setup.ps1
   ```
6. **First deployment** (a few minutes: it builds the API, the web app and the sales site):
   ```powershell
   .\scripts\windows\update.ps1 -First
   ```
   It ends by printing the three addresses.
7. **AWS security group:** open inbound **8300** and **8380**. Keep **5432** and anything else closed. Restrict to your own IP addresses if you can.

## Check it works

From any browser:
- `http://SERVER:8300` shows the sales site. Click **Book a demo**, submit, and read the code from the page (demo mode).
- `http://SERVER:8380/platform/login` is the platform console. Open **Leads** to see the request.
- `http://SERVER:8380/login` is the demo school (school code `bright-future`).

On the server itself:
```powershell
.\scripts\windows\api-ctl.ps1 status
Get-Content C:\school-erp\logs\api.log -Tail 40
```

## Updating after you change code

```powershell
cd C:\SCHOOL-ERP
.\scripts\windows\update.ps1
```
This pulls the latest `main`, rebuilds, and restarts the API. The settings file, the database and the uploads are never touched.

Other commands: `api-ctl.ps1 start | stop | restart | status`, and `update.ps1 -NoPull` to rebuild what is already on disk.

## Where things are

| What | Where |
|---|---|
| Settings (secrets) | `C:\school-erp-config\server.env` |
| Built API, web app, sales site | `C:\school-erp\api`, `\web`, `\sales` |
| Uploaded files | `C:\school-erp\private-uploads` |
| Backups made by the app | `C:\school-erp\backups` |
| API log | `C:\school-erp\logs\api.log` |

## Backup (for when real data is on it)

```powershell
& "C:\Program Files\PostgreSQL\16\bin\pg_dump.exe" -h localhost -U schoolerp -Fc -f C:\school-erp-backups\schoolerp.dump schoolerp
```
It asks for the database user's password. Keep a copy off the server. Also copy `C:\school-erp\private-uploads`.

## Troubleshooting

- **API does not answer:** read the end of `C:\school-erp\logs\api.log`. A database password mismatch or a missing `JWT_SECRET` shows there.
- **Sales site form says it cannot reach the server:** the API must be running, and `SERVER_HOST` in `server.env` must be the address you type in the browser. Run `update.ps1 -NoPull` after changing it.
- **Port already in use:** another program uses 8300 or 8380. Change `HTTP_PORT` or `SALES_SITE_PORT` in `server.env`, then `update.ps1 -NoPull`.
- **Build runs out of memory:** use a server with at least 4 GB (8 GB is better).

## Notes

- The API serves the web app only when `Hosting:WebRoot` is set. The Docker setup leaves it empty and is unchanged.
- This is a demo setup: plain HTTP, default demo passwords. Before real schools use it, put it behind HTTPS and change the default platform admin password (see `docs/SECURITY-BACKLOG.md`).
