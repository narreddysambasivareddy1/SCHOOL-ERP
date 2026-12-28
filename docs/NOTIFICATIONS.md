# OTP and notification channels

How the website enquiry form verifies a visitor's phone number, how messages are sent, and how to set it up and test it.
This is **Phase 1: testing only**. Nothing is really sent until you turn it on.

## What happens

1. A visitor fills the enquiry form and taps **Send verification code**.
2. The API checks the phone number (normalised to E.164, default +91), the rate limits and the hidden honeypot field.
3. It makes a 6-digit code, saves **only a hash** (5 minutes to live, 5 attempts), and sends the code.
   Order: **WhatsApp**, then **SMS** (if set up), then **email**. It stops at the first one that delivers.
4. The visitor types the code. When it is right, the enquiry is saved as verified and appears on the dashboard.
   Unverified submissions are never saved.
5. After a verified enquiry, the details go to the owner on **WhatsApp and email**
   (`NOTIFICATIONS_OWNER_PHONE`, `NOTIFICATIONS_OWNER_EMAIL`). Front-office staff still get the in-app alert.

Every attempt is written to the notification log (the existing message log) with the recipient **masked**
(`+91******3210`, `a***@example.com`). The code itself is never stored or logged: the log row says `[hidden]`.

## Rules in force

| Rule | Value |
|---|---|
| Code | 6 digits, secure random, stored as a BCrypt hash, one use |
| Lifetime | 5 minutes |
| Wrong attempts | 5, then the code is locked |
| Resend gap | 30 seconds |
| Per phone number | 3 codes per hour |
| Per IP address | 10 codes per hour, plus a broad limit of 10 requests / 10 minutes on the endpoint (ASP.NET rate limiter) |
| Bots | Hidden honeypot field. CAPTCHA: a marked place in `EnquiryService.RequestOtpAsync` and in the form |

Too many requests answer HTTP 429 with a `Retry-After` header; the form shows a countdown.

## Settings

All keys come from environment variables (`.env`, never committed). `.env.example` lists them with empty values.
Empty values fall back to the defaults in `docker-compose.yml`.

| Variable | Meaning |
|---|---|
| `NOTIFICATIONS_DEMO_MODE` | `true` on a **demo server only**: nothing is sent and the 6-digit code is shown on the form, so a school demo works with no WhatsApp or email keys. Keep `false` on a live server. |
| `NOTIFICATIONS_REAL_SEND` | `true` to really send. `false` (default): nothing leaves, and the form cannot deliver codes. |
| `NOTIFICATIONS_OWNER_PHONE` / `_EMAIL` | Who receives each verified enquiry. Change at go-live, no code change. |
| `WHATSAPP_ACCESS_TOKEN` | Meta access token. |
| `WHATSAPP_PHONE_NUMBER_ID` | Meta phone number ID. |
| `WHATSAPP_USE_TEMPLATES` | `false` for the test number (plain text). `true` for live (approved templates). |
| `WHATSAPP_TEMPLATE_OTP`, `WHATSAPP_TEMPLATE_ENQUIRY_ALERT` | Names of approved templates (live). |
| `WHATSAPP_OTP_BUTTON` | `true` if your authentication template has a copy-code button. |
| `NOTIFICATIONS_EMAIL_HOST/PORT/SECURITY/USERNAME/PASSWORD/FROM` | SMTP. Defaults point to Mailpit. `SECURITY` is `None`, `StartTls` or `Ssl`. |
| `SMS_PROVIDER`, `SMS_GATEWAY_URL/USERNAME/PASSWORD` | SMS. `smsgate` (Android SMS Gateway app) for testing. |

## Test 1: e-mail with Mailpit (no accounts needed)

Mailpit is a local test inbox. Nothing is sent to the internet.

1. In `.env` set `NOTIFICATIONS_REAL_SEND=true` and leave all WhatsApp values empty.
2. `docker compose up -d --build api mailpit`
3. Open the site's enquiry form and submit it with any email address.
4. Open **http://localhost:8025**. The code email is there. Enter the code in the form.
5. The enquiry now shows on the dashboard. If `NOTIFICATIONS_OWNER_EMAIL` is set, the owner email also appears in Mailpit.

## Test 2: WhatsApp with Meta's free test number

**You do these steps yourself (not Claude):**

1. Go to developers.facebook.com, create an app, choose the WhatsApp use case.
   If you see an onboarding failure, retry in an Incognito window.
2. Open **WhatsApp > API Setup**. Meta gives you a **test number**, its **Phone Number ID**, and a
   **temporary access token** (valid 24 hours; make a new one each day while testing).
3. Under **To**, add up to **5 recipient numbers** (your own phones). WhatsApp sends each one a code to confirm.
4. Press **Send message** on that page to send the *Hello World* message to your phone.
   **Reply to it from your phone.** This opens the 24-hour window in which the test number may send plain text.
5. Put the values in `.env` (never in the chat, never in git):
   ```
   WHATSAPP_ACCESS_TOKEN=...
   WHATSAPP_PHONE_NUMBER_ID=...
   NOTIFICATIONS_REAL_SEND=true
   NOTIFICATIONS_OWNER_PHONE=your number
   ```
6. `docker compose up -d --build api`
7. Submit the enquiry form using **one of the numbers you added in step 3**. The code arrives on WhatsApp.

Webhooks are **not needed** for sending. Subscribe the app to your business account only if you later want
delivery receipts or replies.

If the code does not arrive: the window may have closed (reply to the Hello message again), the number is not in
the recipient list, or the token has expired. The log row shows the reason; see **Where to look** below.

## Test 3: SMS with an Android phone (optional)

1. Install the open source *SMS Gateway for Android* app on a spare phone with a SIM and start its local server.
2. Set `SMS_PROVIDER=smsgate`, `SMS_GATEWAY_URL=http://<phone-ip>:8080`, `SMS_GATEWAY_USERNAME`, `SMS_GATEWAY_PASSWORD`
   (shown in the app). Check the app's own page for the exact URL and path of your version.
3. To test SMS alone, leave the WhatsApp values empty. SMS is tried before e-mail.

SMS in India needs **TRAI DLT registration** for production. The place to plug in a DLT provider such as MSG91 is
`SmsChannel.SendViaMsg91Async`.

## Test the whole flow from PowerShell

```powershell
$body = @{ kind='Admission'; parentName='Test Parent'; phone='98765 43210'; email='test@example.com';
           gradeInterested='Grade 1'; message='Please call me' } | ConvertTo-Json
$r = Invoke-RestMethod -Method Post -Uri http://localhost:8380/api/public/bright-future/enquiries/otp `
       -ContentType 'application/json' -Body $body
$r        # shows challengeId and which channel was used
# read the code on WhatsApp / in Mailpit, then:
Invoke-RestMethod -Method Post -Uri http://localhost:8380/api/public/bright-future/enquiries/otp/verify `
  -ContentType 'application/json' -Body (@{ challengeId=$r.challengeId; otp='123456' } | ConvertTo-Json)
```

## Where to look

* **Message log:** the `NotificationMessages` table (also shown in the app's message log). Columns: channel,
  masked recipient, `Status` (`Sent`, `Failed`, `Skipped`), `ErrorDetails`, time. A `Skipped` row with
  "Real sending is off" means `NOTIFICATIONS_REAL_SEND` is not `true`. "Channel is not configured" means a key is missing.
* **API logs:** `docker compose logs api --tail 80`. Codes and tokens are never logged.

## Before going live

* Meta **business verification** and an approved **authentication template** for the code
  (set `WHATSAPP_USE_TEMPLATES=true`, `WHATSAPP_TEMPLATE_OTP`, and `WHATSAPP_OTP_BUTTON` if it has a button).
  Also approve a template for the owner alert (`WHATSAPP_TEMPLATE_ENQUIRY_ALERT`) because the owner has not messaged the number first.
* A **permanent token** from a System User, and a real number that is not already on WhatsApp.
* SMS in India: TRAI DLT registration through a provider.
* One WhatsApp number and one set of email settings **per school** (today these are single settings for the whole installation).
* Get each person's **opt-in** before messaging them, and keep a human fallback.
* Put real SMTP details in `.env` and remove Mailpit from the production compose file.

## Adding more messages later

Fee reminders, links to mobile and general notices use the same service:
`INotificationService.SendAsync(new DirectSendRequest(...))` with a template key. Callers never name a provider.
The older `DispatchAsync` path still only records sandbox rows, so it is unchanged and sends nothing real.

## Files

* `Application/Interfaces/INotificationChannel.cs`, `IServices.cs` (`DirectSendRequest`)
* `Infrastructure/Notifications/`: `WhatsAppChannel`, `EmailChannel` (MailKit), `SmsChannel`, `PhoneNumber`, `OtpCodes`/`OtpPolicy`
* `Infrastructure/Services/NotificationService.cs`, `EnquiryService.cs`
* `API/Controllers/PublicEnquiriesController.cs`, `API/Program.cs` (rate limiter)
* `frontend/.../public-enquiry.component.ts`
* Tests: `backend/tests/SchoolERP.Tests.Unit/NotificationChannelTests.cs`
