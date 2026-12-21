import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";

import { noGeocoder, prisma } from "./helpers.js";
import { unavailableModel } from "../src/lib/model.js";

describe("health", () => {
  it("responde ok", async () => {
    const res = await request(createApp({ prisma, model: unavailableModel, geocoder: noGeocoder })).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });
});
