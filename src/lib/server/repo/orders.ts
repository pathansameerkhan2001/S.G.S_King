import "server-only";

import type { Order } from "@/lib/admin/schemas";

import { tables } from "../aws";
import { createItem, getItem, replaceItem } from "./dynamo";

/**
 * SGSKingOrders access for online checkout. Uses only GetItem and
 * conditional PutItem (the actions the documented IAM policy grants), keyed
 * by `orderId` — no GSI or schema change. Every update is guarded by the
 * item's `version` (optimistic locking), so concurrent webhook + browser
 * confirmations can't overwrite each other.
 */
export type OrdersStore = {
  get(orderId: string): Promise<Order | null>;
  /** Fails with ConflictError if the orderId already exists. */
  create(order: Order): Promise<void>;
  /** Fails with ConflictError unless the stored version still equals `expectedVersion`. */
  replace(order: Order, expectedVersion: number): Promise<void>;
};

export const dynamoOrdersStore: OrdersStore = {
  get: (orderId) => getItem<Order>(tables().orders, { orderId }),
  create: (order) => createItem(tables().orders, "orderId", order as unknown as Record<string, unknown>),
  replace: (order, expectedVersion) =>
    replaceItem(tables().orders, "orderId", order as unknown as Record<string, unknown> & { version: number }, expectedVersion),
};
