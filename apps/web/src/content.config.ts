import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// Astro 5 content layer. Markdown posts live in src/content/blog/*.md;
// the file name (without extension) is the post slug.
const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    author: z.string().default('Health Bingo'),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { blog };
