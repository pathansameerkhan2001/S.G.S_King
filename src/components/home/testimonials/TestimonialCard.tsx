import { BadgeCheck, Quote, Star } from "lucide-react";
import Image from "next/image";

import type { Testimonial } from "@/content/testimonials";

type TestimonialCardProps = {
  testimonial: Testimonial;
  /** Load the photo now instead of when the card is on screen (cards that slide into view). */
  eager?: boolean;
};

export function TestimonialCard({ testimonial, eager = false }: TestimonialCardProps) {
  const { reviewImage, rating } = testimonial;
  const stars = Math.max(0, Math.min(5, Math.round(rating)));

  return (
    <article className="group flex h-full flex-col items-center rounded-[1.5rem] border border-gold/25 bg-ivory p-4 text-center shadow-[0_14px_36px_-24px_rgba(53,23,15,0.5)] transition-[transform,box-shadow,border-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:-translate-y-1.5 hover:border-gold/60 hover:shadow-[0_26px_48px_-26px_rgba(101,10,22,0.45)] sm:p-5">
      {/* Same portrait frame on every card; the whole photo is shown, never cropped or stretched */}
      <div className="relative aspect-[3/4] w-full max-w-[267px] overflow-hidden rounded-xl">
        {reviewImage ? (
          <Image
            src={reviewImage.src}
            alt={reviewImage.alt}
            fill
            // Phone screenshots: tall, so they are drawn about 200px wide inside the frame.
            sizes="210px"
            loading={eager ? "eager" : "lazy"}
            className="bg-cream object-contain transition-transform duration-700 group-hover:scale-[1.03]"
          />
        ) : (
          // Text-only review: a decorative quote mark instead of an "image missing" box.
          <div aria-hidden="true" className="grid size-full place-items-center rounded-xl border border-gold/30 bg-gradient-to-b from-gold-pale/80 via-cream to-gold-pale/50">
            <Quote className="size-14 fill-gold/25 text-gold/60" strokeWidth={1.2} />
          </div>
        )}
      </div>

      {/* Rating */}
      <p className="mt-4 flex items-center gap-0.5" aria-label={`Rated ${stars} out of 5`}>
        {Array.from({ length: 5 }, (_, i) => (
          <Star
            key={i}
            aria-hidden="true"
            className={`size-5 ${i < stars ? "fill-gold text-gold" : "text-gold/35"}`}
            strokeWidth={1.4}
          />
        ))}
      </p>

      <blockquote className="mt-2 flex-1">
        <p className="text-pretty font-display text-[1.12rem] leading-snug text-ink/90 sm:text-[1.18rem]">
          &ldquo;{testimonial.reviewText}&rdquo;
        </p>
      </blockquote>

      <footer className="mt-4 flex flex-col items-center gap-1.5">
        <p className="font-display text-[1.1rem] font-bold text-burgundy">
          {testimonial.customerName}
          {testimonial.location && <span className="font-normal text-umber">, {testimonial.location}</span>}
        </p>
        {testimonial.verified && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#e7f4ea] px-2.5 py-0.5 font-sans text-[0.7rem] font-semibold text-[#2f7a3d]">
            <BadgeCheck aria-hidden="true" className="size-3.5" />
            Verified Customer
          </span>
        )}
      </footer>
    </article>
  );
}
