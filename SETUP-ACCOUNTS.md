# Turning on accounts (Phase 1)

About 20–30 minutes, all free, no credit card. Until you finish, Sweet Hymns keeps working
normally without the sign-in button.

**What you'll end up with:** a "person" button in the top bar. People sign in with
**Google** or with an **emailed link** (no password), and their favorite hymns, saved
backgrounds and settings follow them to every device.

> 🔐 **Two kinds of keys.** Supabase gives you a **public key** (called *anon public* or
> *publishable*) and a **secret key** (called *service_role* or *secret*). Only the
> **public** one ever goes into Sweet Hymns's files. Never paste the secret one anywhere in
> the project, because the code will be public on GitHub.

---

## Part A: Create the Supabase project (~5 min)

1. Go to **https://supabase.com** → **Start your project** → sign up (GitHub or email).
2. Click **New project**:
   - **Name:** `sweet-hymns`
   - **Database password:** click *Generate*, then save it in your password manager
     (Sweet Hymns doesn't need it, but you might later).
   - **Region:** the one closest to you (e.g. *Southeast Asia (Singapore)*).
3. Click **Create new project** and wait 1–2 minutes.

## Part B: Create the table (~2 min)

1. In the left menu, open **SQL Editor** → **New query**.
2. Open `supabase/schema.sql` from the project folder (`D:\Code\hymnal-practice`), copy **all** of it, and paste it in.
3. Click **Run**. You should see "Success. No rows returned".

This creates one table (`user_data`) plus the **security rules** that let each person
see and change only their own row.

## Part C: Connect Sweet Hymns to the project (~2 min)

1. Left menu → **Project Settings** (gear icon) → **API** (or **API Keys**).
2. Copy the **Project URL** (looks like `https://abcd1234.supabase.co`).
3. Copy the **anon public** key (or **publishable** key). Not the secret one!
4. Open `js/config.js` in the project folder (`D:\Code\hymnal-practice`) and paste them in:

   ```js
   supabaseUrl: "https://abcd1234.supabase.co",
   supabaseAnonKey: "eyJhbGciOi…",   // the anon / publishable key
   ```
5. Save the file.

## Part D: Tell Supabase where Sweet Hymns lives (~1 min)

Left menu → **Authentication** → **URL Configuration**:

- **Site URL:** `http://localhost:5173`
- **Redirect URLs** → *Add URL*: `http://localhost:5173/**`

When the site goes on GitHub Pages later, add that address too, e.g.
`https://YOUR-USERNAME.github.io/sweet-hymns/**`, and make it the Site URL.

✅ **Email sign-in now works.** Reload Sweet Hymns (Ctrl+F5), click the person icon, enter your
email, and tap the link in the email you receive.

> Supabase's built-in email sender only allows a few emails per hour. That's fine for
> testing. Before sharing widely, connect a free email service (e.g. Resend) under
> **Authentication → Emails → SMTP settings**. Ask Claude when you get there.

## Part E: Google sign-in (~10–15 min)

1. In Supabase: **Authentication** → **Sign In / Providers** → **Google**. Copy the
   **Callback URL** it shows (like `https://abcd1234.supabase.co/auth/v1/callback`).
   Keep this tab open.
2. Go to **https://console.cloud.google.com** → top bar project picker → **New project** →
   name it `Sweet Hymns` → **Create**.
3. Menu → **APIs & Services** → **OAuth consent screen** (may be called *Google Auth Platform*):
   - **App name:** Sweet Hymns · **User support email:** yours
   - **Audience / User type:** *External*
   - **Contact email:** yours → finish / create.
   - While testing, add your own Google address under **Test users**.
4. **APIs & Services** → **Credentials** → **Create credentials** → **OAuth client ID**:
   - **Application type:** *Web application* · **Name:** Sweet Hymns
   - **Authorized JavaScript origins:** `http://localhost:5173`
   - **Authorized redirect URIs:** paste the **Callback URL** from step 1
   - **Create**. Copy the **Client ID** and **Client secret**.
5. Back in Supabase's Google provider page: turn it **on**, paste the **Client ID** and
   **Client secret**, then **Save**. (The client secret lives only inside Supabase, never in Sweet Hymns's files.)

✅ Reload Sweet Hymns. **Continue with Google** now works for you (and any test users).

**Before sharing publicly:** in Google's consent screen, add your hosted **privacy page**
(`https://YOUR-USERNAME.github.io/sweet-hymns/privacy.html`) and click **Publish app**.
Also replace `[your contact email]` in `privacy.html` with an address for deletion requests.

Don't want Google yet? Set `google: false` in `js/config.js` and only email links show.

---

## How it works (for the curious)

| Piece | File | Job |
|---|---|---|
| Settings | `js/config.js` | Your project URL + public key |
| Database rules | `supabase/schema.sql` | One row per user; only you can touch your row |
| Sign-in & sync | `js/account.js` | Sign-in panel; loads, merges and saves your data |
| Bridge | `js/app.js` → `SweetHymnsApp` | The only door between the app and your account data |

**When you sign in on a new device**, nothing is lost: favorites and saved backgrounds from
the device and from the account are **combined**, and your account's settings win. After
that, every change is saved to your account about a second later.

**Signing out** keeps a copy on that device; it just stops syncing.
