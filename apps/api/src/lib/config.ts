import "dotenv/config";

const num = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);

export const config = {
  port: num(process.env.PORT, 3001),
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
  geminiTimeoutMs: num(process.env.GEMINI_TIMEOUT_MS, 8000),
  demoMode: process.env.DEMO_MODE === "true",
  region: {
    ibgeCode: process.env.REGION_IBGE_CODE ?? "330490",
    neighborhood: process.env.REGION_NEIGHBORHOOD ?? "Rio do Ouro",
    centerLat: num(process.env.REGION_CENTER_LAT, -22.888806),
    centerLng: num(process.env.REGION_CENTER_LNG, -42.988861),
  },
  maxImageBytes: num(process.env.MAX_IMAGE_MB, 5) * 1024 * 1024,
  maxAudioBytes: num(process.env.MAX_AUDIO_MB, 10) * 1024 * 1024,
};
