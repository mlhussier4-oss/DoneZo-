import type { Metadata } from "next";
import { BadgeCheck, Building2, Check, FileText, Users, Wrench } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { PlanCard } from "@/components/plans/plan-card";
import { cardFeeNote } from "@/config/plans";

export const metadata: Metadata = { title: "For providers" };

export default function ForProvidersPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <div className="grid items-start gap-8 lg:grid-cols-2">
        <div className="space-y-3">
          <h1 className="text-4xl font-bold tracking-tight">Software that runs your business, and jobs when you want them</h1>
          <p className="text-lg text-muted-foreground">
            Use the business tools on their own, or add the marketplace to win new customers. It&apos;s one account either
            way, and you can switch the marketplace on later without moving any data.
          </p>
        </div>
        {/* Moved here from the homepage (owner request 2026-12-29). */}
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-lg bg-primary text-cta"><Wrench className="size-6" aria-hidden /></span>
            <h2 className="text-xl font-semibold">For service pros</h2>
          </div>
          <p className="mt-3 font-medium">Find new customers near you and run your whole business from one place.</p>
          <ul className="mt-4 space-y-2.5">
            {[
              "Local jobs with photos and details, sent to your job board as they're posted",
              "No paying per lead: bid only on the jobs you want, at your price",
              "Sealed bids, so you compete on your own terms",
              "Schedule, invoice and take card payments; cash, Venmo, Cash App and check carry no HomeHire fee",
            ].map((p) => (
              <li key={p} className="flex gap-2.5 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Why pros choose HomeHire">
        {[
          { title: "New customers nearby", text: "Real local jobs with photos and details land on your job board as they're posted." },
          { title: "Your price, sealed bids", text: "Bid only on the jobs you want, at your price. Bids are sealed." },
          { title: "Get paid your way", text: "Take cards through HomeHire, or cash, Venmo, Cash App and check with no HomeHire fee." },
          { title: "No paying per lead!", text: "Save money and bid on as many jobs that come in as you want.", bold: true },
        ].map((item) => (
          <li key={item.title} className="rounded-lg border border-border border-t-4 border-t-cta bg-card p-4 shadow-sm">
            <p className={"bold" in item && item.bold ? "text-lg font-extrabold" : "font-semibold"}>{item.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{item.text}</p>
          </li>
        ))}
      </ul>

      {/* Professional positioning (owner request 2026-12-29), given its own section so it reads cleanly. */}
      <section className="mt-16 rounded-2xl bg-muted/60 px-6 py-10 sm:px-10" aria-labelledby="real-businesses">
        <div className="mx-auto max-w-2xl text-center">
          <h2 id="real-businesses" className="text-3xl font-bold tracking-tight text-balance">Built for real businesses. Brand&#8209;new to established.</h2>
          <p className="mt-3 text-muted-foreground">
            HomeHire is a professional marketplace for home-service businesses, whether you just opened your LLC or have run a crew for years.
          </p>
        </div>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Building2, title: "Your business, up front", text: "Your business name and logo, years of experience and jobs completed appear on every bid." },
            { icon: BadgeCheck, title: "Trust badges", text: "Insured and HomeHire Verified badges, reviews with photos, and Bronze to Emerald ranks." },
            { icon: FileText, title: "Professional paperwork", text: "With Pro, estimates and invoices go out in your business's name, and card payments go to your bank." },
            { icon: Users, title: "Room to grow", text: "With Pro, add your team, assign jobs, plan routes and see reports as you grow." },
          ].map((item) => (
            <li key={item.title} className="rounded-xl bg-card p-5 shadow-sm">
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-cta"><item.icon className="size-5" aria-hidden /></span>
              <p className="mt-4 font-semibold">{item.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{item.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <h2 className="mt-16 text-center text-3xl font-bold tracking-tight">Pick your plan</h2>
      <div className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <PlanCard plan="basic">
          <p className="mb-3 text-sm text-muted-foreground">No fees per lead. You choose which jobs to bid on.</p>
          <Link href="/signup/provider?plan=basic" className={buttonVariants({ variant: "outline", className: "w-full" })}>Start with Basic</Link>
        </PlanCard>
        <PlanCard plan="pro" highlight badge="Run your whole business">
          <div className="grid gap-2">
            <Link href="/signup/provider?plan=marketplace" className={buttonVariants({ className: "w-full" })}>Start with Pro</Link>
            <Link href="/signup/provider?plan=crm" className={buttonVariants({ variant: "ghost", size: "sm", className: "w-full" })}>Pro without the marketplace (business tools only)</Link>
          </div>
        </PlanCard>
        <PlanCard plan="priority" badge="Get there first">
          <p className="mb-3 text-sm text-muted-foreground">When a job is posted near you, you get it 5 minutes before other pros.</p>
          <Link href="/signup/provider?plan=priority" className={buttonVariants({ variant: "outline", className: "w-full" })}>Start with Priority</Link>
        </PlanCard>
      </div>

      <div className="mt-8 rounded-lg border border-cta bg-accent-soft p-4 text-sm" data-testid="referral-promo">
        <p className="font-semibold">Refer pros, get HomeHire free</p>
        <p className="text-muted-foreground">Every 2 providers who join with your personal link and are charged for their subscription (any plan, after any free month) = 1 free month of your plan, whichever plan you&apos;re on.</p>
      </div>

      <p className="mt-6 text-sm text-muted-foreground">
        <strong className="text-foreground">HomeHire Basic: first month free</strong>, then $9.99/month. Cancel or switch plans any time. {cardFeeNote}
      </p>
    </div>
  );
}
