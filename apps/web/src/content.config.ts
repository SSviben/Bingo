import { defineCollection, z } from 'astro:content';
import { loadBlogPosts } from '@/lib/blog';

const blog = defineCollection({
  loader: loadBlogPosts,
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    author: z.string().default('Health Bingo'),
    tags: z.array(z.string()).default([]),
    coverImage: z.string().optional(),
    html: z.string(),
  }),
});

export const collections = { blog };
