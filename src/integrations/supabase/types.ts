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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      anamnesis_responses: {
        Row: {
          answers: NonNullable<Json>
          appointment_id: string | null
          branch_id: string
          client_id: string
          created_at: string
          created_by: string | null
          id: string
          previous_id: string | null
          professional_id: string | null
          questions: NonNullable<Json>
          template_id: string
          template_name: string
          tenant_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          appointment_id?: string | null
          branch_id: string
          client_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          previous_id?: string | null
          professional_id?: string | null
          questions?: NonNullable<Json>
          template_id: string
          template_name?: string
          tenant_id: string
          version?: number
        }
        Update: {
          answers?: NonNullable<Json>
          appointment_id?: string | null
          branch_id?: string
          client_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          previous_id?: string | null
          professional_id?: string | null
          questions?: NonNullable<Json>
          template_id?: string
          template_name?: string
          tenant_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "anamnesis_responses_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "anamnesis_responses_previous_id_fkey"
            columns: ["previous_id"]
            isOneToOne: false
            referencedRelation: "anamnesis_responses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "anamnesis_responses_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "anamnesis_responses_tenant_id_client_id_fkey"
            columns: ["tenant_id", "client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "anamnesis_responses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "anamnesis_responses_tenant_id_template_id_fkey"
            columns: ["tenant_id", "template_id"]
            isOneToOne: false
            referencedRelation: "anamnesis_templates"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      anamnesis_templates: {
        Row: {
          active: boolean
          created_at: string
          description: string
          id: string
          name: string
          questions: NonNullable<Json>
          specialty: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string
          id?: string
          name: string
          questions?: NonNullable<Json>
          specialty?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string
          id?: string
          name?: string
          questions?: NonNullable<Json>
          specialty?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "anamnesis_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      animals: {
        Row: {
          active: boolean
          approximate_age: string
          birth_date: string | null
          branch_id: string
          breed: string
          client_id: string
          created_at: string
          id: string
          name: string
          notes: string
          sex: string
          species: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          approximate_age?: string
          birth_date?: string | null
          branch_id: string
          breed?: string
          client_id: string
          created_at?: string
          id?: string
          name: string
          notes?: string
          sex?: string
          species: string
          tenant_id: string
        }
        Update: {
          active?: boolean
          approximate_age?: string
          birth_date?: string | null
          branch_id?: string
          breed?: string
          client_id?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string
          sex?: string
          species?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "animals_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "animals_tenant_id_client_id_fkey"
            columns: ["tenant_id", "client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "animals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      appointment_products: {
        Row: {
          appointment_id: string
          branch_id: string
          commission_percent: number
          created_at: string
          created_by: string | null
          id: string
          product_id: string
          product_name: string
          professional_id: string
          quantity: number
          tenant_id: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          branch_id: string
          commission_percent?: number
          created_at?: string
          created_by?: string | null
          id?: string
          product_id: string
          product_name?: string
          professional_id: string
          quantity?: number
          tenant_id: string
          unit_price?: number
        }
        Update: {
          appointment_id?: string
          branch_id?: string
          commission_percent?: number
          created_at?: string
          created_by?: string | null
          id?: string
          product_id?: string
          product_name?: string
          professional_id?: string
          quantity?: number
          tenant_id?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "appointment_products_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_products_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_products_tenant_id_product_id_fkey"
            columns: ["tenant_id", "product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      appointment_series: {
        Row: {
          branch_id: string
          created_at: string
          created_by: string | null
          frequency: string
          id: string
          sessions: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          created_by?: string | null
          frequency: string
          id?: string
          sessions: number
          tenant_id: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          created_by?: string | null
          frequency?: string
          id?: string
          sessions?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_series_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "appointment_series_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          animal_id: string | null
          branch_id: string
          client_id: string
          client_name: string
          commission_percent: number
          created_at: string
          duration_minutes: number
          ends_at: string
          id: string
          notes: string
          price: number
          professional_id: string
          professional_name: string
          room: string
          series_id: string | null
          series_index: number | null
          service_id: string
          service_name: string
          starts_at: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          animal_id?: string | null
          branch_id: string
          client_id: string
          client_name?: string
          commission_percent?: number
          created_at?: string
          duration_minutes: number
          ends_at: string
          id?: string
          notes?: string
          price?: number
          professional_id: string
          professional_name?: string
          room?: string
          series_id?: string | null
          series_index?: number | null
          service_id: string
          service_name?: string
          starts_at: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          animal_id?: string | null
          branch_id?: string
          client_id?: string
          client_name?: string
          commission_percent?: number
          created_at?: string
          duration_minutes?: number
          ends_at?: string
          id?: string
          notes?: string
          price?: number
          professional_id?: string
          professional_name?: string
          room?: string
          series_id?: string | null
          series_index?: number | null
          service_id?: string
          service_name?: string
          starts_at?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_animal"
            columns: ["tenant_id", "animal_id"]
            isOneToOne: false
            referencedRelation: "animals"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "appointments_series_fk"
            columns: ["tenant_id", "series_id"]
            isOneToOne: false
            referencedRelation: "appointment_series"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "appointments_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "appointments_tenant_id_client_id_fkey"
            columns: ["tenant_id", "client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "appointments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_tenant_id_professional_id_fkey"
            columns: ["tenant_id", "professional_id"]
            isOneToOne: false
            referencedRelation: "professionals"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "appointments_tenant_id_service_id_fkey"
            columns: ["tenant_id", "service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          changes: NonNullable<Json>
          created_at: string
          entity: string
          id: string
          record_id: string | null
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          entity: string
          id?: string
          record_id?: string | null
          tenant_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          entity?: string
          id?: string
          record_id?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      branch_weekly_hours: {
        Row: {
          branch_id: string
          ends_at: string
          id: string
          starts_at: string
          tenant_id: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          ends_at: string
          id?: string
          starts_at: string
          tenant_id: string
          weekday: number
        }
        Update: {
          branch_id?: string
          ends_at?: string
          id?: string
          starts_at?: string
          tenant_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "branch_weekly_hours_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      branches: {
        Row: {
          active: boolean
          address: string
          created_at: string
          id: string
          identifier: string
          name: string
          notes: string
          opening_hours: string
          phone: string
          responsible_name: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: string
          created_at?: string
          id?: string
          identifier?: string
          name: string
          notes?: string
          opening_hours?: string
          phone?: string
          responsible_name?: string
          tenant_id: string
        }
        Update: {
          active?: boolean
          address?: string
          created_at?: string
          id?: string
          identifier?: string
          name?: string
          notes?: string
          opening_hours?: string
          phone?: string
          responsible_name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "branches_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      client_consents: {
        Row: {
          branch_id: string | null
          client_id: string
          id: string
          method: string
          notes: string
          recorded_at: string
          recorded_by: string | null
          status: string
          tenant_id: string
          term_body: string
          term_id: string
          term_key: string
          term_title: string
          term_version: number
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          client_id: string
          id?: string
          method: string
          notes?: string
          recorded_at?: string
          recorded_by?: string | null
          status: string
          tenant_id: string
          term_body?: string
          term_id: string
          term_key: string
          term_title?: string
          term_version?: number
        }
        Update: {
          branch_id?: string | null
          client_id?: string
          id?: string
          method?: string
          notes?: string
          recorded_at?: string
          recorded_by?: string | null
          status?: string
          tenant_id?: string
          term_body?: string
          term_id?: string
          term_key?: string
          term_title?: string
          term_version?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_consents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_consents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_consents_tenant_id_term_id_fkey"
            columns: ["tenant_id", "term_id"]
            isOneToOne: false
            referencedRelation: "consent_terms"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      clients: {
        Row: {
          archived: boolean
          birthday: string | null
          branch_id: string | null
          created_at: string
          email: string
          id: string
          name: string
          notes: string
          phone: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          birthday?: string | null
          branch_id?: string | null
          created_at?: string
          email?: string
          id?: string
          name: string
          notes?: string
          phone: string
          tenant_id: string
        }
        Update: {
          archived?: boolean
          birthday?: string | null
          branch_id?: string | null
          created_at?: string
          email?: string
          id?: string
          name?: string
          notes?: string
          phone?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "clients_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      clinical_documents: {
        Row: {
          branch_id: string
          category: string
          client_id: string
          created_at: string
          created_by: string | null
          id: string
          mime_type: string
          name: string
          size_bytes: number
          storage_path: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          category?: string
          client_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          mime_type: string
          name: string
          size_bytes: number
          storage_path: string
          tenant_id: string
        }
        Update: {
          branch_id?: string
          category?: string
          client_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          mime_type?: string
          name?: string
          size_bytes?: number
          storage_path?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clinical_documents_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "clinical_documents_tenant_id_client_id_fkey"
            columns: ["tenant_id", "client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "clinical_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      clinical_entries: {
        Row: {
          branch_id: string
          client_id: string
          created_at: string
          created_by: string | null
          description: string
          entry_date: string
          id: string
          kind: string
          notes: string
          professional_id: string | null
          session_number: number | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          client_id: string
          created_at?: string
          created_by?: string | null
          description: string
          entry_date?: string
          id?: string
          kind?: string
          notes?: string
          professional_id?: string | null
          session_number?: number | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          branch_id?: string
          client_id?: string
          created_at?: string
          created_by?: string | null
          description?: string
          entry_date?: string
          id?: string
          kind?: string
          notes?: string
          professional_id?: string | null
          session_number?: number | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clinical_entries_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "clinical_entries_tenant_id_client_id_fkey"
            columns: ["tenant_id", "client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "clinical_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clinical_entries_tenant_id_professional_id_fkey"
            columns: ["tenant_id", "professional_id"]
            isOneToOne: false
            referencedRelation: "professionals"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      commercial_packages: {
        Row: {
          active: boolean
          created_at: string
          description: string
          id: string
          modules: string[]
          monthly_amount: number
          name: string
          setup_amount: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string
          id?: string
          modules?: string[]
          monthly_amount?: number
          name: string
          setup_amount?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string
          id?: string
          modules?: string[]
          monthly_amount?: number
          name?: string
          setup_amount?: number
        }
        Relationships: []
      }
      consent_terms: {
        Row: {
          active: boolean
          body: string
          created_at: string
          created_by: string | null
          id: string
          tenant_id: string
          term_key: string
          title: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          tenant_id: string
          term_key?: string
          title: string
          version?: number
        }
        Update: {
          active?: boolean
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          tenant_id?: string
          term_key?: string
          title?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "consent_terms_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_accounts: {
        Row: {
          contact: string
          created_at: string
          document: string
          id: string
          kind: string
          name: string
          notes: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          contact?: string
          created_at?: string
          document?: string
          id?: string
          kind?: string
          name: string
          notes?: string
          tenant_id: string
        }
        Update: {
          contact?: string
          created_at?: string
          document?: string
          id?: string
          kind?: string
          name?: string
          notes?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_accounts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_entries: {
        Row: {
          account_id: string | null
          amount: number
          branch_id: string
          category: string
          created_at: string
          created_by: string | null
          description: string
          due_date: string
          id: string
          kind: string
          paid_at: string | null
          payment_method: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount: number
          branch_id: string
          category?: string
          created_at?: string
          created_by?: string | null
          description: string
          due_date: string
          id?: string
          kind: string
          paid_at?: string | null
          payment_method?: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          amount?: number
          branch_id?: string
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string
          due_date?: string
          id?: string
          kind?: string
          paid_at?: string | null
          payment_method?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_entries_tenant_id_account_id_fkey"
            columns: ["tenant_id", "account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "financial_entries_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "financial_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          revoked_at: string | null
          role: string
          tenant_id: string
          token_hash: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          revoked_at?: string | null
          role: string
          tenant_id: string
          token_hash: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          revoked_at?: string | null
          role?: string
          tenant_id?: string
          token_hash?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invitations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      modules: {
        Row: {
          category: string
          key: string
          name: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          key: string
          name: string
        }
        Update: {
          category?: string
          key?: string
          name?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          active: boolean
          branch_id: string
          commission_percent: number
          created_at: string
          description: string
          id: string
          name: string
          price: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          branch_id: string
          commission_percent?: number
          created_at?: string
          description?: string
          id?: string
          name: string
          price?: number
          tenant_id: string
        }
        Update: {
          active?: boolean
          branch_id?: string
          commission_percent?: number
          created_at?: string
          description?: string
          id?: string
          name?: string
          price?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "products_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      professional_schedules: {
        Row: {
          branch_id: string
          ends_at: string
          id: string
          professional_id: string
          starts_at: string
          tenant_id: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          ends_at: string
          id?: string
          professional_id: string
          starts_at: string
          tenant_id: string
          weekday: number
        }
        Update: {
          branch_id?: string
          ends_at?: string
          id?: string
          professional_id?: string
          starts_at?: string
          tenant_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "professional_schedules_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "professional_schedules_tenant_id_professional_id_fkey"
            columns: ["tenant_id", "professional_id"]
            isOneToOne: false
            referencedRelation: "professionals"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      professionals: {
        Row: {
          active: boolean
          average_minutes: number
          branch_id: string
          created_at: string
          default_room: string
          email: string
          id: string
          name: string
          notes: string
          phone: string
          specialty: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          average_minutes?: number
          branch_id: string
          created_at?: string
          default_room?: string
          email?: string
          id?: string
          name: string
          notes?: string
          phone?: string
          specialty?: string
          tenant_id: string
        }
        Update: {
          active?: boolean
          average_minutes?: number
          branch_id?: string
          created_at?: string
          default_room?: string
          email?: string
          id?: string
          name?: string
          notes?: string
          phone?: string
          specialty?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "professionals_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "professionals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string
          id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id?: string
        }
        Relationships: []
      }
      services: {
        Row: {
          active: boolean
          branch_id: string
          commission_percent: number
          created_at: string
          description: string
          duration_minutes: number
          id: string
          name: string
          price: number
          specialty: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          branch_id: string
          commission_percent?: number
          created_at?: string
          description?: string
          duration_minutes: number
          id?: string
          name: string
          price?: number
          specialty?: string
          tenant_id: string
        }
        Update: {
          active?: boolean
          branch_id?: string
          commission_percent?: number
          created_at?: string
          description?: string
          duration_minutes?: number
          id?: string
          name?: string
          price?: number
          specialty?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "services_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "services_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_modules: {
        Row: {
          enabled: boolean
          module_key: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          module_key: string
          tenant_id: string
        }
        Update: {
          enabled?: boolean
          module_key?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_modules_module_key_fkey"
            columns: ["module_key"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "tenant_modules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_users: {
        Row: {
          active: boolean
          created_at: string
          id: string
          role: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          role: string
          tenant_id: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          role?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          contract_date: string
          created_at: string
          document: string
          due_day: number
          email: string
          id: string
          logo_path: string | null
          monthly_amount: number
          name: string
          notes: string
          phone: string
          responsible_name: string
          segment: string
          setup_amount: number
          status: string
        }
        ComputedFields: never
        Insert: {
          contract_date?: string
          created_at?: string
          document?: string
          due_day?: number
          email: string
          id?: string
          logo_path?: string | null
          monthly_amount?: number
          name: string
          notes?: string
          phone?: string
          responsible_name: string
          segment?: string
          setup_amount?: number
          status?: string
        }
        Update: {
          contract_date?: string
          created_at?: string
          document?: string
          due_day?: number
          email?: string
          id?: string
          logo_path?: string | null
          monthly_amount?: number
          name?: string
          notes?: string
          phone?: string
          responsible_name?: string
          segment?: string
          setup_amount?: number
          status?: string
        }
        Relationships: []
      }
      user_permissions: {
        Row: {
          action: string
          allowed: boolean
          branch_id: string | null
          id: string
          module_key: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          allowed?: boolean
          branch_id?: string | null
          id?: string
          module_key: string
          tenant_id: string
          user_id: string
        }
        Update: {
          action?: string
          allowed?: boolean
          branch_id?: string | null
          id?: string
          module_key?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_permissions_module_key_fkey"
            columns: ["module_key"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "user_permissions_tenant_id_branch_id_fkey"
            columns: ["tenant_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "user_permissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_permissions_tenant_id_user_id_fkey"
            columns: ["tenant_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tenant_users"
            referencedColumns: ["tenant_id", "user_id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          onboarding_step: number
          theme: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          onboarding_step?: number
          theme?: string
          user_id: string
        }
        Update: {
          onboarding_step?: number
          theme?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: string
          user_id: string
        }
        Update: {
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invitation: { Args: { token: string }; Returns: string }
      agenda_resources: { Args: { b: string; t: string }; Returns: Json }
      can_access: {
        Args: { a: string; b?: string; m: string; t: string }
        Returns: boolean
      }
      can_manage_team_member: {
        Args: { t: string; u: string }
        Returns: boolean
      }
      clinical_any: { Args: { a: string; t: string }; Returns: boolean }
      clinical_file_access: {
        Args: { action: string; path: string }
        Returns: boolean
      }
      clinical_people: { Args: { t: string }; Returns: Json }
      create_professional: {
        Args: { record: Json; schedules: Json; t: string }
        Returns: string
      }
      finance_history: {
        Args: { e: string; t: string }
        Returns: {
          action: string
          actor_name: string
          changes: Json
          created_at: string
        }[]
      }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_tenant_manager: { Args: { t: string }; Returns: boolean }
      is_tenant_member: { Args: { t: string }; Returns: boolean }
      log_clinical_view: { Args: { c: string; t: string }; Returns: undefined }
      professional_access: {
        Args: { a: string; p: string; t: string }
        Returns: boolean
      }
      record_session_access: { Args: { event?: string }; Returns: undefined }
      replace_branch_hours: {
        Args: { b: string; hours: Json; t: string }
        Returns: undefined
      }
      sale_products: {
        Args: { b: string; t: string }
        Returns: {
          commission_percent: number
          id: string
          name: string
          price: number
        }[]
      }
      save_professional: {
        Args: { p: string; record: Json; schedules: Json; t: string }
        Returns: string
      }
      save_team_member: {
        Args: {
          new_active: boolean
          new_role: string
          permissions: Json
          t: string
          u: string
        }
        Returns: undefined
      }
      schedule_recurrence: {
        Args: {
          base: Json
          dry_run: boolean
          frequency: string
          starts: string[]
          t: string
        }
        Returns: Json
      }
      series_summary: { Args: { s: string; t: string }; Returns: Json }
      set_own_clinical_access: {
        Args: { allowed: boolean; t: string }
        Returns: undefined
      }
      set_tenant_logo: { Args: { path: string; t: string }; Returns: undefined }
      team_directory: {
        Args: { t: string }
        Returns: {
          display_name: string
          email: string
          user_id: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
