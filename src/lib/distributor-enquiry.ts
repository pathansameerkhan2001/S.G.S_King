/**
 * Distributor / wholesale enquiry for the Wholesale & Distribution page.
 * The enquiry is sent through WhatsApp click-to-chat: there is no backend,
 * and the visitor always confirms by pressing Send in WhatsApp themselves.
 * No "use client": pure helpers, safe to import anywhere (and in tests).
 */
import { business, whatsappHref } from "@/content/contact";
import { isValidEmail, isValidIndianMobile } from "@/lib/order-validation";

export const enquiryTypes = [
  "Become a Distributor",
  "Wholesale Purchase",
  "Retail Partnership",
  "Bulk Order",
  "Other",
] as const;

export type DistributorEnquiry = {
  name: string;
  business: string;
  phone: string;
  email: string;
  location: string;
  enquiryType: string;
  message: string;
};

export type EnquiryErrors = Partial<Record<keyof DistributorEnquiry, string>>;

export const emptyEnquiry: DistributorEnquiry = {
  name: "",
  business: "",
  phone: "",
  email: "",
  location: "",
  enquiryType: "",
  message: "",
};

/** Field order, used to focus the first invalid field. */
export const enquiryFieldOrder: (keyof DistributorEnquiry)[] = [
  "name",
  "business",
  "phone",
  "email",
  "location",
  "enquiryType",
  "message",
];

export const ENQUIRY_MESSAGE_MAX = 1000;

export function validateEnquiry(e: DistributorEnquiry): EnquiryErrors {
  const errors: EnquiryErrors = {};
  if (e.name.trim().length < 2) errors.name = "Please enter your full name.";
  if (e.business.trim().length < 2) errors.business = "Please enter your business or company name.";
  if (!e.phone.trim()) errors.phone = "Please enter your WhatsApp or contact number.";
  else if (!isValidIndianMobile(e.phone)) errors.phone = "Enter a valid 10-digit Indian mobile number.";
  if (e.email.trim() && !isValidEmail(e.email)) errors.email = "Enter a valid email address, or leave it blank.";
  if (e.location.trim().length < 2) errors.location = "Please enter your city and state.";
  if (!(enquiryTypes as readonly string[]).includes(e.enquiryType)) errors.enquiryType = "Please choose the type of enquiry.";
  if (e.message.length > ENQUIRY_MESSAGE_MAX) errors.message = `Please keep your message under ${ENQUIRY_MESSAGE_MAX} characters.`;
  return errors;
}

/** The pre-filled WhatsApp message. Optional fields are left out when blank. */
export function buildEnquiryMessage(e: DistributorEnquiry): string {
  const lines = [
    "Hello SGS King Foods Team,",
    "",
    "I am interested in connecting with you regarding a wholesale / distribution opportunity.",
    "",
    `Name: ${e.name.trim()}`,
    `Business Name: ${e.business.trim()}`,
    `Contact Number: ${e.phone.trim()}`,
  ];
  if (e.email.trim()) lines.push(`Email: ${e.email.trim()}`);
  lines.push(`Location: ${e.location.trim()}`, `Enquiry Type: ${e.enquiryType}`);
  if (e.message.trim()) lines.push("", "Requirements:", e.message.trim());
  lines.push("", "I look forward to hearing from your team.", "", "Thank you.");
  return lines.join("\n");
}

/** Official click-to-chat URL (wa.me): opens the app on mobile, WhatsApp Web / desktop app on computers. */
export const enquiryWhatsappHref = (e: DistributorEnquiry) => whatsappHref(business.whatsapp, buildEnquiryMessage(e));
