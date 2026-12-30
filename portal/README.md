# Royal Ocean client portal

| Page | Path | Who uses it |
|---|---|---|
| Login | `portal/index.html` | Clients and staff. The "Client Login" button on royalosl.com links here |
| Client dashboard | `portal/dashboard.html` | Clients: shipments, live tracking, documents, rebooking, finance |
| Admin panel | `portal/admin/index.html` | Staff: overview, jobs, booking requests, client logins, finance, team |

The portal has two modes, set by `portal/js/config.js`:

- **Demo mode** (config empty): sample data kept in each browser. Good for trying it out, **not secure**.
  Demo logins: client `demo@client.com` / `client123`, admin `mujtaba@royalosl.com` / `admin123`, staff `operations@demo.com` / `staff123`.
- **Live mode** (config filled in): real logins and data on your Supabase project.

---

## Go live with Supabase (about 15 minutes, once)

### 1. Create the project
1. Sign up at **supabase.com** → **New project**. Name: `royal-ocean-portal`. Choose a strong database password (save it somewhere safe). Region: the closest one to Pakistan/UAE, e.g. *Mumbai* or *Singapore*.
2. Wait about 2 minutes until the project is ready.

### 2. Create the database
1. Left menu → **SQL Editor** → **New query**.
2. Open `supabase/schema.sql` from this repository, copy everything, paste, click **Run**. It should finish with "Success".

### 3. Lock sign-up and set the website address
1. **Authentication → Sign In / Providers** → turn **off** "Allow new users to sign up". Only your team creates logins.
2. **Authentication → URL Configuration**:
   - Site URL: `https://royalosl.com/portal/index.html`
   - Redirect URLs: add `https://royalosl.com/portal/index.html`

### 4. Create your admin login
1. **Authentication → Users → Add user → Create new user**: your email + a strong password, tick **Auto Confirm User**.
2. **SQL Editor → New query**: paste `supabase/first-admin.sql`, change the email in it to yours, **Run**. It shows one row with `role = admin`.
3. *(Optional)* run `supabase/seed-demo.sql` to load sample shipments while you test. It has a delete block at the bottom for later.

### 5. Add the login-management function
This runs on Supabase's server and is what creates client logins, resets passwords and suspends access.
1. Left menu → **Edge Functions → Deploy a new function → Via Editor**.
2. Function name: **`manage-users`** (exactly).
3. Delete the sample code, paste all of `supabase/functions/manage-users/index.ts`, click **Deploy**.
   *(Developers can instead run `supabase functions deploy manage-users` with the Supabase CLI.)*

### 6. Connect the website
1. **Project Settings → API** (or **Data API**): copy the **Project URL** and the **anon public** key.
2. Put them in `portal/js/config.js`:
   ```js
   window.ROSL_CONFIG = {
     supabaseUrl: 'https://YOUR-PROJECT.supabase.co',
     supabaseAnonKey: 'eyJ...your anon key...'
   };
   ```
   The anon key is meant to be public. **Never** put the `service_role` key in the website.
3. Publish the website. Go to `royalosl.com/portal`, choose **Royal Ocean staff**, sign in with your admin login.

4. The first staff sign-in asks for two things: a new password, then setting up two-step sign-in (a 6-digit code from your phone's passwords app or an authenticator app). Staff and admins can't see any data without the code.

### 7. Start using it
- **Team & Roles → Add team member** creates a login for each member of staff. **Manage** resets a login (forgotten password or lost phone) or removes it when someone leaves, handing their jobs to someone else.
- **Clients & Portal Access → New client company**, then **Create client login**. Copy the message it shows (link + email + temporary password) and send it to the client by email. They set their own password on first sign-in.
- **Jobs & Shipments → New job** adds a shipment. Upload the B/L, invoice and other PDFs in the job; the client downloads them from their dashboard.
- **Finance → Invoice settings** (admin): enter the address, NTN and bank details printed on invoices, and the next job and invoice numbers. These are stored in Supabase, not in this public repository.
- **Finance → New invoice** fills in the job details, adds up charges, exchange rate and sales tax, and makes the PDF. **New payable** records money owed to agents and carriers.
- **Finance → Price changes** (admin) lists every price, payment and bank detail change and who made it.
- If the only admin loses their phone: Supabase → SQL Editor → `delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'YOUR EMAIL');`, then sign in and set it up again.

---

## Who can do what (enforced by the database)

| | Client (full) | Client (tracking) | Client (finance) | Staff | Admin |
|---|---|---|---|---|---|
| See own company's shipments & shipping documents | ✓ | ✓ | ✓ | all | all |
| Upload documents | ✓ | ✓ | – | ✓ | ✓ |
| See invoices, including invoice files | ✓ | – | ✓ | all | all |
| Send booking requests | ✓ | – | – | ✓ | ✓ |
| See job prices, buying costs, agent payables, approvals | – | – | – | ✓ | ✓ |
| Create jobs, invoices, client logins | – | – | – | ✓ | ✓ |
| Approve, pay agents, suspend or delete logins, add, reset or remove staff, see price changes | – | – | – | – | ✓ |

Clients never see other companies' data or Royal Ocean's buying costs. Suspending a login or a company blocks it immediately.

## Files
- `portal/js/store.js` loads and saves data for both modes. Live mode talks to Supabase.
- `portal/js/invoice.js` works out invoice totals and draws the invoice page and PDF.
- `portal/js/vendor/jspdf-4.2.1.min.js` makes the PDF (bundled, loaded only when needed).
- `supabase/schema.sql` contains the tables, security rules and the private `documents` storage bucket. It is safe to re-run.
- `supabase/functions/manage-users/index.ts` is the server function for logins.
- `portal/js/vendor/supabase-2.120.1.js` is the Supabase browser library (bundled, no CDN needed).
