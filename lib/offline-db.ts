"use client";

import Dexie, { type Table } from "dexie";

export interface OutboxOrder {
  localRefId: string;
  payload: unknown;
  createdAt: Date;
  attempts: number;
}

/** Local queue of completed orders waiting for the network to come back. */
class PosDatabase extends Dexie {
  outbox!: Table<OutboxOrder, string>;

  constructor() {
    super("vastra-pos");
    this.version(1).stores({
      outbox: "localRefId, createdAt",
      kv: "key",
    });
  }
}

export const offlineDb = new PosDatabase();
