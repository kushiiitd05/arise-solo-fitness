const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Shape check for IDs bound for uuid columns. Seeded catalog IDs carry no RFC version, so none is required. */
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
