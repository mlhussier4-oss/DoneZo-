# Decisions log

Decisions the owner has approved, and questions still open. Newest at the top of each section.

## Approved

- **2026-11-12 — Size details:** turf installation and lawn mowing have an optional typed "dimensions" box (e.g. 15 x 25) that shows the square footage; lawn sizes show their ranges (Small under 3,000 sq ft; Medium 3,000–8,000; Large 8,000–15,000; Extra large over 15,000).
- **2026-11-12 — One-step job completion for providers:** "Mark job completed" → "Form of payment" (Card sends the invoice with a pay link and completes on Stripe's confirmation; Cash/Venmo/Cash App/Check records it paid and completes the job). The customer gets the invoice in the chat and a "rate your provider" prompt on their dashboard.
- **2026-11-12 — Providers can hide jobs** from their job board (private to their business; "Hidden jobs" lets them unhide). Hiding also clears that job from the red new-jobs badge.
- **2026-11-12 — Bids no longer include "Possible extra charges"** (owner request; changes Blueprint §5's bid contents). The bid is the price for the job as described; "Not included" remains.
- **2026-11-12 — House cleaning questions:** type of home, size (sq ft ranges), bedrooms, bathrooms, what needs cleaning (several allowed: whole home, kitchen, living room, bathrooms, bedrooms), type of clean. All optional, tap-to-choose.
- **2026-11-12 — New service: Turf installation** (artificial turf for yards, pet areas and putting greens). Optional questions: size, what's there now, main use. Providers who offer it tick it in their marketplace profile.
- **2026-11-12 — Photos are required** when posting a job (at least one; 2–3 suggested). The service choice stays a one-tap first step; from a homepage service card the homeowner lands straight on the photos.
- **2026-11-12 — Fast posting and live booking** (replaces the 2026-11-10 "email code at Post Job" decision):
  - Homeowners post a job **without entering an email**. They land on their dashboard, where bids appear **live** under the job (no bid emails).
  - **Picking a bid** notifies the provider immediately. The provider must **confirm the job and price with an arrival time**. **Only then** does a **chat open under the job** (owner refinement, same day), so nothing the homeowner shares can reach a provider who lets the time run out.
  - The provider has **5 minutes** to confirm, shown as a **live countdown**. From **2:00 left** the homeowner can **add 10 minutes** or **drop the provider**. If time runs out, the provider loses the job and the homeowner can pick another bid; the other bids stay available until a provider confirms.
- **2026-11-11 — Look:** professional navy and gray, with yellow on buttons.
- **2026-11-11 — Support address:** support@donezo.org.
- **2026-11-11 — Bids:** customers see all bids under their job listing on their dashboard, not by email.
- **2026-11-11 — Domain: donezo.org** (bought on Cloudflare by the owner). Start on free hosting plans for a private test; upgrade before charging real providers.
- **2026-11-11 — Two provider plans** (replaces the single $9.99 plan, and changes the Blueprint's business-tools-only option):
  - **DoneZo Basic, $9.99/month:** marketplace only. Includes the profile, job board, sealed bids, the jobs they win (scheduling, messages, photos, completion), card payments for marketplace jobs with payouts, and a simple calendar of marketplace jobs.
  - **DoneZo Pro, $19.99/month:** marketplace plus all business tools: customer database, recurring services, estimates and invoices for their own customers, recorded cash/Venmo/check payments, reports and CSV, route planning, and team members.
  - Providers who only want business tools buy Pro and can keep the marketplace switched off; marketplace participation is still never forced.
  - The card fee is the same on every plan (3% since 2026-12-29; it was 10%). No trial.
  - Upgrading takes effect immediately, with Stripe charging the prorated difference. Downgrading takes effect at the next billing date.
  - After a downgrade, business records are kept but hidden until the provider upgrades again.
- **2026-11-11 — Employees see job prices** on jobs assigned to them (no change for now).
- **2026-11-11 — Paid access:** providers must have an active paid subscription to use DoneZo, both the CRM and the marketplace. **$9.99/month, one price for everyone, no free trial** (paid at sign-up). Replaces the earlier free-beta default.
- **2026-11-11 — Card fee: 10% of every card payment made through DoneZo**, marketplace jobs *and* providers' own (CRM) customers. **This changes Blueprint rule 8** ("no marketplace commissions on CRM-only payments") at the owner's request. Still no fee on cash, Venmo, Cash App or check.
- **2026-11-11 — Refunds:** when a card payment is refunded, DoneZo's 10% is refunded too.
- **2026-11-11 — Technical: Stripe Accounts v2.** Stripe now requires new Connect platforms to create provider accounts with Accounts v2. Providers get a full Stripe dashboard; Stripe collects processing fees from them and covers losses (equivalent to the approved direct-charges setup).
- **2026-11-11 — Stripe charge type:** direct charges. The provider is the seller of record and handles card processing fees, refunds and disputes; DoneZo takes an application fee. Still needs an accountant/lawyer review before live mode.
- **2026-11-11 — Marketplace price is all-in:** no sales tax is added on top of an accepted bid; changes go through a customer-approved change order.
- **2026-11-11 — Service areas:** US only. Providers choose a home ZIP plus a radius in miles (1–60). Launch area: **Austin, TX** (35 miles around downtown ZIP 78701); admins can add or close areas.
- **2026-11-10 — Working brand name:** DoneZo. Kept in one config file so it can be changed later.
- **2026-11-10 — Customer signup:** customers fill in the job first, then confirm with a one-time email code at "Post Job". No password.
- **2026-11-10 — Build order:** CRM before marketplace. Phases are now: 1 Foundation, 2 CRM, 3 Marketplace, 4 Payments, 5 Advanced, 6 Launch.

## Waiting for the owner

- **Create the three free accounts** (Vercel, Supabase, Resend) so DoneZo can go online for a private test at donezo.org. Paid plans (about $45/month) only before charging real providers.
- **Support email:** suggested support@donezo.org, forwarded free by Cloudflare Email Routing.
- **Attorney review** of the Terms and Privacy pages (legal name now filled in: HomeHire LLC, a Texas LLC — owner confirmed 2026-11-18; no street address shown on the site).
- **Later, separately:** approval to switch Stripe from test mode to live payments.

## Defaults in use until the owner says otherwise

- Job requests stay open 7 days and expire automatically; customers can repost.
- A customer can cancel a booking until the work has started; after that they report a problem instead.
- Provider job board shows only jobs inside the provider's radius and services.
- Each visit is its own job (a weekly service creates one job per week), so every visit can be completed, photographed and invoiced separately.
- Recurring services keep 90 days of visits on the calendar.
- "Revenue" on the dashboard means payments received (recorded or, later, Stripe-verified), not invoices sent.
- Invoices start with a 14-day due date; estimates are valid for 30 days. Both can be changed per document.

- Reviews go from customer to provider only.
- Invoice tax is a rate the provider enters (no automatic tax calculation).
- "Verified" badges are granted by an admin after a manual document check.

- Team members (managers and employees) are included in the $9.99/month plan, with no limit on how many.
- Invitations expire after 7 days. An email that already has a DoneZo account can't be invited; the person should use a different email for work.
- An employee's job report counts each completed job they were assigned to. If two people did the job, its price is split evenly between them.
- Reports count revenue on the day a payment was received, minus refunds.

- Support requests: up to 10 per person per day; replies are shown in DoneZo with a notification (no email yet).
- Sign-in codes expire after 15 minutes; passwords need at least 8 characters with a letter and a number.

## Business risk noted (no change made)

Card entry is not required, cash/Venmo/Cash App carry no fee, and the address is revealed when a bid is accepted. Customers and providers can therefore settle off-platform easily, so marketplace fee income may be small and subscriptions are likely to be the main revenue.

## 2026-11-12 — Card payment is mandatory for providers
Every provider accepts card through DoneZo. On the marketplace profile the Card option is always ticked and can't be unticked; cash, Venmo, Cash App and check stay optional. Enforced in the database (`businesses_card_required` check), on the server and in the UI. Existing providers were updated to include card.

## 2026-11-12 — Provider terms (payments and jobsite responsibility)
Providers must accept the Provider terms: they run an independent business, collect payment from their own customers (card through Stripe as a tool; cash/Venmo/Cash App/check entirely between them), are responsible for their work, the jobsite, damage, injuries, licenses, insurance and taxes, and won't hold DoneZo responsible for customer non-payment or jobsite issues. Friendly wording requested by the owner. Required checkbox at sign-up; existing owners accept once before continuing. Acceptance (who, when, version) is stored on the business. Wording is a draft for attorney review before public launch.

## 2026-11-12 — Bids are final; fake bids lose marketplace access
Provider terms (version 2026-11-12.2) add a Bidding section: a bid is the provider's final price for the job as described (extra work goes through a change request the customer approves); fake, placeholder or misleading bids lose the provider their marketplace access. Admins can remove/restore marketplace access on Admin → Businesses (withdraws open bids, notifies the provider, logged in the audit log; business tools keep working). Existing owners re-accept the updated terms once.

## 2026-11-12 — Homepage "no back-and-forth" message; reviews and stats on hold
Homepage adds a banner in DoneZo's own voice ("No phone tag. No inbox full of sales pitches. No back-and-forth.") and a homeowner bullet that pros can't message them until they pick one. The owner asked for invented reviews and statistics; these were not added (FTC rule on fake reviews and false advertising; project rule 7). A real-review carousel and real live counts were offered; owner will say when to add them.
Fix: removing a provider from the marketplace no longer blocks their paid access to business tools (business_has_access ignores businesses.is_suspended, which only means "removed from marketplace").

## 2026-11-12 — Turf installation removed; Car detailing added
Turf installation is hidden as a service (kept in the database so past jobs keep their history). New service: Car detailing (mobile, at the customer's home) with quick questions: vehicle type, number of vehicles, what's needed (Interior detail / Exterior detail / Both), condition, and water/power available.

## 2026-11-13 — Push notifications
Every in-app notification is also sent as a push notification (with the device's sound) to devices the person turned on: customers get new bids and messages; providers get new jobs near them, "you were chosen, confirm within 5 minutes", accepted bids and messages; plus the other existing alerts. Uses standard Web Push (free). A dismissible "Turn on notifications" prompt appears on the customer dashboard and provider area, with a permanent switch in provider Settings and at the bottom of the customer dashboard. iPhone requires Add to Home Screen first (instructions shown). The site now has an app manifest and icons so it can be installed.

## 2026-11-13 — Movers added as a service
New service "Movers" with quick questions: about how many items (1–5 / 6–15 / 16–30 / whole home 30+), stairs at pickup and at delivery (ground floor or elevator / 1 / 2 / 3+ flights), and pickup and delivery ZIP codes (5 digits, checked on the page and the server). Owner confirmed the site is not going live yet (private test continues).

## 2026-11-13 — Customer accounts and privacy
- Customers create an account **before** posting: first name only, email and password (email confirmed by link; the link returns them to the job form). Log in with password, or a one-time code as a fallback. Guest posting is gone; earlier guests can "Save your account" on their Profile page.
- "Keep me signed in" (ticked by default) keeps people signed in across visits and app launches; unticked, the login ends when the browser closes.
- Customer log-in and sign-up show four benefits: quick, no stuffed inbox, easy to choose, your info stays private.
- Optional profile photo. Providers see only the customer's first name and photo (job board, job page, booking), never their email or phone.
- Posting asks for the ZIP code only (no street address or phone). DoneZo never hands the address, email or phone to providers; the customer sends the address (and anything else they choose) in the chat after the provider confirms. This replaces the earlier "address shared on confirm" behaviour.

## 2026-11-13 — Misc / other service, on for every provider by default
New service "Misc / other" for odd jobs that don't fit a listed service. It is on by default for every provider (existing and new), so they get misc jobs within their radius; on the Marketplace profile, "Services you get jobs for" lets them untick misc or any other service to stop receiving those jobs. The job board links to that setting. Service categories have a `default_on` flag for this.

## 2026-11-13 — Renamed to HomeHire (homehire.us)
An active handyman app already uses "Donezo", so the brand is now **HomeHire** (domain homehire.us, bought by the owner on Cloudflare). Every customer-facing mention is renamed (site, emails, terms, plan names "HomeHire Basic/Pro", database messages). Logo keeps the navy-and-yellow style: a house with a check mark. Internal identifiers (Stripe lookup keys donezo_*, metadata keys, the local project id) are unchanged so existing records keep working. donezo.org will redirect to homehire.us.

## 2026-11-13 — Switched production to homehire.us
Live private test now runs at https://homehire.us (Vercel env NEXT_PUBLIC_SITE_URL, Supabase site URL + allowed redirects, emails from no-reply@homehire.us via Resend with a new homehire.us-scoped key the owner saved in Supabase, Vault push URL, Stripe test-mode webhooks and product names). donezo.org and www redirect (308) to homehire.us; keep donezo.org registered for a year. Still a private test: testing banner, no search indexing, Stripe test mode. Going fully live waits for the owner's LLC, D-U-N-S number and live Stripe account.

## 2026-11-14 — Provider referral program
Each provider business has a referral link (`/signup/provider?ref=CODE`, shown on **Refer & earn**). Every 2 referred providers whose **first subscription payment** Stripe confirms (`invoice.paid` on the platform account) = **1 free month of the referrer's current plan**, added as a credit to their Stripe customer balance (used automatically on the next bill). No limit. A referral whose first payment is refunded before it's used doesn't count. Credits have no cash value; Terms have a short "Provider referral program" section. **Publishing needs `invoice.paid` added to the Stripe platform webhook.**

## 2026-11-14 — Admin business dashboard and Marketplace live
- **Dashboard** (/admin): customers with logins, subscribed providers (Pro/Basic), monthly subscription total, provider sign-ups, jobs posted today/week/total, open jobs, in progress, jobs done, card payments and HomeHire's 3% card fees (30 days), bids, open support reports; daily charts (jobs posted, jobs completed, new customers, new providers) for 30 days; jobs by service; latest activity. Refreshes every 15 seconds.
- **Marketplace live** (/admin/marketplace): every job nationwide with every bid (provider, price, status), booking state and customer first name; filters by status, service and ZIP; refreshes every 10 seconds. Admin-only, enforced in the database.
- Businesses list shows each provider's subscription status.

## 2026-11-14 — "Insured" badge (self-reported)
Providers can tick "My business is insured" at sign-up or later on their Marketplace profile. Their bids and public profile then show an "Insured" badge with the note "This provider says they carry liability insurance. HomeHire hasn't checked their policy." Owner agreed to this wording instead of "HomeHire Insured" (which would imply HomeHire insures or verified them). The separate "Verified" badge remains for documents an admin has checked. Terms: the tick is the provider's statement; false claims can lead to removal.
- 2026-11-14: owner removed the "refer 6, get 3 months" example from all wording; the rule (every 2 paying referrals = 1 free month, no limit) is unchanged.

## 2026-11-14 — Cancellation meter, progress meters, celebrations, Book again, annual plans
- **Cancellation meter** (customers and providers): a cancellation after the provider has confirmed is a strike; 1 = yellow, 2 = orange, 3 = red. The 3rd within 6 months removes marketplace access (customers can't post or pick bids; providers are removed from the marketplace, open bids withdrawn) until an admin restores it, which clears the meter. Meter on the customer dashboard (when not clean) and Profile, and on the provider's progress card. Cancel buttons warn that it counts.
- **Report a problem** gains "Provider cancelled" (customer side) and "Customer cancelled" (provider side; new report form on the provider booking page). Such reports count as a strike only when an admin clicks "Count as cancellation" in the Support inbox (prevents abuse).
- **Provider progress card** (marketplace home and Pro overview): rank by completed jobs (Bronze 5, Silver 25, Gold 50, Emerald 100) with a meter and "N more jobs to reach …", earned badges; profile strength checklist with "Strong profiles win more jobs and happier customers."
- **Messages:** "Congrats on winning your bid! Confirm within 5 minutes", "Great job completing this job!" (provider), "Thank you for being a great customer!" (customer) with a Book again nudge.
- **Book again:** re-posts a finished job with the same answers (new photos still required); the pro who did it gets a "wants to book you again" alert if the job is in their area.
- **Annual plans:** pay for 12 months, get 2 free: Basic $99.90/year, Pro $199.90/year (Stripe lookup keys donezo_*_yearly). Switching plans keeps the current interval.
- **Pending (after LLC + app):** after sign-up, show customers and providers a link to download the app from the App Store (sign-up and payment on the website first, so Apple takes no cut of subscriptions).

## 2026-11-15 — First month free on HomeHire Basic
New businesses choosing **Basic** get a 30-day free month (Stripe trial; card collected at checkout; once per business). **Pro is charged from the start.** The offer is stated clearly at sign-up, on the plan cards and subscribe buttons ("Start free month, then $9.99/month"), in the Terms and on the pitch sheet. **HomeHire sends no reminder before the first charge** (owner decision); keep Stripe's optional "trial ending" reminder emails switched off in the Stripe dashboard. Referrals count only on the first real (non-zero) payment, i.e. after the free month. The admin dashboard's monthly income counts paying providers only and shows how many are in their free month.

## 2026-11-15 — Free-month card check
When a Basic free month starts, HomeHire places a temporary hold for the first payment ($9.99, or the yearly price) on the saved card and releases it immediately (manual-capture PaymentIntent, then cancel). Approved: the free month continues. Declined (no funds, fake, blocked): the subscription is cancelled at once, access isn't granted, and the provider sees "Your card couldn't be verified. Please try another card." and can retry the free month with another card. Stripe already validates card details at checkout; the hold adds a funds check. It proves funds on day 1, not on day 30 (failed renewals go to past due as before). Stated on the subscribe page and in the Terms.

## 2026-11-15 — App groundwork (before the LLC/Apple account)
- **Delete my account** (Apple requirement): customers (Profile), provider owners (Business settings) and team members (My jobs). Removes name, email, photo, devices and the login (email freed for re-sign-up); cancels open posts or the Stripe subscription; keeps job/invoice/payment records the other side needs, without the person's details. Blocked while a job is in progress, or (owners) while team members remain.
- **Phone app project** in `mobile/` (Capacitor 8, id `us.homehire.app`): opens homehire.us so it always matches the site and goes live with it; icon and launch screen in brand colors; camera/photo permission texts. Inside the app, "Turn on notifications" uses the phone's own notifications and saves the device token; **sending** to phones is enabled once the Apple push key and a free Firebase project exist (after the Apple Developer account).
- **App Store kit** in `docs/app-store/`: listing text, keywords, review notes, privacy answers (draft) and five 1290×2796 screenshots of real pages.

## 2026-11-15 — FAQ, cancellation policy, Save my home, review photos, Responds fast
- **FAQ** (/faq) for homeowners and pros; the Help page now uses the same, current answers (its old "address shared on accept" answer was out of date).
- **Cancellation & no-show policy** (/cancellation-policy): no penalty before a pro confirms; after confirmation each cancellation counts (yellow/orange/red; 3 in 6 months removes marketplace access until support restores it); reports count only when support confirms them; no cancellation fees. Linked from the footer and the Terms.
- **Save my home:** the customer's ZIP and home answers (home type, size, bedrooms, bathrooms, yard size, dimensions) are saved when they post and prefill the next post; shown on Profile → My home with Clear. Private to the customer.
- **Review photos:** up to 3 photos of the finished job (resized in the browser, public like the review), shown on the pro's public profile.
- **Responds fast badge:** pros with at least 3 confirmed marketplace jobs in the last 6 months whose median time to confirm is 2 minutes or less; shown on bids and profiles.
- Insurance upload for Verified was not built (owner decision: no manual approvals).
All of these appear in the phone app too, since the app shows the website.

## 2026-11-18 — LLC formed
- The LLC is **HomeHire LLC** (Texas), so no DBA is needed. EIN received. D-U-N-S number requested and business bank account pending.
- The Terms, Privacy page and footer now name HomeHire LLC. Vercel is named as the hosting provider.
- Next, when the owner is ready: activate live Stripe once the bank account is approved, then the Apple Developer and Google Play organization accounts once the D-U-N-S number arrives.

## 2026-11-20 — Getting the app ready for Apple review (owner chose items 1, 2 and 3)
- **App feel:** the phone app gets a bottom tab bar, an offline screen, an optional Face ID / Touch ID / fingerprint lock (off by default, set per phone) and the phone's share sheet for referral links. These show only inside the app, which identifies itself with "HomeHireApp/ios" or "HomeHireApp/android" in its user agent.
- **Apple's 30% rule:** inside the iPhone app, providers aren't offered subscription purchases, plan prices or billing buttons. The server refuses them too. Providers see "Plans and billing are managed on the HomeHire website." Card payments to pros for real-world jobs are unchanged. The Android app behaves like the website.
- **App reviewer accounts:** appreview.customer@homehire.us and appreview.pro@homehire.us, created by `npm run review:accounts`. They're marked as review accounts and isolated: real customers and pros never see their jobs or business, and the admin dashboard and Marketplace live leave them out. The pro gets free access with no Stripe charge. Passwords are printed once and go in App Store Connect; they're never committed.
- **Admin dashboard is owner-only** (owner request): every admin page and admin data function requires the admin role, and automated tests try each one as a customer, a provider and a signed-out visitor. As of 2026-11-20, the owner's account is the only admin on the live site. In the app, the admin area has its own tab bar (Dashboard, Users, Live, Support), visible only after signing in as the admin.
- **Bug fixed:** phone-app push registration used `Capacitor.Plugins`, which doesn't exist when the app loads the live site. It now uses the native bridge directly (`src/lib/app/native.ts`).

## 2026-11-20 — Step hints everywhere (owner request)
- Every customer and provider step now has a short line in small red text saying what to do now and what happens next. This covers posting a job (each wizard step), waiting for bids, picking a bid, waiting for the pro to confirm, the chat, approving a change, paying the invoice, leaving a review and booking again. On the provider side it covers sign-up, choosing a plan, the marketplace profile, the job board, bidding, confirming within 5 minutes, the chat, change requests, repeat visits, and finishing the job ("Mark job completed", then the form of payment, then "Only tap Mark paid once you have the money"). It also covers waiting for a card payment, the business-tools job statuses (with simpler wording for team members), invoices (send, then record payment), estimates and connecting Stripe.
- Customers now see a "Pay" button right on their job card once the pro sends the invoice.
- The colour is a single setting (`--hint` in globals.css) so it can be changed in one place. All hints use the shared `StepHint` component.
- Corrected outdated wording on the provider's job page: customers send their address in the chat; it isn't shared automatically.

## 2026-11-21 — Third plan: HomeHire Priority ($39.99/month)
- **What it is:** everything in Pro, plus a **5-minute head start** on new marketplace jobs. When a job is posted, Priority pros who serve it (by service and travel distance) see it and can bid right away. Everyone else sees it 5 minutes later, so Priority bids are the first the customer sees. Several Priority pros serving the same job share the head start.
- **Owner choices:** the name is "HomeHire Priority". It's **monthly only** (no yearly price) and has **no free month** (the free month stays Basic only). **Customers see no label** on Priority bids. **If no Priority pro serves a job, there's no wait**: everyone sees it right away, so customers never wait longer for bids.
- **Encouragement:** Priority pros get the new-job alert "You have a 5-minute head start on your bid!" (in the app, on the phone and in notifications). The job board and the job page show a yellow banner with a live countdown.
- **How it works:** the database decides who can see each job (`business_can_see_request`), so it's enforced on the server, not just hidden in the screen. Other pros' alerts go out by a once-a-minute job (`notify_after_head_start`) when the 5 minutes end. A "Book again" customer's past pro skips the head start. Customers can't change the head start.
- Stripe: lookup key `donezo_priority_monthly`, created in test mode on first use. Upgrades start right away; moving down takes effect at the next billing date. If a yearly Basic or Pro provider upgrades to Priority, they switch to monthly billing.
- Shown on sign-up, Subscribe, Plan & billing, For providers, FAQ, Terms and the pitch sheet. The admin dashboard counts Priority subscribers separately.

## 2026-11-22 — Free month: sign-up disclosure only, still no reminder before the first charge
- I explained that Visa and Mastercard rules for free trials also expect a reminder about 7 days before the first charge, and that skipping it raises the risk of "I don't recognize this charge" disputes, which can lead Stripe to hold funds. **The owner decided to keep sending no reminder.** Keep Stripe's trial-reminder emails switched off. Worth raising again with the lawyer reviewing the Terms.
- Sign-up disclosure strengthened instead: the Subscribe page shows the exact date the free month ends and the first charge ("Start today and your free month runs until Dec 22. Your card is then charged $9.99 … Cancel before Dec 22 and you pay nothing."). This is in addition to the button wording, plan cards and Terms.

## 2026-11-22 — Referral wording made explicit (no rule change)
- The owner confirmed: a referred provider counts **only once they're actually charged** for their subscription (a free month doesn't count until it ends and they pay), on **any plan**. Every 2 that count = **1 free month of the referrer's own plan, whichever plan they're on** (Basic, Pro or Priority). This is how it already works (Stripe `invoice.paid` with an amount above $0). The wording on Refer & earn, For providers, the FAQ, the Terms and the pitch sheet now says it plainly.

## 2026-11-22 — Admin revenue box
- The admin dashboard has a **Subscription revenue** box: totals for subscriptions (net of refunds), HomeHire's card fees and total income; a chart filtered by **Today** (by hour), **7 days**, **30 days** (by day) and **Year** (last 12 months, by month), in Central time; and the latest subscription payments. It refreshes with the dashboard every 15 seconds.
- Each subscription payment Stripe confirms (platform `invoice.paid` above $0) is saved once in `subscription_payments` (duplicate webhooks are ignored); refunds are subtracted. Free-month ($0) invoices aren't income. Only admins can read it (`admin_revenue`). Review accounts are left out.
- Recording starts when this is published; earlier test-mode payments aren't backfilled.

## 2026-11-28 — Provider website link
- Pros can add an optional website on their Marketplace profile ("List a website link for customers to see"). It shows on their public profile as a link (opens in a new tab, marked `nofollow`). Only plain http(s) links are accepted ("mybiz.com" is saved as https://mybiz.com), and only the business itself can set it.
- Note: a website lets a customer reach a pro outside HomeHire before booking. Accepted by the owner's request; watch whether it affects bookings through HomeHire.

## 2026-11-28 — Sign-up sources, app download links, updated flyers
- **Where sign-ups come from:** on a first visit the site saves a first-party cookie (90 days) with the ad tags (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`), the referring website, the landing page and any referral code. At sign-up it's copied into the account (`signup_sources`). The admin dashboard shows sign-ups by channel ("Facebook ads", "Google search", "Pro referral link", "Flyer", "Direct…") and by campaign, with how many homeowners posted a job and how many pros subscribed and paid. Admin-only. Not shared with ad networks. The Privacy page says so (it also now correctly says everyone signs in with a password).
- **Tag every link:** ads and printed QR codes should use `?utm_source=…&utm_medium=…&utm_campaign=…`. The four printed pieces already do (`utm_source=flyer&utm_medium=print`, campaigns `pro_pitch_sheet`, `homeowner_flyer`, `pro_comparison`, `homeowner_comparison`).
- **App download links:** a "Get the HomeHire app" block (HomeHire icon plus App Store and Google Play buttons) in the site footer, on the customer dashboard, provider Overview and the job board. **Hidden until the apps are approved:** set `NEXT_PUBLIC_APP_STORE_URL` and `NEXT_PUBLIC_PLAY_STORE_URL` in Vercel and redeploy. It never shows inside the app itself. Uses plain text buttons; Apple's and Google's official badges can be swapped in at launch.
- **Flyers updated:** the pitch sheet adds website link, badges, ranks, the business app and a fuller referral explanation ("10 paying referrals = 5 free months"). The homeowner flyer adds "Little things that make it easy" (5-minute confirmation, Book again, saved home details, reviews with photos) and a free-account line. Both mention that the phone apps are coming soon.

## 2026-12-05 — Artificial turf is back; big trades on hold
- **Artificial turf** is a service again (the old "Turf installation" category reactivated and renamed, so earlier history is kept). Homeowners get three tap-to-answer questions (area size; what's there now; what it's for, which can be several) plus optional measurements, alongside photos. Gray examples under the tile: "Backyards, pet areas, putting greens and replacing old grass". Pros switch it on in their Marketplace profile. Recruit 3–5 Austin installers before launch so turf jobs get bids.
- **Licensed trades (plumbing, electrical, HVAC, roofing) and other new categories: on hold** by owner decision. Homeowners can use Misc / other for now. When revisited, the plan is: a license number shown with a link to the Texas lookup, a "Visit for an estimate" bid, a possible fee cap on large card payments, and showing a trade only where 3+ pros serve the area.

## 2026-12-05 — Pro profile on every bid ("Quick look")
- Each bid shows the pro's logo, name, badges (Verified, Insured, Responds fast), rating, jobs completed, years in business, 3 work photos and payment methods. A **"Quick look"** panel opens right on the bid with their About text, website, up to 9 work photos and their 3 latest reviews (with review photos), plus a link to the full profile (opens in a new tab so the bids stay put). It's a tap/click panel rather than hover, so it works the same on phones.

## 2026-12-29 — In-person quotes (Artificial turf only)
- When posting an Artificial turf job, homeowners choose **"Get bids from my photos"** (the default) or **"Request an in-person quote"**. The choice can't be changed after posting. In-person quote jobs stay open **14 days** instead of 7, because visits take time.
- On the job board and the job page, these jobs carry a yellow banner: **"In-person quote requested"**. Pros **can't send a price from photos**. They tap **Offer a quote visit** and say when they can come look.
- The homeowner sees each offer with the same profile details as a bid (Quick look) and can **invite as many pros as they like** (owner decision). A **private chat** opens with each invited pro only; pros who aren't invited can't message the homeowner. The homeowner shares their address in the chat when they choose. Chats are text only.
- After the visit, an invited pro sends a normal sealed bid ("Send your price after the visit"). The homeowner picks one the usual way (5-minute confirmation). Once the pro confirms, the job is booked, **closes for everyone** and leaves the board, and the quote chats close.
- This is the one exception to "no customer–provider messaging before a bid is accepted", approved by the owner. The homeowner always decides who can message them.
- Priority pros get their 5-minute head start on the visit offer too ("You have a 5-minute head start on your quote visit offer!").

## 2026-12-29 — "Another provider was selected" (all jobs)
- When the homeowner's chosen pro confirms a job, every other pro who bid, or offered a quote visit, is told: **"Thanks for your bid. Unfortunately, another provider was selected for this job."** (A pro who only offered a visit gets "Thanks for your interest".) It replaces the earlier "A job you bid on was booked" wording. Nobody is told before the chosen pro confirms, because if they don't confirm in time the homeowner can still pick another bid.

## 2026-12-29 — Painting added
- New service **Painting** (gray examples: "Rooms, ceilings, trim, cabinets, exterior, fences and decks"). Optional tap-to-answer questions: Inside or outside? · What needs painting? (walls, ceilings, trim/baseboards, doors, cabinets, siding, fence or deck: pick several) · Which rooms? (whole home, living room, kitchen, dining room, bedrooms, bathrooms, hallways, office: pick several) · How many bedrooms to paint? · How many bathrooms to paint? · Home size (shared with House cleaning, so a saved home fills it in) · Stories (outside) · Paint (painter supplies / I have it / not sure). **Regular bids only:** the owner decided in-person quotes stay turf-only. No Texas state license is needed for painters.
- **Roofing** is suggested next (in-person quotes only, insurance required). **Plumbing** waits until there's a license check (Texas requires a TSBPE license). Both are still on hold until the owner says go.

## 2026-12-29 — Card fee lowered to 3%
- **HomeHire's fee is now 3% of card payments made through HomeHire** (was 10%), for marketplace and CRM jobs alike. Still **no fee on cash, Venmo, Cash App or check**. Stripe's processing fee is still paid by the pro. A refund still returns HomeHire's fee.
- Applies to card payments started from now on; payments already made keep the fee they were charged. The rate is the admin setting `card_fee_bps` (now 300), which the Admin → Payments page can change. The Terms, provider payment terms, FAQ, plans page, admin dashboard and marketing sheets now say 3%. The growth plan's card-fee income now uses 3%.

## 2026-12-29 — Live payments switched on (early access)
- The owner approved **live Stripe payments** so real pros can sign up normally: subscribe to a plan and connect their own bank through Stripe. HomeHire LLC's Stripe account is activated (card payments and payouts enabled), Connect is set up as **direct charges** to each pro's own account, **Stripe-hosted onboarding**, **full Stripe dashboard** for pros, and **Stripe covers losses** if a pro can't repay a chargeback.
- Vercel and Supabase are on their Pro plans. Preview builds stay on Stripe test mode.
- The **testing banner and no-search-indexing stay on** until the owner picks launch day. The banner now reads "HomeHire is in early access ahead of our public launch" (it no longer says payments are test-only, since they aren't).
- Still to do: a real $1 payment + refund, a real pro sign-up check, and the lawyer review of the Terms, Privacy and provider payment terms.

## 2026-12-29 — Public launch
- The owner said "Launch it". Production now has `NEXT_PUBLIC_PRIVATE_TEST=false`: no banner, and search engines may index the public pages (signed-in areas, invoices and the API stay disallowed in robots.txt). Preview builds keep the private-test setting.
- Test data removed from the live database: the November test review on Loosh Services (an FTC fake-review risk), its test-mode subscription record and the matching $9.99 test payment in the revenue box. Loosh Services keeps its profile and can take the Basic free month for real.

## 2026-12-29 — Bids: price and day/time only

Owner request: "when the providers bid on the job, there are no additional text box or anything else other than the price of bid and when they can do the job", so pros can't type contact details or try to arrange in-person meets.

- A bid is now only the price, a day (today to 60 days out) and a time of day (Morning 8am–12pm, Afternoon 12–5pm, Evening 5–8pm, Any time that day). HomeHire builds the "when" text itself.
- The "What's included", "Not included" and "Message to the customer" boxes are gone. The database refuses any typed text in a bid, even from a pro who goes around the app (migration 20261230000000). Old bids keep the text they already had.
- Turf quote-visit offers are now tick boxes only (Weekday mornings, Weekday afternoons, Weekday evenings, Saturdays, Sundays), with no note. The private chat after the homeowner invites a pro out stays as approved.
- Still open: a pro's public profile (About text, website) can contain contact details. Not changed here.

## 2026-12-29 — Homepage shows the homeowner list only

Owner request: the homepage shows only the "For homeowners" bullet list; the "For service pros" list moved to the For providers page.

## 2026-12-29 — For providers page: "Built for real businesses"

Owner request: make it clear HomeHire is a professional marketplace for businesses, brand-new to established. Added as its own section on /for-providers (four points: business name and logo on every bid, trust badges, professional paperwork with Pro, room to grow with Pro), and on the pros comparison one-pager. Kept factual and respectful toward competitors' workers.

## 2026-12-30 — Admin dashboard: who is using HomeHire

Owner request: show providers and homeowners logged in today and over all time, next to the totals, plus a live per-day feed.

- "Logged in" means used the site while signed in that day (Austin time). Recorded at most once per person, per browser, per day (`user_daily_activity`, read only by admins through `admin_activity()`).
- Visitors who are not signed in are not counted (they cannot be told apart).
- Past days were back-filled from each account's most recent sign-in only; full counting starts 2026-12-29.
- Admins and App Store review accounts are left out; homeowners are counted only with a real login (email), matching the dashboard's customer count. "Providers" counts provider accounts (owners and team members).

## 2026-12-30 — Homeowner bid board: clean line-up with bid speed

Owner request: a clean, easy-to-read line-up of bids; the pro's picture in a bubble that pops up their profile on hover; how many minutes each bid has been in, so homeowners can weigh who bid fastest.

- Bids are listed earliest first; the earliest gets a "First bid" tag (only when there are 2+ bids).
- Each row: picture, business name, rating, when they can do it, "Sent X min ago · Y min after you posted", price and Choose button. Ticks every 30 seconds.
- Hover the picture on a computer, or tap it on a phone, for the pop-up profile (rating, jobs done, years, badges, about, work photos, 2 latest reviews, payment methods, link to full profile).
- Bids stay sealed: each homeowner only sees bids on their own job (unchanged).

## 2026-12-30 — Admin alert for each new subscriber

Owner request: a notification in the admin dashboard, also pushed to the owner's phone, every time a pro subscribes (free month or paid, including coming back after cancelling). Duplicate Stripe webhooks and a free month turning paid do not alert again. Admin area now has Notifications and a "Turn on notifications" switch.

## 2026-12-30 — Artificial turf removed

Owner request: the Artificial turf category was deleted from the live site (no jobs had used it; one pro had it ticked). The in-person quote feature stays in the code but no current category uses it.

## 2026-12-30 — Landscaping (was Lawn mowing)

Owner request: the category is now "Landscaping". Homeowners pick from the common jobs (mowing, edging, hedges, leaf cleanup, flower beds, mulch or rock, tree trimming, sod, sprinklers, planting, design), then describe the specific job in a box right under the list. Same category behind the scenes, so pros who offered lawn mowing now offer landscaping.

## 2026-12-30 — Automatic paid receipt

Owner request: when a marketplace job's invoice becomes fully paid (Stripe-verified card payment, or the pro recording cash/Venmo/Cash App/check), the homeowner gets a "Payment received … Thank you!" message in the job chat with a tappable link to the paid invoice, and one "Paid, thank you!" notification (phone alert if on). Partial payments don't send one. Card and pro-recorded payments are worded differently.

## 2026-12-30 — Pro invoice & estimate branding

Owner request: HomeHire Pro (and Priority) pros can brand their invoices and estimates from Business settings: the business name to print, their logo (same logo as the marketplace profile) and a signature (name, optional title) shown in handwriting style at the bottom. Live preview on the settings page. HomeHire Basic is unchanged; the database refuses branding on Basic and only shows it while the business is on a plan with business tools. Another pro can't look up a business's branding settings.

## 2026-12-30 — Sealed bids re-checked

Owner question: confirmed pros never see who else bid on a job, other bids or prices; the job board shows only their own bid, and pros who aren't chosen are told only that "the customer chose another provider". Extra automated checks added.

## 2026-12-30 — Live account counters on the admin dashboard

Owner request: two big counters at the top of the admin dashboard, "Pro accounts" (navy) and "Homeowner accounts" (yellow). Filters: Today and Last 30 days (Austin time), with the all-time total underneath. They check every 5 seconds and flash "New sign-up just now!" when a number goes up. Counted: provider logins (business owners and team members) and homeowner logins created with an email; guest posters without an email and Apple review accounts are not counted. Admin-only in the database.
