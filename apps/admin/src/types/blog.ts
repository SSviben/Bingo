export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  description: string;
  body: string;
  tags: string[];
  cover_image: string | null;
  author: string;
  draft: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BlogPostInput {
  title: string;
  slug?: string;
  description: string;
  body: string;
  tags: string[];
  cover_image: string | null;
  draft: boolean;
}
