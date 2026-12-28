# Sales site and Leads

Two separate things, kept apart on purpose.

| | What it is | Who uses it | Default address |
|---|---|---|---|
| **Sales site** (`sales-site/`) | The public EduCampus page with the "Book a demo" form. A small static project with no ERP code in it. | School owners who find you on the internet | `http://localhost:8300` |
| **The ERP** (`frontend/` + `backend/`) | The product: school sign-in, dashboards, and the **platform console** at `/platform`. | Your demo team and your customers | `http://localhost:8380` |

## How a lead travels

1. A visitor fills the form on the sales site and verifies their mobile number with a 6-digit code.
2. The API creates a **Lead** (only after the code is right). Asking twice with the same number within 30 days adds a note to the open lead instead of making a duplicate.
3. If `NOTIFICATIONS_OWNER_PHONE` or `NOTIFICATIONS_OWNER_EMAIL` is set in `.env`, you also get a WhatsApp or e-mail alert.
4. Your team works the lead in the **platform console**: `http://localhost:8380/platform/login` then **Leads**.

Leads belong to you, the software owner. They are never shown to any school, and the `/api/platform/leads` API accepts platform administrator tokens only. A school's own parent enquiries stay in that school's Enquiry desk and are not mixed in.

## The Leads screen

- Summary: open leads, follow-ups due today, overdue, new this week.
- List with search, status filter and a "due or overdue only" switch.
- Open a lead to change its status (New, Contacted, Demo scheduled, Demo done, Won, Lost), set the owner and the next follow-up date, and log calls and notes. Every change is kept in the history.
- **Add a lead** for people who phone you or are referred.

## Running it

```powershell
docker compose up -d --build api frontend sales-site
```

The database gets two new tables (`Leads`, `LeadActivities`) when the API starts. Nothing existing is changed. Take a backup first, as always.

## Settings for the sales site

Edit `sales-site/public/config.js`. No rebuild is needed; restart the container (`docker compose restart sales-site`) or just refresh.

```js
appUrl: "",   // empty = this same server on port 8380; or a full address such as https://demo.example.com
contactEmail: "",                  // shown only if filled in
contactPhone: "",                  // shown only if filled in
```

Environment variables: `SALES_SITE_PORT` (default 8300) and `FRONTEND_PORT` (default 8310, the bare ERP container; use 8380 for normal access).

Which school hosts the verification-code log: `Sales__HostSchoolCode` (default `bright-future`; if that school does not exist, the first active one is used). Nothing is shown to that school.

## Hosting on the internet

- Put the sales site on its own domain (for example `educampus.com`) and the ERP on another (for example `demo.educampus.com`). Set `appUrl` to the ERP's address.
- The sales site proxies only `/api/public/sales/` to the API. It cannot reach any other API route.
- Turn off `NOTIFICATIONS_DEMO_MODE` and configure WhatsApp, SMS or e-mail before real visitors use the form (see `NOTIFICATIONS.md`). In demo mode the code is shown on the page, which is right for a school demo and wrong for the public internet.
