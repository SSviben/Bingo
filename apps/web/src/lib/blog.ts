import { mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

interface ApiPost {
  slug: string;
  title: string;
  description: string;
  body: string;
  tags: string[];
  cover_image: string | null;
  author: string;
  published_at: string;
  updated_at: string;
}

const MEDIA = /\/api\/blog\/media\/([a-z0-9-]+\.(?:jpg|png|webp|gif))/g;
const MEDIA_DIR = path.join(process.cwd(), 'public', 'blog-media');
const EDIT_THRESHOLD_MS = 60 * 1000;

const exists = (file: string) =>
  stat(file).then(
    () => true,
    () => false,
  );

const mirrorImage = async (api: string, file: string) => {
  const target = path.join(MEDIA_DIR, file);
  if (await exists(target)) return;

  const response = await fetch(`${api}/api/blog/media/${file}`);
  if (!response.ok) {
    throw new Error(`Blog image ${file} could not be downloaded (${response.status})`);
  }
  await writeFile(target, Buffer.from(await response.arrayBuffer()));
};

export const loadBlogPosts = async () => {
  const api = (process.env.BLOG_API_URL ?? '').replace(/\/+$/, '');

  if (!api) {
    if (process.env.CF_PAGES) {
      throw new Error('BLOG_API_URL is not set for this Cloudflare Pages project');
    }
    console.warn('BLOG_API_URL is not set; the blog is built with no posts');
    return [];
  }

  const response = await fetch(`${api}/api/blog/posts`);
  if (!response.ok) {
    throw new Error(`The blog API answered ${response.status}`);
  }
  const { data } = (await response.json()) as { data: ApiPost[] };

  const files = new Set<string>();
  const localise = (value: string) =>
    value.replace(MEDIA, (_match, file: string) => {
      files.add(file);
      return `/blog-media/${file}`;
    });

  const posts = data.map((post) => {
    const edited =
      Date.parse(post.updated_at) - Date.parse(post.published_at) > EDIT_THRESHOLD_MS;

    return {
      id: post.slug,
      title: post.title,
      description: post.description,
      pubDate: post.published_at,
      ...(edited && { updatedDate: post.updated_at }),
      author: post.author,
      tags: post.tags,
      ...(post.cover_image && { coverImage: localise(post.cover_image) }),
      html: localise(post.body),
    };
  });

  await mkdir(MEDIA_DIR, { recursive: true });
  await Promise.all([...files].map((file) => mirrorImage(api, file)));

  return posts;
};
