import { supabase } from "@/integrations/supabase/client";

export interface CropArea {
  x: number; // fraction 0..1 of the (rotated) image width
  y: number;
  width: number;
  height: number;
}

/** One immutable snapshot of how a logo should be rendered. */
export interface LogoConfig {
  storage_path: string;
  rotation: number; // degrees, multiples of 90
  crop: CropArea | null;
  width_mm: number;
  greyscale: boolean;
}

export interface PreparedLogo {
  dataUrl: string;
  widthMm: number;
  aspect: number; // width / height of the prepared image
}

export const LOGO_MIME_TYPES = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
export const LOGO_MIN_WIDTH_MM = 12;
export const LOGO_MAX_WIDTH_MM = 40;
export const LOGO_DEFAULT_WIDTH_MM = 22;

function normaliseCrop(raw: unknown): CropArea | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const x = Number(c.x), y = Number(c.y), width = Number(c.width), height = Number(c.height);
  if (![x, y, width, height].every((n) => Number.isFinite(n)) || width <= 0 || height <= 0) return null;
  return { x, y, width, height };
}

export function logoConfigFromRow(row: Record<string, unknown> | null | undefined): LogoConfig | null {
  if (!row) return null;
  const path = (row.storage_path ?? row.logo_url) as string | null;
  if (!path) return null;
  return {
    storage_path: path,
    rotation: ((Number(row.rotation ?? row.logo_rotation ?? 0) % 360) + 360) % 360,
    crop: normaliseCrop(row.crop ?? row.logo_crop),
    width_mm: Number(row.width_mm ?? row.logo_width_mm ?? LOGO_DEFAULT_WIDTH_MM) || LOGO_DEFAULT_WIDTH_MM,
    greyscale: !!(row.greyscale ?? row.logo_greyscale),
  };
}

/** The organisation's current logo configuration (used for new documents). */
export async function fetchActiveLogoConfig(): Promise<LogoConfig | null> {
  const { data } = await supabase
    .from("organisations")
    .select("logo_url,logo_rotation,logo_crop,logo_width_mm,logo_greyscale")
    .limit(1)
    .maybeSingle();
  return logoConfigFromRow(data as Record<string, unknown> | null);
}

/** The exact logo snapshot a finalised document was generated with. */
export async function fetchLogoConfigByVersion(versionId: string | null | undefined): Promise<LogoConfig | null> {
  if (!versionId) return null;
  const { data } = await supabase
    .from("organisation_logo_versions")
    .select("storage_path,rotation,crop,width_mm,greyscale")
    .eq("id", versionId)
    .maybeSingle();
  return logoConfigFromRow(data as Record<string, unknown> | null);
}

export async function signedLogoUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from("logos").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read the logo image"));
    img.src = src;
  });
}

/**
 * Applies rotation, crop and colour treatment to the ORIGINAL asset without
 * ever changing it, returning a transparent-capable PNG for rendering.
 */
export async function renderLogo(config: LogoConfig, srcUrl: string): Promise<PreparedLogo | null> {
  if (typeof document === "undefined") return null;
  const img = await loadImage(srcUrl);

  const rotation = ((config.rotation % 360) + 360) % 360;
  const swap = rotation === 90 || rotation === 270;
  const rw = swap ? img.naturalHeight : img.naturalWidth;
  const rh = swap ? img.naturalWidth : img.naturalHeight;

  const rotated = document.createElement("canvas");
  rotated.width = rw;
  rotated.height = rh;
  const rctx = rotated.getContext("2d");
  if (!rctx) return null;
  rctx.translate(rw / 2, rh / 2);
  rctx.rotate((rotation * Math.PI) / 180);
  rctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

  const crop = config.crop;
  const sx = crop ? Math.round(crop.x * rw) : 0;
  const sy = crop ? Math.round(crop.y * rh) : 0;
  const sw = Math.max(1, crop ? Math.round(crop.width * rw) : rw);
  const sh = Math.max(1, crop ? Math.round(crop.height * rh) : rh);

  const out = document.createElement("canvas");
  out.width = sw;
  out.height = sh;
  const ctx = out.getContext("2d");
  if (!ctx) return null;
  if (config.greyscale) ctx.filter = "grayscale(100%)";
  ctx.drawImage(rotated, sx, sy, sw, sh, 0, 0, sw, sh);

  return {
    dataUrl: out.toDataURL("image/png"),
    widthMm: Math.min(Math.max(config.width_mm || LOGO_DEFAULT_WIDTH_MM, LOGO_MIN_WIDTH_MM), LOGO_MAX_WIDTH_MM),
    aspect: sw / sh,
  };
}

/** Single entry point used by every PDF: config -> prepared logo (or null). */
export async function prepareLogoForPdf(config: LogoConfig | null): Promise<PreparedLogo | null> {
  if (!config) return null;
  try {
    const url = await signedLogoUrl(config.storage_path);
    if (!url) return null;
    return await renderLogo(config, url);
  } catch {
    return null;
  }
}
