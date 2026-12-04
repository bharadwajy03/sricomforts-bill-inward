
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "attachments": {
                  Row: {
                    "bucket": string,"compressed_size_kb": number,"created_at": string,"created_by": string | null,"id": string,"mime_type": string,"original_filename": string | null,"original_size_kb": number,"storage_path": string,"updated_at": string,"updated_by": string | null,"was_compressed": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket"?: string,"compressed_size_kb": number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"mime_type": string,"original_filename"?: string | null,"original_size_kb": number,"storage_path": string,"updated_at"?: string,"updated_by"?: string | null,"was_compressed": boolean
                  }
                  Update: {
                    "bucket"?: string,"compressed_size_kb"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"mime_type"?: string,"original_filename"?: string | null,"original_size_kb"?: number,"storage_path"?: string,"updated_at"?: string,"updated_by"?: string | null,"was_compressed"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"attendance_sheets": {
                  Row: {
                    "bill_id": string,"created_at": string,"created_by": string | null,"helpers_count": number,"id": string,"man_days": number,"period_month": string,"project_engineer_id": string | null,"site_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bill_id": string,"created_at"?: string,"created_by"?: string | null,"helpers_count": number,"id"?: string,"man_days": number,"period_month": string,"project_engineer_id"?: string | null,"site_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "bill_id"?: string,"created_at"?: string,"created_by"?: string | null,"helpers_count"?: number,"id"?: string,"man_days"?: number,"period_month"?: string,"project_engineer_id"?: string | null,"site_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_sheets_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: true
      referencedRelation: "bills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_sheets_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: true
      referencedRelation: "v_bill_register"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_sheets_project_engineer_id_fkey"
      columns: ["project_engineer_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_sheets_site_id_fkey"
      columns: ["site_id"]
isOneToOne: false
      referencedRelation: "sites"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_sheets_site_id_fkey"
      columns: ["site_id"]
isOneToOne: false
      referencedRelation: "v_site_summary"
      referencedColumns: ["site_id"]
    }
                  ]
                },"bill_categories": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"name": string,"sort_order": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"bill_status_history": {
                  Row: {
                    "bill_id": string,"changed_at": string,"changed_by": string | null,"from_status": Database["public"]['Enums']["bill_status"] | null,"id": number,"note": string | null,"to_status": Database["public"]['Enums']["bill_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "bill_id": string,"changed_at"?: string,"changed_by"?: string | null,"from_status"?: Database["public"]['Enums']["bill_status"] | null,"id"?: never,"note"?: string | null,"to_status": Database["public"]['Enums']["bill_status"]
                  }
                  Update: {
                    "bill_id"?: string,"changed_at"?: string,"changed_by"?: string | null,"from_status"?: Database["public"]['Enums']["bill_status"] | null,"id"?: never,"note"?: string | null,"to_status"?: Database["public"]['Enums']["bill_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "bill_status_history_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: false
      referencedRelation: "bills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bill_status_history_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: false
      referencedRelation: "v_bill_register"
      referencedColumns: ["id"]
    }
                  ]
                },"bill_types": {
                  Row: {
                    "category_id": string,"created_at": string,"created_by": string | null,"default_settlement_mode": Database["public"]['Enums']["settlement_mode"] | null,"grow_smart_requirement": Database["public"]['Enums']["gs_requirement"],"id": string,"is_active": boolean,"is_attendance": boolean,"name": string,"party_kind": Database["public"]['Enums']["party_kind"],"requires_site": boolean,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"created_at"?: string,"created_by"?: string | null,"default_settlement_mode"?: Database["public"]['Enums']["settlement_mode"] | null,"grow_smart_requirement"?: Database["public"]['Enums']["gs_requirement"],"id"?: string,"is_active"?: boolean,"is_attendance"?: boolean,"name": string,"party_kind"?: Database["public"]['Enums']["party_kind"],"requires_site"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "category_id"?: string,"created_at"?: string,"created_by"?: string | null,"default_settlement_mode"?: Database["public"]['Enums']["settlement_mode"] | null,"grow_smart_requirement"?: Database["public"]['Enums']["gs_requirement"],"id"?: string,"is_active"?: boolean,"is_attendance"?: boolean,"name"?: string,"party_kind"?: Database["public"]['Enums']["party_kind"],"requires_site"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "bill_types_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "bill_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"bills": {
                  Row: {
                    "amount": number,"applicable_to": Database["public"]['Enums']["applicable_to"],"approved_at": string | null,"approved_by": string | null,"attachment_id": string | null,"bill_date": string,"bill_no": string | null,"bill_type_id": string,"contractor_id": string | null,"created_at": string,"created_by": string | null,"driver_id": string | null,"grow_smart_no": string | null,"id": string,"inward_at": string,"inward_no": string,"is_split": boolean,"matched_at": string | null,"matched_by": string | null,"party_name": string | null,"payment_reference": string | null,"remarks": string | null,"settled_on": string | null,"settlement_id": string | null,"settlement_mode": Database["public"]['Enums']["settlement_mode"],"site_id": string | null,"staff_id": string | null,"status": Database["public"]['Enums']["bill_status"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"applicable_to": Database["public"]['Enums']["applicable_to"],"approved_at"?: string | null,"approved_by"?: string | null,"attachment_id"?: string | null,"bill_date": string,"bill_no"?: string | null,"bill_type_id": string,"contractor_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"driver_id"?: string | null,"grow_smart_no"?: string | null,"id"?: string,"inward_at"?: string,"inward_no": string,"is_split"?: boolean,"matched_at"?: string | null,"matched_by"?: string | null,"party_name"?: string | null,"payment_reference"?: string | null,"remarks"?: string | null,"settled_on"?: string | null,"settlement_id"?: string | null,"settlement_mode": Database["public"]['Enums']["settlement_mode"],"site_id"?: string | null,"staff_id"?: string | null,"status"?: Database["public"]['Enums']["bill_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"applicable_to"?: Database["public"]['Enums']["applicable_to"],"approved_at"?: string | null,"approved_by"?: string | null,"attachment_id"?: string | null,"bill_date"?: string,"bill_no"?: string | null,"bill_type_id"?: string,"contractor_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"driver_id"?: string | null,"grow_smart_no"?: string | null,"id"?: string,"inward_at"?: string,"inward_no"?: string,"is_split"?: boolean,"matched_at"?: string | null,"matched_by"?: string | null,"party_name"?: string | null,"payment_reference"?: string | null,"remarks"?: string | null,"settled_on"?: string | null,"settlement_id"?: string | null,"settlement_mode"?: Database["public"]['Enums']["settlement_mode"],"site_id"?: string | null,"staff_id"?: string | null,"status"?: Database["public"]['Enums']["bill_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "bills_attachment_id_fkey"
      columns: ["attachment_id"]
isOneToOne: false
      referencedRelation: "attachments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_bill_type_id_fkey"
      columns: ["bill_type_id"]
isOneToOne: false
      referencedRelation: "bill_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_bill_type_id_fkey"
      columns: ["bill_type_id"]
isOneToOne: false
      referencedRelation: "v_site_summary"
      referencedColumns: ["bill_type_id"]
    },{
      foreignKeyName: "bills_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_driver_id_fkey"
      columns: ["driver_id"]
isOneToOne: false
      referencedRelation: "drivers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_settlement_id_fkey"
      columns: ["settlement_id"]
isOneToOne: false
      referencedRelation: "settlements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_settlement_id_fkey"
      columns: ["settlement_id"]
isOneToOne: false
      referencedRelation: "v_settlements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_site_id_fkey"
      columns: ["site_id"]
isOneToOne: false
      referencedRelation: "sites"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_site_id_fkey"
      columns: ["site_id"]
isOneToOne: false
      referencedRelation: "v_site_summary"
      referencedColumns: ["site_id"]
    },{
      foreignKeyName: "bills_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"contractors": {
                  Row: {
                    "contact_person": string | null,"created_at": string,"created_by": string | null,"credit_terms_days": number | null,"gstin": string | null,"id": string,"is_active": boolean,"name": string,"phone": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_person"?: string | null,"created_at"?: string,"created_by"?: string | null,"credit_terms_days"?: number | null,"gstin"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"phone"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "contact_person"?: string | null,"created_at"?: string,"created_by"?: string | null,"credit_terms_days"?: number | null,"gstin"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"phone"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"drivers": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"name": string,"phone": string | null,"rate_amount": number | null,"settlement_type": Database["public"]['Enums']["driver_settlement_type"],"updated_at": string,"updated_by": string | null,"vehicle_number": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"phone"?: string | null,"rate_amount"?: number | null,"settlement_type": Database["public"]['Enums']["driver_settlement_type"],"updated_at"?: string,"updated_by"?: string | null,"vehicle_number"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"phone"?: string | null,"rate_amount"?: number | null,"settlement_type"?: Database["public"]['Enums']["driver_settlement_type"],"updated_at"?: string,"updated_by"?: string | null,"vehicle_number"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"inward_counters": {
                  Row: {
                    "last_no": number,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "last_no"?: number,"year": number
                  }
                  Update: {
                    "last_no"?: number,"year"?: number
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string,"id": string,"is_active": boolean,"role": Database["public"]['Enums']["app_role"],"updated_at": string,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string,"id": string,"is_active"?: boolean,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"username": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string,"id"?: string,"is_active"?: boolean,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"username"?: string
                  }
                  Relationships: [
                    
                  ]
                },"settlements": {
                  Row: {
                    "contractor_id": string | null,"created_at": string,"created_by": string | null,"driver_id": string | null,"id": string,"notes": string | null,"paid_on": string,"payment_reference": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "contractor_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"driver_id"?: string | null,"id"?: string,"notes"?: string | null,"paid_on": string,"payment_reference": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "contractor_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"driver_id"?: string | null,"id"?: string,"notes"?: string | null,"paid_on"?: string,"payment_reference"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "settlements_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_driver_id_fkey"
      columns: ["driver_id"]
isOneToOne: false
      referencedRelation: "drivers"
      referencedColumns: ["id"]
    }
                  ]
                },"sites": {
                  Row: {
                    "client_name": string,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"location": string | null,"name": string,"project_engineer_id": string | null,"status": Database["public"]['Enums']["site_status"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_name": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"location"?: string | null,"name": string,"project_engineer_id"?: string | null,"status"?: Database["public"]['Enums']["site_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "client_name"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"location"?: string | null,"name"?: string,"project_engineer_id"?: string | null,"status"?: Database["public"]['Enums']["site_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sites_project_engineer_id_fkey"
      columns: ["project_engineer_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"staff": {
                  Row: {
                    "created_at": string,"created_by": string | null,"employee_id": string,"id": string,"is_active": boolean,"name": string,"phone": string | null,"role": Database["public"]['Enums']["staff_role"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"employee_id": string,"id"?: string,"is_active"?: boolean,"name": string,"phone"?: string | null,"role": Database["public"]['Enums']["staff_role"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"employee_id"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"phone"?: string | null,"role"?: Database["public"]['Enums']["staff_role"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "v_bill_register": {
                  Row: {
                    "amount": number,"applicable_to": Database["public"]['Enums']["applicable_to"],"approved_at": string | null,"attachment_id": string | null,"attachment_mime_type": string | null,"attachment_path": string | null,"attachment_size_kb": number | null,"bill_date": string,"bill_no": string | null,"bill_type_id": string,"bill_type_name": string,"category_id": string,"category_name": string,"contractor_id": string | null,"created_at": string,"created_by": string | null,"driver_id": string | null,"grow_smart_no": string | null,"id": string,"inward_at": string,"inward_date": string | null,"inward_no": string,"is_attendance": boolean,"is_split": boolean,"matched_at": string | null,"party_id": string | null,"party_kind": Database["public"]['Enums']["party_kind"] | null,"party_name": string | null,"payment_reference": string | null,"remarks": string | null,"settled_on": string | null,"settlement_id": string | null,"settlement_mode": Database["public"]['Enums']["settlement_mode"],"site_id": string | null,"site_name": string | null,"staff_id": string | null,"status": Database["public"]['Enums']["bill_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "bill_types_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "bill_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_attachment_id_fkey"
      columns: ["attachment_id"]
isOneToOne: false
      referencedRelation: "attachments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_bill_type_id_fkey"
      columns: ["bill_type_id"]
isOneToOne: false
      referencedRelation: "bill_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_bill_type_id_fkey"
      columns: ["bill_type_id"]
isOneToOne: false
      referencedRelation: "v_site_summary"
      referencedColumns: ["bill_type_id"]
    },{
      foreignKeyName: "bills_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_driver_id_fkey"
      columns: ["driver_id"]
isOneToOne: false
      referencedRelation: "drivers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_settlement_id_fkey"
      columns: ["settlement_id"]
isOneToOne: false
      referencedRelation: "settlements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_settlement_id_fkey"
      columns: ["settlement_id"]
isOneToOne: false
      referencedRelation: "v_settlements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_site_id_fkey"
      columns: ["site_id"]
isOneToOne: false
      referencedRelation: "sites"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_site_id_fkey"
      columns: ["site_id"]
isOneToOne: false
      referencedRelation: "v_site_summary"
      referencedColumns: ["site_id"]
    },{
      foreignKeyName: "bills_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"v_party_ledger": {
                  Row: {
                    "bill_count": number | null,"credit_terms_days": number | null,"is_active": boolean | null,"oldest_unpaid_bill_date": string | null,"outstanding": number | null,"party_id": string | null,"party_kind": Database["public"]['Enums']["party_kind"] | null,"party_name": string | null,"phone": string | null,"total_billed": number | null,"total_paid": number | null,"unpaid_count": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_settlements": {
                  Row: {
                    "bill_count": number | null,"created_at": string,"created_by": string | null,"id": string,"notes": string | null,"paid_on": string,"party_id": string | null,"party_kind": Database["public"]['Enums']["party_kind"] | null,"party_name": string | null,"payment_reference": string,"total_amount": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_site_summary": {
                  Row: {
                    "bill_count": number | null,"bill_type_id": string,"bill_type_name": string,"client_name": string,"last_inward_at": string | null,"site_id": string,"site_name": string,"site_status": Database["public"]['Enums']["site_status"],"total_amount": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_storage_stats": {
                  Row: {
                    "compressed_count": number | null,"file_count": number | null,"original_kb": number | null,"saved_kb": number | null,"saved_pct": number | null,"stored_kb": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "admin_create_user":
{ Args: { "p_full_name": string,"p_password": string,"p_role": Database["public"]['Enums']["app_role"],"p_username": string }; Returns: string
                           },
"admin_set_password":
{ Args: { "p_password": string,"p_user_id": string }; Returns: undefined
                           },
"attendance_tracker":
{ Args: { "p_month": string }; Returns: {
              "amount": number,"attachment_path": string,"attendance_id": string,"bill_id": string,"bill_status": Database["public"]['Enums']["bill_status"],"client_name": string,"helpers_count": number,"inward_at": string,"inward_no": string,"man_days": number,"project_engineer_id": string,"project_engineer_name": string,"received": boolean,"site_id": string,"site_name": string
            }[]
                           },
"check_portal_password":
{ Args: { "p_password": string }; Returns: undefined
                           },
"is_active_user":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"record_attendance_sheet":
{ Args: { "p_amount": number,"p_attachment_id"?: string,"p_bill_date": string,"p_grow_smart_no"?: string,"p_helpers_count": number,"p_man_days": number,"p_period_month": string,"p_remarks"?: string,"p_settlement_mode"?: Database["public"]['Enums']["settlement_mode"],"p_site_id": string,"p_submitted_by"?: string }; Returns: string
                           },
"search_bills":
{ Args: { "p_bill_type"?: string,"p_category"?: string,"p_from"?: string,"p_gs"?: string,"p_party_id"?: string,"p_party_kind"?: Database["public"]['Enums']["party_kind"],"p_party_name"?: string,"p_q"?: string,"p_settlement"?: Database["public"]['Enums']["settlement_mode"],"p_site"?: string,"p_status"?: Database["public"]['Enums']["bill_status"],"p_to"?: string }; Returns: {
              "amount": number,
"applicable_to": Database["public"]['Enums']["applicable_to"],
"approved_at": string | null,
"attachment_id": string | null,
"attachment_mime_type": string | null,
"attachment_path": string | null,
"attachment_size_kb": number | null,
"bill_date": string,
"bill_no": string | null,
"bill_type_id": string,
"bill_type_name": string,
"category_id": string,
"category_name": string,
"contractor_id": string | null,
"created_at": string,
"created_by": string | null,
"driver_id": string | null,
"grow_smart_no": string | null,
"id": string,
"inward_at": string,
"inward_date": string | null,
"inward_no": string,
"is_attendance": boolean,
"is_split": boolean,
"matched_at": string | null,
"party_id": string | null,
"party_kind": Database["public"]['Enums']["party_kind"] | null,
"party_name": string | null,
"payment_reference": string | null,
"remarks": string | null,
"settled_on": string | null,
"settlement_id": string | null,
"settlement_mode": Database["public"]['Enums']["settlement_mode"],
"site_id": string | null,
"site_name": string | null,
"staff_id": string | null,
"status": Database["public"]['Enums']["bill_status"],
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "v_bill_register"
        isOneToOne: false
        isSetofReturn: true
      } },
"search_bills_totals":
{ Args: { "p_bill_type"?: string,"p_category"?: string,"p_from"?: string,"p_gs"?: string,"p_party_id"?: string,"p_party_kind"?: Database["public"]['Enums']["party_kind"],"p_party_name"?: string,"p_q"?: string,"p_settlement"?: Database["public"]['Enums']["settlement_mode"],"p_site"?: string,"p_status"?: Database["public"]['Enums']["bill_status"],"p_to"?: string }; Returns: {
              "bill_count": number,"total_amount": number,"unsettled_amount": number
            }[]
                           },
"settle_bills":
{ Args: { "p_bill_ids": (string)[],"p_notes"?: string,"p_paid_on": string,"p_reference": string }; Returns: string
                           },
"user_display_names":
{ Args: { "p_ids": (string)[] }; Returns: {
              "full_name": string,"id": string
            }[]
                           }
          }
          Enums: {
            "app_role": "admin"|"clerk","applicable_to": "office"|"site","bill_status": "inwarded"|"matched_grow_smart"|"approved_for_payment"|"settled","driver_settlement_type": "per_trip"|"per_day"|"monthly","gs_requirement": "optional"|"mandatory","party_kind": "staff"|"contractor"|"driver"|"utility"|"none","settlement_mode": "credit_pay_later"|"engineer_reimbursement"|"office_cash_upi"|"monthly_settlement","site_status": "active"|"completed","staff_role": "site_engineer"|"project_engineer"|"office_staff"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_role": ["admin", "clerk"],"applicable_to": ["office", "site"],"bill_status": ["inwarded", "matched_grow_smart", "approved_for_payment", "settled"],"driver_settlement_type": ["per_trip", "per_day", "monthly"],"gs_requirement": ["optional", "mandatory"],"party_kind": ["staff", "contractor", "driver", "utility", "none"],"settlement_mode": ["credit_pay_later", "engineer_reimbursement", "office_cash_upi", "monthly_settlement"],"site_status": ["active", "completed"],"staff_role": ["site_engineer", "project_engineer", "office_staff"]
          }
        }
} as const
