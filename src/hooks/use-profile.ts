import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface Profile {
  id: string;
  business_name: string;
  contact_name: string;
  first_name: string;
  last_name: string;
  email: string | null;
  logo_url: string | null;
  currency: string;
  vat_registered: boolean;
  vat_number: string | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  quote_counter: number;
  invoice_counter: number;
  theme?: string;
}

export function useProfile() {
  return useQuery({
    queryKey: ["profile"],
    queryFn: async () => {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return null;
      const { data, error } = await supabase.from("profiles").select("*").eq("id", userRes.user.id).maybeSingle();
      if (error) throw error;
      return data as Profile | null;
    },
  });
}
