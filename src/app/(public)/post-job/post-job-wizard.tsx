"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, Check, X } from "lucide-react";
import { CategoryIcon } from "@/components/brand/category-icon";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { StepHint } from "@/components/ui/step-hint";
import { Field, Input, Textarea } from "@/components/ui/input";
import { areaFromDimensions, categoryExamples, categoryQuestions, homePrefill, timingLabel, timingOptions, type Timing } from "@/config/marketplace";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { cancelRequest } from "../../customer/requests/actions";
import { checkZip, createRequest, registerRequestPhotos } from "./actions";

type Category = { id: string; slug: string; name: string; icon: string; description: string | null; allows_in_person_quote?: boolean };
type Photo = { file: File; url: string };

const STEPS = ["Service", "Photos", "Details", "Timing", "Location", "Review"] as const;
const MAX_PHOTOS = 8;
const MAX_BYTES = 10 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic" };

export function PostJobWizard({
  categories,
  again,
  home,
  initialCategory,
  signedInRole,
  today,
}: {
  categories: Category[];
  /** Book again: answers from a finished job, and the pro who did it gets invited. */
  again?: { id: string; description: string; details: Record<string, string>; zip: string };
  /** Save my home: the customer's saved ZIP and home answers. */
  home?: { zip: string | null; details: Record<string, string> };
  initialCategory?: string;
  signedInRole: "customer" | "provider" | "admin";
  today: string;
}) {
  const router = useRouter();
  const preset = categories.find((c) => c.slug === initialCategory);
  const [step, setStep] = useState(preset ? 1 : 0);
  const [category, setCategory] = useState<Category | undefined>(preset);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [description, setDescription] = useState(again?.description ?? "");
  const questions = categoryQuestions[category?.slug ?? ""] ?? [];
  // Landscaping (owner request 2026-12-30): pick common jobs first, then describe the specific job.
  const landscaping = category?.slug === "lawn-mowing";
  const [details, setDetails] = useState<Record<string, string>>(again?.details ?? homePrefill(preset?.slug, home?.details));
  const [timing, setTiming] = useState<Timing | "">("");
  const [preferredDate, setPreferredDate] = useState("");
  const [zip, setZip] = useState(again?.zip ?? home?.zip ?? "");
  const [inPerson, setInPerson] = useState(false);
  const inPersonQuote = inPerson && Boolean(category?.allows_in_person_quote);
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<string>();
  const [pending, start] = useTransition();
  const requestId = useMemo(() => crypto.randomUUID(), []);

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), [photos]);

  const go = (n: number) => {
    setError(undefined);
    setStep(n);
    window.scrollTo({ top: 0 });
  };

  function addPhotos(files: FileList | null) {
    if (!files) return;
    const next = [...photos];
    for (const file of Array.from(files)) {
      if (next.length >= MAX_PHOTOS) { setError(`You can add up to ${MAX_PHOTOS} photos.`); break; }
      if (!EXT[file.type]) { setError(`${file.name}: use a JPG, PNG, WebP or HEIC photo.`); continue; }
      if (file.size > MAX_BYTES) { setError(`${file.name} is larger than 10 MB.`); continue; }
      next.push({ file, url: URL.createObjectURL(file) });
    }
    setPhotos(next);
  }

  function nextFromLocation() {
    start(async () => {
      const result = await checkZip(zip.trim());
      if (!result.ok) { setError(result.message); return; }
      go(5);
    });
  }

  async function post() {
    setError(undefined);
    setStatus("Posting your job…");
    const result = await createRequest({
      id: requestId,
      categoryId: category!.id,
      description,
      details,
      timing: timing as Timing,
      preferredDate: timing === "specific_date" ? preferredDate : null,
      zip: zip.trim(),
      photoCount: photos.length,
      againFrom: again?.id ?? null,
      inPersonQuote,
    });
    if (!result.ok) { setStatus(undefined); setError(result.message); return; }

    if (photos.length) {
      setStatus("Uploading photos…");
      const supabase = createBrowserSupabase();
      const uploaded: string[] = [];
      for (const p of photos) {
        const path = `${result.userId}/${result.id}/${crypto.randomUUID()}.${EXT[p.file.type]}`;
        const { error: upErr } = await supabase.storage.from("request-photos").upload(path, p.file, { contentType: p.file.type });
        if (!upErr) uploaded.push(path);
      }
      if (!uploaded.length) {
        // A job without photos never goes out (owner decision 2026-11-12).
        await cancelRequest(result.id);
        setStatus(undefined);
        setError("Your photos didn't upload, so the job wasn't posted. Check your connection and try again.");
        return;
      }
      await registerRequestPhotos(result.id, uploaded);
    }
    // Straight to the dashboard, where bids appear live under the job (owner decision 2026-11-12).
    router.push(`/customer?posted=${result.id}`);
  }

  function submit() {
    start(async () => {
      // Customers have an account before they start (owner decision 2026-11-13); the page checks it too.
      if (signedInRole !== "customer") { setError("You're signed in with a provider or admin account. Sign out, then post the job as a customer."); return; }
      await post();
    });
  }

  const canContinue = [
    Boolean(category),
    photos.length > 0, // photos are required (owner decision 2026-11-12)
    // A typed ZIP (movers' pickup/delivery) must be complete if given.
    description.trim().length > 0 && (categoryQuestions[category?.slug ?? ""] ?? []).every((q) => !q.text?.zip || !details[q.key] || /^\d{5}$/.test(details[q.key])),
    Boolean(timing) && (timing !== "specific_date" || Boolean(preferredDate)),
    zip.trim().length === 5,
    true,
  ][step];

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:py-10">
      {/* Progress */}
      <div className="mb-6">
        <div className="mb-2 flex items-center justify-between text-sm">
          {step > 0 ? (
            <button type="button" onClick={() => go(step - 1)} className="flex cursor-pointer items-center gap-1 text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-4" aria-hidden /> Back
            </button>
          ) : <span />}
          <span className="text-muted-foreground">Step {step + 1} of {STEPS.length}</span>
        </div>
        <div className="flex gap-1" aria-hidden>
          {STEPS.map((s, i) => (
            <span key={s} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
      </div>

      {step === 0 ? (
        <section aria-labelledby="step-title" className="space-y-4">
          <h1 id="step-title" className="text-2xl font-bold tracking-tight sm:text-3xl">What do you need done?</h1>
          <StepHint>Tap the service you need. Next you&apos;ll add photos and a few quick details; it takes about a minute.</StepHint>
          {/* items-start: each tile keeps its own height, so a tile next to Misc (with its examples) isn't stretched. */}
          <ul className="grid grid-cols-2 items-start gap-3 sm:grid-cols-3">
            {categories.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => { setCategory(c); setDetails(homePrefill(c.slug, home?.details)); go(1); }}
                  className={cn(
                    "flex w-full cursor-pointer flex-col items-start gap-3 rounded-lg border bg-card p-4 text-left shadow-sm transition-colors hover:border-primary hover:bg-primary-soft",
                    category?.id === c.id ? "border-primary ring-1 ring-primary" : "border-border",
                  )}
                >
                  <span className="flex size-11 items-center justify-center rounded-lg bg-primary text-cta">
                    <CategoryIcon name={c.icon} className="size-6" />
                  </span>
                  <span className="font-semibold">{c.name}</span>
                  {categoryExamples[c.slug] ? <span className="text-xs leading-snug text-muted-foreground/80">{categoryExamples[c.slug]}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {step === 1 ? (
        <section className="space-y-4">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Add photos</h1>
          <StepHint>Tap the box to take or choose photos, then tap Continue. Clear photos get you exact prices.</StepHint>
          <p className="text-muted-foreground">Add at least one photo of the job (2 or 3 is best) so providers can give you an accurate price. Up to {MAX_PHOTOS}.</p>
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-input bg-card px-4 py-10 text-center hover:border-primary hover:bg-primary-soft">
            <Camera className="size-8 text-primary" aria-hidden />
            <span className="font-semibold">Take or choose photos</span>
            <span className="text-sm text-muted-foreground">JPG, PNG or HEIC, up to 10 MB each</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple className="sr-only" data-testid="request-photos" onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
          </label>
          {photos.length ? (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {photos.map((p, i) => (
                <li key={p.url} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
                  <img src={p.url} alt={`Photo ${i + 1}`} className="aspect-square w-full rounded-lg object-cover" />
                  <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
                    className="absolute top-1 right-1 flex size-7 cursor-pointer items-center justify-center rounded-full bg-card/90 shadow">
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {step === 2 ? (
        <section className="space-y-4">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Describe the job</h1>
          <StepHint>Write a sentence or two and answer the questions, then tap Continue.</StepHint>
          {(landscaping ? questions.slice(0, 1) : []).map((q) => q.text ? (
            <Field key={q.key} label={`${q.label} (optional)`} htmlFor={`q-${q.key}`}
              hint={areaFromDimensions(details[q.key] ?? "") ? `≈ ${areaFromDimensions(details[q.key] ?? "")!.toLocaleString("en-US")} sq ft` : undefined}>
              <Input id={`q-${q.key}`} value={details[q.key] ?? ""} maxLength={q.text.zip ? undefined : q.text.maxLength} placeholder={q.text.placeholder} inputMode={q.text.zip ? "numeric" : "text"} autoComplete={q.text.zip ? "off" : undefined}
                onChange={(e) => { const v = q.text?.zip ? e.target.value.replace(/\D/g, "").slice(0, 5) : e.target.value; setDetails((d) => { const n = { ...d }; if (v.trim()) n[q.key] = v; else delete n[q.key]; return n; }); }} />
            </Field>
          ) : (
            <fieldset key={q.key} className="space-y-2">
              <legend className="text-sm font-medium">{q.label} <span className="font-normal text-muted-foreground">(optional)</span></legend>
              <div className={q.optionNotes ? "grid gap-2" : "flex flex-wrap gap-2"}>
                {q.options.map((o) => {
                  const picked = (details[q.key] ?? "").split(", ").filter(Boolean);
                  const on = picked.includes(o);
                  return (
                    <button key={o} type="button" aria-pressed={on}
                      aria-label={q.optionNotes?.[o] ? o : undefined}
                      aria-describedby={q.optionNotes?.[o] ? `note-${q.key}-${q.options.indexOf(o)}` : undefined}
                      onClick={() => setDetails((d) => {
                        const n = { ...d };
                        // Multi-choice questions keep every picked answer, in the order shown.
                        const next = q.multiple ? q.options.filter((x) => (x === o ? !on : picked.includes(x))) : on ? [] : [o];
                        if (next.length) n[q.key] = next.join(", "); else delete n[q.key];
                        return n;
                      })}
                      className={cn(
                        "min-h-11 cursor-pointer border text-sm font-medium",
                        q.optionNotes ? "rounded-lg px-4 py-2.5 text-left" : "rounded-full px-4",
                        on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-muted",
                      )}>
                      {o}
                      {q.optionNotes?.[o] ? (
                        <span id={`note-${q.key}-${q.options.indexOf(o)}`} className={cn("mt-0.5 block text-xs leading-snug font-normal", on ? "text-white/75" : "text-muted-foreground/80")}>{q.optionNotes[o]}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <Field label={landscaping ? "Describe the specific job" : "What needs to be done?"} htmlFor="description" hint={landscaping ? "Pick from the list above, then add anything specific: which areas, what to trim, any problem spots." : "A sentence or two is plenty."}>
            <Textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} autoFocus={!landscaping}
              placeholder={category?.slug === "painting" ? "E.g. living room and hallway walls, light gray, a few nail holes to patch" : category?.slug === "turf-installation" ? "E.g. backyard, about 20 x 30 ft, pet-friendly, gate on the left side" : category?.slug === "misc" ? "E.g. assemble a bookshelf, hang curtains, or clean out the gutters" : category?.slug === "moving" ? "E.g. 2-bedroom apartment: couch, bed, dresser and about 20 boxes" : category?.slug === "junk-removal" ? "E.g. old couch and a mattress in the garage" : "E.g. mow front and back, trim the hedges along the driveway, fresh mulch in the front beds"} />
          </Field>
          {(landscaping ? questions.slice(1) : questions).map((q) => q.text ? (
            <Field key={q.key} label={`${q.label} (optional)`} htmlFor={`q-${q.key}`}
              hint={areaFromDimensions(details[q.key] ?? "") ? `≈ ${areaFromDimensions(details[q.key] ?? "")!.toLocaleString("en-US")} sq ft` : undefined}>
              <Input id={`q-${q.key}`} value={details[q.key] ?? ""} maxLength={q.text.zip ? undefined : q.text.maxLength} placeholder={q.text.placeholder} inputMode={q.text.zip ? "numeric" : "text"} autoComplete={q.text.zip ? "off" : undefined}
                onChange={(e) => { const v = q.text?.zip ? e.target.value.replace(/\D/g, "").slice(0, 5) : e.target.value; setDetails((d) => { const n = { ...d }; if (v.trim()) n[q.key] = v; else delete n[q.key]; return n; }); }} />
            </Field>
          ) : (
            <fieldset key={q.key} className="space-y-2">
              <legend className="text-sm font-medium">{q.label} <span className="font-normal text-muted-foreground">(optional)</span></legend>
              <div className={q.optionNotes ? "grid gap-2" : "flex flex-wrap gap-2"}>
                {q.options.map((o) => {
                  const picked = (details[q.key] ?? "").split(", ").filter(Boolean);
                  const on = picked.includes(o);
                  return (
                    <button key={o} type="button" aria-pressed={on}
                      aria-label={q.optionNotes?.[o] ? o : undefined}
                      aria-describedby={q.optionNotes?.[o] ? `note-${q.key}-${q.options.indexOf(o)}` : undefined}
                      onClick={() => setDetails((d) => {
                        const n = { ...d };
                        // Multi-choice questions keep every picked answer, in the order shown.
                        const next = q.multiple ? q.options.filter((x) => (x === o ? !on : picked.includes(x))) : on ? [] : [o];
                        if (next.length) n[q.key] = next.join(", "); else delete n[q.key];
                        return n;
                      })}
                      className={cn(
                        "min-h-11 cursor-pointer border text-sm font-medium",
                        q.optionNotes ? "rounded-lg px-4 py-2.5 text-left" : "rounded-full px-4",
                        on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-muted",
                      )}>
                      {o}
                      {q.optionNotes?.[o] ? (
                        <span id={`note-${q.key}-${q.options.indexOf(o)}`} className={cn("mt-0.5 block text-xs leading-snug font-normal", on ? "text-white/75" : "text-muted-foreground/80")}>{q.optionNotes[o]}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          {category?.allows_in_person_quote ? (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">How do you want prices?</legend>
              <div className="grid gap-2">
                {([
                  [false, "Get bids from my photos", "Pros send prices from your photos and answers. Fastest for smaller jobs."],
                  [true, "Request an in-person quote", "Pros offer to come look first. You invite the ones you want and chat to set a time; they send their price after the visit. Best for big jobs."],
                ] as const).map(([value, label, note]) => (
                  <button key={label} type="button" role="radio" aria-checked={inPerson === value} aria-label={label}
                    aria-describedby={`price-way-${value}`} onClick={() => setInPerson(value)}
                    className={cn("min-h-11 cursor-pointer rounded-lg border px-4 py-2.5 text-left text-sm font-medium",
                      inPerson === value ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-muted")}>
                    {label}
                    <span id={`price-way-${value}`} className={cn("mt-0.5 block text-xs leading-snug font-normal", inPerson === value ? "text-white/75" : "text-muted-foreground/80")}>{note}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}
        </section>
      ) : null}

      {step === 3 ? (
        <section className="space-y-4">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">When do you need it?</h1>
          <StepHint>Pick when you&apos;d like it done, then tap Continue.</StepHint>
          <div className="grid gap-2" role="radiogroup" aria-label="Timing">
            {timingOptions.map((t) => (
              <button key={t.value} type="button" role="radio" aria-checked={timing === t.value} onClick={() => setTiming(t.value)}
                className={cn("flex min-h-12 cursor-pointer items-center justify-between rounded-lg border bg-card px-4 text-left font-medium",
                  timing === t.value ? "border-primary bg-primary-soft ring-1 ring-primary" : "border-border hover:bg-muted")}>
                {t.label}
                {timing === t.value ? <Check className="size-5 text-primary" aria-hidden /> : null}
              </button>
            ))}
          </div>
          {timing === "specific_date" ? (
            <Field label="Preferred date" htmlFor="preferredDate">
              <Input id="preferredDate" type="date" min={today} value={preferredDate} onChange={(e) => setPreferredDate(e.target.value)} />
            </Field>
          ) : null}
        </section>
      ) : null}

      {step === 4 ? (
        <section className="space-y-4">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Where is the job?</h1>
          <StepHint>Enter the ZIP code of the job, then tap Continue. Pros never see your address unless you send it.</StepHint>
          <Field label="ZIP code" htmlFor="zip">
            <Input id="zip" value={zip} onChange={(e) => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" autoComplete="postal-code" className="max-w-40" />
          </Field>
          <Alert tone="info">
            Providers only see your ZIP code, first name and profile photo. Once a pro confirms your job, you send them your
            address in the chat. Your email and phone are never shared unless you choose to share them.
          </Alert>
        </section>
      ) : null}

      {step === 5 ? (
        <section className="space-y-5">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Review and post</h1>
          <StepHint>{inPersonQuote
            ? "Check everything and tap Post job. Nearby pros are notified right away; their offers to come out show up on your dashboard, and you choose who to invite."
            : "Check everything and tap Post job. Nearby pros are notified right away, and their bids show up on your dashboard."}</StepHint>
          <dl className="divide-y divide-border rounded-lg border border-border bg-card text-sm">
            {[
              ["Service", category?.name, 0],
              ["Photos", photos.length ? `${photos.length} added` : "None", 1],
              ["Details", [description, ...Object.values(details)].filter(Boolean).join(" · "), 2],
              ...(inPersonQuote ? [["Prices", "In-person quote: pros offer to come look first", 2]] : []),
              ["When", timing === "specific_date" ? preferredDate : timingLabel(timing), 3],
              ["Where", `ZIP ${zip}`, 4],
            ].map(([label, value, s]) => (
              <div key={label as string} className="flex items-start justify-between gap-3 px-4 py-3">
                <dt className="w-20 shrink-0 text-muted-foreground">{label}</dt>
                <dd className="flex-1 break-words">{value}</dd>
                <button type="button" onClick={() => go(s as number)} className="cursor-pointer text-primary hover:underline">Edit</button>
              </div>
            ))}
          </dl>

          <p className="text-sm text-muted-foreground">No card needed. Bids appear live on your dashboard, and you only pay the provider you choose, after the job is done.</p>
        </section>
      ) : null}

      {error ? <Alert tone="error" className="mt-4">{error}</Alert> : null}
      {status && !error ? <Alert tone="info" className="mt-4">{status}</Alert> : null}

      {step > 0 ? (
        <div className="sticky bottom-0 -mx-4 mt-6 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
          {step < 4 ? (
            <Button size="lg" className="w-full" disabled={!canContinue} onClick={() => go(step + 1)}>
              {step === 1 && !photos.length ? "Add a photo to continue" : "Continue"}
            </Button>
          ) : step === 4 ? (
            <Button size="lg" className="w-full" disabled={!canContinue || pending} onClick={nextFromLocation}>
              {pending ? "Checking…" : "Continue"}
            </Button>
          ) : (
            <Button size="lg" variant="accent" className="w-full" disabled={pending || Boolean(status && !error)} onClick={submit}>
              {pending || (status && !error) ? (status ?? "Please wait…") : "Post job"}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
