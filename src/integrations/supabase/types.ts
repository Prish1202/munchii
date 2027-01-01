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
      city_interests: {
        Row: {
          area_label: string | null
          category: string
          city: string
          created_at: string
          id: string
          latitude: number | null
          longitude: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          area_label?: string | null
          category?: string
          city: string
          created_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          user_id: string
        }
        Update: {
          area_label?: string | null
          category?: string
          city?: string
          created_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          user_id?: string
        }
        Relationships: []
      }
      coin_lot_consumptions: {
        Row: {
          coins: number
          created_at: string
          id: string
          lot_id: string
          transaction_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          coins: number
          created_at?: string
          id?: string
          lot_id: string
          transaction_id: string
          user_id: string
        }
        Update: {
          coins?: number
          created_at?: string
          id?: string
          lot_id?: string
          transaction_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_lot_consumptions_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "coin_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_lot_consumptions_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "coin_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      coin_lots: {
        Row: {
          created_at: string
          id: string
          is_legacy: boolean
          origin_transaction_id: string | null
          original_coins: number
          owner_id: string
          remaining_coins: number
          restaurant_id: string | null
          source_transaction_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_legacy?: boolean
          origin_transaction_id?: string | null
          original_coins: number
          owner_id: string
          remaining_coins: number
          restaurant_id?: string | null
          source_transaction_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_legacy?: boolean
          origin_transaction_id?: string | null
          original_coins?: number
          owner_id?: string
          remaining_coins?: number
          restaurant_id?: string | null
          source_transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_lots_origin_transaction_id_fkey"
            columns: ["origin_transaction_id"]
            isOneToOne: false
            referencedRelation: "coin_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_lots_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_lots_source_transaction_id_fkey"
            columns: ["source_transaction_id"]
            isOneToOne: true
            referencedRelation: "coin_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      coin_program_settings: {
        Row: {
          created_at: string
          cross_outlet_coin_value: number
          food_reward_rate: number
          grocery_merchant_funding_percent: number | null
          grocery_reward_rate: number
          id: boolean
          redemption_cap_percent: number
          same_outlet_coin_value: number
          transfer_daily_limit: number
          transfer_hourly_count: number
          transfer_max_coins: number
          transfer_min_coins: number
          transfer_monthly_limit: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cross_outlet_coin_value?: number
          food_reward_rate?: number
          grocery_merchant_funding_percent?: number | null
          grocery_reward_rate?: number
          id?: boolean
          redemption_cap_percent?: number
          same_outlet_coin_value?: number
          transfer_daily_limit?: number
          transfer_hourly_count?: number
          transfer_max_coins?: number
          transfer_min_coins?: number
          transfer_monthly_limit?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          cross_outlet_coin_value?: number
          food_reward_rate?: number
          grocery_merchant_funding_percent?: number | null
          grocery_reward_rate?: number
          id?: boolean
          redemption_cap_percent?: number
          same_outlet_coin_value?: number
          transfer_daily_limit?: number
          transfer_hourly_count?: number
          transfer_max_coins?: number
          transfer_min_coins?: number
          transfer_monthly_limit?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      coin_transactions: {
        Row: {
          coins: number
          created_at: string
          direction: string
          funding_source: string | null
          id: string
          idempotency_key: string | null
          metadata: NonNullable<Json>
          order_id: string | null
          related_transaction_id: string | null
          restaurant_id: string | null
          transfer_id: string | null
          type: Database["public"]["Enums"]["coin_type"]
          user_id: string
          value_amount: number | null
        }
        ComputedFields: never
        Insert: {
          coins: number
          created_at?: string
          direction?: string
          funding_source?: string | null
          id?: string
          idempotency_key?: string | null
          metadata?: NonNullable<Json>
          order_id?: string | null
          related_transaction_id?: string | null
          restaurant_id?: string | null
          transfer_id?: string | null
          type: Database["public"]["Enums"]["coin_type"]
          user_id: string
          value_amount?: number | null
        }
        Update: {
          coins?: number
          created_at?: string
          direction?: string
          funding_source?: string | null
          id?: string
          idempotency_key?: string | null
          metadata?: NonNullable<Json>
          order_id?: string | null
          related_transaction_id?: string | null
          restaurant_id?: string | null
          transfer_id?: string | null
          type?: Database["public"]["Enums"]["coin_type"]
          user_id?: string
          value_amount?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "coin_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_transactions_related_transaction_id_fkey"
            columns: ["related_transaction_id"]
            isOneToOne: false
            referencedRelation: "coin_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_categories: {
        Row: {
          created_at: string
          id: string
          name: string
          restaurant_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          restaurant_id: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          restaurant_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "menu_categories_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_items: {
        Row: {
          available: boolean
          barcode: string | null
          brand: string | null
          category_id: string | null
          created_at: string
          description: string | null
          discount_percent: number | null
          fulfillment_type: Database["public"]["Enums"]["fulfillment_type"]
          id: string
          image_url: string | null
          mrp: number | null
          name: string
          preparation_time_minutes: number
          price: number
          quantity: number | null
          quantity_options: NonNullable<Json>
          quantity_type: Database["public"]["Enums"]["quantity_type"]
          restaurant_id: string
          search_document: string
          search_tags: string[]
          section: string | null
          sku: string | null
          stock: number | null
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          available?: boolean
          barcode?: string | null
          brand?: string | null
          category_id?: string | null
          created_at?: string
          description?: string | null
          discount_percent?: number | null
          fulfillment_type?: Database["public"]["Enums"]["fulfillment_type"]
          id?: string
          image_url?: string | null
          mrp?: number | null
          name: string
          preparation_time_minutes?: number
          price: number
          quantity?: number | null
          quantity_options?: NonNullable<Json>
          quantity_type?: Database["public"]["Enums"]["quantity_type"]
          restaurant_id: string
          search_document?: string
          search_tags?: string[]
          section?: string | null
          sku?: string | null
          stock?: number | null
          unit?: string | null
          updated_at?: string
        }
        Update: {
          available?: boolean
          barcode?: string | null
          brand?: string | null
          category_id?: string | null
          created_at?: string
          description?: string | null
          discount_percent?: number | null
          fulfillment_type?: Database["public"]["Enums"]["fulfillment_type"]
          id?: string
          image_url?: string | null
          mrp?: number | null
          name?: string
          preparation_time_minutes?: number
          price?: number
          quantity?: number | null
          quantity_options?: NonNullable<Json>
          quantity_type?: Database["public"]["Enums"]["quantity_type"]
          restaurant_id?: string
          search_document?: string
          search_tags?: string[]
          section?: string | null
          sku?: string | null
          stock?: number | null
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "menu_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          created_at: string
          earning_notifications: boolean
          id: string
          message_notifications: boolean
          order_notifications: boolean
          push_notifications: boolean
          social_notifications: boolean
          sound_enabled: boolean
          updated_at: string
          user_id: string
          vibration_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          earning_notifications?: boolean
          id?: string
          message_notifications?: boolean
          order_notifications?: boolean
          push_notifications?: boolean
          social_notifications?: boolean
          sound_enabled?: boolean
          updated_at?: string
          user_id: string
          vibration_enabled?: boolean
        }
        Update: {
          created_at?: string
          earning_notifications?: boolean
          id?: string
          message_notifications?: boolean
          order_notifications?: boolean
          push_notifications?: boolean
          social_notifications?: boolean
          sound_enabled?: boolean
          updated_at?: string
          user_id?: string
          vibration_enabled?: boolean
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          link: string | null
          message: string
          read: boolean
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          link?: string | null
          message: string
          read?: boolean
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          link?: string | null
          message?: string
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          menu_item_id: string | null
          option_label: string | null
          order_id: string
          price_at_time: number
          quantity: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          menu_item_id?: string | null
          option_label?: string | null
          order_id: string
          price_at_time: number
          quantity: number
        }
        Update: {
          created_at?: string
          id?: string
          menu_item_id?: string | null
          option_label?: string | null
          order_id?: string
          price_at_time?: number
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_pickup_codes: {
        Row: {
          code: string
          created_at: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          order_id: string
        }
        Update: {
          code?: string
          created_at?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_pickup_codes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_reviews: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          order_id: string
          rating: number
          restaurant_id: string
          review_text: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          order_id: string
          rating: number
          restaurant_id: string
          review_text?: string | null
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          order_id?: string
          rating?: number
          restaurant_id?: string
          review_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_reviews_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_reviews_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          customer_id: string | null
          id: string
          payment_method: string
          pickup_otp: string | null
          pickup_time: string | null
          prep_minutes: number
          prep_start_at: string | null
          restaurant_id: string | null
          status: Database["public"]["Enums"]["order_status"]
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id?: string | null
          id?: string
          payment_method?: string
          pickup_otp?: string | null
          pickup_time?: string | null
          prep_minutes?: number
          prep_start_at?: string | null
          restaurant_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          total_amount: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          id?: string
          payment_method?: string
          pickup_otp?: string | null
          pickup_time?: string | null
          prep_minutes?: number
          prep_start_at?: string | null
          restaurant_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          currency: string
          id: string
          order_id: string
          razorpay_order_id: string
          razorpay_payment_id: string | null
          razorpay_signature: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          id?: string
          order_id: string
          razorpay_order_id: string
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          order_id?: string
          razorpay_order_id?: string
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      payouts: {
        Row: {
          created_at: string
          id: string
          order_id: string
          payout_notes: string | null
          payout_status: string
          platform_fee: number
          processed_at: string | null
          razorpay_transfer_id: string | null
          restaurant_amount: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          payout_notes?: string | null
          payout_status?: string
          platform_fee: number
          processed_at?: string | null
          razorpay_transfer_id?: string | null
          restaurant_amount: number
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          payout_notes?: string | null
          payout_status?: string
          platform_fee?: number
          processed_at?: string | null
          razorpay_transfer_id?: string | null
          restaurant_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "payouts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          campus: string | null
          city: string | null
          created_at: string
          id: string
          name: string
          state: string | null
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          campus?: string | null
          city?: string | null
          created_at?: string
          id: string
          name: string
          state?: string | null
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          campus?: string | null
          city?: string | null
          created_at?: string
          id?: string
          name?: string
          state?: string | null
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          created_at: string
          device_type: string | null
          id: string
          player_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_type?: string | null
          id?: string
          player_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_type?: string | null
          id?: string
          player_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      refunds: {
        Row: {
          admin_notes: string | null
          amount: number
          created_at: string
          customer_id: string
          id: string
          order_id: string
          razorpay_refund_id: string | null
          reason: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          amount: number
          created_at?: string
          customer_id: string
          id?: string
          order_id: string
          razorpay_refund_id?: string | null
          reason?: string
          status?: string
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          amount?: number
          created_at?: string
          customer_id?: string
          id?: string
          order_id?: string
          razorpay_refund_id?: string | null
          reason?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_bank_details: {
        Row: {
          account_holder_name: string | null
          account_number: string | null
          account_number_enc: string | null
          bank_name: string | null
          created_at: string
          id: string
          ifsc_code: string | null
          ifsc_enc: string | null
          restaurant_id: string
          updated_at: string
          upi_enc: string | null
          upi_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_holder_name?: string | null
          account_number?: string | null
          account_number_enc?: string | null
          bank_name?: string | null
          created_at?: string
          id?: string
          ifsc_code?: string | null
          ifsc_enc?: string | null
          restaurant_id: string
          updated_at?: string
          upi_enc?: string | null
          upi_id?: string | null
        }
        Update: {
          account_holder_name?: string | null
          account_number?: string | null
          account_number_enc?: string | null
          bank_name?: string | null
          created_at?: string
          id?: string
          ifsc_code?: string | null
          ifsc_enc?: string | null
          restaurant_id?: string
          updated_at?: string
          upi_enc?: string | null
          upi_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_bank_details_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_compliance: {
        Row: {
          created_at: string
          fssai_license: string | null
          gst_number: string | null
          restaurant_id: string
          shop_license: string | null
          store_category: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fssai_license?: string | null
          gst_number?: string | null
          restaurant_id: string
          shop_license?: string | null
          store_category?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          fssai_license?: string | null
          gst_number?: string | null
          restaurant_id?: string
          shop_license?: string | null
          store_category?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      restaurant_owner_details: {
        Row: {
          aadhaar_enc: string | null
          aadhaar_number: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          full_address: string | null
          id: string
          pan_enc: string | null
          pan_number: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          aadhaar_enc?: string | null
          aadhaar_number?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          full_address?: string | null
          id?: string
          pan_enc?: string | null
          pan_number?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          aadhaar_enc?: string | null
          aadhaar_number?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          full_address?: string | null
          id?: string
          pan_enc?: string | null
          pan_number?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      restaurant_staff: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          restaurant_id: string
          updated_at: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          restaurant_id: string
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          restaurant_id?: string
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_staff_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurants: {
        Row: {
          address: string
          area: string | null
          city: string | null
          closing_hours: string | null
          coin_color: string
          coin_icon: string
          coin_name: string
          coin_use_logo: boolean
          commission_enabled: boolean
          contact_phone: string | null
          created_at: string
          cross_outlet_coins_enabled: boolean
          id: string
          is_active: boolean
          latitude: number | null
          longitude: number | null
          max_advance_minutes: number
          max_orders_per_slot: number
          max_workload_per_slot: number
          merchant_type: Database["public"]["Enums"]["merchant_type"]
          min_advance_minutes: number
          name: string
          opening_hours: string | null
          orders_paused_indefinitely: boolean
          orders_paused_until: string | null
          outlet_code: string | null
          owner_id: string
          photo_url: string | null
          pickup_slot_minutes: number
          preparation_buffer_minutes: number
          university_name: string | null
          updated_at: string
          verification_status: string
          weekly_hours: Json | null
        }
        ComputedFields: never
        Insert: {
          address: string
          area?: string | null
          city?: string | null
          closing_hours?: string | null
          coin_color?: string
          coin_icon?: string
          coin_name?: string
          coin_use_logo?: boolean
          commission_enabled?: boolean
          contact_phone?: string | null
          created_at?: string
          cross_outlet_coins_enabled?: boolean
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          max_advance_minutes?: number
          max_orders_per_slot?: number
          max_workload_per_slot?: number
          merchant_type?: Database["public"]["Enums"]["merchant_type"]
          min_advance_minutes?: number
          name: string
          opening_hours?: string | null
          orders_paused_indefinitely?: boolean
          orders_paused_until?: string | null
          outlet_code?: string | null
          owner_id: string
          photo_url?: string | null
          pickup_slot_minutes?: number
          preparation_buffer_minutes?: number
          university_name?: string | null
          updated_at?: string
          verification_status?: string
          weekly_hours?: Json | null
        }
        Update: {
          address?: string
          area?: string | null
          city?: string | null
          closing_hours?: string | null
          coin_color?: string
          coin_icon?: string
          coin_name?: string
          coin_use_logo?: boolean
          commission_enabled?: boolean
          contact_phone?: string | null
          created_at?: string
          cross_outlet_coins_enabled?: boolean
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          max_advance_minutes?: number
          max_orders_per_slot?: number
          max_workload_per_slot?: number
          merchant_type?: Database["public"]["Enums"]["merchant_type"]
          min_advance_minutes?: number
          name?: string
          opening_hours?: string | null
          orders_paused_indefinitely?: boolean
          orders_paused_until?: string | null
          outlet_code?: string | null
          owner_id?: string
          photo_url?: string | null
          pickup_slot_minutes?: number
          preparation_buffer_minutes?: number
          university_name?: string | null
          updated_at?: string
          verification_status?: string
          weekly_hours?: Json | null
        }
        Relationships: []
      }
      search_synonyms: {
        Row: {
          canonical: string
          created_at: string
          term: string
        }
        ComputedFields: never
        Insert: {
          canonical: string
          created_at?: string
          term: string
        }
        Update: {
          canonical?: string
          created_at?: string
          term?: string
        }
        Relationships: []
      }
      transfer_rate_limits: {
        Row: {
          id: string
          transfer_count: number
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          transfer_count?: number
          user_id: string
          window_start?: string
        }
        Update: {
          id?: string
          transfer_count?: number
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      user_addresses: {
        Row: {
          area: string | null
          city: string | null
          created_at: string
          formatted: string | null
          house: string
          id: string
          label: string
          landmark: string | null
          latitude: number
          longitude: number
          receiver_name: string | null
          receiver_phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          city?: string | null
          created_at?: string
          formatted?: string | null
          house: string
          id?: string
          label?: string
          landmark?: string | null
          latitude: number
          longitude: number
          receiver_name?: string | null
          receiver_phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          area?: string | null
          city?: string | null
          created_at?: string
          formatted?: string | null
          house?: string
          id?: string
          label?: string
          landmark?: string | null
          latitude?: number
          longitude?: number
          receiver_name?: string | null
          receiver_phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_contact_info: {
        Row: {
          created_at: string
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_wallet: {
        Row: {
          id: string
          total_coins: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          total_coins?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          id?: string
          total_coins?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _pii_enc_field: {
        Args: { newv: string; oldenc: string }
        Returns: Record<string, unknown>
      }
      _pii_key: { Args: Record<PropertyKey, never>; Returns: string }
      _pii_mask: { Args: { v: string }; Returns: string }
      _record_grocery_coin_funding: {
        Args: { _earn_id: string; _merchant_percent: number }
        Returns: undefined
      }
      _redeem_coins: {
        Args: {
          _coins: number
          _order_id: string
          _sources: Json
          _user: string
        }
        Returns: number
      }
      can_cleanup_product_photo: {
        Args: { _file_path: string }
        Returns: boolean
      }
      claim_push_token: {
        Args: { _device_type?: string; _token: string }
        Returns: undefined
      }
      confirm_pickup: {
        Args: { _order_id: string; _otp: string }
        Returns: string
      }
      generate_outlet_code: { Args: { _name: string }; Returns: string }
      get_bank_details_decrypted: {
        Args: { _restaurant_id: string }
        Returns: {
          account_holder_name: string
          account_number: string
          bank_name: string
          ifsc_code: string
          upi_id: string
        }[]
      }
      get_coin_transfer_eligibility: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_age_days: number
          completed_orders: number
          daily_limit: number
          daily_used: number
          eligible: boolean
          has_phone: boolean
          hourly_count: number
          hourly_used: number
          max_coins: number
          min_coins: number
          monthly_limit: number
          monthly_used: number
        }[]
      }
      get_customer_phone_for_owner: {
        Args: { _customer_id: string }
        Returns: string
      }
      get_internal_function_secret: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_leaderboard_top10: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          campus: string
          name: string
          total_coins: number
          user_id: string
          username: string
        }[]
      }
      get_outlet_owner_name: {
        Args: { _restaurant_id: string }
        Returns: string
      }
      get_owner_details_decrypted: {
        Args: { _user_id: string }
        Returns: {
          aadhaar_number: string
          contact_email: string
          contact_phone: string
          full_address: string
          pan_number: string
        }[]
      }
      get_public_profile: {
        Args: { _id: string }
        Returns: {
          avatar_url: string
          campus: string
          id: string
          name: string
          username: string
        }[]
      }
      get_restaurant_avg_rating: {
        Args: { _restaurant_id: string }
        Returns: {
          avg_rating: number
          review_count: number
        }[]
      }
      get_slot_usage: {
        Args: { _from: string; _restaurant_id: string; _to: string }
        Returns: {
          order_count: number
          slot_start: string
          workload: number
        }[]
      }
      get_staff_outlet: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          merchant_type: string
          name: string
          staff_name: string
        }[]
      }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_catalogue_csv: {
        Args: { _restaurant_id: string; _rows: Json }
        Returns: Json
      }
      is_username_available: { Args: { _username: string }; Returns: boolean }
      menu_item_search_document: {
        Args: {
          _description: string
          _name: string
          _options: Json
          _tags: string[]
        }
        Returns: string
      }
      outlet_accepts_pickup: {
        Args: { _pickup: string; _restaurant_id: string }
        Returns: boolean
      }
      quote_coin_redemption: {
        Args: { _coins: number; _max_value?: number; _restaurant_id: string }
        Returns: {
          available_coins: number
          max_coins: number
          max_value: number
          requested_coins: number
          value_amount: number
        }[]
      }
      quote_coin_redemption_sources: {
        Args: { _max_value?: number; _restaurant_id: string; _sources: Json }
        Returns: {
          available_coins: number
          is_valid: boolean
          max_value: number
          message: string
          sources: Json
          total_coins: number
          value_amount: number
        }[]
      }
      recalc_order_total: { Args: { _order_id: string }; Returns: undefined }
      record_coin_settlement: {
        Args: { _order_id: string }
        Returns: undefined
      }
      redeem_coins: {
        Args: { _coins: number; _order_id?: string }
        Returns: number
      }
      redeem_coins_by_source: {
        Args: { _order_id: string; _sources: Json }
        Returns: number
      }
      reverse_order_coin_entries: {
        Args: { _order_id: string }
        Returns: undefined
      }
      search_profiles_by_username: {
        Args: { _q: string }
        Returns: {
          avatar_url: string
          id: string
          name: string
          username: string
        }[]
      }
      set_coin_transfer_limits: {
        Args: {
          _daily_limit: number
          _hourly_count: number
          _max_coins: number
          _min_coins: number
          _monthly_limit: number
        }
        Returns: undefined
      }
      set_grocery_coin_funding: {
        Args: { _merchant_percent: number }
        Returns: number
      }
      smart_food_search: {
        Args: {
          _limit?: number
          _offset?: number
          _q: string
          _restaurant_id: string
        }
        Returns: {
          corrected_query: string
          item_id: string
          match_type: string
          score: number
          total_count: number
        }[]
      }
      transfer_coins: {
        Args: {
          _coins: number
          _recipient_id: string
          _sender_id: string
          _transfer_id?: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "customer" | "restaurant" | "admin" | "staff"
      coin_type:
        | "earn"
        | "redeem"
        | "transfer"
        | "reversal"
        | "funding"
        | "settlement"
      fulfillment_type:
        | "READY_TO_PICK"
        | "PICK_AND_PACK"
        | "WEIGH_AND_PACK"
        | "PREPARE"
      merchant_type: "restaurant" | "canteen" | "grocery"
      order_status:
        | "pending_payment"
        | "placed"
        | "accepted"
        | "preparing"
        | "ready_for_pickup"
        | "picked_up"
        | "completed"
        | "cancelled"
      quantity_type: "FIXED" | "WEIGHT" | "UNIT" | "PRICE"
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
      app_role: ["customer", "restaurant", "admin", "staff"],
      coin_type: [
        "earn",
        "redeem",
        "transfer",
        "reversal",
        "funding",
        "settlement",
      ],
      fulfillment_type: [
        "READY_TO_PICK",
        "PICK_AND_PACK",
        "WEIGH_AND_PACK",
        "PREPARE",
      ],
      merchant_type: ["restaurant", "canteen", "grocery"],
      order_status: [
        "pending_payment",
        "placed",
        "accepted",
        "preparing",
        "ready_for_pickup",
        "picked_up",
        "completed",
        "cancelled",
      ],
      quantity_type: ["FIXED", "WEIGHT", "UNIT", "PRICE"],
    },
  },
} as const
