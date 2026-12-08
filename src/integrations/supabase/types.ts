export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      credit_notes: {
        Row: {
          created_at: string
          customer_id: string | null
          customer_order_number: string | null
          discount_total: number
          id: string
          invoice_id: string
          is_full: boolean
          issue_date: string
          line_items: NonNullable<Json>
          logo_version_id: string | null
          number: string
          org_id: string
          reason: string | null
          subtotal: number
          total: number
          updated_at: string
          user_id: string
          vat_total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id?: string | null
          customer_order_number?: string | null
          discount_total?: number
          id?: string
          invoice_id: string
          is_full?: boolean
          issue_date?: string
          line_items?: NonNullable<Json>
          logo_version_id?: string | null
          number: string
          org_id: string
          reason?: string | null
          subtotal?: number
          total?: number
          updated_at?: string
          user_id: string
          vat_total?: number
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          customer_order_number?: string | null
          discount_total?: number
          id?: string
          invoice_id?: string
          is_full?: boolean
          issue_date?: string
          line_items?: NonNullable<Json>
          logo_version_id?: string | null
          number?: string
          org_id?: string
          reason?: string | null
          subtotal?: number
          total?: number
          updated_at?: string
          user_id?: string
          vat_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "credit_notes_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_notes_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_notes_logo_version_id_fkey"
            columns: ["logo_version_id"]
            isOneToOne: false
            referencedRelation: "organisation_logo_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_notes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          account_code: string | null
          account_type: Database["public"]["Enums"]["customer_account_type"]
          address: string | null
          company: string | null
          created_at: string
          credit_limit: number
          email: string | null
          id: string
          name: string
          notes: string | null
          org_id: string | null
          payment_terms: string | null
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_code?: string | null
          account_type?: Database["public"]["Enums"]["customer_account_type"]
          address?: string | null
          company?: string | null
          created_at?: string
          credit_limit?: number
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          org_id?: string | null
          payment_terms?: string | null
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_code?: string | null
          account_type?: Database["public"]["Enums"]["customer_account_type"]
          address?: string | null
          company?: string | null
          created_at?: string
          credit_limit?: number
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          org_id?: string | null
          payment_terms?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          created_at: string
          customer_id: string | null
          customer_order_number: string | null
          discount_total: number
          due_date: string | null
          finalised_at: string | null
          id: string
          issue_date: string
          job_id: string | null
          line_items: NonNullable<Json>
          logo_version_id: string | null
          notes: string | null
          number: string
          org_id: string | null
          paid_date: string | null
          quote_id: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          subtotal: number
          terms: string | null
          total: number
          updated_at: string
          user_id: string
          vat_total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id?: string | null
          customer_order_number?: string | null
          discount_total?: number
          due_date?: string | null
          finalised_at?: string | null
          id?: string
          issue_date?: string
          job_id?: string | null
          line_items?: NonNullable<Json>
          logo_version_id?: string | null
          notes?: string | null
          number: string
          org_id?: string | null
          paid_date?: string | null
          quote_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal?: number
          terms?: string | null
          total?: number
          updated_at?: string
          user_id: string
          vat_total?: number
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          customer_order_number?: string | null
          discount_total?: number
          due_date?: string | null
          finalised_at?: string | null
          id?: string
          issue_date?: string
          job_id?: string | null
          line_items?: NonNullable<Json>
          logo_version_id?: string | null
          notes?: string | null
          number?: string
          org_id?: string | null
          paid_date?: string | null
          quote_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal?: number
          terms?: string | null
          total?: number
          updated_at?: string
          user_id?: string
          vat_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_logo_version_id_fkey"
            columns: ["logo_version_id"]
            isOneToOne: false
            referencedRelation: "organisation_logo_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          created_at: string
          customer_id: string | null
          customer_order_number: string | null
          description: string | null
          id: string
          line_items: NonNullable<Json>
          notes: string | null
          number: string | null
          org_id: string | null
          scheduled_date: string | null
          site_address: string | null
          status: Database["public"]["Enums"]["job_status"]
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id?: string | null
          customer_order_number?: string | null
          description?: string | null
          id?: string
          line_items?: NonNullable<Json>
          notes?: string | null
          number?: string | null
          org_id?: string | null
          scheduled_date?: string | null
          site_address?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          customer_order_number?: string | null
          description?: string | null
          id?: string
          line_items?: NonNullable<Json>
          notes?: string | null
          number?: string | null
          org_id?: string | null
          scheduled_date?: string | null
          site_address?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      organisation_join_codes: {
        Row: {
          active: boolean
          code: string
          created_at: string
          created_by: string
          expires_at: string
          id: string
          org_id: string
          role: Database["public"]["Enums"]["org_role"]
          used_count: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          created_by: string
          expires_at?: string
          id?: string
          org_id: string
          role?: Database["public"]["Enums"]["org_role"]
          used_count?: number
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          org_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          used_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "organisation_join_codes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      organisation_logo_versions: {
        Row: {
          created_at: string
          created_by: string
          crop: Json | null
          greyscale: boolean
          id: string
          org_id: string
          rotation: number
          storage_path: string
          width_mm: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          crop?: Json | null
          greyscale?: boolean
          id?: string
          org_id: string
          rotation?: number
          storage_path: string
          width_mm?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          crop?: Json | null
          greyscale?: boolean
          id?: string
          org_id?: string
          rotation?: number
          storage_path?: string
          width_mm?: number
        }
        Relationships: [
          {
            foreignKeyName: "organisation_logo_versions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      organisation_members: {
        Row: {
          created_at: string
          id: string
          joined_at: string
          org_id: string
          role: Database["public"]["Enums"]["org_role"]
          status: Database["public"]["Enums"]["member_status"]
          updated_at: string
          user_id: string
          user_number: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          joined_at?: string
          org_id: string
          role?: Database["public"]["Enums"]["org_role"]
          status?: Database["public"]["Enums"]["member_status"]
          updated_at?: string
          user_id: string
          user_number: number
        }
        Update: {
          created_at?: string
          id?: string
          joined_at?: string
          org_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          status?: Database["public"]["Enums"]["member_status"]
          updated_at?: string
          user_id?: string
          user_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "organisation_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      organisation_permissions: {
        Row: {
          can_edit: boolean
          can_view: boolean
          category: Database["public"]["Enums"]["perm_category"]
          created_at: string
          id: string
          org_id: string
          role: Database["public"]["Enums"]["org_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          can_edit?: boolean
          can_view?: boolean
          category: Database["public"]["Enums"]["perm_category"]
          created_at?: string
          id?: string
          org_id: string
          role: Database["public"]["Enums"]["org_role"]
          updated_at?: string
        }
        Update: {
          can_edit?: boolean
          can_view?: boolean
          category?: Database["public"]["Enums"]["perm_category"]
          created_at?: string
          id?: string
          org_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organisation_permissions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      organisations: {
        Row: {
          address: string | null
          created_at: string
          credit_note_counter: number
          currency: string
          default_join_role: Database["public"]["Enums"]["org_role"]
          email: string | null
          id: string
          invoice_counter: number
          job_counter: number
          logo_crop: Json | null
          logo_greyscale: boolean
          logo_rotation: number
          logo_url: string | null
          logo_version_id: string | null
          logo_width_mm: number
          name: string
          owner_id: string
          phone: string | null
          quote_counter: number
          updated_at: string
          user_counter: number
          vat_number: string | null
          vat_registered: boolean
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          credit_note_counter?: number
          currency?: string
          default_join_role?: Database["public"]["Enums"]["org_role"]
          email?: string | null
          id?: string
          invoice_counter?: number
          job_counter?: number
          logo_crop?: Json | null
          logo_greyscale?: boolean
          logo_rotation?: number
          logo_url?: string | null
          logo_version_id?: string | null
          logo_width_mm?: number
          name?: string
          owner_id: string
          phone?: string | null
          quote_counter?: number
          updated_at?: string
          user_counter?: number
          vat_number?: string | null
          vat_registered?: boolean
          website?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          credit_note_counter?: number
          currency?: string
          default_join_role?: Database["public"]["Enums"]["org_role"]
          email?: string | null
          id?: string
          invoice_counter?: number
          job_counter?: number
          logo_crop?: Json | null
          logo_greyscale?: boolean
          logo_rotation?: number
          logo_url?: string | null
          logo_version_id?: string | null
          logo_width_mm?: number
          name?: string
          owner_id?: string
          phone?: string | null
          quote_counter?: number
          updated_at?: string
          user_counter?: number
          vat_number?: string | null
          vat_registered?: boolean
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organisations_logo_version_fkey"
            columns: ["logo_version_id"]
            isOneToOne: false
            referencedRelation: "organisation_logo_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admin_accounts: {
        Row: {
          created_at: string
          disabled: boolean
          id: string
          must_change_password: boolean
          password_hash: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          disabled?: boolean
          id?: string
          must_change_password?: boolean
          password_hash: string
          username: string
        }
        Update: {
          created_at?: string
          disabled?: boolean
          id?: string
          must_change_password?: boolean
          password_hash?: string
          username?: string
        }
        Relationships: []
      }
      platform_admin_archives: {
        Row: {
          administrator_id: string
          archived_at: string
          reason: string
          record_id: string
          record_table: string
        }
        ComputedFields: never
        Insert: {
          administrator_id: string
          archived_at?: string
          reason: string
          record_id: string
          record_table: string
        }
        Update: {
          administrator_id?: string
          archived_at?: string
          reason?: string
          record_id?: string
          record_table?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_admin_archives_administrator_id_fkey"
            columns: ["administrator_id"]
            isOneToOne: false
            referencedRelation: "platform_admin_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admin_audit: {
        Row: {
          action: string
          administrator_id: string | null
          administrator_username: string
          after_data: Json | null
          before_data: Json | null
          created_at: string
          error: string | null
          id: string
          org_id: string | null
          reason: string
          record_id: string | null
          record_table: string | null
          successful: boolean
        }
        ComputedFields: never
        Insert: {
          action: string
          administrator_id?: string | null
          administrator_username: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          error?: string | null
          id?: string
          org_id?: string | null
          reason: string
          record_id?: string | null
          record_table?: string | null
          successful: boolean
        }
        Update: {
          action?: string
          administrator_id?: string | null
          administrator_username?: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          error?: string | null
          id?: string
          org_id?: string | null
          reason?: string
          record_id?: string | null
          record_table?: string | null
          successful?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "platform_admin_audit_administrator_id_fkey"
            columns: ["administrator_id"]
            isOneToOne: false
            referencedRelation: "platform_admin_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admin_rate_limits: {
        Row: {
          attempts: number
          key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          key: string
          window_start?: string
        }
        Update: {
          attempts?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      platform_admin_roles: {
        Row: {
          account_id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          role: string
        }
        Update: {
          account_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_admin_roles_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "platform_admin_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admin_sessions: {
        Row: {
          account_id: string
          created_at: string
          expires_at: string
          last_seen_at: string
          revoked: boolean
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          expires_at: string
          last_seen_at?: string
          revoked?: boolean
          token_hash: string
        }
        Update: {
          account_id?: string
          created_at?: string
          expires_at?: string
          last_seen_at?: string
          revoked?: boolean
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_admin_sessions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "platform_admin_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_organisation_status: {
        Row: {
          account_status: string
          org_id: string
          subscription_plan: string
          subscription_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          org_id: string
          subscription_plan?: string
          subscription_status?: string
          updated_at?: string
        }
        Update: {
          account_status?: string
          org_id?: string
          subscription_plan?: string
          subscription_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_organisation_status_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_user_status: {
        Row: {
          suspended: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          suspended?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          suspended?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          address: string | null
          business_name: string
          contact_name: string
          created_at: string
          currency: string
          email: string | null
          first_name: string
          id: string
          invoice_counter: number
          job_counter: number
          last_name: string
          logo_url: string | null
          phone: string | null
          quote_counter: number
          theme: string
          updated_at: string
          vat_number: string | null
          vat_registered: boolean
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          business_name?: string
          contact_name?: string
          created_at?: string
          currency?: string
          email?: string | null
          first_name?: string
          id: string
          invoice_counter?: number
          job_counter?: number
          last_name?: string
          logo_url?: string | null
          phone?: string | null
          quote_counter?: number
          theme?: string
          updated_at?: string
          vat_number?: string | null
          vat_registered?: boolean
          website?: string | null
        }
        Update: {
          address?: string | null
          business_name?: string
          contact_name?: string
          created_at?: string
          currency?: string
          email?: string | null
          first_name?: string
          id?: string
          invoice_counter?: number
          job_counter?: number
          last_name?: string
          logo_url?: string | null
          phone?: string | null
          quote_counter?: number
          theme?: string
          updated_at?: string
          vat_number?: string | null
          vat_registered?: boolean
          website?: string | null
        }
        Relationships: []
      }
      quotes: {
        Row: {
          created_at: string
          customer_id: string | null
          customer_order_number: string | null
          discount_total: number
          expiry_date: string | null
          finalised_at: string | null
          id: string
          issue_date: string
          job_id: string | null
          line_items: NonNullable<Json>
          logo_version_id: string | null
          notes: string | null
          number: string
          org_id: string | null
          status: Database["public"]["Enums"]["quote_status"]
          subtotal: number
          terms: string | null
          total: number
          updated_at: string
          user_id: string
          vat_total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id?: string | null
          customer_order_number?: string | null
          discount_total?: number
          expiry_date?: string | null
          finalised_at?: string | null
          id?: string
          issue_date?: string
          job_id?: string | null
          line_items?: NonNullable<Json>
          logo_version_id?: string | null
          notes?: string | null
          number: string
          org_id?: string | null
          status?: Database["public"]["Enums"]["quote_status"]
          subtotal?: number
          terms?: string | null
          total?: number
          updated_at?: string
          user_id: string
          vat_total?: number
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          customer_order_number?: string | null
          discount_total?: number
          expiry_date?: string | null
          finalised_at?: string | null
          id?: string
          issue_date?: string
          job_id?: string | null
          line_items?: NonNullable<Json>
          logo_version_id?: string | null
          notes?: string | null
          number?: string
          org_id?: string | null
          status?: Database["public"]["Enums"]["quote_status"]
          subtotal?: number
          terms?: string | null
          total?: number
          updated_at?: string
          user_id?: string
          vat_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "quotes_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_logo_version_id_fkey"
            columns: ["logo_version_id"]
            isOneToOne: false
            referencedRelation: "organisation_logo_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_invoice_credit: {
        Args: { p_invoice_id: string; p_lines: Json; p_reason?: string }
        Returns: Json
      }
      current_org_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_org_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["org_role"]
      }
      generate_job_invoice: {
        Args: {
          p_due_date: string
          p_issue_date: string
          p_job_id: string
          p_notes: string
          p_terms: string
        }
        Returns: Json
      }
      generate_join_code: {
        Args: { p_role?: Database["public"]["Enums"]["org_role"] }
        Returns: Json
      }
      has_org_perm: {
        Args: {
          _category: Database["public"]["Enums"]["perm_category"]
          _need_edit: boolean
        }
        Returns: boolean
      }
      is_org_owner: { Args: Record<PropertyKey, never>; Returns: boolean }
      join_organisation: { Args: { p_code: string }; Returns: Json }
      mark_invoice_paid: {
        Args: { p_invoice_id: string; p_paid_date?: string }
        Returns: Json
      }
      next_org_number: { Args: { p_kind: string }; Returns: string }
      org_members_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          first_name: string
          id: string
          joined_at: string
          last_name: string
          role: Database["public"]["Enums"]["org_role"]
          status: Database["public"]["Enums"]["member_status"]
          user_id: string
          user_number: number
        }[]
      }
      platform_admin_bootstrap: { Args: { p_hash: string }; Returns: undefined }
      platform_admin_change_password: {
        Args: { p_account_id: string; p_hash: string }
        Returns: undefined
      }
      platform_admin_file_referenced: {
        Args: { p_bucket: string; p_path: string }
        Returns: boolean
      }
      platform_admin_list_files: {
        Args: { p_offset: number; p_org: string; p_search: string }
        Returns: Json
      }
      platform_admin_list_records: {
        Args: {
          p_archived: boolean
          p_offset: number
          p_org: string
          p_search: string
          p_table: string
        }
        Returns: Json
      }
      platform_admin_mutate: {
        Args: {
          p_action: string
          p_data: Json
          p_id: string
          p_reason: string
          p_session_hash: string
          p_table: string
        }
        Returns: Json
      }
      platform_admin_override: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      platform_admin_rate_check: {
        Args: { p_key: string; p_limit: number }
        Returns: boolean
      }
      platform_admin_user_dependencies: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      platform_user_active: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      seed_org_permissions: { Args: { _org: string }; Returns: undefined }
      transfer_organisation_ownership: {
        Args: {
          p_confirm_name: string
          p_new_owner_member_id: string
          p_new_role: Database["public"]["Enums"]["org_role"]
          p_outcome: string
        }
        Returns: Json
      }
    }
    Enums: {
      customer_account_type: "cash" | "credit"
      invoice_status: "draft" | "sent" | "paid" | "overdue" | "cancelled"
      job_status: "open" | "invoiced"
      member_status: "active" | "inactive"
      org_role: "business_owner" | "manager" | "employee" | "accountant"
      perm_category:
        | "organisation_details"
        | "user_management"
        | "user_numbers"
        | "join_codes"
        | "customers"
        | "jobs"
        | "work_lines"
        | "documents"
        | "invoices"
        | "quotes"
        | "credit_invoices"
        | "record_payments"
      quote_status: "draft" | "sent" | "accepted" | "declined" | "expired"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      customer_account_type: ["cash", "credit"],
      invoice_status: ["draft", "sent", "paid", "overdue", "cancelled"],
      job_status: ["open", "invoiced"],
      member_status: ["active", "inactive"],
      org_role: ["business_owner", "manager", "employee", "accountant"],
      perm_category: [
        "organisation_details",
        "user_management",
        "user_numbers",
        "join_codes",
        "customers",
        "jobs",
        "work_lines",
        "documents",
        "invoices",
        "quotes",
        "credit_invoices",
        "record_payments",
      ],
      quote_status: ["draft", "sent", "accepted", "declined", "expired"],
    },
  },
} as const
