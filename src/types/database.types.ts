export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '14.5'
  }
  public: {
    Tables: {
      achievements: {
        Row: {
          id: string,
          name: string,
          description: string | null,
          icon: string | null,
          category: string | null,
          requirement_type: string | null,
          requirement_value: number | null,
          sort_order: number | null
        }
        Insert: {
          id?: string,
          name: string,
          description?: string | null,
          icon?: string | null,
          category?: string | null,
          requirement_type?: string | null,
          requirement_value?: number | null,
          sort_order?: number | null
        }
        Update: {
          id?: string,
          name?: string,
          description?: string | null,
          icon?: string | null,
          category?: string | null,
          requirement_type?: string | null,
          requirement_value?: number | null,
          sort_order?: number | null
        }
        Relationships: []
      },
      chapters: {
        Row: {
          id: string,
          subject_id: string | null,
          name: string,
          weightage: number | null,
          difficulty: string | null,
          recommended_hours: number | null,
          topics: string[] | null,
          video_links: string[] | null,
          sort_order: number | null
        }
        Insert: {
          id?: string,
          subject_id?: string | null,
          name: string,
          weightage?: number | null,
          difficulty?: string | null,
          recommended_hours?: number | null,
          topics?: string[] | null,
          video_links?: string[] | null,
          sort_order?: number | null
        }
        Update: {
          id?: string,
          subject_id?: string | null,
          name?: string,
          weightage?: number | null,
          difficulty?: string | null,
          recommended_hours?: number | null,
          topics?: string[] | null,
          video_links?: string[] | null,
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chapters_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          }
        ]
      },
      exams: {
        Row: {
          id: string,
          name: string,
          name_hindi: string | null,
          category: string,
          conducting_body: string | null,
          exam_date: string | null,
          date_status: string | null,
          mode: string | null,
          total_marks: number | null,
          duration_minutes: number | null,
          negative_marking: boolean | null,
          negative_mark_value: number | null,
          official_website: string | null,
          registration_start: string | null,
          registration_end: string | null,
          admit_card_date: string | null,
          result_date: string | null,
          icon_url: string | null,
          color: string | null,
          is_active: boolean | null,
          created_at: string | null
        }
        Insert: {
          id?: string,
          name: string,
          name_hindi?: string | null,
          category: string,
          conducting_body?: string | null,
          exam_date?: string | null,
          date_status?: string | null,
          mode?: string | null,
          total_marks?: number | null,
          duration_minutes?: number | null,
          negative_marking?: boolean | null,
          negative_mark_value?: number | null,
          official_website?: string | null,
          registration_start?: string | null,
          registration_end?: string | null,
          admit_card_date?: string | null,
          result_date?: string | null,
          icon_url?: string | null,
          color?: string | null,
          is_active?: boolean | null,
          created_at?: string | null
        }
        Update: {
          id?: string,
          name?: string,
          name_hindi?: string | null,
          category?: string,
          conducting_body?: string | null,
          exam_date?: string | null,
          date_status?: string | null,
          mode?: string | null,
          total_marks?: number | null,
          duration_minutes?: number | null,
          negative_marking?: boolean | null,
          negative_mark_value?: number | null,
          official_website?: string | null,
          registration_start?: string | null,
          registration_end?: string | null,
          admit_card_date?: string | null,
          result_date?: string | null,
          icon_url?: string | null,
          color?: string | null,
          is_active?: boolean | null,
          created_at?: string | null
        }
        Relationships: []
      },
      feedback: {
        Row: {
          id: string,
          user_id: string | null,
          feedback_type: string | null,
          message: string,
          screenshot_url: string | null,
          status: string | null,
          admin_response: string | null,
          created_at: string | null
        }
        Insert: {
          id?: string,
          user_id?: string | null,
          feedback_type?: string | null,
          message: string,
          screenshot_url?: string | null,
          status?: string | null,
          admin_response?: string | null,
          created_at?: string | null
        }
        Update: {
          id?: string,
          user_id?: string | null,
          feedback_type?: string | null,
          message?: string,
          screenshot_url?: string | null,
          status?: string | null,
          admin_response?: string | null,
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      },
      focus_sessions: {
        Row: {
          id: string,
          user_id: string | null,
          start_time: string,
          end_time: string | null,
          planned_minutes: number,
          actual_minutes: number | null,
          pause_count: number | null,
          subject: string | null,
          chapter: string | null,
          focus_score: number | null,
          sound: string | null,
          session_type: string | null,
          completed: boolean | null,
          created_at: string | null
        }
        Insert: {
          id?: string,
          user_id?: string | null,
          start_time: string,
          end_time?: string | null,
          planned_minutes: number,
          actual_minutes?: number | null,
          pause_count?: number | null,
          subject?: string | null,
          chapter?: string | null,
          focus_score?: number | null,
          sound?: string | null,
          session_type?: string | null,
          completed?: boolean | null,
          created_at?: string | null
        }
        Update: {
          id?: string,
          user_id?: string | null,
          start_time?: string,
          end_time?: string | null,
          planned_minutes?: number,
          actual_minutes?: number | null,
          pause_count?: number | null,
          subject?: string | null,
          chapter?: string | null,
          focus_score?: number | null,
          sound?: string | null,
          session_type?: string | null,
          completed?: boolean | null,
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "focus_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      },
      leaderboard_entries: {
        Row: {
          id: string,
          user_id: string | null,
          week_start: string,
          for_all_exams: boolean,
          exam_id: string | null,
          study_minutes: number | null,
          tasks_completed: number | null,
          streak_days: number | null,
          focus_sessions: number | null,
          score: number | null
        }
        Insert: {
          id?: string,
          user_id?: string | null,
          week_start: string,
          for_all_exams?: boolean,
          exam_id?: string | null,
          study_minutes?: number | null,
          tasks_completed?: number | null,
          streak_days?: number | null,
          focus_sessions?: number | null,
          score?: number | null
        }
        Update: {
          id?: string,
          user_id?: string | null,
          week_start?: string,
          for_all_exams?: boolean,
          exam_id?: string | null,
          study_minutes?: number | null,
          tasks_completed?: number | null,
          streak_days?: number | null,
          focus_sessions?: number | null,
          score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "leaderboard_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leaderboard_entries_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          }
        ]
      },
      mentor_content: {
        Row: {
          id: string,
          mentor_id: string | null,
          content_type: string | null,
          title: string,
          body: string,
          image_url: string | null,
          exam_tag: string | null,
          likes: number | null,
          saves: number | null,
          published: boolean | null,
          created_at: string | null
        }
        Insert: {
          id?: string,
          mentor_id?: string | null,
          content_type?: string | null,
          title: string,
          body: string,
          image_url?: string | null,
          exam_tag?: string | null,
          likes?: number | null,
          saves?: number | null,
          published?: boolean | null,
          created_at?: string | null
        }
        Update: {
          id?: string,
          mentor_id?: string | null,
          content_type?: string | null,
          title?: string,
          body?: string,
          image_url?: string | null,
          exam_tag?: string | null,
          likes?: number | null,
          saves?: number | null,
          published?: boolean | null,
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mentor_content_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentors"
            referencedColumns: ["id"]
          }
        ]
      },
      mentor_article_week_opens: {
        Row: {
          user_id: string,
          mentor_content_id: string,
          week_start: string,
          opened_at: string | null
        }
        Insert: {
          user_id: string,
          mentor_content_id: string,
          week_start: string,
          opened_at?: string | null
        }
        Update: {
          user_id?: string,
          mentor_content_id?: string,
          week_start?: string,
          opened_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mentor_article_week_opens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_article_week_opens_mentor_content_id_fkey"
            columns: ["mentor_content_id"]
            isOneToOne: false
            referencedRelation: "mentor_content"
            referencedColumns: ["id"]
          }
        ]
      },
      mentor_content_user_likes: {
        Row: {
          user_id: string,
          mentor_content_id: string,
          created_at: string | null
        }
        Insert: {
          user_id: string,
          mentor_content_id: string,
          created_at?: string | null
        }
        Update: {
          user_id?: string,
          mentor_content_id?: string,
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mentor_content_user_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_content_user_likes_mentor_content_id_fkey"
            columns: ["mentor_content_id"]
            isOneToOne: false
            referencedRelation: "mentor_content"
            referencedColumns: ["id"]
          }
        ]
      },
      mentor_content_user_saves: {
        Row: {
          user_id: string,
          mentor_content_id: string,
          created_at: string | null
        }
        Insert: {
          user_id: string,
          mentor_content_id: string,
          created_at?: string | null
        }
        Update: {
          user_id?: string,
          mentor_content_id?: string,
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mentor_content_user_saves_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_content_user_saves_mentor_content_id_fkey"
            columns: ["mentor_content_id"]
            isOneToOne: false
            referencedRelation: "mentor_content"
            referencedColumns: ["id"]
          }
        ]
      },
      mentor_followers: {
        Row: {
          user_id: string | null,
          mentor_id: string | null,
          followed_at: string | null
        }
        Insert: {
          user_id?: string | null,
          mentor_id?: string | null,
          followed_at?: string | null
        }
        Update: {
          user_id?: string | null,
          mentor_id?: string | null,
          followed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mentor_followers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_followers_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentors"
            referencedColumns: ["id"]
          }
        ]
      },
      mentors: {
        Row: {
          id: string,
          user_id: string | null,
          name: string,
          photo_url: string | null,
          bio: string | null,
          exam_cleared: string | null,
          rank: string | null,
          specialization: string[] | null,
          verified: boolean | null,
          rating: number | null,
          total_ratings: number | null,
          followers_count: number | null,
          total_earnings: number | null,
          created_at: string | null
        }
        Insert: {
          id?: string,
          user_id?: string | null,
          name: string,
          photo_url?: string | null,
          bio?: string | null,
          exam_cleared?: string | null,
          rank?: string | null,
          specialization?: string[] | null,
          verified?: boolean | null,
          rating?: number | null,
          total_ratings?: number | null,
          followers_count?: number | null,
          total_earnings?: number | null,
          created_at?: string | null
        }
        Update: {
          id?: string,
          user_id?: string | null,
          name?: string,
          photo_url?: string | null,
          bio?: string | null,
          exam_cleared?: string | null,
          rank?: string | null,
          specialization?: string[] | null,
          verified?: boolean | null,
          rating?: number | null,
          total_ratings?: number | null,
          followers_count?: number | null,
          total_earnings?: number | null,
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mentors_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      },
      profiles: {
        Row: {
          id: string,
          name: string,
          email: string | null,
          phone: string | null,
          avatar_url: string | null,
          city: string | null,
          state: string | null,
          education_level: string | null,
          language: string | null,
          plan: string | null,
          plan_expiry: string | null,
          streak_count: number | null,
          streak_last_date: string | null,
          share_count: number | null,
          total_study_minutes: number | null,
          daily_goal_hours: number | null,
          weekday_study_hours: number | null,
          weekend_study_hours: number | null,
          preferred_study_time: string | null,
          preferred_study_slots: string[] | null,
          strong_subjects: string[] | null,
          weak_subjects: string[] | null,
          role: string | null,
          theme: string | null,
          notifications_enabled: boolean | null,
          reminder_time: string | null,
          last_active_at: string | null,
          is_banned: boolean | null,
          fcm_token: string | null,
          settings_json: Json,
          profile_setup_completed: boolean,
          created_at: string | null,
          updated_at: string | null
        }
        Insert: {
          id: string,
          name: string,
          email?: string | null,
          phone?: string | null,
          avatar_url?: string | null,
          city?: string | null,
          state?: string | null,
          education_level?: string | null,
          language?: string | null,
          plan?: string | null,
          plan_expiry?: string | null,
          streak_count?: number | null,
          streak_last_date?: string | null,
          share_count?: number | null,
          total_study_minutes?: number | null,
          daily_goal_hours?: number | null,
          weekday_study_hours?: number | null,
          weekend_study_hours?: number | null,
          preferred_study_time?: string | null,
          preferred_study_slots?: string[] | null,
          strong_subjects?: string[] | null,
          weak_subjects?: string[] | null,
          role?: string | null,
          theme?: string | null,
          notifications_enabled?: boolean | null,
          reminder_time?: string | null,
          last_active_at?: string | null,
          is_banned?: boolean | null,
          fcm_token?: string | null,
          settings_json?: Json,
          profile_setup_completed?: boolean,
          created_at?: string | null,
          updated_at?: string | null
        }
        Update: {
          id?: string,
          name?: string,
          email?: string | null,
          phone?: string | null,
          avatar_url?: string | null,
          city?: string | null,
          state?: string | null,
          education_level?: string | null,
          language?: string | null,
          plan?: string | null,
          plan_expiry?: string | null,
          streak_count?: number | null,
          streak_last_date?: string | null,
          share_count?: number | null,
          total_study_minutes?: number | null,
          daily_goal_hours?: number | null,
          weekday_study_hours?: number | null,
          weekend_study_hours?: number | null,
          preferred_study_time?: string | null,
          preferred_study_slots?: string[] | null,
          strong_subjects?: string[] | null,
          weak_subjects?: string[] | null,
          role?: string | null,
          theme?: string | null,
          notifications_enabled?: boolean | null,
          reminder_time?: string | null,
          last_active_at?: string | null,
          is_banned?: boolean | null,
          fcm_token?: string | null,
          settings_json?: Json,
          profile_setup_completed?: boolean,
          created_at?: string | null,
          updated_at?: string | null
        }
        Relationships: []
      },
      admin_notification_broadcasts: {
        Row: {
          id: string,
          title: string,
          body: string,
          target_segment: string,
          scheduled_for: string | null,
          status: string,
          sent_at: string | null,
          recipient_count: number | null,
          error_message: string | null,
          created_by: string | null,
          created_at: string | null
        }
        Insert: {
          id?: string,
          title: string,
          body: string,
          target_segment: string,
          scheduled_for?: string | null,
          status?: string,
          sent_at?: string | null,
          recipient_count?: number | null,
          error_message?: string | null,
          created_by?: string | null,
          created_at?: string | null
        }
        Update: {
          id?: string,
          title?: string,
          body?: string,
          target_segment?: string,
          scheduled_for?: string | null,
          status?: string,
          sent_at?: string | null,
          recipient_count?: number | null,
          error_message?: string | null,
          created_by?: string | null,
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_notification_broadcasts_created_by_fkey",
            columns: ["created_by"],
            isOneToOne: false,
            referencedRelation: "profiles",
            referencedColumns: ["id"]
          }
        ]
      },
      pyq_papers: {
        Row: {
          id: string,
          exam_id: string | null,
          year: number,
          shift: string | null,
          subject: string | null,
          pdf_url: string,
          uploaded_at: string | null
        }
        Insert: {
          id?: string,
          exam_id?: string | null,
          year: number,
          shift?: string | null,
          subject?: string | null,
          pdf_url: string,
          uploaded_at?: string | null
        }
        Update: {
          id?: string,
          exam_id?: string | null,
          year?: number,
          shift?: string | null,
          subject?: string | null,
          pdf_url?: string,
          uploaded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pyq_papers_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          }
        ]
      },
      quotes: {
        Row: {
          id: string,
          text_en: string,
          text_hi: string | null,
          author: string | null,
          category: string | null,
          exam_tag: string | null,
          likes: number | null,
          is_active: boolean | null
        }
        Insert: {
          id?: string,
          text_en: string,
          text_hi?: string | null,
          author?: string | null,
          category?: string | null,
          exam_tag?: string | null,
          likes?: number | null,
          is_active?: boolean | null
        }
        Update: {
          id?: string,
          text_en?: string,
          text_hi?: string | null,
          author?: string | null,
          category?: string | null,
          exam_tag?: string | null,
          likes?: number | null,
          is_active?: boolean | null
        }
        Relationships: []
      },
      revision_schedule: {
        Row: {
          id: string,
          user_id: string | null,
          chapter_id: string | null,
          exam_id: string | null,
          subject: string,
          chapter_name: string,
          scheduled_date: string,
          revision_number: number,
          completed: boolean | null,
          completed_at: string | null,
          created_at: string | null
        }
        Insert: {
          id?: string,
          user_id?: string | null,
          chapter_id?: string | null,
          exam_id?: string | null,
          subject: string,
          chapter_name: string,
          scheduled_date: string,
          revision_number: number,
          completed?: boolean | null,
          completed_at?: string | null,
          created_at?: string | null
        }
        Update: {
          id?: string,
          user_id?: string | null,
          chapter_id?: string | null,
          exam_id?: string | null,
          subject?: string,
          chapter_name?: string,
          scheduled_date?: string,
          revision_number?: number,
          completed?: boolean | null,
          completed_at?: string | null,
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "revision_schedule_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revision_schedule_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revision_schedule_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          }
        ]
      },
      streak_freezes: {
        Row: {
          id: string,
          user_id: string | null,
          used_date: string | null,
          is_used: boolean | null,
          source: string | null,
          created_at: string | null
        }
        Insert: {
          id?: string,
          user_id?: string | null,
          used_date?: string | null,
          is_used?: boolean | null,
          source?: string | null,
          created_at?: string | null
        }
        Update: {
          id?: string,
          user_id?: string | null,
          used_date?: string | null,
          is_used?: boolean | null,
          source?: string | null,
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "streak_freezes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      },
      study_logs: {
        Row: {
          id: string,
          user_id: string | null,
          date: string,
          subject: string,
          chapter: string | null,
          topic: string | null,
          duration_minutes: number,
          quality_rating: number | null,
          notes: string | null,
          log_type: string | null,
          exam_id: string | null,
          created_at: string | null
        }
        Insert: {
          id?: string,
          user_id?: string | null,
          date?: string,
          subject: string,
          chapter?: string | null,
          topic?: string | null,
          duration_minutes: number,
          quality_rating?: number | null,
          notes?: string | null,
          log_type?: string | null,
          exam_id?: string | null,
          created_at?: string | null
        }
        Update: {
          id?: string,
          user_id?: string | null,
          date?: string,
          subject?: string,
          chapter?: string | null,
          topic?: string | null,
          duration_minutes?: number,
          quality_rating?: number | null,
          notes?: string | null,
          log_type?: string | null,
          exam_id?: string | null,
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "study_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_logs_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          }
        ]
      },
      subjects: {
        Row: {
          id: string,
          exam_id: string | null,
          name: string,
          total_chapters: number | null,
          color: string | null,
          sort_order: number | null
        }
        Insert: {
          id?: string,
          exam_id?: string | null,
          name: string,
          total_chapters?: number | null,
          color?: string | null,
          sort_order?: number | null
        }
        Update: {
          id?: string,
          exam_id?: string | null,
          name?: string,
          total_chapters?: number | null,
          color?: string | null,
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "subjects_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          }
        ]
      },
      subscriptions: {
        Row: {
          id: string,
          user_id: string | null,
          plan: string,
          amount: number,
          currency: string | null,
          start_date: string,
          end_date: string,
          status: string | null,
          payment_id: string | null,
          platform: string | null,
          auto_renew: boolean | null,
          created_at: string | null
        }
        Insert: {
          id?: string,
          user_id?: string | null,
          plan: string,
          amount: number,
          currency?: string | null,
          start_date: string,
          end_date: string,
          status?: string | null,
          payment_id?: string | null,
          platform?: string | null,
          auto_renew?: boolean | null,
          created_at?: string | null
        }
        Update: {
          id?: string,
          user_id?: string | null,
          plan?: string,
          amount?: number,
          currency?: string | null,
          start_date?: string,
          end_date?: string,
          status?: string | null,
          payment_id?: string | null,
          platform?: string | null,
          auto_renew?: boolean | null,
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      },
      syllabus_progress: {
        Row: {
          id: string,
          user_id: string | null,
          chapter_id: string | null,
          exam_id: string | null,
          status: string | null,
          notes: string | null,
          completed_at: string | null,
          completed_topics: string[] | null,
          updated_at: string | null
        }
        Insert: {
          id?: string,
          user_id?: string | null,
          chapter_id?: string | null,
          exam_id?: string | null,
          status?: string | null,
          notes?: string | null,
          completed_at?: string | null,
          completed_topics?: string[] | null,
          updated_at?: string | null
        }
        Update: {
          id?: string,
          user_id?: string | null,
          chapter_id?: string | null,
          exam_id?: string | null,
          status?: string | null,
          notes?: string | null,
          completed_at?: string | null,
          completed_topics?: string[] | null,
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "syllabus_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "syllabus_progress_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "syllabus_progress_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          }
        ]
      },
      tasks: {
        Row: {
          id: string,
          user_id: string | null,
          title: string,
          subject: string | null,
          chapter: string | null,
          topic: string | null,
          date: string,
          duration_minutes: number | null,
          priority: string | null,
          completed: boolean | null,
          completed_at: string | null,
          sort_order: number | null,
          exam_id: string | null,
          is_recurring: boolean | null,
          recurrence_pattern: string | null,
          notes: string | null,
          created_at: string | null,
          start_minutes: number | null
        }
        Insert: {
          id?: string,
          user_id?: string | null,
          title: string,
          subject?: string | null,
          chapter?: string | null,
          topic?: string | null,
          date: string,
          duration_minutes?: number | null,
          priority?: string | null,
          completed?: boolean | null,
          completed_at?: string | null,
          sort_order?: number | null,
          exam_id?: string | null,
          is_recurring?: boolean | null,
          recurrence_pattern?: string | null,
          notes?: string | null,
          created_at?: string | null,
          start_minutes?: number | null
        }
        Update: {
          id?: string,
          user_id?: string | null,
          title?: string,
          subject?: string | null,
          chapter?: string | null,
          topic?: string | null,
          date?: string,
          duration_minutes?: number | null,
          priority?: string | null,
          completed?: boolean | null,
          completed_at?: string | null,
          sort_order?: number | null,
          exam_id?: string | null,
          is_recurring?: boolean | null,
          recurrence_pattern?: string | null,
          notes?: string | null,
          created_at?: string | null,
          start_minutes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tasks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          }
        ]
      },
      user_achievements: {
        Row: {
          user_id: string | null,
          achievement_id: string | null,
          earned_at: string | null
        }
        Insert: {
          user_id?: string | null,
          achievement_id?: string | null,
          earned_at?: string | null
        }
        Update: {
          user_id?: string | null,
          achievement_id?: string | null,
          earned_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_achievements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_achievements_achievement_id_fkey"
            columns: ["achievement_id"]
            isOneToOne: false
            referencedRelation: "achievements"
            referencedColumns: ["id"]
          }
        ]
      },
      user_exams: {
        Row: {
          id: string,
          user_id: string | null,
          exam_id: string | null,
          target_score: number | null,
          custom_exam_date: string | null,
          priority: number | null,
          added_at: string | null
        }
        Insert: {
          id?: string,
          user_id?: string | null,
          exam_id?: string | null,
          target_score?: number | null,
          custom_exam_date?: string | null,
          priority?: number | null,
          added_at?: string | null
        }
        Update: {
          id?: string,
          user_id?: string | null,
          exam_id?: string | null,
          target_score?: number | null,
          custom_exam_date?: string | null,
          priority?: number | null,
          added_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_exams_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_exams_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          }
        ]
      },
      user_saved_quotes: {
        Row: {
          user_id: string | null,
          quote_id: string | null,
          saved_at: string | null
        }
        Insert: {
          user_id?: string | null,
          quote_id?: string | null,
          saved_at?: string | null
        }
        Update: {
          user_id?: string | null,
          quote_id?: string | null,
          saved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_saved_quotes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_saved_quotes_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      achievement_study_time_counts: {
        Args: { p_user_id: string }
        Returns: Json
      }
      calculate_leaderboard_score: {
        Args: { p_week_start?: string }
        Returns: undefined
      }
      leaderboard_public_profiles: {
        Args: { p_user_ids: string[] }
        Returns: {
          id: string
          name: string
          avatar_url: string | null
        }[]
      }
      recompute_leaderboard_scores: {
        Args: { p_week_start?: string | null }
        Returns: undefined
      }
      current_profile_role: { Args: Record<PropertyKey, never>; Returns: string }
      get_daily_stats: { Args: { user_uuid: string }; Returns: Json }
      get_weekly_analytics: { Args: { user_uuid: string }; Returns: Json }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      get_admin_dashboard_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      touch_profile_last_active: { Args: Record<PropertyKey, never>; Returns: undefined }
      update_streak: {
        Args: { p_log_date: string; p_user_id: string }
        Returns: undefined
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

// --- Domain models (PascalCase), aligned with Supabase `public` tables ---

export interface Profile extends Tables<'profiles'> {}

export interface Exam extends Tables<'exams'> {}

export interface UserExam extends Tables<'user_exams'> {}

export interface Subject extends Tables<'subjects'> {}

export interface Chapter extends Tables<'chapters'> {}

export interface SyllabusProgress extends Tables<'syllabus_progress'> {}

export interface Task extends Tables<'tasks'> {}

export interface StudyLog extends Tables<'study_logs'> {}

export interface FocusSession extends Tables<'focus_sessions'> {}

export interface RevisionSchedule extends Tables<'revision_schedule'> {}

export interface Quote extends Tables<'quotes'> {}

export interface Mentor extends Tables<'mentors'> {}

export interface MentorContent extends Tables<'mentor_content'> {}

export interface LeaderboardEntry extends Tables<'leaderboard_entries'> {}

export interface Subscription extends Tables<'subscriptions'> {}

export interface Feedback extends Tables<'feedback'> {}

export interface PYQPaper extends Tables<'pyq_papers'> {}

export interface Achievement extends Tables<'achievements'> {}

export interface UserAchievement extends Tables<'user_achievements'> {}

export interface StreakFreeze extends Tables<'streak_freezes'> {}

export interface AdminNotificationBroadcast extends Tables<'admin_notification_broadcasts'> {}

/** `user_exams` row with joined `exams` from a select/join. */
export type UserExamWithExam = UserExam & {
  exam: Exam | null;
};

export type PlanTier = 'free' | 'premium' | 'pro';

export interface WeeklyStats {
  totalMinutes: number;
  totalLogs: number;
  byDay: { date: string; minutes: number }[];
}

export interface SubjectBreakdown {
  subject: string;
  minutes: number;
  logCount: number;
}
