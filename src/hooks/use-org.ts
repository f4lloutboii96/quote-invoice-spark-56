import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type OrgRole = "business_owner" | "manager" | "employee" | "accountant";
export type PermCategory =
  | "organisation_details"
  | "user_management"
  | "user_numbers"
  | "join_codes"
  | "customers"
  | "jobs"
  | "work_lines"
  | "credit_invoices"
  | "record_payments";

export const ROLE_LABEL: Record<OrgRole, string> = {
  business_owner: "Business Owner",
  manager: "Manager",
  employee: "Employee",
  accountant: "Accountant",
};

export const ASSIGNABLE_ROLES: OrgRole[] = ["manager", "employee", "accountant"];

export const CATEGORY_LABEL: Record<PermCategory, string> = {
  organisation_details: "Organisation details",
  user_management: "User management",
  user_numbers: "User numbers",
  join_codes: "Join codes",
  customers: "Customer details",
  jobs: "Jobs",
  work_lines: "Work lines",
  credit_invoices: "Credit invoices",
  record_payments: "Record payments",
};

export const CATEGORY_DESCRIPTION: Partial<Record<PermCategory, string>> = {
  credit_invoices: "Allows the employee to create full or partial credits against generated invoices.",
  record_payments: "Allows payment recording and payment date corrections without editing invoice content.",
};

export const CATEGORIES = Object.keys(CATEGORY_LABEL) as PermCategory[];

export interface Organisation {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  currency: string;
  vat_registered: boolean;
  vat_number: string | null;
  logo_url: string | null;
  owner_id: string;
  default_join_role: OrgRole;
  job_counter: number;
  quote_counter: number;
  invoice_counter: number;
  user_counter: number;
  logo_rotation: number;
  logo_crop: { x: number; y: number; width: number; height: number } | null;
  logo_width_mm: number;
  logo_greyscale: boolean;
  logo_version_id: string | null;
}

export interface Membership {
  id: string;
  org_id: string;
  user_id: string;
  role: OrgRole;
  user_number: number;
  status: "active" | "inactive";
}

export interface PermissionRow {
  id: string;
  role: OrgRole;
  category: PermCategory;
  can_view: boolean;
  can_edit: boolean;
}

export interface OrgContext {
  userId: string | null;
  membership: Membership | null;
  org: Organisation | null;
  permissions: PermissionRow[];
}

export function formatUserNumber(n: number | null | undefined) {
  return String(n ?? 0).padStart(4, "0");
}

export function useOrg() {
  const query = useQuery<OrgContext>({
    queryKey: ["org-context"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const userId = u.user?.id ?? null;
      if (!userId) return { userId: null, membership: null, org: null, permissions: [] };

      const { data: m, error: mErr } = await supabase
        .from("organisation_members")
        .select("id,org_id,user_id,role,user_number,status")
        .eq("user_id", userId)
        .maybeSingle();
      if (mErr) throw new Error(`Could not load your organisation membership: ${mErr.message}`);
      const membership = (m as Membership | null) ?? null;
      if (!membership) return { userId, membership: null, org: null, permissions: [] };

      const [{ data: org, error: oErr }, { data: perms, error: pErr }] = await Promise.all([
        supabase.from("organisations").select("*").eq("id", membership.org_id).maybeSingle(),
        supabase
          .from("organisation_permissions")
          .select("id,role,category,can_view,can_edit")
          .eq("org_id", membership.org_id),
      ]);
      if (oErr) throw new Error(`Could not load your organisation: ${oErr.message}`);
      if (pErr) throw new Error(`Could not load organisation permissions: ${pErr.message}`);
      if (!org) throw new Error("You are a member of an organisation, but it could not be loaded.");

      return {
        userId,
        membership,
        org: (org as unknown as Organisation | null) ?? null,
        permissions: (perms as unknown as PermissionRow[]) ?? [],
      };
    },
  });

  const ctx = query.data;
  const isOwner = ctx?.membership?.role === "business_owner";

  function can(category: PermCategory, edit = false) {
    if (!ctx?.membership) return false;
    if (isOwner) return true;
    const row = ctx.permissions.find((p) => p.role === ctx.membership?.role && p.category === category);
    if (!row) return false;
    return edit ? row.can_edit : row.can_view || row.can_edit;
  }

  return {
    ...query,
    org: ctx?.org ?? null,
    membership: ctx?.membership ?? null,
    permissions: ctx?.permissions ?? [],
    userId: ctx?.userId ?? null,
    isOwner: !!isOwner,
    can,
  };
}

export function errorMessage(e: unknown, fallback: string) {
  if (e instanceof Error) return e.message;
  if (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string")
    return (e as { message: string }).message;
  return fallback;
}

export function useInvalidateOrg() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["org-context"] });
    qc.invalidateQueries({ queryKey: ["org-members"] });
    qc.invalidateQueries({ queryKey: ["org-join-code"] });
  };
}

export interface OrgMemberRow {
  id: string;
  user_id: string;
  user_number: number;
  role: OrgRole;
  status: "active" | "inactive";
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  joined_at: string;
}

export function useOrgMembers(enabled: boolean) {
  return useQuery<OrgMemberRow[]>({
    queryKey: ["org-members"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("org_members_directory");
      if (error) throw error;
      return (data as unknown as OrgMemberRow[]) ?? [];
    },
  });
}
