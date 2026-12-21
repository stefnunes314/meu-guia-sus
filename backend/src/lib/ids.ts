import { HttpError } from "./httpError.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Lança 404 se `id` não for um UUID válido. */
export function assertUuid(id: unknown, notFound: string): asserts id is string {
  if (!isUuid(id)) throw new HttpError(404, notFound);
}
