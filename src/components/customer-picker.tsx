import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function CustomerPicker({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { data } = useQuery({
    queryKey: ["customers-picker"],
    queryFn: async () => {
      const { data, error } = await supabase.from("customers").select("id,name,company").order("name");
      if (error) throw error;
      return data;
    },
  });
  return (
    <Select value={value ?? ""} onValueChange={(v) => onChange(v || null)}>
      <SelectTrigger><SelectValue placeholder="Select customer" /></SelectTrigger>
      <SelectContent>
        {(data ?? []).map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.name}{c.company ? ` · ${c.company}` : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
