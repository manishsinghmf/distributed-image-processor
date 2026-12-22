import { describe, expect, it } from "vitest";
import request from "supertest";
import app from "../src/app.js";

describe("Combined API documentation", () => {
  it("serves one OpenAPI document containing both services", async () => {
    const response = await request(app).get("/openapi.json");

    expect(response.status).toBe(200);
    expect(response.body.info.title).toBe("Distributed Image Processor API");
    expect(response.body.paths).toHaveProperty("/api/images");
    expect(response.body.paths).toHaveProperty("/auth/login");
    expect(response.body.components.securitySchemes.BearerAuth.scheme).toBe(
      "bearer",
    );
    expect(response.body.paths["/api/images"].post.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(response.body.paths["/auth/login"].post.security).toEqual([]);
    expect(response.body.paths).toHaveProperty("/jobs/{id}/result");
    expect(response.body.paths).toHaveProperty("/stats");
    expect(response.body.paths).toHaveProperty("/metrics");
    expect(response.body.paths).toHaveProperty("/health");
  });

  it("serves Swagger UI for the combined document", async () => {
    const response = await request(app).get("/docs/");

    expect(response.status).toBe(200);
    expect(response.text).toContain('id="swagger-ui"');
  });
});
