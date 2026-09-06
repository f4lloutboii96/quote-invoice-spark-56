import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Cropper from "react-easy-crop";
import { toast } from "sonner";
import { ImageUp, RotateCw, Trash2, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useOrg, useInvalidateOrg } from "@/hooks/use-org";
import {
  LOGO_DEFAULT_WIDTH_MM, LOGO_MAX_WIDTH_MM, LOGO_MIN_WIDTH_MM, LOGO_MIME_TYPES,
  renderLogo, signedLogoUrl, type CropArea, type LogoConfig, type PreparedLogo,
} from "@/lib/org-logo";

export const Route = createFileRoute("/_authenticated/business-logo")({
  head: () => ({
    meta: [
      { title: "Business Logo · TradeLedger" },
      { name: "description", content: "Upload, crop, rotate and resize the business logo shown on your invoices, pro-formas and credits." },
      { property: "og:title", content: "Business Logo · TradeLedger" },
      { property: "og:description", content: "Manage the logo printed on your TradeLedger documents." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BusinessLogoPage,
});

interface PixelCrop { x: number; y: number; width: number; height: number }

function BusinessLogoPage() {
  const { org, isOwner, isLoading } = useOrg();
  const invalidate = useInvalidateOrg();
  const fileRef = useRef<HTMLInputElement>(null);

  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);
  const [rotation, setRotation] = useState(0);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [cropArea, setCropArea] = useState<CropArea | null>(null);
  const [widthMm, setWidthMm] = useState(LOGO_DEFAULT_WIDTH_MM);
  const [greyscale, setGreyscale] = useState(false);
  const [preview, setPreview] = useState<PreparedLogo | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | "delete" | "replace">(null);

  // Load the stored configuration for this organisation.
  useEffect(() => {
    if (!org) return;
    setRotation(Number(org.logo_rotation ?? 0));
    setWidthMm(Number(org.logo_width_mm ?? LOGO_DEFAULT_WIDTH_MM));
    setGreyscale(!!org.logo_greyscale);
    setCropArea((org.logo_crop as CropArea | null) ?? null);
    if (org.logo_url) {
      signedLogoUrl(org.logo_url).then(setSrcUrl).catch(() => setSrcUrl(null));
    } else {
      setSrcUrl(null);
    }
  }, [org]);

  useEffect(() => {
    if (!srcUrl) { setImgSize(null); return; }
    const img = new Image();
    img.onload = () => setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
    img.src = srcUrl;
  }, [srcUrl]);

  const config: LogoConfig | null = useMemo(() => {
    if (!org?.logo_url) return null;
    return { storage_path: org.logo_url, rotation, crop: cropArea, width_mm: widthMm, greyscale };
  }, [org?.logo_url, rotation, cropArea, widthMm, greyscale]);

  // Live preview of exactly what the PDF will render.
  useEffect(() => {
    let cancelled = false;
    if (!config || !srcUrl) { setPreview(null); return; }
    renderLogo(config, srcUrl)
      .then((r) => { if (!cancelled) setPreview(r); })
      .catch(() => { if (!cancelled) setPreview(null); });
    return () => { cancelled = true; };
  }, [config, srcUrl]);

  const onCropComplete = useCallback((_area: unknown, pixels: PixelCrop) => {
    if (!imgSize) return;
    const swap = rotation % 180 !== 0;
    const rw = swap ? imgSize.h : imgSize.w;
    const rh = swap ? imgSize.w : imgSize.h;
    setCropArea({
      x: Math.max(0, Math.min(1, pixels.x / rw)),
      y: Math.max(0, Math.min(1, pixels.y / rh)),
      width: Math.max(0.02, Math.min(1, pixels.width / rw)),
      height: Math.max(0.02, Math.min(1, pixels.height / rh)),
    });
  }, [imgSize, rotation]);

  async function handleFile(file: File) {
    if (!org) return;
    if (!LOGO_MIME_TYPES.includes(file.type)) {
      toast.error("Please choose a PNG, JPEG or WebP image");
      return;
    }
    setBusy(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const path = `${org.id}/logo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("logos").upload(path, file, { upsert: false, contentType: file.type });
      if (error) throw error;
      const { error: uErr } = await supabase
        .from("organisations")
        .update({ logo_url: path, logo_rotation: 0, logo_crop: null } as never)
        .eq("id", org.id);
      if (uErr) throw uErr;
      setRotation(0);
      setCropArea(null);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      invalidate();
      toast.success("Logo uploaded. Adjust it below, then save.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not upload the logo");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save() {
    if (!org?.logo_url) return;
    setBusy(true);
    try {
      const { data: version, error: vErr } = await supabase
        .from("organisation_logo_versions")
        .insert({
          org_id: org.id,
          storage_path: org.logo_url,
          rotation,
          crop: cropArea as never,
          width_mm: widthMm,
          greyscale,
        } as never)
        .select("id")
        .single();
      if (vErr) throw vErr;
      const { error } = await supabase
        .from("organisations")
        .update({
          logo_rotation: rotation,
          logo_crop: cropArea as never,
          logo_width_mm: widthMm,
          logo_greyscale: greyscale,
          logo_version_id: (version as { id: string }).id,
        } as never)
        .eq("id", org.id);
      if (error) throw error;
      invalidate();
      toast.success("Logo settings saved. New documents will use this logo.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the logo settings");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!org) return;
    setBusy(true);
    try {
      const { error } = await supabase
        .from("organisations")
        .update({ logo_url: null, logo_version_id: null, logo_crop: null, logo_rotation: 0 } as never)
        .eq("id", org.id);
      if (error) throw error;
      setSrcUrl(null);
      setCropArea(null);
      setRotation(0);
      invalidate();
      toast.success("Logo removed. Documents already generated are unchanged.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not remove the logo");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  if (isLoading) return <div className="text-sm text-muted-foreground">Loading…</div>;

  if (!isOwner) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl md:text-3xl font-black tracking-tight">Business Logo</h1>
        <div className="rounded-2xl border bg-card p-6 space-y-3">
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <Lock className="h-4 w-4" /> Only the Business Owner can manage the business logo.
          </p>
          {preview && (
            <img src={preview.dataUrl} alt="Business logo" className="h-16 object-contain" />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">Business Logo</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Appears on the right of the Business Details box on invoices, pro-formas and credits.
          </p>
        </div>
        <div className="flex gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (org?.logo_url) { pendingFile.current = f; setConfirm("replace"); }
              else void handleFile(f);
            }}
          />
          <Button onClick={() => fileRef.current?.click()} disabled={busy}>
            <ImageUp className="h-4 w-4 mr-2" /> {org?.logo_url ? "Replace logo" : "Upload logo"}
          </Button>
          {org?.logo_url && (
            <Button variant="outline" onClick={() => setConfirm("delete")} disabled={busy}>
              <Trash2 className="h-4 w-4 mr-2" /> Delete
            </Button>
          )}
        </div>
      </div>

      {!org?.logo_url && (
        <div className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">
          No logo yet. Upload a PNG, JPEG or WebP image — transparent PNGs work best.
        </div>
      )}

      {org?.logo_url && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border bg-card overflow-hidden">
            <div className="p-4 border-b text-xs uppercase tracking-widest text-muted-foreground">Crop &amp; rotate</div>
            <div className="relative h-72 bg-muted">
              {srcUrl && (
                <Cropper
                  image={srcUrl}
                  crop={crop}
                  zoom={zoom}
                  rotation={rotation}
                  onCropChange={setCrop}
                  onZoomChange={setZoom}
                  onRotationChange={setRotation}
                  onCropComplete={onCropComplete}
                  restrictPosition={false}
                  objectFit="contain"
                />
              )}
            </div>
            <div className="p-4 space-y-4">
              <div className="flex items-center gap-3">
                <Button variant="outline" size="sm" onClick={() => setRotation((r) => (r + 90) % 360)}>
                  <RotateCw className="h-4 w-4 mr-2" /> Rotate 90°
                </Button>
                <span className="text-xs text-muted-foreground">Rotation {rotation}°</span>
              </div>
              <div className="space-y-2">
                <Label>Zoom</Label>
                <Slider min={0.5} max={3} step={0.01} value={[zoom]} onValueChange={([v]) => setZoom(v)} />
              </div>
              <Button variant="ghost" size="sm" onClick={() => { setCropArea(null); setCrop({ x: 0, y: 0 }); setZoom(1); }}>
                Reset crop
              </Button>
            </div>
          </section>

          <section className="rounded-2xl border bg-card overflow-hidden">
            <div className="p-4 border-b text-xs uppercase tracking-widest text-muted-foreground">Appearance &amp; size</div>
            <div className="p-4 space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Width on documents</Label>
                  <span className="text-xs text-muted-foreground">{widthMm.toFixed(0)} mm</span>
                </div>
                <Slider
                  min={LOGO_MIN_WIDTH_MM}
                  max={LOGO_MAX_WIDTH_MM}
                  step={1}
                  value={[widthMm]}
                  onValueChange={([v]) => setWidthMm(v)}
                />
                <p className="text-xs text-muted-foreground">Height follows automatically so the logo is never stretched.</p>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label>Greyscale</Label>
                  <p className="text-xs text-muted-foreground">Your original colour image is always kept.</p>
                </div>
                <Switch checked={greyscale} onCheckedChange={setGreyscale} />
              </div>

              <div className="space-y-2">
                <Label>How it will print</Label>
                <div className="rounded-lg border">
                  <div className="bg-muted px-2 py-1 text-[10px] font-bold tracking-widest border-b">BUSINESS DETAILS</div>
                  <div className="flex items-center justify-between gap-4 p-3 min-h-24">
                    <div className="text-xs leading-relaxed">
                      <div className="font-bold text-sm">{org.name || "Your Business"}</div>
                      <div className="text-muted-foreground whitespace-pre-line">{org.address || "Address"}</div>
                      {org.phone && <div className="text-muted-foreground">Tel: {org.phone}</div>}
                      {org.email && <div className="text-muted-foreground">{org.email}</div>}
                    </div>
                    {preview && (
                      <img
                        src={preview.dataUrl}
                        alt="Logo preview"
                        style={{ width: `${preview.widthMm * 2.2}px` }}
                        className="object-contain shrink-0"
                      />
                    )}
                  </div>
                </div>
              </div>

              <Button onClick={save} disabled={busy} className="w-full">
                {busy ? "Saving…" : "Save logo settings"}
              </Button>
            </div>
          </section>
        </div>
      )}

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "delete" ? "Delete the business logo?" : "Replace the current logo?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "New documents will print without a logo. Invoices, pro-formas and credits already generated keep the logo they were made with."
                : "The new image becomes the logo on future documents. Documents already generated are never changed."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { pendingFile.current = null; if (fileRef.current) fileRef.current.value = ""; }}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirm === "delete") void remove();
                else {
                  const f = pendingFile.current;
                  pendingFile.current = null;
                  setConfirm(null);
                  if (f) void handleFile(f);
                }
              }}
            >
              {confirm === "delete" ? "Delete logo" : "Replace logo"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const pendingFile: { current: File | null } = { current: null };
