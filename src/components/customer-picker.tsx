import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { CustomerFormDialog } from "@/components/customer-form-dialog";

interface CustomerOption {
  id: string;
  name: string;
  company: string | null;
  phone: string | null;
  account_code: string | null;
}

export function CustomerPicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);

  const { data = [] } = useQuery({
    queryKey: ["customers-picker"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customers")
        .select("id,name,company,phone,account_code")
        .order("name");
      if (error) throw error;
      return data as unknown as CustomerOption[];
    },
  });

  const selected = useMemo(
    () => data.find((c) => c.id === value) ?? null,
    [data, value],
  );

  return (
    <div className="flex gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            className="flex-1 justify-between font-normal"
          >
            <span className="truncate text-left">
              {selected ? (
                <>
                  {selected.name}
                  {selected.company ? ` · ${selected.company}` : ""}
                  {selected.account_code ? (
                    <span className="ml-2 font-mono text-xs text-muted-foreground">
                      {selected.account_code}
                    </span>
                  ) : null}
                </>
              ) : (
                <span className="text-muted-foreground">Select customer</span>
              )}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="p-0 w-[--radix-popover-trigger-width] min-w-[280px]" align="start">
          <Command
            filter={(val, search) => {
              // val is a composite of searchable fields joined by |
              return val.toLowerCase().includes(search.toLowerCase()) ? 1 : 0;
            }}
          >
            <CommandInput placeholder="Name, company, phone, code…" />
            <CommandList>
              <CommandEmpty>
                <div className="text-sm text-muted-foreground p-2">
                  No customers found.
                </div>
              </CommandEmpty>
              <CommandGroup>
                {data.map((c) => {
                  const searchable = [
                    c.name,
                    c.company ?? "",
                    c.phone ?? "",
                    c.account_code ?? "",
                  ].join("|");
                  return (
                    <CommandItem
                      key={c.id}
                      value={searchable}
                      onSelect={() => {
                        onChange(c.id);
                        setOpen(false);
                      }}
                    >
                      <Check
                        className={cn(
                          "mr-2 h-4 w-4",
                          value === c.id ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="truncate">
                          {c.name}
                          {c.company ? (
                            <span className="text-muted-foreground">
                              {" "}
                              · {c.company}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-xs text-muted-foreground truncate flex items-center gap-2">
                          {c.account_code && (
                            <span className="font-mono">{c.account_code}</span>
                          )}
                          {c.phone && <span>{c.phone}</span>}
                        </div>
                      </div>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <Button
        type="button"
        variant="outline"
        onClick={() => setNewOpen(true)}
        className="shrink-0"
      >
        <Plus className="h-4 w-4 mr-1" /> New
      </Button>

      <CustomerFormDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        customer={null}
        onSaved={(c) => {
          qc.invalidateQueries({ queryKey: ["customers-picker"] });
          qc.invalidateQueries({ queryKey: ["customers"] });
          onChange(c.id);
        }}
      />
    </div>
  );
}

// keep Search import so tree-shaking doesn't complain if reused elsewhere
void Search;
