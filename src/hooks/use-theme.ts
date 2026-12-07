import { useCallback, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/use-profile";

export type Theme = "light" | "dark";
export const THEME_CACHE_KEY = "tl-theme";

/** Inline script run in <head> so the cached choice applies before first paint. */
export const THEME_BOOT_SCRIPT = `try{if(localStorage.getItem("${THEME_CACHE_KEY}")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try { localStorage.setItem(THEME_CACHE_KEY, theme); } catch { /* ignore */ }
}

/** The signed-in user's saved display mode; their account record is the source of truth. */
export function useTheme() {
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const theme: Theme = profile?.theme === "dark" ? "dark" : "light";

  useEffect(() => { if (profile) applyTheme(theme); }, [profile, theme]);

  const setTheme = useCallback(async (next: Theme) => {
    if (!profile) return;
    applyTheme(next);
    qc.setQueryData(["profile"], { ...profile, theme: next });
    const { error } = await supabase.from("profiles").update({ theme: next }).eq("id", profile.id);
    if (error) { applyTheme(theme); qc.setQueryData(["profile"], profile); throw error; }
  }, [profile, qc, theme]);

  return { theme, setTheme };
}
