export interface BlogPostAttributes {
  id: string;
  title: string;
  slug: string;
  description: string;
  body: string;
  tags: string[];
  cover_image?: string | null;
  author: string;
  draft: boolean;
  published_at?: Date | null;
  created_at?: Date;
  updated_at?: Date;
}

export interface BlogPostCreationAttributes
  extends Omit<BlogPostAttributes, 'id' | 'created_at' | 'updated_at'> {}
