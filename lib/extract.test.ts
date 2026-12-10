import { describe, expect, it, vi } from "vitest";
import type { GoogleGenAI } from "@google/genai";
import { createJobExtractor } from "@/lib/extract";
import { extractionExamples } from "@/lib/extract.examples";

describe("extractJobFromImage", () => {
  it.each(extractionExamples.map((example, index) => [index + 1, example] as const))(
    "validates extraction example %i with mocked Gemini",
    async (_number, example) => {
      const generateContent = vi.fn().mockResolvedValue({ text: JSON.stringify(example) });
      const client = { models: { generateContent } } as unknown as Pick<GoogleGenAI, "models">;
      const extract = createJobExtractor(client, "gemini-test-model");

      await expect(extract(new Uint8Array([1, 2, 3]), "image/png")).resolves.toEqual(example);
      expect(generateContent).toHaveBeenCalledOnce();
      const call = generateContent.mock.calls[0][0];
      expect(call.model).toBe("gemini-test-model");
      expect(call.config?.responseMimeType).toBe("application/json");
      expect(call.config?.responseSchema).toBeDefined();
    },
  );

  it("returns a handled validation error for malformed model data", async () => {
    const generateContent = vi.fn().mockResolvedValue({ text: JSON.stringify({ position: 7 }) });
    const client = { models: { generateContent } } as unknown as Pick<GoogleGenAI, "models">;
    const extract = createJobExtractor(client, "gemini-test-model");

    await expect(extract(new Uint8Array([1]), "image/jpeg")).rejects.toMatchObject({ code: "invalid_response" });
  });
});
