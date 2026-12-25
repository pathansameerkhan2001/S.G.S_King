"use client";

import { Candy, Eye } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { discountPercent, productHref } from "@/content/products";
import type { SweetProduct } from "@/content/sweets";

import { AddToCartButton } from "./AddToCartButton";
import { ProductPrice } from "./ProductPrice";
import { ShareProductButton } from "./ShareProductButton";
import { WishlistButton } from "./WishlistButton";

type SweetProductCardProps = {
  product: SweetProduct;
  onQuickView: (product: SweetProduct, trigger: HTMLButtonElement) => void;
};

/** Card for sweets / chikkis. Shows the default (first) variant. */
export function SweetProductCard({ product, onQuickView }: SweetProductCardProps) {
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const variant = product.variants[0];
  const href = productHref(product.slug);
  const discount = discountPercent(variant);
  const soldOut = product.availability === "out_of_stock";
  const { image } = product;

  return (
    <article
      className={[
        "group relative flex h-full flex-col overflow-hidden rounded-2xl border border-gold/30 bg-ivory",
        "shadow-[0_12px_32px_-22px_rgba(53,23,15,0.5)] transition-[transform,box-shadow,border-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
        "hover:-translate-y-1 hover:border-gold/70 hover:shadow-[0_24px_44px_-24px_rgba(101,10,22,0.45)]",
      ].join(" ")}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-b from-gold-pale/60 to-cream">
        <Link href={href} tabIndex={-1} aria-hidden="true" className="absolute inset-0">
          {image ? (
            <Image
              src={image.src}
              alt=""
              fill
              unoptimized={image.src.endsWith(".svg")}
              // The box is 4:3 and photos are square or portrait, so they are drawn at about
              // its height, not its width.
              sizes="(min-width: 1280px) 200px, (min-width: 1024px) 21vw, (min-width: 640px) 30vw, 50vw"
              className="transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06] object-contain object-center p-3 sm:p-4"
            />
          ) : (
            <span className="flex size-full flex-col items-center justify-center gap-2 text-gold-deep/60">
              <Candy className="size-9" strokeWidth={1.2} />
              <span className="font-sans text-[0.65rem] uppercase tracking-[0.2em]">Image coming soon</span>
            </span>
          )}
        </Link>

        <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {product.badge && (
            <span className="rounded-full bg-burgundy px-2.5 py-1 font-sans text-[0.62rem] font-bold uppercase tracking-[0.12em] text-ivory shadow-sm">
              {product.badge}
            </span>
          )}
          {discount !== null && (
            <span className="rounded-full bg-gold px-2.5 py-1 font-sans text-[0.68rem] font-bold text-ink shadow-sm">
              -{discount}%
            </span>
          )}
        </div>

        <div className="absolute right-3 top-3 flex flex-col gap-2">
          <WishlistButton itemKey={`product:${product.slug}`} productName={product.name} />
          <ShareProductButton productName={product.name} path={href} onStatus={setShareStatus} />
        </div>

        {product.availability === "low_stock" && (
          <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-ivory/90 px-2.5 py-1 font-sans text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-burgundy shadow-sm">
            Few left
          </span>
        )}

        <p
          role="status"
          aria-live="polite"
          className={`pointer-events-none absolute inset-x-3 bottom-3 rounded-full bg-ink/85 px-3 py-1.5 text-center font-sans text-xs font-medium text-ivory transition-all duration-300 ${
            shareStatus ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
          }`}
        >
          {shareStatus}
        </p>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4 xl:p-5">
        <h3 className="font-display text-[1.2rem] font-semibold leading-tight text-ink sm:text-[1.28rem]">
          <Link href={href} className="transition-colors hover:text-burgundy">
            {product.name}
          </Link>
        </h3>
        <p className="line-clamp-2 min-h-[2.6em] font-sans text-[0.8rem] leading-[1.3] text-umber">
          {product.description}
        </p>
        <p className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full border border-gold/45 bg-gold-pale/60 px-2.5 py-0.5 font-sans text-[0.7rem] font-semibold text-umber">
            <span className="sr-only">Weight: </span>
            {variant.label}
          </span>
          {product.variants.length > 1 && (
            <span className="font-sans text-[0.7rem] text-umber/80">
              +{product.variants.length - 1} more {product.variants.length > 2 ? "sizes" : "size"}
            </span>
          )}
        </p>
        <ProductPrice product={variant} />

        <div className="mt-auto grid grid-cols-[1fr_auto] gap-2 pt-2">
          {soldOut ? (
            <button
              type="button"
              disabled
              className="h-11 rounded-xl bg-umber/25 font-display text-[1rem] font-semibold text-umber sm:h-12"
            >
              Out of Stock
            </button>
          ) : (
            <AddToCartButton itemKey={`product:${product.slug}`} variantId={variant.id} name={`${product.name} (${variant.label})`} />
          )}
          <button
            type="button"
            onClick={(e) => onQuickView(product, e.currentTarget)}
            aria-label={`Quick view: ${product.name}`}
            title="Quick view"
            className="grid size-11 place-items-center rounded-xl border-[1.5px] border-burgundy/80 bg-ivory text-burgundy transition-colors duration-300 hover:bg-burgundy hover:text-ivory sm:size-12"
          >
            <Eye aria-hidden="true" className="size-5" strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </article>
  );
}
