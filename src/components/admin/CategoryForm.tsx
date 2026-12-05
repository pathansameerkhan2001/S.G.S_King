"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";

import type { Category } from "@/lib/admin/schemas";

import { FieldError, FormMessage, initialActionState, inputClass, labelClass, SubmitButton, Toggle, type ActionState } from "./forms";
import { ImagePicker, type LibraryImage } from "./ImagePicker";
import { Card, secondaryButton } from "./ui";

const slugifyTyping = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "")
    .slice(0, 80);

const slugifyFinal = (s: string) => slugifyTyping(s).replace(/-+$/g, "");

export function CategoryForm({
  action,
  category,
  library,
  previews,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  category?: Category;
  library: LibraryImage[];
  previews: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  const [name, setName] = useState(category?.name ?? "");
  const [id, setId] = useState(category?.categoryId ?? "");
  const [idTouched, setIdTouched] = useState(!!category);
  const [description, setDescription] = useState(category?.description ?? "");
  const [displayOrder, setDisplayOrder] = useState(String(category?.displayOrder ?? 0));
  const [image, setImage] = useState<string[]>(category?.imageKey ? [category.imageKey] : []);
  const [fallbackImageUrl, setFallbackImageUrl] = useState(category?.fallbackImageUrl ?? "");
  const [visible, setVisible] = useState(category?.visible ?? true);

  const errorEntries = Object.entries(state.errors ?? {});

  return (
    <form
      noValidate
      aria-busy={pending || undefined}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData();
        fd.set(
          "payload",
          JSON.stringify({
            isNew: !category,
            version: category?.version,
            data: {
              categoryId: slugifyFinal(id),
              name: name.trim(),
              description: description.trim(),
              imageKey: image[0],
              fallbackImageUrl: fallbackImageUrl || undefined,
              displayOrder: Number(displayOrder) || 0,
              visible,
            },
          }),
        );
        startTransition(() => formAction(fd));
      }}
      className="max-w-3xl space-y-5"
    >
      <FormMessage state={state} />
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="name" className={labelClass}>
              Name *
            </label>
            <input
              id="name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!idTouched) setId(slugifyFinal(e.target.value));
              }}
              aria-invalid={!!state.errors?.name || undefined}
              className={inputClass}
            />
            <FieldError state={state} name="name" />
          </div>
          <div>
            <label htmlFor="categoryId" className={labelClass}>
              Category ID / URL slug *
            </label>
            <input
              id="categoryId"
              value={id}
              disabled={!!category}
              onChange={(e) => {
                setId(slugifyTyping(e.target.value));
                setIdTouched(true);
              }}
              onBlur={() => setId((v) => slugifyFinal(v))}
              aria-describedby="categoryId-hint"
              aria-invalid={!!state.errors?.categoryId || undefined}
              className={`${inputClass} disabled:opacity-70`}
            />
            <p id="categoryId-hint" className="mt-1 font-sans text-xs text-umber">
              /categories/{slugifyFinal(id) || "…"} {category && "· cannot be changed (products reference it)"}
            </p>
            <FieldError state={state} name="categoryId" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="description" className={labelClass}>
              Description
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              className={`${inputClass} h-auto py-2`}
            />
          </div>
          <div>
            <label htmlFor="displayOrder" className={labelClass}>
              Display order
            </label>
            <input
              id="displayOrder"
              type="number"
              min={0}
              value={displayOrder}
              onChange={(e) => setDisplayOrder(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="flex items-end">
            <Toggle label="Visible on storefront" checked={visible} onChange={setVisible} />
          </div>
        </div>
      </Card>
      <Card>
        <ImagePicker label="Category image" folder="categories" value={image} onChange={setImage} previews={previews} library={library} max={1} />
        <FieldError state={state} name="imageKey" />
        {fallbackImageUrl && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-gold/30 bg-cream/40 p-3">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- built-in static illustration preview */}
              <img src={fallbackImageUrl} alt="Built-in illustration" className="size-12 rounded-lg border border-gold/30 bg-ivory object-cover" />
              <div className="font-sans text-xs">
                <p className="font-semibold text-ink">Built-in fallback illustration</p>
                <p className="text-umber">Used on storefront until an S3 photo is uploaded above.</p>
              </div>
            </div>
            <button type="button" onClick={() => setFallbackImageUrl("")} className="font-sans text-xs font-semibold text-burgundy hover:underline">
              Clear fallback
            </button>
          </div>
        )}
      </Card>
      {errorEntries.length > 0 && (
        <div role="alert" className="rounded-xl bg-[#fde8e6] p-3 font-sans text-xs text-burgundy">
          <p className="font-semibold">Please fix {errorEntries.length} validation issue(s):</p>
          <ul className="mt-1 list-disc pl-4">
            {errorEntries.map(([field, msg]) => (
              <li key={field}>
                {field}: {msg}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex gap-2">
        <SubmitButton pending={pending}>{category ? "Save changes" : "Create category"}</SubmitButton>
        <Link href="/admin/categories" className={secondaryButton}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
