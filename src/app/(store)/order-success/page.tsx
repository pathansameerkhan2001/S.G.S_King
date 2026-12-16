import { redirect } from "next/navigation";

/**
 * Legacy route from the old WhatsApp/email order-request flow, which has been
 * removed (all orders are now paid online). Old links go to the confirmation page.
 */
export default function OrderSuccessPage() {
  redirect("/order-confirmation");
}
