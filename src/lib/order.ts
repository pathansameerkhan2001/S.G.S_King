/**
 * Checkout form fields. Orders are placed only through online payment
 * (Razorpay): the form data is sent to /api/payments/razorpay/order, which
 * prices the cart on the server and creates the order. Every order is
 * prepaid: there is no unpaid order-request path.
 */
export type CheckoutDetails = {
  fullName: string;
  phone: string;
  email: string;
  house: string;
  street: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  landmark: string;
  addressType: "home" | "work" | "other";
};

// ---------------------------------------------------------------- validation
// Shared with the server (online checkout); kept in a non-client module.
export { indianStates, isValidEmail, isValidIndianMobile, isValidPincode } from "@/lib/order-validation";
