import Link from "next/link";
import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PushToggle } from "@/components/push/push-toggle";
import { PageHeader } from "@/components/ui/page-header";
import { requireManager } from "@/lib/auth";
import { BusinessDetailsForm, MarketplaceToggle } from "./settings-forms";
import { BrandingForm } from "./branding-form";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { DeleteAccount } from "@/components/account/delete-account";
import { AppLockSetting } from "@/components/app/app-lock";

export const metadata: Metadata = { title: "Business settings" };

export default async function ProviderSettingsPage() {
  const { business } = await requireManager();
  const canManage = business.memberRole !== "employee";
  const supabase = await createClient();
  const [{ data: sub }, { data: brand }] = await Promise.all([
    supabase.from("business_subscriptions").select("status, current_period_end, cancel_at_period_end").eq("business_id", business.id).maybeSingle(),
    supabase.from("businesses").select("doc_display_name, doc_signer_name, doc_signer_title, logo_path").eq("id", business.id).single(),
  ]);

  return (
    <>
      <PageHeader title="Business settings" />
      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Notifications</CardTitle>
            <CardDescription>Get a notification with sound on this phone or computer for new jobs near you, accepted bids and customer messages, even when HomeHire is closed.</CardDescription>
          </CardHeader>
          <CardContent><PushToggle variant="setting" text="Notifications are off for this device." /></CardContent>
        </Card>
        <AppLockSetting />
        <Card>
          <CardHeader>
            <CardTitle>Business details</CardTitle>
          </CardHeader>
          <CardContent>
            <BusinessDetailsForm business={business} />
          </CardContent>
        </Card>

        {business.hasCrm && canManage ? (
          <Card data-testid="branding">
            <CardHeader>
              <div className="flex items-center gap-3"><CardTitle>Invoice &amp; estimate branding</CardTitle><Badge tone="primary">Pro</Badge></div>
              <CardDescription>Make your invoices and estimates look like your business: your name, logo and signature.</CardDescription>
            </CardHeader>
            <CardContent>
              <BrandingForm businessId={business.id} businessName={business.name} phone={business.phone} email={business.email}
                initial={{ displayName: brand?.doc_display_name ?? null, logoPath: brand?.logo_path ?? null, signerName: brand?.doc_signer_name ?? null, signerTitle: brand?.doc_signer_title ?? null }} />
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <CardTitle>Marketplace access</CardTitle>
              {business.marketplaceEnabled ? <Badge tone="success">On</Badge> : <Badge>Off</Badge>}
            </div>
            <CardDescription>
              {business.marketplaceEnabled
                ? "You can browse local job requests and send bids. Turning this off hides the marketplace; your customers, jobs and invoices stay exactly as they are."
                : "Turn this on to get a public profile, see local job requests and send bids. It's the same account, and nothing is moved or copied."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!business.hasCrm ? (
              <p className="text-sm text-muted-foreground">HomeHire Basic is the marketplace plan, so the marketplace stays on. <Link href="/provider/plan" className="text-primary hover:underline">Switch to Pro</Link> to use business tools without it.</p>
            ) : canManage ? (
              <MarketplaceToggle enabled={business.marketplaceEnabled} />
            ) : (
              <p className="text-sm text-muted-foreground">Only the owner or a manager can change this.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <CardTitle>Subscription</CardTitle>
              <Badge tone={sub?.status === "past_due" ? "warning" : "success"}>{sub?.status === "past_due" ? "Payment overdue" : "Active"}</Badge>
            </div>
            <CardDescription>
              {business.plan.name}, ${(business.plan.priceCents / 100).toFixed(2)}/month.
              {sub?.current_period_end ? ` ${sub.cancel_at_period_end ? "Ends" : "Renews"} ${formatDate(sub.current_period_end)}.` : ""}
              {sub?.status === "past_due" ? " Stripe couldn't charge your card; update it to keep access." : ""}
            </CardDescription>
          </CardHeader>
          <CardContent><Link href="/provider/plan" className="text-sm font-medium text-primary hover:underline">Plan &amp; billing →</Link></CardContent>
        </Card>
        <div><DeleteAccount who="provider" /></div>
      </div>
    </>
  );
}
