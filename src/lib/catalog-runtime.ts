"use client";

import { useEffect, useSyncExternalStore } from "react";

import { categories as staticCategories } from "@/content/categories";
import { catalog as staticCatalog, type CatalogItem } from "@/lib/catalog";

type CategoryMeta = { slug: string; name: string };

const CACHE_KEY = "sgs-catalog-cache-v1";
const itemMap = new Map<string, CatalogItem>(staticCatalog.map((item) => [item.key, item]));
const categoryMap = new Map<string, string>(staticCategories.map((c) => [c.slug, c.name]));

const listeners = new Set<() => void>();
let revision = 0;
let hydratedFromStorage = false;
let syncStarted = false;

function emit() {
  revision++;
  for (const listener of listeners) listener();
}

function hydrateFromLocalStorage() {
  if (hydratedFromStorage || typeof window === "undefined") return;
  hydratedFromStorage = true;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { items?: CatalogItem[]; categories?: CategoryMeta[] };
    if (Array.isArray(parsed.items)) {
      for (const item of parsed.items) {
        if (item?.key && Array.isArray(item.variants) && item.variants.length > 0) {
          itemMap.set(item.key, item);
        }
      }
    }
    if (Array.isArray(parsed.categories)) {
      for (const cat of parsed.categories) {
        if (cat?.slug && cat?.name) categoryMap.set(cat.slug, cat.name);
      }
    }
  } catch {
    // Ignore corrupt localStorage entries.
  }
}

function persistRuntimeCache() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        items: [...itemMap.values()],
        categories: [...categoryMap.entries()].map(([slug, name]) => ({ slug, name })),
      }),
    );
  } catch {
    // Ignore storage quota errors.
  }
}

export function registerCatalogItems(items: CatalogItem[]) {
  hydrateFromLocalStorage();
  let changed = false;
  for (const item of items) {
    if (!item?.key || !item.variants?.length) continue;
    const prev = itemMap.get(item.key);
    if (!prev || JSON.stringify(prev) !== JSON.stringify(item)) {
      itemMap.set(item.key, item);
      changed = true;
    }
  }
  if (changed) {
    persistRuntimeCache();
    emit();
  }
}

export function registerCatalogCategories(cats: CategoryMeta[]) {
  hydrateFromLocalStorage();
  let changed = false;
  for (const c of cats) {
    if (!c?.slug || !c?.name) continue;
    if (categoryMap.get(c.slug) !== c.name) {
      categoryMap.set(c.slug, c.name);
      changed = true;
    }
  }
  if (changed) {
    persistRuntimeCache();
    emit();
  }
}

export function resolveRuntimeItemByKey(key: string): CatalogItem | undefined {
  hydrateFromLocalStorage();
  return itemMap.get(key);
}

export function resolveRuntimeCategoryName(slug: string | null | undefined): string | undefined {
  if (!slug) return undefined;
  hydrateFromLocalStorage();
  return categoryMap.get(slug);
}

export async function syncRuntimeCatalogFromApi(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const res = await fetch("/api/catalog", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { items?: CatalogItem[]; categories?: CategoryMeta[] };
    if (Array.isArray(data.categories)) registerCatalogCategories(data.categories);
    if (Array.isArray(data.items)) {
      // Replace dynamic items cleanly while ensuring newly hidden/deleted items are removed
      const nextKeys = new Set(data.items.map((i) => i.key));
      for (const existingKey of [...itemMap.keys()]) {
        if (!nextKeys.has(existingKey)) itemMap.delete(existingKey);
      }
      for (const item of data.items) {
        if (item?.key && item.variants?.length) itemMap.set(item.key, item);
      }
      persistRuntimeCache();
      emit();
    }
  } catch {
    // Offline / unavailable: keep cached/static items.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSyncRuntimeCatalog() {
  useSyncExternalStore(subscribe, () => revision, () => 0);

  useEffect(() => {
    hydrateFromLocalStorage();
    if (!syncStarted) {
      syncStarted = true;
      void syncRuntimeCatalogFromApi();
    }
  }, []);
}
