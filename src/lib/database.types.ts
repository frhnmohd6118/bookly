import type { PostType } from "@/lib/bookly-data";

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

type BookRow = {
  id: string;
  title: string;
  author: string;
  genre: string;
  publication_year: number;
  page_count: number;
  description: string;
  palette: string[];
  cover_note: string;
  created_at: string;
};

type DemoReaderRow = {
  id: string;
  name: string;
  handle: string;
  initials: string;
  color: string;
  bio: string;
  is_demo: true;
};

type ProfileRow = {
  id: string;
  handle: string | null;
  display_name: string;
  initials: string;
  color: string;
  bio: string;
  created_at: string;
  updated_at: string;
};

type PostRow = {
  id: string;
  author_id: string | null;
  demo_reader_id: string | null;
  book_id: string;
  post_type: PostType;
  content: string;
  tags: string[];
  is_published: boolean;
  is_demo: boolean;
  created_at: string;
};

type SavedBookRow = {
  user_id: string;
  book_id: string;
  created_at: string;
};

type ReadingPreferenceRow = {
  user_id: string;
  genre: string;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      books: Table<BookRow, Omit<BookRow, "created_at"> & { created_at?: string }>;
      demo_readers: Table<DemoReaderRow, DemoReaderRow>;
      profiles: Table<ProfileRow, Omit<ProfileRow, "created_at" | "updated_at"> & {
        created_at?: string;
        updated_at?: string;
      }>;
      posts: Table<PostRow, Omit<PostRow, "created_at"> & { created_at?: string }>;
      saved_books: Table<SavedBookRow, Omit<SavedBookRow, "created_at"> & {
        created_at?: string;
      }>;
      reading_preferences: Table<
        ReadingPreferenceRow,
        Omit<ReadingPreferenceRow, "created_at"> & { created_at?: string }
      >;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
