"use client";

import { useRef, useState, type FormEvent } from "react";

import { WhatsAppIcon } from "@/components/icons/BrandIcons";
import { InputField, SelectField, TextareaField } from "@/components/ui/FormField";
import {
  emptyEnquiry,
  ENQUIRY_MESSAGE_MAX,
  enquiryFieldOrder,
  enquiryTypes,
  enquiryWhatsappHref,
  validateEnquiry,
  type DistributorEnquiry,
  type EnquiryErrors,
} from "@/lib/distributor-enquiry";

const fieldId = (key: keyof DistributorEnquiry) => `enquiry-${key}`;

/**
 * Wholesale / distributor enquiry. On submit it opens WhatsApp (click-to-chat)
 * with the details pre-filled; the visitor presses Send in WhatsApp. Nothing
 * is sent or stored by the website.
 */
export function DistributorEnquiryForm() {
  const [values, setValues] = useState<DistributorEnquiry>(emptyEnquiry);
  const [errors, setErrors] = useState<EnquiryErrors>({});
  const [touched, setTouched] = useState(false);
  const [openedHref, setOpenedHref] = useState<string | null>(null);
  const statusRef = useRef<HTMLDivElement>(null);

  const field = (key: keyof DistributorEnquiry) => ({
    id: fieldId(key),
    value: values[key],
    error: errors[key],
    onChange: (e: { target: { value: string } }) => {
      const next = { ...values, [key]: e.target.value };
      setValues(next);
      setOpenedHref(null);
      if (touched) setErrors(validateEnquiry(next));
    },
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    const found = validateEnquiry(values);
    setErrors(found);
    const first = enquiryFieldOrder.find((k) => found[k]);
    if (first) {
      setOpenedHref(null);
      document.getElementById(fieldId(first))?.focus();
      return;
    }
    const href = enquiryWhatsappHref(values);
    // Opened synchronously inside the submit handler so popup blockers allow it;
    // the status message below also offers a direct link in case it was blocked.
    window.open(href, "_blank", "noopener,noreferrer");
    setOpenedHref(href);
    requestAnimationFrame(() => statusRef.current?.focus());
  };

  return (
    <form noValidate onSubmit={onSubmit} aria-describedby="enquiry-form-note" className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <InputField label="Full Name" required autoComplete="name" maxLength={80} {...field("name")} />
        <InputField label="Business / Company Name" required autoComplete="organization" maxLength={120} {...field("business")} />
        <InputField
          label="WhatsApp / Contact Number"
          required
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={16}
          placeholder="10-digit mobile number"
          {...field("phone")}
        />
        <InputField label="Email Address" type="email" autoComplete="email" maxLength={120} {...field("email")} />
        <InputField label="City / State" required autoComplete="address-level2" maxLength={100} placeholder="e.g. Kadapa, Andhra Pradesh" {...field("location")} />
        <SelectField label="Type of Enquiry" required options={[...enquiryTypes]} {...field("enquiryType")} />
      </div>
      <TextareaField
        label="Message / Requirements"
        maxLength={ENQUIRY_MESSAGE_MAX}
        placeholder="Products, quantities, delivery location or anything else we should know"
        hint={`${values.message.length}/${ENQUIRY_MESSAGE_MAX} characters`}
        {...field("message")}
      />

      <p id="enquiry-form-note" className="font-sans text-xs leading-relaxed text-umber">
        Submitting opens WhatsApp with your enquiry filled in. Review it and press Send to reach our team. Your details are
        not stored on this website.
      </p>

      <button
        type="submit"
        className="inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-burgundy px-4 py-2 font-display text-[1.05rem] sm:px-7 sm:text-[1.1rem] font-semibold text-ivory shadow-soft transition-colors hover:bg-maroon-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:w-auto"
      >
        <WhatsAppIcon className="size-5" />
        Submit Enquiry via WhatsApp
        <span className="sr-only">(opens WhatsApp in a new tab)</span>
      </button>

      <div ref={statusRef} tabIndex={-1} role="status" aria-live="polite" className="focus:outline-none">
        {openedHref && (
          <div className="rounded-xl border border-gold/40 bg-gold-pale/50 p-4 font-sans text-sm text-ink">
            <p>
              <strong>Almost done.</strong> WhatsApp should now be open with your enquiry. Press <strong>Send</strong> there
              to share it with our team.
            </p>
            <p className="mt-2">
              Didn&rsquo;t open?{" "}
              <a
                href={openedHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-burgundy underline underline-offset-2 hover:text-maroon-light"
              >
                Open WhatsApp<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          </div>
        )}
      </div>
    </form>
  );
}
