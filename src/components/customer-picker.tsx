import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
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
  const [searchOpen, setSearchOpen] = useState(false);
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

  const selected = data.find((c) => c.id === value) ?? null;

  const displayText = selected
    ? `${selected.name}${selected.account_code ? ` (${selected.account_code})` : ""}`
    : "No customer selected";

  return (
    <div className="w-full space-y-2">
      <div
        title={selected ? displayText : undefined}
        aria-readonly="true"
        className="w-full h-10 px-3 flex items-center rounded-md border border-input bg-muted/40 text-sm cursor-default select-none"
      >
        <span
          className={`block w-full truncate ${selected ? "" : "text-muted-foreground italic"}`}
        >
          {displayText}
        </span>
      </div>
      <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => setSearchOpen(true)}
          className="w-full h-10 min-w-0 whitespace-nowrap"
        >
          <Search className="h-4 w-4 mr-2 shrink-0" />
          <span className="truncate">Search Customer</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setNewOpen(true)}
          className="w-full h-10 min-w-0 whitespace-nowrap"
        >
          <Plus className="h-4 w-4 mr-2 shrink-0" />
          <span className="truncate">New Customer</span>
        </Button>
      </div>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="p-0 overflow-hidden max-w-lg">
          <DialogHeader className="px-4 pt-4">
            <DialogTitle>Search customer</DialogTitle>
          </DialogHeader>
          <Command
            filter={(val, search) =>
              val.toLowerCase().includes(search.toLowerCase()) ? 1 : 0
            }
          >
            <CommandInput placeholder="Name, company, phone, account code…" />
            <CommandList className="max-h-[60vh]">
              <CommandEmpty>
                <div className="text-sm text-muted-foreground p-4 text-center">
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
                        setSearchOpen(false);
                      }}
                    >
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
        </DialogContent>
      </Dialog>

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
